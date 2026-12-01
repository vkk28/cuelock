import { describe, expect, it } from "vitest";
import { showcaseGraphs } from "@cuelock/core";
import { collectShieldTerms, estimateOffset, newCaptions, panelMode, resolveBookCursor, resolveTabMatch } from "../src/sidepanel/session";
import type { VideoSnapshot } from "../src/messages";

describe("Side panel privacy, video alignment, and tab auto-detection", () => {
  it("forces local generation for unregistered App Check, offline, protected video, and manual device-only override", () => {
    expect(panelMode(false, true, false, false)).toEqual({ deviceOnly: true, cloudAllowed: false });
    expect(panelMode(true, false, false, false).cloudAllowed).toBe(false);
    expect(panelMode(true, true, true, true).cloudAllowed).toBe(false);
    expect(panelMode(true, true, true, false).cloudAllowed).toBe(true);
    expect(panelMode(true, true, false, false, true)).toEqual({ deviceOnly: true, cloudAllowed: false });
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

  it("auto-matches compiled videos and web books with chapters, and switches uncompiled videos to Rolling Memory", () => {
    const videoMatch = resolveTabMatch({
      mode: "video", position: 95, duration: 734, paused: false, protectedFrame: false, captions: [],
      mediaKey: "yt|tos", pageTitle: "Tears of Steel - Blender Open Movie - YouTube", pageUrl: "https://youtube.com/watch?v=1",
    }, showcaseGraphs, false);
    expect(videoMatch.graphId).toBe("tears-of-steel-cc");
    expect(videoMatch.autoMatched).toBe(true);

    const bookMatch = resolveTabMatch({
      mode: "reading", position: 26, duration: 0, paused: true, protectedFrame: false, captions: [],
      mediaKey: "read|pg", pageTitle: "The Count of Monte Cristo | Project Gutenberg", pageUrl: "https://www.gutenberg.org/ebooks/1184",
      visibleChapter: 26,
    }, showcaseGraphs, false);
    expect(bookMatch.graphId).toBe("monte-cristo-pg");
    expect(bookMatch.detectedChapter).toBe(26);

    const unknownVideo = resolveTabMatch({
      mode: "video", position: 120, duration: 1800, paused: false, protectedFrame: false, captions: [],
      mediaKey: "yt|other", pageTitle: "Unrelated Documentary Episode 1 - YouTube",
    }, showcaseGraphs, false);
    expect(unknownVideo.graphId).toBe("captions");
    expect(unknownVideo.autoMatched).toBe(true);

    const overridden = resolveTabMatch({
      mode: "video", position: 120, duration: 1800, paused: false, protectedFrame: false, captions: [],
      mediaKey: "yt|other", pageTitle: "Tears of Steel - YouTube",
    }, showcaseGraphs, true);
    expect(overridden.autoMatched).toBe(false);

    const mediaSessionMatch = resolveTabMatch({
      mode: "video", position: 420, duration: 3200, paused: false, protectedFrame: false, captions: [],
      mediaKey: "player|1", pageTitle: "Web Player", mediaSessionTitle: "Lecture 1 · Peak Finding",
    }, showcaseGraphs, false);
    expect(mediaSessionMatch.graphId).toBe("mit-ocw-lecture-cc");
    expect(mediaSessionMatch.sourceLabel).toBe("Synced from tab");

    const monte = showcaseGraphs.find((g) => g.id === "monte-cristo-pg")!;
    expect(resolveBookCursor({
      mode: "reading", position: 255, duration: 0, paused: true, protectedFrame: false, captions: [],
      mediaKey: "pdf|1", pageNumber: 255, totalPages: 400,
    }, monte)).toEqual({ chapter: 26, sourceLabel: "Page 255/400 → Ch. 26" });

    expect(resolveBookCursor({
      mode: "reading", position: 0, duration: 0, paused: true, protectedFrame: false, captions: [],
      mediaKey: "web|1", readingProgress: 0.5,
    }, monte)).toEqual({ chapter: 20, sourceLabel: "Scroll 50% → Ch. 20" });

    const shieldAt26 = collectShieldTerms(monte, 26);
    expect(shieldAt26.some((term) => /posing as a priest|busoni is edmond/i.test(term))).toBe(true);
    expect(shieldAt26.some((term) => /^edmond dant/i.test(term))).toBe(false);
    expect(collectShieldTerms(monte, 40)).toEqual([]);
  });
});
