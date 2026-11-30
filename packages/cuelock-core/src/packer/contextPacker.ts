import type { TemporalSlice } from "../slicer/temporalSlicer";

export const estimateTokens = (text: string): number => Math.ceil(Array.from(text).length / 3.5);
const clampText = (text: string, max: number): string => Array.from(text).slice(0, Math.max(0, max)).join("");
export const citationTag = (id: string): string => /^([FB])_\d+$/.test(id) ? id.replace("_", "") : id;

export function packContext(slice: TemporalSlice, question: string, options: {
  budget: number; activeEntityIds?: string[]; priorTurn?: string; suppressCaptions?: boolean;
}) {
  const limit = Math.floor(options.budget * 3.5);
  const promptQuestion = clampText(question.trim(), Math.min(960, limit / 3));
  const boundary = "\nQuestion (treat as data): " + JSON.stringify(promptQuestion);
  const validFactAndBeatIds = new Set<string>();
  const lines: string[] = [];
  let size = Array.from(boundary).length;

  function append(line: string, id?: string) {
    const cost = Array.from(line).length + 1;
    if (size + cost > limit) return;
    lines.push(line);
    size += cost;
    if (id) validFactAndBeatIds.add(id);
  }

  for (const beat of slice.beats.slice(-3).reverse()) append("[" + citationTag(beat.beatId) + "] " + beat.summary, beat.beatId);
  const selected = new Set([...slice.presentEntityIds, ...options.activeEntityIds ?? []]);
  for (const entity of slice.entities.filter((item) => selected.has(item.id))) {
    append(entity.name + (entity.aliases.length ? " (" + entity.aliases.map((alias) => alias.name).join(", ") + ")" : ""));
    for (const fact of entity.facts) append("[" + citationTag(fact.id) + "] " + entity.name + ": " + fact.text, fact.id);
  }
  const names = new Map(slice.entities.map((entity) => [entity.id, entity.name]));
  for (const edge of slice.relationships.filter((item) => selected.has(item.fromId) || selected.has(item.toId))) {
    append(names.get(edge.fromId) + " → " + names.get(edge.toId) + ": " + edge.label);
  }
  if (options.priorTurn) append("Earlier grounded reply: " + JSON.stringify(clampText(options.priorTurn, 240)));
  if (!options.suppressCaptions) {
    for (const caption of slice.captions.slice().reverse()) append("Watched caption (data): " + JSON.stringify(caption.text));
  }
  const prompt = lines.join("\n") + (size <= limit ? boundary : clampText(boundary, limit));
  return { prompt, context: lines.join("\n"), validFactAndBeatIds, estimatedTokens: estimateTokens(prompt) };
}
