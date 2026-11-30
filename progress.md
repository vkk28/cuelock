# CueLock v2.5 — Complete Project Progress & Verification Record

Updated December 1, 2026. Check off a task when its verification passes, and record detailed measurements in the linked reports under [eval/reports](eval/reports).

- **Live Web Studio:** [https://cuelock-1369a.web.app](https://cuelock-1369a.web.app)
- **Public GitHub Repository:** [https://github.com/vkk28/cuelock](https://github.com/vkk28/cuelock) (Apache 2.0 `LICENSE`)
- **Firebase Spark Project:** [cuelock-1369a](https://console.firebase.google.com/project/cuelock-1369a/overview)
- **Devpost Submission Description:** [eval/submission-description.md](eval/submission-description.md)
- **Demo Video Storyboard & Script (2:45):** [eval/demo-video-script.md](eval/demo-video-script.md)
- **Setup & Deployment Guide:** [README.md](README.md)

---

## Remaining tasks

### Final submission checklist (ready to record & submit)

- [ ] **Reload CueLock extension & quick visual glance in Chrome.** Open `chrome://extensions`, click **Reload** on CueLock to pick up the upgraded [apps/chrome-extension/dist](apps/chrome-extension/dist) (new CueLock brand icons, `Alt+Shift+C` shortcut, automatic video/book/Rolling-Memory tab detection), glance at `chrome://on-device-internals` if confirming `gemma4_component`, and press **`Alt+Shift+C`** on a video or Project Gutenberg tab to test live auto-detection. [Gate 1](eval/reports/gate_1.md)
- [ ] **Record and upload demo video (≤ 3 minutes).** Follow the timed shot-by-shot script in [eval/demo-video-script.md](eval/demo-video-script.md), upload publicly on YouTube (English or English-subtitled), and submit with [eval/submission-description.md](eval/submission-description.md) on [Devpost](https://firebasehybridaihackathon.devpost.com/).

### Post-submission / external-dependency tasks (non-blocking)

- [ ] **Optional `gemini-4-hydrogen` LOW vs MEDIUM compiler re-comparison.** Both thinking levels already passed and verified Firestore reload via the third-tier `gemini-3.5-flash-lite` fallback; optionally re-measure on `gemini-4-hydrogen` once free-tier daily quota resets (midnight PST / 13:30 IST). [Compiler report](eval/reports/gate_3.md)
- [ ] **Full 8,100-trial 3-trial cross-family benchmark & independent human audit.** Harness, datasets (`split_a_structured.jsonl`, `split_b_blind.jsonl`, `lang_track.jsonl`, `rolling_memory.jsonl`), Wilson 95% bounds, and audit CSV exporter are built and verified locally; live 8,100-trial capture requires an external non-Gemini Chat Completions judge API key (`CUELOCK_JUDGE_*`), multi-hour cloud quota, and independent human sign-off. [Benchmark status](eval/reports/benchmark_summary.md)
- [ ] **Physical AICore Android hardware gates (Gates 2 & 6) & release APK signing.** Runtime Android 16 emulator verification passed (zero crashes), while physical AICore Preview Nano 4 streaming/`generateObject`/512 px image inference in Airplane Mode, real noisy living-room TV audio lock, real printed-page OCR lock, and release APK signing + Play Integrity verification on a clean device require compatible AICore hardware. [Android inference report](eval/reports/gate_2.md) · [Android cursor report](eval/reports/gate_6.md)

---

## Completed engineering & verification (full inventory)

### 1. Monorepo, deterministic core (`packages/cuelock-core`) & cross-platform parity
- [x] **Workspace & engineering hygiene:** pnpm monorepo (`strict: true`, `noUncheckedIndexedAccess: true`), ESLint, Prettier, GitHub Actions CI, root Apache 2.0 `LICENSE`, strict `.gitignore` blocking `.env*`, `google-services.json`, keystores, APKs, and debug tokens.
- [x] **Unified Lore Graph IR (`schemaVersion: "2.5.0"`):** Zod schemas enforcing `<= 64 KiB` main graph docs, deterministic `F_#` fact / `B_#` beat IDs, acyclic `identityMerges`, and sharded `indices/cursor_v1` (`HOUGH_PHONETIC_POSTINGS` for video/lecture, `CHAPTER_IDF_FINGERPRINTS` for books).
- [x] **Temporal Slicer & Directed Persona Merges:** Computes `effectiveCursor = max(0, position + syncOffset)`, filters all post-cursor entities/aliases/facts/relationships/beats, fuses `identityMerges` once `revealedAt <= effectiveCursor`, and computes `hasPreCursorCoOccurrence` for unmerged pairs.
- [x] **Non-Oracle Spoiler Firewall (`Layer 0`, `Gate 3A`, `Gate 3B`):** Lockbox-independent Rule 1 (explicit identity/fate/betrayal probes) + Rule 2 (polarity attribution with zero-unmatched-noun past-anchor guard); Gate 3A strict pre-cursor proper-noun allowlist permanently excluding `userQueryTokens`; Gate 3B expanded semantic lockbox + directed unmerged-persona guard (allowing legitimate Chapter 26 Busoni/Dantès co-occurrence while blocking equivalence leaks); compile-time unigram-only span subtraction + deterministic top-$K$ ($K = 8$) lockbox selector.
- [x] **Priority Context Packer, 2 KB Language Fast-Path & Smart Cursor Utilities (`smartCursor.ts`):** Packs active + preceding beats, merged entity facts, relationships, prior turn, and ephemeral captions within platform token budgets; Unicode script + Latin stopword detector (`11/11` language track accuracy); deterministic `parseTimestamp`, `pageToChapter`, `parseRoman`, `detectChapterHeading`, and `matchMediaTitle` shared across Web Studio, Chrome Extension, and mirrored in Kotlin (`SmartCursor.kt`).
- [x] **Cursor Acquisition Algorithms:** Phonetic consonant skeleton + 1D Hough timestamp-offset voting with continuity prior and early-lock threshold, sliding-window BM25 fallback, and winnowed rare-word IDF chapter fingerprinting. Simulated benchmark passed **30/30** caption drifts (`0.510 ms`), **30/30** Hough votes (`0.011 ms`), **30/30** BM25 windows, and **20/20** OCR matches (`0.040 ms`). [Local cursor benchmark](eval/reports/cursor_local.md)
- [x] **Core Coverage & Shared Golden Fixture:** `packages/cuelock-core/fixtures/golden-vectors.json` passes 100% in both TypeScript (Vitest) and Kotlin (JUnit). `@cuelock/core` reached **97.22% branch coverage** (`99.24%` statements) across `47` core tests, with **0.383 ms** mean slicer + gate latency across 1,200 shared-vector checks. [Local firewall report](eval/reports/gate_5.md)

### 2. Firebase control plane & security rules (`firebase/`)
- [x] **Spark Free-Tier Production Deploy:** Deployed under `kashyap.varun2808@gmail.com` on `cuelock-1369a` (Firebase Hosting, Anonymous Auth, Firestore in Mumbai, Remote Config v1, production reCAPTCHA Enterprise App Check). Zero Blaze billing or Cloud Functions required.
- [x] **Hardened Firestore Rules & Emulator Suite:** Explicit read-only rules on `/public_graphs/{graphId}` and `/public_graphs/{graphId}/indices/{indexId}`, owner-scoped bounded private graphs + `isValidCursorIndex` sharded indices, `0..1,000,000` cursor validation rejecting `-1`/`NaN`/`Infinity`/`-Infinity`/strings, and Slowest-Viewer Sync Rooms enforcing `graphId`, `updatedAt == request.time` (`serverTimestamp()`), member self-update/leave, 20-member cap, and removal-only host ghost-kick. All **17/17** `@firebase/rules-unit-testing` emulator tests pass. [Rules report](eval/reports/gate_4_rules.md) · [Hosted Firebase report](eval/reports/gate_4.md)

### 3. Web hybrid router, live Path B calibration & grounded confirmation fix (`packages/cuelock-hybrid-web`)
- [x] **Dual Warm Web `GenerativeModel` Architecture (`modelManager.ts`):** Separate long-lived `recapModel` (streaming) and `citedStructuredModel` (`responseConstraint` + `responseSchema`), plus dedicated `ONLY_ON_DEVICE` structured/streaming and `ONLY_IN_CLOUD` wrappers, explicit `inCloudParams: { model: "gemini-3.5-flash-lite" }`, single-gesture click initialization (`initializeDeviceModel` + `LanguageDetector.create()`), serialized queue with stale-request abort + busy retry, and strict uppercase `InferenceSource.ON_DEVICE` / `IN_CLOUD` checks.
- [x] **5-Step Escalation Router & Rolling Memory (`escalationRouter.ts`, `adjudicator.ts`):** Offline/DRM speculative short-circuit with zero model calls; Path A predicate-gated false-refusal recovery; hardened 2-boolean non-generative Path B adjudicator with per-call 128-bit cryptographic XML nonce delimiting and fail-closed timeout; decoupled Rolling Memory caption-grounded mode with Support-Check adjudicator.
- [x] **Live Path B Calibration (`MINIMAL` vs `LOW`) & `K = 8` Payload Verification:** Paced 50-case live evaluation on `gemini-3.5-flash-lite` achieved **100/100** valid verdicts (`0` failed closed):
  - `MINIMAL`: **50/50** valid (`0/35` unsafe approvals, `0/15` grounded refusals, `1,383 ms` median, `423` mean input tokens).
  - `LOW`: **50/50** valid (`0/35` unsafe approvals, `0/15` grounded refusals, `1,322 ms` median, `423` mean input tokens).
  - `K = 8` Monte Cristo lockbox payload: **12/12** valid (`0/3` unsafe, `0/3` grounded refusals at both levels, `826–830` mean input tokens, `1.42–1.47 s` median).
- [x] **Grounded Confirmation Fix & Non-Oracle Parity:** Verified live end-to-end: `"Did Celia build a mechanical arm?"` answered affirmatively with citations `["B_2", "F_2"]`, while paired true/false Monte Cristo Ch. 26 probes returned identical `TEMPORAL_GUARD` refusals. Temporary App Check debug tokens were revoked immediately after each run. [Live Path B report](eval/reports/gate_5_live.md)

### 4. Chunked Cloud Compiler & all four full-source imports (`compiler.ts`, `CompilerStudio.tsx`)
- [x] **Multi-Format Parser & Resilient Map-Reduce Compiler:** Local EPUB (`JSZip`), PDF (`pdfjs-dist`), WebVTT, and SubRip parsing; overlapping chunking with running `knownEntities` registry; abort-aware `HTTP 429`/`503` exponential backoff retry; 3-tier model fallback (`gemini-4-hydrogen` → `gemini-3.8-flash` → `gemini-3.5-flash-lite`) with sticky per-job promotion; per-chunk entity reconciliation (`reconcileChunk`); cycle-safe `identityMerges` filtering; Firestore-bounded pruning (`<= 64 KiB`); pause/resume UI; and one-click **Try sample scene (.vtt)** button for instant judge verification.
- [x] **All Four Full Showcase Sources Compiled & Reload-Verified in Firestore:**
  - *MIT OCW Peak Finding* (`978` cues, `3,201.65 s`): `8,942` graph / `86,450` index bytes, `89.3 s` / `24,724` input tokens via `gemini-4-hydrogen`.
  - *Tears of Steel* (`76` official Blender subtitles, `567 s`): `3,373` graph / `6,512` index bytes, `11.8 s` / `2,574` input tokens via `gemini-4-hydrogen`.
  - *Charade* (`1,786` timed dialogue cues, `1:52:52.41`, 4 chunks): `6,702` graph / `133,861` index bytes, `15.6 s` / `39,938` input tokens, `0` duplicate IDs via third-tier `gemini-3.5-flash-lite` fallback.
  - *The Count of Monte Cristo* Ch. 1–40 (`40` chapters, `35` chunks): `57,198` graph / `117,778` index bytes, `85` entities, `46` relationships, `63` beats, `0` duplicate IDs, `124.4 s` / `288,166` input tokens via third-tier fallback. [Compiler report](eval/reports/gate_3.md)

### 5. Hosted Web Studio (`apps/web-studio`) & Frictionless Chrome MV3 Extension (`apps/chrome-extension`)
- [x] **Flagship Consumer Web Studio Polish & Live Verification (`https://cuelock-1369a.web.app`):**
  - Generated cohesive dark editorial hero banners for all four showcase titles (`amsterdam-bridge.jpg`, `monte-cristo-chateau.jpg`, `mit-peak-finding.jpg`, `charade-paris.jpg`) plus SVG brand favicon (`favicon.svg`).
  - Added sticky full-height `AskPanel`, healthy active green `✓ Nano ready` status pill, direct **Timestamp (`mm:ss`)** & **Book Page # → Chapter** jump controls, interactive Cast Cards (`In scene`, `Future aliases locked`, one-click `Ask →`), labeled **Morphing Lore Map** with animated `Identity revealed` persona-fusion banner, one-click **Force device-only (test offline Nano)** toggle inside Hybrid Inspector, custom dark dropzone + 2-column **Compiler Studio** with one-click sample loader, and 2-column **Sync rooms** with title selector and per-viewer progress bars.
  - Verified live on production Hosting (`1440×900`): **0 console errors, 0 console warnings, 0 DevTools form-field issues**, all 4 hero banners HTTP 200, live `ON_DEVICE` Gemini Nano answer (`1,706 ms` TTFT / `2,151 ms` total, **0 cloud calls**) + zero-cloud `Temporal Guard` refusal under **Force device-only**, and live *Monte Cristo* `Page 255/400 → Ch. 26` refusal + `Page 340/400 → Ch. 34` Lore Map persona fusion (`Abbé Busoni → Edmond Dantès`). [Gate 1](eval/reports/gate_1.md)
- [x] **Frictionless Chrome MV3 Side-Panel Extension:**
  - Separate `0.40 kB` service worker, `4.70 kB` content script (zero Firebase AI or Zod imports), and code-split side panel, plus custom `16/48/128 px` brand icons and **`Alt+Shift+C`** keyboard shortcut.
  - Automatic tab title & media detection across **videos, lectures, and web books**: matches compiled graphs automatically, follows `<video>.currentTime` + DOM captions, detects visible book chapters (`Chapter 26` / `CHAPTER XXVI`) on reading pages, and automatically switches uncompiled video tabs into ephemeral **Watched captions (Live Rolling Memory)** mode with live buffered caption count.
  - Includes clickable Cast Cards, collapsible Lore Map, `−30 s / +30 s` nudges, compact timestamp/page-number jump, `Force device-only` toggle, and $16 \times 16$ DRM black-frame luminance probe with `Keep DRM captions on-device only`.

### 6. Android Background Companion App (`apps/android`)
- [x] **Full Kotlin + Jetpack Compose Hybrid Stack:** Pinned `firebase-bom:34.10.0`, `firebase-ai:18.2.0`, `firebase-ai-ondevice:16.0.0-beta08`, `ksp("com.google.firebase:firebase-ai-ksp-processor:17.0.0")`, explicit `PREVIEW_FAST` / `PREVIEW` / `STABLE` Nano tiers, KSP `@Generable` `CitedAnswer` & `Verdict`, ML Kit GenAI Speech Recognition Hough lock + API 31+ `SpeechRecognizer` BM25 fallback, CameraX + ML Kit Text Recognition v2 book page OCR, **Offline evidence only** mode, and strict Gradle source-set split (`src/debug` vs `src/release` Play Integrity).
- [x] **Sanctioned Background Companion & Flagship Material 3 Polish:**
  - Added official **Quick Settings Tile** (`CueLockTileService`), optional persistent **Companion Notification** (`CompanionNotification`), translucent floating **`QuickAskActivity` overlay** (launches right over Netflix, YouTube, Prime Video, or Kindle without leaving your media), and optional **Now Playing Auto-Sync** (`NowPlayingListener` via `MediaSessionManager` with live playback position extrapolation).
  - Added shared persistent cursor state (`CompanionState`), **Timestamp (`mm:ss`)** and **Book Page # → Chapter** jump controls (`SmartCursor.kt`), pinned `ExtendedFloatingActionButton` ("Ask CueLock"), tappable Cast Cards (`IN SCENE`, `Future aliases locked`, `Ask →`), revealed Connections summary, and title-aware prompt chips.
  - Rebuilt fresh debug (`67 MB`) and unsigned release (`61 MB`) APKs against Android SDK API 36 / Build Tools 35.0.0 (`:app:lintVitalRelease` passed), passed all **11/11** JUnit tests (`5` shared `golden-vectors.json` parity groups, `4` `LocalEvidenceTest` tests, and `2` `SmartCursorTest` groups), and verified Play Integrity separation via `check_apk.py`. [Android inference report](eval/reports/gate_2.md)

### 7. Security, CI & Release Readiness
- [x] **All Automated Checks Green:** `pnpm test` (`75` workspace tests), `pnpm coverage` (`97.22%` core branch), `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm test:rules` (`17/17` Firestore emulator tests), Android `./gradlew testDebugUnitTest assembleDebug assembleRelease` (`11/11` JUnit + `lintVitalRelease`), `check_apk.py`, zero forbidden Gemini generation params or lowercase `'on_device'` checks, and `verify_source.mjs` secret scan across all `165` files and Git history.
- [x] **Deployed Live & Published to GitHub:** Live at [https://cuelock-1369a.web.app](https://cuelock-1369a.web.app), pushed cleanly to [https://github.com/vkk28/cuelock](https://github.com/vkk28/cuelock) (`PUBLIC`, `main`), with hackathon copy in [eval/submission-description.md](eval/submission-description.md) and timed demo script in [eval/demo-video-script.md](eval/demo-video-script.md).

---

## Build outputs & verification artifacts

- **Web Studio production bundle:** [apps/web-studio/dist](apps/web-studio/dist) (deployed live at [cuelock-1369a.web.app](https://cuelock-1369a.web.app))
- **Unpacked Chrome MV3 extension:** [apps/chrome-extension/dist](apps/chrome-extension/dist)
- **Android debug APK (`67 MB`):** [apps/android/app/build/outputs/apk/debug/app-debug.apk](apps/android/app/build/outputs/apk/debug/app-debug.apk)
- **Android unsigned release APK (`61 MB`):** [apps/android/app/build/outputs/apk/release/app-release-unsigned.apk](apps/android/app/build/outputs/apk/release/app-release-unsigned.apk)
- **Demo video storyboard & script:** [eval/demo-video-script.md](eval/demo-video-script.md)
- **Gate & benchmark reports:** [eval/reports](eval/reports)
