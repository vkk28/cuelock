import { ChevronDown, CloudUpload, FlaskConical, LibraryBig, Link2, PanelLeftClose, ScanLine, ShieldCheck, SlidersHorizontal, Users } from "lucide-react";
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

export function Studio() {
  const [view, setView] = useState<View>("watch");
  const [graphs, setGraphs] = useState<LoreGraphV25[]>([]);
  const [graphId, setGraphId] = useState(initial.id);
  const [position, setPosition] = useState(initialPosition(initial));
  const [inspect, setInspect] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [config, setConfig] = useState(defaultConfig);
  const [uid, setUid] = useState<string>();
  const [roomId, setRoomId] = useState<string>();
  const [room, setRoom] = useState<Room>();
  const [status, setStatus] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [online, setOnline] = useState(navigator.onLine);
  const cursorRef = useRef(position);
  const autoJoined = useRef(false);
  const catalog = useMemo(() => {
    const entries = new Map([...showcaseGraphs, ...graphs].map((item) => [item.id, item]));
    const featured = config.featuredGraphIds.flatMap((id) => entries.has(id) ? [entries.get(id)!] : []);
    const featuredIds = new Set(featured.map((item) => item.id));
    return [...featured, ...[...entries.values()].filter((item) => !featuredIds.has(item.id))];
  }, [config.featuredGraphIds, graphs]);
  const graph = catalog.find((candidate) => candidate.id === graphId) ?? initial;
  const metadata = showcaseMetadata[graph.id];
  const effective = Math.min(position, room ? activeRoomCursor(room, now) ?? position : position);
  const slice = useMemo(() => temporalSlice(graph, effective), [graph, effective]);
  const { cloudFallbackModel, maxOutputTokens } = config;
  const manager = useMemo(() => new ModelManager(ai, { cloudFallbackModel, maxOutputTokens }, cloudEnabled), [cloudFallbackModel, maxOutputTokens]);
  const router = useMemo(() => createRouter(manager, cloudEnabled ? createAdjudicator(ai, config) : undefined, config), [manager, config]);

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

  const roomPanel = <RoomPanel enabled={Boolean(database && uid)} roomId={roomId} room={room} uid={uid} now={now}
    create={async () => {
      if (!database || !uid) return;
      if (!showcaseMetadata[graph.id]) throw new Error("Choose a public title before starting a room.");
      const id = await createRoom(database, uid, graph.id, cursorRef.current);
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
  const suggestions = graph.id === "tears-of-steel-cc" ? ["Recap what happened so far", "Who is Celia?", "What do we know about Thom?"] :
    ["Recap what happened so far", graph.kind === "lecture" ? "What have we learned?" : "Who appears at this point?"];

  return <div className="studio-shell">
    <header className="studio-header">
      <button type="button" className="mobile-library quiet" onClick={() => setLibraryOpen(!libraryOpen)} aria-label="Toggle library"><LibraryBig size={19}/></button>
      <button className="plain" type="button" onClick={() => setView("watch")} aria-label="CueLock home"><Brand/></button>
      <div className="header-divider"/><span className="header-context">Companion Studio</span>
      <div className="header-actions">
        <NanoButton manager={manager}/>
        <button className="quiet" type="button" onClick={() => setInspect(!inspect)} aria-pressed={inspect}>
          <SlidersHorizontal size={16}/><span className="toolbar-label">Inspector</span></button>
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
          onClick={() => { setView("compiler"); setLibraryOpen(false); }}><CloudUpload size={17}/> Compiler Studio</button>
        <button type="button" className="library-item" aria-current={view === "rooms" ? "page" : undefined}
          onClick={() => { setView("rooms"); setLibraryOpen(false); }}><Users size={17}/> Sync rooms</button>
      </nav>
      <div className="sidebar-status"><ShieldCheck size={16}/><span>{!online ? "Offline" : cloudEnabled ? "Firebase AI Logic" : "Local library"}</span></div>
    </aside>
    <main className="studio-main">
      {status && <p className="status-strip" role="status">{status}</p>}
      {view === "compiler" ? <CompilerStudio uid={uid} config={config} saved={(newGraph, message) => {
        setGraphs((current) => [...current.filter((item) => item.id !== newGraph.id), newGraph]);
        if (!roomId) { select(newGraph); setStatus(message); }
      }}/> : view === "rooms" ? <div className="room-view">
        <h1>Sync rooms</h1><p className="muted">Share a position with other viewers and explore the story together.</p>
        {invite && !roomId && uid && <button type="button" className="primary" onClick={() => void join(invite).catch((error: Error) => setStatus(error.message))}>Join invited room</button>}
        {roomPanel}
      </div> : <>
        <div className="main-heading"><div><span className="workspace-context"><ScanLine size={15}/> Watch & read</span><h1>Story companion</h1></div>
          <button className="quiet mobile-library" type="button" onClick={() => setLibraryOpen(!libraryOpen)}>Media <ChevronDown size={15}/></button>
        </div>
        <div className="studio-columns">
          <div className="story-column">
            <article className={"media-hero media-" + graph.kind + (graph.id === initial.id ? " media-hero-bridge" : "")}>
              <div className="media-meta"><Media size={15}/>{metadata?.label ?? graph.kind.toUpperCase()}</div>
              <div className="media-copy"><h2>{graph.title}</h2>{metadata && <p>{metadata.description}</p>}</div>
              <div className="media-footer"><span><ShieldCheck size={15}/> Through {formatPosition(effective, graph.kind)}</span>
                {metadata && <a href={metadata.source} target="_blank" rel="noreferrer"><Link2 size={14}/> {graph.kind === "book" ? "Read source" : "Open source"}</a>}</div>
            </article>
            <CursorControl graph={graph} position={position} effective={effective} change={move} settle={settle}/>
            <CastCards key={"cast-" + graph.id} slice={slice} lockedAliases={graph.kind !== "lecture"}/>
            <LoreMap key={"map-" + graph.id} slice={slice}/>
          </div>
          <div className="assist-column">
            <AskPanel key={graph.id} contextKey={graph.id} position={effective} inspect={inspect} offline={!cloudEnabled || !online}
              suggestions={suggestions} request={(question, signal, priorTurn) =>
                router.ask({ graph, position: effective, question, signal, priorTurn, online: cloudEnabled && online })}/>
            {roomId && roomPanel}
            {!roomId && <div className="assistant-note"><FlaskConical size={15}/> {cloudEnabled ? "Firebase AI Logic · Hybrid inference" : "Sample library · Local evidence"}</div>}
          </div>
        </div>
      </>}

    </main>
  </div>;
}
