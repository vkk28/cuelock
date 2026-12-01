import type { Caption } from "@cuelock/core";
import type { ShieldReply, ShieldRequest, VideoRequest, VideoSnapshot } from "./messages";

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
  ".atvwebplayersdk-title-text", "[data-testid='video-title']", ".rc-VideoMiniTitle",
  "[data-purpose='course-header-title']", "main h1", "article h1", "h1",
];

function mediaSessionTitle(): string | undefined {
  try {
    const meta = navigator.mediaSession?.metadata;
    if (!meta) return undefined;
    const parts = [meta.title, meta.album].map((value) => value?.replace(/\s+/g, " ").trim()).filter(Boolean);
    return parts.length ? parts.join(" · ").slice(0, 220) : undefined;
  } catch { return undefined; }
}

function pageTitle(): string {
  for (const selector of titleSelectors) {
    const text = document.querySelector(selector)?.textContent?.replace(/\s+/g, " ").trim();
    if (text && text.length >= 3 && text.length <= 200) return text;
  }
  const og = document.querySelector('meta[property="og:title"]')?.getAttribute("content")?.trim();
  return (og || document.title || "").replace(/\s+/g, " ").trim().slice(0, 220);
}

function selectedSnippet(): string | undefined {
  try {
    const text = window.getSelection()?.toString().replace(/\s+/g, " ").trim() ?? "";
    return text.length >= 2 && text.length <= 72 ? text : undefined;
  } catch { return undefined; }
}

function detectPageProgress(): { pageNumber?: number; totalPages?: number; readingProgress?: number } {
  // 1. Check URL fragment like #page=212 (PDF links and web readers)
  const hashPage = /(?:^|[#&?])page=(\d{1,5})\b/i.exec(location.hash + "&" + location.search);
  let pageNumber = hashPage ? Number(hashPage[1]) : undefined;
  let totalPages: number | undefined;

  // 2. Check Kindle Cloud Reader / Play Books / web-reader footer status text
  const footerSelectors = [
    "[id*='page']", "[class*='page-number']", "[class*='location']", "[class*='progress']",
    "[role='status']", "footer",
  ];
  for (const el of document.querySelectorAll(footerSelectors.join(","))) {
    if (!(el instanceof HTMLElement) || el.offsetParent === null) continue;
    const text = el.textContent?.replace(/\s+/g, " ").trim() ?? "";
    if (!text || text.length > 140) continue;
    const ratio = /\b(?:page|pg\.?|loc\.?|location)\s+(\d{1,5})\s*(?:of|\/)\s*(\d{1,5})\b/i.exec(text);
    if (ratio) {
      pageNumber = Number(ratio[1]);
      totalPages = Number(ratio[2]);
      break;
    }
  }

  // 3. Scroll progress ratio for long web book pages (e.g., Project Gutenberg)
  const scrollable = document.documentElement.scrollHeight - window.innerHeight;
  const readingProgress = scrollable > 600
    ? Math.max(0, Math.min(1, window.scrollY / scrollable))
    : undefined;

  return { pageNumber, totalPages, readingProgress };
}

function detectReadingState(): { chapter?: number; excerpt: string; pageNumber?: number; totalPages?: number; readingProgress?: number } {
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
  return { chapter, excerpt, ...detectPageProgress() };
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

function formatClock(seconds: number): string {
  const whole = Math.floor(Math.max(0, seconds));
  const hrs = Math.floor(whole / 3600);
  const mins = Math.floor(whole / 60) % 60;
  return (hrs ? `${hrs}:${String(mins).padStart(2, "0")}` : String(mins)) + `:${String(whole % 60).padStart(2, "0")}`;
}

function createPausePill() {
  let host: HTMLDivElement | undefined;
  let textEl: HTMLSpanElement | undefined;
  let dismissedAt = 0;

  function ensure() {
    if (host && host.isConnected) return;
    host = document.createElement("div");
    host.style.cssText = "position:fixed;right:18px;bottom:18px;z-index:2147483646;pointer-events:auto;";
    const shadow = host.attachShadow({ mode: "closed" });
    const style = document.createElement("style");
    style.textContent = `
      .pill{display:flex;align-items:center;gap:8px;padding:8px 12px;border-radius:999px;background:#fbfaf7;
      border:1px solid #d4ccbe;box-shadow:0 8px 24px -10px rgba(28,27,24,.28);color:#1c1b18;
      font:500 12.5px/1.2 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;}
      .dot{width:7px;height:7px;border-radius:50%;background:#4451c4;flex-shrink:0;}
      .kbd{padding:2px 6px;border-radius:6px;background:#eef0fb;color:#303b9a;font:600 11px/1 ui-monospace,monospace;}
      button{border:0;background:transparent;color:#787267;cursor:pointer;font-size:14px;padding:0 2px;line-height:1;}
      button:hover{color:#1c1b18;}
    `;
    const pill = document.createElement("div");
    pill.className = "pill";
    const dot = document.createElement("span");
    dot.className = "dot";
    textEl = document.createElement("span");
    const kbd = document.createElement("span");
    kbd.className = "kbd";
    kbd.textContent = "Alt+Shift+C";
    const close = document.createElement("button");
    close.type = "button";
    close.setAttribute("aria-label", "Dismiss CueLock hint");
    close.textContent = "×";
    close.onclick = () => { dismissedAt = Date.now(); hide(); };
    pill.append(dot, textEl, kbd, close);
    shadow.append(style, pill);
    document.documentElement.append(host);
  }

  function show(label: string) {
    if (Date.now() - dismissedAt < 120_000) return;
    ensure();
    if (textEl) textEl.textContent = label;
    if (host) host.style.display = "block";
  }

  function hide() {
    if (host) host.style.display = "none";
  }

  return { show, hide };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function ensureShieldStyle() {
  if (document.getElementById("cuelock-shield-style")) return;
  const style = document.createElement("style");
  style.id = "cuelock-shield-style";
  style.textContent = `
    .cuelock-shield{background:#fbf0df;border:1px solid #edd4aa;border-radius:4px;padding:0 3px;cursor:pointer;transition:filter .18s ease,background .18s ease;}
    .cuelock-shield:not(.cuelock-revealed){filter:blur(5px);user-select:none;}
    .cuelock-shield.cuelock-revealed{background:#e6f3ec;border-color:#c2e0cf;}
  `;
  document.head?.append(style);
}

function clearSpoilerShield() {
  for (const el of document.querySelectorAll("span[data-cuelock-shield='1']")) {
    const parent = el.parentNode;
    if (!parent) continue;
    parent.replaceChild(document.createTextNode(el.textContent ?? ""), el);
    parent.normalize();
  }
}

function applySpoilerShield(terms: string[], boundaryLabel: string): number {
  clearSpoilerShield();
  const valid = terms.map((term) => term.trim()).filter((term) => term.length >= 4);
  if (!valid.length || !document.body) return 0;
  ensureShieldStyle();
  const pattern = new RegExp(`\\b(${valid.map(escapeRegex).join("|")})\\b`, "gi");
  const blockedTags = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SELECT", "CODE", "PRE", "SVG"]);
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const targets: Text[] = [];
  let node: Node | null;
  while ((node = walker.nextNode())) {
    const parent = node.parentElement;
    if (!parent || blockedTags.has(parent.tagName) || parent.isContentEditable || parent.dataset.cuelockShield === "1") continue;
    if (node.nodeValue && pattern.test(node.nodeValue)) targets.push(node as Text);
    pattern.lastIndex = 0;
  }
  let count = 0;
  for (const textNode of targets.slice(0, 400)) {
    const value = textNode.nodeValue ?? "";
    pattern.lastIndex = 0;
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    const frag = document.createDocumentFragment();
    while ((match = pattern.exec(value)) !== null) {
      if (match.index > lastIndex) frag.append(document.createTextNode(value.slice(lastIndex, match.index)));
      const span = document.createElement("span");
      span.className = "cuelock-shield";
      span.dataset.cuelockShield = "1";
      span.title = `Spoiler hidden by CueLock (after ${boundaryLabel}) — click to reveal`;
      span.textContent = match[0];
      span.onclick = (event) => { event.stopPropagation(); span.classList.toggle("cuelock-revealed"); };
      frag.append(span);
      count += 1;
      lastIndex = match.index + match[0].length;
    }
    if (lastIndex < value.length) frag.append(document.createTextNode(value.slice(lastIndex)));
    textNode.parentNode?.replaceChild(frag, textNode);
  }
  return count;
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
  let pausedSince: number | undefined;
  const pill = createPausePill();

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
    pausedSince = undefined;
    protectedFrame = Boolean(video?.mediaKeys);
    pill.hide();
    if (!video) return;
    const current = video;
    const onPause = () => {
      protectedFrame = probeFrame(current).protectedFrame;
      capture();
      if (current.paused) {
        if (pausedSince === undefined) pausedSince = Date.now();
        if (current.currentTime > 5) pill.show(`CueLock · Paused at ${formatClock(current.currentTime)}`);
      }
    };
    const onPlay = () => { pausedSince = undefined; pill.hide(); };
    const onTime = () => {
      const now = performance.now();
      if (now - lastTick < 400) return;
      lastTick = now;
      capture();
    };
    current.addEventListener("pause", onPause);
    current.addEventListener("play", onPlay);
    current.addEventListener("seeked", onPause);
    current.addEventListener("timeupdate", onTime);
    cleanup = () => {
      current.removeEventListener("pause", onPause);
      current.removeEventListener("play", onPlay);
      current.removeEventListener("seeked", onPause);
      current.removeEventListener("timeupdate", onTime);
    };
    if (current.paused) onPause();
  }

  chrome.runtime.onMessage.addListener((message: VideoRequest | ShieldRequest, _sender, reply: (value: VideoSnapshot | ShieldReply | null) => void) => {
    if (message.type === "CUEL_LOCK_SHIELD") {
      if (!message.enabled) {
        clearSpoilerShield();
        reply({ shieldedCount: 0 });
      } else {
        reply({ shieldedCount: applySpoilerShield(message.terms, message.boundaryLabel) });
      }
      return false;
    }
    if (message.type !== "CUEL_LOCK_READ") return false;
    refresh();
    const title = pageTitle();
    const msTitle = mediaSessionTitle();
    const selection = selectedSnippet();
    if (!video) {
      const reading = detectReadingState();
      if (reading.chapter === undefined && !reading.excerpt && !title && reading.pageNumber === undefined) {
        reply(null);
        return false;
      }
      reply({
        mode: "reading",
        position: reading.chapter ?? reading.pageNumber ?? 0,
        duration: 0,
        paused: true,
        protectedFrame: false,
        captions: [],
        mediaKey: "read|" + location.origin + location.pathname,
        pageTitle: title,
        mediaSessionTitle: msTitle,
        pageUrl: location.href,
        visibleChapter: reading.chapter,
        pageNumber: reading.pageNumber,
        totalPages: reading.totalPages,
        readingProgress: reading.readingProgress,
        readingExcerpt: reading.excerpt,
        selectedText: selection,
      });
      return false;
    }
    capture();
    const frame = message.withFrame && video.paused && !protectedFrame ? probeFrame(video, true).frame : undefined;
    const pausedSeconds = video.paused && pausedSince ? Math.floor((Date.now() - pausedSince) / 1000) : 0;
    reply({
      mode: "video",
      position: video.currentTime,
      duration: Number.isFinite(video.duration) ? video.duration : 0,
      paused: video.paused,
      pausedSeconds,
      protectedFrame: protectedFrame || Boolean(video.mediaKeys),
      captions,
      mediaKey,
      pageTitle: title,
      mediaSessionTitle: msTitle,
      pageUrl: location.href,
      selectedText: selection,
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
