const scripts = [
  [/\p{Script=Hangul}/u, "ko"], [/[\p{Script=Hiragana}\p{Script=Katakana}]/u, "ja"],
  [/\p{Script=Han}/u, "zh"], [/\p{Script=Devanagari}/u, "hi"], [/\p{Script=Arabic}/u, "ar"],
  [/\p{Script=Cyrillic}/u, "ru"], [/\p{Script=Greek}/u, "el"], [/\p{Script=Thai}/u, "th"],
] as const;
const vocabularies = {
  en: "what where how why the this that was were did does recap with of so far please who",
  es: "qué quién quiénes dónde cómo es del los las una para hasta ahora pasó por favor",
  fr: "qui que quel quelle où comment est les des une avec dans passé jusqu ici pourquoi",
  de: "wer was wo wie ist der die das den und ein eine zum mit bisher warum geschah",
  pt: "quem onde o que como uma para são não aconteceu até agora",
  it: "chi cosa dove come una gli nella sono fino successo",
};

export function detectLanguageFast(text: string): string {
  const script = scripts.find(([pattern]) => pattern.test(text));
  if (script) return script[1];
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  const ranked = Object.entries(vocabularies).map(([language, vocabulary]) => {
    const terms = new Set(vocabulary.split(" "));
    return { language, count: words.filter((word) => terms.has(word)).length };
  }).sort((a, b) => b.count - a.count);
  return ranked[0]!.language;
}
