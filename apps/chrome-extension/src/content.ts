import type { Caption } from "@cuelock/core";
import type { VideoRequest, VideoSnapshot } from "./messages";

const romanValues: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 };

function detectHeadingChapter(text: string): number | undefined {
  let matched: number | undefined;
  for (const hit of text.matchAll(/\b(?:chapter|ch\.?)\s+(\d{1,3}|[ivxlc]{1,8})\b/gi)) {
    const raw = hit[1] ?? "";
    let value: number | undefined;
    if (/^\d+$/.test(raw)) value = Number(raw);
    else if (/^[ivxlc]+$/i.test(raw)) {
      const upper = raw.toUpperCase();
      let total = 0;
      let prev = 0;
      for (let i = upper.length - 1; i >= 0; i--) {
        const cur = romanValues[upper[i]!] ?? 0;
        total += cur < prev ? -cur : cur;
        prev = cur;
      }
      if (total >= 1 && total <= 399) value = total;
    }
    if (value !== undefined && value >= 1 && value <= 999) matched = value;
  }
  return matched;
}

const captionSelectors = [
  ".ytp-caption-segment", "[data-uia='player-subtitle-text']", ".player-timedtext-text-container",
  ".atvwebplayersdk-captions-text", "[data-testid='subtitle-text']", ".vjs-text-track-cue",
  ".shaka-text-container span", "[class*='captions-container'] span", "[class*='subtitle'] [aria-live]",
];

const titleSelectors = [
  "ytd-watch-metadata h1", "h1.ytd-watch-metadata", "[data-uia='video-title']",
  ".atvwebplayersdk-title-text", "main h1", "article h1", "h1",
];

function pageTitle(): string {
  for (const selector of titleSelectors) {
    const text = document.querySelector(selector)?.textContent?.replace(/\s+/g, " ").trim();
    if (text && text.length >= 3 && text.length <= 200) return text;
  }
  const og = document.querySelector('meta[property="og:title"]')?.getAttribute("content")?.trim();
  return (og || document.title || "").replace(/\s+/g, " ").trim().slice(0, 220);
}

function detectReadingState(): { chapter?: number; excerpt: string } {
  const viewTop = window.scrollY;
  const viewBottom = viewTop + window.innerHeight;
  const headings = [...document.querySelectorAll("h1, h2, h3, h4, [role='heading']")]
    .filter((el): el is HTMLElement => el instanceof HTMLElement && el.offsetParent !== null)
    .map((el) => ({ text: el.textContent?.replace(/\s+/g, " ").trim() ?? "", top: el.getBoundingClientRect().top + viewTop }))
    .filter((item) => item.text.length > 0 && item.top <= viewBottom);

  let chapter: number | undefined;
  for (const item of headings) {
    const found = detectHeadingChapter(item.text);
    if (found !== undefined) chapter = found;
  }

  const visibleParagraphs = [...document.querySelectorAll("p, blockquote, [role='paragraph']")]
    .filter((el): el is HTMLElement => {
      if (!(el instanceof HTMLElement) || el.offsetParent === null) return false;
      const rect = el.getBoundingClientRect();
      return rect.bottom > 0 && rect.top < window.innerHeight;
    })
    .map((el) => el.textContent?.replace(/\s+/g, " ").trim() ?? "")
    .filter((text) => text.length >= 25);

  const excerpt = visibleParagraphs.join(" ").slice(0, 800);
  if (chapter === undefined && excerpt) chapter = detectHeadingChapter(excerpt);
  return { chapter, excerpt };
}

function mainVideo(): HTMLVideoElement | undefined {
  return [...document.querySelectorAll("video")]
    .filter((video) => video.readyState > 0 && Number.isFinite(video.currentTime))
    .sort((a, b) => Number(a.paused) - Number(b.paused) || b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0];
}

export function probeFrame(video: HTMLVideoElement, withFrame = false): { protectedFrame: boolean; frame?: string } {
  if (video.mediaKeys || !video.videoWidth || !video.videoHeight) return { protectedFrame: true };
  try {
    const probe = document.createElement("canvas");
    probe.width = probe.height = 16;
    const context = probe.getContext("2d", { willReadFrequently: true });
    if (!context) return { protectedFrame: true };
    context.drawImage(video, 0, 0, 16, 16);
    const pixels = context.getImageData(0, 0, 16, 16).data;
    let luminance = 0;
    for (let index = 0; index < pixels.length; index += 4) {
      luminance += 0.2126 * (pixels[index] ?? 0) + 0.7152 * (pixels[index + 1] ?? 0) + 0.0722 * (pixels[index + 2] ?? 0);
    }
    if (luminance / 256 < 3) return { protectedFrame: true };
    if (!withFrame) return { protectedFrame: false };
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 512;
    const side = Math.min(video.videoWidth, video.videoHeight);
    canvas.getContext("2d")?.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, 512, 512);
    return { protectedFrame: false, frame: canvas.toDataURL("image/jpeg", 0.72) };
  } catch { return { protectedFrame: true }; }
}

function install() {
  let video: HTMLVideoElement | undefined;
  let cleanup: (() => void) | undefined;
  let protectedFrame = false;
  let captions: Caption[] = [];
  let lastCaption = "";
  let mediaKey = "";
  let lastTick = -Infinity;
  let lastPosition = 0;

  function capture() {
    if (!video) return;
    const rawNative = [...video.textTracks].flatMap((track) =>
      Array.from(track.activeCues ?? []).map((cue) => "text" in cue ? String(cue.text) : ""),
    );
    const source = rawNative.length ? rawNative : [...document.querySelectorAll(captionSelectors.join(","))]
      .filter((element) => element instanceof HTMLElement && element.offsetParent !== null).map((element) => element.textContent ?? "");
    const text = [...new Set(source)].join(" ").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, 600);
    const position = video.currentTime;
    if (position < lastPosition - 1 || position > lastPosition + 8) { captions = []; lastCaption = ""; }
    lastPosition = position;
    if (text && text !== lastCaption) captions.push({ text, position });
    lastCaption = text;
    captions = captions.filter((item) => item.position >= position - 60 && item.position <= position).slice(-180);
  }

  function refresh() {
    const selected = mainVideo();
    const key = location.origin + location.pathname + location.search + "|" + (selected?.currentSrc ?? "");
    if (selected === video && key === mediaKey) return;
    cleanup?.();
    video = selected;
    mediaKey = key;
    captions = [];
    lastCaption = "";
    protectedFrame = Boolean(video?.mediaKeys);
    if (!video) return;
    const current = video;
    const pause = () => { protectedFrame = probeFrame(current).protectedFrame; capture(); };
    const time = () => {
      const now = performance.now();
      if (now - lastTick < 400) return;
      lastTick = now;
      capture();
    };
    current.addEventListener("pause", pause);
    current.addEventListener("seeked", pause);
    current.addEventListener("timeupdate", time);
    cleanup = () => {
      current.removeEventListener("pause", pause);
      current.removeEventListener("seeked", pause);
      current.removeEventListener("timeupdate", time);
    };
    if (current.paused) pause();
  }

  chrome.runtime.onMessage.addListener((message: VideoRequest, _sender, reply: (value: VideoSnapshot | null) => void) => {
    if (message.type !== "CUEL_LOCK_READ") return false;
    refresh();
    const title = pageTitle();
    if (!video) {
      const reading = detectReadingState();
      if (reading.chapter === undefined && !reading.excerpt && !title) {
        reply(null);
        return false;
      }
      reply({
        mode: "reading",
        position: reading.chapter ?? 0,
        duration: 0,
        paused: true,
        protectedFrame: false,
        captions: [],
        mediaKey: "read|" + location.origin + location.pathname,
        pageTitle: title,
        pageUrl: location.href,
        visibleChapter: reading.chapter,
        readingExcerpt: reading.excerpt,
      });
      return false;
    }
    capture();
    const frame = message.withFrame && video.paused && !protectedFrame ? probeFrame(video, true).frame : undefined;
    reply({
      mode: "video",
      position: video.currentTime,
      duration: Number.isFinite(video.duration) ? video.duration : 0,
      paused: video.paused,
      protectedFrame: protectedFrame || Boolean(video.mediaKeys),
      captions,
      mediaKey,
      pageTitle: title,
      pageUrl: location.href,
      frame,
    });
    return false;
  });
  refresh();
}

const contentScope = globalThis as typeof globalThis & { cueLockContent?: boolean };
if (!contentScope.cueLockContent) {
  contentScope.cueLockContent = true;
  install();
}
