import { useEffect, useRef, useState } from "react";
import { ChevronRight, CloudUpload, FileText, Layers3, LockKeyhole, Sparkles } from "lucide-react";
import { utf8ByteLength, MAX_GRAPH_BYTES } from "@cuelock/core";
import type { LoreGraphV25 } from "@cuelock/core";
import type { CueLockConfig } from "@cuelock/hybrid-web";
import type { CompileProgress, createCompileJob } from "@cuelock/hybrid-web/compiler";
import { ai, cloudEnabled, database } from "../firebase/init";
import { savePrivateGraph } from "../firebase/catalog";

const sampleSceneVtt = `WEBVTT

00:00:02.000 --> 00:00:06.000
Mara opened the tide ledger by the north pier.

00:00:10.000 --> 00:00:14.000
Ivo pointed to the line marking the arrival of a fishing boat.

00:00:22.000 --> 00:00:28.000
Mara learned that the lighthouse keeper had sent the boat away.
`;

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}

export function CompilerStudio({ uid, config, privateGraphs, prefill, onOpenGraph, saved }: {
  uid?: string; config: CueLockConfig; privateGraphs: LoreGraphV25[]; prefill?: { file: File; title: string };
  onOpenGraph: (graph: LoreGraphV25) => void; saved: (graph: LoreGraphV25, message: string) => void;
}) {
  const [file, setFile] = useState<File | undefined>(prefill?.file);
  const [title, setTitle] = useState(prefill?.title ?? "");
  const [lecture, setLecture] = useState(false);
  const [thinkingOverride, setThinkingOverride] = useState<CueLockConfig["compilerThinkingLevel"]>();
  const [progress, setProgress] = useState<CompileProgress>();
  const [status, setStatus] = useState(prefill ? `Loaded ${prefill.title} from CueLock Reader. Click Compile graph to build a private Lore Graph.` : "");
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dragging, setDragging] = useState(false);
  const abort = useRef<AbortController | undefined>(undefined);
  const job = useRef<ReturnType<typeof createCompileJob> | undefined>(undefined);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    if (!prefill) return;
    job.current = undefined;
    setProgress(undefined);
    setFile(prefill.file);
    setTitle(prefill.title);
    setStatus(`Loaded ${prefill.title} from CueLock Reader. Click Compile graph to build a private Lore Graph.`);
  }, [prefill]);

  function resetJob() {
    job.current = undefined;
    setProgress(undefined);
    setStatus("");
  }

  function loadSample() {
    if (busy) return;
    resetJob();
    const sample = new File([sampleSceneVtt], "north-pier-sample.vtt", { type: "text/vtt" });
    setFile(sample);
    setTitle("The North Pier (Sample)");
    setLecture(false);
    setStatus("Sample subtitles loaded. Click Compile graph to build a private Lore Graph.");
  }

  async function compile() {
    if (!file || !database || !uid || !cloudEnabled || busy) return;
    const started = performance.now();
    const resumed = Boolean(job.current);
    const controller = new AbortController();
    abort.current = controller;
    setStatus(job.current ? "Resuming compiler…" : "Reading source…");
    setBusy(true);
    try {
      if (!job.current) {
        const { createCompileJob, parseMedia } = await import("@cuelock/hybrid-web/compiler");
        const source = await parseMedia(file, title, lecture ? "lecture" : undefined);
        controller.signal.throwIfAborted();
        const compilerThinkingLevel = thinkingOverride ?? config.compilerThinkingLevel;
        job.current = createCompileJob(ai, { ...config, compilerThinkingLevel }, source, crypto.randomUUID());
      }
      const currentJob = job.current;
      const result = await currentJob.run({
        signal: controller.signal, onProgress: (current) => {
          setProgress(current);
          setStatus(current.activeModel
            ? `${current.retrying ? "Retrying" : "Compiling"} chunk ${current.completed + 1} of ${current.total} with ${current.activeModel}…`
            : "Compiling lore and cursor index…");
        },
      });
      controller.signal.throwIfAborted();
      setSaving(true);
      setStatus("Saving compiled graph…");
      await savePrivateGraph(database, uid, result.graph, result.index);
      if (controller.signal.aborted) return;
      job.current = undefined;
      const models = [...new Set(result.chunks.map((chunk) => chunk.model))];
      const modelMs = result.chunks.reduce((sum, chunk) => sum + (chunk.elapsedMs ?? 0), 0);
      const usage = result.chunks.every((chunk) => chunk.promptTokens !== undefined) ?
        ` and ${result.chunks.reduce((sum, chunk) => sum + (chunk.promptTokens ?? 0), 0)} input tokens` : "";
      const elapsedSeconds = ((performance.now() - started) / 1000).toFixed(1);
      const message = `Saved ${result.graph.title} (${utf8ByteLength(result.graph)} / ${MAX_GRAPH_BYTES} graph bytes, ${utf8ByteLength(result.index)} index bytes). ${models.join(", ")} at ${currentJob.thinkingLevel} used ${(modelMs / 1000).toFixed(1)} s of model time${usage}. Saved in ${elapsedSeconds} s${resumed ? " on this attempt" : " end to end"}.`;
      setStatus(message);
      saved(result.graph, message);
    } catch (error) {
      setStatus(controller.signal.aborted ? "Compilation paused." : error instanceof Error ? error.message : "Compilation failed.");
    } finally { setBusy(false); setSaving(false); }
  }

  return <div className="tool-columns">
    <section className="panel compiler">
      <div className="section-heading"><div className="section-icon"><CloudUpload size={18}/></div>
        <div><h2>Import a subtitle file or ebook</h2><span className="muted">Build a private, spoiler-bounded Lore Graph and cursor index.</span></div>
      </div>
      <form onSubmit={(event) => { event.preventDefault(); void compile(); }}>
        <div className={"upload-drop" + (file ? " has-file" : "") + (dragging ? " is-dragging" : "")}
          onDragOver={(event) => { event.preventDefault(); if (!busy) setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            if (!busy && event.dataTransfer.files[0]) { resetJob(); setFile(event.dataTransfer.files[0]); }
          }}>
          <FileText size={32}/>
          <strong>{file ? file.name : "Drop your EPUB, PDF, VTT, or SRT file here"}</strong>
          <span>{file ? `${formatSize(file.size)} · Ready to compile` : "Parsed locally in your browser · up to 40 MiB"}</span>
          <input ref={inputRef} id="compiler-source-file" name="sourceFile" className="sr-only" type="file"
            aria-label="Choose media source" accept=".epub,.pdf,.vtt,.srt" disabled={busy}
            onChange={(event) => { resetJob(); setFile(event.target.files?.[0]); }}/>
          <div className="upload-actions">
            <button type="button" className="quiet" disabled={busy} onClick={() => inputRef.current?.click()}>
              {file ? "Change file" : "Browse files"}
            </button>
            <button type="button" className="quiet" disabled={busy} onClick={loadSample}>
              <Sparkles size={14}/> Try sample scene (.vtt)
            </button>
          </div>
        </div>
        <label className="field-label" htmlFor="compiler-title">Title
          <input id="compiler-title" name="title" placeholder="Use the file name" value={title} maxLength={220} disabled={busy}
            onChange={(event) => { resetJob(); setTitle(event.target.value); }}/>
        </label>
        <label className="field-label" htmlFor="compiler-thinking">Thinking level
          <select id="compiler-thinking" name="thinkingLevel" value={thinkingOverride ?? ""} disabled={busy} onChange={(event) => {
            resetJob();
            const value = event.target.value;
            setThinkingOverride(value === "LOW" || value === "MEDIUM" ? value : undefined);
          }}>
            <option value="">Project default ({config.compilerThinkingLevel})</option>
            <option value="LOW">Low (faster)</option>
            <option value="MEDIUM">Medium (deeper lore extraction)</option>
          </select>
        </label>
        <label className="check" htmlFor="compiler-lecture">
          <input id="compiler-lecture" name="isLecture" type="checkbox" checked={lecture} disabled={busy}
            onChange={(event) => { resetJob(); setLecture(event.target.checked); }}/>
          <span>Treat subtitles as an educational lecture</span>
        </label>
        <p className="muted lock-note"><LockKeyhole size={15}/> <span>Source chunks compile via Firebase AI Logic (<code>ONLY_IN_CLOUD</code>). Your saved graph is readable only by your anonymous session.</span></p>
        <div className="room-actions">
          <button className="primary" type="submit" disabled={!file || busy || !uid || !cloudEnabled}>
            {!busy && job.current ? (progress?.completed ? "Resume compilation" : "Retry compilation") : "Compile graph"}
          </button>
          {busy && !saving && <button className="quiet" type="button" onClick={() => abort.current?.abort()}>Pause</button>}
        </div>
        {!cloudEnabled && <p className="muted">Compiler Studio requires a configured Firebase project and App Check.</p>}
        {progress && <progress aria-label="Compilation progress" value={progress.completed} max={progress.total || 1}/>}
        {status && <p className="compiler-status" role="status">{status}</p>}
      </form>
    </section>

    <aside className="tool-aside">
      <section className="panel info-card">
        <div className="section-heading"><div className="section-icon"><Layers3 size={18}/></div><h2>How compile-once works</h2></div>
        <ul className="feature-list">
          <li><strong>Local parsing:</strong> EPUB (<code>JSZip</code>), PDF (<code>pdfjs-dist</code>), VTT, and SRT files are parsed directly in Chrome with zero backend servers.</li>
          <li><strong>Chunked map-reduce:</strong> Overlapping chunks compile sequentially via Gemini (<code>ONLY_IN_CLOUD</code>) with automatic entity reconciliation and 3-tier fallback.</li>
          <li><strong>Compact & offline-ready:</strong> Output fits inside a single ≤ 64 KiB Lore Graph plus a sharded <code>cursor_v1</code> index so on-device Nano answers locally forever after.</li>
        </ul>
      </section>
      {privateGraphs.length > 0 && <section className="panel info-card">
        <div className="section-heading"><div className="section-icon"><FileText size={18}/></div><h2>Your private graphs</h2></div>
        <div className="private-list">
          {privateGraphs.map((item) => <button key={item.id} type="button" className="private-item" onClick={() => onOpenGraph(item)}>
            <span><strong>{item.title}</strong><small className="muted">{item.entities.length} entities · {item.beats.length} beats</small></span>
            <ChevronRight size={15}/>
          </button>)}
        </div>
      </section>}
    </aside>
  </div>;
}
