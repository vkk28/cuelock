import { contentTokens, normalized, stopwords, tokenize, unique } from "../nlp/textUtils";
import type { Caption } from "../slicer/temporalSlicer";
import type { HoughPhoneticPostingsIndex } from "../schema/loreGraph";

export interface TimedWord { word: string; micMs: number }
export interface CursorCandidate { position: number; score: number; distinctRareTokens: number }

export function consonantSkeleton(text: string): string {
  const word = normalized(text).replace(/[^a-z]/g, "");
  if (!word) return normalized(text);
  return word.replace(/^(?:kn|gn|pn)/, "n").replace(/^wr/, "r").replace(/ph/g, "f")
    .replace(/(?:tch|ch|sh)/g, "x").replace(/(?:dge|dg|j)/g, "g").replace(/c(?=[eiy])/g, "s")
    .replace(/(?:ck|qu|q|c)/g, "k").replace(/[aeiouyhw]/g, "").replace(/(.)\1+/g, "$1") || word;
}

export function buildHoughIndex(captions: readonly Caption[]): HoughPhoneticPostingsIndex {
  const postings = new Map<string, Set<number>>();
  const windowMap = new Map<number, string[]>();
  for (const caption of captions) {
    for (const term of unique(tokenize(caption.text).filter((word) => word.length >= 3 && !stopwords.has(word)).map(consonantSkeleton))) {
      const bucket = postings.get(term) ?? new Set<number>();
      bucket.add(caption.position);
      postings.set(term, bucket);
    }
    const window = Math.floor(caption.position / 12) * 12;
    const lines = windowMap.get(window) ?? [];
    lines.push(caption.text);
    windowMap.set(window, lines);
  }
  const ordered = [...postings].filter(([, times]) => times.size <= 300)
    .sort((a, b) => a[1].size - b[1].size || a[0].localeCompare(b[0])).slice(0, 3_000);
  return {
    kind: "HOUGH_PHONETIC_POSTINGS",
    postings: Object.fromEntries(ordered.map(([term, times]) => [term, [...times].sort((a, b) => a - b)])),
    idf: Object.fromEntries(ordered.map(([term, times]) => [term, Math.log(1 + captions.length / times.size)])),
    fallbackWindows: [...windowMap].sort((a, b) => a[0] - b[0]).slice(0, 3600)
      .map(([position, lines]) => ({ position, text: lines.join(" ").slice(0, 2600) })),
  };
}

export function voteHough(words: readonly TimedWord[], index: HoughPhoneticPostingsIndex, lastSyncedCursor?: number) {
  const bins = new Map<number, Map<string, number>>();
  const latestMic = words.reduce((max, { micMs }) => Number.isFinite(micMs) ? Math.max(max, micMs / 1000) : max, 0);
  for (const { word, micMs } of words) {
    if (!Number.isFinite(micMs) || micMs < 0) continue;
    const key = consonantSkeleton(word);
    const positions = Object.hasOwn(index.postings, key) ? index.postings[key] : undefined;
    if (!positions) continue;
    const weight = index.idf[key] ?? 0;
    for (const position of positions) {
      const bin = Math.round((position - micMs / 1000) / 2) * 2;
      const bucket = bins.get(bin) ?? new Map<string, number>();
      bucket.set(key, weight);
      bins.set(bin, bucket);
    }
  }
  const ranked: CursorCandidate[] = [...bins].map(([bin, votes]) => {
    const position = Math.max(0, bin + latestMic);
    const prior = lastSyncedCursor === undefined ? 1 : 0.55 + 0.45 * Math.exp(-(((position - lastSyncedCursor) / 90) ** 2) / 2);
    return { position, score: [...votes.values()].reduce((sum, weight) => sum + weight, 0) * prior,
      distinctRareTokens: [...votes.values()].filter((weight) => weight >= 1).length };
  }).filter((item) => item.score > 0).sort((a, b) => b.score - a.score || a.position - b.position);
  const best = ranked[0];
  const runner = best && ranked.find((item) => Math.abs(item.position - best.position) > 2);
  const ratio = best ? best.score / (runner?.score ?? Number.EPSILON) : 0;
  const confidence = best && ratio >= 1.6 && best.distinctRareTokens >= 3 ? "lock" : best && ratio >= 1.15 ? "candidate" : "none";
  return { confidence, ratio, candidates: confidence === "none" ? [] : ranked.slice(0, 3) } as const;
}

export function matchBm25(query: string, windows: readonly { position: number; text: string }[], around?: number, radius = 300) {
  const docs = windows.filter((item) => around === undefined || Math.abs(item.position - around) <= radius)
    .map((item) => ({ ...item, words: contentTokens(item.text) }));
  const average = docs.reduce((sum, doc) => sum + doc.words.length, 0) / Math.max(1, docs.length) || 1;
  const terms = unique(contentTokens(query));
  const weights = new Map(terms.map((term) => {
    const df = docs.filter((doc) => doc.words.includes(term)).length;
    return [term, Math.log(1 + (docs.length - df + 0.5) / (df + 0.5))];
  }));
  return docs.map((doc) => ({
    position: doc.position,
    score: terms.reduce((sum, term) => {
      const count = doc.words.filter((word) => word === term).length;
      return sum + (weights.get(term) ?? 0) * (count * 2.2) / (count + 1.2 * (0.25 + 0.75 * doc.words.length / average));
    }, 0),
  })).filter((item) => item.score > 0).sort((a, b) => b.score - a.score || a.position - b.position).slice(0, 3);
}

export function alignCaption(caption: string, currentTime: number, anchors: readonly { position: number; text: string }[]): number | undefined {
  if (contentTokens(caption).length < 3) return;
  const [best, second] = matchBm25(caption, anchors, currentTime);
  if (best && (!second || best.score >= 1.3 * second.score)) return best.position - currentTime;
}
