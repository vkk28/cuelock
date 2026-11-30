# Gate 4 · Firestore and Auth emulators

Passed on November 30, 2026. Using Firestore emulator 1.22.0 and the workspace's rules and index configuration, all 17 tests passed in 2.95 seconds, including authenticated curated subcollection reads, owner-only writes, non-finite cursors, offline queued server timestamps, the room cap, removal-only host kicks, and atomic save and rollback for a new private graph and index.

Run `pnpm test:rules` with Java 21 or newer. This run used a temporary Firebase config pointing Firestore and Auth to ports 18080 and 19099 because Docker occupied port 8080. Both emulators started and shut down cleanly.
