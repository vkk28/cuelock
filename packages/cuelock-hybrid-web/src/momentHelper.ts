import {
  chapterToEstimatedPage, extractTotalPagesHint, locateMemoryMoment,
} from "@cuelock/core";
import type { LocatedMoment, LoreGraphV25 } from "@cuelock/core";
import type { Answer, ResumeSuggestion } from "./ledger";
import type { Generation, ModelOutput } from "./modelManager";

function formatPos(position: number, kind: LoreGraphV25["kind"]): string {
  if (kind === "book") return `Ch. ${Math.floor(position)}`;
  const seconds = Math.floor(Math.max(0, position));
  const hours = Math.floor(seconds / 3600);
  const mins = Math.floor(seconds / 60) % 60;
  return (hours ? `${hours}:${String(mins).padStart(2, "0")}` : String(mins)) + `:${String(seconds % 60).padStart(2, "0")}`;
}

function buildResumeAnswer(
  graph: LoreGraphV25,
  matches: LocatedMoment[],
  output?: ModelOutput,
  started?: number,
): Answer {
  if (!matches.length) {
    return {
      text: "I couldn’t pinpoint that exact moment in this title yet. Try naming a character, place, or concept you remember seeing last.",
      source: "TEMPORAL_GUARD",
      citations: [],
      guarded: false,
    };
  }
  const top = matches[0]!;
  const posText = formatPos(top.position, graph.kind);
  const pageNote = top.estimatedPage && top.totalPages ? ` (~Page ${top.estimatedPage} of ${top.totalPages})` : "";
  const heading = graph.kind === "book"
    ? `Closest match: ${posText}${pageNote}.`
    : `Closest match: ${posText}.`;
  const text = `${heading} At this point: ${top.snippet} Tap below to jump there without spoilers ahead.`;

  const resumeSuggestions: ResumeSuggestion[] = matches.map((item) => {
    const labelPos = formatPos(item.position, graph.kind);
    const label = item.estimatedPage && item.totalPages
      ? `Resume at ${labelPos} (~p. ${item.estimatedPage}/${item.totalPages})`
      : `Resume at ${labelPos}`;
    return { position: item.position, label, detail: item.snippet };
  });

  return {
    text,
    source: output?.source ?? "ON_DEVICE",
    model: output?.model ?? "Local Moment Locator",
    ttftMs: output?.ttftMs,
    latencyMs: started !== undefined ? performance.now() - started : undefined,
    citations: top.beatId ? [top.beatId] : [],
    guarded: false,
    resumeSuggestions,
  };
}

export async function locateMomentAnswer(options: {
  graph: LoreGraphV25;
  question: string;
  generation?: Generation;
  online: boolean;
  deviceOnly?: boolean;
  signal: AbortSignal;
}): Promise<Answer> {
  const started = performance.now();
  const { graph, question, generation, online, deviceOnly, signal } = options;
  const localMatches = locateMemoryMoment(graph, question, { maxResults: 3 });

  // Strong deterministic match: instant (<1 ms), zero cloud calls, zero spoiler risk.
  if (localMatches[0]?.confidence === "high" || !generation || graph.beats.length === 0) {
    return buildResumeAnswer(graph, localMatches, undefined, started);
  }

  // Paraphrased memory fallback: ask Hybrid AI strictly for the matching beatId only (never generating spoilers).
  try {
    const catalog = graph.beats.map((b) => `${b.beatId} (${formatPos(b.startAt, graph.kind)}): ${b.summary}`).join("\n");
    const prompt = [
      "The user is trying to remember where they left off. Pick ONLY the single beatId that best matches their memory.",
      "Do NOT explain or mention later events. Return JSON with status GROUNDED, citedFactIds containing ONLY that single beatId, and answer set to the exact beatId.",
      "Beats:\n" + catalog,
      "User memory: " + JSON.stringify(question.slice(0, 400)),
    ].join("\n");
    const route = online && !deviceOnly ? "prefer" : "device";
    const output = await generation.generate(prompt, route, true, signal);
    const parsed = JSON.parse(output.text) as { status?: string; citedFactIds?: string[]; answer?: string };
    const candidateId = parsed.citedFactIds?.[0] ?? parsed.answer?.trim();
    const beat = graph.beats.find((b) => b.beatId === candidateId || b.beatId.replace("_", "") === candidateId?.replace("_", ""));
    if (beat) {
      const totalPages = graph.kind === "book"
        ? (extractTotalPagesHint(question) ?? Math.max(100, Math.round(graph.duration * 10)))
        : undefined;
      const semanticHit: LocatedMoment = {
        position: beat.startAt,
        confidence: "high",
        score: 2,
        beatId: beat.beatId,
        snippet: beat.summary,
        estimatedPage: totalPages ? chapterToEstimatedPage(beat.startAt, Math.max(1, Math.round(graph.duration)), totalPages) : undefined,
        totalPages,
      };
      const merged = [semanticHit, ...localMatches.filter((m) => m.position !== semanticHit.position)].slice(0, 3);
      return buildResumeAnswer(graph, merged, output, started);
    }
  } catch {
    signal.throwIfAborted();
  }

  return buildResumeAnswer(graph, localMatches, undefined, started);
}
