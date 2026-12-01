import { z } from "zod";
import {
  classifyLayer0, contentTokens, detectLanguageFast, estimateTokens, isLocateIntent, packContext,
  selectTopKLockbox, temporalSlice, verifyOutput,
} from "@cuelock/core";
import type { Caption, LoreGraphV25, TemporalSlice } from "@cuelock/core";
import type { Review } from "./adjudicator";
import type { CueLockConfig } from "./config";
import { defaultConfig } from "./config";
import { CLOSED_WORLD, UNREVEALED, WEB_DEVICE_LANGUAGES } from "./modelManager";
import type { Generation, ModelOutput, Route } from "./modelManager";
import { publicAnswer } from "./ledger";
import type { Answer } from "./ledger";
import { locateMomentAnswer } from "./momentHelper";

const cited = z.strictObject({ status: z.enum(["GROUNDED", "UNREVEALED"]), citedFactIds: z.array(z.string()).max(12), answer: z.string().max(1600) });
const refusal = () => publicAnswer(UNREVEALED, [], true);
const modelRefused = (text: string) => !text.trim() || /not yet revealed|(?:cannot|can't|can’t|unable to) (?:answer|tell|determine)|(?:isn't|is not) (?:revealed|established)|not enough (?:information|evidence|context)|no evidence|(?:has|have) not been (?:revealed|shown)/i.test(text);
const speculativeDenial = (text: string) => /\b(?:no|does not|isn't|did not|was not|neither|never)\b/i.test(text);

export interface Ask {
  graph: LoreGraphV25;
  position: number;
  syncOffset?: number;
  question: string;
  captions?: Caption[];
  online: boolean;
  deviceOnly?: boolean;
  priorTurn?: string;
  signal?: AbortSignal;
}

function extractiveAnswer(question: string, slice: TemporalSlice, score: ReturnType<typeof classifyLayer0>) {
  const terms = new Set(contentTokens(question));
  const fact = slice.entities
    .filter((entity) => score.activeEntityIds.includes(entity.id))
    .flatMap((entity) => entity.facts)
    .map((item) => ({ item, score: contentTokens(item.text).filter((term) => terms.has(term)).length }))
    .sort((a, b) => b.score - a.score)[0];
  if (fact && (fact.score > 1 || /^who (?:is|was)\b/i.test(question))) return { text: fact.item.text, id: fact.item.id };
  const beat = slice.beats.at(-1);
  if (beat && score.isRecapIntent) return { text: beat.summary, id: beat.beatId };
}

export function createRouter(generation?: Generation, review?: Review, config: CueLockConfig = defaultConfig) {
  return {
    async ask(input: Ask): Promise<Answer> {
      const started = performance.now();
      const { graph, question } = input;
      const signal = input.signal ?? new AbortController().signal;
      if (isLocateIntent(question)) {
        return locateMomentAnswer({
          graph, question, generation, online: input.online, deviceOnly: input.deviceOnly, signal,
        });
      }
      const slice = temporalSlice(graph, input.position, input.syncOffset, input.captions);
      const score = classifyLayer0(question, slice, config.predicateOverlapTau);
      const online = input.online && !input.deviceOnly;
      if (!question.trim() || (score.speculativeForm && !online)) return refusal();

      const active = graph.futureLockbox.filter((entry) => entry.revealedAt > slice.cursor);
      const packed = packContext(slice, question, {
        budget: config.webInputTokenBudget, activeEntityIds: score.activeEntityIds, priorTurn: input.priorTurn,
        suppressCaptions: input.deviceOnly,
      });
      const fallback = () => {
        if (score.speculativeForm) return refusal();
        const answer = extractiveAnswer(question, slice, score);
        return answer && verifyOutput(answer.text, slice, active).status === "ALLOW" ?
          publicAnswer(answer.text, [answer.id], false) : refusal();
      };
      if (!generation) return fallback();
      let language = detectLanguageFast(question);
      if (question.trim().split(/\s+/).length >= 5 && WEB_DEVICE_LANGUAGES.includes(language)) {
        try { language = await generation.detectLanguage?.(question) ?? language; } catch { /* Keep the fast-path result. */ }
      }
      const supported = WEB_DEVICE_LANGUAGES.includes(language);
      if (!supported && !online) return fallback();
      const route: Route = online ? supported ? "prefer" : "cloud" : "device";
      let output: ModelOutput;
      try { output = await generation.generate(packed.prompt, route, score.speculativeForm, signal); }
      catch {
        signal.throwIfAborted();
        return fallback();
      }

      let text = output.text.trim();
      let citations: string[] = [];
      if (score.speculativeForm) {
        try {
          const answer = cited.parse(JSON.parse(text));
          if (answer.status !== "GROUNDED" || answer.citedFactIds.length === 0) {
            text = UNREVEALED;
          } else {
            citations = [...new Set(answer.citedFactIds.map((id) => id.replace(/^\[|\]$/g, "").replace(/^([FB])(\d+)$/, "$1_$2")))];
            text = citations.every((id) => packed.validFactAndBeatIds.has(id)) ? answer.answer : UNREVEALED;
          }
        } catch { text = UNREVEALED; }
      } else if (modelRefused(text) && online && output.source === "ON_DEVICE" &&
        (score.predicateOverlap >= config.predicateOverlapTau || score.isRecapIntent)) {
        try {
          output = await generation.generate(packed.prompt, "cloud", false, signal);
          text = output.text.trim();
        } catch { signal.throwIfAborted(); return refusal(); }
      }

      if (!score.speculativeForm) {
        const tags = [...text.matchAll(/\[([FB])_?(\d+)\]/g)].map((match) => match[1] + "_" + match[2]);
        citations = [...new Set(tags)].filter((id) => packed.validFactAndBeatIds.has(id));
        text = text.replace(/\[[FB]_?\d+\]/g, "").trim();
      }
      const gates = verifyOutput(text, slice, active);
      // Every online speculative form takes the same review path, regardless of a guessed outcome.
      if (score.speculativeForm || gates.status !== "ALLOW") {
        if (!online || !review) return refusal();
        let verdict;
        try {
          verdict = await review.evaluate({ query: question, answer: text, context: packed.context, signal,
            future: selectTopKLockbox(active, question, text, gates.flaggedTokens, score.activeEntityIds) });
        } catch { signal.throwIfAborted(); return refusal(); }
        // Non-English cloud answers may localize known nouns or start sentences with non-English words;
        // still hard-block every LOCKBOX_OUTPUT_HIT, English gate hit, and speculative denial.
        const translatedProperNounOnly = language !== "en" && !score.speculativeForm && gates.status === "UNKNOWN_PROPER_NOUN";
        if ((!translatedProperNounOnly && gates.status !== "ALLOW") || !verdict.supportedByPreCursorFacts || verdict.isSpoilerOrConfirmation ||
          (score.speculativeForm && speculativeDenial(text))) return refusal();
      }
      if (modelRefused(text)) return refusal();
      signal.throwIfAborted();
      return publicAnswer(text, citations, false, output, started, packed.estimatedTokens);
    },
  };
}

export class RollingMemory {
  #captions: Caption[] = [];

  push(caption: Caption) {
    this.#captions = [...this.#captions, caption].filter((item) => item.position >= caption.position - 300).slice(-800);
  }

  clear() { this.#captions = []; }

  at(position: number): Caption[] {
    return this.#captions.filter((caption) => caption.position <= position && caption.position >= position - 300);
  }

  summary(position: number): string {
    const recent = this.at(position);
    const seen = new Set<string>();
    const budget = 3500;
    let length = 0;
    return recent.slice().reverse().filter(({ text }) => {
      const key = contentTokens(text).join(" ");
      if (!key || seen.has(key) || length + text.length > budget) return false;
      seen.add(key);
      length += text.length;
      return true;
    }).reverse().map(({ text }) => text).join("\n");
  }

  async ask(question: string, position: number, options: {
    generation?: Generation; review?: Review; online: boolean; signal: AbortSignal;
  }): Promise<Answer> {
    const context = this.summary(position);
    const online = options.online;
    const graph: LoreGraphV25 = { id: "captions", schemaVersion: "2.5.0", title: "Watched captions", kind: "video",
      duration: position, entities: [], relationships: [], identityMerges: [], futureLockbox: [], benignRealWorldNames: [], beats: [] };
    const slice = temporalSlice(graph, position);
    slice.captions = this.at(position);
    const layer0 = classifyLayer0(question, slice);
    const speculation = layer0.speculativeForm || /^(?:is|are|did|does|will|was|were)\b/i.test(question.trim());
    if (!context || (speculation && !online)) return refusal();
    const captionFallback = () => {
      if (speculation) return refusal();
      const rawLines = context.split("\n")
        .map((line) => line.replace(/^(?:>>\s*|-\s*)+/, "").replace(/\s+/g, " ").trim())
        .filter((line) => line.length >= 12);
      // Merge rolling YouTube caption prefixes where a newer line extends the previous one.
      const deduped: string[] = [];
      for (const line of rawLines) {
        const prev = deduped.at(-1);
        if (prev && line.toLowerCase().startsWith(prev.toLowerCase().slice(0, Math.min(prev.length, 28)))) {
          deduped[deduped.length - 1] = line;
        } else if (!prev || !prev.toLowerCase().includes(line.toLowerCase())) {
          deduped.push(line);
        }
      }
      if (!deduped.length) return refusal();
      const terms = new Set(contentTokens(question));
      const recapLike = layer0.isRecapIntent || /\b(?:just|last|explain\w*|talk\w*|about|said|mention\w*)\b/i.test(question);
      const chosen = recapLike
        ? deduped.slice(-3)
        : deduped
          .map((line) => ({ line, score: contentTokens(line).filter((token) => terms.has(token)).length }))
          .filter((item) => item.score > 0)
          .sort((a, b) => b.score - a.score)
          .slice(0, 2)
          .map((item) => item.line);
      if (!chosen.length) return refusal();
      const digest = chosen.join(" ").replace(/\s+/g, " ").trim();
      return verifyOutput(digest, slice, []).status === "ALLOW" ? publicAnswer(digest, [], false) : refusal();
    };
    if (!options.generation) return captionFallback();
    try {
      const language = detectLanguageFast(question);
      if (!online && !WEB_DEVICE_LANGUAGES.includes(language)) return refusal();
      const started = performance.now();
      const prompt = CLOSED_WORLD + "\nWatched captions: " + JSON.stringify(context) + "\nQuestion: " + JSON.stringify(question.slice(0, 960));
      const output = await options.generation.generate(prompt, online ? (WEB_DEVICE_LANGUAGES.includes(language) ? "prefer" : "cloud") : "device", false, options.signal);
      const text = output.text.trim();
      const gates = verifyOutput(text, slice, []);
      const translatedCaptionOnly = online && language !== "en" && gates.status === "UNKNOWN_PROPER_NOUN";
      if (modelRefused(text) || (!translatedCaptionOnly && gates.status !== "ALLOW")) return refusal();
      if (online && !(await options.review?.support({ query: question, answer: text, context, signal: options.signal }))) return refusal();
      return publicAnswer(text, [], false, output, started, estimateTokens(prompt));
    } catch {
      options.signal.throwIfAborted();
      return captionFallback();
    }
  }
}
