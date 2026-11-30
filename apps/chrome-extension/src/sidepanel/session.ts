import { alignCaption, matchMediaTitle, normalized } from "@cuelock/core";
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

export function resolveTabMatch(
  snapshot: VideoSnapshot,
  catalog: readonly LoreGraphV25[],
  manualSelection: boolean,
): { graphId?: string; autoMatched: boolean; detectedChapter?: number; reason?: string } {
  if (manualSelection) return { autoMatched: false };
  const isReading = snapshot.mode === "reading";
  const preferred = isReading ? catalog.filter((item) => item.kind === "book") : catalog.filter((item) => item.kind !== "book");
  const matched = matchMediaTitle(snapshot.pageTitle ?? "", preferred, snapshot.pageUrl) ??
    matchMediaTitle(snapshot.pageTitle ?? "", catalog, snapshot.pageUrl);
  if (matched) {
    const chapter = matched.kind === "book" && snapshot.visibleChapter !== undefined
      ? Math.max(0, Math.min(matched.duration, snapshot.visibleChapter))
      : undefined;
    return { graphId: matched.id, autoMatched: true, detectedChapter: chapter, reason: `Auto-matched ${matched.title}` };
  }
  if (!isReading && (snapshot.duration > 0 || snapshot.captions.length > 0)) {
    return { graphId: "captions", autoMatched: true, reason: "Uncompiled video · Live captions mode" };
  }
  return { autoMatched: false };
}
