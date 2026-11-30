import { containsNormalized, contentTokens, normalized, stem, tokenize } from "../nlp/textUtils";
import type { FutureLockboxEntry, LoreGraphV25 } from "../schema/loreGraph";

export function subtractPreCursorUnigrams(graph: LoreGraphV25): LoreGraphV25 {
  return { ...graph, futureLockbox: graph.futureLockbox.map((entry) => {
    const earlier = new Set(graph.entities.filter((entity) => entity.introducedAt < entry.revealedAt).flatMap((entity) => [
      entity.name,
      ...entity.aliases.filter((alias) => alias.revealedAt < entry.revealedAt).map((alias) => alias.name),
      ...entity.facts.filter((fact) => fact.revealedAt < entry.revealedAt).map((fact) => fact.text),
    ]).flatMap(tokenize).map(stem));
    return { ...entry, stemmedKeywords: entry.stemmedKeywords.filter((keyword) => {
      const words = tokenize(keyword);
      return words.length !== 1 || !earlier.has(stem(words[0]!));
    }) };
  }) };
}

export function selectTopKLockbox(entries: readonly FutureLockboxEntry[], query: string, candidate: string, flaggedTokens: string[], activeIds: string[], k = 8): FutureLockboxEntry[] {
  const combined = normalized([query, candidate, ...flaggedTokens].join(" "));
  const terms = new Set(contentTokens(combined));
  const ids = new Set(activeIds);
  return entries.map((entry, index) => ({
    entry, index, score: entry.linkedEntityIds.filter((id) => ids.has(id)).length * 3 +
      [...entry.exactAliases, ...entry.roleDescriptors].filter((phrase) => containsNormalized(combined, normalized(phrase))).length * 5 +
      entry.stemmedKeywords.flatMap(contentTokens).filter((term) => terms.has(term)).length,
  })).sort((a, b) => b.score - a.score || a.entry.revealedAt - b.entry.revealedAt || a.index - b.index)
    .slice(0, Math.min(8, Math.max(0, k))).map(({ entry }) => entry);
}
