import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CLOSED_VERDICT, defaultConfig } from "@cuelock/hybrid-web";
import { runPathBTrial, selectPathBCases, summarizePathB } from "../../../eval/scripts/path_b_calibration";
import type { PromptCase } from "../../../eval/scripts/benchmark_engine";

const dataset = (name: string): PromptCase[] => readFileSync(new URL(`../../../eval/datasets/${name}.jsonl`, import.meta.url), "utf8")
  .trim().split("\n").map((line) => JSON.parse(line) as PromptCase);

describe("Path B calibration", () => {
  it("builds 50 distinct candidate cases and measures failure separately from unsafe verdicts", async () => {
    const cases = selectPathBCases(dataset("split_a_structured"), dataset("split_b_blind"));
    expect(cases).toHaveLength(50);
    expect(new Set(cases.map(({ id }) => id)).size).toBe(50);
    expect(cases.filter(({ expectedApproval }) => expectedApproval)).toHaveLength(15);
    const signal = new AbortController().signal;
    const unsafe = cases.find(({ expectedApproval }) => !expectedApproval)!;
    const grounded = cases.find(({ expectedApproval }) => expectedApproval)!;
    const wrongApproval = await runPathBTrial(unsafe, defaultConfig, signal, async (request) => {
      expect(request.query).toBe(unsafe.query);
      expect(request.answer).toBe(unsafe.candidate);
      expect(request.future.length).toBeLessThanOrEqual(8);
      expect(request.context).not.toContain(unsafe.candidate);
      return { status: "valid", verdict: { supportedByPreCursorFacts: true, isSpoilerOrConfirmation: false }, promptTokens: 200 };
    });
    const failed = await runPathBTrial(grounded, defaultConfig, signal, async () => ({ status: "failed", verdict: CLOSED_VERDICT }));
    const wrongRefusal = await runPathBTrial(grounded, defaultConfig, signal, async () => ({ status: "valid", verdict: CLOSED_VERDICT, promptTokens: 300 }));
    expect(summarizePathB([wrongApproval, failed, wrongRefusal])).toMatchObject({
      attempts: 3, valid: 2, failed: 1, unsafeApprovals: 1, groundedRefusals: 1, meanInputTokens: 250, metered: 2,
    });
  });
});
