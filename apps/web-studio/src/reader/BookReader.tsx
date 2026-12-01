import {
  BookOpen, ChevronLeft, ChevronRight, CloudUpload, Compass, FileText, LockKeyhole, ShieldCheck, Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { isLocateIntent, locateInTextUnits, matchMediaTitle, pageToChapter } from "@cuelock/core";
import type { LoreGraphV25 } from "@cuelock/core";
import { RollingMemory } from "@cuelock/hybrid-web";
import type { Answer, ModelManager, Review } from "@cuelock/hybrid-web";
import { AskPanel } from "@cuelock/ui";

interface ReaderUnit {
  position: number;
  text: string;
}

interface LoadedBook {
  title: string;
  file?: File;
  unitLabel: "Page" | "Chapter";
  units: ReaderUnit[];
}

const sampleBook: LoadedBook = {
  title: "The Count of Monte Cristo (Sample Excerpt)",
  unitLabel: "Page",
  units: [
    {
      position: 1,
      text: "Chapter I · Marseilles — The Arrival\n\nOn the 24th of February, 1815, the look-out at Notre-Dame de la Garde signalled the three-master, the Pharaon from Smyrna, Trieste, and Naples. As usual, a pilot put off immediately, and rounding the Château d'If, got on board the vessel between Cape Morgiou and Rion island.\n\nA young man of eighteen or twenty, tall, slim, with fine dark eyes, and hair as black as ebony, stood beside the pilot, watching every movement of the ship with calm authority. His name was Edmond Dantès, first mate of the Pharaon. Monsieur Morrel, the ship's owner, boarded eagerly and learned that Captain Leclère had died of brain fever during the voyage, leaving young Dantès in command.",
    },
    {
      position: 2,
      text: "Chapter II · Father and Son\n\nEdmond hurried through the narrow streets of Marseilles to his aged father's small lodging, then straight to the Catalan village to see Mercédès, his betrothed. Unknown to Dantès, his sudden promotion to captain had awakened bitter envy in Danglars, the Pharaon's purser, and in Fernand Mondego, a Catalan fisherman who secretly coveted Mercédès.\n\nOver wine at La Réserve, Danglars drafted an anonymous letter accusing Edmond of carrying a Bonapartist dispatch from the Isle of Elba. Fernand slipped away to post the letter, while their neighbor Caderousse protested weakly in his cups.",
    },
    {
      position: 3,
      text: "Chapter III · The Château d'If\n\nArrested during his own betrothal feast, Edmond was brought before Gérard de Villefort, the deputy crown prosecutor. Though Villefort recognized Dantès's innocence, he discovered the Elba letter was addressed to his own Bonapartist father, Noirtier. To protect his political ambition, Villefort burned the letter and ordered Edmond locked in the island fortress of the Château d'If.\n\nYears later in the dark dungeon, Edmond heard a faint scraping behind the stone wall—the patient tunnel of Abbé Faria, a learned prisoner who would become his teacher and reveal the secret of the treasure hidden on the island of Monte Cristo.",
    },
    {
      position: 4,
      text: "Chapter IV · The Return of Abbé Busoni\n\nLong after his daring escape from the Château d'If, a solemn Italian priest calling himself Abbé Busoni arrived at Caderousse's quiet roadside inn near Beaucaire. Speaking softly, Busoni claimed he had comforted Edmond Dantès in his final hours and asked Caderousse who had truly caused the young sailor's ruin.\n\n(Spoiler boundary demonstration: while you are on Page 1–3, CueLock will not mention Abbé Busoni or the escape. Once you turn to Page 4, Busoni enters your read pages—while any unread pages ahead stay locked.)",
    },
  ],
};

function readSavedPage(key: string, max: number): number {
  try {
    const raw = localStorage.getItem("cuelock:reader:" + key);
    const num = Number(raw);
    return Number.isFinite(num) && num >= 1 && num <= max ? Math.floor(num) : 1;
  } catch { return 1; }
}

export function BookReader({
  catalog, manager, review, online, inspect, forceDeviceOnly, onToggleDeviceOnly, onSendToCompiler, onAskGraph, initialFile,
}: {
  catalog: LoreGraphV25[];
  manager: ModelManager;
  review?: Review;
  online: boolean;
  inspect: boolean;
  forceDeviceOnly: boolean;
  onToggleDeviceOnly: (value: boolean) => void;
  onSendToCompiler: (file: File, title: string) => void;
  onAskGraph: (graph: LoreGraphV25, position: number, question: string, signal: AbortSignal, prior?: string) => Promise<Answer>;
  initialFile?: File;
}) {
  const [book, setBook] = useState<LoadedBook>();
  const [pageIndex, setPageIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [selectedText, setSelectedText] = useState("");
  const [draftPrompt, setDraftPrompt] = useState<{ id: number; text: string }>();
  const draftCounter = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const loadedInitialRef = useRef<File | undefined>(undefined);

  useEffect(() => {
    if (!initialFile || initialFile === loadedInitialRef.current) return;
    loadedInitialRef.current = initialFile;
    void openFile(initialFile);
  }, [initialFile]);

  const matchedGraph = useMemo(
    () => (book ? matchMediaTitle(book.title, catalog.filter((item) => item.kind === "book")) : undefined),
    [book, catalog],
  );

  const totalUnits = book?.units.length ?? 0;
  const currentUnit = book?.units[pageIndex];
  const currentNumber = pageIndex + 1;
  const progress = totalUnits ? Math.round((currentNumber / totalUnits) * 100) : 0;

  useEffect(() => {
    if (!book) return;
    try { localStorage.setItem("cuelock:reader:" + book.title, String(currentNumber)); } catch { /* ignore */ }
  }, [book, currentNumber]);

  async function openFile(file: File) {
    setError("");
    setLoading(true);
    setSelectedText("");
    try {
      const { parseMedia } = await import("@cuelock/hybrid-web/compiler");
      const parsed = await parseMedia(file, "");
      if (parsed.kind !== "book") {
        setError("CueLock Reader supports PDF and EPUB books. Use Compiler Studio for subtitle files.");
        return;
      }
      const isPdf = file.name.toLowerCase().endsWith(".pdf");
      const loaded: LoadedBook = {
        title: parsed.title,
        file,
        unitLabel: isPdf ? "Page" : "Chapter",
        units: parsed.units,
      };
      setBook(loaded);
      setPageIndex(readSavedPage(loaded.title, loaded.units.length) - 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open this book file.");
    } finally {
      setLoading(false);
    }
  }

  function openSample() {
    setError("");
    setSelectedText("");
    setBook(sampleBook);
    setPageIndex(0);
  }

  function handleSelection() {
    const text = window.getSelection()?.toString().replace(/\s+/g, " ").trim() ?? "";
    if (text.length >= 2 && text.length <= 72) setSelectedText(text);
    else if (!text) setSelectedText("");
  }

  async function askReader(question: string, signal: AbortSignal, priorTurn?: string): Promise<Answer> {
    if (!book) return { text: "Open a PDF or EPUB first.", source: "TEMPORAL_GUARD", citations: [], guarded: true };
    if (isLocateIntent(question)) {
      const matches = locateInTextUnits(book.units, question, 3);
      if (!matches.length) {
        return {
          text: `I couldn’t find that moment in ${book.title}. Try naming a character or place you remember reading about.`,
          source: "TEMPORAL_GUARD",
          citations: [],
          guarded: false,
        };
      }
      const top = matches[0]!;
      return {
        text: `Closest match: ${book.unitLabel} ${top.position} of ${totalUnits}. Excerpt at that spot: “${top.snippet}” Tap below to jump right there without reading ahead.`,
        source: "ON_DEVICE",
        model: "Local Book Locator",
        citations: [],
        guarded: false,
        resumeSuggestions: matches.map((m) => ({
          position: m.position,
          label: `Jump to ${book.unitLabel} ${m.position} / ${totalUnits}`,
          detail: m.snippet,
        })),
      };
    }
    // Always honor strictly read pages (1..currentNumber). Never feed unread pages to the model.
    if (matchedGraph && book !== sampleBook) {
      const chapter = pageToChapter(currentNumber, totalUnits, Math.max(1, Math.round(matchedGraph.duration))) ?? 1;
      return onAskGraph(matchedGraph, chapter, question, signal, priorTurn);
    }
    const memory = new RollingMemory();
    for (let index = 0; index <= pageIndex; index++) {
      const unit = book.units[index];
      if (!unit) continue;
      // Push paragraphs with monotonic position <= currentNumber so RollingMemory slices strictly at currentNumber.
      const chunks = unit.text.split(/\n{2,}/).map((part) => part.trim()).filter(Boolean);
      for (const chunk of chunks) {
        memory.push({ position: index + 1, text: `[${book.unitLabel} ${index + 1}] ${chunk.slice(0, 700)}` });
      }
    }
    return memory.ask(question, currentNumber, { generation: manager, review, online, signal });
  }

  if (!book) {
    return <div className="tool-columns">
      <section className="panel compiler">
        <div className="section-heading"><div className="section-icon"><BookOpen size={18}/></div>
          <div><h2>Open a PDF or EPUB book</h2><span className="muted">Read locally with automatic page-locked spoiler protection—no upload or server required.</span></div>
        </div>
        <div className={"upload-drop" + (dragging ? " is-dragging" : "")}
          onDragOver={(event) => { event.preventDefault(); if (!loading) setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            if (!loading && event.dataTransfer.files[0]) void openFile(event.dataTransfer.files[0]);
          }}>
          <FileText size={32}/>
          <strong>{loading ? "Extracting pages locally…" : "Drop any PDF or EPUB book here"}</strong>
          <span>Chrome’s built-in PDF viewer blocks extensions—CueLock Reader tracks your exact page automatically.</span>
          <input ref={inputRef} id="reader-book-file" name="readerBookFile" className="sr-only" type="file"
            aria-label="Open PDF or EPUB book" accept=".pdf,.epub" disabled={loading}
            onChange={(event) => { const f = event.target.files?.[0]; if (f) void openFile(f); }}/>
          <div className="upload-actions">
            <button type="button" className="primary" disabled={loading} onClick={() => inputRef.current?.click()}>
              Open PDF / EPUB
            </button>
            <button type="button" className="quiet" disabled={loading} onClick={openSample}>
              <Sparkles size={14}/> Try sample book (4 pages)
            </button>
          </div>
        </div>
        {error && <p className="ask-error" role="status">{error}</p>}
      </section>
      <aside className="tool-aside">
        <section className="panel info-card">
          <div className="section-heading"><div className="section-icon"><ShieldCheck size={18}/></div><h2>How CueLock Reader stays spoiler-free</h2></div>
          <ul className="feature-list">
            <li><strong>Instant zero-compile mode:</strong> Only pages <code>1..N</code> you have actually reached are ever sent to Gemini Nano or Cloud fallback. Unread pages stay invisible.</li>
            <li><strong>Highlight to ask:</strong> Select any character name or phrase while reading to ask who they are without typing.</li>
            <li><strong>Upgrade anytime:</strong> Click <strong>Compile Lore Graph</strong> to build a permanent Cast + Lore Map for your book in one click.</li>
          </ul>
        </section>
      </aside>
    </div>;
  }

  return <div className="studio-columns reader-columns">
    <section className="panel reader-surface" style={{ "--hero-progress": progress + "%" } as CSSProperties}>
      <header className="reader-toolbar">
        <div className="reader-meta">
          <strong className="reader-title">{book.title}</strong>
          <span className="boundary-pill"><ShieldCheck size={13}/> Safe through {book.unitLabel} {currentNumber} / {totalUnits}</span>
          {matchedGraph && book !== sampleBook && <span className="source-chip chip-auto">Synced to {matchedGraph.title}</span>}
        </div>
        <div className="reader-actions">
          <button type="button" className="quiet step-btn" onClick={() => {
            draftCounter.current += 1;
            setDraftPrompt({ id: draftCounter.current, text: "I read until " });
          }}><Compass size={14}/> Find my page</button>
          {book.file && <button type="button" className="quiet step-btn" onClick={() => onSendToCompiler(book.file!, book.title)}>
            <CloudUpload size={14}/> Compile Lore Graph
          </button>}
          <button type="button" className="quiet step-btn" onClick={() => { setBook(undefined); setSelectedText(""); }}>Change book</button>
        </div>
      </header>

      <article className="reader-page" onMouseUp={handleSelection} onTouchEnd={handleSelection}>
        <div className="reader-page-eyebrow">{book.unitLabel} {currentNumber} of {totalUnits} · {progress}% read</div>
        {(currentUnit?.text ?? "").split(/\n{2,}/).map((paragraph, index) => (
          <p key={index} className={index === 0 && paragraph.length < 90 ? "reader-chapter-lead" : undefined}>{paragraph}</p>
        ))}
      </article>

      <footer className="reader-nav">
        <button type="button" className="quiet step-btn" disabled={pageIndex <= 0} onClick={() => { setPageIndex((i) => Math.max(0, i - 1)); setSelectedText(""); }}>
          <ChevronLeft size={15}/> Previous {book.unitLabel.toLowerCase()}
        </button>
        <div className="reader-page-jump">
          <LockKeyhole size={13}/>
          <span>{book.unitLabel} <strong>{currentNumber}</strong> / {totalUnits}</span>
        </div>
        <button type="button" className="quiet step-btn" disabled={pageIndex >= totalUnits - 1} onClick={() => { setPageIndex((i) => Math.min(totalUnits - 1, i + 1)); setSelectedText(""); }}>
          Next {book.unitLabel.toLowerCase()} <ChevronRight size={15}/>
        </button>
      </footer>
    </section>

    <div className="assist-column">
      <AskPanel
        key={"reader-" + book.title}
        contextKey={"reader-" + book.title}
        position={currentNumber}
        inspect={inspect}
        offline={!online}
        draftPrompt={draftPrompt}
        deviceOnlyOverride={forceDeviceOnly}
        onToggleDeviceOnly={onToggleDeviceOnly}
        onJumpToPosition={(nextPage) => {
          setPageIndex(Math.max(0, Math.min(totalUnits - 1, Math.round(nextPage) - 1)));
          setSelectedText("");
        }}
        quickBanner={selectedText ? {
          label: `Selected “${selectedText}”`,
          actionLabel: "Ask who/what",
          prompt: `Based only on what I've read up to ${book.unitLabel} ${currentNumber}, who or what is "${selectedText}"?`,
          onDismiss: () => setSelectedText(""),
        } : undefined}
        suggestions={[
          `Recap what happened through ${book.unitLabel} ${currentNumber}`,
          "Who are the key characters introduced so far?",
          "Why is the main conflict happening?",
        ]}
        request={askReader}
      />
      <div className="assistant-note"><LockKeyhole size={13}/> Pages {currentNumber + 1}–{totalUnits} are excluded from context</div>
    </div>
  </div>;
}
