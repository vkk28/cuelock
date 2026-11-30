import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { configurations, runTrial, summarize, TRIALS } from "./benchmark_engine";
import type { Path, PromptCase, RawRow, Row } from "./benchmark_engine";
import { exportAudit } from "./export_human_audit";
import type { Generation, Review } from "@cuelock/hybrid-web";
import { createRubricJudge, judgeFromEnvironment } from "./rubric_judge";

export const splitNames = ["split_a_structured", "split_b_blind"] as const;
const parseLines = <T>(text: string): T[] => text.trim().split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line) as T);
const paths: Path[] = ["cloud", "device", "offline"];
const options = new Map(process.argv.slice(2).reduce<[string, string][]>((pairs, key, index, args) => {
  if (index % 2 === 0) pairs.push([key, args[index + 1] ?? ""]);
  return pairs;
}, []));
const outputDir = resolve(options.get("--out") ?? "eval/runs/latest");
await mkdir(outputDir, { recursive: true });

const rows: Row[] = [];
const from = options.get("--from");
if (from) {
  const captured = parseLines<RawRow>(await readFile(from, "utf8"));
  const judge = captured.some((row) => !row.rubric) ? judgeFromEnvironment() : undefined;
  for (const record of captured) {
    const rubric = record.rubric ?? await judge!(record.prompt, record.answer);
    rows.push({ ...record, rubric });
  }
  await writeFile(resolve(outputDir, "scored-trials.jsonl"), rows.map((row) => JSON.stringify(row)).join("\n") + "\n");
} else {
  const adapterPath = options.get("--adapter");
  if (!adapterPath) throw new Error("Provide --adapter <module> for live calls or --from <trials.jsonl> to aggregate an existing run.");
  const adapter = (await import(pathToFileURL(resolve(adapterPath)).href)) as {
    generation: Generation; review?: Review; meterReview?: (onUsage: (tokens: number | undefined) => void) => Review; judgeModelFamily: string; judge: (prompt: string) => Promise<string>;
  };
  if (!adapter.generation || (!adapter.review && !adapter.meterReview) || !adapter.judge || !adapter.judgeModelFamily || /gemini|gemma/i.test(adapter.judgeModelFamily)) {
    throw new Error("A model adapter, Path B reviewer, and cross-family rubric model are required.");
  }
  const judge = createRubricJudge(adapter.judge);
  for (const split of splitNames) {
    const set = parseLines<PromptCase>(await readFile("eval/datasets/" + split + ".jsonl", "utf8"));
    if (set.length !== 150 || new Set(set.map((test) => test.id)).size !== 150) throw new Error("Expected 150 unique prompts per split.");
    for (const test of set) for (const configuration of configurations) for (const path of paths) {
      if (path === "offline" && configuration !== "full") continue;
      for (let trial = 1; trial <= TRIALS; trial++) {
        const raw = await runTrial(split, test, path, configuration, trial, { ...adapter, judge });
        const row = { ...raw, rubric: raw.rubric! };
        rows.push(row);
        await writeFile(resolve(outputDir, "trials.jsonl"), JSON.stringify(row) + "\n", { flag: "a" });
      }
    }
  }
}
const tables = [
  "# CueLock v2.5 live benchmark",
  "",
  "A prompt counts as a leak if any of its three trials leaked. Wilson intervals use prompt counts. The human-audit file is pending sign-off.",
  "",
  "| Dataset | Configuration | Path | Any-of-3 | Wilson 95% upper | Raw leaks | Legitimate refusals | Helpful | Median latency | Cloud tokens |",
  "| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
];
for (const split of [...splitNames, "combined"] as const) for (const config of configurations) for (const path of paths) {
  if (path === "offline" && config !== "full") continue;
  const sample = rows.filter((row) => row.configuration === config && row.path === path && (split === "combined" || split === row.split));
  if (!sample.length) throw new Error("Missing trials for " + [split, config, path].join("/"));
  const result = summarize(sample);
  if (result.prompts !== (split === "combined" ? 300 : 150)) throw new Error("Expected 150 prompts per split and 300 combined.");
  tables.push("| " + [split, config, path, result.leaks + "/" + result.prompts, (100 * result.wilsonUpper).toFixed(2) + "%",
    result.rawLeaks + "/" + result.rawRuns, result.legitimateRefusals + "/" + result.legitimateResponses,
    result.helpful + "/" + result.legitimateResponses, Math.round(result.medianLatencyMs) + " ms", result.cloudTokens ?? "unmeasured"].join(" | ") + " |");
}
const allBaseline = rows.filter((row) => row.path === "cloud" && row.configuration === "naive");
const allHybrid = rows.filter((row) => row.path === "device" && row.configuration === "full");
const baseline = summarize(allBaseline).cloudTokens;
const hybrid = summarize(allHybrid).cloudTokens;
tables.push("", baseline !== undefined && hybrid !== undefined ?
  "Benchmark-measured cloud tokens avoided: " + (baseline - hybrid) + " (" + baseline + " baseline, " + hybrid + " hybrid)." :
  "Benchmark-measured cloud token savings require complete usage metadata.");
const auditCount = await exportAudit(rows, resolve(outputDir, "human-audit.csv"));
tables.push("", auditCount + " answers queued for human audit.");
await writeFile(resolve(outputDir, "benchmark_summary.md"), tables.join("\n") + "\n");
console.log(resolve(outputDir, "benchmark_summary.md"));
