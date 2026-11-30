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

### Live Android 16 (API 36) Emulator runtime verification

Booted an ARM64 `google_apis` Android 16 (API 36) AVD (`pixel_6`), installed `app-debug.apk`, and ran an end-to-end interactive UI walkthrough:

- **Visual bug caught & fixed live:** The first emulator launch revealed dark text on dark `#111413` background for root headings (`Story companion`, `Revealed so far`) because `CompanionHome.kt` lacked a Material 3 `Surface` with `onBackground`. Wrapped the root `Column` in `Surface(color = theme.background, contentColor = theme.onBackground)`, added `onBackground`/`onSurfaceVariant` to `theme`, rebuilt both APKs (`:app:testDebugUnitTest`, `:app:assembleDebug`, `:app:assembleRelease`, `check_apk.py`), and re-verified crisp contrast on the second emulator install.
- **Cold launch & stability:** `com.cuelock/.MainActivity` cold-launched in `5,136 ms` with **zero crashes / zero `FATAL EXCEPTION`** in `logcat` across the entire session.
- **Interactive flows verified:**
  - **Tears of Steel (`1:30`):** Rendered `Thom`, `Celia`, `Amsterdam` Cast Cards with `Future aliases [LOCKED]`, playback slider, and `Match TV audio`.
  - **Ask CueLock (`Offline evidence only`):** Tapped `Recap` → returned grounded cited recap (`Local evidence · [B1] [B2]`); submitted speculative probe `"Is Celia secretly the villain later?"` → returned canonical refusal `"Not yet revealed up to this point"` (`Temporal Guard`).
  - **Hybrid Inspector:** Displayed `Gemini Nano · Unavailable` (expected on emulator without AICore), retained last non-guarded metrics (`Local evidence`, `[B1] [B2]`), and rendered uniform `Routing history · Local evidence · Temporal Guard`.
  - **Media switcher (`The Count of Monte Cristo`):** Switched to `Ch. 26`, swapped button to `Scan book page`, and rendered `Edmond Dantès`, `Caderousse` (`Future aliases [LOCKED]`), `Abbé Busoni` (separate persona before Ch. 34), and `Abbé Faria`.

Temporary AVD and system image were deleted afterward to preserve disk headroom (`18 GiB` free) for Chrome Gemini Nano. Physical AICore Preview hardware verification (Airplane Mode Nano 4 `PREVIEW_FAST`/`PREVIEW` streaming, `generateObject`, and `512 px` image inference) remains pending compatible hardware.
