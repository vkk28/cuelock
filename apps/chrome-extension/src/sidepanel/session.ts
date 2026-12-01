import { alignCaption, matchMediaTitle, normalized, pageToChapter } from "@cuelock/core";
import type { Caption, LoreGraphV25 } from "@cuelock/core";
import type { VideoSnapshot } from "../messages";

export function estimateOffset(snapshot: VideoSnapshot, graph: LoreGraphV25): number | undefined {
  if (graph.kind === "book") return undefined;
  const anchors = graph.beats.flatMap((beat) => beat.anchorQuote ? [{ position: beat.startAt, text: beat.anchorQuote }] : []);
  for (const caption of snapshot.captions.slice(-4).reverse()) {
    const offset = alignCaption(caption.text, caption.position, anchors);
    if (offset !== undefined) return offset;
  }
}

export function newCaptions(captions: Caption[], seen: Set<string>): Caption[] {
  const latest = captions.at(-1)?.position ?? 0;
  if (seen.size > 1500) seen.clear();
  return captions.filter((caption) => {
    if (caption.position < latest - 60) return false;
    const key = caption.position + ":" + normalized(caption.text);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function panelMode(cloud: boolean, online: boolean, protectedFrame: boolean, keepDrmOnDevice: boolean, forceDeviceOnly = false) {
  const deviceOnly = forceDeviceOnly || !cloud || !online || (protectedFrame && keepDrmOnDevice);
  return { deviceOnly, cloudAllowed: cloud && online && !deviceOnly };
}

export function resolveBookCursor(
  snapshot: VideoSnapshot,
  graph: LoreGraphV25,
): { chapter?: number; sourceLabel?: string } {
  if (graph.kind !== "book") return {};
  const maxChapter = Math.max(1, Math.round(graph.duration));
  if (snapshot.visibleChapter !== undefined) {
    const chapter = Math.max(0, Math.min(maxChapter, snapshot.visibleChapter));
    return { chapter, sourceLabel: `Detected Ch. ${chapter}` };
  }
  if (snapshot.pageNumber !== undefined) {
    const total = snapshot.totalPages ?? Math.max(100, maxChapter * 10);
    const chapter = pageToChapter(snapshot.pageNumber, total, maxChapter);
    if (chapter !== undefined) {
      return { chapter, sourceLabel: `Page ${snapshot.pageNumber}/${total} → Ch. ${chapter}` };
    }
  }
  if (snapshot.readingProgress !== undefined && snapshot.readingProgress > 0) {
    const chapter = Math.max(1, Math.min(maxChapter, Math.round(snapshot.readingProgress * maxChapter)));
    return { chapter, sourceLabel: `Scroll ${Math.round(snapshot.readingProgress * 100)}% → Ch. ${chapter}` };
  }
  return {};
}

export function resolveTabMatch(
  snapshot: VideoSnapshot,
  catalog: readonly LoreGraphV25[],
  manualSelection: boolean,
): { graphId?: string; autoMatched: boolean; detectedChapter?: number; sourceLabel?: string; reason?: string } {
  if (manualSelection) return { autoMatched: false };
  const isReading = snapshot.mode === "reading";
  const titleCandidate = [snapshot.mediaSessionTitle, snapshot.pageTitle].filter(Boolean).join(" ");
  const preferred = isReading ? catalog.filter((item) => item.kind === "book") : catalog.filter((item) => item.kind !== "book");
  const matched = matchMediaTitle(titleCandidate, preferred, snapshot.pageUrl) ??
    matchMediaTitle(titleCandidate, catalog, snapshot.pageUrl);
  if (matched) {
    const bookPos = resolveBookCursor(snapshot, matched);
    return {
      graphId: matched.id,
      autoMatched: true,
      detectedChapter: bookPos.chapter,
      sourceLabel: bookPos.sourceLabel ?? (isReading ? "Matched page" : "Synced from tab"),
      reason: `Auto-matched ${matched.title}`,
    };
  }
  if (!isReading && (snapshot.duration > 0 || snapshot.captions.length > 0)) {
    return { graphId: "captions", autoMatched: true, sourceLabel: "Live captions", reason: "Uncompiled video · Live captions mode" };
  }
  return { autoMatched: false };
}

export function collectShieldTerms(graph: LoreGraphV25, cursor: number): string[] {
  const revealed = new Set<string>();
  for (const entity of graph.entities) {
    if (entity.introducedAt <= cursor) {
      revealed.add(normalized(entity.name));
      for (const alias of entity.aliases) {
        if (alias.revealedAt <= cursor) revealed.add(normalized(alias.name));
      }
    }
  }
  const candidates = new Map<string, string>();
  const add = (raw: string) => {
    const clean = raw.trim();
    const norm = normalized(clean);
    if (clean.length < 4 || !norm || revealed.has(norm) || candidates.has(norm)) return;
    candidates.set(norm, clean);
  };
  for (const entry of graph.futureLockbox) {
    if (entry.revealedAt > cursor) {
      for (const alias of entry.exactAliases) add(alias);
      for (const desc of entry.roleDescriptors) {
        if (desc.trim().length >= 6) add(desc);
      }
    }
  }
  for (const entity of graph.entities) {
    if (entity.introducedAt > cursor) add(entity.name);
    for (const alias of entity.aliases) {
      if (alias.revealedAt > cursor) add(alias.name);
    }
  }
  return [...candidates.values()].sort((a, b) => b.length - a.length).slice(0, 60);
}
