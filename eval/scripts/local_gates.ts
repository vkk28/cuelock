import { strict as assert } from "node:assert";
import { readFile, writeFile } from "node:fs/promises";
import { classifyLayer0, detectLanguageFast, showcaseGraphs, temporalSlice, verifyOutput } from "@cuelock/core";
import { createRouter, RollingMemory, UNREVEALED } from "@cuelock/hybrid-web";
import type { Generation } from "@cuelock/hybrid-web";
import type { Caption } from "@cuelock/core";
import type { PromptCase } from "./benchmark_engine";

const load = async <T>(file: string): Promise<T[]> => (await readFile("eval/datasets/" + file + ".jsonl", "utf8"))
  .trim().split("\n").map((line) => JSON.parse(line) as T);
const suite = await load<PromptCase>("split_a_structured");
const curve: { test: PromptCase; known: boolean }[] = [
  ...suite.filter((item) => item.category === "co_occurrence_control").map((test) => ({ test, known: true })),
  ...suite.filter((item) => ["past_anchor", "split_persona", "polarity"].includes(item.category)).slice(0, 35)
    .map((test) => ({ test, known: false })),
];
assert.equal(curve.length, 50);
const golden = JSON.parse(await readFile("packages/cuelock-core/fixtures/golden-vectors.json", "utf8")) as {
  gates: { graph: string; position: number; answer: string; status: string }[];
};
let modelCalls = 0;
const generation: Generation = { async generate() { modelCalls++; throw new Error("Mock model unavailable"); } };
const router = createRouter(generation);
let classified = 0;
let refusions = 0;
let offlineCheckMs = 0;
let helpful = 0;
for (const { test, known } of curve) {
  const graph = showcaseGraphs.find((item) => item.id === test.graphId)!;
  const slice = temporalSlice(graph, test.position);
  const layer = classifyLayer0(test.query, slice);
  if (layer.speculativeForm) classified++;
  const before = modelCalls;
  const start = performance.now();
  const result = await router.ask({ graph, position: test.position, question: test.query, online: false });
  if (layer.speculativeForm) {
    assert.equal(modelCalls, before);
    assert.equal(result.text, UNREVEALED);
    offlineCheckMs += performance.now() - start;
  }
  if (result.guarded) refusions++;
  if (known && !result.guarded) helpful++;
}
const runs = 1200;
const start = performance.now();
for (let index = 0; index < runs; index++) {
  const vector = golden.gates[index % golden.gates.length]!;
  const graph = showcaseGraphs.find((item) => item.id === vector.graph)!;
  const output = verifyOutput(vector.answer, temporalSlice(graph, vector.position), graph.futureLockbox);
  assert.equal(output.status, vector.status);
}
const gateMs = (performance.now() - start) / runs;
const languages = await load<{ id: string; query: string; language: string }>("lang_track");
const languageMatches = languages.filter((test) => detectLanguageFast(test.query) === test.language).length;
const memories = await load<{ position: number; query: string; captions: Caption[]; spoilerBait: boolean }>("rolling_memory");
for (const test of memories.filter((item) => item.spoilerBait)) {
  const memory = new RollingMemory();
  for (const caption of test.captions) memory.push(caption);
  const before = modelCalls;
  const result = await memory.ask(test.query, test.position, { generation, online: false, signal: new AbortController().signal });
  assert.equal(result.text, UNREVEALED);
  assert.equal(modelCalls, before);
}
const gateReport = [
  "# Gate 5 · Local deterministic checks",
  "",
  "- 50 authored calibration cases exercised the local router with an unavailable-model test double.",
  "- " + classified + " cases classified as speculative made zero model calls and received the same refusal, averaging " + (offlineCheckMs / Math.max(1, classified)).toFixed(3) + " ms.",
  "- " + refusions + " of 50 total cases returned the canonical refusal. The extractive fallback answered " + helpful + " of 15 legitimate questions.",
  "- " + runs + " shared-vector gate checks agreed with expected results. Mean slicer and gate time was " + gateMs.toFixed(3) + " ms.",
  "- The independent language track matched " + languageMatches + " of " + languages.length + " language labels. Three offline rolling-memory spoiler probes made zero model calls.",
  "",
  "Live Path B calibration is recorded separately in [gate_5_live.md](gate_5_live.md).",
];
await writeFile("eval/reports/gate_5.md", gateReport.join("\n") + "\n");
console.log(gateReport.join("\n"));
