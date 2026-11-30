import type { RemoteConfig } from "firebase/remote-config";
import { getValue } from "firebase/remote-config";

export const defaultConfig = {
  compilerModel: "gemini-4-hydrogen",
  compilerFallbackModel: "gemini-3.8-flash",
  compilerThinkingLevel: "MEDIUM" as "LOW" | "MEDIUM",
  compilerMaxOutputTokens: 16_384,
  cloudFallbackModel: "gemini-3.5-flash-lite",
  adjudicatorModel: "gemini-3.5-flash-lite",
  adjudicatorThinkingLevel: "MINIMAL" as "MINIMAL" | "LOW",
  webInputTokenBudget: 3200,
  androidInputTokenBudget: 1800,
  maxOutputTokens: 220,
  predicateOverlapTau: 0.35,
  featuredGraphIds: ["tears-of-steel-cc", "monte-cristo-pg", "mit-ocw-lecture-cc", "charade-1963-uspd"],
};
export type CueLockConfig = typeof defaultConfig;

export function readConfig(remote: RemoteConfig): CueLockConfig {
  function model(key: "compilerModel" | "compilerFallbackModel" | "cloudFallbackModel" | "adjudicatorModel") {
    const value = getValue(remote, key).asString();
    return /^gemini-[\w.-]+$/.test(value) ? value : defaultConfig[key];
  }
  function number(key: "compilerMaxOutputTokens" | "webInputTokenBudget" | "androidInputTokenBudget" | "maxOutputTokens" | "predicateOverlapTau", min: number, max: number) {
    const value = getValue(remote, key).asNumber();
    return value >= min && value <= max ? value : defaultConfig[key];
  }
  let featuredGraphIds = defaultConfig.featuredGraphIds;
  try {
    const value: unknown = JSON.parse(getValue(remote, "featuredGraphIds").asString());
    if (Array.isArray(value) && value.every((id): id is string => typeof id === "string" && /^[\w-]+$/.test(id))) featuredGraphIds = value;
  } catch { /* Use the built-in catalog if the Remote Config value is malformed. */ }
  return {
    compilerModel: model("compilerModel"), compilerFallbackModel: model("compilerFallbackModel"),
    cloudFallbackModel: model("cloudFallbackModel"), adjudicatorModel: model("adjudicatorModel"),
    compilerThinkingLevel: getValue(remote, "compilerThinkingLevel").asString() === "LOW" ? "LOW" : "MEDIUM",
    adjudicatorThinkingLevel: getValue(remote, "adjudicatorThinkingLevel").asString() === "LOW" ? "LOW" : "MINIMAL",
    compilerMaxOutputTokens: number("compilerMaxOutputTokens", 2048, 32768),
    webInputTokenBudget: number("webInputTokenBudget", 256, 8192),
    androidInputTokenBudget: number("androidInputTokenBudget", 256, 8192),
    maxOutputTokens: number("maxOutputTokens", 80, 2048),
    predicateOverlapTau: number("predicateOverlapTau", 0.01, 1), featuredGraphIds,
  };
}
