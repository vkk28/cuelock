import { readFile, writeFile } from "node:fs/promises";
import { alignCaption, buildChapterIndex, buildHoughIndex, matchBm25, matchChapter, voteHough } from "@cuelock/core";

interface PhysicalTrial {
  track: "audio" | "ocr";
  expected: number;
  hough?: number;
  bm25?: number;
  chapter?: number;
  lockMs: number;
}
const lines = [
  "An amber lantern shone over the harbor as waves reached the wharf.",
  "The weary merchant opened a silver lockbox beside the village mill.",
  "Thunder rolled across the orchard and scattered starlings from branches.",
  "The ferryman delivered a sealed letter beneath the northern bridge.",
  "A limestone staircase descended into the cellar of the old fortress.",
  "The astronomer adjusted a brass telescope to follow the bright comet.",
  "A red wagon rattled across the cobblestones toward the mountain inn.",
  "The tailor measured lavender silk and smooth linen for the festival.",
  "A lighthouse beacon marked the entrance to the dangerous channel.",
  "The courier carried a wire-bound notebook toward the frontier station.",
];
const anchors = lines.map((text, index) => ({ position: 400 + index * 63, text }));
const captionResults = [];
for (let index = 0; index < anchors.length; index++) {
  const anchor = anchors[index]!;
  for (const drift of [30, 90, 180]) {
    const applied = index % 2 === 0 ? drift : -drift;
    const start = performance.now();
    const offset = alignCaption(anchor.text, anchor.position - applied, anchors);
    captionResults.push({ expected: applied, offset, elapsedMs: performance.now() - start });
  }
}
const timed = anchors.flatMap((anchor) => anchor.text.match(/\p{L}+/gu)!.map((text, index) => ({
  position: anchor.position + index * 0.7, text,
})));
const hough = buildHoughIndex(timed);
const audioResults = Array.from({ length: 30 }, (_, index) => {
  const anchor = anchors[index % anchors.length]!;
  const original = timed.filter((item) => item.position >= anchor.position && item.position < anchor.position + 20);
  const recognized = original.filter((_, word) => word % 2 === index % 2)
    .filter((_, word) => word !== index % 4).map(({ position, text }) => ({ word: text, micMs: (position - anchor.position) * 1000 }));
  const start = performance.now();
  const result = voteHough(recognized, hough);
  const elapsedMs = performance.now() - start;
  const windowScore = matchBm25(recognized.map((word) => word.word).join(" "), anchors)[0]?.position;
  const expected = anchor.position + (recognized.at(-1)?.micMs ?? 0) / 1000;
  return { hough: result.candidates[0]?.position, windowScore, expected, windowExpected: anchor.position, confidence: result.confidence, elapsedMs };
});
const chapters = lines.map((text, index) => ({ position: index + 1, text }));
const fingerprints = buildChapterIndex(chapters);
const ocrResults = Array.from({ length: 20 }, (_, index) => {
  const chapter = chapters[index % chapters.length]!;
  const transcription = chapter.text.replace(index % 2 ? /[oO]/ : /[iI]/, index % 2 ? "0" : "1");
  const start = performance.now();
  const best = matchChapter(transcription, fingerprints)[0]?.position;
  return { expected: chapter.position, best, elapsedMs: performance.now() - start };
});

const accuracy = <T>(rows: T[], check: (row: T) => boolean) => rows.filter(check).length + "/" + rows.length;
const median = (values: number[]) => values.slice().sort((a, b) => a - b)[Math.floor(values.length / 2)];
const summary = [
  "# Cursor benchmark",
  "",
  "Local synthetic inputs exercise the algorithms. These timings cover matching only.",
  "",
  "| Track | Matches | Median matcher latency |",
  "| --- | ---: | ---: |",
  "| ±30/90/180-second caption drift | " + accuracy(captionResults, (row) => row.offset === row.expected) + " | " + median(captionResults.map((row) => row.elapsedMs))?.toFixed(3) + " ms |",
  "| Dropped-word Hough votes within 2 seconds | " + accuracy(audioResults, (row) => row.hough !== undefined && Math.abs(row.hough - row.expected) <= 2) + " | " + median(audioResults.map((row) => row.elapsedMs))?.toFixed(3) + " ms |",
  "| BM25 matching with the same dropped words | " + accuracy(audioResults, (row) => row.windowScore === row.windowExpected) + " | — |",
  "| Chapter IDF with a simulated OCR substitution | " + accuracy(ocrResults, (row) => row.best === row.expected) + " | " + median(ocrResults.map((row) => row.elapsedMs))?.toFixed(3) + " ms |",
];
const physical = process.argv[2];
if (physical) {
  const records: PhysicalTrial[] = (await readFile(physical, "utf8")).trim().split(/\r?\n/).map((line) => JSON.parse(line));
  const audio = records.filter((trial) => trial.track === "audio");
  const ocr = records.filter((trial) => trial.track === "ocr");
  const residuals = audio.flatMap((trial) => trial.hough === undefined ? [] : [Math.abs(trial.hough - trial.expected)]);
  summary.push("", "## Physical-device trials", "",
    "- Audio Hough matches within two seconds: " + accuracy(audio, (trial) => trial.hough !== undefined && Math.abs(trial.hough - trial.expected) <= 2),
    "- Audio BM25 matches within five seconds: " + accuracy(audio, (trial) => trial.bm25 !== undefined && Math.abs(trial.bm25 - trial.expected) <= 5),
    "- Median audio Hough residual: " + (median(residuals)?.toFixed(2) ?? "unmeasured") + " seconds",
    "- OCR chapter matches: " + accuracy(ocr, (trial) => trial.chapter === trial.expected),
    "- Median end-to-end lock time: " + (median(records.map((trial) => trial.lockMs))?.toFixed(2) ?? "unmeasured") + " ms");
}
await writeFile("eval/reports/cursor_local.md", summary.join("\n") + "\n");
console.log(summary.join("\n"));
