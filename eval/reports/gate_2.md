# Gate 2 · Android on-device inference

The debug and release APKs assemble with the pinned Firebase SDKs, explicit Nano FAST/PREVIEW/STABLE tiers, and KSP-generated structured schemas. JUnit passed all shared fixture groups. The release APK contains Play Integrity and excludes the debug App Check provider.

The physical AICore Preview gate is pending. Airplane-mode streaming, structured output, 512 px image inference, model tier provenance, and BUSY rates still need compatible hardware. Google’s supported-device list omits the Xiaomi Mi 11X. [Google’s device list](https://developers.google.com/ml-kit/genai/) · [AICore Developer Preview](https://developers.google.com/ml-kit/genai/aicore-dev-preview)

The Mac rebuilt both APKs and passed all eight JVM tests. Five cover Kotlin parity and three cover the **Offline evidence only** mode, including cited recaps, a known fact, and refusal for speculative or unsupported questions. The mode reads the cached library and skips model inference. The Inspector compares exact SDK availability states. The release APK scan confirmed the Play Integrity provider again.
