import { execFile } from "node:child_process";
import http from "node:http";
import net from "node:net";
import { promisify } from "node:util";
import { cleanMediaFilename, parseDesktopWindowTitle, parseMpvState, parseVlcStatus } from "./parsers";
import type { DesktopMediaState } from "./parsers";

const execFileAsync = promisify(execFile);
const PORT = Number(process.env.CUELOCK_BRIDGE_PORT || 47291);
const VLC_URL = process.env.VLC_HTTP_URL || "http://127.0.0.1:8080/requests/status.json";
const VLC_PASSWORD = process.env.VLC_PASSWORD || "";
const MPV_SOCKET = process.env.MPV_SOCKET || "/tmp/mpvsocket";

function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return true;
  return origin === "https://cuelock-1369a.web.app" ||
    /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin) ||
    origin.startsWith("chrome-extension://");
}

async function pollVlcHttp(): Promise<DesktopMediaState | undefined> {
  try {
    const auth = Buffer.from(":" + VLC_PASSWORD).toString("base64");
    const res = await fetch(VLC_URL, {
      headers: { Authorization: "Basic " + auth },
      signal: AbortSignal.timeout(400),
    });
    if (!res.ok) return undefined;
    return parseVlcStatus(await res.json());
  } catch { return undefined; }
}

async function queryMpvProperty(socketPath: string, property: string): Promise<unknown> {
  return new Promise((resolve) => {
    const client = net.createConnection(socketPath);
    let buffer = "";
    const timer = setTimeout(() => { client.destroy(); resolve(undefined); }, 300);
    client.on("connect", () => {
      client.write(JSON.stringify({ command: ["get_property", property] }) + "\n");
    });
    client.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      const line = buffer.split("\n")[0];
      if (!line) return;
      clearTimeout(timer);
      client.destroy();
      try { resolve((JSON.parse(line) as { data?: unknown }).data); }
      catch { resolve(undefined); }
    });
    client.on("error", () => { clearTimeout(timer); resolve(undefined); });
  });
}

async function pollMpvIpc(): Promise<DesktopMediaState | undefined> {
  const title = await queryMpvProperty(MPV_SOCKET, "media-title");
  if (typeof title !== "string" || !title.trim()) return undefined;
  const [timePos, duration, paused] = await Promise.all([
    queryMpvProperty(MPV_SOCKET, "time-pos"),
    queryMpvProperty(MPV_SOCKET, "duration"),
    queryMpvProperty(MPV_SOCKET, "pause"),
  ]);
  return parseMpvState(title, timePos, duration, paused);
}

async function pollMacApps(): Promise<DesktopMediaState | undefined> {
  if (process.platform !== "darwin") return undefined;
  const script = `
    if application "VLC" is running then
      tell application "VLC"
        if (count of documents) > 0 or playing then
          set t to name of current item
          set p to current time
          set d to duration of current item
          set isPlaying to playing
          return "VLC|" & t & "|" & p & "|" & d & "|" & isPlaying
        end if
      end tell
    end if
    if application "QuickTime Player" is running then
      tell application "QuickTime Player"
        if (count of documents) > 0 then
          set doc to front document
          return "QuickTime|" & (name of doc) & "|" & (current time of doc) & "|" & (duration of doc) & "|" & (playing of doc)
        end if
      end tell
    end if
    if application "Preview" is running then
      tell application "Preview"
        if (count of windows) > 0 then
          return "Preview|" & (name of front window) & "|||"
        end if
      end tell
    end if
    return ""
  `;
  try {
    const { stdout } = await execFileAsync("osascript", ["-e", script], { timeout: 650 });
    const line = stdout.trim();
    if (!line) return undefined;
    const [app, rawTitle, rawPos, rawDur, rawPlaying] = line.split("|");
    if (!app || !rawTitle) return undefined;
    if (app === "Preview") return parseDesktopWindowTitle("Preview", rawTitle);
    const { title, episodeTag } = cleanMediaFilename(rawTitle);
    const pos = Number(rawPos);
    const dur = Number(rawDur);
    return {
      source: app,
      title,
      kind: "video",
      position: Number.isFinite(pos) ? Math.max(0, pos) : undefined,
      duration: Number.isFinite(dur) && dur > 0 ? dur : undefined,
      paused: rawPlaying !== "true",
      episodeTag,
    };
  } catch { return undefined; }
}

async function detectActiveMedia(): Promise<DesktopMediaState | null> {
  return (await pollVlcHttp()) ?? (await pollMpvIpc()) ?? (await pollMacApps()) ?? null;
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (!isAllowedOrigin(origin)) {
    res.writeHead(403, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Origin not allowed" }));
    return;
  }
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    ...(origin ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" } : {}),
  };
  if (req.method === "OPTIONS") {
    res.writeHead(204, { ...headers, "Access-Control-Allow-Methods": "GET, OPTIONS" });
    res.end();
    return;
  }
  if (req.url === "/status" || req.url === "/") {
    const media = await detectActiveMedia();
    res.writeHead(200, headers);
    res.end(JSON.stringify({ ok: true, bridge: "cuelock-desktop-bridge", media }));
    return;
  }
  res.writeHead(404, headers);
  res.end(JSON.stringify({ error: "Not found" }));
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`CueLock Desktop Bridge listening on http://127.0.0.1:${PORT}/status`);
  console.log("Supports: VLC (HTTP or macOS AppleScript), mpv JSON IPC, QuickTime, and Preview.");
});
