# CueLock v2.5 — Complete Project Progress & Verification Record

Updated December 1, 2026. Check off a task when its verification passes, and record detailed measurements in the linked reports under [eval/reports](eval/reports).

- **Live Web Studio:** [https://cuelock-1369a.web.app](https://cuelock-1369a.web.app)
- **Public GitHub Repository:** [https://github.com/vkk28/cuelock](https://github.com/vkk28/cuelock) (Apache 2.0 `LICENSE`)
- **Firebase Spark Project:** [cuelock-1369a](https://console.firebase.google.com/project/cuelock-1369a/overview)
- **Devpost Submission Description:** [eval/submission-description.md](eval/submission-description.md)
- **Setup & Deployment Guide:** [README.md](README.md)

---

## Remaining tasks

### Final submission checklist (tonight)

- [ ] **Visual check of Chrome v4 component & side-panel prompt.** Glance at your open `chrome://on-device-internals` tab to confirm `gemma4_component`, click **Reload** on CueLock in `chrome://extensions` to pick up the latest code-split [apps/chrome-extension/dist](apps/chrome-extension/dist), and run one prompt in the side panel (Chrome DevTools MCP blocks `chrome://` URLs and side-panel targets). [Gate 1](eval/reports/gate_1.md)
- [ ] **Record and upload demo video.** Record a public English (or English-subtitled) YouTube video (≤ 3 minutes) showing Web Studio (`ON_DEVICE` Nano + Hybrid Inspector + Offline mode + *Monte Cristo* Ch. 26→40 persona fusion + *MIT OCW* lecture boundary + Compiler Studio / Sync Rooms), the Chrome MV3 side panel, and optionally the Android companion, then submit on [Devpost](https://firebasehybridaihackathon.devpost.com/).

### Post-submission / external-dependency tasks (non-blocking)

- [ ] **Optional `gemini-4-hydrogen` LOW vs MEDIUM compiler re-comparison.** Both thinking levels already passed and verified Firestore reload via the third-tier `gemini-3.5-flash-lite` fallback; optionally re-measure on `gemini-4-hydrogen` once free-tier daily quota resets (midnight PST / 13:30 IST). [Compiler report](eval/reports/gate_3.md)
- [ ] **Full 8,100-trial 3-trial cross-family benchmark & independent human audit.** Harness, datasets (`split_a_structured.jsonl`, `split_b_blind.jsonl`, `lang_track.jsonl`, `rolling_memory.jsonl`), Wilson 95% bounds, and audit CSV exporter are built and verified locally; live 8,100-trial capture requires an external non-Gemini Chat Completions judge API key (`CUELOCK_JUDGE_*`), multi-hour cloud quota, and independent human sign-off. [Benchmark status](eval/reports/benchmark_summary.md)
- [ ] **Physical AICore Android hardware gates (Gates 2 & 6) & release APK signing.** Runtime Android 16 emulator verification passed (zero crashes), while physical AICore Preview Nano 4 streaming/`generateObject`/512 px image inference in Airplane Mode, real noisy living-room TV audio lock, real printed-page OCR lock, and release APK signing + Play Integrity verification on a clean device require compatible AICore hardware (leaving the user's phone out of the test setup). [Android inference report](eval/reports/gate_2.md) · [Android cursor report](eval/reports/gate_6.md)

---

## Completed engineering & verification (full inventory)

### 1. Monorepo, deterministic core (`packages/cuelock-core`) & cross-platform parity
- [x] **Workspace & engineering hygiene:** pnpm monorepo (`strict: true`, `noUncheckedIndexedAccess: true`), ESLint, Prettier, GitHub Actions CI, root Apache 2.0 `LICENSE`, strict `.gitignore` blocking `.env*`, `google-services.json`, keystores, APKs, and debug tokens.
- [x] **Unified Lore Graph IR (`schemaVersion: "2.5.0"`):** Zod schemas enforcing `<= 64 KiB` main graph docs, deterministic `F_#` fact / `B_#` beat IDs, acyclic `identityMerges`, and sharded `indices/cursor_v1` (`HOUGH_PHONETIC_POSTINGS` for video/lecture, `CHAPTER_IDF_FINGERPRINTS` for books).
- [x] **Temporal Slicer & Directed Persona Merges:** Computes `effectiveCursor = max(0, position + syncOffset)`, filters all post-cursor entities/aliases/facts/relationships/beats, fuses `identityMerges` once `revealedAt <= effectiveCursor`, and computes `hasPreCursorCoOccurrence` for unmerged pairs.
- [x] **Non-Oracle Spoiler Firewall (`Layer 0`, `Gate 3A`, `Gate 3B`):** Lockbox-independent Rule 1 (explicit identity/fate/betrayal probes) + Rule 2 (polarity attribution with zero-unmatched-noun past-anchor guard); Gate 3A strict pre-cursor proper-noun allowlist permanently excluding `userQueryTokens`; Gate 3B expanded semantic lockbox + directed unmerged-persona guard (allowing legitimate Chapter 26 Busoni/Dantès co-occurrence while blocking equivalence leaks); compile-time unigram-only span subtraction + deterministic top-$K$ ($K = 8$) lockbox selector.
- [x] **Priority Context Packer & 2 KB Language Fast-Path:** Packs active + preceding beats, merged entity facts, relationships, prior turn, and ephemeral captions within platform token budgets; Unicode script + Latin stopword detector (`11/11` language track accuracy).
- [x] **Cursor Acquisition Algorithms:** Phonetic consonant skeleton + 1D Hough timestamp-offset voting with continuity prior and early-lock threshold, sliding-window BM25 fallback, and winnowed rare-word IDF chapter fingerprinting. Simulated benchmark passed **30/30** caption drifts (`0.497 ms`), **30/30** Hough votes (`0.010 ms`), **30/30** BM25 windows, and **20/20** OCR matches (`0.037 ms`). [Local cursor benchmark](eval/reports/cursor_local.md)
- [x] **Core Coverage & Shared Golden Fixture:** `packages/cuelock-core/fixtures/golden-vectors.json` passes 100% in both TypeScript (Vitest) and Kotlin (JUnit). `@cuelock/core` reached **97.55% branch coverage** (`99.13%` statements) across 46 tests, with **0.381 ms** mean slicer + gate latency across 1,200 shared-vector checks. [Local firewall report](eval/reports/gate_5.md)

### 2. Firebase control plane & security rules (`firebase/`)
- [x] **Spark Free-Tier Production Deploy:** Deployed under `kashyap.varun2808@gmail.com` on `cuelock-1369a` (Firebase Hosting, Anonymous Auth, Firestore in Mumbai, Remote Config v1, production reCAPTCHA App Check). Zero Blaze billing or Cloud Functions required.
- [x] **Hardened Firestore Rules & Emulator Suite:** Explicit read-only rules on `/public_graphs/{graphId}` and `/public_graphs/{graphId}/indices/{indexId}`, owner-scoped bounded private graphs + `isValidCursorIndex` sharded indices, `0..1,000,000` cursor validation rejecting `-1`/`NaN`/`Infinity`/`-Infinity`/strings, and Slowest-Viewer Sync Rooms enforcing `graphId`, `updatedAt == request.time` (`serverTimestamp()`), member self-update/leave, 20-member cap, and removal-only host ghost-kick. All **17/17** `@firebase/rules-unit-testing` emulator tests pass. [Rules report](eval/reports/gate_4_rules.md) · [Hosted Firebase report](eval/reports/gate_4.md)

### 3. Web hybrid router, live Path B calibration & grounded confirmation fix (`packages/cuelock-hybrid-web`)
- [x] **Dual Warm Web `GenerativeModel` Architecture (`modelManager.ts`):** Separate long-lived `recapModel` (streaming) and `citedStructuredModel` (`responseConstraint` + `responseSchema`), plus dedicated `ONLY_ON_DEVICE` structured/streaming and `ONLY_IN_CLOUD` wrappers, explicit `inCloudParams: { model: "gemini-3.5-flash-lite" }`, single-gesture click initialization (`initializeDeviceModel` + `LanguageDetector.create()`), serialized queue with stale-request abort + busy retry, and strict uppercase `InferenceSource.ON_DEVICE` / `IN_CLOUD` checks.
- [x] **5-Step Escalation Router & Rolling Memory (`escalationRouter.ts`, `adjudicator.ts`):** Offline/DRM speculative short-circuit with zero model calls; Path A predicate-gated false-refusal recovery; hardened 2-boolean non-generative Path B adjudicator with per-call 128-bit cryptographic XML nonce delimiting and fail-closed timeout; decoupled Rolling Memory caption-grounded mode with Support-Check adjudicator.
- [x] **Live Path B Calibration (`MINIMAL` vs `LOW`) & `K = 8` Payload Verification:** Diagnosed initial unpaced 15-RPM throttling, added 5 s RPM pacing in [benchmark.ts](file:///Users/varunkashyap/Desktop/cuelock/apps/web-studio/src/benchmark.ts), and completed all 100 live verdicts on `gemini-3.5-flash-lite` with **zero failures**:
  - `MINIMAL`: **50/50** valid (`0/35` unsafe approvals, `0/15` grounded refusals, `1,383 ms` median, `423` mean input tokens).
  - `LOW`: **50/50** valid (`0/35` unsafe approvals, `0/15` grounded refusals, `1,322 ms` median, `423` mean input tokens).
  - `K = 8` Monte Cristo lockbox payload: **12/12** valid (`0/3` unsafe, `0/3` grounded refusals at both levels, `826–830` mean input tokens, `1.42–1.47 s` median).
- [x] **Grounded Confirmation Fix & Non-Oracle Parity:** Caught and fixed `speculativeDenial` over-refusing affirmative `"Yes, ..."` answers in both Web (`escalationRouter.ts`) and Android (`HybridRouter.kt`) while keeping all negative-oracle denials blocked. Verified live end-to-end: `"Did Celia build a mechanical arm?"` answered affirmatively with citations `["B_2", "F_2"]`, while paired true/false Monte Cristo Ch. 26 probes returned identical `TEMPORAL_GUARD` refusals. Temporary App Check debug tokens were revoked immediately after each run (`No App Check debug tokens found.`). [Live Path B report](eval/reports/gate_5_live.md)

### 4. Chunked Cloud Compiler & all four full-source imports (`compiler.ts`, `CompilerStudio.tsx`)
- [x] **Multi-Format Parser & Resilient Map-Reduce Compiler:** Local EPUB (`JSZip`), PDF (`pdfjs-dist`), WebVTT, and SubRip parsing; overlapping chunking with running `knownEntities` registry; abort-aware `HTTP 429`/`503` exponential backoff retry; 3-tier model fallback (`gemini-4-hydrogen` → `gemini-3.8-flash` → `gemini-3.5-flash-lite`) with sticky per-job promotion; per-chunk entity reconciliation (`reconcileChunk`) handling name variants and ID collisions; cycle-safe `identityMerges` filtering; Firestore-bounded pruning (`<= 64 KiB`); pause/resume UI with separate model time and end-to-end save reporting.
- [x] **All Four Full Showcase Sources Compiled & Reload-Verified in Firestore:**
  - *MIT OCW Peak Finding* (`978` cues, `3,201.65 s`): `8,942` graph / `86,450` index bytes, `89.3 s` / `24,724` input tokens via `gemini-4-hydrogen`.
  - *Tears of Steel* (`76` official Blender subtitles, `567 s`): `3,373` graph / `6,512` index bytes, `11.8 s` / `2,574` input tokens via `gemini-4-hydrogen`.
  - *Charade* (`1,786` timed dialogue cues, `1:52:52.41`, 4 chunks): `6,702` graph / `133,861` index bytes, `15.6 s` / `39,938` input tokens, `0` duplicate IDs via third-tier `gemini-3.5-flash-lite` fallback.
  - *The Count of Monte Cristo* Ch. 1–40 (`40` chapters, `35` chunks): `57,198` graph / `117,778` index bytes, `85` entities, `46` relationships, `63` beats, `0` duplicate IDs, `124.4 s` / `288,166` input tokens via third-tier fallback.
  - Comparable `compiler-smoke.vtt` timings: `LOW` (`2.20 s` model / `5.91 s` end-to-end, `1,950 / 946` bytes) vs `MEDIUM` (`2.26 s` model / `4.19 s` end-to-end, `1,397 / 946` bytes). [Compiler report](eval/reports/gate_3.md)

### 5. Hosted Web Studio (`apps/web-studio`) & Chrome MV3 Extension (`apps/chrome-extension`)
- [x] **Consumer-First Web Studio & Sync Rooms:** Single-tab IndexedDB persistence fix across multi-tab sessions, $0\text{ ms}$ Cast & Concept Cards with `Future aliases [LOCKED]`, Morphing Lore Map with animated persona-fusion merges, Slowest-Viewer Sync Rooms (verified live across two anonymous tabs), Compiler Studio, opt-in Hybrid Inspector, and Vite 8 code-splitting (reducing main app chunk from `1,364 kB` to `370 kB`).
- [x] **Live Chrome Nano Gate 1 & Full Judge Walkthrough on https://cuelock-1369a.web.app:**
  - Verified `ON_DEVICE` streaming recaps and schema-constrained cited JSON (`ONLY_ON_DEVICE`) online and in DevTools Offline mode (`1,219 ms` warm TTFT / `1,504 ms` total; `1,532 ms` cited JSON) plus zero-model offline speculative short-circuiting.
  - Verified live judge flows on production Hosting with **zero console errors** (`LanguageDetector` + `LanguageModel` active): Tears of Steel `"Did Celia build a mechanical arm?"` (`ON_DEVICE`, cited `[F2]`), Monte Cristo Ch. 26 non-oracle refusal + Ch. 34→40 Lore Map persona fusion (`Abbé Busoni` → `Edmond Dantès`), and MIT OCW Peak Finding (`1,188 / 1,556 ms` `ON_DEVICE` grounded answer + `Temporal Guard` refusal on untaught 2D theorem). [Gate 1](eval/reports/gate_1.md)
- [x] **Chrome MV3 Side-Panel Extension:** Separate service-worker (`0.40 kB`), content-script (`2.78 kB`), and code-split side-panel (`357 kB`) bundles with zero Firebase AI imports in background/content scripts; boot-ordered `chrome.storage.local` App Check check locking cleanly to `ONLY_ON_DEVICE` without a token; $16 \times 16$ DRM luminance probe + `Keep DRM captions on-device` toggle; ephemeral DOM caption ring buffer + Rolling Memory; isolated Chrome smoke test verified caption capture, seek tracking, `+30 s` nudge, zero JS errors, and `Nano ready` in `Device-only` mode.

### 6. Android Companion App (`apps/android`)
- [x] **Full Kotlin + Jetpack Compose Implementation:** Pinned `firebase-bom:34.10.0`, `firebase-ai:18.2.0`, `firebase-ai-ondevice:16.0.0-beta08`, `ksp("com.google.firebase:firebase-ai-ksp-processor:17.0.0")`, explicit `PREVIEW_FAST` / `PREVIEW` / `STABLE` Nano tiers, KSP `@Generable` `CitedAnswer` & `Verdict`, ML Kit GenAI Speech Recognition Hough lock + API 31+ `SpeechRecognizer` BM25 fallback, CameraX + ML Kit Text Recognition v2 book page OCR, **Offline evidence only** mode, and strict Gradle source-set split (`src/debug` vs `src/release` Play Integrity).
- [x] **Android Audit, Fixes, Builds & Live Android 16 Emulator Walkthrough:**
  - Fixed multi-entity `PREVIEW` streaming vs `generateObject` routing (`structured = score.speculative`), synced `isSpeculativeDenial` grounded-confirmation handling with Web, fixed API 31+ `SpeechRecognizer` fallback, aligned Hybrid Inspector non-oracle routing history + `Future aliases [LOCKED]` Cast Cards, and caught/fixed root dark-theme heading contrast (`Surface` with `onBackground`) during live emulator testing.
  - Built fresh debug (`66 MB`) and unsigned release (`61 MB`) APKs against Android SDK API 36 / Build Tools 35.0.0 (`:app:lintVitalRelease` passed), passed all **9/9** JUnit tests (5 shared `golden-vectors.json` parity groups + 4 `LocalEvidenceTest` / `isSpeculativeDenial` tests), and verified Play Integrity separation via `check_apk.py`.
  - Booted an ARM64 Android 16 (API 36) emulator, cold-launched `com.cuelock/.MainActivity` (`5.1 s`, **zero `logcat` crashes**), and visually + interactively verified Home contrast, Tears of Steel Cast Cards, Ask CueLock (`Offline evidence only` cited recap `[B1] [B2]` + `Temporal Guard` speculative refusal), Hybrid Inspector (`Gemini Nano · Unavailable`, routing history), and *The Count of Monte Cristo* Ch. 26 (`Scan book page`, separate `Abbé Busoni` persona). [Android inference report](eval/reports/gate_2.md)

### 7. Security, CI & Release Readiness
- [x] **All Automated Checks Green:** `pnpm test` (`73` workspace tests), `pnpm coverage` (`97.55%` core branch), `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm test:rules` (`17/17` Firestore emulator tests), Android `./gradlew testDebugUnitTest assembleDebug assembleRelease` (`9/9` JUnit + `lintVitalRelease`), `check_apk.py`, zero forbidden Gemini generation params or lowercase `'on_device'` checks, and `verify_source.mjs` secret scan across all `147` files and Git history.
- [x] **Published to GitHub & Devpost Copy Ready:** Pushed cleanly to [https://github.com/vkk28/cuelock](https://github.com/vkk28/cuelock) (`PUBLIC`, `main`) with upgraded [eval/submission-description.md](eval/submission-description.md).

---

## Build outputs & verification artifacts

- **Web Studio production bundle:** [apps/web-studio/dist](apps/web-studio/dist) (deployed live at [cuelock-1369a.web.app](https://cuelock-1369a.web.app))
- **Unpacked Chrome MV3 extension:** [apps/chrome-extension/dist](apps/chrome-extension/dist)
- **Android debug APK (`66 MB`):** [apps/android/app/build/outputs/apk/debug/app-debug.apk](apps/android/app/build/outputs/apk/debug/app-debug.apk)
- **Android unsigned release APK (`61 MB`):** [apps/android/app/build/outputs/apk/release/app-release-unsigned.apk](apps/android/app/build/outputs/apk/release/app-release-unsigned.apk)
- **Gate & benchmark reports:** [eval/reports](eval/reports)
