import { describe, expect, it } from "vitest";
import { Timestamp } from "firebase/firestore";
import { activeRoomCursor, isStale, roomIdPattern } from "../src/rooms/service";
import type { Room } from "../src/rooms/service";

describe("Sync room positions", () => {
  it("takes the slowest active viewer and drops stale cursors after exactly two hours", () => {
    const now = 8_000_000;
    const room: Room = { graphId: "graph", hostUid: "host", members: {
      host: { cursor: 90, touchedAt: Timestamp.fromMillis(now - 30) },
      slow: { cursor: 18, touchedAt: Timestamp.fromMillis(now - 7_200_000) },
      ghost: { cursor: 3, touchedAt: Timestamp.fromMillis(now - 7_200_001) },
      pending: { cursor: 45, touchedAt: null },
    } };
    expect(activeRoomCursor(room, now)).toBe(18);
    expect(activeRoomCursor(room, now + 1)).toBe(45);
    expect(isStale(room.members["ghost"]!, now)).toBe(true);
    expect(activeRoomCursor({ ...room, members: {} }, now)).toBeUndefined();
    expect(roomIdPattern.test("a".repeat(32))).toBe(true);
    expect(roomIdPattern.test("a/b")).toBe(false);
  });
});
