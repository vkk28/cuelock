import { containsNormalized, contentTokens, normalized, temporalAnchors, unique } from "../nlp/textUtils";
import { entityTerms } from "../slicer/temporalSlicer";
import type { TemporalSlice } from "../slicer/temporalSlicer";

export function preCursorEvidence(slice: TemporalSlice): string[] {
  return [
    ...slice.entities.flatMap((entity) => entity.facts.map((fact) => fact.text)),
    ...slice.beats.map((beat) => beat.summary),
    ...slice.relationships.map((edge) => edge.label),
  ];
}

export function stripTerms(text: string, terms: readonly string[]): string {
  let current = " " + normalized(text) + " ";
  for (const term of unique(terms.map(normalized)).filter(Boolean).sort((a, b) => b.length - a.length)) {
    const pattern = new RegExp("(?<= )" + term + "(?= )", "gu");
    current = current.replace(pattern, "");
  }
  return current;
}

export function scorePredicate(query: string, slice: TemporalSlice) {
  const terms = [...slice.entities.flatMap(entityTerms), ...slice.benignRealWorldNames];
  const queryTerms = unique(contentTokens(stripTerms(query.replace(temporalAnchors, " "), terms)).filter((token) => !/^\d+$/.test(token)));
  const evidence = preCursorEvidence(slice).map((line) => new Set(contentTokens(stripTerms(line, terms))));
  const vocabulary = new Set(evidence.flatMap((line) => [...line]));
  const unmatchedAttributionNouns = queryTerms.filter((term) => !vocabulary.has(term));
  const predicateOverlap = queryTerms.length === 0 ? 0 : evidence.reduce((best, line) => {
    const matches = queryTerms.filter((term) => line.has(term)).length;
    const coverage = matches / queryTerms.length;
    const jaccard = matches / (queryTerms.length + line.size - matches);
    return Math.max(best, coverage * 0.8 + jaccard * 0.2);
  }, 0);
  const activeEntityIds = slice.entities.filter((entity) => entityTerms(entity).some(
    (term) => containsNormalized(normalized(query), normalized(term)),
  )).map((entity) => entity.id);
  return { predicateOverlap, unmatchedAttributionNouns, activeEntityIds };
}
