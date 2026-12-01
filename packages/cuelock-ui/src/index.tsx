import {
  BookOpen, Camera, Check, ChevronRight, CircleHelp, Compass, Cpu, Film, Fingerprint, Globe2, GraduationCap,
  History, Layers3, LockKeyhole, MapPin, Mic, MicOff, Network, RotateCcw, Send, Shield, ShieldCheck,
  Sparkles, UserRound, Volume2, VolumeX, X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { citationTag, parseSmartPosition, temporalDelta } from "@cuelock/core";
import type { Entity, FirewallXRay, LoreGraphV25, TemporalSlice } from "@cuelock/core";
import { sourceLabel } from "@cuelock/hybrid-web";
import type { Answer, ModelManager } from "@cuelock/hybrid-web";

export const mediaIcons = { video: Film, book: BookOpen, lecture: GraduationCap };
const entityIcons = { character: UserRound, concept: Layers3, place: MapPin, organization: Network };

export function Brand() {
  return <span className="brand"><span className="brand-icon"><Fingerprint size={20}/></span><span>CueLock<span className="brand-period">.</span></span></span>;
}

export function formatPosition(position: number, kind: LoreGraphV25["kind"]) {
  if (kind === "book") return "Ch. " + Math.floor(position);
  const seconds = Math.floor(Math.max(0, position));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return (hours ? hours + ":" + String(minutes).padStart(2, "0") : String(minutes)) + ":" + String(seconds % 60).padStart(2, "0");
}

export interface PositionSourceChip {
  label: string;
  tone?: "auto" | "resumed" | "manual" | "room";
}

export function CursorControl({
  graph, position, effective, change, settle, compact, sourceChip, safetyMargin, onToggleSafetyMargin, roomCapped,
  onSnapScreen, snapping, onFindPlace,
}: {
  graph: LoreGraphV25; position: number; effective: number; change: (position: number) => void; settle?: () => void; compact?: boolean;
  sourceChip?: PositionSourceChip; safetyMargin?: boolean; onToggleSafetyMargin?: (enabled: boolean) => void; roomCapped?: boolean;
  onSnapScreen?: () => Promise<string | undefined>; snapping?: boolean; onFindPlace?: () => void;
}) {
  const isBook = graph.kind === "book";
  const progress = graph.duration ? Math.min(position / graph.duration * 100, 100) : 0;
  const latestBeat = graph.beats.filter((beat) => beat.startAt <= effective).sort((a, b) => a.startAt - b.startAt).at(-1);
  const [jumpInput, setJumpInput] = useState("");
  const [jumpNote, setJumpNote] = useState("");
  const defaultTotalPages = Math.max(100, Math.round(graph.duration * 10));

  useEffect(() => {
    setJumpInput("");
    setJumpNote("");
  }, [graph.id, graph.duration]);

  function apply(next: number) {
    const clamped = Math.max(0, Math.min(graph.duration, isBook ? Math.round(next) : next));
    change(clamped);
    settle?.();
  }

  function submitJump() {
    const parsed = parseSmartPosition(jumpInput, { kind: graph.kind, duration: graph.duration, defaultTotalPages });
    if (!parsed) {
      setJumpNote(isBook ? "Try p 255/400, ch 26, ch XXVI, or 65%." : "Try 1:30, 1h 12m, 25%, or s2e5 12:00.");
      return;
    }
    apply(parsed.position);
    setJumpNote(
      parsed.kind === "page" || parsed.kind === "location" || parsed.kind === "percent" || parsed.episodeTag
        ? `${parsed.label} → ${formatPosition(parsed.position, graph.kind)}.`
        : "",
    );
    setJumpInput("");
  }

  const step = isBook ? 1 : 30;
  const boundaryLabel = roomCapped
    ? `Room limit · ${formatPosition(effective, graph.kind)}`
    : `Safety buffer · ${formatPosition(effective, graph.kind)}`;

  return <section className="panel cursor-panel">
    <div className="section-heading cursor-heading"><div className="section-icon"><LockKeyhole size={17}/></div>
      <div>
        <div className="cursor-title-row">
          <h2>{isBook ? "Reading position" : "Playback position"}</h2>
          {sourceChip && <span className={"source-chip chip-" + (sourceChip.tone ?? "manual")}>{sourceChip.label}</span>}
        </div>
        <span className="muted">Answers stop at your position.</span>
      </div>
      <div className="cursor-readout">
        <strong className="cursor-time">{formatPosition(position, graph.kind)}</strong>
        <span className="cursor-total">/ {formatPosition(graph.duration, graph.kind)}</span>
      </div>
    </div>
    <input id={"cursor-range-" + graph.id} name="cursorRange" type="range" aria-label={isBook ? "Chapter" : "Playback position"} min={0} max={graph.duration} step={1}
      style={{ "--progress": progress + "%" } as CSSProperties} value={position} onChange={(event) => change(Number(event.target.value))}
      onPointerUp={settle} onKeyUp={settle}/>
    <div className="range-labels"><span>{formatPosition(0, graph.kind)}</span>
      {effective < position && <span className="accent">{boundaryLabel}</span>}
      <span>{formatPosition(graph.duration, graph.kind)}</span>
    </div>
    {latestBeat && <div className="beat-strip">
      <span className="beat-tag">Latest revealed · {formatPosition(latestBeat.startAt, graph.kind)}</span>
      <span className="beat-summary">{latestBeat.summary}</span>
    </div>}
    <div className={"cursor-tools" + (compact ? " compact" : "")}>
      <div className="cursor-left-tools">
        <div className="cursor-steps" role="group" aria-label="Adjust position">
          <button type="button" className="quiet step-btn" onClick={() => apply(position - step)}>{isBook ? "−1 Ch" : "−30 s"}</button>
          <button type="button" className="quiet step-btn" onClick={() => apply(position + step)}>{isBook ? "+1 Ch" : "+30 s"}</button>
        </div>
        {onToggleSafetyMargin && <button type="button" className="quiet step-btn buffer-btn" aria-pressed={Boolean(safetyMargin)}
          title={isBook ? "Keep answers 1 chapter behind to avoid accidental spoilers" : "Keep answers 30 seconds behind to avoid accidental spoilers"}
          onClick={() => onToggleSafetyMargin(!safetyMargin)}>
          <Shield size={13}/> {isBook ? "−1 Ch safe" : "−30 s safe"}
        </button>}
        {onSnapScreen && <button type="button" className="quiet step-btn buffer-btn" disabled={snapping}
          title="Capture one frame of VLC, Kindle, PDF, or any player to auto-detect title and position"
          onClick={() => void onSnapScreen().then((note) => { if (note) setJumpNote(note); })}>
          <Camera size={13}/> {snapping ? "Reading…" : "Snap screen"}
        </button>}
        {onFindPlace && <button type="button" className="quiet step-btn buffer-btn"
          title="Forgot where you stopped? Describe a scene or character moment to find your exact page or timestamp"
          onClick={onFindPlace}>
          <Compass size={13}/> Find my place
        </button>}
      </div>
      <form className="cursor-jump" onSubmit={(event) => { event.preventDefault(); submitJump(); }}>
        <input id={"cursor-jump-" + graph.id} name="smartPosition" type="text" autoComplete="off" autoCorrect="off" spellCheck={false}
          aria-label={isBook ? "Jump to page, chapter, or percentage" : "Jump to timestamp or percentage"}
          placeholder={isBook ? (compact ? "p 255/400, ch 26" : "p 255/400, ch 26, 65%") : (compact ? "1:30 or 25%" : "1:30, 25%, s2e5 12:00")}
          value={jumpInput} onChange={(event) => { setJumpInput(event.target.value); setJumpNote(""); }}/>
        <button type="submit" className="quiet step-btn" disabled={!jumpInput.trim()}>Go</button>
      </form>
    </div>
    {jumpNote && <p className="muted jump-note" role="status">{jumpNote}</p>}
  </section>;
}

export function PreviouslyOn({
  graph, effective, resumeBaseline, onAsk,
}: {
  graph: LoreGraphV25; effective: number; resumeBaseline?: number; onAsk: (prompt: string) => void;
}) {
  const isBook = graph.kind === "book";
  const presets = isBook
    ? [{ label: "Last 3 Ch", span: 3 }, { label: "Last 10 Ch", span: 10 }]
    : [{ label: "Last 3 min", span: 180 }, { label: "Last 10 min", span: 600 }];
  const [open, setOpen] = useState(false);
  const [span, setSpan] = useState<number>(presets[0]!.span);
  const [useResume, setUseResume] = useState(false);

  useEffect(() => {
    setOpen(false);
    setSpan(isBook ? 3 : 180);
    setUseResume(false);
  }, [graph.id, isBook]);

  const hasResumeWindow = resumeBaseline !== undefined && resumeBaseline < effective;
  const fromCursor = useResume && hasResumeWindow ? resumeBaseline : Math.max(0, effective - span);
  const delta = temporalDelta(graph, fromCursor, effective);
  const hasContent = delta.newBeats.length > 0 || delta.newEntities.length > 0 || delta.newMerges.length > 0;
  if (effective <= 0) return null;

  return <section className="panel catchup-panel">
    <div className="catchup-head">
      <div className="catchup-title">
        <span className="section-icon"><History size={16}/></span>
        <div>
          <h2>Previously on…</h2>
          <span className="muted">What changed from {formatPosition(fromCursor, graph.kind)} to {formatPosition(effective, graph.kind)}</span>
        </div>
      </div>
      <div className="catchup-head-actions">
        <button type="button" className="quiet step-btn" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {open ? "Hide" : "Catch up"}
        </button>
      </div>
    </div>
    {open && <div className="catchup-body">
      <div className="catchup-controls">
        <div className="catchup-pills" role="group" aria-label="Recap window">
          {presets.map((item) => (
            <button key={item.label} type="button" className="quiet step-btn" aria-pressed={!useResume && span === item.span}
              onClick={() => { setUseResume(false); setSpan(item.span); }}>{item.label}</button>
          ))}
          {hasResumeWindow && <button type="button" className="quiet step-btn" aria-pressed={useResume}
            onClick={() => setUseResume(true)}>Since {formatPosition(resumeBaseline, graph.kind)}</button>}
        </div>
        <button type="button" className="primary step-btn" onClick={() => onAsk(
          `Give me a concise "Previously on" recap covering only what happened between ${formatPosition(fromCursor, graph.kind)} and ${formatPosition(effective, graph.kind)}.`,
        )}><Sparkles size={13}/> Narrate catch-up</button>
      </div>
      {!hasContent ? (
        <p className="muted">No new story beats or reveals inside this window. Try expanding the window above.</p>
      ) : <div className="catchup-grid">
        {delta.newMerges.length > 0 && <div className="fusion-banner" role="status">
          <Sparkles size={14}/> Newly revealed: {delta.newMerges.map((item) => `${item.fromName} → ${item.toName}`).join(", ")}
        </div>}
        {delta.newEntities.length > 0 && <div className="catchup-chips">
          <span className="eyebrow">Newly introduced</span>
          {delta.newEntities.map((entity) => (
            <button key={entity.id} type="button" className="catchup-entity-chip"
              onClick={() => onAsk(entity.kind === "concept" ? `Explain ${entity.name} so far` : `Who is ${entity.name}?`)}>
              <span className="new-dot"/>{entity.name}
            </button>
          ))}
        </div>}
        {delta.newBeats.length > 0 && <ul className="catchup-beats">
          {delta.newBeats.slice(-4).map((beat) => (
            <li key={beat.beatId}>
              <span className="beat-tag">{formatPosition(beat.startAt, graph.kind)}</span>
              <span>{beat.summary}</span>
            </li>
          ))}
        </ul>}
      </div>}
    </div>}
  </section>;
}

export function CastCards({ slice, lockedAliases, onAsk, heading = "Revealed so far" }: {
  slice: TemporalSlice; lockedAliases?: boolean; onAsk?: (prompt: string) => void; heading?: string;
}) {
  const [showAll, setShowAll] = useState(false);
  const active = new Set(slice.presentEntityIds);
  const entities = [...slice.entities].sort((a, b) => Number(active.has(b.id)) - Number(active.has(a.id)));
  const inSceneCount = entities.filter((entity) => active.has(entity.id)).length;
  return <section className="cast-section">
    <div className="section-heading"><div className="section-icon"><Layers3 size={18}/></div><h2>{heading}</h2>
      {entities.length > 0 && <span className="count-pill">{inSceneCount > 0 ? `${inSceneCount} in scene · ${entities.length}` : `${entities.length} revealed`}</span>}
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
    <div className="cast-top"><span className={"cast-avatar " + entity.kind}><Icon size={15}/></span>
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
    return [entity.id, { x: 50 + Math.cos(angle) * 34, y: 50 + Math.sin(angle) * 33 }];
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
    {visible.length === 0 ? <p className="muted">Connections appear as the story reveals them.</p> : <div className={"map-canvas" + (chosen ? " has-selection" : "")}>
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
        return <button className={"map-node node-" + entity.kind} key={entity.id} aria-pressed={selected === entity.id} type="button" onClick={() => setSelected(selected === entity.id ? undefined : entity.id)}
          style={{ left: position?.x + "%", top: position?.y + "%" }}><span className="node-icon"><Icon size={12}/></span><span>{entity.name}</span></button>;
      })}
      {fusions.map(({ id, name, from, to }) => <span key={id} className="map-node map-fusion" aria-hidden="true" style={{
        "--from-x": from.x + "%", "--from-y": from.y + "%", "--to-x": to.x + "%", "--to-y": to.y + "%",
      } as CSSProperties}>{name}</span>)}
    </div>}
    {chosen ? <div className="map-details">
      <div className="map-details-head">
        <strong>{chosen.name}</strong>
        {onAsk && <button type="button" className="quiet step-btn" onClick={() => onAsk(chosen.kind === "concept" ? `Explain ${chosen.name} so far` : `Who is ${chosen.name}?`)}>
          Ask about {chosen.name} <ChevronRight size={14}/></button>}
      </div>
      {chosen.facts.length ? chosen.facts.map((fact) => <p key={fact.id}>{fact.text}</p>) : <p>Introduced at this point.</p>}
      {slice.relationships.filter((edge) => edge.toId === chosen.id || edge.fromId === chosen.id).map((edge) => {
        const from = slice.entities.find((entity) => entity.id === edge.fromId);
        const to = slice.entities.find((entity) => entity.id === edge.toId);
        return <div key={JSON.stringify(edge)} className="muted map-rel-line">{from?.name} · {edge.label} · {to?.name}</div>;
      })}</div> : visible.length > 0 && <p className="map-hint">Select any node to inspect revealed facts and connections.</p>}
  </section>;
}

const fallbackPrompts = ["Recap what happened so far", "Who is in the current scene?", "What do we know so far?"];
interface Turn { question: string; answer: Answer; position: number; context: string }

export interface QuickBanner {
  label: string;
  actionLabel: string;
  prompt: string;
  onDismiss?: () => void;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function speechRecognitionCtor(): SpeechRecognitionCtor | undefined {
  const scope = globalThis as typeof globalThis & {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
}

export function AskPanel({
  position, contextKey, request, suggestions = fallbackPrompts, inspect, offline, cancelOnForward = true,
  queuedPrompt, draftPrompt, deviceOnlyOverride, onToggleDeviceOnly, quickBanner, xray, onJumpToPosition,
}: {
  position: number; contextKey: string; request: (text: string, signal: AbortSignal, prior?: string) => Promise<Answer>;
  suggestions?: string[]; inspect?: boolean; offline?: boolean; cancelOnForward?: boolean;
  queuedPrompt?: { id: number; text: string }; draftPrompt?: { id: number; text: string };
  deviceOnlyOverride?: boolean; onToggleDeviceOnly?: (value: boolean) => void;
  quickBanner?: QuickBanner; xray?: FirewallXRay; onJumpToPosition?: (position: number, label: string) => void;
}) {
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState("");
  const [listening, setListening] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(false);
  const controller = useRef<AbortController | undefined>(undefined);
  const recognitionRef = useRef<SpeechRecognitionLike | undefined>(undefined);
  const inputRef = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const shown = turns.filter((turn) => turn.context === contextKey && (turn.position <= position || Boolean(turn.answer.resumeSuggestions?.length)));
  const lastPosition = useRef(position);
  const lastContext = useRef(contextKey);
  const handledPrompt = useRef<number | undefined>(undefined);
  const handledDraft = useRef<number | undefined>(undefined);
  const canListen = Boolean(speechRecognitionCtor());
  const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;

  useEffect(() => {
    const reset = contextKey !== lastContext.current || position < lastPosition.current ||
      (cancelOnForward && position > lastPosition.current);
    lastPosition.current = position;
    lastContext.current = contextKey;
    if (!reset) return;
    controller.current?.abort();
    setBusy(undefined);
    setError("");
    setTurns((current) => current.filter((turn) => turn.context === contextKey && (turn.position <= position || Boolean(turn.answer.resumeSuggestions?.length))));
  }, [position, contextKey, cancelOnForward]);
  useEffect(() => () => {
    controller.current?.abort();
    recognitionRef.current?.stop();
    if (canSpeak) window.speechSynthesis.cancel();
  }, [canSpeak]);
  useEffect(() => { if (results.current) results.current.scrollTop = results.current.scrollHeight; }, [turns, busy]);
  useEffect(() => {
    if (!draftPrompt || draftPrompt.id === handledDraft.current) return;
    handledDraft.current = draftPrompt.id;
    setQuestion(draftPrompt.text);
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [draftPrompt]);

  function speakText(text: string) {
    if (!speakReplies || !canSpeak || !text.trim()) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.04;
      window.speechSynthesis.speak(utterance);
    } catch { /* ignore speech synthesis errors */ }
  }

  async function ask(value: string) {
    const text = value.trim();
    if (!text) return;
    controller.current?.abort();
    if (canSpeak) window.speechSynthesis.cancel();
    const current = new AbortController();
    controller.current = current;
    const last = shown.findLast((turn) => !turn.answer.guarded)?.answer.text;
    setQuestion(""); setBusy(text); setError("");
    try {
      const answer = await request(text, current.signal, last);
      if (!current.signal.aborted) {
        setTurns((history) => [...history.slice(-19), { question: text, answer, position, context: contextKey }]);
        speakText(answer.text);
      }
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

  function toggleVoice() {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const Ctor = speechRecognitionCtor();
    if (!Ctor) return;
    try {
      const rec = new Ctor();
      rec.lang = navigator.language || "en-US";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event.results[0]?.[0]?.transcript?.trim();
        setListening(false);
        if (transcript) void askRef.current(transcript);
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch { setListening(false); }
  }

  const isEmpty = !shown.length && !busy;

  return <section className="panel assistant-panel">
    <div className="assistant-heading"><span className="assistant-avatar"><Sparkles size={17}/></span>
      <div><h2>Ask CueLock</h2><span className="muted">Spoiler-safe</span></div>
      <div className="assistant-head-right">
        {canSpeak && <button type="button" className="quiet clear-btn" aria-pressed={speakReplies}
          title={speakReplies ? "Mute spoken replies" : "Speak replies aloud (whisper mode)"}
          aria-label={speakReplies ? "Mute spoken replies" : "Speak replies aloud"}
          onClick={() => {
            if (speakReplies) window.speechSynthesis.cancel();
            setSpeakReplies((v) => !v);
          }}>{speakReplies ? <Volume2 size={14}/> : <VolumeX size={14}/>}</button>}
        {shown.length > 0 && <button type="button" className="quiet clear-btn" title="Clear conversation" aria-label="Clear conversation"
          onClick={() => { controller.current?.abort(); if (canSpeak) window.speechSynthesis.cancel(); setBusy(undefined); setError(""); setTurns([]); }}><RotateCcw size={14}/></button>}
        <span className={"assistant-mode-pill" + (offline ? " offline" : "")} title={offline ? "Device-only mode" : "Hybrid mode"}>
          <span className="mode-dot" aria-hidden="true"/>{offline ? "Local" : "Hybrid"}
        </span>
      </div>
    </div>
    {quickBanner && !busy && <div className="quick-banner" role="region" aria-label="Quick suggestion">
      <div className="quick-banner-copy"><Sparkles size={14}/><span>{quickBanner.label}</span></div>
      <div className="quick-banner-actions">
        <button type="button" className="quick-banner-go" onClick={() => { quickBanner.onDismiss?.(); void ask(quickBanner.prompt); }}>
          {quickBanner.actionLabel} <ChevronRight size={13}/>
        </button>
        {quickBanner.onDismiss && <button type="button" className="quick-banner-close" aria-label="Dismiss suggestion" onClick={quickBanner.onDismiss}><X size={13}/></button>}
      </div>
    </div>}
    <div className={"assistant-results" + (isEmpty ? " is-empty" : "")} ref={results} aria-live="polite">
      {isEmpty && <div className="assistant-empty-wrap">
        <div className="assistant-empty">
          <span className="assistant-orbit"><Sparkles size={22}/></span><strong>Curious about something?</strong>
          <p>Ask about a character, a scene, or what happened so far.</p>
        </div>
        <div className="suggestions" aria-label="Suggested questions">
          <span className="eyebrow suggestions-label">Try asking</span>
          {suggestions.map((item) =>
            <button type="button" key={item} onClick={() => void ask(item)}><span>{item}</span><ChevronRight size={14}/></button>)}
        </div>
      </div>}
      {shown.map((turn, index) => <div className="turn" key={index}><div className="question-bubble">{turn.question}</div>
        <div className={"answer-bubble" + (turn.answer.guarded ? " guarded" : "")}><p>{turn.answer.text}</p>
          {turn.answer.resumeSuggestions && turn.answer.resumeSuggestions.length > 0 && onJumpToPosition && (
            <div className="resume-jump-list" role="group" aria-label="Jump to matched position">
              {turn.answer.resumeSuggestions.map((item, jIndex) => (
                <button key={item.position + "-" + jIndex} type="button"
                  className={jIndex === 0 ? "primary step-btn resume-jump-btn" : "quiet step-btn resume-jump-btn"}
                  onClick={() => onJumpToPosition(item.position, item.label)}>
                  <Compass size={13}/> {item.label}
                </button>
              ))}
            </div>
          )}
          <div className="answer-meta">
            <span className={"source-pill source-" + turn.answer.source.toLowerCase()}>
              {turn.answer.source === "ON_DEVICE" || turn.answer.source === "LOCAL_EVIDENCE" ? <Cpu size={12}/> : turn.answer.source === "IN_CLOUD" ? <Globe2 size={12}/> : <ShieldCheck size={12}/>}
              {sourceLabel(turn.answer.source)}</span>
            {!turn.answer.guarded && turn.answer.citations.map((id) => <span className="citation" key={id}>[{citationTag(id)}]</span>)}
            {!turn.answer.guarded && !turn.answer.resumeSuggestions?.length && index === shown.length - 1 && !busy && <button type="button" className="more-detail-btn"
              onClick={() => void ask("Give me more spoiler-safe detail about that.")}>More detail <ChevronRight size={12}/></button>}
          </div>
        </div>
      </div>)}
      {busy && <div className="turn"><div className="question-bubble">{busy}</div>
        <div className="answer-bubble muted answer-loading"><span className="thinking-dots" aria-hidden="true"><i/><i/><i/></span> Checking revealed context…</div></div>}
      {error && <p className="ask-error" role="status">{error}</p>}
    </div>
    {inspect && <Inspector answers={shown.map((turn) => turn.answer)} offline={offline}
      deviceOnlyOverride={deviceOnlyOverride} onToggleDeviceOnly={onToggleDeviceOnly} xray={xray}/>}
    <form className={"ask-form" + (listening ? " is-listening" : "")} onSubmit={(event) => { event.preventDefault(); void ask(question); }}>
      <input ref={inputRef} id="ask-question-input" name="question" autoComplete="off" autoCorrect="off" spellCheck={false} aria-label="Ask a question" placeholder={listening ? "Listening… speak your question" : "Ask or describe where you stopped…"} maxLength={960} value={question} onChange={(event) => setQuestion(event.target.value)}/>
      {canListen && <button className={"voice-btn" + (listening ? " active" : "")} type="button"
        aria-label={listening ? "Stop voice input" : "Ask with voice"} aria-pressed={listening}
        title={listening ? "Stop listening" : "Ask hands-free with your voice"} onClick={toggleVoice}>
        {listening ? <MicOff size={15}/> : <Mic size={15}/>}
      </button>}
      <button className="send" type="submit" aria-label="Send question" disabled={!question.trim()}><Send size={16}/></button>
    </form>
    <div className="assistant-footer"><LockKeyhole size={12}/> {offline ? "Device-only boundary · No cloud calls" : "Your position sets the answer boundary"}</div>
  </section>;
}

export function Inspector({ answers, offline, deviceOnlyOverride, onToggleDeviceOnly, xray }: {
  answers: Answer[]; offline?: boolean; deviceOnlyOverride?: boolean; onToggleDeviceOnly?: (value: boolean) => void; xray?: FirewallXRay;
}) {
  const last = answers.findLast((answer) => !answer.guarded);
  return <aside className="inspector" aria-label="Hybrid Inspector">
    <div className="section-heading"><Cpu size={15}/><h3>Hybrid Inspector</h3>
      <span className={"inspector-mode" + (offline ? " offline" : "")}>{offline ? "Device-only" : "Hybrid"}</span>
    </div>
    <dl>
      <dt>Inference source</dt><dd>{last?.source ?? "—"}</dd>
      <dt>Model</dt><dd>{last?.model ?? "—"}</dd>
      <dt>First token / total</dt><dd>{Math.round(last?.ttftMs ?? 0) || "—"} / {Math.round(last?.latencyMs ?? 0) || "—"} ms</dd>
      <dt>Input / output tokens</dt><dd>{last?.promptTokens ?? "—"} / {last?.outputTokens ?? "—"}</dd>
    </dl>
    {xray && <div className="xray-box" aria-label="Spoiler Firewall X-Ray">
      <div className="xray-head">
        <span><LockKeyhole size={12}/> Firewall X-Ray</span>
        <span className="xray-redact" aria-hidden="true">████ · ██████</span>
      </div>
      <div className="xray-stats">
        <span><strong>{xray.lockedLockboxEntries}</strong> {xray.lockedLockboxEntries === 1 ? "lockbox slot" : "lockbox slots"}</span>
        <span><strong>{xray.guardedIdentities}</strong> hidden {xray.guardedIdentities === 1 ? "identity" : "identities"}</span>
        <span><strong>{xray.sealedFacts}</strong> {xray.sealedFacts === 1 ? "fact" : "facts"} sealed</span>
      </div>
    </div>}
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

export function NanoButton({ manager, compact }: { manager: ModelManager; compact?: boolean }) {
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
  const label = ready
    ? (compact ? "Nano" : "Nano ready")
    : status === "unavailable"
      ? (compact ? "No Nano" : "Nano unavailable")
      : status === "failed"
        ? (compact ? "Retry Nano" : "Retry Nano setup")
        : pending
          ? (compact ? "Nano" : status === "downloading-now" ? "Downloading Nano" : "Enabling Nano") + (progress === undefined ? "…" : " " + Math.round(progress * 100) + "%")
          : (compact ? "Enable Nano" : "Enable On-Device Nano");
  return <button className={"quiet nano" + (ready ? " nano-ready" : "") + (compact ? " nano-compact" : "")} type="button" disabled={pending || ["checking", "unavailable", "enabled"].includes(status)}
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
    {ready ? <Check size={compact ? 13 : 15}/> : status === "unavailable" ? <CircleHelp size={compact ? 13 : 15}/> : <Cpu size={compact ? 13 : 15}/>}
    <span>{label}</span>
  </button>;
}
