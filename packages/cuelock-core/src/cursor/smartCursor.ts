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

export interface SmartPositionResult {
  position: number;
  kind: "timestamp" | "chapter" | "page" | "percent" | "location";
  label: string;
  episodeTag?: string;
}

export function applySafetyMargin(position: number, kind: "video" | "book" | "lecture", enabled: boolean): number {
  const safePos = Math.max(0, position);
  if (!enabled) return safePos;
  return Math.max(0, safePos - (kind === "book" ? 1 : 30));
}

export function parseSmartPosition(
  input: string,
  options: { kind: "video" | "book" | "lecture"; duration: number; defaultTotalPages?: number },
): SmartPositionResult | undefined {
  const raw = input.trim();
  const max = Math.max(0, options.duration);
  if (!raw || max <= 0) return undefined;

  let text = raw;
  let episodeTag: string | undefined;
  const epMatch = /^(?:s(\d{1,2})\s*e(\d{1,3})|ep\.?\s*(\d{1,3}))\s+(.+)$/i.exec(text);
  if (epMatch) {
    episodeTag = epMatch[1] ? `S${Number(epMatch[1])}E${Number(epMatch[2])}` : `Ep ${Number(epMatch[3])}`;
    text = epMatch[4]!.trim();
  }

  const pctMatch = /^(\d{1,3}(?:\.\d+)?)\s*%$/.exec(text);
  if (pctMatch) {
    const pct = Number(pctMatch[1]);
    if (pct > 100) return undefined;
    const position = Math.min(max, Math.round((pct / 100) * max));
    return { position, kind: "percent", label: `${pctMatch[1]}%`, episodeTag };
  }

  const locMatch = /^(?:loc\.?|location)\s*(\d+)\s*(?:\/|of)\s*(\d+)$/i.exec(text);
  if (locMatch) {
    const loc = Number(locMatch[1]);
    const total = Number(locMatch[2]);
    if (loc < 1 || total < 1) return undefined;
    const clamped = Math.min(loc, total);
    const position = options.kind === "book"
      ? pageToChapter(clamped, total, Math.max(1, Math.round(max)))!
      : Math.min(max, Math.round((clamped / total) * max));
    return { position, kind: "location", label: `Loc ${clamped}/${total}`, episodeTag };
  }

  if (options.kind === "book") {
    const chapters = Math.max(1, Math.round(max));
    const defaultTotal = Math.max(chapters, Math.round(options.defaultTotalPages ?? Math.max(100, chapters * 10)));
    const chMatch = /^(?:chapter|ch\.?|c)\s*(\d{1,3}|[ivxlc]{1,8})$/i.exec(text);
    if (chMatch) {
      const token = chMatch[1]!;
      const value = /^\d+$/.test(token) ? Number(token) : parseRoman(token);
      if (value === undefined || value > chapters) return undefined;
      return { position: value, kind: "chapter", label: `Ch. ${value}`, episodeTag };
    }
    const pageRatio = /^(?:(?:page|pg\.?|p\.?)\s*)?(\d+)\s*(?:\/|of)\s*(\d+)$/i.exec(text);
    if (pageRatio) {
      const page = Number(pageRatio[1]);
      const total = Number(pageRatio[2]);
      const chapter = pageToChapter(page, total, chapters);
      if (chapter === undefined) return undefined;
      return { position: chapter, kind: "page", label: `Page ${page}/${total} → Ch. ${chapter}`, episodeTag };
    }
    const pageOnly = /^(?:page|pg\.?|p\.?)\s*(\d+)$/i.exec(text);
    if (pageOnly) {
      const page = Number(pageOnly[1]);
      const chapter = pageToChapter(page, defaultTotal, chapters);
      if (chapter === undefined) return undefined;
      return { position: chapter, kind: "page", label: `Page ${page}/${defaultTotal} → Ch. ${chapter}`, episodeTag };
    }
    if (/^\d+$/.test(text)) {
      const num = Number(text);
      if (num <= chapters) return { position: num, kind: "chapter", label: `Ch. ${num}`, episodeTag };
      const chapter = pageToChapter(num, defaultTotal, chapters);
      if (chapter === undefined) return undefined;
      return { position: chapter, kind: "page", label: `Page ${num}/${defaultTotal} → Ch. ${chapter}`, episodeTag };
    }
    return undefined;
  }

  const seconds = parseTimestamp(text);
  if (seconds === undefined) return undefined;
  const clamped = Math.min(max, seconds);
  return { position: clamped, kind: "timestamp", label: episodeTag ? `${episodeTag} · ${text}` : text, episodeTag };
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
