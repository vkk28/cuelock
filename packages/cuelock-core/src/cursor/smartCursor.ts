import { contentTokens, normalized } from "../nlp/textUtils";

const romanValues: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 };
const siteSuffix = /\s*(?:[-|–—·]\s*(?:youtube|netflix|prime video|amazon|project gutenberg|standard ebooks|mit opencourseware|coursera|internet archive|wikipedia|vimeo|watch online|free ebook).*)$/i;

export function parseTimestamp(input: string): number | undefined {
  const cleaned = input.trim().toLowerCase();
  if (!cleaned) return undefined;
  if (/^\d+$/.test(cleaned)) return Number(cleaned);
  const colon = /^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/.exec(cleaned);
  if (colon) {
    const a = Number(colon[1]);
    const b = Number(colon[2]);
    const c = colon[3] === undefined ? undefined : Number(colon[3]);
    if (c === undefined) return b < 60 ? a * 60 + b : undefined;
    return b < 60 && c < 60 ? a * 3600 + b * 60 + c : undefined;
  }
  const units = /^(?:(\d+)\s*h)?\s*(?:(\d+)\s*m)?\s*(?:(\d+)\s*s)?$/.exec(cleaned);
  if (units && (units[1] || units[2] || units[3])) {
    return Number(units[1] ?? 0) * 3600 + Number(units[2] ?? 0) * 60 + Number(units[3] ?? 0);
  }
  return undefined;
}

export function pageToChapter(page: number, totalPages: number, totalChapters: number): number | undefined {
  if (!Number.isFinite(page) || !Number.isFinite(totalPages) || !Number.isFinite(totalChapters)) return undefined;
  if (page < 1 || totalPages < 1 || totalChapters < 1) return undefined;
  const clamped = Math.min(page, totalPages);
  return Math.max(1, Math.min(totalChapters, Math.ceil((clamped / totalPages) * totalChapters)));
}

export function parseRoman(token: string): number | undefined {
  const upper = token.trim().toUpperCase();
  if (!upper || !/^[IVXLC]+$/.test(upper)) return undefined;
  let total = 0;
  let previous = 0;
  for (let index = upper.length - 1; index >= 0; index--) {
    const current = romanValues[upper[index]!]!;
    total += current < previous ? -current : current;
    previous = current;
  }
  return total >= 1 && total <= 399 ? total : undefined;
}

export function detectChapterHeading(text: string, maxChapter?: number): number | undefined {
  const pattern = /\b(?:chapter|ch\.?)\s+(\d{1,3}|[ivxlc]{1,8})\b/gi;
  let matched: number | undefined;
  for (const hit of text.matchAll(pattern)) {
    const raw = hit[1]!;
    const value = /^\d+$/.test(raw) ? Number(raw) : parseRoman(raw);
    if (value !== undefined && value >= 1 && (maxChapter === undefined || value <= maxChapter)) {
      matched = value;
    }
  }
  return matched;
}

export function matchMediaTitle<T extends { id: string; title: string }>(
  pageTitle: string,
  catalog: readonly T[],
  url = "",
): T | undefined {
  const cleanedTitle = normalized(pageTitle.replace(siteSuffix, ""));
  const cleanedUrl = normalized(url.replace(/[^a-z0-9]+/gi, " "));
  const haystack = `${cleanedTitle} ${cleanedUrl}`.trim();
  if (!haystack) return undefined;
  const hayTokens = new Set(contentTokens(haystack));
  let best: { item: T; score: number } | undefined;
  for (const item of catalog) {
    const titleNorm = normalized(item.title);
    const tokens = [...new Set(contentTokens(item.title))];
    if (!titleNorm || !tokens.length) continue;
    let score = 0;
    if (cleanedTitle.includes(titleNorm) || haystack.includes(titleNorm)) {
      score = 1 + tokens.length * 0.1;
    } else {
      const hits = tokens.filter((token) => hayTokens.has(token));
      const recall = hits.length / tokens.length;
      if ((hits.length >= 2 && recall >= 0.5) || (tokens.length === 1 && hits.length === 1 && tokens[0]!.length >= 5)) {
        score = recall + hits.length * 0.05;
      }
    }
    if (score > 0 && (!best || score > best.score)) best = { item, score };
  }
  return best?.item;
}
