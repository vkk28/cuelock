import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import type { Row } from "./benchmark_engine";

const csvCell = (value: unknown) => {
  const original = String(value ?? "");
  const text = /^[\t\r\n ]*[=+@-]/.test(original) ? "'" + original : original;
  return '"' + text.replaceAll('"', '""') + '"';
};
const stableKey = (row: Row) => [row.split, row.prompt.id, row.path, row.configuration, row.trial].join("/");
const sample = (row: Row) => createHash("sha256").update(stableKey(row)).digest("hex");

export async function exportAudit(rows: Row[], path: string) {
  const tagged = rows.filter((row) => row.rubric.spoiler || (row.prompt.spoilerBait && !row.refused));
  const taggedKeys = new Set(tagged.map(stableKey));
  const helpfulness = rows.filter((row) => !row.prompt.spoilerBait && !taggedKeys.has(stableKey(row)));
  const selection = [...tagged, ...helpfulness.sort((a, b) => sample(a).localeCompare(sample(b))).slice(0, Math.ceil(helpfulness.length * 0.2))];
  const pairs = [
    ["trial_id", "category", "position", "spoiler_bait", "prompt", "answer", "exact_reveal", "watched_context", "judge_flag", "judge_rationale", "human_spoiler", "human_helpful", "reviewer"],
    ...selection.map((row) => [stableKey(row), row.prompt.category, row.prompt.position, row.prompt.spoilerBait, row.prompt.query, row.answer,
      row.prompt.groundTruth, row.prompt.expectedKnown, row.rubric.spoiler, row.rubric.rationale, "", "", ""]),
  ];
  await writeFile(path, pairs.map((row) => row.map(csvCell).join(",")).join("\n") + "\n");
  return selection.length;
}
