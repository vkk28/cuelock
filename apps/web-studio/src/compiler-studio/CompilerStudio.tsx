import { useEffect, useRef, useState } from "react";
import { CloudUpload, FileText, LockKeyhole } from "lucide-react";
import { utf8ByteLength, MAX_GRAPH_BYTES } from "@cuelock/core";
import type { LoreGraphV25 } from "@cuelock/core";
import type { CueLockConfig } from "@cuelock/hybrid-web";
import type { CompileProgress, createCompileJob } from "@cuelock/hybrid-web/compiler";
import { ai, cloudEnabled, database } from "../firebase/init";
import { savePrivateGraph } from "../firebase/catalog";

export function CompilerStudio({ uid, config, saved }: { uid?: string; config: CueLockConfig; saved: (graph: LoreGraphV25, message: string) => void }) {
  const [file, setFile] = useState<File>();
  const [title, setTitle] = useState("");
  const [lecture, setLecture] = useState(false);
  const [thinkingOverride, setThinkingOverride] = useState<CueLockConfig["compilerThinkingLevel"]>();
  const [progress, setProgress] = useState<CompileProgress>();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const abort = useRef<AbortController | undefined>(undefined);
  const job = useRef<ReturnType<typeof createCompileJob> | undefined>(undefined);
  useEffect(() => () => abort.current?.abort(), []);

  function resetJob() {
    job.current = undefined;
    setProgress(undefined);
    setStatus("");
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
  return <section className="panel compiler">
    <div className="section-heading"><CloudUpload size={22}/><h1>Compiler Studio</h1></div>
    <p className="muted">Build a private lore graph from a subtitle file or ebook.</p>
    <form onSubmit={(event) => { event.preventDefault(); void compile(); }}>
      <label className="upload-drop" onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
        event.preventDefault();
        if (!busy && event.dataTransfer.files[0]) { resetJob(); setFile(event.dataTransfer.files[0]); }
      }}>
        <FileText size={34}/><strong>{file?.name ?? "Drop your source file here"}</strong>
        <span>EPUB, PDF, VTT, or SRT · up to 40 MiB</span>
        <input type="file" aria-label="Choose media source" accept=".epub,.pdf,.vtt,.srt" disabled={busy} onChange={(event) => { resetJob(); setFile(event.target.files?.[0]); }}/>
      </label>
      <label className="field-label">Title <input placeholder="Use the file name" value={title} maxLength={220} disabled={busy} onChange={(event) => { resetJob(); setTitle(event.target.value); }}/></label>
      <label className="field-label">Thinking level <select value={thinkingOverride ?? ""} disabled={busy} onChange={(event) => {
        resetJob();
        const value = event.target.value;
        setThinkingOverride(value === "LOW" || value === "MEDIUM" ? value : undefined);
      }}>
        <option value="">Project default ({config.compilerThinkingLevel})</option>
        <option value="LOW">Low</option>
        <option value="MEDIUM">Medium</option>
      </select></label>
      <label className="check"><input type="checkbox" checked={lecture} disabled={busy} onChange={(event) => { resetJob(); setLecture(event.target.checked); }}/> Treat subtitles as a lecture</label>
      <p className="muted lock-note"><LockKeyhole size={16}/> The source is sent to Firebase AI Logic for compilation. Only you can access your saved graph.</p>
      <div className="room-actions"><button className="primary" type="submit" disabled={!file || busy || !uid || !cloudEnabled}>
        {!busy && job.current ? (progress?.completed ? "Resume compilation" : "Retry compilation") : "Compile graph"}</button>
        {busy && !saving && <button className="quiet" type="button" onClick={() => abort.current?.abort()}>Pause</button>}</div>
      {!cloudEnabled && <p className="muted">Compiler Studio requires a configured Firebase project and App Check.</p>}
      {progress && <progress aria-label="Compilation progress" value={progress.completed} max={progress.total || 1}/>}
      {status && <p role="status">{status}</p>}
    </form>
  </section>;
}
