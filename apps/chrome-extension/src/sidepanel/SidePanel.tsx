import { Activity, CirclePause, Clapperboard, LockKeyhole, Settings2, ShieldCheck } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { showcaseGraphs, showcaseMetadata, temporalSlice } from "@cuelock/core";
import type { LoreGraphV25 } from "@cuelock/core";
import { createAdjudicator, createRouter, defaultConfig, ModelManager, RollingMemory } from "@cuelock/hybrid-web";
import { AskPanel, Brand, CastCards, CursorControl, formatPosition, NanoButton } from "@cuelock/ui";
import type { VideoSnapshot } from "../messages";
import type { bootstrapSidePanel } from "./firebaseInit";
import { estimateOffset, newCaptions, panelMode } from "./session";

type Session = Awaited<ReturnType<typeof bootstrapSidePanel>>;
const defaultGraph = showcaseGraphs[0]!;
const startAt = (graph: LoreGraphV25) => showcaseMetadata[graph.id]?.initialCursor ?? 0;

export function SidePanel({ session }: { session: Session }) {
  const [graphs, setGraphs] = useState<LoreGraphV25[]>([]);
  const [graphId, setGraphId] = useState(defaultGraph.id);
  const [personalCursor, setPersonalCursor] = useState(startAt(defaultGraph));
  const [snapshot, setSnapshot] = useState<VideoSnapshot>();
  const [sync, setSync] = useState(true);
  const [adjustment, setAdjustment] = useState(0);
  const [automatic, setAutomatic] = useState(0);
  const [config, setConfig] = useState(defaultConfig);
  const [online, setOnline] = useState(navigator.onLine);
  const [inspect, setInspect] = useState(false);
  const [settings, setSettings] = useState(false);
  const [privateDrm, setPrivateDrm] = useState(session.keepDrmOnDevice);
  const [token, setToken] = useState("");
  const [status, setStatus] = useState("");
  const [videoStatus, setVideoStatus] = useState("Looking for a video…");
  const memory = useRef(new RollingMemory());
  const seen = useRef(new Set<string>());
  const last = useRef<{ mediaKey: string; position: number } | undefined>(undefined);
  const catalog = useMemo(() => [...new Map([...showcaseGraphs, ...graphs].filter((item) => item.kind !== "book").map((item) => [item.id, item])).values()], [graphs]);
  const graph = catalog.find((item) => item.id === graphId);
  const position = snapshot && sync ? snapshot.position : personalCursor;
  const mode = panelMode(session.cloud, online, Boolean(snapshot?.protectedFrame), privateDrm);
  const { cloudFallbackModel, maxOutputTokens } = config;
  const manager = useMemo(() => new ModelManager(session.ai, { cloudFallbackModel, maxOutputTokens }, session.cloud), [session, cloudFallbackModel, maxOutputTokens]);
  const review = useMemo(() => session.cloud ? createAdjudicator(session.ai, config) : undefined, [session, config]);
  const router = useMemo(() => createRouter(manager, review, config), [manager, review, config]);
  const syncOffset = sync && snapshot ? automatic + adjustment : 0;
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
    async function readVideo(force = false) {
      if (busy || !running) return;
      busy = true;
      try {
        const tab = (await chrome.tabs.query({ active: true, currentWindow: true }))[0]?.id;
        if (tab === undefined) return;
        if (target !== tab) { target = tab; attempted = -1; setSnapshot(undefined); setAutomatic(0); }
        const request = { type: "CUEL_LOCK_READ" };
        let current: VideoSnapshot | null;
        try { current = await chrome.tabs.sendMessage(tab, request) as VideoSnapshot | null; }
        catch {
          if (attempted === tab && !force) return;
          attempted = tab;
          const result = await chrome.runtime.sendMessage({ type: "CUEL_LOCK_ATTACH", tabId: tab }) as { attached: boolean } | undefined;
          if (!result?.attached) { setVideoStatus("Click CueLock’s toolbar icon on a video tab to connect."); return; }
          current = await chrome.tabs.sendMessage(tab, request) as VideoSnapshot | null;
        }
        if (!running) return;
        if (!current) { setSnapshot(undefined); setVideoStatus("No video on this page."); return; }
        const previous = last.current;
        if (!previous || previous.mediaKey !== current.mediaKey || current.position < previous.position - 1) {
          memory.current.clear(); seen.current.clear(); setAutomatic(0);
          if (previous?.mediaKey !== current.mediaKey) setAdjustment(0);
        }
        last.current = { mediaKey: current.mediaKey, position: current.position };
        for (const caption of newCaptions(current.captions, seen.current)) memory.current.push(caption);
        if (graph) {
          const offset = estimateOffset(current, graph);
          if (offset !== undefined) setAutomatic(offset);
        }
        setSnapshot(current);
        setVideoStatus(current.paused ? "Video paused" : "Following video");
      } catch { if (running) setVideoStatus("Switch to a supported video tab."); }
      finally { busy = false; }
    }
    void readVideo(true);
    const timer = setInterval(() => void readVideo(), 1000);
    return () => { running = false; clearInterval(timer); };
  }, [graph]);

  async function saveToken() {
    if (token.trim()) await chrome.storage.local.set({ appCheckDebugToken: token.trim() });
    else await chrome.storage.local.remove("appCheckDebugToken");
    window.location.reload();
  }

  return <main className="side-panel">
    <header className="panel-header"><Brand/><div>
      <button className="quiet icon-button" type="button" aria-label="Hybrid Inspector" aria-pressed={inspect} onClick={() => setInspect(!inspect)}><Activity size={18}/></button>
      <button className="quiet icon-button" type="button" aria-label="Settings" aria-pressed={settings} onClick={() => setSettings(!settings)}><Settings2 size={18}/></button>
    </div></header>
    {settings && <section className="panel panel-settings">
      <h2>Settings</h2>
      <label className="check"><input type="checkbox" checked={privateDrm} onChange={(event) => {
        const value = event.target.checked;
        setPrivateDrm(value);
        void chrome.storage.local.set({ keepDrmOnDevice: value }).catch(() => setStatus("Could not save the setting."));
      }}/> Keep DRM captions on-device only</label>
      <form onSubmit={(event) => { event.preventDefault(); void saveToken().catch(() => setStatus("Could not change the token.")); }}>
        <label>App Check debug token <input type="password" value={token} placeholder={session.hasToken ? "Token saved" : "Enter a registered token"} onChange={(event) => setToken(event.target.value)}/></label>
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
      <label><Clapperboard size={17}/> Media <select aria-label="Current media" value={graphId} onChange={(event) => {
        const id = event.target.value;
        const selected = catalog.find((item) => item.id === id);
        setGraphId(id); setPersonalCursor(selected ? startAt(selected) : 0); setAutomatic(0); setAdjustment(0);
      }}>
        {catalog.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
        <option value="captions">Watched captions</option>
      </select></label>
      <div className="video-status"><CirclePause size={14}/><span>{videoStatus}</span>
        {snapshot?.protectedFrame && <span title="The frame is inaccessible or black"><LockKeyhole size={13}/> No frame capture</span>}</div>
      <div className="panel-actions">
        <label className="check"><input type="checkbox" checked={sync} onChange={(event) => {
          if (!event.target.checked) setPersonalCursor(effective);
          setSync(event.target.checked);
        }}/> Follow tab</label>
        {snapshot && sync && <>
          <button type="button" className="quiet" onClick={() => setAdjustment((value) => value - 30)}>−30 s</button>
          <button type="button" className="quiet" onClick={() => setAdjustment((value) => value + 30)}>+30 s</button>
          <strong>{formatPosition(effective, "video")}</strong>
        </>}
      </div>
    </section>
    {graph && (!snapshot || !sync) && <CursorControl graph={graph} position={effective} effective={effective} change={setPersonalCursor}/>}
    {slice && <CastCards key={"cast-" + graphId} slice={slice} lockedAliases={graph?.kind === "video"}/>}
    <AskPanel key={"ask-" + graphId} cancelOnForward={!sync || !snapshot || snapshot.paused} position={effective} contextKey={graphId + (snapshot?.mediaKey ?? "")} inspect={inspect} offline={mode.deviceOnly}
      request={(question, signal, priorTurn) => graph ?
        router.ask({ graph, question, signal, position: effective, online: mode.cloudAllowed, deviceOnly: mode.deviceOnly && Boolean(snapshot?.protectedFrame), priorTurn,
          captions: sync ? snapshot?.captions.map((item) => ({ ...item, position: item.position + syncOffset })) : undefined }) :
        memory.current.ask(question, position, { generation: manager, review, online: mode.cloudAllowed, signal })}/>
  </main>;
}
