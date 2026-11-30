# Gate 3 · Compiler and showcase

Local validation passed for four illustrative hand-curated showcase graphs.

- Tears of Steel · 2431 bytes.
- The Count of Monte Cristo · 2484 bytes.
- Charade · 2346 bytes.
- MIT OCW · Peak Finding · 1947 bytes.

The local parser regression test passed for the bundled synthetic subtitles. It verified cue starts at 2, 10, and 22 seconds and a source duration of 28 seconds. The Firestore emulator verified a successful owner-scoped graph and index batch and confirmed that a rejected index write leaves both documents absent.

The dev benchmark page runs the bundled fixture without a file chooser and reports MEDIUM and LOW results separately, including the actual model, prompt tokens, latency, graph and index sizes, and duplicate IDs. The localhost run received `appCheck/recaptcha-error` before model generation.

On November 30, 2026, Chrome accepted `compiler-smoke.vtt` on the hosted domain after file access was enabled. The first build parsed the source and failed on its only cloud chunk. A build with per-model diagnostics identified HTTP 400 from Gemini 4 Hydrogen and HTTP 500 from Gemini 3.8 Flash. A hosted Gemini Flash-Lite recap succeeded during the same check.

The next build removed large nested array bounds from the cloud response schema and kept the existing local validation. On the hosted domain, Gemini 4 Hydrogen completed the first MEDIUM smoke run in approximately 52 seconds from submission to the observed save confirmation. The graph was 2,011 bytes and the index was 946 bytes. The graph reappeared in the anonymous user's private library after reload. Its cursor ended at 0:28, and the lighthouse keeper reveal appeared by that point.

Compiler Studio now accepts a per-job thinking level and reports successful model time and input tokens. Two LOW runs on the synthetic fixture took 10.8 s and 6.4 s using Gemini 4 Hydrogen, each reporting 1,402 input tokens. Their graphs were 1,849 and 1,895 bytes, and each index was 946 bytes. The repeated MEDIUM run timed out on Hydrogen and returned HTTP 500 on Gemini 3.8 Flash. A sequential MEDIUM retry returned HTTP 500 on both models. The first MEDIUM measurement was end-to-end, so it cannot support a direct model-latency comparison.

A later hosted retry used the same synthetic VTT for both thinking levels. At LOW, Gemini 4 Hydrogen returned HTTP 429 and the Gemini 3.8 Flash fallback timed out. At MEDIUM, both models returned HTTP 429. The attempt produced no saved graph or comparable timing. The local Studio build now reports model time separately from submit-to-save time. After a pause or a retry, the submit-to-save time applies to the current attempt and model time includes previously completed chunks.

## Full-source runs

| Source                                                                    | Hosted result                                                                                                                                                                           | Graph / index bytes | Model time / input tokens |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------: | ------------------------: |
| MIT OCW Peak Finding, official English captions                           | Passed at LOW with Gemini 4 Hydrogen. The 978 cues compiled in two chunks, and the 3,201.65-second private graph reopened after reload.                                                 |      8,942 / 86,450 |           89.3 s / 24,724 |
| Tears of Steel, Blender Foundation English subtitles                      | Passed at LOW with Gemini 4 Hydrogen on retry. The 76 subtitles compiled in one chunk, and the private graph reopened after reload. The last official subtitle ended at 567 seconds.    |       3,373 / 6,512 |            11.8 s / 2,574 |
| The Count of Monte Cristo, chapters 1–40 from the Standard Ebooks edition | Parsed as an EPUB (40 chapters, 35 chunks). Compiled end-to-end at `LOW` via the third-tier `gemini-3.5-flash-lite` fallback after adding per-chunk entity reconciliation (`reconcileChunk`) and Firestore-bounded pruning; `85` entities, `46` relationships, `63` beats, `0` duplicate IDs, and Firestore save + reload verified. (`gemini-4-hydrogen` / `gemini-3.8-flash` returned HTTP 429 on chunk 1; `identityMerges` and `futureLockbox` were `0` under Flash-Lite at `LOW`.) |    57,198 / 117,778 |        124.4 s / 288,166 |
| Charade                                                                   | Local speech transcription produced 1,786 timed dialogue cues through 1:52:52.41 (4 chunks). Compiled end-to-end at `LOW` via the third-tier `gemini-3.5-flash-lite` fallback; `6` entities, `2` relationships, `14` beats, `0` duplicate IDs, and Firestore save + reload verified. (`gemini-4-hydrogen` / `gemini-3.8-flash` returned HTTP 429.) |     6,702 / 133,861 |          15.6 s / 39,938 |

Sources for the full-source runs are [MIT OpenCourseWare](https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-fall-2011/resources/lecture-1-algorithmic-thinking-peak-finding/), [Blender Foundation](https://download.blender.org/demo/movies/ToS/), [Standard Ebooks](https://standardebooks.org/ebooks/alexandre-dumas/the-count-of-monte-cristo/chapman-and-hall), and the [Internet Archive Charade print](https://archive.org/details/charade-1963-cary-grant-audrey-hepburn-comedy-mystery-romance-thriller-full-movie).

## December 1, 2026 resilience update, LOW vs MEDIUM comparison, and completed imports

Added three production compiler upgrades in `packages/cuelock-hybrid-web/src/compiler.ts`:
1. Third-tier fallback to `cloudFallbackModel` (`gemini-3.5-flash-lite`) with sticky per-job model promotion when `gemini-4-hydrogen` and `gemini-3.8-flash` hit free-tier daily `HTTP 429` limits, plus abort-aware exponential backoff retry on transient `HTTP 429`/`503`.
2. Deterministic per-chunk entity reconciliation (`reconcileChunk`) that normalizes late-chunk name variants back to canonical names and disambiguates unrelated entity ID collisions across long multi-chunk novels.
3. Cycle-safe `identityMerges` filtering and Firestore security-rule bounds (`<= 120` entities, `<= 150` beats, `<= 40` merges, `<= 120` lockbox entries, `<= 64 KiB` document budget).

Comparable `LOW` vs `MEDIUM` runs on `compiler-smoke.vtt` (both resolved via the `gemini-3.5-flash-lite` fallback while `gemini-4-hydrogen` and `gemini-3.8-flash` remained at daily `HTTP 429`, using a temporary Firebase CLI App Check debug token revoked immediately afterward):

| Thinking level | Model used | Input tokens | Model time | End-to-end save time | Graph / index bytes | Entities / beats | Duplicate IDs | Reload verified |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `LOW` | `gemini-3.5-flash-lite` | 267 | 2.20 s | 5.91 s | 1,950 / 946 | 4 / 3 | 0 | Yes |
| `MEDIUM` | `gemini-3.5-flash-lite` | 267 | 2.26 s | 4.19 s | 1,397 / 946 | 3 / 3 | 0 | Yes |

A separate `gemini-4-hydrogen` `LOW` vs `MEDIUM` latency comparison remains optional once free-tier daily quota resets (midnight PST / 13:30 IST).
