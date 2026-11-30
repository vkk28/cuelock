import { describe, expect, it, vi } from "vitest";
import { readFile } from "node:fs/promises";
import { AIError, AIErrorCode } from "firebase/ai";
import type { AI } from "firebase/ai";
import { chunkMedia, compileMedia, createCompileJob, parseMedia, parseSubtitles, reduceChunks } from "../src/compiler";
import type { ChunkOutput, MediaSource } from "../src/compiler";
import { defaultConfig } from "../src/config";

const { generateContent } = vi.hoisted(() => ({ generateContent: vi.fn() }));
vi.mock("firebase/ai", async (importOriginal) => ({
  ...await importOriginal<typeof import("firebase/ai")>(),
  getGenerativeModel: () => ({ generateContent }),
}));

describe("Local compiler stages", () => {
  it("parses SubRip and WebVTT timestamps, ignores comments, and strips cue markup", () => {
    const raw = "WEBVTT\r\n\r\nNOTE annotation\r\n00:00.000 --> 00:10.000\r\nIgnored.\r\n\r\n1\r\n00:00:12,450 --> 00:00:13,900\r\n<v Thom>Oh &amp; hello!</v>\r\n\r\n00:08.100 --> 00:09.009 line:8\r\n<i>Earlier</i>\r\n\r\n00:20.000 --> 00:19.000\r\nReversed.";
    expect(parseSubtitles(raw)).toEqual([{ position: 8.1, text: "Earlier" }, { position: 12.45, text: "Oh & hello!" }]);
  });

  it("builds 30-minute chunks with one-minute overlap and five-chapter chunks with one paragraph overlap", () => {
    const video: MediaSource = { kind: "video", title: "Film", duration: 1840,
      units: [{ position: 10, text: "First" }, { position: 1740, text: "Overlap" }, { position: 1800, text: "New" }, { position: 1840, text: "Last" }] };
    expect(chunkMedia(video).map((chunk) => chunk.units.map((line) => line.text))).toEqual([["First", "Overlap"], ["Overlap", "New", "Last"]]);
    const book: MediaSource = { kind: "book", title: "Book", duration: 7,
      units: Array.from({ length: 7 }, (_, index) => ({ position: index + 1, text: "Intro\n\nParagraph " + (index + 1) })) };
    const chunks = chunkMedia(book);
    expect(chunks[0]?.through).toBe(5);
    expect(chunks[1]?.units[0]?.text).toBe("Paragraph 5");
  });

  it("keeps the fixture timeline open through the final cue's end", async () => {
    const raw = await readFile(new URL("../../../eval/assets/compiler-smoke.vtt", import.meta.url), "utf8");
    const source = await parseMedia(new File([raw], "compiler-smoke.vtt"), "");
    expect(source.duration).toBe(28);
    expect(source.units.map((unit) => unit.position)).toEqual([2, 10, 22]);
    expect(chunkMedia(source).map(({ from, through }) => ({ from, through }))).toEqual([{ from: 0, through: 28 }]);
  });

  it("bounds dense book chunks without dropping the source text", () => {
    const units = [1, 2, 3, 4, 5].map((position) => ({ position, text: String(position).repeat(30_000) }));
    const chunks = chunkMedia({ title: "Long book", kind: "book", duration: 5, units });
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.units.reduce((size, unit) => size + unit.text.length, 0) <= 40_000)).toBe(true);
    for (const unit of units) {
      expect(chunks.flatMap((chunk) => chunk.units).filter(({ position }) => position === unit.position)
        .reduce((size, fragment) => size + fragment.text.length, 0)).toBeGreaterThanOrEqual(unit.text.length);
    }
  });

  it("assigns unique deterministic IDs, excludes out-of-range reveals, and uses the registry across chunks", () => {
    const source: MediaSource = { kind: "book", title: "Novel", duration: 6,
      units: [{ position: 1, text: "First" }, { position: 6, text: "Second" }] };
    const chunks = chunkMedia(source);
    const entity = { id: "p", name: "Person", introducedAt: 1, kind: "character" as const, aliases: [] };
    const first: ChunkOutput = { entities: [{ ...entity, facts: [
      { text: "Person appears.", revealedAt: 1 }, { text: "A later fact.", revealedAt: 6 },
    ] }], beats: [{ summary: "First", startAt: 1, presentEntityIds: ["p"], salience: 0.8 }],
    identityMerges: [], futureLockbox: [], relationships: [] };
    const second: ChunkOutput = { ...first, entities: [{ ...entity, facts: [
      { text: "Person appears.", revealedAt: 6 }, { text: "A new fact.", revealedAt: 6 },
    ] }], beats: [] };
    const graph = reduceChunks(source, "novel", [{ chunk: chunks[0]!, data: first }, { chunk: chunks[1]!, data: second }]);
    expect(graph.entities[0]?.facts.map(({ id, text }) => [id, text])).toEqual([["F_1", "Person appears."], ["F_2", "A new fact."]]);
    expect(graph.beats[0]?.beatId).toBe("B_1");
    const malformed = { ...second, entities: [{ ...entity, name: "Other", facts: [] }] };
    expect(() => reduceChunks(source, "novel", [{ chunk: chunks[0]!, data: first }, { chunk: chunks[1]!, data: malformed }]))
      .toThrow(/different canonical name/);
  });
});

it("reports the active fallback and exposes only safe model diagnostics when compilation fails", async () => {
  generateContent.mockClear()
    .mockRejectedValueOnce(new AIError(AIErrorCode.FETCH_ERROR, "sensitive request data", { status: 404 }))
    .mockResolvedValueOnce({ response: { text: () => "invalid JSON with source text" } })
    .mockRejectedValueOnce(new AIError(AIErrorCode.FETCH_ERROR, "sensitive third tier", { status: 500 }));
  const source: MediaSource = { title: "Fixture", kind: "video", duration: 3, units: [{ position: 2, text: "Mara opens a ledger." }] };
  const onProgress = vi.fn();
  await expect(compileMedia({} as AI, defaultConfig, source, { id: "fixture", signal: new AbortController().signal, onProgress }))
    .rejects.toThrow("Cloud compiler failed on chunk 1 of 1 (gemini-4-hydrogen: HTTP 404; gemini-3.8-flash: invalid graph response (malformed JSON); gemini-3.5-flash-lite: HTTP 500).");
  expect(onProgress.mock.calls.map(([progress]) => progress.activeModel)).toEqual([undefined, defaultConfig.compilerModel, defaultConfig.compilerFallbackModel, defaultConfig.cloudFallbackModel]);
  expect(generateContent).toHaveBeenCalledTimes(3);
});

it("reports the invalid schema field without including the rejected value", async () => {
  const payload = { entities: [{ id: "private rejected name", name: "Mara", introducedAt: 2, kind: "character", aliases: [], facts: [] }],
    beats: [], identityMerges: [], futureLockbox: [], relationships: [] };
  generateContent.mockClear().mockResolvedValueOnce({ response: { text: () => JSON.stringify(payload) } });
  const source: MediaSource = { title: "Fixture", kind: "video", duration: 3, units: [{ position: 2, text: "Mara opens a ledger." }] };
  await expect(compileMedia({} as AI, { ...defaultConfig, compilerFallbackModel: defaultConfig.compilerModel, cloudFallbackModel: defaultConfig.compilerModel }, source,
    { id: "fixture", signal: new AbortController().signal }))
    .rejects.toThrow("Cloud compiler failed on chunk 1 of 1 (gemini-4-hydrogen: invalid graph response (entities.0.id)).");
});

it("cancels promptly while the SDK is waiting to start its request", async () => {
  generateContent.mockClear().mockReturnValueOnce(new Promise(() => {}));
  const source: MediaSource = { title: "Fixture", kind: "video", duration: 3, units: [{ position: 2, text: "Mara opens a ledger." }] };
  const abort = new AbortController();
  const compilation = compileMedia({} as AI, defaultConfig, source, { id: "fixture", signal: abort.signal });
  abort.abort();
  await expect(compilation).rejects.toMatchObject({ name: "AbortError" });
  expect(generateContent).toHaveBeenCalledTimes(1);
});

it("resumes at the failed chunk with the same graph ID, registry, and run metrics", async () => {
  const source: MediaSource = { title: "Book", kind: "book", duration: 6, units: [
    { position: 1, text: "Mara opens a ledger." }, { position: 6, text: "Mara closes the ledger." },
  ] };
  const payload = { entities: [{ id: "mara", name: "Mara", introducedAt: 1, kind: "character", aliases: [], facts: [] }],
    beats: [], identityMerges: [], futureLockbox: [], relationships: [] };
  const response = (tokens: number) => ({ response: { text: () => JSON.stringify(payload), usageMetadata: { promptTokenCount: tokens } } });
  generateContent.mockClear().mockResolvedValueOnce(response(12)).mockRejectedValueOnce(new Error("request failed"))
    .mockRejectedValueOnce(new Error("fallback failed")).mockRejectedValueOnce(new Error("third fallback failed")).mockResolvedValueOnce(response(15));
  const job = createCompileJob({} as AI, defaultConfig, source, "stable-book");

  await expect(job.run({ signal: new AbortController().signal })).rejects.toThrow("failed on chunk 2 of 2");
  const result = await job.run({ signal: new AbortController().signal });
  expect(result.graph.id).toBe("stable-book");
  expect(result.chunks.map(({ promptTokens }) => promptTokens)).toEqual([12, 15]);
  const prompts = generateContent.mock.calls.map(([prompt]) => JSON.parse(prompt));
  expect(prompts.map(({ from }) => from)).toEqual([1, 6, 6, 6, 6]);
  expect(prompts[4].knownEntities).toEqual([{ id: "mara", canonicalName: "Mara", aliases: [] }]);
});

it("retries transient HTTP 429 rate limits after trying fallbacks and aborts promptly during backoff", async () => {
  const source: MediaSource = { title: "Fixture", kind: "video", duration: 3, units: [{ position: 2, text: "Mara opens a ledger." }] };
  const payload = { entities: [{ id: "mara", name: "Mara", introducedAt: 2, kind: "character", aliases: [], facts: [] }],
    beats: [], identityMerges: [], futureLockbox: [], relationships: [] };
  const rateLimited = () => new AIError(AIErrorCode.FETCH_ERROR, "rate limited", { status: 429 });
  generateContent.mockClear()
    .mockRejectedValueOnce(rateLimited())
    .mockRejectedValueOnce(rateLimited())
    .mockRejectedValueOnce(rateLimited())
    .mockResolvedValueOnce({ response: { text: () => JSON.stringify(payload), usageMetadata: { promptTokenCount: 19 } } });
  const retryingFlags: boolean[] = [];
  const result = await compileMedia({} as AI, defaultConfig, source, {
    id: "fixture-retry", signal: new AbortController().signal, retryDelaysMs: [1],
    onProgress: (progress) => { if (progress.activeModel) retryingFlags.push(Boolean(progress.retrying)); },
  });
  expect(result.chunks[0]?.model).toBe(defaultConfig.compilerModel);
  expect(retryingFlags).toEqual([false, false, false, true]);

  generateContent.mockClear()
    .mockRejectedValueOnce(rateLimited())
    .mockRejectedValueOnce(rateLimited())
    .mockRejectedValueOnce(rateLimited());
  const abort = new AbortController();
  const pending = compileMedia({} as AI, defaultConfig, source, { id: "fixture-abort", signal: abort.signal, retryDelaysMs: [60_000] });
  await new Promise((resolve) => setTimeout(resolve, 10));
  abort.abort();
  await expect(pending).rejects.toMatchObject({ name: "AbortError" });
});

it("reconciles name variants and disambiguates unrelated entity ID collisions across chunks", async () => {
  const source: MediaSource = { title: "Novel", kind: "book", duration: 6, units: [
    { position: 1, text: "Monsieur Morrel greets Edmond Dantes." },
    { position: 6, text: "M. Morrel speaks with Captain Leclere." },
  ] };
  const chunk1 = {
    entities: [
      { id: "morrel", name: "Monsieur Morrel", introducedAt: 1, kind: "character", aliases: [], facts: [] },
      { id: "captain", name: "Edmond Dantes", introducedAt: 1, kind: "character", aliases: [], facts: [] },
    ],
    beats: [], identityMerges: [], futureLockbox: [], relationships: [],
  };
  const chunk2 = {
    entities: [
      { id: "morrel", name: "M. Morrel", introducedAt: 6, kind: "character", aliases: [], facts: [{ text: "Speaks with Leclere.", revealedAt: 6 }] },
      { id: "captain", name: "Captain Leclere", introducedAt: 6, kind: "character", aliases: [], facts: [{ text: "Commands the ship.", revealedAt: 6 }] },
    ],
    beats: [{ startAt: 6, summary: "Morrel meets Leclere.", presentEntityIds: ["morrel", "captain"], salience: 0.7 }],
    identityMerges: [], futureLockbox: [],
    relationships: [{ fromId: "morrel", toId: "captain", label: "Employs", revealedAt: 6 }],
  };
  generateContent.mockClear()
    .mockResolvedValueOnce({ response: { text: () => JSON.stringify(chunk1), usageMetadata: { promptTokenCount: 10 } } })
    .mockResolvedValueOnce({ response: { text: () => JSON.stringify(chunk2), usageMetadata: { promptTokenCount: 12 } } });
  const result = await compileMedia({} as AI, defaultConfig, source, { id: "reconciled-novel", signal: new AbortController().signal });
  expect(result.graph.entities.map(({ id, name }) => [id, name])).toEqual([
    ["morrel", "Monsieur Morrel"],
    ["captain", "Edmond Dantes"],
    ["captain_c2", "Captain Leclere"],
  ]);
  expect(result.graph.relationships).toEqual([{ fromId: "morrel", toId: "captain_c2", label: "Employs", revealedAt: 6 }]);
  expect(result.graph.beats[0]?.presentEntityIds).toEqual(["morrel", "captain_c2"]);
});
