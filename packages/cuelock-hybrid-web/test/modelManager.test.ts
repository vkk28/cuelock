import { afterEach, describe, expect, it, vi } from "vitest";
import { InferenceMode } from "firebase/ai";
import type { AI, OnDeviceParams } from "firebase/ai";
import { defaultConfig } from "../src/config";
import { ModelManager, WEB_DEVICE_LANGUAGES } from "../src/modelManager";

const { initializeDeviceModel, generateContent } = vi.hoisted(() => ({
  initializeDeviceModel: vi.fn(async () => undefined),
  generateContent: vi.fn<(mode: string, prompt: string) => Promise<{ response: { inferenceSource: string; text: () => string } }>>()
    .mockImplementation((mode) => Promise.resolve({ response: {
      inferenceSource: mode === "only_on_device" ? "ON_DEVICE" : "IN_CLOUD",
      text: () => '{"status":"GROUNDED","citedFactIds":["F1"],"answer":"Celia built a mechanical arm."}',
    } })),
}));
vi.mock("firebase/ai", async (importOriginal) => ({
  ...await importOriginal<typeof import("firebase/ai")>(),
  getGenerativeModel: (...[, { mode, onDeviceParams }]: [AI, { mode: string; onDeviceParams: OnDeviceParams }]) => ({
    initializeDeviceModel,
    generateContent: (prompt: string) => {
      expect(onDeviceParams.promptOptions?.responseConstraint).toBeDefined();
      return generateContent(mode, prompt);
    },
  }),
}));

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("Nano activation", () => {
  it("starts the model setups and language detector in the click and checks configured languages", async () => {
    const availability = vi.fn(async () => "available");
    const create = vi.fn(async () => ({ detect: async () => [] }));
    vi.stubGlobal("LanguageModel", { availability });
    vi.stubGlobal("LanguageDetector", { create });
    const manager = new ModelManager({} as AI, defaultConfig);
    const result = manager.enableOnDeviceAI();

    expect(initializeDeviceModel).toHaveBeenCalledTimes(4);
    expect(create).toHaveBeenCalledTimes(1);
    await expect(result).resolves.toBe(true);
    expect(availability).toHaveBeenCalledWith({
      expectedInputs: [{ type: "text", languages: WEB_DEVICE_LANGUAGES }],
      expectedOutputs: [{ type: "text", languages: WEB_DEVICE_LANGUAGES }],
    });
  });

  it("uses a structured device-only session even when cloud is configured", async () => {
    vi.stubGlobal("LanguageModel", { availability: async () => "available" });
    const manager = new ModelManager({} as AI, defaultConfig);
    await expect(manager.enableOnDeviceAI()).resolves.toBe(true);

    const result = await manager.generate("What did Celia build?", "device", true, new AbortController().signal);

    expect(generateContent).toHaveBeenCalledExactlyOnceWith(InferenceMode.ONLY_ON_DEVICE, "What did Celia build?");
    expect(result.source).toBe("ON_DEVICE");
    expect(JSON.parse(result.text)).toEqual({ status: "GROUNDED", citedFactIds: ["F1"], answer: "Celia built a mechanical arm." });
  });

  it("leaves Nano unavailable when setup resolves without a Chrome model", async () => {
    vi.stubGlobal("LanguageModel", { availability: async () => "unavailable" });
    const manager = new ModelManager({} as AI, defaultConfig);

    await expect(manager.enableOnDeviceAI()).resolves.toBe(false);
    await expect(manager.generate("A recap", "device", false, new AbortController().signal))
      .rejects.toThrow("Requested inference path is unavailable");
  });
});
