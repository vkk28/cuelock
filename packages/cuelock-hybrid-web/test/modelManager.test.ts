import { afterEach, describe, expect, it, vi } from "vitest";
import type { AI } from "firebase/ai";
import { defaultConfig } from "../src/config";
import { ModelManager, WEB_DEVICE_LANGUAGES } from "../src/modelManager";

const { initializeDeviceModel } = vi.hoisted(() => ({ initializeDeviceModel: vi.fn(async () => undefined) }));
vi.mock("firebase/ai", async (importOriginal) => ({
  ...await importOriginal<typeof import("firebase/ai")>(),
  getGenerativeModel: () => ({ initializeDeviceModel }),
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

    expect(initializeDeviceModel).toHaveBeenCalledTimes(3);
    expect(create).toHaveBeenCalledTimes(1);
    await expect(result).resolves.toBe(true);
    expect(availability).toHaveBeenCalledWith({
      expectedInputs: [{ type: "text", languages: WEB_DEVICE_LANGUAGES }],
      expectedOutputs: [{ type: "text", languages: WEB_DEVICE_LANGUAGES }],
    });
  });

  it("leaves Nano unavailable when setup resolves without a Chrome model", async () => {
    vi.stubGlobal("LanguageModel", { availability: async () => "unavailable" });
    const manager = new ModelManager({} as AI, defaultConfig);

    await expect(manager.enableOnDeviceAI()).resolves.toBe(false);
    await expect(manager.generate("A recap", "device", false, new AbortController().signal))
      .rejects.toThrow("Requested inference path is unavailable");
  });
});
