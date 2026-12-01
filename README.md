# CueLock

**Spoiler-safe hybrid AI companion for movies, series, books, and educational lectures across Web PWA, Chrome MV3, Desktop players, and Android.**

CueLock locks AI answers, cast bios, relationship maps, lecture quizzes, and live web pages to your exact playback timestamp, chapter, or book page—powered by **Firebase AI Logic Hybrid Inference** (on-device **Gemini Nano** + **Cloud Gemini** fallback, adjudication, and compilation) on the **$0 Firebase Spark free tier**.

**Live Web Studio & PWA:** [https://cuelock-1369a.web.app](https://cuelock-1369a.web.app) · **License:** [Apache 2.0](LICENSE)

---

## Visual Tour

| Chrome Extension · On-Device Nano | Zero-Setup Rolling Memory |
| :---: | :---: |
| ![Chrome Extension paused on Charade answering on-device](eval/assets/devpost-gallery/01-youtube-on-device.jpg) | ![NASA James Webb Space Telescope live rolling caption recap](eval/assets/devpost-gallery/02-nasa-rolling-memory.jpg) |

| Web-Wide Spoiler Shield (`< 2 ms` Local) | Spoiler-Safe "Find My Place" |
| :---: | :---: |
| ![Spoiler Shield blurring 9 Charade twists live on Wikipedia](eval/assets/devpost-gallery/03-wikipedia-spoiler-shield.jpg) | ![Find My Place jumping directly to Chapter 18 / Page 175](eval/assets/devpost-gallery/04-find-my-place.jpg) |

| Automatic `IN_CLOUD` Hybrid Routing | 100% Offline EdTech Checkpoint Quiz |
| :---: | :---: |
| ![Multilingual Hindi query routing IN_CLOUD with Firewall X-Ray](eval/assets/devpost-gallery/05-hybrid-in-cloud.jpg) | ![Device-only Gemini Nano Checkpoint Quiz for MIT OCW](eval/assets/devpost-gallery/06-offline-lecture-quiz.jpg) |

| Built-In Local PDF & EPUB Reader | Android Companion · Share-Sheet OCR |
| :---: | :---: |
| ![Built-in local PDF and EPUB Reader with highlight-to-ask](eval/assets/devpost-gallery/07-pdf-epub-reader.jpg) | ![Android companion detecting Chapter 26 via ML Kit OCR](eval/assets/devpost-gallery/08-android-and-desktop.jpg) |

---

## Key Features

### 1. Web Studio & Installable PWA (`apps/web-studio`)
- **Warm-Paper Editorial UI & Zero-Error Offline PWA:** Built with 100% system typography and installable `manifest.webmanifest` so offline mode runs with zero console or network errors.
- **Four Built-In Showcase Domains:** *Tears of Steel* (sci-fi film), *The Count of Monte Cristo* (novel), *MIT OCW 6.006 · Peak Finding* (CS lecture), and *Charade* (1963 mystery thriller).
- **Spoiler-Safe "Find My Place":** Forgot where you stopped after a break? Describe a remembered scene (*"I read until Edmond first met Abbé Faria, which page should I resume from?"*) and jump straight to the matched chapter/page or timestamp with zero spoilers ahead.
- **Unified Smart Position Input & Safety Buffer:** Type `1:30`, `s2e5 34:10`, `p 255/400`, `ch XXVI`, `loc 3000/6000`, or `45%`, or toggle a `−30 s safe` / `−1 Ch safe` buffer.
- **Instant Cast Cards, Live Morphing Lore Map & "Previously on…":** $0\text{ ms}$ local cast/concept slicing, temporal catch-up diffs, and animated persona fusion (*Abbé Busoni → Edmond Dantès*) once crossed.
- **Hybrid Inspector & Non-Oracle Firewall X-Ray:** Shows live `ON_DEVICE` vs. `IN_CLOUD` provenance, model name, TTFT/total latency, token counts, redacted locked secret counts (`1 lockbox slot · 1 hidden identity`), and a one-click **Force device-only (test offline Nano)** toggle.
- **Offline EdTech `Checkpoint quiz` & Voice Ask:** Generates lecture quizzes strictly bounded to taught material on-device, with Web Speech API voice input and whisper reply.
- **Built-In Local PDF & EPUB Reader:** Drop any `.pdf` or `.epub` (or try the built-in 4-page sample) directly in Chrome—unread pages stay strictly excluded from the prompt, highlight any name to ask, or compile a full Lore Graph in one click.
- **Compiler Studio (`ONLY_IN_CLOUD`), Snap Screen, QR Handoff & Sync Rooms:** Compile `.vtt`, `.srt`, `.pdf`, or `.epub` files into $\le 64\text{ KiB}$ offline Lore Graphs, snap a single player frame via multimodal Hybrid AI, scan an offline QR code to continue on your phone, or watch with friends under a **Slowest-Viewer Sync Room** cap.

### 2. Chrome MV3 Side-Panel Extension (`apps/chrome-extension`)
- **Ask-First Side Panel (`Alt+Shift+C`):** Opens directly to **Ask CueLock**, with a subtle Shadow DOM pause pill (`CueLock · Paused at 17:14 [Alt+Shift+C]`) and right-click **`Ask CueLock (spoiler-safe)`** context menu.
- **Zero-Setup Auto-Sync & Rolling Memory:** Matches active tab titles, `<video>.currentTime`, live DOM captions, `#page=N` / Kindle / Play Books footers, and web book headings (`Chapter 26` / `CHAPTER XXVI`). Any uncompiled YouTube video automatically enters in-memory **Watched captions (Rolling Memory)** mode; DRM-protected frames stay on-device by default.
- **Web-Wide Spoiler Shield (`< 2 ms` local):** Blurs unrevealed character names, aliases, and twists directly on Wikipedia, Fandom, or reading pages using the local future lockbox—zero cloud calls, with click-to-reveal.
- **Strict MV3 Bundle Isolation:** All Firebase AI SDK code runs strictly in the Side Panel document (zero Firebase/Zod imports in the `1.15 kB` background service worker or `10.04 kB` content script).

### 3. Local Desktop Bridge (`apps/desktop-bridge`)
- Zero-dependency local loopback bridge (`127.0.0.1:47291`, allowlisted CORS) started via `pnpm bridge` that syncs live timestamps and book titles from **VLC**, **mpv**, **QuickTime Player**, and **macOS Preview** into Web Studio in real time.

### 4. Android Companion (`apps/android`)
- Kotlin + Jetpack Compose app sharing bit-for-bit deterministic core parity (`golden-vectors.json`) and **Firebase AI Logic** (`firebase-bom:34.10.0`, `firebase-ai:18.2.0`, `firebase-ai-ondevice:16.0.0-beta08`, KSP `@Generable` schemas, explicit `PREVIEW_FAST` / `PREVIEW` / `STABLE` Nano tiers).
- **Home-Screen Widget (`CueLockWidgetProvider`), Quick Settings Tile, Persistent Notification & Floating `QuickAskActivity` Overlay** over streaming/reading apps.
- **Now Playing Auto-Sync (`MediaSessionManager`), Share-Sheet Screenshot OCR (`ACTION_SEND` + ML Kit), Camera Book Page Scan (`CameraX` + IDF fingerprinting), and TV Audio Sync (1D Hough phonetic voting + BM25).**

---

## Architecture & Firebase AI Logic Hybrid Inference

CueLock uses all three `firebase/ai` inference modes on the **Firebase Spark free tier**:

| Path | Mode | Role |
|---|---|---|
| **Compiler Studio** | `ONLY_IN_CLOUD` | Chunked map-reduce compilation of `.vtt` / `.srt` / `.pdf` / `.epub` into $\le 64\text{ KiB}$ offline Lore Graphs + sharded `cursor_v1` indices |
| **Everyday Q&A, Recaps, Quizzes & Rolling Memory** | `PREFER_ON_DEVICE` / `ONLY_ON_DEVICE` | Dedicated warm on-device **Gemini Nano** sessions (`recapModel` streaming + `citedStructuredModel` constrained JSON) working completely offline |
| **Multilingual Escalation & Non-Oracle Path B Adjudication** | `IN_CLOUD` / `ONLY_IN_CLOUD` | Automatically routes non-Nano locales (e.g., Hindi, Portuguese), high-overlap recap recoveries, and 2-boolean adversarial adjudication (`supportedByPreCursorFacts`, `isSpoilerOrConfirmation`) to `gemini-3.5-flash-lite` while enforcing the exact same temporal boundary |

### Deterministic 5-Step Non-Oracle Spoiler Firewall
1. **Layer 0 (`layer0.ts`):** Classifies speculative probes (`"Is X secretly Y?"`) without reading future secrets; offline/device-only probes short-circuit to `"Not yet revealed up to this point"` with zero model calls.
2. **Layer 1 (`temporalSlicer.ts`):** Slices entities, aliases, facts, relationships, beats, and directed `identityMerges` strictly at `effectiveCursor`.
3. **Gates 3A & 3B (`dualGates.ts`, $< 0.4\text{ ms}$):** Enforces a pre-cursor proper-noun allowlist, semantic future lockbox, and directed unmerged-identity check on every answer.
4. **Split Cloud Adjudication (`adjudicator.ts`):** Nonce-delimited untrusted tags (`128-bit` per-call nonce) returning strictly two booleans—never rewriting answers and always failing closed on error.
5. **Uniform Public Surface:** Guarded answers always return the single canonical refusal and `Temporal Guard` badge, preventing negative-oracle leaks.

---

## Monorepo Layout

```text
cuelock/
├── packages/
│   ├── cuelock-core/          # Deterministic slicer, 5-step firewall, smart cursor, Find My Place, OCR/Hough matchers
│   ├── cuelock-hybrid-web/    # Firebase AI Logic ModelManager, EscalationRouter, RollingMemory, Compiler, Snap Screen
│   └── cuelock-ui/            # Shared warm-paper React components (AskPanel, CastCards, LoreMap, PreviouslyOn, Inspector)
├── apps/
│   ├── web-studio/            # Hosted PWA Studio, PDF/EPUB Reader, Compiler Studio, QR Handoff, Sync Rooms
│   ├── chrome-extension/      # Chrome MV3 Side Panel, Pause Pill, Rolling Memory, Web-Wide Spoiler Shield
│   ├── desktop-bridge/        # Zero-dependency loopback bridge for VLC, mpv, QuickTime, and Preview
│   └── android/               # Kotlin + Jetpack Compose companion, Widget, Floating Quick Ask, ML Kit OCR/Speech
├── firebase/                  # Firestore rules, emulator rules tests, Remote Config template, showcase seeder
└── eval/                      # Firewall & cursor benchmarks, live gate reports, Devpost gallery screenshots
```

---

## Try It in 60 Seconds

1. Open **[https://cuelock-1369a.web.app](https://cuelock-1369a.web.app)** (instant Anonymous Auth—no account required).
2. Click **Enable On-Device Nano** in the top bar (in supported desktop Chrome) until it turns **`✓ Nano ready`**, and toggle **Inspector** ON.
3. Open **The Count of Monte Cristo** → click **Find my place** and enter `"I read until Edmond met Abbé Faria, which page should I resume from?"` → click **`Resume at Ch. 18 (~p. 175/400)`**.
4. Jump to `p 255/400` (`Ch. 26`), ask `"Is Abbé Busoni secretly Edmond Dantès?"` (**`Temporal Guard`** + **Firewall X-Ray**), then jump to `ch 34` to watch the **Lore Map** animate **`Identity revealed: Abbé Busoni → Edmond Dantès`**.
5. Jump back to `Ch. 26` and ask **`Edmond Dantès कौन है?`** to see automatic **`IN_CLOUD`** multilingual routing in **Hybrid Inspector**.
6. Switch to **MIT OCW · Peak Finding**, toggle **Force device-only (test offline Nano)**, and click **`Checkpoint quiz`** to verify 100% offline **`ON_DEVICE`** inference (`0` cloud calls), or open **PDF / EPUB Reader** and click **Try sample book (4 pages)**.

---

## Develop Locally

Requires Node.js (`>= 20.19` / `>= 22.12`) and `pnpm` (`packageManager` in `package.json`). Java 21 is required for the Firestore emulator. Android builds require Android SDK API 36 and build tools `35.0.0`.

```sh
pnpm install --frozen-lockfile
pnpm dev            # Start Web Studio on http://localhost:5173
pnpm bridge         # Optional: start local VLC / mpv / QuickTime / Preview bridge (127.0.0.1:47291)
pnpm typecheck
pnpm lint
pnpm test
pnpm coverage
pnpm test:rules
pnpm build
```

### Chrome MV3 Extension

```sh
pnpm --filter @cuelock/chrome-extension build
```

In Chrome 139+, open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select `apps/chrome-extension/dist`. Press **`Alt+Shift+C`** on any video, YouTube documentary, web book, or Wikipedia page to open CueLock. Without an optional App Check debug token in Settings, the Side Panel runs in device-only mode.

### Android Companion

```sh
cd apps/android
./gradlew assembleDebug assembleRelease testDebugUnitTest
```

Place your Firebase Android config in `apps/android/app/google-services.json` for cloud support. Debug builds use the debug App Check provider; release builds strictly use Play Integrity.

### Firebase Setup & Deployment

1. Register a Web app and an Android app (`com.cuelock`) on a Firebase Spark project. Enable **Anonymous Authentication**, **Cloud Firestore**, **Remote Config**, **App Check**, and **Firebase AI Logic** (Gemini Developer API).
2. Copy `apps/web-studio/.env.example` to `apps/web-studio/.env.production.local` and set your public Firebase web config + App Check site key (`VITE_APPCHECK_PROVIDER=enterprise` for reCAPTCHA Enterprise).
3. Build, deploy, and seed the showcase catalog:

```sh
pnpm build
pnpm deploy:firebase --project YOUR_PROJECT_ID
pnpm seed:showcase YOUR_PROJECT_ID
```

For local Firestore and Auth emulators, run `pnpm emulators` and set `VITE_USE_FIREBASE_EMULATORS=true`.

---

## Verification & Evaluation

| Suite | Result |
|---|---|
| Workspace unit & integration tests (`pnpm test`) | **88 passed** across core, hybrid-web, chrome-extension, and web-studio |
| `@cuelock/core` coverage (`pnpm coverage`) | **`> 95%`** branch coverage, `< 0.4 ms` mean slicer + gate latency across `1,200` shared vectors |
| Firestore Security Rules (`pnpm test:rules`) | **17 / 17** emulator tests passing |
| Live Path B Adjudicator (`eval/reports/gate_5_live.md`) | **100 / 100** valid verdicts (`0/35` unsafe approvals, `0/15` grounded refusals on `gemini-3.5-flash-lite`) |
| Cursor alignment benchmarks (`pnpm benchmark:cursor`) | **30/30** caption drift · **30/30** Hough audio · **30/30** BM25 · **20/20** OCR chapter match |
| Android JVM parity & smart cursor tests | **11 / 11** JUnit tests passing + API 36 emulator verified + Play Integrity release scan verified |

Run verification scripts locally:

```sh
pnpm check:firewall
pnpm benchmark:cursor
node eval/scripts/verify_source.mjs
```

Detailed gate logs and measurements live in [eval/reports](eval/reports).

---

## Sample Media, Credits & License

The bundled showcase graphs are concise, hand-curated demonstrations with approximate reveal points:

- *Tears of Steel* — Blender Foundation ([mango.blender.org](https://studio.blender.org/films/tears-of-steel/), CC BY 3.0)
- *The Count of Monte Cristo* — Alexandre Dumas ([Project Gutenberg](https://www.gutenberg.org/ebooks/1184))
- *Charade (1963)* — Directed by Stanley Donen ([Internet Archive](https://archive.org/details/Charade1963), Public Domain)
- *Introduction to Algorithms (6.006 · Peak Finding)* — MIT OpenCourseWare ([Lecture 1](https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-fall-2011/resources/lecture-1-algorithmic-thinking-peak-finding/))

Released under the [Apache License 2.0](LICENSE).
