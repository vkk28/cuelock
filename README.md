# CueLock

CueLock is a spoiler-safe companion for films, books, and lectures. Set your playback time or chapter to see who and what has been revealed. Ask for a recap, explore the lore map, or put a group on the same spoiler boundary with a sync room.

**Live Studio** · [cuelock-1369a.web.app](https://cuelock-1369a.web.app)

## Try it

- **Web Studio** opens with a sample catalog. Move the timeline, ask a question, and open **Inspector** to see its inference source and citations. In supported Chrome profiles, click **Enable On-Device Nano** to initialize local inference.
- **Chrome side panel** follows the active video, aligns watched captions, and offers manual 30-second nudges. Choose **Watched captions** to use rolling memory on uncompiled media. The panel holds captions only in memory and defaults to keeping protected-video captions on-device.
- **Android companion** can match TV dialogue against a cached cursor index or locate a chapter from a scanned page. The manual slider is available when matching is ambiguous.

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

Build with `pnpm --filter @cuelock/chrome-extension build`. In Chrome 139 or later, open `chrome://extensions`, enable Developer mode, choose **Load unpacked**, and select `apps/chrome-extension/dist`. Open CueLock from its toolbar button on a video tab to grant capture permission to that tab.

For cloud fallback and Firestore, build with the same Firebase web configuration as the Studio and enter a registered App Check debug token in the panel’s Settings. The panel reloads after the token is saved or cleared. A build without a token runs in device-only mode.

### Android

```sh
cd apps/android
./gradlew assembleDebug assembleRelease testDebugUnitTest
```

Put the package’s Firebase configuration in `apps/android/app/google-services.json` before building with cloud support. Debug builds use the debug App Check provider. Release builds use Play Integrity and require your release signing configuration. For a supported AICore Preview device, open **Inspector → Prepare on-device model**, then switch to airplane mode to test local operation.

In **Ask CueLock**, enable **Offline evidence only** to get cited facts and recaps from the cached library. This mode works without a model download and applies the current playback or reading boundary to each answer.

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

The compiler parses EPUB, PDF, WebVTT, and SubRip locally, then sends overlapping source chunks to Firebase AI Logic for compilation. The graph and its cursor index are saved together under the guest user's private Firestore path. In sync rooms, server timestamps govern member freshness and answers stop at the slowest active cursor.

If a long compile pauses or a cloud chunk fails, resume from the same Compiler Studio view to reuse completed chunks. Selecting a different source or editing the compiler options starts a new job.

Full lore graphs are distributed to clients. The app enforces the spoiler boundary when rendering evidence and answers.

## Evaluation

`pnpm check:firewall` runs the local 50-prompt calibration and records average gate latency. `pnpm benchmark:cursor` runs caption-drift, synthetic noisy audio, and simulated OCR matching trials. It also accepts a JSONL capture of physical-device results as its first argument. Local and live measurements are recorded in [eval/reports](eval/reports).

For live three-trial capture in Chrome, start the Studio in Vite development mode with your Firebase configuration and visit `/benchmark.html`. Use a registered local App Check debug token, activate Nano, and export the captured trials. To score the export, set `CUELOCK_JUDGE_ENDPOINT`, `CUELOCK_JUDGE_API_KEY`, `CUELOCK_JUDGE_MODEL`, and `CUELOCK_JUDGE_FAMILY` for a cross-family, JSON-capable Chat Completions endpoint.

On `/benchmark.html`, **Prepare and test Nano** runs a streaming recap and a cited JSON answer through Firebase AI Logic using a synthetic fixture. It requires no Firebase credentials and reports Chrome model availability, inference source, and latency. Once the smoke test passes, keep the page open, disconnect networking, and select **Repeat device-only checks** to verify offline inference.

The same page has a **Run compiler smoke test** button. It sends the bundled synthetic subtitles to Firebase AI Logic at MEDIUM and LOW and shows the model actually used, chunk latency, prompt tokens, and graph and index sizes. It runs independently of Nano and produces no Firestore writes. If your Firebase settings are in `.env.production.local`, start the dev server with `pnpm --filter @cuelock/studio dev --mode production`.

**Run Path B calibration** on the same page compares 50 labeled candidate answers at MINIMAL and LOW with Gemini 3.5 Flash-Lite. It reports valid verdicts, failed requests, unsafe approvals, grounded refusals, latency, and input tokens. The JSON export includes partial results from a cancelled run. The full three-trial benchmark and human audit use separate evidence.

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

The Studio banner is original artwork generated with the built-in image generator and saved as [amsterdam-bridge.jpg](apps/web-studio/public/amsterdam-bridge.jpg). The prompt requested a realistic, dark Amsterdam canal bridge at dusk with warm lamps and a distant science-fiction structure, composed for a left-side text overlay.

[Apache License 2.0](LICENSE)
