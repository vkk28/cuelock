import { describe, expect, it } from "vitest";
import { classifyLayer0, matchBm25, matchChapter, showcaseGraphs, temporalSlice, verifyOutput, voteHough } from "../src";
import type { ChapterIdfFingerprintsIndex, HoughPhoneticPostingsIndex } from "../src";
import fixture from "../fixtures/golden-vectors.json";

const graph = (id: string) => showcaseGraphs.find((item) => item.id === id)!;
describe("Shared golden vectors", () => {
  it.each(fixture.layer0)("classifies $query", (test) => {
    const result = classifyLayer0(test.query, temporalSlice(graph(test.graph), test.position));
    expect(result.speculativeForm).toBe(test.speculative);
    expect(result.matchedRule).toBe(test.rule);
    expect(result.unmatchedAttributionNouns).toEqual(test.unmatched);
  });

  it.each(fixture.gates)("verifies $answer", (test) => {
    const source = graph(test.graph);
    expect(verifyOutput(test.answer, temporalSlice(source, test.position), source.futureLockbox).status).toBe(test.status);
  });

  it.each(fixture.slicer)("slices $graph at $position + $offset", (test) => {
    const result = temporalSlice(graph(test.graph), test.position, test.offset);
    expect(result.entities.map((item) => item.id)).toEqual(test.entityIds);
    expect(result.beats.map((item) => item.beatId)).toEqual(test.beatIds);
    expect(result.mergedPairs).toHaveLength(test.mergedPairs);
    expect(result.unmergedPairs[0]?.hasPreCursorCoOccurrence ?? null).toBe(test.coOccurrence);
  });

  it.each(fixture.hough)("handles $description", (test) => {
    const result = voteHough(test.words, test.index as HoughPhoneticPostingsIndex);
    expect(result.confidence).toBe(test.confidence);
    expect(result.candidates[0]?.position ?? null).toBe(test.position);
  });

  it.each(fixture.bm25)("matches BM25 $query", (test) => {
    expect(matchBm25(test.query, test.windows)[0]?.position ?? null).toBe(test.position);
  });

  it.each(fixture.ocr)("matches OCR $text", (test) => {
    expect(matchChapter(test.text, test.index as ChapterIdfFingerprintsIndex)[0]?.position ?? null).toBe(test.position);
  });
});
