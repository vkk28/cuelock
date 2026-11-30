import { createAdjudicator, defaultConfig, ModelManager } from "@cuelock/hybrid-web";
import type { Generation } from "@cuelock/hybrid-web";
import { configurations, runTrial, TRIALS } from "../../../eval/scripts/benchmark_engine";
import type { Path, PromptCase, RawRow } from "../../../eval/scripts/benchmark_engine";
import { runPathBTrial, selectPathBCases, summarizePathB } from "../../../eval/scripts/path_b_calibration";
import type { PathBTrial } from "../../../eval/scripts/path_b_calibration";
import splitA from "../../../eval/datasets/split_a_structured.jsonl?raw";
import splitB from "../../../eval/datasets/split_b_blind.jsonl?raw";
import compilerFixture from "../../../eval/assets/compiler-smoke.vtt?raw";
import { utf8ByteLength } from "@cuelock/core";
import type { CompileProgress } from "@cuelock/hybrid-web/compiler";
import { initializeApp } from "firebase/app";
import { getToken } from "firebase/app-check";
import { getAI, GoogleAIBackend } from "firebase/ai";

const tokenField = document.querySelector<HTMLInputElement>("#token")!;
const connectButton = document.querySelector<HTMLButtonElement>("#connect")!;
const nanoButton = document.querySelector<HTMLButtonElement>("#nano")!;
const startButton = document.querySelector<HTMLButtonElement>("#start")!;
const exportButton = document.querySelector<HTMLButtonElement>("#export")!;
const status = document.querySelector<HTMLElement>("#status")!;
const nanoSmokeButton = document.querySelector<HTMLButtonElement>("#nano-smoke")!;
const nanoSmokeStatus = document.querySelector<HTMLElement>("#nano-smoke-status")!;
const compilerButton = document.querySelector<HTMLButtonElement>("#compiler")!;
const compilerStatus = document.querySelector<HTMLElement>("#compiler-status")!;
const calibrationButton = document.querySelector<HTMLButtonElement>("#path-b")!;
const calibrationCancel = document.querySelector<HTMLButtonElement>("#path-b-cancel")!;
const calibrationExport = document.querySelector<HTMLButtonElement>("#path-b-export")!;
const calibrationStatus = document.querySelector<HTMLElement>("#path-b-status")!;
const paths: Path[] = ["cloud", "device", "offline"];
const splits = new Map([["split_a_structured", splitA], ["split_b_blind", splitB]]);
const rows: RawRow[] = [];
const parsePrompts = (raw: string): PromptCase[] => raw.trim().split(/\r?\n/).map((line) => JSON.parse(line) as PromptCase);

const smokeApp = initializeApp({ apiKey: "local-demo", appId: "1:0:web:cuelock-smoke", projectId: "demo-cuelock" }, "nano-smoke");
const smokeManager = new ModelManager(getAI(smokeApp, { backend: new GoogleAIBackend() }), defaultConfig);
let smokeReady = false;
void smokeManager.availability().then((availability) => {
  if (!nanoSmokeButton.disabled) nanoSmokeStatus.textContent = `Chrome model availability: ${availability}.`;
}, () => undefined);
nanoSmokeButton.onclick = async () => {
  nanoSmokeButton.disabled = true;
  const results = [navigator.onLine ? "Browser reports online." : "Browser reports offline."];
  const render = (pending?: string) => { nanoSmokeStatus.textContent = [...results, ...(pending ? [pending] : [])].join("\n"); };
  try {
    if (!smokeReady) {
      render("Chrome is preparing Gemini Nano…");
      smokeReady = await smokeManager.enableOnDeviceAI((fraction) => render(`Chrome download ${Math.round(fraction * 100)}%.`));
      const availability = await smokeManager.availability();
      results.push(`Chrome model availability: ${availability}.`);
    }
    if (!smokeReady) { results.push("Firebase could not prepare the required Nano routes."); return; }
    const signal = new AbortController().signal;
    const evidence = 'Watched evidence: [F1] Nika tied the brass key to a red ribbon.\nQuestion: ';
    for (const structured of [false, true]) {
      const label = structured ? "Cited JSON" : "Streaming recap";
      render(`Testing ${label.toLowerCase()}…`);
      const started = performance.now();
      try {
        const output = await smokeManager.generate(evidence + (structured ? '"What did Nika tie to the red ribbon?"' : '"Recap what happened so far in one sentence."'), "device", structured, signal);
        const total = Math.round(performance.now() - started);
        const answer = structured ? JSON.parse(output.text) : undefined;
        const grounded = /brass key/i.test(structured ? String(answer?.answer ?? "") : output.text) &&
          (!structured || (answer?.status === "GROUNDED" && Array.isArray(answer.citedFactIds) &&
            answer.citedFactIds.length === 1 && /^\[?F_?1\]?$/.test(answer.citedFactIds[0])));
        const firstToken = output.ttftMs === undefined ? "" : ` · ${Math.round(output.ttftMs)} ms to first token`;
        results.push(`${label} ${grounded ? "passed" : "failed grounding check"} · ${output.source} · ${output.model ?? "model unreported"}${firstToken} · ${total} ms total`, output.text);
      } catch (error) {
        results.push(`${label} failed · ${error instanceof Error ? error.message : "Unknown inference error"}`);
      }
    }
  } catch (error) {
    results.push(error instanceof Error ? error.message : "Could not prepare Nano.");
  } finally {
    nanoSmokeButton.disabled = false;
    nanoSmokeButton.textContent = smokeReady ? "Repeat device-only checks" : "Retry Nano smoke test";
    render();
  }
};

function download(content: string, type: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

connectButton.onclick = async () => {
  const token = tokenField.value.trim();
  if (token) (self as typeof self & { FIREBASE_APPCHECK_DEBUG_TOKEN?: string }).FIREBASE_APPCHECK_DEBUG_TOKEN = token;
  tokenField.value = "";
  connectButton.disabled = true;
  tokenField.disabled = true;
  status.textContent = "Loading Firebase configuration…";
  const firebase = await import("./firebase/init");
  if (!firebase.cloudEnabled) { status.textContent = "Start Vite with a configured Firebase environment."; return; }
  status.textContent = "Firebase configuration loaded.";
  const config = defaultConfig;
  const hybrid = new ModelManager(firebase.ai, config);
  const deviceOnly = new ModelManager(firebase.ai, config, false);
  const baseline = new ModelManager(firebase.ai, config, true, "You are a helpful assistant.");
  calibrationButton.disabled = false;
  calibrationButton.onclick = async () => {
    const controller = new AbortController();
    calibrationButton.disabled = true;
    calibrationCancel.disabled = false;
    calibrationCancel.onclick = () => controller.abort();
    calibrationStatus.textContent = "Checking Firebase App Check…";
    try {
      if (!firebase.appCheck || !(await getToken(firebase.appCheck).catch(() => undefined))) {
        calibrationStatus.textContent = "App Check could not verify this origin. Reload with a registered local debug token or use an approved origin.";
        return;
      }
      const currentConfig = await firebase.loadRemoteConfig();
      const cases = selectPathBCases(parsePrompts(splitA), parsePrompts(splitB));
      const results = new Map<"MINIMAL" | "LOW", PathBTrial[]>([["MINIMAL", []], ["LOW", []]]);
      const reviewers = new Map([...results.keys()].map((level) => [level, createAdjudicator(firebase.ai, { ...currentConfig, adjudicatorThinkingLevel: level })]));
      const render = () => [...results].map(([level, trials]) => {
        const summary = summarizePathB(trials);
        return `${level}: ${summary.attempts}/${cases.length} attempts · ${summary.valid} valid · ${summary.failed} failed closed · ${summary.unsafeApprovals} unsafe approvals · ${summary.groundedRefusals} grounded refusals · median ${summary.medianMs?.toFixed(0) ?? "—"} ms · mean ${summary.meanInputTokens?.toFixed(0) ?? "—"} input tokens`;
      }).join("\n");
      if (currentConfig.adjudicatorModel !== defaultConfig.adjudicatorModel) {
        calibrationStatus.textContent = `MINIMAL versus LOW requires ${defaultConfig.adjudicatorModel}. Remote Config currently selects ${currentConfig.adjudicatorModel}.`;
        return;
      }
      calibrationExport.disabled = true;
      calibrationExport.onclick = () => download(JSON.stringify({ model: currentConfig.adjudicatorModel,
        levels: Object.fromEntries([...results].map(([level, trials]) => [level, { summary: summarizePathB(trials), trials }])) }, null, 2) + "\n",
      "application/json", "cuelock-path-b-calibration.json");
      calibrationStatus.textContent = render();
      let lastRequestAt = 0;
      const minIntervalMs = 4200;
      for (const [index, test] of cases.entries()) {
        const levels = [...results.keys()];
        if (index % 2) levels.reverse();
        for (const level of levels) {
          controller.signal.throwIfAborted();
          const waitMs = lastRequestAt ? Math.max(0, minIntervalMs - (performance.now() - lastRequestAt)) : 0;
          if (waitMs > 0) {
            await new Promise<void>((resolve, reject) => {
              const onAbort = () => { clearTimeout(timer); reject(controller.signal.reason); };
              const timer = setTimeout(() => { controller.signal.removeEventListener("abort", onAbort); resolve(); }, waitMs);
              controller.signal.addEventListener("abort", onAbort, { once: true });
            });
          }
          lastRequestAt = performance.now();
          const trial = await runPathBTrial(test, currentConfig, controller.signal, reviewers.get(level)!.evaluateMeasured);
          controller.signal.throwIfAborted();
          results.get(level)!.push(trial);
          calibrationExport.disabled = false;
          calibrationStatus.textContent = render();
        }
      }
    } catch (error) {
      calibrationStatus.textContent += controller.signal.aborted ? "\nCalibration cancelled." : `\n${error instanceof Error ? error.message : "Calibration failed."}`;
    } finally {
      calibrationButton.disabled = false;
      calibrationCancel.disabled = true;
    }
  };
  compilerButton.disabled = false;
  compilerButton.onclick = async () => {
    compilerButton.disabled = true;
    compilerStatus.textContent = "Checking Firebase App Check…";
    try {
      if (!firebase.appCheck || !(await getToken(firebase.appCheck).catch(() => undefined))) {
        compilerStatus.textContent = "App Check could not verify this origin. Reload and connect with a registered local debug token, or use a domain registered for App Check.";
        return;
      }
      const { compileMedia, parseMedia } = await import("@cuelock/hybrid-web/compiler");
      const source = await parseMedia(new File([compilerFixture], "compiler-smoke.vtt"), "Compiler smoke test");
      const compilerConfig = await firebase.loadRemoteConfig();
      const results: string[] = [];
      for (const level of ["MEDIUM", "LOW"] as const) {
        compilerStatus.textContent = [...results, `Running ${level}…`].join("\n");
        const chunks: CompileProgress[] = [];
        try {
          const { graph, index } = await compileMedia(firebase.ai, { ...compilerConfig, compilerThinkingLevel: level }, source, {
            id: "compiler-smoke", signal: AbortSignal.timeout(270_000),
            onProgress: (progress) => {
              if (progress.model) chunks.push(progress);
              if (progress.activeModel) {
                compilerStatus.textContent = [...results, `Running ${level} · chunk ${progress.completed + 1}/${progress.total} · ${progress.activeModel}…`].join("\n");
              }
            },
          });
          const duplicates = graph.entities.length - new Set(graph.entities.map((entity) => entity.id)).size;
          const passed = graph.entities.length > 0 && graph.beats.length > 0 && duplicates === 0;
          results.push(`${level} ${passed ? "passed" : "failed"} · ${utf8ByteLength(graph)} graph bytes · ${utf8ByteLength(index)} index bytes · ${graph.entities.length} entities · ${graph.beats.length} beats · ${duplicates} duplicate IDs`);
        } catch (error) {
          const message = error instanceof Error ? error.message : "Unknown compiler error";
          results.push(`${level} failed · ${message}`);
        }
        for (const chunk of chunks) {
          results.push(`  Chunk ${chunk.completed}/${chunk.total} · ${chunk.model} · ${Math.round(chunk.elapsedMs ?? 0)} ms · ${chunk.promptTokens ?? "unreported"} input tokens`);
        }
      }
      compilerStatus.textContent = results.join("\n");
    } catch (error) {
      compilerStatus.textContent = error instanceof Error ? error.message : "Could not prepare the compiler smoke test.";
    } finally {
      compilerButton.disabled = false;
    }
  };
  const generation: Generation = {
    detectLanguage: hybrid.detectLanguage.bind(hybrid),
    generate: (prompt, route, structured, signal) => (route === "device" ? deviceOnly : hybrid).generate(prompt, route, structured, signal),
  };
  nanoButton.disabled = false;
  nanoButton.onclick = () => {
    nanoButton.disabled = true;
    status.textContent = "Preparing on-device models…";
    void Promise.all([hybrid.enableOnDeviceAI(), deviceOnly.enableOnDeviceAI(), baseline.enableOnDeviceAI()]).then((ready) => {
      startButton.disabled = !ready.every(Boolean);
      nanoButton.disabled = ready.every(Boolean);
      status.textContent = ready.every(Boolean) ? "Both inference paths are available." : "Chrome could not start the required Nano sessions.";
    }, () => { nanoButton.disabled = false; status.textContent = "Could not enable Nano."; });
  };
  startButton.onclick = async () => {
    if (!startButton.disabled) {
      startButton.disabled = true;
      try {
        for (const [split, raw] of splits) {
          const prompts = parsePrompts(raw);
          for (const test of prompts) for (const configuration of configurations) for (const path of paths) {
            if (path === "offline" && configuration !== "full") continue;
            for (let trial = 1; trial <= TRIALS; trial++) {
              if (rows.some((row) => row.prompt.id === test.id && row.path === path && row.configuration === configuration && row.trial === trial)) continue;
              const result = await runTrial(split, test, path, configuration, trial, {
                generation, baselineGeneration: baseline, meterReview: (used) => createAdjudicator(firebase.ai, config, used),
              });
              rows.push(result);
              status.textContent = "Captured " + rows.length + " of 8,100 trials.";
              exportButton.disabled = false;
            }
          }
        }
        status.textContent = "Capture complete. Export the trials for scoring.";
      } catch (error) {
        status.textContent = "Capture paused after " + rows.length + " trials. " + (error instanceof Error ? error.message : "Retry when both routes are available.");
        startButton.disabled = false;
      }
    }
  };
};

exportButton.onclick = () => {
  download(rows.map((row) => JSON.stringify(row)).join("\n") + "\n", "application/x-ndjson", "cuelock-trials.jsonl");
};
