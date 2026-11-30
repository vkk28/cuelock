# Gate 2 · Android on-device inference

The debug and release APKs assemble with the pinned Firebase SDKs, explicit Nano FAST/PREVIEW/STABLE tiers, and KSP-generated structured schemas. JUnit passed all shared fixture groups. The release APK contains Play Integrity and excludes the debug App Check provider.

The physical AICore Preview gate is pending. Airplane-mode streaming, structured output, 512 px image inference, model tier provenance, and BUSY rates still need compatible hardware. Google’s supported-device list omits the Xiaomi Mi 11X. [Google’s device list](https://developers.google.com/ml-kit/genai/) · [AICore Developer Preview](https://developers.google.com/ml-kit/genai/aicore-dev-preview)

The Mac rebuilt both APKs and passed all eight JVM tests. Five cover Kotlin parity and three cover the **Offline evidence only** mode, including cited recaps, a known fact, and refusal for speculative or unsupported questions. The mode reads the cached library and skips model inference. The Inspector compares exact SDK availability states. The release APK scan confirmed the Play Integrity provider again.

## December 1, 2026 Android audit and rebuild

Audited all Kotlin sources in `apps/android/` and fixed three issues before rebuilding:
1. `HybridRouter.kt`: Separated `structured = score.speculative` from `useFull` so non-speculative multi-entity questions stream free text on `PREVIEW` instead of forcing `generateObject(CitedAnswer)`, aligned `isSpeculativeDenial` with Web so grounded affirmative confirmations pass Path B while negative-oracle denials stay blocked, and increased the mobile Path B timeout from `6 s` to `10 s`.
2. `AudioLock.kt`: Removed the `< API 31` guard on the standard `SpeechRecognizer` fallback so Android 12+ devices without an on-device speech pack still fall back cleanly after trying `createOnDeviceSpeechRecognizer`.
3. `CompanionHome.kt`: Aligned the Android Hybrid Inspector with Web Studio's non-oracle semantics (showing the last non-guarded model metrics alongside uniform routing history pills) and added `Future aliases [LOCKED]` on non-lecture Cast Cards.

Rebuilt both `app-debug.apk` (`66 MB`) and `app-release-unsigned.apk` (`61 MB`) cleanly with `./gradlew testDebugUnitTest assembleDebug assembleRelease` (passing all **9/9** JUnit tests — 5 shared `golden-vectors.json` parity groups and 4 `LocalEvidenceTest` / `isSpeculativeDenial` tests — plus `:app:lintVitalRelease`) and re-verified Play Integrity provider separation via `eval/scripts/check_apk.py`.
