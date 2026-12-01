import { contentTokens, normalized, stem } from "../nlp/textUtils";
import type { LoreGraphV25 } from "../schema/loreGraph";

export interface LocatedMoment {
  position: number;
  confidence: "high" | "medium";
  score: number;
  beatId?: string;
  snippet: string;
  estimatedPage?: number;
  totalPages?: number;
}

const locatePatterns = [
  /\b(?:where\s+(?:should|can|do)\s+i\s+(?:resume|continue|start|pick\s+up|jump))\b/i,
  /\b(?:where\s+did\s+i\s+(?:leave\s+off|stop))\b/i,
  /\b(?:find\s+my\s+(?:place|spot|page|chapter|timestamp|scene))\b/i,
  /\b(?:which|what)\s+(?:page(?:\s+number)?|chapter|timestamp|time|minute|part|scene)\b.*\b(?:resume|continue|start|stop(?:ped)?|left\s+off|was\s+(?:that|this|it)|is\s+(?:that|this|it)|happen(?:s|ed)?|meet|met|appear)\b/i,
  /\b(?:resume|pick\s+up|continue)\s+(?:from|at)\b/i,
  /\bi\s+(?:read|watched|listened|finished|stopped|left\s+off)\b.*\b(?:till|until|up\s+to|when|where|after)\b/i,
  /\b(?:jump|take\s+me|go)\s+to\s+(?:the\s+)?(?:part|scene|chapter|page|moment|spot)\s+(?:where|when)\b/i,
];

const earliestHint = /\b(?:first|earliest|initial(?:ly)?|introduc(?:e|ed)|begin(?:s|ning)?|start(?:s|ed)?)\b/i;
const totalPagesHint = /\b(?:out\s+of|of|has|total)\s+(\d{2,5})\s*pages?\b/i;

const fillerStems = new Set(
  [
    "read", "book", "watch", "watched", "movie", "show", "series", "lecture", "video",
    "till", "until", "resume", "page", "pages", "number", "chapter", "timestamp", "minute",
    "tell", "please", "find", "place", "spot", "left", "stop", "stopped", "part", "scene",
    "moment", "continue", "pick", "start", "jump", "edition", "total", "first", "happen", "happened",
  ].map(stem),
);

export function isLocateIntent(question: string): boolean {
  const cleaned = question.trim();
  if (!cleaned) return false;
  return locatePatterns.some((pattern) => pattern.test(cleaned));
}

export function extractTotalPagesHint(query: string): number | undefined {
  const match = totalPagesHint.exec(query);
  if (!match) return undefined;
  const pages = Number(match[1]);
  return Number.isFinite(pages) && pages >= 10 && pages <= 20_000 ? pages : undefined;
}

export function chapterToEstimatedPage(chapter: number, totalChapters: number, totalPages: number): number | undefined {
  if (!Number.isFinite(chapter) || !Number.isFinite(totalChapters) || !Number.isFinite(totalPages)) return undefined;
  if (totalChapters < 1 || totalPages < 1) return undefined;
  if (chapter <= 1) return 1;
  const clamped = Math.min(chapter, totalChapters);
  const ratio = (clamped - 0.5) / totalChapters;
  return Math.max(1, Math.min(totalPages, Math.round(ratio * totalPages)));
}

function queryStems(query: string): string[] {
  return [...new Set(contentTokens(query).filter((token) => !fillerStems.has(token)))];
}

export function locateMemoryMoment(
  graph: LoreGraphV25,
  query: string,
  options: { defaultTotalPages?: number; maxResults?: number } = {},
): LocatedMoment[] {
  const qStems = queryStems(query);
  if (!qStems.length) return [];
  const qNorm = normalized(query);
  const preferEarliest = earliestHint.test(query);
  const maxResults = options.maxResults ?? 3;
  const totalPages = graph.kind === "book"
    ? (extractTotalPagesHint(query) ?? options.defaultTotalPages ?? Math.max(100, Math.round(graph.duration * 10)))
    : undefined;
  const totalChapters = Math.max(1, Math.round(graph.duration));

  // Build spoiler-safe candidate records: each candidate only knows text & entities revealed AT its own position.
  interface Candidate {
    position: number;
    beatId?: string;
    snippet: string;
    searchable: string;
    entityNames: string[];
  }
  const candidates: Candidate[] = [];
  const entityById = new Map(graph.entities.map((entity) => [entity.id, entity]));

  for (const beat of graph.beats) {
    // Only include entity names/aliases already revealed at <= beat.startAt (never future identity merges).
    const names = beat.presentEntityIds.flatMap((id) => {
      const entity = entityById.get(id);
      if (!entity || entity.introducedAt > beat.startAt) return [];
      return [entity.name, ...entity.aliases.filter((a) => a.revealedAt <= beat.startAt).map((a) => a.name)];
    });
    const localFacts = beat.presentEntityIds.flatMap((id) => {
      const entity = entityById.get(id);
      return entity ? entity.facts.filter((f) => f.revealedAt === beat.startAt).map((f) => f.text) : [];
    });
    const searchable = [beat.summary, beat.anchorQuote ?? "", ...names, ...localFacts].join(" ");
    candidates.push({
      position: beat.startAt,
      beatId: beat.beatId,
      snippet: beat.summary,
      searchable,
      entityNames: names,
    });
  }

  for (const entity of graph.entities) {
    for (const fact of entity.facts) {
      const sameBeat = candidates.some((c) => c.position === fact.revealedAt && normalized(c.searchable).includes(normalized(fact.text)));
      if (sameBeat) continue;
      const names = [entity.name, ...entity.aliases.filter((a) => a.revealedAt <= fact.revealedAt).map((a) => a.name)];
      candidates.push({
        position: fact.revealedAt,
        snippet: fact.text,
        searchable: `${names.join(" ")} ${fact.text}`,
        entityNames: names,
      });
    }
  }

  for (const rel of graph.relationships) {
    const from = entityById.get(rel.fromId);
    const to = entityById.get(rel.toId);
    if (!from || !to) continue;
    const text = `${from.name} ${rel.label} ${to.name}`;
    candidates.push({
      position: rel.revealedAt,
      snippet: `${from.name} — ${rel.label} — ${to.name}.`,
      searchable: text,
      entityNames: [from.name, to.name],
    });
  }

  // Score each candidate without revealing anything beyond its own position.
  const scored: { candidate: Candidate; score: number; hits: number }[] = [];
  for (const candidate of candidates) {
    const cTokens = new Set(contentTokens(candidate.searchable));
    let hits = 0;
    for (const token of qStems) {
      if (cTokens.has(token)) hits += 1;
    }
    const entityHits = candidate.entityNames.filter((name) => {
      const n = normalized(name);
      return n.length >= 3 && qNorm.includes(n);
    }).length;
    if (hits === 0 && entityHits === 0) continue;
    const recall = hits / Math.max(1, qStems.length);
    let score = recall * 2.4 + hits * 0.45 + entityHits * 1.35 + (candidate.beatId ? 0.25 : 0);
    if (preferEarliest && graph.duration > 0) {
      score += (1 - candidate.position / graph.duration) * 0.45;
    }
    scored.push({ candidate, score, hits: hits + entityHits });
  }

  scored.sort((a, b) => b.score - a.score || a.candidate.position - b.candidate.position);

  const deduped: LocatedMoment[] = [];
  const minGap = graph.kind === "book" ? 1 : 20;
  for (const item of scored) {
    if (deduped.some((existing) => Math.abs(existing.position - item.candidate.position) < minGap)) continue;
    const estimatedPage = graph.kind === "book" && totalPages
      ? chapterToEstimatedPage(item.candidate.position, totalChapters, totalPages)
      : undefined;
    deduped.push({
      position: item.candidate.position,
      confidence: item.hits >= 2 || item.score >= 1.8 ? "high" : "medium",
      score: Number(item.score.toFixed(3)),
      beatId: item.candidate.beatId,
      snippet: item.candidate.snippet,
      estimatedPage,
      totalPages,
    });
    if (deduped.length >= maxResults) break;
  }
  return deduped;
}

export function locateInTextUnits(
  units: readonly { position: number; text: string }[],
  query: string,
  maxResults = 3,
): LocatedMoment[] {
  const qStems = queryStems(query);
  if (!qStems.length || !units.length) return [];
  const preferEarliest = earliestHint.test(query);
  const total = units.length;

  const scored: { unit: { position: number; text: string }; score: number; hits: number; snippet: string }[] = [];
  for (const unit of units) {
    const paragraphs = unit.text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
    let bestScore = 0;
    let bestHits = 0;
    let bestSnippet = "";
    for (const para of paragraphs.length ? paragraphs : [unit.text]) {
      const tokens = new Set(contentTokens(para));
      let hits = 0;
      for (const stem of qStems) if (tokens.has(stem)) hits += 1;
      if (hits === 0) continue;
      let score = (hits / qStems.length) * 2.5 + hits * 0.4;
      if (preferEarliest) score += (1 - unit.position / Math.max(1, total)) * 0.35;
      if (score > bestScore) {
        bestScore = score;
        bestHits = hits;
        bestSnippet = para.replace(/\s+/g, " ").slice(0, 155) + (para.length > 155 ? "…" : "");
      }
    }
    if (bestScore > 0) scored.push({ unit, score: bestScore, hits: bestHits, snippet: bestSnippet });
  }

  scored.sort((a, b) => b.score - a.score || a.unit.position - b.unit.position);
  return scored.slice(0, maxResults).map((item) => ({
    position: item.unit.position,
    confidence: item.hits >= 2 || item.score >= 1.6 ? "high" : "medium",
    score: Number(item.score.toFixed(3)),
    snippet: item.snippet,
    estimatedPage: item.unit.position,
    totalPages: total,
  }));
}
