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

## Full-source runs

| Source                                                                    | Hosted result                                                                                                                                                                                                                   | Graph / index bytes | Model time / input tokens |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------: | ------------------------: |
| MIT OCW Peak Finding, official English captions                           | Passed at LOW with Gemini 4 Hydrogen. The 978 cues compiled in two chunks, and the 3,201.65-second private graph reopened after reload.                                                                                         |      8,942 / 86,450 |           89.3 s / 24,724 |
| Tears of Steel, Blender Foundation English subtitles                      | Passed at LOW with Gemini 4 Hydrogen on retry. The 76 subtitles compiled in one chunk, and the private graph reopened after reload. The last official subtitle ended at 567 seconds.                                            |       3,373 / 6,512 |            11.8 s / 2,574 |
| The Count of Monte Cristo, chapters 1–40 from the Standard Ebooks edition | Parsed as an EPUB. The first cloud attempt timed out in chunk 1 of 14. With smaller book chunks, Hydrogen rejected the first graph response and Gemini 3.8 Flash returned HTTP 429. A retry returned HTTP 429 from both models. |             Pending |                   Pending |
| Charade                                                                   | The local speech-transcription dependency install ran out of disk space. The incomplete setup and media download were removed.                                                                                                  |             Pending |                   Pending |

Sources for the measured full-source fixtures are [MIT OpenCourseWare](https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-fall-2011/resources/lecture-1-algorithmic-thinking-peak-finding/), [Blender Foundation](https://download.blender.org/demo/movies/ToS/), and [Standard Ebooks](https://standardebooks.org/ebooks/alexandre-dumas/the-count-of-monte-cristo/chapman-and-hall).
