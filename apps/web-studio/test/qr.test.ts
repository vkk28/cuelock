import { describe, expect, it } from "vitest";
import { encodeQrMatrix } from "../src/handoff/qr";

describe("Offline local QR handoff encoder", () => {
  it("generates valid square matrices with finder patterns for deep links", () => {
    const matrix = encodeQrMatrix("https://cuelock-1369a.web.app/?graph=monte-cristo-pg&pos=26");
    expect(matrix).toBeDefined();
    expect(matrix!.length).toBe(33); // Version 4 (33x33) for 59-byte URL
    expect(matrix![0]!.length).toBe(33);
    // Top-left finder pattern center (3,3) is dark, separator (7,0) is light
    expect(matrix![3]![3]).toBe(true);
    expect(matrix![7]![0]).toBe(false);
    // Dark module at (size - 8, 8)
    expect(matrix![25]![8]).toBe(true);
  });

  it("supports up to Version 6 URLs and rejects oversized payloads safely", () => {
    expect(encodeQrMatrix("https://cuelock-1369a.web.app/?room=" + "a".repeat(32))?.length).toBe(33);
    expect(encodeQrMatrix("x".repeat(160))).toBeUndefined();
  });
});
