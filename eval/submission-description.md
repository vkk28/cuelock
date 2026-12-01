# CueLock v2.5 — Spoiler-Bounded Hybrid X-Ray for Movies, Series, Books & Lectures

**Live Web Studio:** [https://cuelock-1369a.web.app](https://cuelock-1369a.web.app)
**Public Repository:** [https://github.com/vkk28/cuelock](https://github.com/vkk28/cuelock) (Apache 2.0)

---

## The Problem & Quality of the Idea

Whenever you return to a show after a break, track disguised characters across a dense novel, or pause mid-way through a university lecture, you face an impossible trade-off: **search engines autocomplete spoilers**, and **general AI chatbots leak plot twists or untaught theorems memorized during pretraining**. Existing features like Prime Video X-Ray or Kindle Ask This Book are cloud-only, platform-locked, and unavailable across open web video, EPUBs, printed books, or university lectures.

**CueLock** introduces a reusable, open-source **Temporal Knowledge Boundary** powered by **Firebase AI Logic Hybrid Inference** across **three platforms (Web Studio, Chrome MV3 Extension, and Android Companion)**:

1. **Compile once in the cloud (`ONLY_IN_CLOUD`):** Gemini compiles any subtitle file (`.vtt`/`.srt`) or ebook (`.epub`/`.pdf`) once into a compact ($\le 64\text{ KiB}$) timestamp- and chapter-stamped **Lore Graph** plus a sharded `cursor_v1` alignment index.
2. **Answer locally on-device (`PREFER_ON_DEVICE` / `ONLY_ON_DEVICE`):** From that point on, **Gemini Nano** answers recaps and character/concept questions privately on-device—working completely offline with zero recurring cloud token cost—and escalates to Cloud Gemini only when a speculative probe requires adjudication or local inference is unavailable.
3. **Frictionless, automatic boundary tracking:** Consumers never have to manually hunt for spoilers or break immersion. CueLock automatically detects active browser videos, live captions (falling back to **Rolling Memory** on uncompiled videos), web book chapters (`Chapter 26` / `CHAPTER XXVI`), Android **Now Playing** media sessions, **Page # → Chapter** conversions, living-room **TV dialogue audio** (1D Hough phonetic voting), and **printed book pages** (offline CameraX + ML Kit OCR).

---

## Technological Implementation: Firebase AI Logic Hybrid Inference & Spark Stack

CueLock integrates all three `firebase/ai` inference modes (`ONLY_IN_CLOUD`, `PREFER_ON_DEVICE`, `ONLY_ON_DEVICE`) inside a deterministic **5-Step Non-Oracle Escalation Router** shared with bit-for-bit golden-vector parity across TypeScript and Kotlin:

- **Dual Warm On-Device Web Sessions (`packages/cuelock-hybrid-web/src/modelManager.ts`):** Maintains dedicated long-lived `recapModel` (streaming free text) and `citedStructuredModel` (`responseConstraint` on-device + `responseSchema` in-cloud returning `{ status, citedFactIds, answer }`) instances with explicit `inCloudParams: { model: "gemini-3.5-flash-lite" }` and strict uppercase `InferenceSource.ON_DEVICE` / `IN_CLOUD` provenance checks. A single **"Enable On-Device Nano"** click initializes all on-device sessions and Chrome's `LanguageDetector` within one user gesture while keeping warm sessions alive across timeline scrubbing.
- **Non-Oracle Spoiler Firewall & 2-Boolean Path B Adjudicator (`packages/cuelock-core` + `packages/cuelock-hybrid-web`):**
  1. **Layer 0 (Lockbox-Independent Polarity & Speculative Detector):** Classifies identity/fate/betrayal probes and low-overlap attribution questions without consulting future secrets. Offline or in **Device-only** mode, speculative probes short-circuit immediately to `"Not yet revealed up to this point"` (`Temporal Guard`) with zero model calls.
  2. **Layer 1 Temporal Slicer & Directed `identityMerges`:** Strips every entity, alias, fact, relationship, and beat beyond `effectiveCursor`, keeping disguised personas strictly separate until their reveal chapter and fusing them seamlessly once crossed.
  3. **Gate 3A & Gate 3B Output Verification ($< 0.4\text{ ms}$):** Enforces a strict pre-cursor proper-noun allowlist (permanently excluding `userQueryTokens`) plus an expanded semantic lockbox and directed unmerged-persona guard on 100% of online and offline responses.
  4. **Split Cloud Escalation (Path A & Path B):** Path A recovers high-overlap Nano recap refusals via cloud while keeping low-overlap spoiler refusals local. Path B runs a hardened, 128-bit cryptographic nonce-delimited binary adjudicator on `gemini-3.5-flash-lite` (`thinkingLevel: MINIMAL`) returning strictly `{ supportedByPreCursorFacts: boolean, isSpoilerOrConfirmation: boolean }`—never generating user-facing rewrites and always failing closed on error.
- **Chunked Map-Reduce Cloud Compiler (`ONLY_IN_CLOUD`):** Parses EPUB (`JSZip`), PDF (`pdfjs-dist`), WebVTT, and SubRip locally in the browser, compiles overlapping chunks sequentially via `gemini-4-hydrogen` (`gemini-3.8-flash` and `gemini-3.5-flash-lite` sticky fallback with abort-aware 429 retry, per-chunk entity reconciliation, cycle-safe merge filtering, and Firestore-bounded pruning), and saves the $\le 64\text{ KiB}$ graph + sharded `indices/cursor_v1` atomically to Firestore.
- **Complete Firebase Spark Stack (Zero Blaze Billing Required):**
  - **Firebase AI Logic** (Gemini Nano on-device + Gemini Cloud fallback, adjudication, and compilation)
  - **Firebase App Check** (production reCAPTCHA Enterprise on Web Studio, boot-ordered optional debug token / device-only fallback in Chrome MV3 extension, strict `src/debug` vs `src/release` Play Integrity split on Android)
  - **Cloud Firestore** (emulator-verified security rules, private owner-scoped compiled graphs, read-only public showcase catalog, sharded cursor indices, and `serverTimestamp()` Slowest-Viewer Sync Rooms)
  - **Firebase Anonymous Authentication** (zero-friction instant start)
  - **Firebase Remote Config** (live model IDs, thinking levels, token budgets, featured catalog)
  - **Firebase Hosting** ([cuelock-1369a.web.app](https://cuelock-1369a.web.app))

---

## Product Design & Multi-Platform Experience

- **Hosted Web Studio ([cuelock-1369a.web.app](https://cuelock-1369a.web.app)):**
  - Calm warm-paper editorial UI and installable PWA (`manifest.webmanifest`) with 100% system typography (zero offline console/network errors) across all four showcase domains (*Tears of Steel*, *The Count of Monte Cristo*, *MIT OCW 6.006*, and *Charade*).
  - Unified smart position controls (`1:30`, `s2e5 34:10`, `p 255/400`, `ch XXVI`, `45%`), `−30 s safe` / `−1 Ch safe` safety buffer, spoiler-safe **"Find My Place"** across books/movies/lectures, multimodal **Snap Screen**, zero-dependency local **VLC/mpv Desktop Bridge**, and offline **QR Handoff**.
  - Instant $0\text{ ms}$ interactive **Cast & Concept Cards**, **"Previously on…"** temporal deltas, labeled **Morphing Lore Map** with live persona fusion (`Identity revealed: Abbé Busoni → Edmond Dantès`), sticky **Ask CueLock** with voice ask/whisper reply, opt-in **Hybrid Inspector** with **Firewall X-Ray** and one-click **Force device-only (test offline Nano)**, offline lecture **`Checkpoint quiz`**, built-in local **PDF & EPUB Reader** (excluding unread pages from context), **Compiler Studio**, and **Slowest-Viewer Sync Rooms**.
- **Chrome MV3 Side-Panel Extension (`apps/chrome-extension`):**
  - Summon anywhere with **`Alt+Shift+C`**, a subtle Shadow DOM pause pill, or right-click **`Ask CueLock (spoiler-safe)`**. All `firebase/ai` inference runs inside the Ask-first Side Panel document (zero Firebase imports in the `1.15 kB` service worker or `10.04 kB` content script).
  - **Zero-friction auto-detection & Web-Wide Spoiler Shield:** Reads active tab titles, `<video>.currentTime`, live DOM captions, `#page=N` / Kindle / Play Books footers, and web book headings—switching uncompiled videos into **Watched captions (Rolling Memory)** mode, and blurring unrevealed spoilers directly on Wikipedia/web pages in $< 2\text{ ms}$ locally with zero cloud calls.
  - Includes a $16 \times 16$ DRM black-frame luminance probe with a **Keep DRM captions on-device only** toggle.
- **Android Companion (`apps/android`):**
  - Kotlin + Jetpack Compose companion built with pinned `firebase-bom:34.10.0`, `firebase-ai:18.2.0`, `firebase-ai-ondevice:16.0.0-beta08`, KSP `@Generable` `CitedAnswer` & `Verdict`, and explicit `PREVIEW_FAST` / `PREVIEW` / `STABLE` Nano tiers.
  - **Background Companion Architecture (100% sanctioned Android APIs):** Paper-themed **Home-Screen Widget** (`CueLockWidgetProvider`), **Quick Settings Tile** (`CueLockTileService`), optional persistent **Companion Notification**, translucent floating **`QuickAskActivity` overlay**, **Share-Sheet Screenshot OCR (`ACTION_SEND` + ML Kit)**, and optional **Now Playing Auto-Sync** (`NowPlayingListener` via `MediaSessionManager`).
  - **Smart Offline Fallbacks:** Direct **Timestamp (`mm:ss`)** and **Page # → Chapter** entry, **Find My Place**, **Match TV audio** (ML Kit GenAI Speech Recognition + 1D Hough phonetic voting + BM25 fallback), **Scan book page** (CameraX + ML Kit Text Recognition v2 + IDF chapter fingerprinting), and **Offline evidence only** mode.

---

## Measured Verification & Reliability

- **Live Chrome On-Device Nano (Gate 1 & Production Studio):** Verified true `ON_DEVICE` streaming recaps and schema-constrained cited JSON (`ONLY_ON_DEVICE`) online, in DevTools Offline mode, and via the Inspector's one-click **Force device-only** toggle (`1,219–1,706 ms` warm TTFT; `1,504–2,151 ms` total; **zero** cloud API requests in device-only mode; **zero** console errors and **zero** DevTools form issues across all views).
- **Live Path B Adjudicator Calibration (Gate 5):** Paced 50-case live evaluation on `gemini-3.5-flash-lite` achieved **100 / 100 valid verdicts** (`0` failed closed) across `MINIMAL` (`0/35` unsafe approvals, `0/15` grounded refusals, `1,383 ms` median) and `LOW` (`0/35` unsafe approvals, `0/15` grounded refusals, `1,322 ms` median), plus **12 / 12** valid verdicts on an 8-entry (`K = 8`) Monte Cristo lockbox payload.
- **Full-Source Cloud Compilation (Gate 3):** Compiled and reload-verified all four full showcase works in Firestore: *MIT OCW Peak Finding* (`8,942 / 86,450` bytes), *Tears of Steel* (`3,373 / 6,512` bytes), *Charade* (`1,786` cues, `6,702 / 133,861` bytes), and *The Count of Monte Cristo* Ch. 1–40 (`35` chunks, `57,198 / 117,778` bytes, `85` entities, `0` duplicate IDs).
- **Automated Cross-Platform Suites:** `> 95%` branch coverage in `@cuelock/core` (`47/47` core tests, `88` total workspace tests, `< 0.4 ms` mean slicer + gate latency across `1,200` shared vectors), `17/17` Firestore Rules emulator tests, `30/30` caption-drift / `30/30` Hough / `30/30` BM25 / `20/20` OCR cursor matches, `11/11` Android JUnit tests (including golden-vector parity and smart cursor parsing), Android 16 emulator runtime verification, verified Play Integrity separation in the release APK, and full Git history verified secret-free. *(Pending items transparently documented in `eval/reports/`: physical AICore Preview Android hardware benchmarks and independent 8,100-trial cross-family human audit.)*

---

## Try It in 60 Seconds (Judge Walkthrough)

1. Open **[https://cuelock-1369a.web.app](https://cuelock-1369a.web.app)** (instant Anonymous Auth—no account required).
2. Click **Enable On-Device Nano** in the top bar (in supported desktop Chrome) until it turns bright green (**`✓ Nano ready`**), then toggle **Inspector** on.
3. Open **MIT OCW · Peak Finding**, check **Force device-only (test offline Nano)** inside the Inspector, and click **"What is a one-dimensional peak?"** (`ON_DEVICE · Gemini Nano`) followed by **"What is the 2D divide-and-conquer complexity?"** (`Temporal Guard`, zero cloud calls).
4. Uncheck device-only, switch to **The Count of Monte Cristo**, enter **Page `255` / `400`** (`Ch. 26`), ask **"Is Abbé Busoni secretly Edmond Dantès?"** (`Temporal Guard`), then jump to **Page `340` / `400`** (`Ch. 34`) to watch the **Lore Map** animate **`Identity revealed: Abbé Busoni → Edmond Dantès`**.
5. Visit **Compiler Studio** and click **Try sample scene (.vtt)** to test `ONLY_IN_CLOUD` compilation in one click, or open **Sync rooms** to create a slowest-viewer group boundary.
