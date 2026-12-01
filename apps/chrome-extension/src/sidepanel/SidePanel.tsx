import {
  Activity, Compass, EyeOff, Layers3, LockKeyhole, MessageSquare, Network, Settings2,
  Shield, SlidersHorizontal, Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { applySafetyMargin, firewallXRay, showcaseGraphs, showcaseMetadata, temporalSlice } from "@cuelock/core";
import type { LoreGraphV25 } from "@cuelock/core";
import { captureSingleScreenFrame, createAdjudicator, createRouter, defaultConfig, ModelManager, readScreenPosition, RollingMemory } from "@cuelock/hybrid-web";
import { AskPanel, Brand, CastCards, CursorControl, formatPosition, LoreMap, NanoButton, PreviouslyOn } from "@cuelock/ui";
import type { PositionSourceChip, QuickBanner } from "@cuelock/ui";
import type { PendingPromptMessage, ShieldReply, VideoSnapshot } from "../messages";
import type { bootstrapSidePanel } from "./firebaseInit";
import { collectShieldTerms, estimateOffset, newCaptions, panelMode, resolveBookCursor, resolveTabMatch } from "./session";

type Session = Awaited<ReturnType<typeof bootstrapSidePanel>>;
type PanelTab = "ask" | "position" | "cast" | "map";

const defaultGraph = showcaseGraphs[0]!;
const startAt = (graph: LoreGraphV25) => showcaseMetadata[graph.id]?.initialCursor ?? 0;

function panelSuggestions(graph?: LoreGraphV25, cursor = 0): string[] {
  if (!graph) return ["Recap the last few minutes", "Who was just mentioned?", "What are they talking about?"];
  if (graph.id === "monte-cristo-pg") {
    if (cursor < 26) return ["Recap what happened so far", "Who is Edmond Dantès?", "I read till Edmond met Abbé Faria, which page?"];
    return ["Recap what happened so far", "Is Abbé Busoni secretly Edmond Dantès?", "I read till Edmond met Abbé Faria, which page?"];
  }
  if (graph.id === "mit-ocw-lecture-cc") return ["What is a one-dimensional peak?", "How does linear scan work?", "Where in the lecture is linear scan?"];
  if (graph.id === "charade-1963-uspd") return ["Recap what happened so far", "What do we know about Peter Joshua?", "Is Peter secretly a US Treasury agent?"];
  if (graph.id === "tears-of-steel-cc") return ["Recap what happened so far", "Who is in the current scene?", "Where did Thom and Celia meet on the bridge?"];
  return ["Recap what happened so far", "Who is in the current scene?", "What just happened?"];
}

export function SidePanel({ session }: { session: Session }) {
  const [activeTab, setActiveTab] = useState<PanelTab>("ask");
  const [graphs, setGraphs] = useState<LoreGraphV25[]>([]);
  const [graphId, setGraphId] = useState(defaultGraph.id);
  const [personalCursor, setPersonalCursor] = useState(startAt(defaultGraph));
  const [resumeMap, setResumeMap] = useState<Record<string, number>>({});
  const [resumedActive, setResumedActive] = useState(false);
  const [safetyMargin, setSafetyMargin] = useState(false);
  const [snapping, setSnapping] = useState(false);
  const [pageShield, setPageShield] = useState(false);
  const [shieldedCount, setShieldedCount] = useState(0);
  const [snapshot, setSnapshot] = useState<VideoSnapshot>();
  const [sync, setSync] = useState(true);
  const [adjustment, setAdjustment] = useState(0);
  const [automatic, setAutomatic] = useState(0);
  const [autoBadge, setAutoBadge] = useState("");
  const [autoSourceLabel, setAutoSourceLabel] = useState("");
  const [captionCount, setCaptionCount] = useState(0);
  const [config, setConfig] = useState(defaultConfig);
  const [online, setOnline] = useState(navigator.onLine);
  const [inspect, setInspect] = useState(false);
  const [forceDeviceOnly, setForceDeviceOnly] = useState(false);
  const [settings, setSettings] = useState(false);
  const [privateDrm, setPrivateDrm] = useState(session.keepDrmOnDevice);
  const [token, setToken] = useState("");
  const [status, setStatus] = useState("");
  const [videoStatus, setVideoStatus] = useState("Looking for media…");
  const [dismissedPauseKey, setDismissedPauseKey] = useState("");
  const [dismissedSelection, setDismissedSelection] = useState("");
  const [queuedPrompt, setQueuedPrompt] = useState<{ id: number; text: string }>();
  const [draftPrompt, setDraftPrompt] = useState<{ id: number; text: string }>();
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
  const bookResolved = useMemo(
    () => (isReadingSnap && snapshot && graph ? resolveBookCursor(snapshot, graph) : {}),
    [isReadingSnap, snapshot, graph],
  );
  const followingVideo = Boolean(isVideoSnap && sync && graph?.kind !== "book");
  const followingBook = Boolean(isReadingSnap && sync && graph?.kind === "book" && bookResolved.chapter !== undefined);

  const position = followingVideo
    ? (snapshot?.position ?? personalCursor)
    : followingBook
      ? (bookResolved.chapter ?? personalCursor)
      : personalCursor;

  const mode = panelMode(session.cloud, online, Boolean(snapshot?.protectedFrame), privateDrm, forceDeviceOnly);
  const { cloudFallbackModel, maxOutputTokens } = config;
  const manager = useMemo(() => new ModelManager(session.ai, { cloudFallbackModel, maxOutputTokens }, session.cloud), [session, cloudFallbackModel, maxOutputTokens]);
  const review = useMemo(() => session.cloud ? createAdjudicator(session.ai, config) : undefined, [session, config]);
  const router = useMemo(() => createRouter(manager, review, config), [manager, review, config]);

  const syncOffset = followingVideo ? automatic + adjustment : 0;
  const adjusted = Math.max(0, graph ? Math.min(graph.duration, position + syncOffset) : position + syncOffset);
  const effective = applySafetyMargin(adjusted, graph?.kind ?? "video", safetyMargin);
  const slice = useMemo(() => graph ? temporalSlice(graph, effective) : undefined, [graph, effective]);
  const xray = useMemo(() => graph ? firewallXRay(graph, effective) : undefined, [graph, effective]);
  const shieldTerms = useMemo(() => (graph && pageShield ? collectShieldTerms(graph, effective) : []), [graph, pageShield, effective]);

  function triggerAsk(text: string) {
    promptCounter.current += 1;
    setActiveTab("ask");
    setQueuedPrompt({ id: promptCounter.current, text });
  }

  function startFindPlace() {
    promptCounter.current += 1;
    setActiveTab("ask");
    const starter = graph?.kind === "book"
      ? "I read until "
      : graph?.kind === "lecture"
        ? "I watched up to the part about "
        : "I stopped watching when ";
    setDraftPrompt({ id: promptCounter.current, text: starter });
  }

  function persistResume(id: string, value: number) {
    if (id === "captions") return;
    setResumeMap((prev) => {
      const next = { ...prev, [id]: value };
      void chrome.storage.local.set({ cuelockResume: next }).catch(() => undefined);
      return next;
    });
  }

  function jumpToPosition(nextPos: number, label: string) {
    if (!graph) return;
    setSync(false);
    setPersonalCursor(nextPos);
    setResumedActive(false);
    setAutoSourceLabel("Found moment");
    persistResume(graph.id, nextPos);
    setStatus(`Position set: ${label}`);
  }

  useEffect(() => {
    let active = true;
    async function syncShield() {
      try {
        const tab = (await chrome.tabs.query({ active: true, currentWindow: true }))[0]?.id;
        if (tab === undefined) return;
        const reply = await chrome.tabs.sendMessage(tab, {
          type: "CUEL_LOCK_SHIELD",
          enabled: Boolean(pageShield && graph && shieldTerms.length > 0),
          terms: shieldTerms,
          boundaryLabel: graph ? formatPosition(effective, graph.kind) : "",
        }) as ShieldReply | undefined;
        if (active) setShieldedCount(reply?.shieldedCount ?? 0);
      } catch { if (active) setShieldedCount(0); }
    }
    void syncShield();
    return () => { active = false; };
  }, [pageShield, graph, shieldTerms, effective, snapshot?.mediaKey]);

  useEffect(() => {
    let running = true;
    void session.config.then((value) => { if (running) setConfig(value); }, () => undefined);
    void session.graphs.then((value) => { if (running) setGraphs(value); }, () => {
      if (running) setStatus("Could not sync the Firebase library.");
    });
    void chrome.storage.local.get(["cuelockResume", "pendingSelectionPrompt"]).then((stored) => {
      if (!running) return;
      const saved = stored.cuelockResume as Record<string, number> | undefined;
      if (saved && typeof saved === "object") {
        setResumeMap(saved);
        const startPos = saved[defaultGraph.id];
        if (typeof startPos === "number" && Number.isFinite(startPos)) {
          setPersonalCursor(startPos);
          setResumedActive(true);
        }
      }
      const pending = stored.pendingSelectionPrompt as { prompt?: string; ts?: number } | undefined;
      if (pending?.prompt && pending.ts && Date.now() - pending.ts < 15_000) {
        triggerAsk(pending.prompt);
        void chrome.storage.local.remove("pendingSelectionPrompt").catch(() => undefined);
      }
    }, () => undefined);

    function onRuntimeMessage(message: Partial<PendingPromptMessage>) {
      if (message.type === "CUEL_LOCK_PENDING_PROMPT" && message.prompt) {
        triggerAsk(message.prompt);
        void chrome.storage.local.remove("pendingSelectionPrompt").catch(() => undefined);
      }
    }
    chrome.runtime.onMessage?.addListener(onRuntimeMessage);
    function connection() { setOnline(navigator.onLine); }
    window.addEventListener("online", connection); window.addEventListener("offline", connection);
    return () => {
      running = false;
      chrome.runtime.onMessage?.removeListener(onRuntimeMessage);
      window.removeEventListener("online", connection); window.removeEventListener("offline", connection);
    };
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
          setAutoSourceLabel("");
        }
        const request = { type: "CUEL_LOCK_READ" };
        let current: VideoSnapshot | null;
        try { current = await chrome.tabs.sendMessage(tab, request) as VideoSnapshot | null; }
        catch {
          if (attempted === tab && !force) return;
          attempted = tab;
          const result = await chrome.runtime.sendMessage({ type: "CUEL_LOCK_ATTACH", tabId: tab }) as { attached: boolean } | undefined;
          if (!result?.attached) { setVideoStatus("Press Alt+Shift+C on a media tab"); return; }
          current = await chrome.tabs.sendMessage(tab, request) as VideoSnapshot | null;
        }
        if (!running) return;
        if (!current) { setSnapshot(undefined); setVideoStatus("No media on tab"); return; }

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
            if (activeGraph) {
              const saved = resumeMap[activeGraph.id];
              const nextCursor = match.detectedChapter ?? (typeof saved === "number" ? saved : startAt(activeGraph));
              setPersonalCursor(nextCursor);
              setResumedActive(match.detectedChapter === undefined && typeof saved === "number");
            }
          } else if (match.detectedChapter !== undefined && sync) {
            setPersonalCursor(match.detectedChapter);
            setResumedActive(false);
          }
          setAutoBadge(match.reason ?? "");
          setAutoSourceLabel(match.sourceLabel ?? "");
        }

        if (current.mode !== "reading") {
          for (const caption of newCaptions(current.captions, seen.current)) memory.current.push(caption);
          setCaptionCount(memory.current.at(current.position).length);
          if (activeGraph && activeGraph.kind !== "book") {
            const offset = estimateOffset(current, activeGraph);
            if (offset !== undefined) setAutomatic(offset);
          }
          setVideoStatus(current.paused ? "Paused" : "Following video");
        } else {
          const resolved = activeGraph ? resolveBookCursor(current, activeGraph) : {};
          setVideoStatus(resolved.sourceLabel ?? (current.visibleChapter !== undefined ? `Ch. ${current.visibleChapter}` : "Reading page"));
        }
        setSnapshot(current);
      } catch { if (running) setVideoStatus("Manual mode"); }
      finally { busy = false; }
    }
    void readTab(true);
    const timer = setInterval(() => void readTab(), 1000);
    return () => { running = false; clearInterval(timer); };
  }, [catalog, graphId, sync, resumeMap]);

  async function handleSnapScreen(): Promise<string | undefined> {
    if (snapping || !graph) return undefined;
    setSnapping(true);
    try {
      const frame = await captureSingleScreenFrame();
      const result = await readScreenPosition({
        ai: session.ai, config, base64Jpeg: frame, catalog, currentGraph: graph, online: mode.cloudAllowed,
      });
      const target = result.matchedGraph ?? graph;
      if (result.matchedGraph && result.matchedGraph.id !== graphId) {
        manualChoice.current = true;
        setGraphId(result.matchedGraph.id);
      }
      if (result.position !== undefined) {
        setSync(false);
        setPersonalCursor(result.position);
        setResumedActive(false);
        persistResume(target.id, result.position);
        const via = result.source === "ON_DEVICE" ? "On-Device" : "Cloud";
        setAutoSourceLabel(`Snapped · ${via}`);
        return `Snapped ${target.title} to ${formatPosition(result.position, target.kind)} (${via}).`;
      }
      return "No player clock or page number was detected in that frame.";
    } catch (err) {
      if (err instanceof DOMException && (err.name === "NotAllowedError" || err.name === "AbortError")) return "Screen snap cancelled.";
      if (err instanceof DOMException && err.name === "InvalidStateError") return "Click Snap screen in an active tab to choose a window.";
      return err instanceof Error ? err.message : "Could not read screen position.";
    } finally {
      setSnapping(false);
    }
  }

  async function saveToken() {
    if (token.trim()) await chrome.storage.local.set({ appCheckDebugToken: token.trim() });
    else await chrome.storage.local.remove("appCheckDebugToken");
    window.location.reload();
  }

  const sourceChip: PositionSourceChip = followingVideo
    ? { label: "Synced", tone: "auto" }
    : followingBook
      ? { label: bookResolved.sourceLabel ?? "Synced", tone: "auto" }
      : resumedActive
        ? { label: "Resumed", tone: "resumed" }
        : { label: autoSourceLabel || "Manual", tone: autoSourceLabel ? "auto" : "manual" };

  const activeSelection = snapshot?.selectedText && snapshot.selectedText !== dismissedSelection ? snapshot.selectedText : undefined;
  const pauseKey = snapshot && isVideoSnap && snapshot.paused ? `${snapshot.mediaKey}:${Math.floor(effective / 15)}` : "";
  const showPauseRecap = Boolean(pauseKey && (snapshot?.pausedSeconds ?? 0) >= 5 && effective >= 15 && pauseKey !== dismissedPauseKey);

  const quickBanner: QuickBanner | undefined = activeSelection
    ? {
      label: `Selected “${activeSelection}”`,
      actionLabel: "Ask",
      prompt: `Who or what is "${activeSelection}" so far?`,
      onDismiss: () => setDismissedSelection(activeSelection),
    }
    : showPauseRecap
      ? {
        label: `Paused at ${formatPosition(effective, graph?.kind ?? "video")} · Catch up?`,
        actionLabel: "Recap",
        prompt: graph ? "Recap what happened so far" : "Recap the last few minutes",
        onDismiss: () => setDismissedPauseKey(pauseKey),
      }
      : undefined;

  const formattedBoundary = formatPosition(effective, graph?.kind ?? "video");

  return <main className="side-panel">
    <header className="panel-header">
      <Brand/>
      <div className="panel-head-tools">
        <NanoButton manager={manager} compact/>
        <button className="quiet icon-button" type="button" aria-label="Hybrid Inspector" title="Hybrid Inspector" aria-pressed={inspect} onClick={() => { setActiveTab("ask"); setInspect(!inspect); }}><Activity size={16}/></button>
        <button className="quiet icon-button" type="button" aria-label="Settings" title="Settings" aria-pressed={settings} onClick={() => setSettings(!settings)}><Settings2 size={16}/></button>
      </div>
    </header>

    {settings && <section className="panel panel-settings">
      <h2>Settings</h2>
      <p className="muted">Shortcut: <strong>Alt+Shift+C</strong> toggles CueLock. Right-click any highlighted name to ask without spoilers.</p>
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

    {/* Compact 1-strip media & boundary bar — keeps Ask CueLock right at the top */}
    <section className="panel context-strip">
      <div className="context-top-row">
        <select id="panel-media-select" name="mediaSelect" aria-label="Current media" value={graphId} onChange={(event) => {
          const id = event.target.value;
          const selected = catalog.find((item) => item.id === id);
          manualChoice.current = true;
          setAutoBadge("");
          setAutoSourceLabel("");
          setGraphId(id);
          const saved = selected ? resumeMap[selected.id] : undefined;
          setPersonalCursor(typeof saved === "number" ? saved : (selected ? startAt(selected) : 0));
          setResumedActive(typeof saved === "number");
          setAutomatic(0);
          setAdjustment(0);
          if (!selected && (activeTab === "cast" || activeTab === "map")) setActiveTab("ask");
        }}>
          {catalog.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          <option value="captions">Watched captions (Live Rolling Memory)</option>
        </select>
        <button type="button" className={"boundary-btn" + (safetyMargin ? " buffered" : "")}
          title="Adjust spoiler boundary, sync, or snap screen"
          onClick={() => setActiveTab(activeTab === "position" ? "ask" : "position")}>
          <LockKeyhole size={12}/> {formattedBoundary}
        </button>
      </div>
      <div className="context-meta-row">
        <span className={"source-chip chip-" + (sourceChip.tone ?? "manual")}>{sourceChip.label}</span>
        {autoBadge && <span className="context-auto-note" title={autoBadge}><Sparkles size={11}/> Auto</span>}
        {!graph && captionCount > 0 && <span className="caption-pill">{captionCount} cues</span>}
        {snapshot?.protectedFrame && <span className="context-drm" title="DRM protected video stays on-device"><LockKeyhole size={11}/> DRM</span>}
        <div className="context-quick-right">
          {graph && <button type="button" className="micro-btn" title="Forgot where you stopped? Describe a scene to find your page or timestamp" onClick={startFindPlace}>
            <Compass size={12}/> Find spot
          </button>}
          {graph && <button type="button" className="micro-btn" aria-pressed={pageShield}
            title="Blur future spoiler names on Wikipedia, Fandom, or web pages"
            onClick={() => setPageShield((v) => !v)}>
            <EyeOff size={12}/> {pageShield ? (shieldedCount > 0 ? `${shieldedCount}` : "On") : "Shield"}
          </button>}
        </div>
      </div>
    </section>

    {status && <p role="status" className="panel-toast">{status}</p>}

    {/* Clean segmented tabs — Ask is active by default, right at the top */}
    <nav className="panel-tabs" aria-label="Companion views">
      <button type="button" className="panel-tab" aria-selected={activeTab === "ask"} onClick={() => setActiveTab("ask")}>
        <MessageSquare size={13}/> Ask
      </button>
      <button type="button" className="panel-tab" aria-selected={activeTab === "position"} onClick={() => setActiveTab("position")}>
        <SlidersHorizontal size={13}/> Position
      </button>
      {slice && <button type="button" className="panel-tab" aria-selected={activeTab === "cast"} onClick={() => setActiveTab("cast")}>
        <Layers3 size={13}/> Cast <span className="tab-count">{slice.entities.length}</span>
      </button>}
      {slice && <button type="button" className="panel-tab" aria-selected={activeTab === "map"} onClick={() => setActiveTab("map")}>
        <Network size={13}/> Map
      </button>}
    </nav>

    {/* Primary Ask workspace — immediately visible at the top without scrolling */}
    <div className="panel-stage" hidden={activeTab !== "ask"}>
      <AskPanel key={"ask-" + graphId} cancelOnForward={!followingVideo || Boolean(snapshot?.paused)} position={effective}
        contextKey={graphId + (snapshot?.mediaKey ?? "")} inspect={inspect} offline={mode.deviceOnly}
        queuedPrompt={queuedPrompt} draftPrompt={draftPrompt} suggestions={panelSuggestions(graph, effective)}
        quickBanner={quickBanner} xray={xray} onJumpToPosition={jumpToPosition}
        deviceOnlyOverride={forceDeviceOnly} onToggleDeviceOnly={setForceDeviceOnly}
        request={(question, signal, priorTurn) => graph ?
          router.ask({ graph, question, signal, position: effective, online: mode.cloudAllowed,
            deviceOnly: mode.deviceOnly && (Boolean(snapshot?.protectedFrame) || forceDeviceOnly), priorTurn,
            captions: followingVideo ? snapshot?.captions.map((item) => ({ ...item, position: item.position + syncOffset })) : undefined }) :
          memory.current.ask(question, effective, { generation: manager, review, online: mode.cloudAllowed, signal })}/>
    </div>

    {activeTab === "position" && <div className="panel-stage panel-stack">
      <section className="panel sync-card">
        <div className="sync-card-row">
          <label className="check" htmlFor="panel-follow-tab">
            <input id="panel-follow-tab" name="followTab" type="checkbox" checked={sync} onChange={(event) => {
              if (!event.target.checked) setPersonalCursor(adjusted);
              setSync(event.target.checked);
            }}/> Follow active tab
          </label>
          <span className="muted sync-state">{videoStatus}</span>
        </div>
        {followingVideo && <div className="panel-actions">
          <div className="cursor-steps" role="group" aria-label="Nudge sync">
            <button type="button" className="quiet step-btn" onClick={() => setAdjustment((value) => value - 30)}>−30 s</button>
            <button type="button" className="quiet step-btn" onClick={() => setAdjustment((value) => value + 30)}>+30 s</button>
          </div>
          <button type="button" className="quiet step-btn buffer-btn" aria-pressed={safetyMargin}
            onClick={() => setSafetyMargin((v) => !v)}>
            <Shield size={12}/> −30 s safe
          </button>
          <strong>{formattedBoundary}</strong>
        </div>}
      </section>
      {graph && !followingVideo && <CursorControl graph={graph} position={adjusted} effective={effective} compact
        sourceChip={sourceChip} safetyMargin={safetyMargin} onToggleSafetyMargin={setSafetyMargin}
        onSnapScreen={handleSnapScreen} snapping={snapping} onFindPlace={startFindPlace}
        change={(next) => {
          if (followingBook) setSync(false);
          setPersonalCursor(next);
          setResumedActive(false);
          persistResume(graph.id, next);
        }}/>}
      {graph && <PreviouslyOn graph={graph} effective={effective} onAsk={triggerAsk}/>}
    </div>}

    {activeTab === "cast" && slice && <div className="panel-stage">
      <CastCards key={"cast-" + graphId} slice={slice} heading={graph?.kind === "lecture" ? "Concepts covered" : "Revealed so far"}
        lockedAliases={graph?.kind !== "lecture"} onAsk={triggerAsk}/>
    </div>}

    {activeTab === "map" && slice && <div className="panel-stage">
      <LoreMap key={"map-" + graphId} slice={slice} onAsk={triggerAsk}/>
    </div>}
  </main>;
}
