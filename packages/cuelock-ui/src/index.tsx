import {
  BookOpen, Check, ChevronRight, CircleHelp, Cpu, Film, Fingerprint, Globe2, GraduationCap,
  Layers3, LockKeyhole, MapPin, Network, RotateCcw, Send, ShieldCheck, Sparkles, UserRound, WifiOff,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { citationTag, pageToChapter, parseTimestamp } from "@cuelock/core";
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

export function CursorControl({ graph, position, effective, change, settle, compact }: {
  graph: LoreGraphV25; position: number; effective: number; change: (position: number) => void; settle?: () => void; compact?: boolean;
}) {
  const isBook = graph.kind === "book";
  const progress = graph.duration ? Math.min(position / graph.duration * 100, 100) : 0;
  const [jumpInput, setJumpInput] = useState("");
  const [pageInput, setPageInput] = useState("");
  const [totalPages, setTotalPages] = useState(() => String(Math.max(100, Math.round(graph.duration * 10))));
  const [jumpNote, setJumpNote] = useState("");

  useEffect(() => {
    setJumpInput("");
    setPageInput("");
    setTotalPages(String(Math.max(100, Math.round(graph.duration * 10))));
    setJumpNote("");
  }, [graph.id, graph.duration]);

  function apply(next: number) {
    const clamped = Math.max(0, Math.min(graph.duration, isBook ? Math.round(next) : next));
    change(clamped);
    settle?.();
  }

  function submitJump() {
    if (isBook) {
      const page = Number(pageInput);
      const pages = Number(totalPages);
      const chapter = pageToChapter(page, pages, Math.max(1, Math.round(graph.duration)));
      if (chapter === undefined) { setJumpNote("Enter a valid page number."); return; }
      apply(chapter);
      setJumpNote(`Page ${Math.round(page)} mapped to Ch. ${chapter}.`);
      setPageInput("");
      return;
    }
    const seconds = parseTimestamp(jumpInput);
    if (seconds === undefined) { setJumpNote("Use mm:ss or h:mm:ss (e.g. 1:30)."); return; }
    apply(seconds);
    setJumpNote("");
    setJumpInput("");
  }

  const step = isBook ? 1 : 30;
  return <section className="panel cursor-panel">
    <div className="section-heading cursor-heading"><div className="section-icon"><LockKeyhole size={17}/></div>
      <div><h2>{isBook ? "Reading position" : "Playback position"}</h2><span className="muted">Answers stop at your position.</span></div>
      <strong className="cursor-time">{formatPosition(position, graph.kind)}</strong>
    </div>
    <input id={"cursor-range-" + graph.id} name="cursorRange" type="range" aria-label={isBook ? "Chapter" : "Playback position"} min={0} max={graph.duration} step={1}
      style={{ "--progress": progress + "%" } as CSSProperties} value={position} onChange={(event) => change(Number(event.target.value))}
      onPointerUp={settle} onKeyUp={settle}/>
    <div className="range-labels"><span>{formatPosition(0, graph.kind)}</span>
      {effective < position && <span className="accent">Room limit · {formatPosition(effective, graph.kind)}</span>}
      <span>{formatPosition(graph.duration, graph.kind)}</span>
    </div>
    <div className={"cursor-tools" + (compact ? " compact" : "")}>
      <div className="cursor-steps">
        <button type="button" className="quiet step-btn" onClick={() => apply(position - step)}>{isBook ? "−1 Ch" : "−30 s"}</button>
        <button type="button" className="quiet step-btn" onClick={() => apply(position + step)}>{isBook ? "+1 Ch" : "+30 s"}</button>
      </div>
      <form className="cursor-jump" onSubmit={(event) => { event.preventDefault(); submitJump(); }}>
        {isBook ? <>
          <input id={"cursor-page-" + graph.id} name="bookPage" type="number" min={1} max={9999} aria-label="Book page number"
            placeholder="Page" value={pageInput} onChange={(event) => { setPageInput(event.target.value); setJumpNote(""); }}/>
          <span className="muted jump-sep">/</span>
          <input id={"cursor-total-pages-" + graph.id} name="bookTotalPages" type="number" min={1} max={9999} aria-label="Total book pages"
            title="Total pages in your edition" value={totalPages} onChange={(event) => setTotalPages(event.target.value)}/>
          <button type="submit" className="quiet step-btn" disabled={!pageInput.trim()}>Go</button>
        </> : <>
          <input id={"cursor-jump-" + graph.id} name="timestampJump" type="text" aria-label="Jump to timestamp"
            placeholder="e.g. 1:30" value={jumpInput} onChange={(event) => { setJumpInput(event.target.value); setJumpNote(""); }}/>
          <button type="submit" className="quiet step-btn" disabled={!jumpInput.trim()}>Go</button>
        </>}
      </form>
    </div>
    {jumpNote && <p className="muted jump-note" role="status">{jumpNote}</p>}
  </section>;
}

export function CastCards({ slice, lockedAliases, onAsk }: { slice: TemporalSlice; lockedAliases?: boolean; onAsk?: (prompt: string) => void }) {
  const [showAll, setShowAll] = useState(false);
  const active = new Set(slice.presentEntityIds);
  const entities = [...slice.entities].sort((a, b) => Number(active.has(b.id)) - Number(active.has(a.id)));
  return <section className="cast-section">
    <div className="section-heading"><div className="section-icon"><Layers3 size={18}/></div><h2>Revealed so far</h2>
      {entities.length > 3 && <button type="button" className="quiet section-end" onClick={() => setShowAll(!showAll)}>
        {showAll ? "Show fewer" : `View all (${entities.length})`} <ChevronRight size={15}/></button>}
    </div>
    {entities.length === 0 ? <p className="muted empty-card">Move your position forward to reveal the first details.</p> : <div className="cast-grid">
      {(showAll ? entities : entities.slice(0, 3)).map((entity) => <CastCard key={entity.id} entity={entity}
        active={active.has(entity.id)} showLocked={lockedAliases} onAsk={onAsk}/>)}
    </div>}
  </section>;
}

function CastCard({ entity, active, showLocked, onAsk }: { entity: Entity; active: boolean; showLocked?: boolean; onAsk?: (prompt: string) => void }) {
  const Icon = entityIcons[entity.kind];
  const prompt = entity.kind === "concept" ? `Explain ${entity.name} so far` : `Who is ${entity.name}?`;
  return <article className={"panel cast-card" + (active ? " cast-active" : "")}>
    <div className="cast-top"><span className={"cast-avatar " + entity.kind}><Icon size={18}/></span>
      <span className="eyebrow">{entity.kind}</span>
      {active && <span className="scene-pill" title="Present at current position">In scene</span>}
    </div>
    <h3>{entity.name}</h3>
    <p>{entity.facts.at(-1)?.text ?? "Introduced at this point in the story."}</p>
    <div className="cast-footer">
      <div className="alias-line">{entity.aliases.length ? entity.aliases.map((alias) => alias.name).join(" · ") :
        showLocked ? <><LockKeyhole size={12}/> Future aliases locked</> : null}</div>
      {onAsk && <button type="button" className="card-ask" onClick={() => onAsk(prompt)} aria-label={`Ask about ${entity.name}`}>
        Ask <ChevronRight size={13}/></button>}
    </div>
  </article>;
}

function points(entities: Entity[]): Map<string, { x: number; y: number }> {
  if (entities.length === 1 && entities[0]) return new Map([[entities[0].id, { x: 50, y: 50 }]]);
  return new Map(entities.map((entity, index) => {
    const angle = (2 * Math.PI * index) / entities.length - Math.PI / 2;
    return [entity.id, { x: 50 + Math.cos(angle) * 33, y: 50 + Math.sin(angle) * 32 }];
  }));
}

export function LoreMap({ slice, onAsk }: { slice: TemporalSlice; onAsk?: (prompt: string) => void }) {
  const [selected, setSelected] = useState<string>();
  const [fusions, setFusions] = useState<{ id: string; name: string; targetName: string; from: { x: number; y: number }; to: { x: number; y: number } }[]>([]);
  const visible = slice.entities.slice(0, 12);
  const coordinates = points(visible);
  const prior = useRef({ visible, coordinates });
  useEffect(() => {
    const current = points(slice.entities.slice(0, 12));
    const moves = slice.mergedPairs.flatMap(({ fromId, toId }) => {
      const source = prior.current.visible.find((item) => item.id === fromId);
      const target = slice.entities.find((item) => item.id === toId);
      const from = prior.current.coordinates.get(fromId);
      const to = current.get(toId);
      return source && target && from && to ? [{ id: fromId, name: source.name, targetName: target.name, from, to }] : [];
    });
    prior.current = { visible: slice.entities.slice(0, 12), coordinates: current };
    setFusions(moves);
  }, [slice.entities, slice.mergedPairs]);
  const chosen = visible.find((entity) => entity.id === selected);
  return <section className="panel lore-map">
    <div className="section-heading"><div className="section-icon"><Network size={18}/></div><h2>Lore map</h2>
      <span className="section-end muted">{slice.relationships.length} revealed {slice.relationships.length === 1 ? "connection" : "connections"}</span></div>
    {fusions.length > 0 && <div className="fusion-banner" role="status">
      <Sparkles size={14}/> Identity revealed: {fusions.map((item) => `${item.name} → ${item.targetName}`).join(", ")}
    </div>}
    {visible.length === 0 ? <p className="muted">Connections appear as the story reveals them.</p> : <div className="map-canvas">
      <svg className="map-edges" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
        {slice.relationships.map((edge) => {
          const a = coordinates.get(edge.fromId);
          const b = coordinates.get(edge.toId);
          const hot = selected !== undefined && (edge.fromId === selected || edge.toId === selected);
          return a && b ? <line key={JSON.stringify(edge)} className={hot ? "hot" : undefined} x1={a.x} y1={a.y} x2={b.x} y2={b.y} vectorEffect="non-scaling-stroke"/> : null;
        })}
      </svg>
      {slice.relationships.length <= 8 && slice.relationships.map((edge) => {
        const a = coordinates.get(edge.fromId);
        const b = coordinates.get(edge.toId);
        if (!a || !b) return null;
        const hot = selected !== undefined && (edge.fromId === selected || edge.toId === selected);
        return <span key={"lbl-" + edge.fromId + "-" + edge.toId + "-" + edge.label}
          className={"edge-label" + (hot ? " hot" : "")}
          style={{ left: ((a.x + b.x) / 2) + "%", top: ((a.y + b.y) / 2) + "%" }}>{edge.label}</span>;
      })}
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
    {chosen && <div className="map-details">
      <div className="map-details-head">
        <strong>{chosen.name}</strong>
        {onAsk && <button type="button" className="quiet step-btn" onClick={() => onAsk(chosen.kind === "concept" ? `Explain ${chosen.name} so far` : `Who is ${chosen.name}?`)}>
          Ask about {chosen.name} <ChevronRight size={14}/></button>}
      </div>
      {chosen.facts.length ? chosen.facts.map((fact) => <p key={fact.id}>{fact.text}</p>) : <p>Introduced at this point.</p>}
      {slice.relationships.filter((edge) => edge.toId === chosen.id || edge.fromId === chosen.id).map((edge) => {
        const from = slice.entities.find((entity) => entity.id === edge.fromId);
        const to = slice.entities.find((entity) => entity.id === edge.toId);
        return <div key={JSON.stringify(edge)} className="muted">{from?.name} · {edge.label} · {to?.name}</div>;
      })}</div>}
  </section>;
}

const fallbackPrompts = ["Recap what happened so far", "Who is in the current scene?", "What do we know so far?"];
interface Turn { question: string; answer: Answer; position: number; context: string }

export function AskPanel({
  position, contextKey, request, suggestions = fallbackPrompts, inspect, offline, cancelOnForward = true,
  queuedPrompt, deviceOnlyOverride, onToggleDeviceOnly,
}: {
  position: number; contextKey: string; request: (text: string, signal: AbortSignal, prior?: string) => Promise<Answer>;
  suggestions?: string[]; inspect?: boolean; offline?: boolean; cancelOnForward?: boolean;
  queuedPrompt?: { id: number; text: string }; deviceOnlyOverride?: boolean; onToggleDeviceOnly?: (value: boolean) => void;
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
  const handledPrompt = useRef<number | undefined>(undefined);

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

  const askRef = useRef(ask);
  askRef.current = ask;
  useEffect(() => {
    if (!queuedPrompt || queuedPrompt.id === handledPrompt.current) return;
    handledPrompt.current = queuedPrompt.id;
    void askRef.current(queuedPrompt.text);
  }, [queuedPrompt]);

  return <section className="panel assistant-panel">
    <div className="assistant-heading"><span className="assistant-avatar"><Sparkles size={20}/></span>
      <div><h2>Ask CueLock</h2><span className="muted">Grounded in what you’ve reached</span></div>
      <div className="assistant-head-right">
        {shown.length > 0 && <button type="button" className="quiet clear-btn" title="Clear conversation" aria-label="Clear conversation"
          onClick={() => { controller.current?.abort(); setBusy(undefined); setError(""); setTurns([]); }}><RotateCcw size={14}/></button>}
        <span className={"assistant-online" + (offline ? " offline" : "")} title={offline ? "Device-only mode" : "Hybrid mode"}>
          {offline ? <WifiOff size={17}/> : <ShieldCheck size={19}/>}
        </span>
      </div>
    </div>
    <div className="assistant-results" ref={results} aria-live="polite">
      {!shown.length && !busy && <div className="assistant-empty">
        <span className="assistant-orbit"><Sparkles size={25}/></span><strong>Curious about something?</strong>
        <p>Ask about a character, a scene, or what happened so far.</p>
      </div>}
      {shown.map((turn, index) => <div className="turn" key={index}><div className="question-bubble">{turn.question}</div>
        <div className="answer-bubble"><p>{turn.answer.text}</p><span className={"source-pill source-" + turn.answer.source.toLowerCase()}>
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
    {inspect && <Inspector answers={shown.map((turn) => turn.answer)} offline={offline}
      deviceOnlyOverride={deviceOnlyOverride} onToggleDeviceOnly={onToggleDeviceOnly}/>}
    <form className="ask-form" onSubmit={(event) => { event.preventDefault(); void ask(question); }}>
      <input id="ask-question-input" name="question" aria-label="Ask a question" placeholder="Ask about this point…" maxLength={960} value={question} onChange={(event) => setQuestion(event.target.value)}/>
      <button className="send" type="submit" aria-label="Send question" disabled={!question.trim()}><Send size={17}/></button>
    </form>
    <div className="assistant-footer"><LockKeyhole size={13}/> {offline ? "Device-only boundary · No cloud calls" : "Your position sets the answer boundary"}</div>
  </section>;
}

export function Inspector({ answers, offline, deviceOnlyOverride, onToggleDeviceOnly }: {
  answers: Answer[]; offline?: boolean; deviceOnlyOverride?: boolean; onToggleDeviceOnly?: (value: boolean) => void;
}) {
  const last = answers.findLast((answer) => !answer.guarded);
  return <aside className="inspector" aria-label="Hybrid Inspector">
    <div className="section-heading"><Cpu size={16}/><h3>Hybrid Inspector</h3>
      <span className={"inspector-mode" + (offline ? " offline" : "")}>{offline ? "Device-only" : "Hybrid"}</span>
    </div>
    <dl>
      <dt>Inference source</dt><dd>{last?.source ?? "—"}</dd>
      <dt>Model</dt><dd>{last?.model ?? "—"}</dd>
      <dt>First token / total</dt><dd>{Math.round(last?.ttftMs ?? 0) || "—"} / {Math.round(last?.latencyMs ?? 0) || "—"} ms</dd>
      <dt>Input / output tokens</dt><dd>{last?.promptTokens ?? "—"} / {last?.outputTokens ?? "—"}</dd>
    </dl>
    {onToggleDeviceOnly && <label className="inspector-toggle">
      <input id="inspector-device-only" name="deviceOnly" type="checkbox" checked={Boolean(deviceOnlyOverride)}
        onChange={(event) => onToggleDeviceOnly(event.target.checked)}/>
      <span>Force device-only (test offline Nano)</span>
    </label>}
    {answers.length > 0 && <div className="ledger" aria-label="Routing history">
      {answers.slice(-8).map((answer, index) => <span className={"source-pill source-" + answer.source.toLowerCase()} key={index}>{sourceLabel(answer.source)}</span>)}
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
  const ready = status === "enabled";
  return <button className={"quiet nano" + (ready ? " nano-ready" : "")} type="button" disabled={pending || ["checking", "unavailable", "enabled"].includes(status)}
    title={ready ? "Chrome Gemini Nano is warm and active for on-device inference" :
      status === "unavailable" ? "This Chrome profile does not expose Gemini Nano" :
      pending ? "Chrome is preparing the on-device model. The first download can take several minutes." : "Initialize the Chrome on-device models"}
    onClick={() => {
      setProgress(undefined);
      setStatus(status === "downloadable" || status === "downloading" ? "downloading-now" : "enabling");
      void manager.enableOnDeviceAI((value) => { if (active.current === manager) setProgress(value); }).then((ok) => {
        if (active.current === manager) setStatus(ok ? "enabled" : "failed");
      }, () => { if (active.current === manager) setStatus("failed"); });
    }}>
    {ready ? <Check size={16}/> : status === "unavailable" ? <CircleHelp size={16}/> : <Cpu size={16}/>}
    {ready ? "Nano ready" : status === "unavailable" ? "Nano unavailable" : status === "failed" ? "Retry Nano setup" : pending ?
      (status === "downloading-now" ? "Downloading Nano" : "Enabling Nano") + (progress === undefined ? "…" : " " + Math.round(progress * 100) + "%") : "Enable On-Device Nano"}
  </button>;
}
