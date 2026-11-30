import {
  ChevronDown, CloudUpload, Cpu, LibraryBig, Link2, PanelLeftClose,
  ScanLine, ShieldCheck, SlidersHorizontal, Users, WifiOff,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { showcaseGraphs, showcaseMetadata, temporalSlice } from "@cuelock/core";
import type { LoreGraphV25 } from "@cuelock/core";
import { createAdjudicator, createRouter, defaultConfig, ModelManager } from "@cuelock/hybrid-web";
import { AskPanel, Brand, CastCards, CursorControl, formatPosition, LoreMap, mediaIcons, NanoButton } from "@cuelock/ui";
import { ai, cloudEnabled, database, loadRemoteConfig, userSession } from "./firebase/init";
import { watchCatalog } from "./firebase/catalog";
import { CompilerStudio } from "./compiler-studio/CompilerStudio";
import { RoomPanel } from "./rooms/RoomPanel";
import { activeRoomCursor, createRoom, lookupRoom, removeMember, roomIdPattern, updateCursor, watchRoom } from "./rooms/service";
import type { Room } from "./rooms/service";

const initial = showcaseGraphs[0]!;
const initialPosition = (graph: LoreGraphV25) => showcaseMetadata[graph.id]?.initialCursor ?? 0;
type View = "watch" | "compiler" | "rooms";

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
  const [view, setView] = useState<View>("watch");
  const [graphs, setGraphs] = useState<LoreGraphV25[]>([]);
  const [graphId, setGraphId] = useState(initial.id);
  const [position, setPosition] = useState(initialPosition(initial));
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
  const effective = Math.min(position, room ? activeRoomCursor(room, now) ?? position : position);
  const slice = useMemo(() => temporalSlice(graph, effective), [graph, effective]);
  const { cloudFallbackModel, maxOutputTokens } = config;
  const manager = useMemo(() => new ModelManager(ai, { cloudFallbackModel, maxOutputTokens }, cloudEnabled), [cloudFallbackModel, maxOutputTokens]);
  const router = useMemo(() => createRouter(manager, cloudEnabled ? createAdjudicator(ai, config) : undefined, config), [manager, config]);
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

  function move(value: number) {
    cursorRef.current = value;
    setPosition(value);
  }

  function settle() {
    if (database && roomId && uid) void updateCursor(database, roomId, uid, cursorRef.current)
      .catch(() => setStatus("Could not sync your position."));
  }

  function select(item: LoreGraphV25) {
    if (roomId && item.id !== graphId) {
      setStatus("Leave your sync room before changing media.");
      return;
    }
    setStatus("");
    setGraphId(item.id);
    move(initialPosition(item));
    setView("watch");
    setLibraryOpen(false);
  }

  function triggerAsk(text: string) {
    promptCounter.current += 1;
    setQueuedPrompt({ id: promptCounter.current, text });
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

  return <div className="studio-shell">
    <header className="studio-header">
      <button type="button" className="mobile-library quiet" onClick={() => setLibraryOpen(!libraryOpen)} aria-label="Toggle library"><LibraryBig size={19}/></button>
      <button className="plain" type="button" onClick={() => setView("watch")} aria-label="CueLock home"><Brand/></button>
      <div className="header-divider"/><span className="header-context">Companion Studio</span>
      <div className="header-actions">
        <NanoButton manager={manager}/>
        {view === "watch" && <button className="quiet" type="button" onClick={() => setInspect(!inspect)} aria-pressed={inspect}>
          <SlidersHorizontal size={16}/><span className="toolbar-label">Inspector</span></button>}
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
        <button type="button" className="library-item" aria-current={view === "compiler" ? "page" : undefined}
          onClick={() => { setView("compiler"); setLibraryOpen(false); }}>
          <CloudUpload size={17}/><span>Compiler Studio</span>{view === "compiler" && <span className="selection-dot"/>}
        </button>
        <button type="button" className="library-item" aria-current={view === "rooms" ? "page" : undefined}
          onClick={() => { setView("rooms"); setLibraryOpen(false); }}>
          <Users size={17}/><span>Sync rooms</span>{view === "rooms" && <span className="selection-dot"/>}
        </button>
      </nav>
      <div className="sidebar-status">
        {!effectiveOnline ? <WifiOff size={16}/> : <ShieldCheck size={16}/>}
        <span>{!online ? "Offline · Device-only" : forceDeviceOnly ? "Device-only test" : cloudEnabled ? "Firebase AI Logic" : "Local library"}</span>
      </div>
    </aside>
    <main className="studio-main">
      {status && <p className="status-strip" role="status">{status}</p>}
      {view === "compiler" ? <div className="workspace-view">
        <div className="main-heading">
          <div><span className="workspace-context"><CloudUpload size={15}/> Cloud compiler</span><h1>Compiler Studio</h1></div>
        </div>
        <CompilerStudio uid={uid} config={config} privateGraphs={privateGraphs} onOpenGraph={select} saved={(newGraph, message) => {
          setGraphs((current) => [...current.filter((item) => item.id !== newGraph.id), newGraph]);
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
        <div className="main-heading"><div><span className="workspace-context"><ScanLine size={15}/> Watch & read</span><h1>Story companion</h1></div>
          <button className="quiet mobile-library" type="button" onClick={() => setLibraryOpen(!libraryOpen)}>Media <ChevronDown size={15}/></button>
        </div>
        <div className="studio-columns">
          <div className="story-column">
            <article className={"media-hero media-" + graph.kind + (heroClassById[graph.id] ?? "")}>
              <div className="media-meta"><Media size={15}/>{metadata?.label ?? graph.kind.toUpperCase()}</div>
              <div className="media-copy"><h2>{graph.title}</h2>{metadata && <p>{metadata.description}</p>}</div>
              <div className="media-footer"><span><ShieldCheck size={15}/> Through {formatPosition(effective, graph.kind)}</span>
                {metadata && <a href={metadata.source} target="_blank" rel="noreferrer"><Link2 size={14}/> {graph.kind === "book" ? "Read source" : "Open source"}</a>}</div>
            </article>
            <CursorControl graph={graph} position={position} effective={effective} change={move} settle={settle}/>
            <CastCards key={"cast-" + graph.id} slice={slice} lockedAliases={graph.kind !== "lecture"} onAsk={triggerAsk}/>
            <LoreMap key={"map-" + graph.id} slice={slice} onAsk={triggerAsk}/>
          </div>
          <div className="assist-column">
            <AskPanel key={graph.id} contextKey={graph.id} position={effective} inspect={inspect} offline={!effectiveOnline}
              queuedPrompt={queuedPrompt} deviceOnlyOverride={forceDeviceOnly} onToggleDeviceOnly={setForceDeviceOnly}
              suggestions={suggestions} request={(question, signal, priorTurn) =>
                router.ask({ graph, position: effective, question, signal, priorTurn, online: effectiveOnline, deviceOnly: forceDeviceOnly })}/>
            {roomId && roomPanel}
            {!roomId && <div className="assistant-note"><Cpu size={14}/> {forceDeviceOnly ? "Device-only override active · On-device Nano only" : !online ? "Offline · On-device Nano & local guard" : cloudEnabled ? "On-device Nano · Cloud fallback ready" : "Sample library · Local evidence"}</div>}
          </div>
        </div>
      </>}
    </main>
  </div>;
}
