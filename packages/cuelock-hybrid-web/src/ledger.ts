import type { Inference, ModelOutput } from "./modelManager";

export interface Answer {
  text: string;
  source: Inference | "TEMPORAL_GUARD";
  citations: string[];
  model?: string;
  ttftMs?: number;
  latencyMs?: number;
  promptTokens?: number;
  outputTokens?: number;
  guarded: boolean;
}

export const sourceLabel = (source: Answer["source"]): string =>
  ({ ON_DEVICE: "On-Device", IN_CLOUD: "Cloud", TEMPORAL_GUARD: "Temporal Guard" })[source];

export function publicAnswer(text: string, citations: string[], guarded: boolean, output?: ModelOutput, started?: number, packed?: number): Answer {
  if (guarded) return { text, guarded, source: "TEMPORAL_GUARD", citations: [] };
  return {
    text, citations, guarded, source: output?.source ?? "TEMPORAL_GUARD",
    model: output?.model, ttftMs: output?.ttftMs, latencyMs: started === undefined ? undefined : performance.now() - started,
    promptTokens: output?.inputTokens ?? packed, outputTokens: output?.outputTokens,
  };
}
