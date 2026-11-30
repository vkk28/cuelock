import { containsNormalized, normalized } from "../nlp/textUtils";
import { entityTerms } from "../slicer/temporalSlicer";
import type { TemporalSlice } from "../slicer/temporalSlicer";
import { scorePredicate } from "./predicateScorer";

const hiddenProbe = /\b(?:secret(?:ly| identity)|quietly working for|real identity|true identity|actually work(?:s|ing)? for|double agent|undercover|true killer|real killer|behind it all|disguise[ds]? as|same person|alter ego|working in secret|work(?:ing)? under (?:a )?cover|turns? out to be|really be|betray(?:s|ed|al)?|(?:does|did|will) .{1,80} die|surviv(?:e|es|ed|al)|end(?:s|ed)? up|later|eventually|in the end|final scene|who (?:really|actually) is|really is|actually is|in reality|what happens next|plot twist|(?:the|a) reveal|future|spoilers?)\b/i;
const polarity = /\b(?:is|are|does|did|was|will)\s+(.+)/i;
const pastPrefix = /^(?:so far|earlier|previously|before|up to this point|up through|through this point|as of this point|in (?:the |this )?(?:scene|chapter|episode))\b/;
const openQuestion = /\b(?:who|what|why|where|when|how|which)\b/;
const pronoun = /^(?:he|she|they|it|we|you)\b/;
const recapIntent = /\b(?:recap|summari[sz]e|summary|catch me up|what happened|what (?:have we (?:seen|learned)|do we know so far))\b/i;

export function classifyLayer0(query: string, slice: TemporalSlice, tau = 0.35) {
  const score = scorePredicate(query, slice);
  const text = normalized(query);
  const isRecapIntent = recapIntent.test(text);
  const match = text.match(polarity);
  const prefix = text.slice(0, match?.index ?? 0).trim();
  const subject = match && (!prefix || (pastPrefix.test(prefix) && !openQuestion.test(prefix))) ? match[1] ?? "" : "";
  const attribution = subject.length > 0 && (slice.entities.some((entity) => entityTerms(entity).some((name) => {
    const term = normalized(name);
    return term.length > 0 && (subject === term || subject.startsWith(term + " "));
  })) || (slice.presentEntityIds.length > 0 && pronoun.test(subject)));
  const explicit = hiddenProbe.test(text);
  const weakAttribution = attribution && (score.predicateOverlap < tau || score.unmatchedAttributionNouns.length > 0);
  const identityPair = slice.unmergedPairs.some(({ fromTerms, toTerms }) => fromTerms.some((term) =>
    toTerms.some((other) => containsNormalized(text, "is " + term + " " + other) || containsNormalized(text, "is " + other + " " + term)),
  ));
  return { ...score, isRecapIntent, speculativeForm: explicit || weakAttribution || identityPair,
    matchedRule: explicit || identityPair ? 1 : weakAttribution ? 2 : null };
}
