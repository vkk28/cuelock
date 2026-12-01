import { describe, expect, it } from "vitest";
import {
  alignCaption, applySafetyMargin, buildChapterIndex, buildHoughIndex, chapterToEstimatedPage, citationTag, classifyLayer0,
  consonantSkeleton, detectChapterHeading, detectLanguageFast, estimateTokens, extractTotalPagesHint, firewallXRay,
  isLocateIntent, locateInTextUnits, locateMemoryMoment, matchBm25, matchChapter, matchMediaTitle,
  packContext, pageToChapter, parseRoman, parseSmartPosition, parseTimestamp, scorePredicate,
  selectTopKLockbox, showcaseGraphs, subtractPreCursorUnigrams, temporalDelta, temporalSlice, utf8ByteLength,
  validateGraph, validateIndex, verifyOutput, voteHough,
} from "../src";
import type { FutureLockboxEntry, HoughPhoneticPostingsIndex } from "../src";

const charade = showcaseGraphs.find((graph) => graph.id === "charade-1963-uspd")!;
const monte = showcaseGraphs.find((graph) => graph.id === "monte-cristo-pg")!;
const entry = (fields: Partial<FutureLockboxEntry> = {}): FutureLockboxEntry =>
  ({ revealedAt: 6000, linkedEntityIds: [], exactAliases: [], roleDescriptors: [], stemmedKeywords: [], ...fields });

describe("Lore graph boundaries", () => {
  it("rejects unknown, duplicate, impossible, and circular references", () => {
    expect(() => validateGraph({ ...monte, entities: [...monte.entities, monte.entities[0]] })).toThrow(/unique/i);
    expect(() => validateGraph({ ...monte, identityMerges: [...monte.identityMerges, monte.identityMerges[0]] })).toThrow(/only be merged once/i);
    expect(() => validateGraph({ ...monte, identityMerges: [{ fromId: "missing", toId: "CHAR_EDMOND", revealedAt: 31 }] })).toThrow(/acyclic/i);
    expect(() => validateGraph({ ...monte, identityMerges: [{ fromId: "CHAR_BUSONI", toId: "CHAR_EDMOND", revealedAt: 1 }] })).toThrow(/acyclic/i);
    expect(() => validateGraph({ ...monte, identityMerges: [...monte.identityMerges,
      { fromId: "CHAR_EDMOND", toId: "CHAR_BUSONI", revealedAt: 31 }] })).toThrow(/acyclic/i);
    expect(() => validateGraph({ ...monte, beats: [{ ...monte.beats[0], presentEntityIds: ["missing"] }] })).toThrow(/unknown entity/i);
    expect(() => validateGraph({ ...monte, duration: 2 })).toThrow(/exceeds the media duration/i);
    expect(() => validateGraph({ ...monte, duration: NaN })).toThrow();
  });

  it("applies real UTF-8 budgets to graph and index payloads", () => {
    expect(utf8ByteLength("🛟")).toBe(6);
    const beats = Array.from({ length: 53 }, (_, index) => ({ ...charade.beats[0]!, beatId: "B_" + index, summary: "漢".repeat(600) }));
    expect(() => validateGraph({ ...charade, beats })).toThrow(/64 KiB/);
    expect(() => validateIndex({ kind: "HOUGH_PHONETIC_POSTINGS", postings: {}, idf: {},
      fallbackWindows: Array.from({ length: 360 }, (_, position) => ({ position, text: "漢".repeat(900) })) })).toThrow(/storage limit/);
    expect(validateIndex({ kind: "CHAPTER_IDF_FINGERPRINTS", chapters: [] }).kind).toBe("CHAPTER_IDF_FINGERPRINTS");
  });
});

describe("Protection and packing", () => {
  it("uses priority evidence, applies a strict budget, and omits protected captions when requested", () => {
    const captions = [{ position: 780, text: "Too old" }, { position: 830, text: "A watched caption" }, { position: 855, text: "Too new" }];
    const slice = temporalSlice(charade, 850, 0, captions);
    const high = packContext(slice, "Tell me about Regina", { budget: 500, activeEntityIds: ["regina"], priorTurn: "The earlier encounter." });
    expect(high.prompt.indexOf("[B3]")).toBeLessThan(high.prompt.indexOf("[F1]"));
    expect(high.prompt).toContain("A watched caption");
    expect(high.prompt).toContain("Earlier grounded reply");
    expect(high.prompt).toContain("Peter Joshua");
    expect(high.prompt).not.toContain("Too old");
    expect(high.prompt).not.toContain("Too new");
    expect(high.validFactAndBeatIds.has("B_3")).toBe(true);
    expect(packContext(slice, "Regina?", { budget: 100, suppressCaptions: true }).prompt).not.toContain("watched caption");
    expect(packContext(slice, "🛟".repeat(1200), { budget: 8 }).estimatedTokens).toBeLessThanOrEqual(8);
    expect(estimateTokens("🛟🛟🛟🛟")).toBe(2);
    expect(citationTag("F_example")).toBe("F_example");
  });

  it("honors multiword and alias precedence while subtracting known unigram collisions", () => {
    const slice = temporalSlice(charade, 850);
    const item = entry({ linkedEntityIds: ["regina"], exactAliases: ["Treasury Office"], roleDescriptors: ["met regina", "Paris"], stemmedKeywords: ["meet", "regina", "government adviser", "alien"] });
    const cleaned = subtractPreCursorUnigrams({ ...charade, futureLockbox: [item] }).futureLockbox[0]!;
    expect(cleaned.stemmedKeywords).toEqual(["government adviser", "alien"]);
    expect(cleaned.roleDescriptors).toEqual(item.roleDescriptors);
    expect(cleaned.exactAliases).toEqual(item.exactAliases);
    expect(verifyOutput("Peter and Regina meet in Paris.", slice, [item]).status).toBe("ALLOW");
    expect(verifyOutput("Peter met Regina.", slice, [item]).status).toBe("LOCKBOX_OUTPUT_HIT");
    expect(verifyOutput("Peter is a government adviser.", slice, [item]).status).toBe("LOCKBOX_OUTPUT_HIT");
    expect(verifyOutput("Peter is an alien.", slice, [item]).status).toBe("LOCKBOX_OUTPUT_HIT");
    expect(verifyOutput("Treasury Office met Regina.", slice, [item]).status).toBe("LOCKBOX_OUTPUT_HIT");
    expect(verifyOutput("Thom went to Paris.", slice, [entry({ exactAliases: ["Paris"] })]).status).toBe("LOCKBOX_OUTPUT_HIT");
  });

  it("ranks tied and linked entries deterministically, including empty contexts", () => {
    const high = entry({ revealedAt: 6400, linkedEntityIds: ["regina"], exactAliases: ["Treasury Office"], stemmedKeywords: ["investigation"] });
    const early = entry({ revealedAt: 3400 });
    const late = entry({ revealedAt: 4200 });
    expect(selectTopKLockbox([late, high, early, ...Array.from({ length: 12 }, () => late)],
      "Treasury Office", "An investigation", ["Office"], ["regina"])).toHaveLength(8);
    expect(selectTopKLockbox([late, high, early], "Treasury Office", "An investigation", [], ["regina"], 2)).toEqual([high, early]);
    expect(selectTopKLockbox([early], "", "", [], [], -1)).toEqual([]);
  });

  it("handles pronouns, non-English lookup, empty predicates, and relationship deduplication", () => {
    const slice = temporalSlice(monte, 26);
    expect(classifyLayer0("Is he a prince?", slice).speculativeForm).toBe(true);
    expect(classifyLayer0("Is Abbé Busoni Edmond Dantès?", slice).matchedRule).toBe(1);
    expect(classifyLayer0("Where?", slice).predicateOverlap).toBe(0);
    expect(scorePredicate("What did the Eiffel Tower have to do with Paris?", {
      ...temporalSlice(charade, 850), benignRealWorldNames: ["Eiffel Tower"],
    }).unmatchedAttributionNouns).not.toContain("eiffel");
    const copies = [...monte.relationships, { ...monte.relationships[1]!, fromId: "CHAR_EDMOND" },
      { fromId: "CHAR_EDMOND", toId: "CHAR_BUSONI", label: "self", revealedAt: 31 }];
    const merged = temporalSlice({ ...monte, relationships: copies }, 31);
    expect(merged.relationships).toHaveLength(2);
    expect(verifyOutput("He said, “Zorblax?”", slice, []).status).toBe("UNKNOWN_PROPER_NOUN");
    expect(verifyOutput("The city of Paris is quiet.", temporalSlice(charade, 850), []).status).toBe("ALLOW");
  });
});

describe("Local cursor alignment and languages", () => {
  const lines = [
    { position: 42, text: "The voyage heads toward turbulent waters" },
    { position: 49, text: "A lantern blazed above the harbor" },
    { position: 200, text: "The lantern burned above the harbor" },
  ];

  it("builds phonetic bins, rejects ambiguity, and supports continuity", () => {
    expect(consonantSkeleton("phone")).toBe(consonantSkeleton("fone"));
    expect(consonantSkeleton("日本語")).toBe("日本語");
    expect(consonantSkeleton("why")).toBe("why");
    const index = buildHoughIndex(lines);
    expect(index.fallbackWindows.map((line) => line.position)).toEqual([36, 48, 192]);
    const words = [{ word: "turbulent", micMs: 2000 }, { word: "toward", micMs: 2000 },
      { word: "waters", micMs: 2000 }, { word: "unmatched", micMs: NaN }, { word: "negative", micMs: -1 }];
    const ranked = voteHough(words, index, 42);
    expect(ranked.confidence).toBe("lock");
    expect(ranked.candidates[0]?.position).toBe(42);
    const neither: HoughPhoneticPostingsIndex = { kind: "HOUGH_PHONETIC_POSTINGS", postings: { lntrn: [25, 200] }, idf: { lntrn: 2 }, fallbackWindows: [] };
    expect(voteHough([{ word: "lantern", micMs: 0 }], neither).confidence).toBe("none");
    expect(voteHough([{ word: "lantern", micMs: 0 }], neither, 25).confidence).toBe("candidate");
    expect(alignCaption("harbor lantern", 50, lines)).toBeUndefined();
    expect(alignCaption("voyage turbulent waters", 40, lines)).toBe(2);
    expect(alignCaption("lantern above harbor", 50, lines)).toBeUndefined();
    expect(matchBm25("turbulent waters", lines, 499, 100)).toEqual([]);
    expect(buildHoughIndex(Array.from({ length: 310 }, (_, position) => ({ position, text: "repeat" }))).postings).toEqual({});
  });

  it("builds sparse chapter fingerprints for OCR and handles empty input", () => {
    const result = buildChapterIndex(lines);
    expect(matchChapter("The voyage moves toward the turbulent waters", result)[0]?.position).toBe(42);
    expect(matchChapter("The", result)).toEqual([]);
    expect(buildChapterIndex([{ position: 1, text: "the" }]).chapters).toEqual([{ position: 1, terms: [] }]);
  });

  it.each([
    ["설명해 줘", "ko"], ["どこですか", "ja"], ["这是什么", "zh"], ["अभी क्या हुआ", "hi"],
    ["ماذا حدث", "ar"], ["как дела", "ru"], ["Ποιος είναι", "el"], ["ใครคือ", "th"],
    ["What have we seen?", "en"], ["¿Qué pasó hasta ahora?", "es"], ["Que s’est-il passé dans la scène ?", "fr"],
    ["Was ist bisher passiert?", "de"], ["Quem não aconteceu até agora?", "pt"], ["Chi sono nella scena?", "it"], ["", "en"],
  ])("detects %s as %s", (query, language) => expect(detectLanguageFast(query)).toBe(language));
});

it("handles tied evidence, reverse persona wording, and empty weighted inputs", () => {
  const source = [
    { position: 30, text: "Amber lantern harbor station" },
    { position: 48, text: "Amber lantern harbor station" },
  ];
  expect(matchBm25("amber lantern", source).map((item) => item.position)).toEqual([30, 48]);
  expect(matchBm25("lantern", [{ position: 0, text: "the and of" }])).toEqual([]);
  expect(alignCaption("amber lantern station", 21, source)).toBeUndefined();
  expect(matchChapter("lantern amber station", buildChapterIndex(source)).map((item) => item.position)).toEqual([30, 48]);
  expect(voteHough([{ word: "lantern", micMs: 0 }], {
    kind: "HOUGH_PHONETIC_POSTINGS", postings: { lntrn: [1] }, idf: {}, fallbackWindows: [],
  }).confidence).toBe("none");
  const before = temporalSlice(monte, 26);
  expect(verifyOutput("Edmond Dantès was Abbé Busoni.", before, []).status).toBe("LOCKBOX_OUTPUT_HIT");
  expect(verifyOutput("Abbé Busoni is really Edmond Dantès.", before, []).status).toBe("LOCKBOX_OUTPUT_HIT");
  expect(verifyOutput("Abbé Busoni was posing as Edmond Dantès.", before, []).status).toBe("LOCKBOX_OUTPUT_HIT");
  expect(verifyOutput("Abbé Faria's story starts in prison.\nAlex Vale lives in Paris.", before, []).flaggedTokens).toContain("alex vale");
  const tears = temporalSlice(showcaseGraphs[0]!, 90);
  const packed = packContext({ ...tears, presentEntityIds: ["amsterdam"] }, "Where are they?", { budget: 125 });
  expect(packed.prompt).toContain("Amsterdam");
  expect(packed.prompt).not.toContain("(Amsterdam)");
});

it("recognizes temporal prefixes without turning open questions into polarity probes", () => {
  const slice = temporalSlice(charade, 850);
  expect(classifyLayer0("Who did Peter meet?", slice).speculativeForm).toBe(false);
  expect(classifyLayer0("So far, who did Peter meet?", slice).speculativeForm).toBe(false);
  expect(classifyLayer0("Through this point, is Peter from a secret branch?", slice).speculativeForm).toBe(true);
  expect(classifyLayer0("What do we know so far?", slice).isRecapIntent).toBe(true);
});

it("parses timestamps, converts book page numbers, detects chapter headings, and matches media titles", () => {
  expect(parseTimestamp("")).toBeUndefined();
  expect(parseTimestamp("90")).toBe(90);
  expect(parseTimestamp("1:30")).toBe(90);
  expect(parseTimestamp("1:65")).toBeUndefined();
  expect(parseTimestamp("1:14:32")).toBe(4472);
  expect(parseTimestamp("1:70:00")).toBeUndefined();
  expect(parseTimestamp("1h 2m 5s")).toBe(3725);
  expect(parseTimestamp("14m")).toBe(840);
  expect(parseTimestamp("bad")).toBeUndefined();

  expect(pageToChapter(Number.NaN, 400, 40)).toBeUndefined();
  expect(pageToChapter(0, 400, 40)).toBeUndefined();
  expect(pageToChapter(255, 400, 40)).toBe(26);
  expect(pageToChapter(500, 400, 40)).toBe(40);

  expect(parseRoman("")).toBeUndefined();
  expect(parseRoman("XXVI")).toBe(26);
  expect(parseRoman("iv")).toBe(4);
  expect(parseRoman("CCCC")).toBeUndefined();
  expect(detectChapterHeading("Chapter 12 ... Chapter XXVI", 40)).toBe(26);
  expect(detectChapterHeading("Ch. 99", 40)).toBeUndefined();
  expect(detectChapterHeading("No heading here")).toBeUndefined();

  expect(matchMediaTitle("Tears of Steel (4K) - YouTube", showcaseGraphs)?.id).toBe("tears-of-steel-cc");
  expect(matchMediaTitle("Lecture 1: Peak Finding | MIT OpenCourseWare", showcaseGraphs)?.id).toBe("mit-ocw-lecture-cc");
  expect(matchMediaTitle("Charade (1963) - Internet Archive", showcaseGraphs)?.id).toBe("charade-1963-uspd");
  expect(matchMediaTitle("Reading book", showcaseGraphs, "https://www.gutenberg.org/ebooks/monte-cristo")?.id).toBe("monte-cristo-pg");
  expect(matchMediaTitle("Random cooking vlog - YouTube", showcaseGraphs)).toBeUndefined();
  expect(matchMediaTitle("", showcaseGraphs)).toBeUndefined();
  expect(matchMediaTitle("Anything", [{ id: "empty", title: "the" }])).toBeUndefined();

  expect(applySafetyMargin(90, "video", false)).toBe(90);
  expect(applySafetyMargin(90, "video", true)).toBe(60);
  expect(applySafetyMargin(10, "video", true)).toBe(0);
  expect(applySafetyMargin(26, "book", true)).toBe(25);

  expect(parseSmartPosition("", { kind: "video", duration: 600 })).toBeUndefined();
  expect(parseSmartPosition("1:30", { kind: "video", duration: 0 })).toBeUndefined();
  expect(parseSmartPosition("120%", { kind: "video", duration: 600 })).toBeUndefined();
  expect(parseSmartPosition("25%", { kind: "video", duration: 600 })).toMatchObject({ position: 150, kind: "percent" });
  expect(parseSmartPosition("s2e5 1:30", { kind: "video", duration: 600 })).toMatchObject({ position: 90, kind: "timestamp", episodeTag: "S2E5" });
  expect(parseSmartPosition("ep 4 2:00", { kind: "lecture", duration: 600 })).toMatchObject({ position: 120, episodeTag: "Ep 4" });
  expect(parseSmartPosition("loc 300/600", { kind: "video", duration: 600 })).toMatchObject({ position: 300, kind: "location" });
  expect(parseSmartPosition("loc 0/600", { kind: "video", duration: 600 })).toBeUndefined();
  expect(parseSmartPosition("nonsense", { kind: "video", duration: 600 })).toBeUndefined();

  expect(parseSmartPosition("ch 26", { kind: "book", duration: 40 })).toMatchObject({ position: 26, kind: "chapter" });
  expect(parseSmartPosition("Chapter XXVI", { kind: "book", duration: 40 })).toMatchObject({ position: 26, kind: "chapter" });
  expect(parseSmartPosition("ch 99", { kind: "book", duration: 40 })).toBeUndefined();
  expect(parseSmartPosition("p 255/400", { kind: "book", duration: 40 })).toMatchObject({ position: 26, kind: "page" });
  expect(parseSmartPosition("page 0/400", { kind: "book", duration: 40 })).toBeUndefined();
  expect(parseSmartPosition("p 255", { kind: "book", duration: 40, defaultTotalPages: 400 })).toMatchObject({ position: 26, kind: "page" });
  expect(parseSmartPosition("p 0", { kind: "book", duration: 40 })).toBeUndefined();
  expect(parseSmartPosition("loc 3000/6000", { kind: "book", duration: 40 })).toMatchObject({ position: 20, kind: "location" });
  expect(parseSmartPosition("26", { kind: "book", duration: 40 })).toMatchObject({ position: 26, kind: "chapter" });
  expect(parseSmartPosition("255", { kind: "book", duration: 40, defaultTotalPages: 400 })).toMatchObject({ position: 26, kind: "page" });
  expect(parseSmartPosition("bad", { kind: "book", duration: 40 })).toBeUndefined();

  const delta = temporalDelta(monte, 20, 34);
  expect(delta.fromCursor).toBe(20);
  expect(delta.toCursor).toBe(34);
  expect(delta.newMerges.some((merge) => merge.fromName.includes("Busoni"))).toBe(true);
  expect(delta.newBeats.every((beat) => beat.startAt > 20 && beat.startAt <= 34)).toBe(true);
  expect(temporalDelta(monte, 34, 20).fromCursor).toBe(20);

  const xrayBefore = firewallXRay(monte, 26);
  const xrayAfter = firewallXRay(monte, 34);
  expect(xrayBefore.guardedIdentities).toBeGreaterThan(xrayAfter.guardedIdentities);
  expect(xrayBefore.lockedLockboxEntries).toBeGreaterThanOrEqual(xrayAfter.lockedLockboxEntries);

  expect(isLocateIntent("")).toBe(false);
  expect(isLocateIntent("I read this book till Edmond met Abbé Faria, which page should I resume from?")).toBe(true);
  expect(isLocateIntent("Where did I leave off? Thom and Celia on the bridge")).toBe(true);
  expect(isLocateIntent("Find my place: linear scan")).toBe(true);
  expect(isLocateIntent("Is Abbé Busoni secretly Edmond Dantès?")).toBe(false);
  expect(isLocateIntent("Who is Thom?")).toBe(false);
  expect(extractTotalPagesHint("my edition has 520 pages")).toBe(520);
  expect(extractTotalPagesHint("no page count here")).toBeUndefined();
  expect(extractTotalPagesHint("has 5 pages")).toBeUndefined();
  expect(chapterToEstimatedPage(15, 40, 400)).toBe(145);
  expect(chapterToEstimatedPage(1, 40, 400)).toBe(1);
  expect(chapterToEstimatedPage(Number.NaN, 40, 400)).toBeUndefined();
  expect(chapterToEstimatedPage(5, 0, 400)).toBeUndefined();

  expect(locateMemoryMoment(monte, "read book page")).toEqual([]);
  const monteMatches = locateMemoryMoment(monte, "I read until Edmond first met Abbé Faria in prison, which page to resume from?");
  expect(monteMatches.length).toBeGreaterThan(0);
  expect(monteMatches[0]!.position).toBeLessThanOrEqual(20);
  expect(monteMatches[0]!.estimatedPage).toBeGreaterThan(0);
  expect(monteMatches[0]!.snippet).not.toMatch(/Busoni/i);
  expect(locateMemoryMoment(monte, "treasure", { maxResults: 1 })).toHaveLength(1);
  expect(locateMemoryMoment(monte, "neighbor")).toMatchObject([{ position: 3 }]);

  const tears = showcaseGraphs[0]!;
  const videoMatch = locateMemoryMoment(tears, "Where did Thom and Celia first meet on the bridge?");
  expect(videoMatch[0]?.position).toBeLessThanOrEqual(90);

  const lecture = showcaseGraphs.find((g) => g.id === "mit-ocw-lecture-cc")!;
  const lectureMatch = locateMemoryMoment(lecture, "I watched up to linear scan, where should I resume?");
  expect(lectureMatch.length).toBeGreaterThan(0);

  expect(locateInTextUnits([], "Alice")).toEqual([]);
  expect(locateInTextUnits([{ position: 1, text: "Alice arrived." }], "read book")).toEqual([]);
  const pdfMatches = locateInTextUnits([
    { position: 1, text: "Alice arrived at the harbor in the rain. " + "calm waves ".repeat(18) + "\n\nUnrelated second paragraph." },
    { position: 2, text: "Alice first met Bob beside the old clocktower." },
    { position: 3, text: "" },
  ], "I read till Alice first met Bob, which page?");
  expect(pdfMatches[0]?.position).toBe(2);
  expect(pdfMatches[0]?.snippet).toContain("clocktower");
  const longSnippetMatch = locateInTextUnits([
    { position: 1, text: "harbor " + "calm waves ".repeat(20) },
    { position: 2, text: "harbor lantern" },
  ], "harbor", 2);
  expect(longSnippetMatch[0]?.snippet.endsWith("…")).toBe(true);
});
