import type { Caption } from "@cuelock/core";

export interface VideoSnapshot {
  mode?: "video" | "reading";
  position: number;
  duration: number;
  paused: boolean;
  pausedSeconds?: number;
  protectedFrame: boolean;
  captions: Caption[];
  mediaKey: string;
  pageTitle?: string;
  mediaSessionTitle?: string;
  pageUrl?: string;
  visibleChapter?: number;
  pageNumber?: number;
  totalPages?: number;
  readingProgress?: number;
  readingExcerpt?: string;
  selectedText?: string;
  frame?: string;
}

export type VideoRequest = { type: "CUEL_LOCK_READ"; withFrame?: boolean };
export type ShieldRequest = { type: "CUEL_LOCK_SHIELD"; enabled: boolean; terms: string[]; boundaryLabel: string };
export type ShieldReply = { shieldedCount: number };
export type AttachRequest = { type: "CUEL_LOCK_ATTACH"; tabId: number };
export type PendingPromptMessage = { type: "CUEL_LOCK_PENDING_PROMPT"; prompt: string };
