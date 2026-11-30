import { contentTokens, unique } from "../nlp/textUtils";
import type { ChapterIdfFingerprintsIndex } from "../schema/loreGraph";

export function buildChapterIndex(chapters: readonly { position: number; text: string }[]): ChapterIdfFingerprintsIndex {
  const terms = chapters.map((chapter) => ({ position: chapter.position, words: contentTokens(chapter.text).filter((word) => word.length >= 4) }));
  const frequency = new Map<string, number>();
  for (const chapter of terms) for (const word of unique(chapter.words)) frequency.set(word, (frequency.get(word) ?? 0) + 1);
  return {
    kind: "CHAPTER_IDF_FINGERPRINTS",
    chapters: terms.slice(0, 1200).map(({ position, words }) => {
      const weighted = words.map((word) => ({ word, weight: Math.log(1 + terms.length / frequency.get(word)!) }));
      const winnowed = new Map<string, { word: string; weight: number }>();
      for (let start = 0; start < weighted.length; start += 4) {
        // A window always includes the word at its start.
        const best = weighted.slice(start, start + 9).sort((a, b) => b.weight - a.weight || a.word.localeCompare(b.word))[0]!;
        winnowed.set(best.word, best);
      }
      return { position, terms: [...winnowed.values()].sort((a, b) => b.weight - a.weight || a.word.localeCompare(b.word)).slice(0, 64) };
    }),
  };
}

export function matchChapter(text: string, index: ChapterIdfFingerprintsIndex) {
  const words = new Set(contentTokens(text));
  return index.chapters.map(({ position, terms }) => ({
    position, score: terms.reduce((sum, term) => sum + (words.has(term.word) ? term.weight : 0), 0),
  })).filter((result) => result.score > 0).sort((a, b) => b.score - a.score || a.position - b.position).slice(0, 3);
}
