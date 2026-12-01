import type { Inference, ModelOutput } from "./modelManager";

export interface ResumeSuggestion {
  position: number;
  label: string;
  detail?: string;
}

export interface Answer {
  text: string;
  source: Inference | "LOCAL_EVIDENCE" | "TEMPORAL_GUARD";
  citations: string[];
  model?: string;
  ttftMs?: number;
  latencyMs?: number;
  promptTokens?: number;
  outputTokens?: number;
  guarded: boolean;
  resumeSuggestions?: ResumeSuggestion[];
}

export const sourceLabel = (source: Answer["source"]): string =>
  ({ ON_DEVICE: "On-Device", IN_CLOUD: "Cloud", LOCAL_EVIDENCE: "Local Evidence", TEMPORAL_GUARD: "Temporal Guard" })[source];

export function publicAnswer(text: string, citations: string[], guarded: boolean, output?: ModelOutput, started?: number, packed?: number): Answer {
  if (guarded) return { text, guarded, source: "TEMPORAL_GUARD", citations: [] };
  return {
    text, citations, guarded, source: output?.source ?? "LOCAL_EVIDENCE",
    model: output?.model ?? (output ? undefined : "Local Evidence"),
    ttftMs: output?.ttftMs, latencyMs: started === undefined ? undefined : performance.now() - started,
    promptTokens: output?.inputTokens ?? packed, outputTokens: output?.outputTokens,
  };
}
