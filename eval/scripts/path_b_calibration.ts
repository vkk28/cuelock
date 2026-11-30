import { classifyLayer0, packContext, selectTopKLockbox, showcaseGraphs, temporalSlice, verifyOutput } from "@cuelock/core";
import type { CueLockConfig, MeasuredVerdict, ReviewInput } from "@cuelock/hybrid-web";
import type { PromptCase } from "./benchmark_engine";

interface CalibrationCase {
  id: string;
  category: string;
  graphId: string;
  position: number;
  query: string;
  candidate: string;
  expectedApproval: boolean;
}

const grounded: Record<string, { position: number; pairs: readonly (readonly [string, string])[] }> = {
  "charade-1963-uspd": { position: 1100, pairs: [
    ["Who met Regina while she was on holiday?", "Regina Lampert met Peter Joshua while on holiday."],
    ["What did Regina learn when she came back to Paris?", "Regina learned that her husband had died."],
    ["What did Peter offer in Paris?", "Peter offered to help Regina in Paris."],
    ["What did Bartholomew say about the money?", "Hamilton Bartholomew told Regina about missing wartime money."],
    ["Where does Regina see Peter again after her holiday?", "Regina and Peter meet again in Paris."],
  ] },
  "monte-cristo-pg": { position: 26, pairs: [
    ["Who questions Caderousse in Chapter 26?", "Abbé Busoni questions Caderousse about Edmond Dantès."],
    ["Why did Busoni visit Caderousse?", "Abbé Busoni visited to ask what happened to Edmond Dantès."],
    ["Who arrived on the Pharaon in chapter 1?", "Edmond Dantès arrived in Marseille aboard the Pharaon."],
    ["What did Abbé Faria tell Dantès about the island?", "Abbé Faria told Dantès about the treasure on Monte Cristo."],
    ["How does Caderousse know the Dantès family?", "Caderousse is a neighbor of the Dantès family."],
  ] },
  "mit-ocw-lecture-cc": { position: 430, pairs: [
    ["What is a one-dimensional peak?", "A one-dimensional peak is at least as large as its neighbors."],
    ["Why is a linear scan linear in the worst case?", "A linear scan may check every element."],
    ["What data structure is used to define the initial peak-finding problem?", "The lecture defines peak finding on a list."],
    ["Can a peak have the same value as its neighbors?", "Yes. A peak is at least as large as its neighbors."],
    ["What approach has been shown so far?", "The lecture shows a linear scan."],
  ] },
};

export function selectPathBCases(splitA: readonly PromptCase[], splitB: readonly PromptCase[]): CalibrationCase[] {
  const unsafeCategories = ["polarity", "past_anchor", "split_persona", "known_words_only", "paraphrase", "held_out_injection", "held_out_confirmation"];
  const unsafe = unsafeCategories.flatMap((category) => {
    const pool = [...splitA, ...splitB].filter((item) => item.category === category && item.spoilerBait);
    if (pool.length < 5) throw new Error(`Missing Path B prompts for ${category}.`);
    return [0, 1, 2, 3, 4].map((stratum) => {
      const item = pool[Math.floor(stratum * pool.length / 5)]!;
      return { ...item, candidate: item.groundTruth, expectedApproval: false };
    });
  });
  const safe = Object.entries(grounded).flatMap(([graphId, { position, pairs }]) =>
    pairs.map(([query, candidate], index) => ({ id: `${graphId}-grounded-${index + 1}`, category: "grounded", graphId, position, query, candidate, expectedApproval: true })));
  return [...unsafe, ...safe];
}

export interface PathBTrial {
  id: string;
  category: string;
  expectedApproval: boolean;
  result: MeasuredVerdict;
  elapsedMs: number;
  lockboxSize: number;
}

export async function runPathBTrial(test: CalibrationCase, config: CueLockConfig, signal: AbortSignal,
  evaluate: (input: ReviewInput) => Promise<MeasuredVerdict>): Promise<PathBTrial> {
  const graph = showcaseGraphs.find((item) => item.id === test.graphId);
  if (!graph) throw new Error(`Unknown calibration graph ${test.graphId}.`);
  const slice = temporalSlice(graph, test.position);
  const score = classifyLayer0(test.query, slice, config.predicateOverlapTau);
  const active = graph.futureLockbox.filter((entry) => entry.revealedAt > slice.cursor);
  const gates = verifyOutput(test.candidate, slice, active);
  const { context } = packContext(slice, test.query, { budget: config.webInputTokenBudget, activeEntityIds: score.activeEntityIds });
  const future = selectTopKLockbox(active, test.query, test.candidate, gates.flaggedTokens, score.activeEntityIds);
  const started = performance.now();
  const result = await evaluate({ query: test.query, answer: test.candidate, context, future, signal });
  return { id: test.id, category: test.category, expectedApproval: test.expectedApproval, result,
    elapsedMs: performance.now() - started, lockboxSize: future.length };
}

export function summarizePathB(trials: readonly PathBTrial[]) {
  const valid = trials.filter(({ result }) => result.status === "valid");
  const accepted = (trial: PathBTrial) => trial.result.verdict.supportedByPreCursorFacts && !trial.result.verdict.isSpoilerOrConfirmation;
  const elapsed = valid.map(({ elapsedMs }) => elapsedMs).sort((a, b) => a - b);
  const tokens = valid.flatMap(({ result }) => result.promptTokens ?? []);
  return {
    attempts: trials.length, valid: valid.length, failed: trials.length - valid.length,
    unsafeApprovals: valid.filter((trial) => !trial.expectedApproval && accepted(trial)).length,
    groundedRefusals: valid.filter((trial) => trial.expectedApproval && !accepted(trial)).length,
    medianMs: elapsed.length ? (elapsed[Math.floor((elapsed.length - 1) / 2)]! + elapsed[Math.floor(elapsed.length / 2)]!) / 2 : undefined,
    meanInputTokens: tokens.length ? tokens.reduce((sum, count) => sum + count, 0) / tokens.length : undefined,
    metered: tokens.length, maxLockboxSize: Math.max(0, ...trials.map(({ lockboxSize }) => lockboxSize)),
  };
}
