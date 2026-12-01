export interface DesktopMediaState {
  source: string;
  title: string;
  kind: "video" | "book" | "lecture";
  position?: number;
  duration?: number;
  paused?: boolean;
  pageNumber?: number;
  totalPages?: number;
  episodeTag?: string;
}

const fileExtRegex = /\.(?:mkv|mp4|mov|avi|webm|m4v|mp3|m4b|pdf|epub)$/i;
const releaseNoiseRegex = /\b(?:2160p|1080p|720p|480p|4k|uhd|hdr|bluray|bdrip|webrip|web-dl|x264|x265|hevc|aac|dts)\b.*$/i;
const episodeRegex = /\b(s(\d{1,2})e(\d{1,3}))\b/i;

export function cleanMediaFilename(raw: string): { title: string; episodeTag?: string } {
  let text = raw.trim().replace(fileExtRegex, "");
  text = text.replace(/\s*[-–—]\s*(?:vlc media player|iina|mpv|quicktime player|preview|books|adobe acrobat).*$/i, "");
  text = text.replace(/[._]+/g, " ").replace(/\s+/g, " ").trim();
  let episodeTag: string | undefined;
  const ep = episodeRegex.exec(text);
  if (ep) {
    episodeTag = `S${Number(ep[2])}E${Number(ep[3])}`;
    text = text.slice(0, ep.index).trim();
  }
  text = text.replace(releaseNoiseRegex, "").replace(/[[(]\s*[\])]/g, "").trim();
  return { title: text || raw.trim(), episodeTag };
}

export function parseVlcStatus(raw: unknown): DesktopMediaState | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const data = raw as {
    state?: string;
    time?: number;
    length?: number;
    information?: { category?: { meta?: { title?: string; filename?: string } } };
  };
  const meta = data.information?.category?.meta;
  const rawTitle = (meta?.title || meta?.filename || "").trim();
  if (!rawTitle || data.state === "stopped") return undefined;
  const { title, episodeTag } = cleanMediaFilename(rawTitle);
  const position = typeof data.time === "number" && Number.isFinite(data.time) ? Math.max(0, data.time) : undefined;
  const duration = typeof data.length === "number" && Number.isFinite(data.length) && data.length > 0 ? data.length : undefined;
  return {
    source: "VLC",
    title,
    kind: "video",
    position,
    duration,
    paused: data.state === "paused",
    episodeTag,
  };
}

export function parseMpvState(
  rawTitle: string,
  timePos: unknown,
  durationVal: unknown,
  paused: unknown,
): DesktopMediaState | undefined {
  if (!rawTitle.trim()) return undefined;
  const { title, episodeTag } = cleanMediaFilename(rawTitle);
  const position = typeof timePos === "number" && Number.isFinite(timePos) ? Math.max(0, timePos) : undefined;
  const duration = typeof durationVal === "number" && Number.isFinite(durationVal) && durationVal > 0 ? durationVal : undefined;
  return {
    source: "mpv",
    title,
    kind: "video",
    position,
    duration,
    paused: Boolean(paused),
    episodeTag,
  };
}

export function parseDesktopWindowTitle(app: string, windowTitle: string): DesktopMediaState | undefined {
  const cleaned = windowTitle.trim();
  if (!cleaned) return undefined;
  const isReader = /preview|books|kindle|acrobat|calibre|skim/i.test(app) || /\.(?:pdf|epub)\b/i.test(cleaned);
  const pageRatio = /\b(?:page|pg\.?|p\.?)\s+(\d{1,5})\s*(?:of|\/)\s*(\d{1,5})\b/i.exec(cleaned);
  const stripped = cleaned.replace(/\s*[—–-]\s*(?:page|pg\.?|p\.?)\s+\d+.*$/i, "").trim();
  const { title, episodeTag } = cleanMediaFilename(stripped);
  return {
    source: app.trim() || "Desktop",
    title,
    kind: isReader ? "book" : "video",
    pageNumber: pageRatio ? Number(pageRatio[1]) : undefined,
    totalPages: pageRatio ? Number(pageRatio[2]) : undefined,
    episodeTag,
  };
}
