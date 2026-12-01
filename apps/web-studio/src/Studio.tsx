import {
  BookOpen, Check, ChevronDown, CloudUpload, Copy, Cpu, GraduationCap, LibraryBig, Link2, MonitorPlay,
  PanelLeftClose, QrCode, ScanLine, ShieldCheck, SlidersHorizontal, Sparkles, Users, X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { applySafetyMargin, firewallXRay, matchMediaTitle, pageToChapter, showcaseGraphs, showcaseMetadata, temporalSlice } from "@cuelock/core";
import type { LoreGraphV25 } from "@cuelock/core";
import { captureSingleScreenFrame, createAdjudicator, createRouter, defaultConfig, ModelManager, readScreenPosition } from "@cuelock/hybrid-web";
import { AskPanel, Brand, CastCards, CursorControl, formatPosition, LoreMap, mediaIcons, NanoButton, PreviouslyOn } from "@cuelock/ui";
import type { PositionSourceChip } from "@cuelock/ui";
import { ai, cloudEnabled, database, loadRemoteConfig, userSession } from "./firebase/init";
import { watchCatalog } from "./firebase/catalog";
import { CompilerStudio } from "./compiler-studio/CompilerStudio";
import { encodeQrMatrix } from "./handoff/qr";
import { BookReader } from "./reader/BookReader";
import { RoomPanel } from "./rooms/RoomPanel";
import { activeRoomCursor, createRoom, lookupRoom, removeMember, roomIdPattern, updateCursor, watchRoom } from "./rooms/service";
import type { Room } from "./rooms/service";

const initial = showcaseGraphs[0]!;
const initialPosition = (graph: LoreGraphV25) => showcaseMetadata[graph.id]?.initialCursor ?? 0;
type View = "watch" | "reader" | "compiler" | "rooms";

const RESUME_KEY = "cuelock:resume:v1";
const TOUR_DISMISSED_KEY = "cuelock:tour-dismissed:v1";

function readDeepLink(): { graph?: LoreGraphV25; pos?: number } {
  try {
    const params = new URLSearchParams(location.search);
    const gid = params.get("graph");
    if (!gid) return {};
    const found = showcaseGraphs.find((item) => item.id === gid);
    if (!found) return {};
    const rawPos = Number(params.get("pos"));
    const pos = Number.isFinite(rawPos) && rawPos >= 0 ? Math.min(found.duration, rawPos) : undefined;
    return { graph: found, pos };
  } catch { return {}; }
}

function loadResumeMap(): Record<string, number> {
  try {
    const raw = localStorage.getItem(RESUME_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" ? parsed as Record<string, number> : {};
  } catch { return {}; }
}

function readResumePosition(graph: LoreGraphV25): { position: number; resumed: boolean } {
  const saved = loadResumeMap()[graph.id];
  if (typeof saved === "number" && Number.isFinite(saved) && saved >= 0 && saved <= graph.duration) {
    return { position: saved, resumed: true };
  }
  return { position: initialPosition(graph), resumed: false };
}

function saveResumePosition(graphId: string, value: number) {
  try {
    const map = loadResumeMap();
    map[graphId] = value;
    localStorage.setItem(RESUME_KEY, JSON.stringify(map));
  } catch { /* ignore private-mode storage failures */ }
}

const heroClassById: Record<string, string> = {
  "tears-of-steel-cc": " media-hero-bridge",
  "monte-cristo-pg": " media-hero-monte",
  "mit-ocw-lecture-cc": " media-hero-mit",
  "charade-1963-uspd": " media-hero-charade",
};

function promptsFor(graph: LoreGraphV25, cursor: number): string[] {
  if (graph.id === "tears-of-steel-cc") {
    return ["Recap what happened so far", "Did Celia build a mechanical arm?", "Who is Thom?"];
  }
  if (graph.id === "monte-cristo-pg") {
    if (cursor < 26) return ["Recap what happened so far", "Who is Edmond Dantès?", "Who is Abbé Faria?"];
    return ["Recap what happened so far", "Who is Abbé Busoni?", "Is Abbé Busoni secretly Edmond Dantès?"];
  }
  if (graph.id === "mit-ocw-lecture-cc") {
    return ["What is a one-dimensional peak?", "How does linear scan work?", "What is the 2D divide-and-conquer complexity?"];
  }
  if (graph.id === "charade-1963-uspd") {
    return ["Recap what happened so far", "Who is Peter Joshua?", "Does Peter secretly work for the US Treasury?"];
  }
  return ["Recap what happened so far", graph.kind === "lecture" ? "What concepts have we covered?" : "Who appears at this point?"];
}

export function Studio() {
  const boot = useMemo(() => {
    const deep = readDeepLink();
    const target = deep.graph ?? initial;
    if (deep.pos !== undefined) return { graph: target, position: deep.pos, origin: "auto" as const, label: "Handoff link", resumedPos: undefined };
    const resumed = readResumePosition(target);
    return {
      graph: target,
      position: resumed.position,
      origin: (resumed.resumed ? "resumed" : "manual") as "resumed" | "manual",
      label: "",
      resumedPos: resumed.resumed ? resumed.position : undefined,
    };
  }, []);
  const [view, setView] = useState<View>("watch");
  const [graphs, setGraphs] = useState<LoreGraphV25[]>([]);
  const [graphId, setGraphId] = useState(boot.graph.id);
  const [position, setPosition] = useState(boot.position);
  const [resumeBaseline, setResumeBaseline] = useState<number | undefined>(boot.resumedPos);
  const [positionOrigin, setPositionOrigin] = useState<"resumed" | "manual" | "auto">(boot.origin);
  const [autoSourceLabel, setAutoSourceLabel] = useState(boot.label);
  const [safetyMargin, setSafetyMargin] = useState(false);
  const [snapping, setSnapping] = useState(false);
  const [bridgeEnabled, setBridgeEnabled] = useState(false);
  const [bridgeNote, setBridgeNote] = useState("");
  const [handoffOpen, setHandoffOpen] = useState(false);
  const [copiedHandoff, setCopiedHandoff] = useState(false);
  const [globalDrop, setGlobalDrop] = useState(false);
  const [readerDropFile, setReaderDropFile] = useState<File>();
  const [showTour, setShowTour] = useState(() => {
    try { return localStorage.getItem(TOUR_DISMISSED_KEY) !== "1"; } catch { return true; }
  });
  const [compilerPrefill, setCompilerPrefill] = useState<{ file: File; title: string }>();
  const [inspect, setInspect] = useState(false);
  const [forceDeviceOnly, setForceDeviceOnly] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [config, setConfig] = useState(defaultConfig);
  const [uid, setUid] = useState<string>();
  const [roomId, setRoomId] = useState<string>();
  const [room, setRoom] = useState<Room>();
  const [status, setStatus] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [online, setOnline] = useState(navigator.onLine);
  const [queuedPrompt, setQueuedPrompt] = useState<{ id: number; text: string }>();
  const [draftPrompt, setDraftPrompt] = useState<{ id: number; text: string }>();
  const cursorRef = useRef(position);
  const autoJoined = useRef(false);
  const promptCounter = useRef(0);

  const catalog = useMemo(() => {
    const entries = new Map([...showcaseGraphs, ...graphs].map((item) => [item.id, item]));
    const featured = config.featuredGraphIds.flatMap((id) => entries.has(id) ? [entries.get(id)!] : []);
    const featuredIds = new Set(featured.map((item) => item.id));
    return [...featured, ...[...entries.values()].filter((item) => !featuredIds.has(item.id))];
  }, [config.featuredGraphIds, graphs]);

  const publicCatalog = useMemo(() => catalog.filter((item) => Boolean(showcaseMetadata[item.id])), [catalog]);
  const privateGraphs = useMemo(() => graphs.filter((item) => !showcaseMetadata[item.id]), [graphs]);
  const graph = catalog.find((candidate) => candidate.id === graphId) ?? initial;
  const metadata = showcaseMetadata[graph.id];
  const roomCap = room ? activeRoomCursor(room, now) : undefined;
  const roomCapped = roomCap !== undefined && roomCap < position;
  const baseEffective = roomCapped ? roomCap : position;
  const effective = applySafetyMargin(baseEffective, graph.kind, safetyMargin);
  const slice = useMemo(() => temporalSlice(graph, effective), [graph, effective]);
  const xray = useMemo(() => firewallXRay(graph, effective), [graph, effective]);
  const { cloudFallbackModel, maxOutputTokens } = config;
  const manager = useMemo(() => new ModelManager(ai, { cloudFallbackModel, maxOutputTokens }, cloudEnabled), [cloudFallbackModel, maxOutputTokens]);
  const adjudicator = useMemo(() => cloudEnabled ? createAdjudicator(ai, config) : undefined, [config]);
  const router = useMemo(() => createRouter(manager, adjudicator, config), [manager, adjudicator, config]);
  const effectiveOnline = cloudEnabled && online && !forceDeviceOnly;

  useEffect(() => {
    let active = true;
    let unwatch: undefined | (() => void);
    void loadRemoteConfig().then((value) => { if (active) setConfig(value); }, () => undefined);
    void userSession.then((user) => {
      if (!user || !active || !database) return;
      setUid(user.uid);
      unwatch = watchCatalog(database, user.uid, setGraphs, setStatus);
    }, () => { if (active) setStatus("Firebase sign-in is unavailable. The sample library is still available."); });
    function network() { setOnline(navigator.onLine); }
    window.addEventListener("online", network); window.addEventListener("offline", network);
    return () => { active = false; unwatch?.(); window.removeEventListener("online", network); window.removeEventListener("offline", network); };
  }, []);

  useEffect(() => {
    if (!database || !roomId || !uid) return;
    return watchRoom(database, roomId, (value) => {
      if (value?.members[uid]) { setRoom(value); setNow(Date.now()); }
      else {
        setRoom(undefined); setRoomId(undefined);
        setStatus("Your room membership ended.");
      }
    }, () => { setRoom(undefined); setRoomId(undefined); setStatus("The sync room is unavailable."); });
  }, [roomId, uid]);

  useEffect(() => {
    if (!database || !roomId || !uid) return;
    const db = database;
    const interval = setInterval(() => {
      setNow(Date.now());
      void updateCursor(db, roomId, uid, cursorRef.current).catch(() => setStatus("Could not refresh room position."));
    }, 60_000);
    return () => clearInterval(interval);
  }, [roomId, uid]);

  useEffect(() => {
    const code = new URLSearchParams(location.search).get("room");
    if (uid && code && roomIdPattern.test(code) && !autoJoined.current) {
      setView("rooms");
      autoJoined.current = true;
    }
  }, [uid]);

  useEffect(() => {
    if (!bridgeEnabled) { setBridgeNote(""); return; }
    let active = true;
    async function pollBridge() {
      try {
        const res = await fetch("http://127.0.0.1:47291/status", { signal: AbortSignal.timeout(800) });
        if (!res.ok || !active) return;
        const payload = await res.json() as {
          media?: { source: string; title: string; kind: string; position?: number; pageNumber?: number; totalPages?: number } | null;
        };
        const media = payload.media;
        if (!media) {
          setBridgeNote("Bridge connected · Waiting for VLC, mpv, or Preview");
          return;
        }
        setBridgeNote(`Connected · ${media.source} (${media.title})`);
        const matched = matchMediaTitle(media.title, catalog);
        const target = matched ?? graph;
        if (matched && matched.id !== graphId && !roomId) setGraphId(matched.id);
        let nextPos: number | undefined;
        if (target.kind === "book" && media.pageNumber !== undefined) {
          const total = media.totalPages ?? Math.max(100, Math.round(target.duration * 10));
          nextPos = pageToChapter(media.pageNumber, total, Math.max(1, Math.round(target.duration)));
        } else if (typeof media.position === "number" && target.kind !== "book") {
          nextPos = Math.min(target.duration, Math.max(0, Math.floor(media.position)));
        }
        if (nextPos !== undefined) {
          cursorRef.current = nextPos;
          setPosition(nextPos);
          setPositionOrigin("auto");
          setAutoSourceLabel(`Synced from ${media.source}`);
        }
      } catch {
        if (active) setBridgeNote("Run pnpm bridge locally to sync VLC / mpv / Preview");
      }
    }
    void pollBridge();
    const timer = setInterval(() => void pollBridge(), 1500);
    return () => { active = false; clearInterval(timer); };
  }, [bridgeEnabled, catalog, graph, graphId, roomId]);

  function move(value: number, origin: "resumed" | "manual" | "auto" = "manual", targetId = graph.id) {
    cursorRef.current = value;
    setPosition(value);
    setPositionOrigin(origin);
    if (origin !== "auto") setAutoSourceLabel("");
    if (origin === "manual") saveResumePosition(targetId, value);
  }

  async function handleSnapScreen(): Promise<string | undefined> {
    if (snapping) return undefined;
    setSnapping(true);
    try {
      const frame = await captureSingleScreenFrame();
      const result = await readScreenPosition({
        ai, config, base64Jpeg: frame, catalog, currentGraph: graph, online: effectiveOnline,
      });
      const target = result.matchedGraph ?? graph;
      if (result.matchedGraph && result.matchedGraph.id !== graphId && !roomId) {
        setGraphId(result.matchedGraph.id);
      }
      if (result.position !== undefined) {
        move(result.position, "auto", target.id);
        saveResumePosition(target.id, result.position);
        const via = result.source === "ON_DEVICE" ? "On-Device" : "Cloud";
        setAutoSourceLabel(`Snapped · ${via}`);
        return `Snapped ${target.title} to ${formatPosition(result.position, target.kind)} (${via}).`;
      }
      return result.mediaTitle
        ? `Matched "${result.mediaTitle}", but no visible clock or page number was detected.`
        : "No player clock or page number was detected in that frame.";
    } catch (err) {
      if (err instanceof DOMException && (err.name === "NotAllowedError" || err.name === "AbortError")) return "Screen snap cancelled.";
      if (err instanceof DOMException && err.name === "InvalidStateError") return "Focus this browser tab and click Snap screen to choose a player window.";
      return err instanceof Error ? err.message : "Could not read screen position.";
    } finally {
      setSnapping(false);
    }
  }

  function settle() {
    saveResumePosition(graph.id, cursorRef.current);
    if (database && roomId && uid) void updateCursor(database, roomId, uid, cursorRef.current)
      .catch(() => setStatus("Could not sync your position."));
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) {
        if (event.key === "Escape") target.blur();
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "/") {
        event.preventDefault();
        document.getElementById("ask-question-input")?.focus();
      } else if (event.key === "i" || event.key === "I") {
        setInspect((v) => !v);
      } else if (event.key === "Escape") {
        setHandoffOpen(false);
      } else if (view === "watch" && (event.key === "[" || event.key === "]")) {
        const delta = (graph.kind === "book" ? 1 : 30) * (event.key === "[" ? -1 : 1);
        const next = Math.max(0, Math.min(graph.duration, cursorRef.current + delta));
        cursorRef.current = next;
        setPosition(next);
        setPositionOrigin("manual");
        saveResumePosition(graph.id, next);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [graph.id, graph.kind, graph.duration, view]);

  function handleGlobalFile(file: File) {
    const name = file.name.toLowerCase();
    if (name.endsWith(".pdf") || name.endsWith(".epub")) {
      setReaderDropFile(file);
      setView("reader");
      setStatus(`Opened ${file.name} in CueLock Reader.`);
    } else if (name.endsWith(".vtt") || name.endsWith(".srt")) {
      setCompilerPrefill({ file, title: file.name.replace(/\.(?:vtt|srt)$/i, "") });
      setView("compiler");
      setStatus(`Loaded ${file.name} into Compiler Studio.`);
    } else {
      setStatus("Drop a .pdf, .epub, .vtt, or .srt file to open in CueLock.");
    }
  }

  function dismissTour() {
    setShowTour(false);
    try { localStorage.setItem(TOUR_DISMISSED_KEY, "1"); } catch { /* ignore */ }
  }

  function runGuidedDemo() {
    dismissTour();
    const monte = catalog.find((item) => item.id === "monte-cristo-pg");
    if (!monte || roomId) return;
    setGraphId(monte.id);
    move(26, "manual", monte.id);
    setView("watch");
    setInspect(true);
    triggerAsk("Is Abbé Busoni secretly Edmond Dantès?");
  }

  function select(item: LoreGraphV25) {
    if (roomId && item.id !== graphId) {
      setStatus("Leave your sync room before changing media.");
      return;
    }
    setStatus("");
    setGraphId(item.id);
    const next = readResumePosition(item);
    setResumeBaseline(next.resumed ? next.position : undefined);
    move(next.position, next.resumed ? "resumed" : "manual", item.id);
    setView("watch");
    setLibraryOpen(false);
  }

  function triggerAsk(text: string) {
    promptCounter.current += 1;
    setQueuedPrompt({ id: promptCounter.current, text });
  }

  function startFindPlace() {
    promptCounter.current += 1;
    const starter = graph.kind === "book"
      ? "I read until "
      : graph.kind === "lecture"
        ? "I watched up to the part about "
        : "I stopped watching when ";
    setDraftPrompt({ id: promptCounter.current, text: starter });
  }

  function jumpFromLocator(nextPos: number, label: string) {
    move(nextPos, "auto", graph.id);
    saveResumePosition(graph.id, nextPos);
    setAutoSourceLabel("Found moment");
    settle();
    setStatus(`Position moved: ${label}.`);
  }

  async function join(id: string) {
    if (!database || !uid) return;
    const data = await lookupRoom(database, id);
    const media = catalog.find((item) => item.id === data.graphId);
    if (!media) throw new Error("This media is not accessible from your library.");
    const start = media.id === graphId ? cursorRef.current : 0;
    await updateCursor(database, id, uid, start);
    setGraphId(media.id);
    move(start);
    setRoomId(id);
    setRoom(data);
    setView("watch");
  }

  const activePublicGraph = showcaseMetadata[graph.id] ? graph : (publicCatalog[0] ?? initial);
  const roomPanel = <RoomPanel enabled={Boolean(database && uid)} roomId={roomId} room={room} uid={uid} now={now}
    graph={activePublicGraph} position={activePublicGraph.id === graph.id ? position : initialPosition(activePublicGraph)}
    publicCatalog={publicCatalog} compact={view === "watch"}
    onSelectGraph={(id) => {
      const found = publicCatalog.find((item) => item.id === id);
      if (found) { setGraphId(found.id); move(initialPosition(found)); }
    }}
    create={async () => {
      if (!database || !uid) return;
      const target = showcaseMetadata[graph.id] ? graph : activePublicGraph;
      const start = target.id === graph.id ? cursorRef.current : initialPosition(target);
      if (target.id !== graph.id) { setGraphId(target.id); move(start); }
      const id = await createRoom(database, uid, target.id, start);
      setRoomId(id);
    }} join={join} leave={async () => {
      if (!database || !uid || !roomId) return;
      await removeMember(database, roomId, uid);
      setRoom(undefined); setRoomId(undefined);
    }} kick={async (member) => {
      if (database && roomId) await removeMember(database, roomId, member);
    }}/>;

  const invite = new URLSearchParams(location.search).get("room");
  const Media = mediaIcons[graph.kind];
  const suggestions = promptsFor(graph, effective);
  const heroProgress = graph.duration ? Math.min(100, Math.round((effective / graph.duration) * 100)) : 0;
  const headerViewLabel = view === "reader" ? "PDF / EPUB Reader" : view === "compiler" ? "Compiler Studio" : view === "rooms" ? "Sync rooms" : graph.title;
  const statusTone = !online ? "offline" : forceDeviceOnly ? "local" : cloudEnabled ? "hybrid" : "offline";
  const sourceChip: PositionSourceChip = roomCapped
    ? { label: "Room cap active", tone: "room" }
    : positionOrigin === "auto" && autoSourceLabel
      ? { label: autoSourceLabel, tone: "auto" }
      : positionOrigin === "resumed"
        ? { label: "Resumed", tone: "resumed" }
        : { label: "Manual", tone: "manual" };

  const handoffUrl = useMemo(() => {
    const url = new URL(location.origin + location.pathname);
    if (roomId) url.searchParams.set("room", roomId);
    else {
      url.searchParams.set("graph", graph.id);
      url.searchParams.set("pos", String(Math.floor(effective)));
    }
    return url.href;
  }, [graph.id, effective, roomId]);
  const qrMatrix = useMemo(() => (handoffOpen ? encodeQrMatrix(handoffUrl) : undefined), [handoffOpen, handoffUrl]);

  return <div className={"studio-shell" + (globalDrop ? " is-file-drop" : "")}
    onDragOver={(event) => {
      if (event.dataTransfer.types.includes("Files")) { event.preventDefault(); setGlobalDrop(true); }
    }}
    onDragLeave={(event) => {
      if (event.currentTarget === event.target) setGlobalDrop(false);
    }}
    onDrop={(event) => {
      setGlobalDrop(false);
      const file = event.dataTransfer.files?.[0];
      if (!file) return;
      // Let dedicated dropzones inside Reader/Compiler handle drops targeting them directly.
      if ((event.target as HTMLElement | null)?.closest(".upload-drop")) return;
      event.preventDefault();
      handleGlobalFile(file);
    }}>
    {globalDrop && <div className="global-drop-veil" aria-hidden="true">
      <div className="global-drop-card">
        <BookOpen size={24}/>
        <strong>Drop a PDF, EPUB, VTT, or SRT anywhere</strong>
        <span>Books open immediately in CueLock Reader · Subtitles load into Compiler Studio</span>
      </div>
    </div>}
    <header className="studio-header">
      <button type="button" className="mobile-library quiet" onClick={() => setLibraryOpen(!libraryOpen)} aria-label="Toggle library"><LibraryBig size={19}/></button>
      <button className="plain" type="button" onClick={() => setView("watch")} aria-label="CueLock home"><Brand/></button>
      <div className="header-divider"/>
      <span className="header-context">Companion Studio <span className="header-crumb-sep" aria-hidden="true">/</span> <strong>{headerViewLabel}</strong></span>
      <div className="header-actions">
        <NanoButton manager={manager}/>
        {view === "watch" && <div className="handoff-anchor">
          <button className="quiet" type="button" aria-label="Continue on phone" aria-pressed={handoffOpen}
            title="Scan QR or copy deep link to continue at this exact position on your phone"
            onClick={() => setHandoffOpen((v) => !v)}>
            <QrCode size={15}/><span className="toolbar-label">Phone</span>
          </button>
          {handoffOpen && <div className="panel handoff-popover" role="dialog" aria-label="Continue on phone">
            <div className="handoff-head">
              <strong>Continue on phone</strong>
              <button type="button" className="quick-banner-close" aria-label="Close" onClick={() => setHandoffOpen(false)}><X size={14}/></button>
            </div>
            <p className="muted">Scan to open <strong>{graph.title}</strong> locked at <strong>{formatPosition(effective, graph.kind)}</strong>.</p>
            {qrMatrix && <div className="qr-frame">
              <svg viewBox={`0 0 ${qrMatrix.length + 4} ${qrMatrix.length + 4}`} width="164" height="164" role="img" aria-label="QR code for phone handoff">
                <rect width={qrMatrix.length + 4} height={qrMatrix.length + 4} fill="#ffffff"/>
                {qrMatrix.map((row, r) => row.map((dark, c) => dark ? <rect key={`${r}-${c}`} x={c + 2} y={r + 2} width="1" height="1" fill="#1c1b18"/> : null))}
              </svg>
            </div>}
            <button type="button" className="quiet step-btn handoff-copy" onClick={() => {
              void navigator.clipboard.writeText(handoffUrl).then(() => {
                setCopiedHandoff(true);
                setTimeout(() => setCopiedHandoff(false), 1800);
              }).catch(() => undefined);
            }}>{copiedHandoff ? <Check size={14}/> : <Copy size={14}/>} {copiedHandoff ? "Handoff link copied" : "Copy handoff link"}</button>
            <div className="shortcut-hint">Shortcuts: <kbd>/</kbd> Ask · <kbd>[</kbd><kbd>]</kbd> Nudge · <kbd>I</kbd> Inspector</div>
          </div>}
        </div>}
        {(view === "watch" || view === "reader") && <button className="quiet" type="button" onClick={() => setInspect(!inspect)} aria-pressed={inspect}>
          <SlidersHorizontal size={15}/><span className="toolbar-label">Inspector</span></button>}
      </div>
    </header>
    <aside className={"studio-sidebar" + (libraryOpen ? " open" : "")} aria-label="Library">
      <div className="sidebar-head"><span><LibraryBig size={17}/> Library</span><button className="plain mobile-library" aria-label="Close library" type="button" onClick={() => setLibraryOpen(false)}><PanelLeftClose size={17}/></button></div>
      <div className="sidebar-label">Media</div>
      <nav aria-label="Media library">
        {catalog.map((item) => {
          const Icon = mediaIcons[item.kind];
          return <button className="library-item" type="button" key={item.id} aria-current={view === "watch" && item.id === graph.id ? "page" : undefined} onClick={() => select(item)}>
            <Icon size={17}/><span>{item.title}</span>{view === "watch" && item.id === graph.id && <span className="selection-dot"/>}
          </button>;
        })}
      </nav>
      <div className="sidebar-label tools-label">Workspace</div>
      <nav aria-label="Workspace tools">
        <button type="button" className="library-item" aria-current={view === "reader" ? "page" : undefined}
          onClick={() => { setView("reader"); setLibraryOpen(false); }}>
          <BookOpen size={17}/><span>PDF / EPUB Reader</span>{view === "reader" && <span className="selection-dot"/>}
        </button>
        <button type="button" className="library-item" aria-current={view === "compiler" ? "page" : undefined}
          onClick={() => { setView("compiler"); setLibraryOpen(false); }}>
          <CloudUpload size={17}/><span>Compiler Studio</span>{view === "compiler" && <span className="selection-dot"/>}
        </button>
        <button type="button" className="library-item" aria-current={view === "rooms" ? "page" : undefined}
          onClick={() => { setView("rooms"); setLibraryOpen(false); }}>
          <Users size={17}/><span>Sync rooms</span>{view === "rooms" && <span className="selection-dot"/>}
        </button>
      </nav>
      <div className="sidebar-footer">
        <button type="button" className="bridge-toggle" aria-pressed={bridgeEnabled} onClick={() => setBridgeEnabled((v) => !v)}>
          <MonitorPlay size={15}/>
          <span>{bridgeEnabled ? "Desktop sync active" : "Sync VLC / mpv"}</span>
        </button>
        {bridgeNote && <p className="bridge-note" role="status">{bridgeNote}</p>}
        <div className={"sidebar-status status-" + statusTone}>
          <span className="status-dot" aria-hidden="true"/>
          <div>
            <strong>{!online ? "Offline · Device-only" : forceDeviceOnly ? "Device-only test" : cloudEnabled ? "Firebase AI Logic" : "Local library"}</strong>
            <span>{!online ? "On-device Nano & guard" : forceDeviceOnly ? "Cloud calls paused" : cloudEnabled ? "Hybrid Nano + Cloud" : "Sample catalog ready"}</span>
          </div>
        </div>
      </div>
    </aside>
    <main className="studio-main">
      {status && <p className="status-strip" role="status">{status}</p>}
      {view === "reader" ? <div className="workspace-view">
        <div className="main-heading">
          <div><span className="workspace-context"><BookOpen size={14}/> Local reader</span><h1>PDF &amp; EPUB Reader</h1></div>
        </div>
        <BookReader
          catalog={catalog}
          manager={manager}
          review={adjudicator}
          online={effectiveOnline}
          inspect={inspect}
          forceDeviceOnly={forceDeviceOnly}
          onToggleDeviceOnly={setForceDeviceOnly}
          initialFile={readerDropFile}
          onSendToCompiler={(file, title) => { setCompilerPrefill({ file, title }); setView("compiler"); }}
          onAskGraph={(target, pos, question, signal, priorTurn) =>
            router.ask({ graph: target, position: pos, question, signal, priorTurn, online: effectiveOnline, deviceOnly: forceDeviceOnly })}
        />
      </div> : view === "compiler" ? <div className="workspace-view">
        <div className="main-heading">
          <div><span className="workspace-context"><CloudUpload size={15}/> Cloud compiler</span><h1>Compiler Studio</h1></div>
        </div>
        <CompilerStudio uid={uid} config={config} privateGraphs={privateGraphs} prefill={compilerPrefill} onOpenGraph={select} saved={(newGraph, message) => {
          setGraphs((current) => [...current.filter((item) => item.id !== newGraph.id), newGraph]);
          setCompilerPrefill(undefined);
          if (!roomId) { select(newGraph); setStatus(message); }
        }}/>
      </div> : view === "rooms" ? <div className="workspace-view">
        <div className="main-heading">
          <div><span className="workspace-context"><Users size={15}/> Group watch</span><h1>Sync rooms</h1></div>
        </div>
        {invite && !roomId && uid && <button type="button" className="primary invite-btn" onClick={() => void join(invite).catch((error: Error) => setStatus(error.message))}>Join invited room</button>}
        <div className="tool-columns">
          {roomPanel}
          <aside className="panel info-card">
            <div className="section-heading"><div className="section-icon"><ShieldCheck size={18}/></div><h2>Slowest-viewer boundary</h2></div>
            <p className="muted">Watch a film, read a novel, or follow a lecture together without spoiling anyone who is behind.</p>
            <ul className="feature-list">
              <li><strong>Automatic group cap:</strong> CueLock computes the minimum active cursor across everyone in the room and slices facts, cards, and AI answers there.</li>
              <li><strong>Live Firestore sync:</strong> Moving your slider updates your cursor with server timestamps (<code>serverTimestamp()</code>); inactive ghosts expire after two hours.</li>
              <li><strong>Zero-account invite:</strong> Share the link or room code — guests join anonymously and immediately inherit the safe boundary.</li>
            </ul>
          </aside>
        </div>
      </div> : <>
        <div className="main-heading"><div><span className="workspace-context"><ScanLine size={14}/> Watch & read</span><h1>Story companion</h1></div>
          <button className="quiet mobile-library" type="button" onClick={() => setLibraryOpen(!libraryOpen)}>Media <ChevronDown size={15}/></button>
        </div>
        {showTour && !roomId && <div className="tour-strip" role="region" aria-label="Quick demo">
          <span><Sparkles size={14}/> <strong>Try the spoiler boundary:</strong> Test an unrevealed secret identity at Ch. 26 with live Firewall X-Ray.</span>
          <div className="tour-actions">
            <button type="button" className="quick-banner-go" onClick={runGuidedDemo}>Run 1-click demo</button>
            <button type="button" className="quick-banner-close" aria-label="Dismiss tip" onClick={dismissTour}><X size={14}/></button>
          </div>
        </div>}
        <div className="studio-columns">
          <div className="story-column">
            <article className={"media-hero panel" + (effective < position ? " is-capped" : "")} style={{ "--hero-progress": heroProgress + "%" } as CSSProperties}>
              <div className="media-body">
                <div className="media-top">
                  <div className="media-meta"><Media size={13}/>{metadata?.label ?? graph.kind}</div>
                  <span className="media-stat">{slice.entities.length} revealed · {heroProgress}%</span>
                </div>
                <div className="media-copy"><h2>{graph.title}</h2>{metadata && <p>{metadata.description}</p>}</div>
                <div className="media-footer">
                  <span className="boundary-pill"><ShieldCheck size={14}/> Safe through {formatPosition(effective, graph.kind)}</span>
                  <div className="media-footer-links">
                    {graph.kind === "lecture" && <button type="button" className="quiet step-btn lecture-quiz-btn"
                      onClick={() => triggerAsk(`Create a quick 3-question checkpoint quiz covering ONLY the concepts explained through ${formatPosition(effective, graph.kind)}. Keep answers brief so I can test myself.`)}>
                      <GraduationCap size={13}/> Checkpoint quiz
                    </button>}
                    {metadata && <a href={metadata.source} target="_blank" rel="noreferrer"><Link2 size={13}/> {graph.kind === "book" ? "Read source" : "Open source"}</a>}
                  </div>
                </div>
              </div>
              <div className={"media-art media-" + graph.kind + (heroClassById[graph.id] ?? "")} aria-hidden="true"><Media size={34}/></div>
            </article>
            <CursorControl graph={graph} position={position} effective={effective} change={(val) => move(val, "manual")} settle={settle}
              sourceChip={sourceChip} safetyMargin={safetyMargin} onToggleSafetyMargin={setSafetyMargin} roomCapped={roomCapped}
              onSnapScreen={handleSnapScreen} snapping={snapping} onFindPlace={startFindPlace}/>
            <PreviouslyOn graph={graph} effective={effective} resumeBaseline={resumeBaseline} onAsk={triggerAsk}/>
            <CastCards key={"cast-" + graph.id} slice={slice} heading={graph.kind === "lecture" ? "Concepts covered so far" : "Revealed so far"}
              lockedAliases={graph.kind !== "lecture"} onAsk={triggerAsk}/>
            <LoreMap key={"map-" + graph.id} slice={slice} onAsk={triggerAsk}/>
          </div>
          <div className="assist-column">
            <AskPanel key={graph.id} contextKey={graph.id} position={effective} inspect={inspect} offline={!effectiveOnline}
              queuedPrompt={queuedPrompt} draftPrompt={draftPrompt} deviceOnlyOverride={forceDeviceOnly} onToggleDeviceOnly={setForceDeviceOnly}
              suggestions={suggestions} xray={xray} onJumpToPosition={jumpFromLocator} request={(question, signal, priorTurn) =>
                router.ask({ graph, position: effective, question, signal, priorTurn, online: effectiveOnline, deviceOnly: forceDeviceOnly })}/>
            {roomId && roomPanel}
            {!roomId && <div className="assistant-note"><Cpu size={14}/> {forceDeviceOnly ? "Device-only override active · On-device Nano only" : !online ? "Offline · On-device Nano & local guard" : cloudEnabled ? "On-device Nano · Cloud fallback ready" : "Sample library · Local evidence"}</div>}
          </div>
        </div>
      </>}
    </main>
  </div>;
}
