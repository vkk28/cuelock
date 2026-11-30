import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import type { RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteField, disableNetwork, doc, enableNetwork, FieldPath, getDoc, getDocs, serverTimestamp, setDoc, Timestamp, updateDoc, writeBatch } from "firebase/firestore";

const enabled = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
const roomId = "f".repeat(32);
const graphId = "test";
const graph = { schemaVersion: "2.5.0", id: graphId, title: "Test", kind: "book", duration: 55,
  entities: [], identityMerges: [], relationships: [], beats: [], futureLockbox: [], benignRealWorldNames: [] };
const chapter = { kind: "CHAPTER_IDF_FINGERPRINTS", chapters: [] };
const hough = { kind: "HOUGH_PHONETIC_POSTINGS", postings: {}, idf: {}, fallbackWindows: [] };
const entry = (cursor: number) => ({ cursor, touchedAt: serverTimestamp() });
const room = (members = { host: entry(20) }) => ({ graphId, hostUid: "host", members, updatedAt: serverTimestamp() });

describe.skipIf(!enabled)("Firestore authorization", () => {
  let env: RulesTestEnvironment;
  const db = (uid = "host") => env.authenticatedContext(uid).firestore();
  const roomRef = (uid = "host") => doc(db(uid), "rooms", roomId);

  beforeAll(async () => {
    env = await initializeTestEnvironment({ projectId: "demo-cuelock", firestore: { rules: await readFile(new URL("../firestore.rules", import.meta.url), "utf8") } });
  });
  beforeEach(async () => env.clearFirestore());
  afterAll(async () => env.cleanup());

  it("requires authentication for both curated graph and index reads and rejects client writes", async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "public_graphs", graphId), graph);
      await setDoc(doc(context.firestore(), "public_graphs", graphId, "indices", "cursor_v1"), chapter);
    });
    for (const path of [["public_graphs", graphId], ["public_graphs", graphId, "indices", "cursor_v1"]]) {
      const joined = path.join("/");
      expect((await assertSucceeds(getDoc(doc(db(), joined)))).exists()).toBe(true);
      await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), joined)));
      await assertFails(setDoc(doc(db(), joined), graph));
    }
  });

  it("bounds the graph shape and isolates private data by owner", async () => {
    const ref = doc(db(), "users/host/graphs/test");
    await assertSucceeds(setDoc(ref, graph));
    await assertSucceeds(updateDoc(ref, { title: "Revised" }));
    await assertFails(updateDoc(ref, { entities: { invalid: 1 } }));
    await assertFails(updateDoc(ref, { entities: Array.from({ length: 121 }, () => "entity") }));
    await assertFails(getDoc(doc(db("guest"), ref.path)));
  });

  it("accepts both index kinds at cursor_v1 and requires the parent graph", async () => {
    const database = db();
    const ref = doc(database, "users/host/graphs/test/indices/cursor_v1");
    await assertFails(setDoc(ref, chapter));
    await assertSucceeds(setDoc(doc(database, "users/host/graphs/test"), graph));
    await assertSucceeds(setDoc(ref, chapter));
    await assertSucceeds(setDoc(ref, hough));
    await assertFails(setDoc(ref, { ...hough, arbitrary: 1 }));
    await assertFails(setDoc(doc(database, "users/host/graphs/test/indices/other"), chapter));
  });

  it("saves a new compiled graph and index in one owner-scoped batch", async () => {
    const database = db();
    const graphRef = doc(database, "users/host/graphs/test");
    const indexRef = doc(graphRef, "indices/cursor_v1");
    const invalid = writeBatch(database).set(graphRef, graph).set(indexRef, { ...chapter, arbitrary: 1 });
    await assertFails(invalid.commit());
    expect((await getDoc(graphRef)).exists()).toBe(false);
    expect((await getDoc(indexRef)).exists()).toBe(false);

    await assertSucceeds(writeBatch(database).set(graphRef, graph).set(indexRef, chapter).commit());
    expect((await getDoc(graphRef)).data()).toEqual(graph);
    expect((await getDoc(indexRef)).data()).toEqual(chapter);
    await assertFails(getDoc(doc(db("guest"), indexRef.path)));
  });

  it.each([0, 500, 1000000])("accepts cursor %s", async (cursor) => {
    await assertSucceeds(setDoc(doc(db(), "users/host/progress/test"), { cursor, updatedAt: serverTimestamp() }));
  });
  it.each([-1, 1000001, NaN, Infinity, -Infinity, "100"])("rejects cursor %s", async (cursor) => {
    await assertFails(setDoc(doc(db(), "users/host/progress/test"), { cursor, updatedAt: serverTimestamp() }));
  });

  it("enforces server time and required room fields", async () => {
    const ref = roomRef();
    const withoutGraph: Omit<ReturnType<typeof room>, "graphId"> = { hostUid: "host", members: { host: entry(20) }, updatedAt: serverTimestamp() };
    await assertFails(setDoc(ref, withoutGraph));
    await assertFails(setDoc(ref, { ...room(), graphId: "" }));
    await assertFails(setDoc(ref, { ...room(), extra: true }));
    await assertFails(setDoc(ref, { ...room(), updatedAt: new Date(0) }));
    await assertSucceeds(setDoc(ref, room()));
    await assertFails(updateDoc(ref, { graphId: "different", updatedAt: serverTimestamp() }));
  });

  it("allows only member self-update and self-leave", async () => {
    await assertSucceeds(setDoc(roomRef(), room()));
    const guest = roomRef("guest");
    await assertSucceeds(updateDoc(guest, new FieldPath("members", "guest"), entry(10), "updatedAt", serverTimestamp()));
    await assertFails(updateDoc(guest, new FieldPath("members", "host"), entry(1), "updatedAt", serverTimestamp()));
    await assertSucceeds(updateDoc(guest, new FieldPath("members", "guest"), deleteField(), "updatedAt", serverTimestamp()));
    await assertFails(getDocs(collection(db(), "rooms")));
  });

  it("rejects the 21st member and permits removal-only host kicks", async () => {
    await setDoc(roomRef(), room());
    await env.withSecurityRulesDisabled(async (context) => {
      const members = Object.fromEntries(["host", ...Array.from({ length: 19 }, (_, i) => "guest" + i)].map((uid) =>
        [uid, { cursor: 10, touchedAt: Timestamp.fromMillis(1) }]));
      await updateDoc(doc(context.firestore(), "rooms", roomId), { members });
    });
    await assertFails(updateDoc(roomRef("extra"), new FieldPath("members", "extra"), entry(10), "updatedAt", serverTimestamp()));
    await assertFails(updateDoc(roomRef(), new FieldPath("members", "guest0"), entry(15), "updatedAt", serverTimestamp()));
    await assertSucceeds(updateDoc(roomRef(), new FieldPath("members", "guest0"), deleteField(), "updatedAt", serverTimestamp()));
  });

  it("resolves an offline queued room write using server timestamps on reconnect", async () => {
    const host = db();
    const ref = doc(host, "rooms", roomId);
    await disableNetwork(host);
    const pending = setDoc(ref, room());
    await enableNetwork(host);
    await assertSucceeds(pending);
    const snapshot = await getDoc(ref);
    expect(snapshot.get("updatedAt")).toBeInstanceOf(Timestamp);
  });
});
