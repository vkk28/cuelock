import { BookOpen, Check, ChevronRight, CircleHelp, Cpu, Film, Fingerprint, Globe2, GraduationCap, Layers3, LockKeyhole, MapPin, Network, Send, ShieldCheck, Sparkles, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { citationTag } from "@cuelock/core";
import type { Entity, LoreGraphV25, TemporalSlice } from "@cuelock/core";
import { sourceLabel } from "@cuelock/hybrid-web";
import type { Answer, ModelManager } from "@cuelock/hybrid-web";

export const mediaIcons = { video: Film, book: BookOpen, lecture: GraduationCap };
const entityIcons = { character: UserRound, concept: Layers3, place: MapPin, organization: Network };

export function Brand() {
  return <span className="brand"><span className="brand-icon"><Fingerprint size={23}/></span><span>CueLock<span className="brand-period">.</span></span></span>;
}

export function formatPosition(position: number, kind: LoreGraphV25["kind"]) {
  if (kind === "book") return "Ch. " + Math.floor(position);
  const seconds = Math.floor(Math.max(0, position));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return (hours ? hours + ":" + String(minutes).padStart(2, "0") : String(minutes)) + ":" + String(seconds % 60).padStart(2, "0");
}

export function CursorControl({ graph, position, effective, change, settle }: {
  graph: LoreGraphV25; position: number; effective: number; change: (position: number) => void; settle?: () => void;
}) {
  const isBook = graph.kind === "book";
  const progress = graph.duration ? Math.min(position / graph.duration * 100, 100) : 0;
  return <section className="panel cursor-panel">
    <div className="section-heading cursor-heading"><div className="section-icon"><LockKeyhole size={17}/></div>
      <div><h2>{isBook ? "Reading position" : "Playback position"}</h2><span className="muted">Answers stop at your position.</span></div>
      <strong className="cursor-time">{formatPosition(position, graph.kind)}</strong>
    </div>
    <input type="range" aria-label={isBook ? "Chapter" : "Playback position"} min={0} max={graph.duration} step={1}
      style={{ "--progress": progress + "%" } as CSSProperties} value={position} onChange={(event) => change(Number(event.target.value))}
      onPointerUp={settle} onKeyUp={settle}/>
    <div className="range-labels"><span>{formatPosition(0, graph.kind)}</span>
      {effective < position && <span className="accent">Room limit · {formatPosition(effective, graph.kind)}</span>}
      <span>{formatPosition(graph.duration, graph.kind)}</span>
    </div>
  </section>;
}

export function CastCards({ slice, lockedAliases }: { slice: TemporalSlice; lockedAliases?: boolean }) {
  const [showAll, setShowAll] = useState(false);
  const active = new Set(slice.presentEntityIds);
  const entities = [...slice.entities].sort((a, b) => Number(active.has(b.id)) - Number(active.has(a.id)));
  return <section className="cast-section">
    <div className="section-heading"><div className="section-icon"><Layers3 size={18}/></div><h2>Revealed so far</h2>
      {entities.length > 3 && <button type="button" className="quiet section-end" onClick={() => setShowAll(!showAll)}>
        {showAll ? "Show fewer" : "View all"} <ChevronRight size={15}/></button>}
    </div>
    {entities.length === 0 ? <p className="muted empty-card">Move your position forward to reveal the first details.</p> : <div className="cast-grid">
      {(showAll ? entities : entities.slice(0, 3)).map((entity) => <CastCard key={entity.id} entity={entity}
        active={active.has(entity.id)} showLocked={lockedAliases}/>)}
    </div>}
  </section>;
}

function CastCard({ entity, active, showLocked }: { entity: Entity; active: boolean; showLocked?: boolean }) {
  const Icon = entityIcons[entity.kind];
  return <article className={"panel cast-card" + (active ? " cast-active" : "")}>
    <div className="cast-top"><span className={"cast-avatar " + entity.kind}><Icon size={18}/></span>
      <span className="eyebrow">{entity.kind}</span></div>
    <h3>{entity.name}</h3>
    <p>{entity.facts.at(-1)?.text ?? "Introduced at this point in the story."}</p>
    <div className="alias-line">{entity.aliases.length ? entity.aliases.map((alias) => alias.name).join(" · ") :
      showLocked ? <><LockKeyhole size={12}/> Future aliases [LOCKED]</> : null}</div>
  </article>;
}

function points(entities: Entity[]): Map<string, { x: number; y: number }> {
  if (entities.length === 1 && entities[0]) return new Map([[entities[0].id, { x: 50, y: 50 }]]);
  return new Map(entities.map((entity, index) => {
    const angle = (2 * Math.PI * index) / entities.length - Math.PI / 2;
    return [entity.id, { x: 50 + Math.cos(angle) * 32, y: 50 + Math.sin(angle) * 31 }];
  }));
}

export function LoreMap({ slice }: { slice: TemporalSlice }) {
  const [selected, setSelected] = useState<string>();
  const [fusions, setFusions] = useState<{ id: string; name: string; from: { x: number; y: number }; to: { x: number; y: number } }[]>([]);
  const visible = slice.entities.slice(0, 12);
  const coordinates = points(visible);
  const prior = useRef({ visible, coordinates });
  useEffect(() => {
    const current = points(slice.entities.slice(0, 12));
    const moves = slice.mergedPairs.flatMap(({ fromId, toId }) => {
      const source = prior.current.visible.find((item) => item.id === fromId);
      const from = prior.current.coordinates.get(fromId);
      const to = current.get(toId);
      return source && from && to ? [{ id: fromId, name: source.name, from, to }] : [];
    });
    prior.current = { visible: slice.entities.slice(0, 12), coordinates: current };
    setFusions(moves);
  }, [slice.entities, slice.mergedPairs]);
  const chosen = visible.find((entity) => entity.id === selected);
  return <section className="panel lore-map">
    <div className="section-heading"><div className="section-icon"><Network size={18}/></div><h2>Lore map</h2>
      <span className="section-end muted">{slice.relationships.length} revealed {slice.relationships.length === 1 ? "connection" : "connections"}</span></div>
    {visible.length === 0 ? <p className="muted">Connections appear as the story reveals them.</p> : <div className="map-canvas">
      <svg className="map-edges" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
        {slice.relationships.map((edge) => {
          const a = coordinates.get(edge.fromId);
          const b = coordinates.get(edge.toId);
          return a && b ? <line key={JSON.stringify(edge)} x1={a.x} y1={a.y} x2={b.x} y2={b.y} vectorEffect="non-scaling-stroke"/> : null;
        })}
      </svg>
      {visible.map((entity) => {
        const position = coordinates.get(entity.id);
        const Icon = entityIcons[entity.kind];
        return <button className="map-node" key={entity.id} aria-pressed={selected === entity.id} type="button" onClick={() => setSelected(selected === entity.id ? undefined : entity.id)}
          style={{ left: position?.x + "%", top: position?.y + "%" }}><Icon size={14}/><span>{entity.name}</span></button>;
      })}
      {fusions.map(({ id, name, from, to }) => <span key={id} className="map-node map-fusion" aria-hidden="true" style={{
        "--from-x": from.x + "%", "--from-y": from.y + "%", "--to-x": to.x + "%", "--to-y": to.y + "%",
      } as CSSProperties}>{name}</span>)}
    </div>}
    {chosen && <div className="map-details"><strong>{chosen.name}</strong><p>{chosen.facts.at(-1)?.text ?? "Introduced at this point."}</p>
      {slice.relationships.filter((edge) => edge.toId === chosen.id || edge.fromId === chosen.id).map((edge) => {
        const from = slice.entities.find((entity) => entity.id === edge.fromId);
        const to = slice.entities.find((entity) => entity.id === edge.toId);
        return <div key={JSON.stringify(edge)} className="muted">{from?.name} · {edge.label} · {to?.name}</div>;
      })}</div>}
  </section>;
}

const fallbackPrompts = ["Recap what happened so far", "Who is in the current scene?", "What do we know so far?"];
interface Turn { question: string; answer: Answer; position: number; context: string }

export function AskPanel({ position, contextKey, request, suggestions = fallbackPrompts, inspect, offline, cancelOnForward = true }: {
  position: number; contextKey: string; request: (text: string, signal: AbortSignal, prior?: string) => Promise<Answer>;
  suggestions?: string[]; inspect?: boolean; offline?: boolean; cancelOnForward?: boolean;
}) {
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState("");
  const controller = useRef<AbortController | undefined>(undefined);
  const results = useRef<HTMLDivElement>(null);
  const shown = turns.filter((turn) => turn.context === contextKey && turn.position <= position);
  const lastPosition = useRef(position);
  const lastContext = useRef(contextKey);
  useEffect(() => {
    const reset = contextKey !== lastContext.current || position < lastPosition.current ||
      (cancelOnForward && position > lastPosition.current);
    lastPosition.current = position;
    lastContext.current = contextKey;
    if (!reset) return;
    controller.current?.abort();
    setBusy(undefined);
    setError("");
    setTurns((current) => current.filter((turn) => turn.context === contextKey && turn.position <= position));
  }, [position, contextKey, cancelOnForward]);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => { if (results.current) results.current.scrollTop = results.current.scrollHeight; }, [turns, busy]);

  async function ask(value: string) {
    const text = value.trim();
    if (!text) return;
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    const last = shown.findLast((turn) => !turn.answer.guarded)?.answer.text;
    setQuestion(""); setBusy(text); setError("");
    try {
      const answer = await request(text, current.signal, last);
      if (!current.signal.aborted) setTurns((history) => [...history.slice(-19), { question: text, answer, position, context: contextKey }]);
    } catch {
      if (!current.signal.aborted) setError("Could not complete the request. Try again.");
    } finally {
      if (controller.current === current) setBusy(undefined);
    }
  }

  return <section className="panel assistant-panel">
    <div className="assistant-heading"><span className="assistant-avatar"><Sparkles size={20}/></span>
      <div><h2>Ask CueLock</h2><span className="muted">Grounded in what you’ve reached</span></div>
      <span className="assistant-online" title={offline ? "Device-only mode" : "Hybrid mode"}><ShieldCheck size={19}/></span>
    </div>
    <div className="assistant-results" ref={results} aria-live="polite">
      {!shown.length && !busy && <div className="assistant-empty">
        <span className="assistant-orbit"><Sparkles size={25}/></span><strong>Curious about something?</strong>
        <p>Ask about a character, a scene, or what happened so far.</p>
      </div>}
      {shown.map((turn, index) => <div className="turn" key={index}><div className="question-bubble">{turn.question}</div>
        <div className="answer-bubble"><p>{turn.answer.text}</p><span className="source-pill">
          {turn.answer.source === "ON_DEVICE" ? <Cpu size={12}/> : turn.answer.source === "IN_CLOUD" ? <Globe2 size={12}/> : <ShieldCheck size={12}/>}
          {sourceLabel(turn.answer.source)}</span>
          {!turn.answer.guarded && turn.answer.citations.map((id) => <span className="citation" key={id}>[{citationTag(id)}]</span>)}
        </div>
      </div>)}
      {busy && <div className="turn"><div className="question-bubble">{busy}</div><div className="answer-bubble muted">Checking revealed context…</div></div>}
      {error && <p role="status">{error}</p>}
    </div>
    {!shown.length && !busy && <div className="suggestions" aria-label="Suggested questions">{suggestions.map((item) =>
      <button type="button" key={item} onClick={() => void ask(item)}>{item}<ChevronRight size={14}/></button>)}
    </div>}
    {inspect && <Inspector answers={shown.map((turn) => turn.answer)}/>}
    <form className="ask-form" onSubmit={(event) => { event.preventDefault(); void ask(question); }}>
      <input aria-label="Ask a question" placeholder="Ask about this point…" maxLength={960} value={question} onChange={(event) => setQuestion(event.target.value)}/>
      <button className="send" type="submit" aria-label="Send question" disabled={!question.trim()}><Send size={17}/></button>
    </form>
    <div className="assistant-footer"><LockKeyhole size={13}/> Your position sets the answer boundary</div>
  </section>;
}

export function Inspector({ answers }: { answers: Answer[] }) {
  const last = answers.findLast((answer) => !answer.guarded);
  return <aside className="inspector" aria-label="Hybrid Inspector">
    <div className="section-heading"><Cpu size={16}/><h3>Hybrid Inspector</h3></div>
    <dl>
      <dt>Inference source</dt><dd>{last?.source ?? "—"}</dd>
      <dt>Model</dt><dd>{last?.model ?? "—"}</dd>
      <dt>First token / total</dt><dd>{Math.round(last?.ttftMs ?? 0) || "—"} / {Math.round(last?.latencyMs ?? 0) || "—"} ms</dd>
      <dt>Input / output tokens</dt><dd>{last?.promptTokens ?? "—"} / {last?.outputTokens ?? "—"}</dd>
    </dl>
    {answers.length > 0 && <div className="ledger" aria-label="Routing history">
      {answers.slice(-8).map((answer, index) => <span className="source-pill" key={index}>{sourceLabel(answer.source)}</span>)}
    </div>}
  </aside>;
}

export function NanoButton({ manager }: { manager: ModelManager }) {
  const [status, setStatus] = useState("checking");
  const [progress, setProgress] = useState<number>();
  const active = useRef<ModelManager | undefined>(undefined);
  useEffect(() => {
    active.current = manager;
    setStatus("checking");
    setProgress(undefined);
    void manager.availability().then((value) => { if (active.current === manager) setStatus(value); }, () => {
      if (active.current === manager) setStatus("unavailable");
    });
    return () => { active.current = undefined; };
  }, [manager]);
  const pending = status === "enabling" || status === "downloading-now";
  return <button className="quiet nano" type="button" disabled={pending || ["checking", "unavailable", "enabled"].includes(status)}
    title={status === "unavailable" ? "This Chrome profile does not expose Gemini Nano" :
      pending ? "Chrome is preparing the on-device model. The first download can take several minutes." : "Initialize the Chrome on-device models"}
    onClick={() => {
      setProgress(undefined);
      setStatus(status === "downloadable" || status === "downloading" ? "downloading-now" : "enabling");
      void manager.enableOnDeviceAI((value) => { if (active.current === manager) setProgress(value); }).then((ready) => {
        if (active.current === manager) setStatus(ready ? "enabled" : "failed");
      }, () => { if (active.current === manager) setStatus("failed"); });
    }}>
    {status === "enabled" ? <Check size={16}/> : status === "unavailable" ? <CircleHelp size={16}/> : <Cpu size={16}/>}
    {status === "enabled" ? "Nano ready" : status === "unavailable" ? "Nano unavailable" : status === "failed" ? "Retry Nano setup" : pending ?
      (status === "downloading-now" ? "Downloading Nano" : "Enabling Nano") + (progress === undefined ? "…" : " " + Math.round(progress * 100) + "%") : "Enable On-Device Nano"}
  </button>;
}
