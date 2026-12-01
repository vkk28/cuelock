import { getGenerativeModel, InferenceMode, Schema } from "firebase/ai";
import type { AI, OnDeviceParams } from "firebase/ai";
import { z } from "zod";
import { matchMediaTitle, parseSmartPosition } from "@cuelock/core";
import type { LoreGraphV25 } from "@cuelock/core";
import type { CueLockConfig } from "./config";
import type { Inference } from "./modelManager";

const SnapPayloadSchema = z.object({
  mediaTitle: z.string().max(220).default(""),
  positionText: z.string().max(80).default(""),
  kind: z.enum(["video", "book", "lecture", "unknown"]).default("unknown"),
});

const snapConstraint = {
  type: "object",
  properties: {
    mediaTitle: { type: "string" },
    positionText: { type: "string" },
    kind: { type: "string", enum: ["video", "book", "lecture", "unknown"] },
  },
  required: ["mediaTitle", "positionText", "kind"],
  additionalProperties: false,
};

const snapSchema = Schema.object({
  properties: {
    mediaTitle: Schema.string(),
    positionText: Schema.string(),
    kind: Schema.enumString({ enum: ["video", "book", "lecture", "unknown"] }),
  },
});

const SNAP_PROMPT = [
  "Read ONLY the visible media player or ebook reader chrome in this screenshot.",
  "Extract the visible title (movie, show, book, or lecture) and current playback timestamp, chapter, page number (e.g. 'p 255/400'), or progress percentage (e.g. '45%').",
  "Never guess plot details or hidden info. Leave empty strings if not visible.",
  'Return strict JSON: {"mediaTitle": "...", "positionText": "...", "kind": "video|book|lecture|unknown"}.',
].join(" ");

export interface ScreenSnapMatch {
  mediaTitle: string;
  positionText: string;
  kind: "video" | "book" | "lecture" | "unknown";
  source: Inference;
  matchedGraph?: LoreGraphV25;
  position?: number;
  label?: string;
}

export async function captureSingleScreenFrame(maxWidth = 1024): Promise<string> {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    throw new Error("Screen capture is not supported in this browser.");
  }
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 1 }, audio: false });
  try {
    const video = document.createElement("video");
    video.srcObject = stream;
    video.muted = true;
    if (video.readyState < 1) {
      await new Promise<void>((resolve) => {
        video.addEventListener("loadedmetadata", () => resolve(), { once: true });
      });
    }
    await video.play();
    const scale = video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
    const width = Math.max(1, Math.round(video.videoWidth * scale));
    const height = Math.max(1, Math.round(video.videoHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable.");
    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.78);
    return dataUrl.replace(/^data:image\/jpeg;base64,/, "");
  } finally {
    for (const track of stream.getTracks()) track.stop();
  }
}

export function parseSnapJson(raw: string): z.infer<typeof SnapPayloadSchema> | undefined {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end <= start) return undefined;
  try {
    return SnapPayloadSchema.parse(JSON.parse(cleaned.slice(start, end + 1)));
  } catch { return undefined; }
}

export async function readScreenPosition(options: {
  ai: AI;
  config: CueLockConfig;
  base64Jpeg: string;
  catalog: readonly LoreGraphV25[];
  currentGraph: LoreGraphV25;
  online: boolean;
  signal?: AbortSignal;
}): Promise<ScreenSnapMatch> {
  const { ai, config, base64Jpeg, catalog, currentGraph, online } = options;
  const onDeviceParams: OnDeviceParams = {
    createOptions: {
      expectedInputs: [{ type: "text" as const, languages: ["en"] }, { type: "image" as const }],
      expectedOutputs: [{ type: "text" as const, languages: ["en"] }],
    },
    promptOptions: { responseConstraint: snapConstraint },
  };
  const model = getGenerativeModel(ai, {
    mode: online ? InferenceMode.PREFER_ON_DEVICE : InferenceMode.ONLY_ON_DEVICE,
    onDeviceParams,
    ...(online ? {
      inCloudParams: {
        model: config.cloudFallbackModel,
        generationConfig: {
          maxOutputTokens: 180,
          responseMimeType: "application/json",
          responseSchema: snapSchema,
        },
      },
    } : {}),
  });

  const signal = options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(20_000)]) : AbortSignal.timeout(20_000);
  const { response } = await model.generateContent(
    [SNAP_PROMPT, { type: "inlineData", inlineData: { mimeType: "image/jpeg", data: base64Jpeg } }],
    { signal },
  );
  const source = response.inferenceSource?.toUpperCase();
  if (source !== "ON_DEVICE" && source !== "IN_CLOUD") {
    throw new Error("Missing inference provenance for screen snap.");
  }
  const parsed = parseSnapJson(response.text());
  if (!parsed) throw new Error("Could not read a player clock or page number from that frame.");

  const matchedGraph = parsed.mediaTitle ? matchMediaTitle(parsed.mediaTitle, catalog) : undefined;
  const target = matchedGraph ?? currentGraph;
  const smart = parsed.positionText
    ? parseSmartPosition(parsed.positionText, { kind: target.kind, duration: target.duration })
    : undefined;

  return {
    mediaTitle: parsed.mediaTitle,
    positionText: parsed.positionText,
    kind: parsed.kind,
    source,
    matchedGraph,
    position: smart?.position,
    label: smart?.label ?? (parsed.positionText || undefined),
  };
}
