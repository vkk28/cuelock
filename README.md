# CueLock

CueLock is a spoiler-safe companion for movies, series, books, and educational lectures across Web, Chrome MV3, and Android. Set or auto-sync your playback timestamp, book page number, or chapter to see who and what has been revealed so far—powered by **Firebase AI Logic Hybrid Inference** (on-device Gemini Nano with cloud Gemini fallback).

**Live Studio** · [cuelock-1369a.web.app](https://cuelock-1369a.web.app)

## Try it

- **Web Studio** opens with a four-domain showcase (*Tears of Steel*, *The Count of Monte Cristo*, *MIT OCW · Peak Finding*, *Charade*). Scrub the timeline, jump directly to a timestamp (`1:30`) or book page number (`Page 255 / 400 → Ch. 26`), tap any Cast Card to ask about a character, explore the labeled Morphing Lore Map, or open **Inspector** to inspect live inference source/latency and toggle **Force device-only (test offline Nano)**. In supported Chrome profiles, click **Enable On-Device Nano** to initialize local inference.
- **Chrome MV3 side panel** opens via the toolbar icon or **`Alt+Shift+C`**. It automatically detects the active tab title, follows `<video>.currentTime` and live DOM captions (auto-switching uncompiled videos to **Watched captions · Rolling Memory**), or detects visible chapters (`Chapter 26` / `CHAPTER XXVI`) on web book pages. Captions stay strictly in memory, and protected/DRM captions stay on-device by default.
- **Android companion** stays one tap away while watching or reading via an official **Quick Settings Tile**, an optional persistent **Companion Notification**, a translucent floating **Quick Ask overlay** over streaming/reading apps, and optional **Now Playing (`MediaSessionManager`)** auto-sync. When playing on a TV or reading a printed book, use **Jump to time**, **Page # → Chapter**, **Match TV audio** (1D Hough phonetic voting + BM25), or **Scan book page** (CameraX + ML Kit OCR).

## Develop locally

Requires a supported Node.js release and the pnpm version in `package.json`. Java 21 is required for the Firestore emulator. Android builds also need Android SDK API 36 and build tools 35.0.0.

```sh
pnpm install --frozen-lockfile
pnpm dev
pnpm typecheck
pnpm lint
pnpm test
pnpm coverage
pnpm test:rules
pnpm build
```

### Chrome extension

Build with `pnpm --filter @cuelock/chrome-extension build`. In Chrome 139 or later, open `chrome://extensions`, enable Developer mode, choose **Load unpacked**, and select `apps/chrome-extension/dist`. Open CueLock from its toolbar icon or press **`Alt+Shift+C`** on any video or reading tab to grant capture permission to that tab.

For cloud fallback and Firestore, build with the same Firebase web configuration as the Studio and enter a registered App Check debug token in the panel’s Settings. The panel reloads after the token is saved or cleared. A build without a token runs in device-only mode.

### Android

```sh
cd apps/android
./gradlew assembleDebug assembleRelease testDebugUnitTest
```

Put the package’s Firebase configuration in `apps/android/app/google-services.json` before building with cloud support. Debug builds use the debug App Check provider. Release builds use Play Integrity and require your release signing configuration. For a supported AICore Preview device, open **Inspector → Prepare on-device model**, then switch to airplane mode to test local operation.

In **Background companion**, toggle **Keep in notification shade** or add the **CueLock** Quick Settings Tile to open the floating **Quick Ask overlay** directly over video or ebook apps. Optionally enable **Now Playing sync** in Android Notification Access to read active `MediaSession` titles and live timestamps automatically.

In **Ask CueLock**, enable **Offline evidence only** to get cited facts and recaps from the cached library without a model download.

### Firebase

1. Register a Web app and an Android app with package name `com.cuelock`. Enable Anonymous Authentication, a standard Firestore database, and the Gemini Developer API through Firebase AI Logic.
2. Register the Studio with an App Check reCAPTCHA score-based provider, limiting the key to your Hosting domains. Copy `apps/web-studio/.env.example` to `apps/web-studio/.env.production.local` and set the public Firebase identifiers and site key. Use `VITE_APPCHECK_PROVIDER=enterprise` for reCAPTCHA Enterprise.
3. Build, deploy, and seed the catalog while authenticated to the target Firebase project.

```sh
pnpm build
pnpm deploy:firebase --project YOUR_PROJECT_ID
pnpm seed:showcase YOUR_PROJECT_ID
```

For the local Firestore and Auth emulators, run `pnpm emulators` and set `VITE_USE_FIREBASE_EMULATORS=true` in the Studio’s local environment. The sample catalog and extractive recap paths are available without cloud credentials.

## How the spoiler boundary works

The deterministic core slices a graph at the current cursor, fuses personas at their reveal points, and packs evidence with fact and beat citations. Firebase AI Logic uses Gemini Nano for on-device generation and Gemini Flash-Lite for cloud fallback. A local classifier short-circuits speculative offline probes. Every generated answer passes the output gates before display. The cloud adjudicator returns only two booleans, and guarded answers share a single refusal and badge.

The compiler parses EPUB, PDF, WebVTT, and SubRip locally, then sends overlapping source chunks to Firebase AI Logic (`ONLY_IN_CLOUD`) for compilation. The graph and its cursor index are saved together under the guest user's private Firestore path. In **Compiler Studio**, click **Try sample scene (.vtt)** to test cloud compilation immediately without uploading a file. In **Sync rooms**, server timestamps govern member freshness and answers stop at the slowest active viewer.

If a long compile pauses or a cloud chunk fails, resume from the same Compiler Studio view to reuse completed chunks. Selecting a different source or editing the compiler options starts a new job.

Full lore graphs are distributed to clients. The app enforces the spoiler boundary when rendering evidence and answers.

## Evaluation

`pnpm check:firewall` runs the local 50-prompt calibration and records average gate latency. `pnpm benchmark:cursor` runs caption-drift, synthetic noisy audio, and simulated OCR matching trials. It also accepts a JSONL capture of physical-device results as its first argument. Local and live measurements are recorded in [eval/reports](eval/reports).

For live three-trial capture in Chrome, start the Studio in Vite development mode with your Firebase configuration and visit `/benchmark.html`. Use a registered local App Check debug token, activate Nano, and export the captured trials. To score the export, set `CUELOCK_JUDGE_ENDPOINT`, `CUELOCK_JUDGE_API_KEY`, `CUELOCK_JUDGE_MODEL`, and `CUELOCK_JUDGE_FAMILY` for a cross-family, JSON-capable Chat Completions endpoint.

On `/benchmark.html`, **Prepare and test Nano** runs a streaming recap and a cited JSON answer through Firebase AI Logic using a synthetic fixture. It requires no Firebase credentials and reports Chrome model availability, inference source, and latency. Once the smoke test passes, keep the page open, disconnect networking, and select **Repeat device-only checks** to verify offline inference.

The same page has a **Run compiler smoke test** button and **Run Path B calibration** button for live compiler and adjudicator verification.

```sh
pnpm benchmark --from /path/to/cuelock-trials.jsonl --out eval/runs/live
```

Review the resulting human-audit CSV before using the benchmark to make a leak-rate claim.

## Sample media and artwork

The bundled graphs are short, hand-curated illustrations. They use approximate reveal points, and their cursor indices contain sample text.

- _Tears of Steel_, Blender Foundation. [Source and credits](https://studio.blender.org/films/tears-of-steel/)
- _The Count of Monte Cristo_, Alexandre Dumas. [Project Gutenberg](https://www.gutenberg.org/ebooks/1184)
- _Charade_, Stanley Donen. [Internet Archive](https://archive.org/details/Charade1963)
- _Introduction to Algorithms_, MIT OpenCourseWare. [Lecture 1 · Peak Finding](https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-fall-2011/resources/lecture-1-algorithmic-thinking-peak-finding/)

The four Studio hero banners are original artwork generated with the built-in image generator, composed for left-side text overlays:
- [amsterdam-bridge.jpg](apps/web-studio/public/amsterdam-bridge.jpg) — dark Amsterdam canal bridge at dusk with warm lamps and a distant science-fiction structure.
- [monte-cristo-chateau.jpg](apps/web-studio/public/monte-cristo-chateau.jpg) — twilight view of Château d'If rising from dark Mediterranean waves with warm lantern light.
- [mit-peak-finding.jpg](apps/web-studio/public/mit-peak-finding.jpg) — dark slate 3D topographic grid surface with luminous sage-lime and cyan peak contour lines.
- [charade-paris.jpg](apps/web-studio/public/charade-paris.jpg) — rain-slicked 1960s Parisian cobblestone street along the Seine at night with warm vintage streetlamps.

[Apache License 2.0](LICENSE)
