import { describe, expect, it, vi } from "vitest";
import type { AI } from "firebase/ai";
import { showcaseGraphs } from "@cuelock/core";
import { defaultConfig } from "../src/config";
import { parseSnapJson, readScreenPosition } from "../src/snapPosition";

const { generateContent } = vi.hoisted(() => ({
  generateContent: vi.fn(),
}));

vi.mock("firebase/ai", async (importOriginal) => ({
  ...await importOriginal<typeof import("firebase/ai")>(),
  getGenerativeModel: () => ({ generateContent }),
}));

describe("Hybrid multimodal Snap Position", () => {
  it("parses strict and fenced JSON outputs cleanly", () => {
    expect(parseSnapJson('```json\n{"mediaTitle":"Tears of Steel","positionText":"1:30","kind":"video"}\n```'))
      .toEqual({ mediaTitle: "Tears of Steel", positionText: "1:30", kind: "video" });
    expect(parseSnapJson("not json")).toBeUndefined();
  });

  it("matches title and resolves book page numbers from a snapped frame", async () => {
    generateContent.mockResolvedValueOnce({
      response: {
        inferenceSource: "ON_DEVICE",
        text: () => '{"mediaTitle":"The Count of Monte Cristo - Kindle","positionText":"p 255/400","kind":"book"}',
      },
    });
    const result = await readScreenPosition({
      ai: {} as AI,
      config: defaultConfig,
      base64Jpeg: "AAAA",
      catalog: showcaseGraphs,
      currentGraph: showcaseGraphs[0]!,
      online: true,
    });
    expect(result.source).toBe("ON_DEVICE");
    expect(result.matchedGraph?.id).toBe("monte-cristo-pg");
    expect(result.position).toBe(26);
  });

  it("falls back to current graph timestamp when title is unseen", async () => {
    generateContent.mockResolvedValueOnce({
      response: {
        inferenceSource: "IN_CLOUD",
        text: () => '{"mediaTitle":"","positionText":"2:15","kind":"video"}',
      },
    });
    const result = await readScreenPosition({
      ai: {} as AI,
      config: defaultConfig,
      base64Jpeg: "AAAA",
      catalog: showcaseGraphs,
      currentGraph: showcaseGraphs[0]!,
      online: true,
    });
    expect(result.source).toBe("IN_CLOUD");
    expect(result.matchedGraph).toBeUndefined();
    expect(result.position).toBe(135);
  });
});
