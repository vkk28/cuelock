# Gate 2 · Android on-device inference

The debug and release APKs assemble with the pinned Firebase SDKs, explicit Nano FAST/PREVIEW/STABLE tiers, and KSP-generated structured schemas. JUnit passed all shared fixture groups. The release APK contains Play Integrity and excludes the debug App Check provider.

The physical AICore Preview gate is pending. ADB found zero connected authorized Android devices. Airplane-mode streaming, structured output, 512 px image inference, model tier provenance, and BUSY rates need a compatible phone.
