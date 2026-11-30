import { collection, doc, onSnapshot, writeBatch } from "firebase/firestore";
import type { Firestore } from "firebase/firestore";
import { validateGraph, validateIndex } from "@cuelock/core";
import type { CursorIndex, LoreGraphV25 } from "@cuelock/core";

export function watchCatalog(db: Firestore, uid: string, publish: (graphs: LoreGraphV25[]) => void, fail: (message: string) => void) {
  const paths = [collection(db, "public_graphs"), collection(db, "users", uid, "graphs")];
  const groups: LoreGraphV25[][] = [[], []];
  const unsubscribers = paths.map((path, index) => onSnapshot(path, (snapshot) => {
    groups[index] = snapshot.docs.flatMap((source) => {
      try { return [validateGraph(source.data())]; } catch { return []; }
    });
    publish(groups.flat());
  }, () => fail("Could not load your Firebase library.")));
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}

export async function savePrivateGraph(db: Firestore, uid: string, graph: LoreGraphV25, index: CursorIndex) {
  const graphRef = doc(db, "users", uid, "graphs", graph.id);
  const batch = writeBatch(db);
  batch.set(graphRef, validateGraph(graph));
  batch.set(doc(graphRef, "indices", "cursor_v1"), validateIndex(index));
  await batch.commit();
}
