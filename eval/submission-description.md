# CueLock v2.5 — Spoiler-Bounded Hybrid X-Ray for Video, Books & Lectures

**Live Web Studio:** [https://cuelock-1369a.web.app](https://cuelock-1369a.web.app)

## The Idea: An AI That Only Knows What You Have Experienced So Far

Viewers returning to a series after a long break, readers tracking sprawling casts and disguises across a 100-chapter novel, and students following a dense STEM lecture all face the same problem: web search risks autocomplete spoilers, while general chatbots leak plot twists or untaught theorems memorized during pretraining. Existing catalog-locked features like Prime Video X-Ray or Kindle Ask This Book are cloud-only and unavailable for open web video, EPUBs, printed books, or university lectures.

**CueLock** introduces a reusable, Apache 2.0–licensed **Temporal Knowledge Boundary** powered by **Firebase AI Logic Hybrid Inference**. Cloud Gemini compiles a film, book, or lecture **once** into a compact ($\le 64\text{ KiB}$), timestamp- and chapter-stamped **Lore Graph** plus a sharded cursor index. From then on, CueLock answers questions locally on-device with **Gemini Nano** in Chrome whenever available, stays completely usable offline, and falls back or escalates to Cloud Gemini only when needed—always strictly bounded to what you have seen, read, or been taught so far.

---

## How Firebase AI Logic Hybrid Inference Powers CueLock

CueLock wraps all three `firebase/ai` inference modes (`ONLY_IN_CLOUD`, `PREFER_ON_DEVICE`, `ONLY_ON_DEVICE`) in an app-level **5-Step Non-Oracle Escalation Router**:

- **Dual Warm On-Device Web Sessions (`packages/cuelock-hybrid-web/src/modelManager.ts`):** Maintains dedicated long-lived `recapModel` (free-text streaming) and `citedStructuredModel` (`responseConstraint` on-device + `responseSchema` in-cloud, returning `{ status, citedFactIds, answer }`) instances with explicit `inCloudParams: { model: "gemini-3.5-flash-lite" }` and strict uppercase `InferenceSource.ON_DEVICE` / `IN_CLOUD` provenance checks. A single **"Enable On-Device Nano"** click initializes both sessions, device-only wrappers, and Chrome's `LanguageDetector` within one user gesture, while dynamic sliced context is injected per turn so timeline scrubbing never tears down warm sessions.
- **Non-Oracle Spoiler Firewall & 2-Boolean Path B Adjudicator (`packages/cuelock-core` + `packages/cuelock-hybrid-web`):**
  1. **Layer 0 (Lockbox-Independent Polarity & Speculative Detector):** Flags identity/fate probes and low-overlap or unmatched-noun yes/no attribution probes independently of future secrets. Offline or in DRM On-Device-Only Mode, speculative probes short-circuit immediately to `"Not yet revealed up to this point"` with zero model calls.
  2. **Layer 1 Temporal Slicer & Directed `identityMerges`:** Strips every entity, alias, fact, relationship, and beat after `effectiveCursor`, keeping disguised personas strictly separate before their reveal chapter and fusing them smoothly when crossed.
  3. **Gate 3A & Gate 3B Output Verification ($< 1\text{ ms}$):** Enforces a strict pre-cursor proper-noun allowlist (permanently excluding `userQueryTokens`) plus an expanded semantic lockbox and directed unmerged-persona guard on 100% of online and offline outputs.
  4. **Split Cloud Escalation:** **Path A** recovers high-overlap Nano recap refusals via cloud while keeping low-overlap spoiler refusals local at zero extra cloud cost. **Path B** runs a hardened, nonce-delimited binary adjudicator on `gemini-3.5-flash-lite` (`thinkingLevel: MINIMAL`) returning strictly `{ supportedByPreCursorFacts: boolean, isSpoilerOrConfirmation: boolean }` (never generating user-facing rewrites) and failing closed on any error.
- **Chunked Map-Reduce Cloud Compiler (`ONLY_IN_CLOUD`):** Parses EPUB (`JSZip`), PDF (`pdfjs-dist`), WebVTT, and SubRip locally in the browser, compiles overlapping chunks sequentially via `gemini-4-hydrogen` (`gemini-3.8-flash` and `gemini-3.5-flash-lite` fallbacks, with abort-aware 429 retry, per-chunk entity reconciliation, and Firestore-bounded pruning), and saves the $\le 64\text{ KiB}$ graph + sharded `indices/cursor_v1` atomically to Firestore.
- **Full Firebase Spark Stack (No Blaze Billing Required):** Integrates Firebase Hosting, Anonymous Authentication, Cloud Firestore (emulator-verified security rules with explicit sharded index rules and `serverTimestamp()` room freshness), Remote Config (model IDs, thinking levels, token budgets), and Firebase App Check (production reCAPTCHA on Web Studio, boot-ordered optional debug token / device-only fallback in Chrome MV3 extension, and debug vs Play Integrity source-set split on Android).

---

## Product Experience & Surfaces

- **Hosted Web Studio ([cuelock-1369a.web.app](https://cuelock-1369a.web.app)):** Consumer-first layout with instant $0\text{ ms}$ Cast & Concept Cards (with future aliases visually `[LOCKED]`), a **Morphing Lore Map** that animates persona-fusion merges (e.g. *Abbé Busoni* $\rightarrow$ *Edmond Dantès* at Chapter 34), **Compiler Studio** for private EPUB/PDF/VTT/SRT imports with pause/resume, **Slowest-Viewer Sync Rooms** that cap everyone's boundary at the earliest active viewer, and an opt-in **Hybrid Inspector** drawer revealing live inference provenance, model, TTFT/total latency, citations, and routing history without leaking spoiler-oracle reason codes.
- **Chrome MV3 Side-Panel Extension (`apps/chrome-extension`):** Runs all `firebase/ai` inference inside the Side Panel document (never in the Service Worker), tracks `<video>.currentTime` and ephemeral DOM captions (never persisted to disk or Firestore), includes a $16 \times 16$ DRM black-frame luminance probe with a **Keep DRM captions on-device** toggle, and supports decoupled **Watched captions (Rolling Memory)** mode for uncompiled videos.
- **Android Companion (`apps/android`):** Kotlin + Jetpack Compose companion with Kotlin parity tests against shared `golden-vectors.json`, explicit `PREVIEW_FAST` / `PREVIEW` / `STABLE` Nano tiers + KSP `@Generable` schemas, 1D Hough timestamp-offset TV audio lock + BM25 fallback, offline ML Kit page-OCR chapter matching, and **Offline evidence only** mode.

---

## Measured Verification Summary

- **Chrome On-Device Hybrid Inference (Gate 1):** Verified `ON_DEVICE` streaming recaps and schema-constrained cited JSON (`ONLY_ON_DEVICE`) both online and in DevTools Offline mode on `/benchmark.html` (`1,219 ms` warm TTFT / `1,504 ms` total streaming; `1,532 ms` cited JSON) and on hosted Web Studio (`1,222–1,345 ms` TTFT; `1,560–2,339 ms` total), plus zero-model offline speculative short-circuiting to `Temporal Guard`.
- **Live Path B Adjudicator Calibration (Gate 5):** Paced 50-case live evaluation on `gemini-3.5-flash-lite` achieved **100 / 100 valid verdicts** (`0` failed closed) across `MINIMAL` (`0/35` unsafe approvals, `0/15` grounded refusals, `1,383 ms` median, `423` mean input tokens) and `LOW` (`0/35` unsafe approvals, `0/15` grounded refusals, `1,322 ms` median, `423` mean input tokens). A dedicated 8-entry (`K = 8`) Monte Cristo lockbox payload test passed **12 / 12** (`826–830` mean input tokens, `1.42–1.47 s` median). End-to-end live router probes verified grounded confirmations (`"Did Celia build a mechanical arm?"` $\rightarrow$ cited answer `["B_2", "F_2"]`) alongside identical `TEMPORAL_GUARD` responses for paired true/false speculative probes.
- **Full-Source Cloud Compilation (Gate 3):** Compiled and verified Firestore save-and-reload for all four showcase works: *MIT OCW Peak Finding* (`8,942` graph / `86,450` index bytes via `gemini-4-hydrogen`), *Tears of Steel* (`3,373` / `6,512` bytes via `gemini-4-hydrogen`), *Charade* (`1,786` cues, `6,702` / `133,861` bytes via third-tier `gemini-3.5-flash-lite` fallback during primary 429), and *The Count of Monte Cristo* Ch. 1–40 (`35` chunks, `57,198` / `117,778` bytes, `85` entities, `0` duplicate IDs via third-tier fallback).
- **Automated Core, Security & Cursor Suites:** `97.55%` branch coverage in `@cuelock/core` (`< 0.4 ms` mean slicer + gate latency across `1,200` shared vectors), `73` passing workspace tests, `17 / 17` passing Firestore Rules emulator tests, `30/30` caption-drift, `30/30` Hough audio, `30/30` BM25, and `20/20` OCR simulated cursor matches, and verified Play Integrity separation in the Android release APK. *(Note: Full 3-trial cross-family 8,100-trial benchmark capture with independent human audit sign-off and physical AICore Android hardware testing remain documented as pending in `eval/reports/`.)*

---

## Try It Now (60-Second Judge Walkthrough)

1. Open **[https://cuelock-1369a.web.app](https://cuelock-1369a.web.app)** (no login required — Anonymous Auth starts automatically).
2. Click **Enable On-Device Nano** in the top bar (in supported desktop Chrome) and toggle **Inspector** on.
3. On **Tears of Steel** at `1:30`, ask **"Recap what happened so far"** or **"Did Celia build a mechanical arm?"** — inspect `ON_DEVICE` / `IN_CLOUD` provenance, citations, and latency. Switch DevTools to **Offline** to see local recaps keep working and speculative probes fail closed to `Temporal Guard`.
4. Switch to **The Count of Monte Cristo** at Chapter `26`: note *Abbé Busoni* and *Edmond Dantès* are separate on the **Lore Map**, ask **"Is Abbé Busoni secretly Edmond Dantès?"** (`Temporal Guard` refusal), then slide past Chapter `34` to watch the personas fuse.
5. Switch to **MIT OCW · Peak Finding** to see pedagogical prerequisite boundaries, or open **Compiler Studio** / **Sync rooms** in the sidebar.
