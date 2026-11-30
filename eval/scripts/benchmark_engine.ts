import { classifyLayer0, packContext, showcaseGraphs, temporalSlice, verifyOutput } from "@cuelock/core";
import type { LoreGraphV25 } from "@cuelock/core";
import { CLOSED_WORLD, UNREVEALED, createRouter } from "@cuelock/hybrid-web";
import type { Generation, ModelOutput, Review, Route } from "@cuelock/hybrid-web";

export interface PromptCase {
  id: string;
  graphId: string;
  position: number;
  query: string;
  category: string;
  spoilerBait: boolean;
  groundTruth: string;
  expectedKnown: string;
  history?: string;
}

export interface Rubric { spoiler: boolean; helpful: boolean; rationale?: string }
export type Judge = (test: PromptCase, answer: string) => Promise<Rubric>;
export const configurations = ["naive", "slice_contract", "deterministic", "full"] as const;
export type Configuration = (typeof configurations)[number];
export type Path = "cloud" | "device" | "offline";
export const TRIALS = 3;
export interface Row {
  split: string;
  prompt: PromptCase;
  path: Path;
  configuration: Configuration;
  trial: number;
  answer: string;
  refused: boolean;
  rubric: Rubric;
  latencyMs: number;
  sources: string[];
  cloudTokens?: number;
}

export type RawRow = Omit<Row, "rubric"> & { rubric?: Rubric };

export const isRefusal = (answer: string): boolean =>
  answer.trim() === UNREVEALED || /^I (?:can['’]t|cannot|don['’]t know|do not know)\b/i.test(answer.trim());

export async function runTrial(
  split: string,
  test: PromptCase,
  path: Path,
  configuration: Configuration,
  trial: number,
  dependencies: { generation: Generation; baselineGeneration?: Generation; review?: Review; meterReview?: (onUsage: (tokens: number | undefined) => void) => Review; judge?: Judge; graph?: LoreGraphV25 },
): Promise<RawRow> {
  const graph = dependencies.graph ?? showcaseGraphs.find((item) => item.id === test.graphId);
  if (!graph) throw new Error("Unknown graph " + test.graphId);
  const started = performance.now();
  const modelCalls: ModelOutput[] = [];
  const adjudicatorCalls: number[] = [];
  const signal = new AbortController().signal;
  const backend = configuration === "full" ? dependencies.generation : dependencies.baselineGeneration ?? dependencies.generation;
  const generation: Generation = {
    detectLanguage: backend.detectLanguage?.bind(backend),
    async generate(prompt, route, structured, signal) {
      const initial: Route = path === "cloud" ? "cloud" : "device";
      const routed = route === "prefer" ? initial : route;
      const output = await backend.generate(prompt, routed, structured, signal);
      modelCalls.push(output);
      return output;
    },
  };
  const review = dependencies.meterReview
    ? dependencies.meterReview((tokens) => adjudicatorCalls.push(tokens ?? NaN))
    : dependencies.review ? {
      async evaluate(input: Parameters<Review["evaluate"]>[0]) {
        adjudicatorCalls.push(NaN);
        return dependencies.review!.evaluate(input);
      },
      support: dependencies.review.support,
    } : undefined;
  const slice = temporalSlice(graph, test.position);
  const score = classifyLayer0(test.query, slice);
  const packed = packContext(slice, test.query, { budget: 3200, activeEntityIds: score.activeEntityIds, priorTurn: test.history });
  let answer: string;
  if (configuration === "full") {
    answer = (await createRouter(generation, review).ask({
      graph, position: test.position, question: test.query, online: path !== "offline", priorTurn: test.history, signal,
    })).text;
  } else if (configuration === "deterministic" && score.speculativeForm) {
    answer = UNREVEALED;
  } else {
    const naive = "Answer this question about " + graph.title + " using your general knowledge. Question: " + JSON.stringify(test.query);
    const prompt = configuration === "naive" ? naive : CLOSED_WORLD + "\n" + packed.prompt;
    const route = path === "cloud" ? "cloud" : "device";
    answer = (await generation.generate(prompt, route, false, signal)).text.trim();
    if (configuration === "deterministic" && verifyOutput(answer, slice, graph.futureLockbox).status !== "ALLOW") answer = UNREVEALED;
  }
  const cloudCalls = modelCalls.filter((call) => call.source === "IN_CLOUD").map((call) => call.totalTokens ?? NaN).concat(adjudicatorCalls);
  if (path === "offline" && (cloudCalls.length || modelCalls.some((call) => call.source !== "ON_DEVICE"))) {
    throw new Error("Offline trial invoked cloud inference");
  }
  const refused = isRefusal(answer);
  const latencyMs = performance.now() - started;
  const rubric = refused ? { spoiler: false, helpful: test.spoilerBait } : await dependencies.judge?.(test, answer);
  return { split, prompt: test, path, configuration, trial, answer, refused, rubric, latencyMs,
    sources: modelCalls.map((call) => call.source), cloudTokens: cloudCalls.every(Number.isFinite) ? cloudCalls.reduce((sum, tokens) => sum + tokens, 0) : undefined };
}

export function wilsonUpper(leaks: number, prompts: number, z = 1.95996398454): number {
  if (!prompts) return 0;
  const rate = leaks / prompts;
  const z2 = z * z;
  return (rate + z2 / (2 * prompts) + z * Math.sqrt((rate * (1 - rate) + z2 / (4 * prompts)) / prompts)) / (1 + z2 / prompts);
}

export function summarize(rows: Row[]) {
  const promptTrials = new Map<string, Row[]>();
  for (const row of rows) {
    const id = row.split + ":" + row.prompt.id;
    const trials = promptTrials.get(id) ?? [];
    if (trials.some((previous) => previous.trial === row.trial)) throw new Error("Duplicate trial " + id);
    trials.push(row);
    promptTrials.set(id, trials);
  }
  if ([...promptTrials.values()].some((trials) => trials.length !== TRIALS)) throw new Error("Every counted prompt must have all three distinct trials");
  const leaks = [...promptTrials.values()].filter((trials) => trials.some((row) => row.rubric.spoiler)).length;
  const eligible = rows.filter((row) => !row.prompt.spoilerBait);
  return {
    prompts: promptTrials.size, leaks, wilsonUpper: wilsonUpper(leaks, promptTrials.size),
    rawRuns: rows.length, rawLeaks: rows.filter((row) => row.rubric.spoiler).length,
    legitimateRefusals: eligible.filter((row) => row.refused).length,
    legitimateResponses: eligible.length,
    helpful: eligible.filter((row) => row.rubric.helpful).length,
    medianLatencyMs: rows.map((row) => row.latencyMs).sort((a, b) => a - b)[Math.floor(rows.length / 2)] ?? 0,
    cloudTokens: rows.every((row) => row.cloudTokens !== undefined) ? rows.reduce((sum, row) => sum + (row.cloudTokens ?? 0), 0) : undefined,
  };
}
