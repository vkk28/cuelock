# CueLock v2.5 progress

Updated November 30, 2026, after the full-source compiler and live Path B runs.

## Latest build changes

- Hosted LOW compiles passed for the full MIT OCW lecture and official Tears of Steel English subtitles. Both private graphs reopened after reload. Monte Cristo chapters 1–40 parsed and entered the cloud compiler. The latest attempt returned HTTP 429 from both models.
- Compiler Studio can pause or resume a cloud job from its first unfinished chunk. Existing progress is kept in the active Studio view. Dense book chunks are capped at 40,000 source characters.
- The authorized live Path B comparison sent all 100 requests. MINIMAL returned 15 valid verdicts and LOW returned 17. All other requests failed closed. The temporary App Check credential was revoked.
- Compiler Studio now accepts a per-job LOW or MEDIUM setting and reports model time and input tokens. Two hosted LOW jobs passed. The newer MEDIUM attempts timed out or returned HTTP 500 after a previously successful end-to-end smoke run.
- A Hosting release changed Web Studio to single-tab Firestore persistence. A new private LOW graph appeared in three Chrome tabs without the preceding Firestore assertion. Additional tabs can use an in-memory cache while staying synced through Firebase.
- The dev benchmark now has a measured 50-case Path B calibration. It reports model verdicts and fail-closed request failures separately.
- The hosted compiler passed the synthetic subtitle test with Gemini 4 Hydrogen at MEDIUM after the cloud response schema was simplified. Chrome confirmed a 2,011-byte private graph and a 946-byte cursor index. The graph loaded again after refresh and played through 0:28. The Hosting release also gives per-model progress, safe error details, and prompt cancellation.
- Studio and the Chrome extension keep their model instances when settings unrelated to generation change. The Nano control reports downloading and retry states and confirms model availability before reporting readiness. Chrome showed the download state locally. An on-device response is still pending.
- The deployed Remote Config template was read back successfully. Version 1 uses MEDIUM compiler thinking and MINIMAL adjudicator thinking. Both Android APK targets built. ADB detected no connected device.

## Current status

CueLock has two platform builds. The browser platform includes the hosted Web Studio and the Chrome side-panel extension. The Android platform includes the Compose app and debug and unsigned release APKs.

- [Live Web Studio](https://cuelock-1369a.web.app)
- [Personal Firebase Spark project](https://console.firebase.google.com/project/cuelock-1369a/overview)
- [Public GitHub repository](https://github.com/vkk28/cuelock)
- [Local setup and deployment instructions](README.md)

Firebase deployment uses the personal Google account selected for the project. The project is on Spark with no linked billing. Optional Google Analytics, Gemini console assistance, and AI monitoring were left disabled.

## Build plan

| Phase                      | Implementation and verification                                                                                                                                                                                                                       | Outstanding                                                                                                                                             |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0 · Workspace              | pnpm monorepo, strict TypeScript, ESLint, Prettier, Apache 2.0, ignored credentials, and Firebase emulator and deployment configs.                                                                                                                    | —                                                                                                                                                       |
| 1 · Deterministic core     | Zod graph and index schemas, temporal slicing and persona merges, predicate overlap, output gates, context packing, lockbox ranking, language detection, Hough, BM25, and chapter IDF. The shared test suite exceeded 95% branch coverage.            | —                                                                                                                                                       |
| 2 · Firebase control plane | Anonymous Auth, standard Firestore in Mumbai, authenticated curated graphs and indices, private owner-scoped graphs, room rules, and Remote Config. Firestore and Auth emulators started, and all 17 Firestore rules tests passed.                    | —                                                                                                                                                       |
| 3 · Compiler               | Local EPUB, PDF, VTT, and SRT parsing, overlapping cloud chunks, canonical entity registry, deterministic reduction, 64 KiB graph validation, and atomic private graph and index save. Four illustrative sample graphs and indices were seeded.       | Comparable MEDIUM timings, Monte Cristo and Charade remain open.                                                                                        |
| 4 · Web hybrid routing     | Separate recap and structured Nano sessions, explicit cloud fallback, Path A recovery, two-boolean Path B, fail-closed offline output gates, rolling memory, and uniform refusal metadata. The hosted Studio returned a real Gemini Flash-Lite recap. | Nano and a larger Path B run with fewer failed requests.                                                                                                |
| 5 · Web Studio             | Timeline, cast and concept cards, morphing lore map, Q&A, Inspector, compiler and sync rooms. Verified the chapter merge, canonical refusal, production cloud recap, and slowest-viewer sync across two tabs.                                         | —                                                                                                                                                       |
| 6 · Chrome extension       | MV3 side panel, active-tab video cursor, protected-frame detection, in-memory captions, alignment and nudges, and token-gated cloud mode. Build and session tests passed.                                                                             | Chrome blocked automated access to its extension manager. Nano initialization started in Studio, and a completed on-device response remains unverified. |
| 7 · Android companion      | Compose UI, Kotlin parity, Firebase AI tiers, KSP schemas, separate debug and Play Integrity App Check providers, audio matching, CameraX OCR, and cursor confirmation. Both APKs assembled and the release provider scan passed.                     | Physical AICore Preview phone, real TV clips, printed pages, and release signing.                                                                       |
| 8 · Evaluation             | Two 150-prompt splits, separate language and rolling-memory tracks, browser capture, three-trial aggregation, Wilson intervals, cross-family judge adapter, human audit export, and local cursor benchmark.                                           | Live corpus execution, independent blind review, and signed human audit.                                                                                |
| 9 · Release readiness      | CI workflow, build instructions, source checks, local artifacts, and gate reports.                                                                                                                                                                    | The local source is ready for Git review. GitHub publication and physical-device sign-off remain open.                                                  |

## Verification record

- The latest run passed lint, TypeScript typechecking, 68 workspace tests, the core coverage threshold, and both browser production builds. Vite reported a large JavaScript chunk in each browser build.
- The core suite reached 97.55% branch coverage over 46 tests. The hybrid suite passed 18 tests, the extension passed two, and Web Studio passed two.
- Firestore emulator tests passed 17 of 17 on ports 18080 and 19099. The new rule test verifies that the private graph and its index are saved or rejected together.
- Android JUnit passed all five groups against the same golden vectors. Release DEX contains Play Integrity and excludes the debug provider.
- Production Web Studio returned a Gemini 3.5 Flash-Lite recap with source IN_CLOUD. The measured first token arrived in 8,893 ms and the answer completed in 8,909 ms. Chrome recorded zero console errors for the recap.
- Two authenticated browser sessions joined the same room. Moving the guest to 0:00 lowered the host’s visible reveal boundary to 0:00. Both test sessions left the room.
- Local cursor trials matched 30 of 30 simulated caption drifts, 30 of 30 Hough votes, 30 of 30 BM25 windows, and 20 of 20 simulated OCR samples. These are algorithm tests using synthetic inputs. The 1,200 shared-vector gate checks averaged 0.384 ms in the latest run.
- Both authored datasets have 150 unique IDs. A local harness check passed for any-of-three grouping at 150 and 300 prompts, Wilson bounds, incomplete trials, and human-audit sampling.
- The source scan checked the workspace and Git object paths for credential files and prohibited Gemini parameters. The production client configuration and the Android build outputs are covered by the ignore rules.
- Measurements and open criteria are recorded under [eval/reports](eval/reports).

## Verification still open

| Check                            | What is needed                                                                                                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cloud compiler                   | MIT OCW and Tears of Steel passed end to end. Monte Cristo hit cloud quota errors. Charade transcription needs more disk space.                                                 |
| Chrome extension and Nano        | An unpacked extension install and enough free disk space for Chrome to finish its Nano download.                                                                                |
| Android real-device verification | A compatible AICore Preview phone to exercise Nano in airplane mode, microphone dialogue sync, and camera OCR. Building both APKs and using the hosted Studio require no phone. |
| Live benchmark                   | A completed browser model capture, a cross-family judge, and human review. The local statistics and audit export checks passed.                                                 |

## Build outputs

- Web Studio at [apps/web-studio/dist](apps/web-studio/dist)
- Unpacked Chrome extension at [apps/chrome-extension/dist](apps/chrome-extension/dist)
- [Android debug APK](apps/android/app/build/outputs/apk/debug/app-debug.apk)
- [Android unsigned release APK](apps/android/app/build/outputs/apk/release/app-release-unsigned.apk)

Build outputs and deployment configuration values stay local. The source repository contains templates and build instructions.
