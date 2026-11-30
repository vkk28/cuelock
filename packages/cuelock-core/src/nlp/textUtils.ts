/* eslint-disable-next-line @typescript-eslint/triple-slash-reference -- Load the ambient declaration for workspace consumers. */
/// <reference path="./snowball-stemmers.d.ts" />

import { newStemmer } from "snowball-stemmers";

const englishStemmer = newStemmer("english");
export const stopwords = new Set(
  "a about above after again against all am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers herself him himself his how i if in into is it its itself just me more most my myself no nor not now of off on once only or other our ours ourselves out over own same she should so some such than that the their theirs them themselves then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours yourself yourselves".split(" "),
);
export const temporalAnchors = /\b(?:so\s+far|up\s+to\s+this\s+point|earlier|before|scene|chapter|episode|previously)\b/gi;
export const questionAuxiliaries = new Set("is are does did was will were do has have had can could should would".split(" "));
export const normalized = (value: string): string =>
  value.normalize("NFKD").toLowerCase().replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export const tokenize = (value: string): string[] => normalized(value).split(" ").filter(Boolean);
export const stem = (value: string): string => /^[a-z]+$/.test(value) ? englishStemmer.stem(value) : value;
export const contentTokens = (value: string): string[] => tokenize(value).filter((word) => !stopwords.has(word)).map(stem);
export const unique = <T>(values: Iterable<T>): T[] => [...new Set(values)];
export const containsNormalized = (text: string, phrase: string): boolean =>
  phrase.length > 0 && (" " + text + " ").includes(" " + phrase + " ");
export const containsPhrase = (text: string, phrase: string): boolean =>
  containsNormalized(normalized(text), normalized(phrase));
export const sentences = (text: string): string[] => text.split(/(?<=[.!?。！？])\s+|\n+/u).map((line) => line.trim()).filter(Boolean);
