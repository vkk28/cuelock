import { deleteField, doc, FieldPath, getDoc, onSnapshot, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import type { Firestore, Timestamp } from "firebase/firestore";

const MAX_AGE = 2 * 60 * 60 * 1000;
export interface RoomMember { cursor: number; touchedAt: Timestamp | null }
export interface Room { graphId: string; hostUid: string; members: Record<string, RoomMember> }
export const roomIdPattern = /^[a-f0-9]{32}$/;

export function activeRoomCursor(room: Room, now: number): number | undefined {
  const active = Object.values(room.members).filter((member) =>
    Number.isFinite(member.cursor) && (!member.touchedAt || now - member.touchedAt.toMillis() <= MAX_AGE),
  );
  return active.length ? Math.min(...active.map((member) => member.cursor)) : undefined;
}

export const isStale = (member: RoomMember, now: number) =>
  Boolean(member.touchedAt && now - member.touchedAt.toMillis() > MAX_AGE);

export async function createRoom(db: Firestore, uid: string, graphId: string, cursor: number) {
  const id = crypto.randomUUID().replaceAll("-", "");
  await setDoc(doc(db, "rooms", id), {
    graphId, hostUid: uid, members: { [uid]: { cursor, touchedAt: serverTimestamp() } }, updatedAt: serverTimestamp(),
  });
  return id;
}

export async function lookupRoom(db: Firestore, id: string) {
  if (!roomIdPattern.test(id)) throw new Error("Enter a valid room code.");
  const snapshot = await getDoc(doc(db, "rooms", id));
  if (!snapshot.exists()) throw new Error("That room could not be found.");
  return snapshot.data() as Room;
}

export function watchRoom(db: Firestore, id: string, update: (room?: Room) => void, error: () => void) {
  return onSnapshot(doc(db, "rooms", id), (snapshot) => update(snapshot.data({ serverTimestamps: "estimate" }) as Room | undefined), error);
}

export function updateCursor(db: Firestore, id: string, uid: string, cursor: number) {
  return updateDoc(doc(db, "rooms", id), new FieldPath("members", uid), { cursor, touchedAt: serverTimestamp() }, "updatedAt", serverTimestamp());
}

export function removeMember(db: Firestore, id: string, uid: string) {
  return updateDoc(doc(db, "rooms", id), new FieldPath("members", uid), deleteField(), "updatedAt", serverTimestamp());
}
