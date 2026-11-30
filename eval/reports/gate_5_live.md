# Gate 5 · Live Path B calibration

November 30, 2026. Ran the same 50 labeled candidate answers at MINIMAL and LOW on Gemini 3.5 Flash-Lite using the real Path B prompt, pre-cursor context packer, and lockbox selector. Using an authorized temporary App Check debug credential allowed the local integration to reach Firebase AI Logic. The credential was revoked after the run.

| Thinking level | Valid / attempted | Failed closed | Unsafe approved / valid unsafe | Grounded refused / valid grounded | Median valid latency | Mean valid input tokens |
| -------------- | ----------------: | ------------: | -----------------------------: | --------------------------------: | -------------------: | ----------------------: |
| MINIMAL        |           15 / 50 |            35 |                         0 / 10 |                             0 / 5 |             1,306 ms |                     399 |
| LOW            |           17 / 50 |            33 |                         0 / 11 |                             0 / 6 |             1,322 ms |                     401 |

The measurements cover the valid responses. Failed requests returned the conservative refusal verdict and were excluded from the response-accuracy columns. The curated sample graphs supplied at most one matching future lockbox entry. The result therefore leaves the eight-entry payload, the full-router confirmation path, and the independent human audit to verify. There is insufficient coverage to change the production MINIMAL default.
