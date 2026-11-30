import type { Caption } from "@cuelock/core";

export interface VideoSnapshot {
  position: number;
  duration: number;
  paused: boolean;
  protectedFrame: boolean;
  captions: Caption[];
  mediaKey: string;
  frame?: string;
}

export type VideoRequest = { type: "CUEL_LOCK_READ"; withFrame?: boolean };
export type AttachRequest = { type: "CUEL_LOCK_ATTACH"; tabId: number };
