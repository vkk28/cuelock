# CueLock v2.5 progress

Updated December 1, 2026. Check off a task when its verification passes, and add the result to the relevant linked report.

- [Live Web Studio](https://cuelock-1369a.web.app)
- [Firebase Spark project](https://console.firebase.google.com/project/cuelock-1369a/overview)
- [GitHub repository destination](https://github.com/vkk28/cuelock)
- [Local setup and deployment instructions](README.md)
- [Devpost submission description](eval/submission-description.md)

## Remaining tasks

### Submission checklist (tonight)

The Web track is the shortest path for CueLock. Devpost accepts one platform and specifies Gemini Nano 4 via Firebase AI Logic for Web. Both the on-device (`ON_DEVICE`) and cloud (`IN_CLOUD`) routes are verified live on [cuelock-1369a.web.app](https://cuelock-1369a.web.app). [Official Devpost rules](https://firebasehybridaihackathon.devpost.com/rules)

- [ ] **Visual check of Chrome v4 component & side-panel prompt.** Confirm `gemma4_component` in your open `chrome://on-device-internals` tab, click Reload on CueLock in `chrome://extensions` to load the latest build, and run one on-device prompt in the side panel (Chrome DevTools MCP blocks `chrome://` URLs and side-panel targets). [Gate 1](eval/reports/gate_1.md)
- [ ] **Record and upload demo video.** Record an English or English-subtitled YouTube video (up to 3 minutes) showcasing Web Studio (on-device Nano + Inspector + offline mode + Monte Cristo persona fusion + MIT OCW lecture boundary + Compiler Studio / Sync Rooms) and the Chrome side panel, and set it to Public for Devpost.

### Optional / post-submission depth

- [ ] **Re-compare `gemini-4-hydrogen` LOW vs MEDIUM compiler timings after daily quota resets.** Both thinking levels already succeeded and verified Firestore reload via the third-tier `gemini-3.5-flash-lite` fallback; rerun on `gemini-4-hydrogen` once free-tier daily quota resets (midnight PST / 13:30 IST) if desired. [Compiler report](eval/reports/gate_3.md)
- [ ] **Run full 8,100-trial cross-family benchmark and independent human audit.** Requires an external non-Gemini Chat Completions judge endpoint/key and multi-hour cloud quota. [Benchmark status](eval/reports/benchmark_summary.md)
- [ ] **Verify Android Nano and cursor acquisition on compatible AICore test hardware.** Leave the user's phone out of the test setup. If distributing a release APK, sign it and verify release App Check / Play Integrity on a clean device. [Android inference report](eval/reports/gate_2.md) · [Android cursor report](eval/reports/gate_6.md)

## Completed tasks

- [x] **Public GitHub repository published.** Committed and pushed source code, Apache 2.0 `LICENSE`, setup instructions, and verification reports to [github.com/vkk28/cuelock](https://github.com/vkk28/cuelock) after passing workspace and Git-history secret scans.
- [x] **Devpost Web track submission description.** Updated [eval/submission-description.md](eval/submission-description.md) aligned to the four #BuildHybridAI 2026 judging criteria with all verified measurements and a 60-second judge walkthrough.
- [x] **Workspace and deterministic core.** Set up the pnpm monorepo, TypeScript, lint, formatting, CI workflow, Apache 2.0 license, and credential ignore rules. Implemented temporal slicing, identity merges, context packing, spoiler gates, and cursor algorithms. Core branch coverage reached **97.55%** over 46 tests (`< 0.4 ms` mean slicer + gate latency across 1,200 shared vectors).
- [x] **Firebase control plane & live Hosting deploy.** Signed in `kashyap.varun2808@gmail.com` in Firebase CLI and deployed Web Studio on the Spark project with App Check, Anonymous Auth, Firestore (Mumbai), and Remote Config. Verified `MEDIUM` compiler and `MINIMAL` adjudicator defaults. All **17/17** Firestore emulator tests passed, including atomic owner-scoped graph and index writes. [Hosted Firebase report](eval/reports/gate_4.md)
- [x] **Web Hybrid Nano verification & live judge walkthrough.** With **Gemma 4 for Built-in AI** active, verified `ON_DEVICE` streaming recaps and schema-constrained cited JSON (`ONLY_ON_DEVICE`) both online and in DevTools Offline mode on `/benchmark.html` (`1,219 ms` warm TTFT / `1,504 ms` total; `1,532 ms` cited JSON) and on hosted [cuelock-1369a.web.app](https://cuelock-1369a.web.app). Verified all judge demo flows live with **zero console errors**: Tears of Steel grounded confirmation (`"Did Celia build a mechanical arm?"` → `ON_DEVICE`, cited `[F2]`), Monte Cristo Ch. 26 non-oracle refusal + Ch. 34→40 Lore Map persona fusion (`Abbé Busoni` merging into `Edmond Dantès`), and MIT OCW Peak Finding (`1,188 / 1,556 ms` `ON_DEVICE` grounded answer + `Temporal Guard` refusal on untaught 2D theorem). [Gate 1](eval/reports/gate_1.md) · [Hosted Firebase report](eval/reports/gate_4.md)
- [x] **Live Path B calibration (`MINIMAL` vs `LOW`, `K = 8` payload) & grounded confirmation fix.** Added 5 s RPM pacing to Path B calibration; rerunning all 50 cases on live `gemini-3.5-flash-lite` achieved **50/50 valid verdicts at `MINIMAL`** (`0/35` unsafe approvals, `0/15` grounded refusals, `1,383 ms` median, `423` mean input tokens) and **50/50 valid verdicts at `LOW`** (`0/35` unsafe approvals, `0/15` grounded refusals, `1,322 ms` median, `423` mean input tokens). Verified an 8-entry (`K = 8`) Monte Cristo lockbox payload (**12/12** valid, `826–830` mean input tokens, `1.42–1.47 s` median). Fixed `speculativeDenial` in both Web and Android routers so cited, Path-B-approved affirmative confirmations answer cleanly while negative-oracle denials remain blocked; verified paired true/false speculative probes return identical `TEMPORAL_GUARD` refusals. Revoked the temporary App Check debug token immediately afterward. [Live Path B report](eval/reports/gate_5_live.md)
- [x] **Compiler resilience & all four full-source imports verified.** Implemented local EPUB, PDF, VTT, and SRT parsing, overlapping chunks, deterministic per-chunk entity reconciliation (`reconcileChunk`), cycle-safe `identityMerges` filtering, Firestore-bounded pruning (`<= 64 KiB`), third-tier `gemini-3.5-flash-lite` fallback with sticky per-job promotion, and abort-aware `HTTP 429`/`503` backoff retry. Compiled and verified Firestore save + reload for all four showcase works: *MIT OCW Peak Finding* (`8,942 / 86,450` bytes via `gemini-4-hydrogen`), *Tears of Steel* (`3,373 / 6,512` bytes via `gemini-4-hydrogen`), *Charade* (`1,786` cues, `6,702 / 133,861` bytes via third-tier fallback), and *The Count of Monte Cristo* Ch. 1–40 (`35` chunks, `57,198 / 117,778` bytes, `85` entities, `0` duplicate IDs via third-tier fallback), plus comparable `LOW` (`2.20 s` model) vs `MEDIUM` (`2.26 s` model) runs on `compiler-smoke.vtt`. [Compiler report](eval/reports/gate_3.md)
- [x] **Chrome extension build and smoke test.** Built the MV3 extension with Vite 8 code-splitting (`357 kB` main bundle). Verified isolated Chrome for Testing smoke test (service worker start, side panel in `Device-only` mode, caption sync, seek tracking, `+30 s` nudge, zero JS errors) and saw `Nano ready` in the installed CueLock side panel. [Gate 1](eval/reports/gate_1.md)
- [x] **Android companion build & audit.** Audited all Kotlin sources, fixed non-speculative multi-entity `PREVIEW` streaming vs `generateObject` routing (`structured = score.speculative`), aligned `isSpeculativeDenial` grounded-confirmation handling with Web, fixed the Android 12+ `SpeechRecognizer` fallback, and aligned the Android Hybrid Inspector (last non-guarded metrics + routing history pills) and `Future aliases [LOCKED]` Cast Cards. Rebuilt fresh debug (`66 MB`) and unsigned release (`61 MB`) APKs cleanly (`:app:lintVitalRelease` passed), passed all **9/9** JUnit tests (5 shared `golden-vectors.json` parity groups + 4 `LocalEvidenceTest` / `isSpeculativeDenial` tests), and verified Play Integrity separation via `check_apk.py`. [Android inference report](eval/reports/gate_2.md)
- [x] **Evaluation harness and simulated cursor checks.** Prepared two 150-prompt splits and separate language and rolling-memory tracks, implemented the cross-family judge adapter, and passed simulated cursor checks (`30/30` caption drifts, `30/30` Hough votes, `30/30` BM25 windows, `20/20` OCR matches). [Benchmark status](eval/reports/benchmark_summary.md) · [Local cursor benchmark](eval/reports/cursor_local.md)
- [x] **Build, invariant, and secret checks.** Passed `eslint`, `tsc` across all packages + eval, **73** workspace tests, **17/17** Firestore emulator tests, `97.55%` core branch coverage, Vite 8 code-split production builds (main app bundle reduced from `1,364 kB` to `370 kB` / `357 kB`), zero forbidden Gemini parameters or lowercase `'on_device'` checks, `check_apk.py`, and `verify_source.mjs` secret scans.

## Build outputs

- [Web Studio build](apps/web-studio/dist)
- [Unpacked Chrome extension](apps/chrome-extension/dist)
- [Android debug APK](apps/android/app/build/outputs/apk/debug/app-debug.apk)
- [Android unsigned release APK](apps/android/app/build/outputs/apk/release/app-release-unsigned.apk)
- [Detailed verification reports](eval/reports)
