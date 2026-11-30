import { alignCaption, normalized } from "@cuelock/core";
import type { Caption, LoreGraphV25 } from "@cuelock/core";
import type { VideoSnapshot } from "../messages";

export function estimateOffset(snapshot: VideoSnapshot, graph: LoreGraphV25): number | undefined {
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

export function panelMode(cloud: boolean, online: boolean, protectedFrame: boolean, keepDrmOnDevice: boolean) {
  const deviceOnly = !cloud || !online || (protectedFrame && keepDrmOnDevice);
  return { deviceOnly, cloudAllowed: cloud && online && !deviceOnly };
}
