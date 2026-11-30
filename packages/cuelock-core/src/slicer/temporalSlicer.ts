import type { Beat, Entity, IdentityMerge, LoreGraphV25, Relationship } from "../schema/loreGraph";
import { containsNormalized, normalized, unique } from "../nlp/textUtils";

export interface Caption { position: number; text: string }
export interface UnmergedPair { fromTerms: string[]; toTerms: string[]; hasPreCursorCoOccurrence: boolean }
export interface TemporalSlice {
  cursor: number;
  entities: Entity[];
  beats: Beat[];
  relationships: Relationship[];
  captions: Caption[];
  mergedPairs: IdentityMerge[];
  unmergedPairs: UnmergedPair[];
  presentEntityIds: string[];
  benignRealWorldNames: string[];
}

export function entityTerms(entity: Entity): string[] {
  return [entity.name, ...entity.aliases.map((alias) => alias.name)];
}

export function temporalSlice(graph: LoreGraphV25, rawPosition: number, syncOffset = 0, captions: readonly Caption[] = []): TemporalSlice {
  const cursor = Math.max(0, rawPosition + syncOffset);
  const visible = graph.entities.filter((entity) => entity.introducedAt <= cursor).map((entity) => ({
    ...entity,
    aliases: entity.aliases.filter((alias) => alias.revealedAt <= cursor),
    facts: entity.facts.filter((fact) => fact.revealedAt <= cursor),
  }));
  const byId = new Map(visible.map((entity) => [entity.id, entity]));
  const mergedPairs = graph.identityMerges.filter((merge) => merge.revealedAt <= cursor && byId.has(merge.fromId) && byId.has(merge.toId));
  const targets = new Map(mergedPairs.map(({ fromId, toId }) => [fromId, toId]));
  function resolve(id: string): string {
    let current = id;
    const seen = new Set<string>();
    while (targets.has(current) && !seen.has(current)) {
      seen.add(current);
      current = targets.get(current)!;
    }
    return current;
  }

  const groups = new Map(visible.filter((entity) => !targets.has(entity.id)).map((entity) => [entity.id, { ...entity }]));
  for (const entity of visible) {
    const target = groups.get(resolve(entity.id));
    if (!target || target.id === entity.id) continue;
    target.aliases = [...new Map([
      ...target.aliases, { name: entity.name, revealedAt: cursor }, ...entity.aliases,
    ].map((alias) => [normalized(alias.name), alias])).values()].filter((alias) => normalized(alias.name) !== normalized(target.name));
    target.facts = [...new Map([...target.facts, ...entity.facts].map((fact) => [fact.id, fact])).values()];
  }
  const relationships = [...new Map(graph.relationships
    .filter((edge) => edge.revealedAt <= cursor && byId.has(edge.fromId) && byId.has(edge.toId))
    .map((edge) => ({ ...edge, fromId: resolve(edge.fromId), toId: resolve(edge.toId) }))
    .filter((edge) => edge.fromId !== edge.toId)
    .map((edge) => [JSON.stringify([edge.fromId, edge.toId, normalized(edge.label)]), edge])).values()];
  const beats = graph.beats.filter((beat) => beat.startAt <= cursor).sort((a, b) => a.startAt - b.startAt)
    .map((beat) => ({ ...beat, presentEntityIds: unique(beat.presentEntityIds.filter((id) => byId.has(id)).map(resolve)) }));
  const trustedCaptions = captions.filter((caption) => caption.position <= cursor && caption.position >= cursor - 60);
  const contexts = [
    ...visible.flatMap((entity) => entity.facts.map((fact) => fact.text)),
    ...beats.map((beat) => [beat.summary, beat.anchorQuote].filter(Boolean).join(" ")),
    ...trustedCaptions.map((caption) => caption.text),
  ].map(normalized);
  const unmergedPairs = graph.identityMerges.filter((merge) => merge.revealedAt > cursor).flatMap((merge) => {
    const from = byId.get(merge.fromId);
    const to = byId.get(merge.toId);
    if (!from || !to) return [];
    const fromTerms = entityTerms(from).map(normalized);
    const toTerms = entityTerms(to).map(normalized);
    return [{ fromTerms, toTerms, hasPreCursorCoOccurrence: contexts.some((line) =>
      fromTerms.some((term) => containsNormalized(line, term)) && toTerms.some((term) => containsNormalized(line, term)),
    ) }];
  });
  return { cursor, entities: [...groups.values()], beats, relationships, captions: trustedCaptions,
    mergedPairs, unmergedPairs, presentEntityIds: beats.at(-1)?.presentEntityIds ?? [],
    benignRealWorldNames: graph.benignRealWorldNames };
}
