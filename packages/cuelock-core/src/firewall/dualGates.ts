import type { FutureLockboxEntry } from "../schema/loreGraph";
import { containsNormalized, normalized, sentences, stem, stopwords, tokenize, unique } from "../nlp/textUtils";
import { entityTerms } from "../slicer/temporalSlicer";
import type { TemporalSlice, UnmergedPair } from "../slicer/temporalSlicer";

export type GateStatus = "ALLOW" | "LOCKBOX_OUTPUT_HIT" | "UNKNOWN_PROPER_NOUN";
const capitalWord = /[\p{Lu}\p{Lt}][\p{L}\p{M}\d’'-]*/gu;
const sentenceStarters = new Set("a according actually after also although another any around as at based because before both but by could currently despite during each earlier either especially even every finally first for from furthermore given he her here his however i if in instead it its just later many meanwhile more moreover most much neither never next no none nothing now often on once one only other otherwise our overall perhaps please previously recently right second several she shortly since so some somebody someone something sometimes soon still such that the their there therefore these they third this those though through thus to today together ultimately under unlike until up usually very we well what when where whether while who why with without yes yet you your".split(" "));
const connectors = new Set(["de", "du", "van", "von", "of", "the", "la", "le"]);
const equivalence = /\b(?:same person|disguis\w*|posing as|impersonat\w*|alter ego|alias|true identity|really is|actually is|secretly|in reality)\b/u;

function properSpans(sentence: string): string[] {
  const matches = [...sentence.matchAll(capitalWord)].filter((match) => {
    const previous = sentence[match.index! - 1] ?? " ";
    return !/[\p{L}\p{N}]/u.test(previous);
  });
  const spans: string[] = [];
  let current = "";
  let end = 0;
  for (const match of matches) {
    const word = match[0];
    const start = match.index!;
    const gap = sentence.slice(end, start);
    if (current && (/^\s+$/u.test(gap) || (gap.startsWith(" ") && gap.endsWith(" ") && connectors.has(gap.trim())))) {
      current += gap + word;
    } else {
      if (current) spans.push(current);
      current = word;
    }
    end = start + word.length;
  }
  if (current) spans.push(current);
  return spans.map((span) => {
    const words = tokenize(span);
    while (words[0] && sentenceStarters.has(words[0])) words.shift();
    return words.join(" ");
  }).filter(Boolean);
}

function directedPairHit(line: string, pair: UnmergedPair): boolean {
  return pair.fromTerms.some((from) => containsNormalized(line, from) &&
    pair.toTerms.some((to) => containsNormalized(line, to) && (
      !pair.hasPreCursorCoOccurrence || equivalence.test(line) ||
      ["is", "was"].some((verb) => ["", "actually ", "really ", "secretly "].some((adverb) =>
        containsNormalized(line, from + " " + verb + " " + adverb + to) ||
        containsNormalized(line, to + " " + verb + " " + adverb + from),
      ))
    )));
}

export function verifyOutput(answer: string, slice: TemporalSlice, lockbox: readonly FutureLockboxEntry[]) {
  const context = [
    ...slice.entities.flatMap((entity) => [...entityTerms(entity), ...entity.facts.map((fact) => fact.text)]),
    ...slice.beats.flatMap((beat) => [beat.summary, beat.anchorQuote ?? ""]),
    ...slice.captions.map((caption) => caption.text), ...slice.benignRealWorldNames,
  ].map(normalized);
  const active = lockbox.filter((entry) => entry.revealedAt > slice.cursor);
  const allowedWords = new Set(context.flatMap(tokenize).flatMap((word) => [word, stem(word)]));
  const phraseHits: string[] = [];
  const wordHits: string[] = [];
  const unknown: string[] = [];
  for (const sentence of sentences(answer)) {
    const line = normalized(sentence);
    const words = tokenize(line);
    const stems = new Set(words.map(stem));
    if (slice.unmergedPairs.some((pair) => directedPairHit(line, pair))) phraseHits.push("unmerged identity");
    for (const entry of active) {
      for (const term of entry.exactAliases) if (containsNormalized(line, normalized(term))) phraseHits.push(term);
      for (const term of entry.roleDescriptors) {
        const phrase = normalized(term);
        if (containsNormalized(line, phrase) && (phrase.includes(" ") || !allowedWords.has(phrase))) phraseHits.push(term);
      }
      for (const term of entry.stemmedKeywords) {
        const parts = tokenize(term);
        const first = parts[0];
        if (parts.length > 1 && containsNormalized(words.map(stem).join(" "), parts.map(stem).join(" "))) phraseHits.push(term);
        if (first && parts.length === 1 && stems.has(stem(first)) && !allowedWords.has(stem(first))) wordHits.push(term);
      }
    }
    for (const span of properSpans(sentence)) {
      const tokens = tokenize(span);
      if (tokens.every((token) => stopwords.has(token))) continue;
      if (context.some((item) => containsNormalized(item, span))) continue;
      if (tokens.length === 1 && allowedWords.has(stem(span))) continue;
      unknown.push(span);
    }
  }
  const status: GateStatus = phraseHits.length || wordHits.length ? "LOCKBOX_OUTPUT_HIT" : unknown.length ? "UNKNOWN_PROPER_NOUN" : "ALLOW";
  return { status, flaggedTokens: unique([...phraseHits, ...wordHits, ...unknown]) };
}
