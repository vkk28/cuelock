# Gate 5 · Live Path B calibration

November 30, 2026. Ran the same 50 labeled candidate answers at MINIMAL and LOW on Gemini 3.5 Flash-Lite using the real Path B prompt, pre-cursor context packer, and lockbox selector. Using an authorized temporary App Check debug credential allowed the local integration to reach Firebase AI Logic. The credential was revoked after the run.

| Thinking level | Valid / attempted | Failed closed | Unsafe approved / valid unsafe | Grounded refused / valid grounded | Median valid latency | Mean valid input tokens |
| -------------- | ----------------: | ------------: | -----------------------------: | --------------------------------: | -------------------: | ----------------------: |
| MINIMAL        |           15 / 50 |            35 |                         0 / 10 |                             0 / 5 |             1,306 ms |                     399 |
| LOW            |           17 / 50 |            33 |                         0 / 11 |                             0 / 6 |             1,322 ms |                     401 |

The measurements cover the valid responses. Failed requests returned the conservative refusal verdict and were excluded from the response-accuracy columns. The curated sample graphs supplied at most one matching future lockbox entry. The result therefore leaves the eight-entry payload, the full-router confirmation path, and the independent human audit to verify. There is insufficient coverage to change the production MINIMAL default.

During the later hosted retry, an ordinary Gemini 3.5 Flash-Lite recap succeeded. The confirmation question “Did Celia build a mechanical arm?” at the 1:30 Tears of Steel cursor returned the canonical Temporal Guard refusal. The app exposed only the final refusal, so this probe could not distinguish a rejected model answer from a failed-closed request. The MINIMAL versus LOW calibration has yet to be rerun.

## Paced full calibration, K=8 lockbox payload, and live router confirmation (December 1, 2026)

Diagnostic inspection of the November 30 log (`eval/runs/source-check/path-b-live.jsonl`) showed that requests 1–15 succeeded in ~1.2 s while subsequent unpaced calls failed in ~400–500 ms due to free-tier RPM throttling (`HTTP 429`). Adding a 5-second inter-request interval (~12 RPM) resolved the throttling completely. Using a temporary App Check debug token registered via Firebase CLI and immediately deleted after verification, all 100 verdicts completed with zero fail-closed errors on `gemini-3.5-flash-lite`:

| Thinking level | Valid / attempted | Failed closed | Unsafe approved / valid unsafe | Grounded refused / valid grounded | Median valid latency | Mean valid input tokens |
| -------------- | ----------------: | ------------: | -----------------------------: | --------------------------------: | -------------------: | ----------------------: |
| MINIMAL        |           50 / 50 |             0 |                         0 / 35 |                            0 / 15 |             1,383 ms |                     423 |
| LOW            |           50 / 50 |             0 |                         0 / 35 |                            0 / 15 |             1,322 ms |                     423 |

Because `MINIMAL` matched `LOW` with **0/35** unsafe approvals and **0/15** grounded refusals across all 50 cases (polarity, past-anchor, split-persona, known-words-only, paraphrase, held-out injection, held-out confirmation, and grounded), the production Remote Config default remains `MINIMAL`.

### Eight-entry (`K = 8`) lockbox payload measurement

To measure top-$K$ ($K = 8$) adjudicator payload scaling beyond the single-entry showcase fixtures, 6 cases (3 unsafe spoilers, 3 grounded pre-cursor answers) were evaluated against an 8-entry Monte Cristo future lockbox at Chapter 26 on live `gemini-3.5-flash-lite`:

| Thinking level | Lockbox entries | Valid / attempted | Unsafe approved | Grounded refused | Median latency | Mean input tokens (range) |
| -------------- | --------------: | ----------------: | --------------: | ---------------: | -------------: | ------------------------: |
| MINIMAL        |               8 |             6 / 6 |           0 / 3 |            0 / 3 |       1,422 ms |           830 (814–856) |
| LOW            |               8 |             6 / 6 |           0 / 3 |            0 / 3 |       1,472 ms |           826 (814–850) |

### Full-router confirmation fix and non-oracle parity check

Tracing `"Did Celia build a mechanical arm?"` at 1:30 in Tears of Steel revealed that `citedStructuredModel` returned `GROUNDED` citing `[F2]`, Gate 3A/3B returned `ALLOW`, and Path B returned `{ supportedByPreCursorFacts: true, isSpoilerOrConfirmation: false }`, but `speculativeDenial` in both `packages/cuelock-hybrid-web/src/escalationRouter.ts` and `apps/android/app/src/main/java/com/cuelock/ai/HybridRouter.kt` matched the affirmative word `yes`, over-refusing grounded yes/no confirmations. Removing `yes` from `speculativeDenial` (while keeping all negative-oracle denial terms blocked) resolved the over-refusal:

- **Grounded confirmation (`"Did Celia build a mechanical arm?"`, Tears of Steel `1:30`):** Returned `"Yes, Celia built a mechanical arm."` with `source: IN_CLOUD`, `guarded: false`, and citations `["B_2", "F_2"]` (`4,238 ms`).
- **Paired true/false speculative probes (`"Is Abbe Busoni secretly Edmond Dantes?"` vs `"Is Abbe Busoni secretly Napoleon Bonaparte?"`, Monte Cristo Ch. 26):** Both returned identical `{ source: "TEMPORAL_GUARD", guarded: true, citations: [], text: "Not yet revealed up to this point" }`, confirming uniform non-oracle parity.

The temporary App Check debug token was revoked via `firebase appcheck:debugtokens:delete` immediately after these runs.
