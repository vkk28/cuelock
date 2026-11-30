import { Activity, BookOpen, CirclePause, Clapperboard, LockKeyhole, Network, Settings2, ShieldCheck, Sparkles } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { showcaseGraphs, showcaseMetadata, temporalSlice } from "@cuelock/core";
import type { LoreGraphV25 } from "@cuelock/core";
import { createAdjudicator, createRouter, defaultConfig, ModelManager, RollingMemory } from "@cuelock/hybrid-web";
import { AskPanel, Brand, CastCards, CursorControl, formatPosition, LoreMap, NanoButton } from "@cuelock/ui";
import type { VideoSnapshot } from "../messages";
import type { bootstrapSidePanel } from "./firebaseInit";
import { estimateOffset, newCaptions, panelMode, resolveTabMatch } from "./session";

type Session = Awaited<ReturnType<typeof bootstrapSidePanel>>;
const defaultGraph = showcaseGraphs[0]!;
const startAt = (graph: LoreGraphV25) => showcaseMetadata[graph.id]?.initialCursor ?? 0;

function panelSuggestions(graph?: LoreGraphV25, cursor = 0): string[] {
  if (!graph) return ["Recap the last few minutes", "Who was just mentioned?", "What are they talking about?"];
  if (graph.id === "monte-cristo-pg") {
    if (cursor < 26) return ["Recap what happened so far", "Who is Edmond Dantès?", "Who is Abbé Faria?"];
    return ["Recap what happened so far", "Who is Abbé Busoni?", "Is Abbé Busoni secretly Edmond Dantès?"];
  }
  if (graph.id === "mit-ocw-lecture-cc") return ["What is a one-dimensional peak?", "How does linear scan work?"];
  return ["Recap what happened so far", "Who is in the current scene?", "What do we know so far?"];
}

export function SidePanel({ session }: { session: Session }) {
  const [graphs, setGraphs] = useState<LoreGraphV25[]>([]);
  const [graphId, setGraphId] = useState(defaultGraph.id);
  const [personalCursor, setPersonalCursor] = useState(startAt(defaultGraph));
  const [snapshot, setSnapshot] = useState<VideoSnapshot>();
  const [sync, setSync] = useState(true);
  const [adjustment, setAdjustment] = useState(0);
  const [automatic, setAutomatic] = useState(0);
  const [autoBadge, setAutoBadge] = useState("");
  const [captionCount, setCaptionCount] = useState(0);
  const [config, setConfig] = useState(defaultConfig);
  const [online, setOnline] = useState(navigator.onLine);
  const [inspect, setInspect] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [forceDeviceOnly, setForceDeviceOnly] = useState(false);
  const [settings, setSettings] = useState(false);
  const [privateDrm, setPrivateDrm] = useState(session.keepDrmOnDevice);
  const [token, setToken] = useState("");
  const [status, setStatus] = useState("");
  const [videoStatus, setVideoStatus] = useState("Looking for video or book…");
  const [queuedPrompt, setQueuedPrompt] = useState<{ id: number; text: string }>();
  const memory = useRef(new RollingMemory());
  const seen = useRef(new Set<string>());
  const manualChoice = useRef(false);
  const promptCounter = useRef(0);
  const last = useRef<{ mediaKey: string; position: number } | undefined>(undefined);

  const catalog = useMemo(
    () => [...new Map([...showcaseGraphs, ...graphs].map((item) => [item.id, item])).values()],
    [graphs],
  );
  const graph = catalog.find((item) => item.id === graphId);
  const isReadingSnap = snapshot?.mode === "reading";
  const isVideoSnap = Boolean(snapshot && !isReadingSnap);
  const followingVideo = Boolean(isVideoSnap && sync && graph?.kind !== "book");
  const followingBook = Boolean(isReadingSnap && sync && graph?.kind === "book" && snapshot?.visibleChapter !== undefined);

  const position = followingVideo
    ? (snapshot?.position ?? personalCursor)
    : followingBook
      ? (snapshot?.visibleChapter ?? personalCursor)
      : personalCursor;

  const mode = panelMode(session.cloud, online, Boolean(snapshot?.protectedFrame), privateDrm, forceDeviceOnly);
  const { cloudFallbackModel, maxOutputTokens } = config;
  const manager = useMemo(() => new ModelManager(session.ai, { cloudFallbackModel, maxOutputTokens }, session.cloud), [session, cloudFallbackModel, maxOutputTokens]);
  const review = useMemo(() => session.cloud ? createAdjudicator(session.ai, config) : undefined, [session, config]);
  const router = useMemo(() => createRouter(manager, review, config), [manager, review, config]);

  const syncOffset = followingVideo ? automatic + adjustment : 0;
  const adjusted = position + syncOffset;
  const effective = Math.max(0, graph ? Math.min(graph.duration, adjusted) : adjusted);
  const slice = useMemo(() => graph ? temporalSlice(graph, effective) : undefined, [graph, effective]);

  useEffect(() => {
    let running = true;
    void session.config.then((value) => { if (running) setConfig(value); }, () => undefined);
    void session.graphs.then((value) => { if (running) setGraphs(value); }, () => {
      if (running) setStatus("Could not sync the Firebase library.");
    });
    function connection() { setOnline(navigator.onLine); }
    window.addEventListener("online", connection); window.addEventListener("offline", connection);
    return () => { running = false; window.removeEventListener("online", connection); window.removeEventListener("offline", connection); };
  }, [session]);

  useEffect(() => {
    let running = true;
    let busy = false;
    let attempted = -1;
    let target: number | undefined;
    async function readTab(force = false) {
      if (busy || !running) return;
      busy = true;
      try {
        const tab = (await chrome.tabs.query({ active: true, currentWindow: true }))[0]?.id;
        if (tab === undefined) return;
        if (target !== tab) {
          target = tab;
          attempted = -1;
          manualChoice.current = false;
          setSnapshot(undefined);
          setAutomatic(0);
          setAutoBadge("");
        }
        const request = { type: "CUEL_LOCK_READ" };
        let current: VideoSnapshot | null;
        try { current = await chrome.tabs.sendMessage(tab, request) as VideoSnapshot | null; }
        catch {
          if (attempted === tab && !force) return;
          attempted = tab;
          const result = await chrome.runtime.sendMessage({ type: "CUEL_LOCK_ATTACH", tabId: tab }) as { attached: boolean } | undefined;
          if (!result?.attached) { setVideoStatus("Click CueLock’s icon (or Alt+Shift+C) on a media tab."); return; }
          current = await chrome.tabs.sendMessage(tab, request) as VideoSnapshot | null;
        }
        if (!running) return;
        if (!current) { setSnapshot(undefined); setVideoStatus("No video or book detected on this tab."); return; }

        const previous = last.current;
        const switchedMedia = !previous || previous.mediaKey !== current.mediaKey;
        if (switchedMedia || (current.mode !== "reading" && current.position < previous.position - 1)) {
          memory.current.clear();
          seen.current.clear();
          setCaptionCount(0);
          setAutomatic(0);
          if (switchedMedia) {
            setAdjustment(0);
            manualChoice.current = false;
          }
        }
        last.current = { mediaKey: current.mediaKey, position: current.position };

        const match = resolveTabMatch(current, catalog, manualChoice.current);
        let activeGraph = catalog.find((item) => item.id === graphId);
        if (match.autoMatched && match.graphId) {
          if (match.graphId !== graphId) {
            setGraphId(match.graphId);
            activeGraph = catalog.find((item) => item.id === match.graphId);
            if (activeGraph) setPersonalCursor(match.detectedChapter ?? startAt(activeGraph));
          } else if (match.detectedChapter !== undefined && sync) {
            setPersonalCursor(match.detectedChapter);
          }
          setAutoBadge(match.reason ?? "");
        }

        if (current.mode !== "reading") {
          for (const caption of newCaptions(current.captions, seen.current)) memory.current.push(caption);
          setCaptionCount(memory.current.at(current.position).length);
          if (activeGraph && activeGraph.kind !== "book") {
            const offset = estimateOffset(current, activeGraph);
            if (offset !== undefined) setAutomatic(offset);
          }
          setVideoStatus(current.paused ? "Video paused" : "Following video");
        } else {
          setVideoStatus(current.visibleChapter !== undefined ? `Detected Ch. ${current.visibleChapter} on page` : "Reading page detected");
        }
        setSnapshot(current);
      } catch { if (running) setVideoStatus("Switch to a video or reading tab."); }
      finally { busy = false; }
    }
    void readTab(true);
    const timer = setInterval(() => void readTab(), 1000);
    return () => { running = false; clearInterval(timer); };
  }, [catalog, graphId, sync]);

  async function saveToken() {
    if (token.trim()) await chrome.storage.local.set({ appCheckDebugToken: token.trim() });
    else await chrome.storage.local.remove("appCheckDebugToken");
    window.location.reload();
  }

  function triggerAsk(text: string) {
    promptCounter.current += 1;
    setQueuedPrompt({ id: promptCounter.current, text });
  }

  return <main className="side-panel">
    <header className="panel-header"><Brand/><div>
      {slice && <button className="quiet icon-button" type="button" aria-label="Lore Map" aria-pressed={showMap} onClick={() => setShowMap(!showMap)}><Network size={17}/></button>}
      <button className="quiet icon-button" type="button" aria-label="Hybrid Inspector" aria-pressed={inspect} onClick={() => setInspect(!inspect)}><Activity size={18}/></button>
      <button className="quiet icon-button" type="button" aria-label="Settings" aria-pressed={settings} onClick={() => setSettings(!settings)}><Settings2 size={18}/></button>
    </div></header>

    {settings && <section className="panel panel-settings">
      <h2>Settings</h2>
      <p className="muted">Shortcut: <strong>Alt+Shift+C</strong> toggles CueLock on any video or reading tab.</p>
      <label className="check" htmlFor="panel-drm-private">
        <input id="panel-drm-private" name="keepDrmOnDevice" type="checkbox" checked={privateDrm} onChange={(event) => {
          const value = event.target.checked;
          setPrivateDrm(value);
          void chrome.storage.local.set({ keepDrmOnDevice: value }).catch(() => setStatus("Could not save the setting."));
        }}/> Keep DRM captions on-device only
      </label>
      <form onSubmit={(event) => { event.preventDefault(); void saveToken().catch(() => setStatus("Could not change the token.")); }}>
        <label htmlFor="panel-appcheck-token">App Check debug token
          <input id="panel-appcheck-token" name="appCheckDebugToken" type="password" value={token}
            placeholder={session.hasToken ? "Token saved" : "Enter a registered token"} onChange={(event) => setToken(event.target.value)}/>
        </label>
        <div className="panel-actions"><button className="primary" type="submit" disabled={!token.trim()}>Save token</button>
          <button className="quiet" type="button" disabled={!session.hasToken} onClick={() => {
            void chrome.storage.local.remove("appCheckDebugToken").then(() => window.location.reload(), () => setStatus("Could not clear the token."));
          }}>Clear token</button></div>
      </form>
      <p className="muted">{session.configured ? "Without a token, the panel uses device-only inference." : "Cloud access also requires Firebase configuration at build time."}</p>
    </section>}

    {status && <p role="status" className="muted">{status}</p>}
    <div className="panel device-toolbar"><NanoButton manager={manager}/><span><ShieldCheck size={14}/>{mode.deviceOnly ? "Device-only" : "Hybrid"}</span></div>

    <section className="panel media-control">
      <label htmlFor="panel-media-select">{graph?.kind === "book" ? <BookOpen size={17}/> : <Clapperboard size={17}/>} Media
        <select id="panel-media-select" name="mediaSelect" aria-label="Current media" value={graphId} onChange={(event) => {
          const id = event.target.value;
          const selected = catalog.find((item) => item.id === id);
          manualChoice.current = true;
          setAutoBadge("");
          setGraphId(id);
          setPersonalCursor(selected ? startAt(selected) : 0);
          setAutomatic(0);
          setAdjustment(0);
        }}>
          {catalog.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          <option value="captions">Watched captions (Live Rolling Memory)</option>
        </select>
      </label>
      {autoBadge && <div className="auto-badge"><Sparkles size={13}/> {autoBadge}</div>}
      <div className="video-status">
        <CirclePause size={14}/><span>{videoStatus}</span>
        {!graph && captionCount > 0 && <span className="caption-pill">{captionCount} captions buffered</span>}
        {snapshot?.protectedFrame && <span title="The frame is inaccessible or black"><LockKeyhole size={13}/> Protected video</span>}
      </div>
      <div className="panel-actions">
        <label className="check" htmlFor="panel-follow-tab">
          <input id="panel-follow-tab" name="followTab" type="checkbox" checked={sync} onChange={(event) => {
            if (!event.target.checked) setPersonalCursor(effective);
            setSync(event.target.checked);
          }}/> Follow tab
        </label>
        {followingVideo && <>
          <button type="button" className="quiet step-btn" onClick={() => setAdjustment((value) => value - 30)}>−30 s</button>
          <button type="button" className="quiet step-btn" onClick={() => setAdjustment((value) => value + 30)}>+30 s</button>
          <strong>{formatPosition(effective, "video")}</strong>
        </>}
        {followingBook && <strong>{formatPosition(effective, "book")}</strong>}
      </div>
    </section>

    {graph && !followingVideo && <CursorControl graph={graph} position={effective} effective={effective} compact change={(next) => {
      if (followingBook) setSync(false);
      setPersonalCursor(next);
    }}/>}
    {slice && showMap && <LoreMap key={"map-" + graphId} slice={slice} onAsk={triggerAsk}/>}
    {slice && <CastCards key={"cast-" + graphId} slice={slice} lockedAliases={graph?.kind !== "lecture"} onAsk={triggerAsk}/>}
    <AskPanel key={"ask-" + graphId} cancelOnForward={!followingVideo || Boolean(snapshot?.paused)} position={effective}
      contextKey={graphId + (snapshot?.mediaKey ?? "")} inspect={inspect} offline={mode.deviceOnly}
      queuedPrompt={queuedPrompt} suggestions={panelSuggestions(graph, effective)}
      deviceOnlyOverride={forceDeviceOnly} onToggleDeviceOnly={setForceDeviceOnly}
      request={(question, signal, priorTurn) => graph ?
        router.ask({ graph, question, signal, position: effective, online: mode.cloudAllowed,
          deviceOnly: mode.deviceOnly && (Boolean(snapshot?.protectedFrame) || forceDeviceOnly), priorTurn,
          captions: followingVideo ? snapshot?.captions.map((item) => ({ ...item, position: item.position + syncOffset })) : undefined }) :
        memory.current.ask(question, position, { generation: manager, review, online: mode.cloudAllowed, signal })}/>
  </main>;
}
