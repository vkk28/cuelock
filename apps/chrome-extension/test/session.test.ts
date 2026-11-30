import { describe, expect, it } from "vitest";
import { showcaseGraphs } from "@cuelock/core";
import { estimateOffset, newCaptions, panelMode } from "../src/sidepanel/session";
import type { VideoSnapshot } from "../src/messages";

describe("Side panel privacy and video alignment", () => {
  it("forces local generation for unregistered App Check, offline, and protected video with privacy enabled", () => {
    expect(panelMode(false, true, false, false)).toEqual({ deviceOnly: true, cloudAllowed: false });
    expect(panelMode(true, false, false, false).cloudAllowed).toBe(false);
    expect(panelMode(true, true, true, true).cloudAllowed).toBe(false);
    expect(panelMode(true, true, true, false).cloudAllowed).toBe(true);
  });

  it("finds the watched offset and avoids retaining duplicate or old caption cues", () => {
    const graph = { ...showcaseGraphs[0]!, beats: [{ ...showcaseGraphs[0]!.beats[0]!,
      startAt: 448, anchorQuote: "A lantern shone above the harbor after the storm" }] };
    const snapshot: VideoSnapshot = {
      position: 420, duration: 800, paused: true, protectedFrame: false, mediaKey: "video",
      captions: [{ position: 319, text: "An old cue" }, { position: 418, text: "A lantern shone above the harbor after the storm." }],
    };
    const seen = new Set<string>();
    expect(estimateOffset(snapshot, graph)).toBe(30);
    expect(newCaptions(snapshot.captions, seen)).toHaveLength(1);
    expect(newCaptions(snapshot.captions, seen)).toHaveLength(0);
  });
});
