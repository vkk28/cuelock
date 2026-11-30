# Gate 4 · Hosted Firebase verification

Verified November 30, 2026 on the personal Firebase Spark project. [Live Web Studio](https://cuelock-1369a.web.app)

- Firebase Hosting published the production bundle. Firestore rules and indexes were released, and the curated graphs and cursor indices were seeded.
- Anonymous Firebase Authentication was enabled. A Chrome recap returned an IN_CLOUD response from Gemini 3.5 Flash-Lite through the production App Check configuration. First token was 8,893 ms, total time was 8,909 ms, and the tab reported zero console errors for the smoke test.
- Two browser tabs on the Hosting aliases joined the same room with separate anonymous sessions. When the guest moved to 0:00, the host at 1:30 showed an effective reveal boundary of 0:00. Both test sessions left the room.
- A standalone readback confirmed Remote Config version 1. The deployed compiler uses Gemini 4 Hydrogen with Gemini 3.8 Flash as fallback, MEDIUM thinking, and a 16,384-token output ceiling. The adjudicator uses Gemini 3.5 Flash-Lite with MINIMAL thinking.
- A Hosting-only release deployed the compiler fix. The hosted synthetic fixture generated a private graph and index with Gemini 4 Hydrogen, and the graph reloaded from Firestore. [Compiler verification](gate_3.md)
- A later comparison exposed a Firestore SDK assertion during shared query cleanup across tabs. Studio now uses single-tab IndexedDB persistence, with Firebase's memory fallback for other tabs. After the Hosting update, a newly compiled private graph appeared in three Chrome tabs with no recurrence of the assertion during the check.

The [emulator report](gate_4_rules.md) records 17 passing Firestore authorization and validation tests.
