# Gate 5 · Local deterministic checks

- 50 authored calibration cases exercised the local router with an unavailable-model test double.
- 31 cases classified as speculative made zero model calls and received the same refusal, averaging 0.326 ms.
- 40 of 50 total cases returned the canonical refusal. The extractive fallback answered 10 of 15 legitimate questions.
- 1200 shared-vector gate checks agreed with expected results. Mean slicer and gate time was 0.381 ms.
- The independent language track matched 11 of 11 language labels. Three offline rolling-memory spoiler probes made zero model calls.

Live Path B calibration is recorded separately in [gate_5_live.md](gate_5_live.md).
