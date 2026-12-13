"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import {
  ArrowUpRight, ChevronLeft, ChevronRight, Download, FileText, ImageUp, RotateCw,
  ScanText, ShieldCheck, Undo2, X, ZoomIn, ZoomOut,
} from "lucide-react";
import { exportPdf, exportText } from "@/lib/ocr-studio";
import { fromCanvas, imagePage, loadPages } from "@/lib/ocr-studio/pages";
import { recognize, type Progress, type ReviewPage } from "@/lib/ocr-studio/recognize";
import { drawSample } from "@/lib/ocr-studio/sample";
import { getIncomingFiles } from "@/lib/universal-drop";
import type { IncomingPayload } from "@/types/workbench";
import styles from "./OcrStudioToolView.module.css";

const button = "inline-flex items-center justify-center gap-2 rounded-lg border border-hairline-strong px-3 min-h-10 text-sm font-semibold hover:bg-surface-active";
const primary = "inline-flex items-center justify-center gap-2 rounded-lg bg-pill-bg text-pill-ink px-4 min-h-11 text-sm font-semibold hover:opacity-85";
const icon = "inline-grid size-10 place-items-center rounded-lg hover:bg-surface-active";
const label = "text-xs font-semibold text-ink-muted";
const card = "min-w-0 rounded-2xl border border-hairline bg-surface";

function Preview({ image, zoom, number }: { image: Blob; zoom: boolean; number: number }) {
  const attach = useCallback((element: HTMLImageElement | null) => {
    if (!element) return;
    const url = URL.createObjectURL(image);
    element.src = url;
    return () => URL.revokeObjectURL(url);
  }, [image]);
  return (
    <div className={`${styles.preview} bg-dot-grid`} data-zoom={zoom}>
      {/* eslint-disable-next-line @next/next/no-img-element -- The image is a local in-memory scan. */}
      <img ref={attach} alt={`Scan of page ${number}`} />
    </div>
  );
}

export default function OcrStudioToolView({ incomingPayload, onRunComplete }: {
  incomingPayload: IncomingPayload | null;
  onRunComplete: () => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const job = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState<{ message: string; fraction?: number } | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [filename, setFilename] = useState("");
  const [pages, setPages] = useState<ReviewPage[]>([]);
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState(false);
  const page = pages[index];
  const done = pages.filter(p => p.original !== undefined).length;
  const ready = done === pages.length;
  const edited = pages.some(p => p.original !== undefined && p.text !== p.original);

  async function run(message: string, work: (signal: AbortSignal, progress: Progress) => Promise<void>) {
    job.current?.abort();
    const controller = new AbortController();
    job.current = controller;
    const { signal } = controller;
    const progress: Progress = (message, fraction) => {
      if (!signal.aborted) setBusy({ message, fraction });
    };
    progress(message);
    setError("");
    setNotice("");
    try {
      await work(signal, progress);
    } catch (e) {
      if (!signal.aborted) setError(e instanceof Error ? e.message : "Something went wrong. Please retry.");
    } finally {
      if (!signal.aborted) {
        job.current = null;
        setBusy(null);
      }
    }
  }

  function open(files: File[]) {
    if (files.length !== 1) {
      setError("Choose one image or one multi-page PDF at a time.");
      return;
    }
    const [file] = files;
    void run("Preparing document", async (signal, progress) => {
      const loaded = await loadPages(file, signal, progress);
      signal.throwIfAborted();
      setFilename(file.name);
      setPages(loaded);
    });
  }

  const openIncoming = useEffectEvent(open);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (incomingPayload) openIncoming(getIncomingFiles(incomingPayload));
    });
    return () => {
      cancelAnimationFrame(frame);
      job.current?.abort();
    };
  }, [incomingPayload]);

  function update(i: number, next: ReviewPage) {
    setPages(current => current.map((p, n) => i === n ? next : p));
  }

  function rotate() {
    if (page.original !== undefined && page.text !== page.original &&
      !window.confirm("Rotating clears the corrections on this page. Rotate and recognize it again?")) return;
    void run("Rotating page", async signal => {
      const rotated = await imagePage(page.image, true);
      signal.throwIfAborted();
      update(index, { ...rotated, width: page.height, height: page.width });
      setZoom(false);
    });
  }

  function start() {
    void run("Loading English OCR", async (signal, progress) => {
      await recognize(pages, signal, progress, update);
      signal.throwIfAborted();
      setNotice("Recognition complete. Review the text before downloading.");
    });
  }

  function download(format: "txt" | "pdf") {
    void run("Preparing download", async signal => {
      const blob = format === "txt" ? exportText(pages) : await exportPdf(pages, signal);
      signal.throwIfAborted();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `${filename.replace(/\.[^.]+$/, "")}-ocr.${format}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      onRunComplete();
    });
  }

  function select(next: number) {
    setIndex(next);
    setZoom(false);
  }

  return (
    <div className={`${styles.studio} mx-auto max-w-7xl space-y-5 px-4 py-7 text-ink sm:px-7 lg:px-9`}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#c8e0d2] text-[#11281b]"><ScanText /></span>
          <div>
            <h1 className="text-2xl font-bold tracking-display sm:text-3xl">OCR &amp; Searchable PDF Studio</h1>
            <p className="mt-1 text-sm text-ink-muted">Read printed English, correct the text and save a searchable copy.</p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-sage-border bg-sage-bg px-2.5 py-1.5 text-xs font-medium text-sage">
          <ShieldCheck size={15} /> On this device only
        </span>
      </header>

      {error && <p role="alert" className="rounded-lg border border-butter bg-surface p-3 text-sm">{error}</p>}
      {busy && (
        <div className={`${card} flex items-center gap-4 p-3`}>
          <div className="min-w-0 flex-1 space-y-2">
            <p role="status" className="flex flex-wrap justify-between gap-1 text-sm font-medium">
              {busy.message}{busy.fraction !== undefined && <span>{Math.round(busy.fraction * 100)}%</span>}
            </p>
            <progress className="block h-1.5 w-full accent-butter" aria-label={busy.message} value={busy.fraction} max={1} />
          </div>
          <button className={button} onClick={() => {
            job.current?.abort();
            setBusy(null);
            setNotice(page && !ready && busy.message !== "Rotating page"
              ? "Recognition cancelled. Completed pages are kept here." : "Cancelled.");
          }}>Cancel</button>
        </div>
      )}
      {notice && <p role="status" className="text-sm text-sage">{notice}</p>}
      {!page ? (
        <div className={styles.welcome}>
          <input ref={picker} type="file" hidden accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
            onChange={event => {
              const files = Array.from(event.target.files ?? []);
              if (files.length) open(files);
              event.target.value = "";
            }} />
          <button disabled={!!busy} className={`${styles.drop} bg-dot-grid`} data-dragging={dragging}
            onClick={() => picker.current?.click()}
            onDragOver={event => { event.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={event => {
              event.preventDefault();
              setDragging(false);
              if (!busy) open(Array.from(event.dataTransfer.files));
            }}>
            <span className="mb-5 grid size-16 -rotate-6 place-items-center rounded-2xl border border-hairline-strong bg-surface text-butter shadow-md">
              <ImageUp size={30} />
            </span>
            <span className="text-2xl font-bold tracking-display">{dragging ? "Release to open" : "Drop a scan here"}</span>
            <span className="mt-2 text-sm text-ink-muted">Multi-page PDF, PNG, JPEG or WebP</span>
            <span className={`${primary} mt-6`}>Choose file</span>
          </button>
          <button className={`${styles.sample} ${card} bg-diag-stripes`} aria-label="Try sample" disabled={!!busy}
            onClick={event => {
              const canvas = event.currentTarget.querySelector("canvas")!;
              void run("Opening sample", async signal => {
                const sample = await fromCanvas(canvas);
                signal.throwIfAborted();
                setFilename("Pine Ridge.png");
                setPages([sample]);
              });
            }}>
            <canvas ref={drawSample} aria-hidden="true" />
            <span className="flex w-full items-center justify-between gap-2 border-t border-hairline bg-surface px-5 py-4 text-left">
              <span>
                <span className={label}>FIELD NOTES</span>
                <span className="block font-semibold">Pine Ridge</span>
              </span>
              <span className={button}>Try sample <ArrowUpRight size={16} /></span>
            </span>
          </button>
        </div>
      ) : (
        <div className={`${card} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-4 py-3">
            <div className="flex min-w-0 items-center gap-2">
              <FileText className="shrink-0 text-sage" size={20} />
              <span className="truncate text-sm font-semibold" title={filename}>{filename}</span>
              <button className={`${icon} shrink-0`} disabled={!!busy} aria-label="Close document" title="Close document"
                onClick={() => {
                  if (edited && !window.confirm("Close this document and discard your corrections?")) return;
                  setPages([]);
                  select(0);
                  setNotice("");
                  setError("");
                }}><X size={16} /></button>
            </div>
            {!busy && (ready ? (
              <div className="flex flex-wrap items-center gap-2">
                <button className={button} onClick={() => download("txt")}><Download size={16} />Download TXT</button>
                <button className={primary} onClick={() => download("pdf")}><Download size={16} />Searchable PDF</button>
              </div>
            ) : (
              <button className={primary} onClick={start}><ScanText size={18} />{done ? "Resume recognition" : "Recognize text"}</button>
            ))}
          </div>
          <div className={styles.work}>
            <section aria-label="Scan" className="min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-1 px-2 py-2">
                <div className="flex items-center">
                  <button className={icon} disabled={!index} aria-label="Previous page" onClick={() => select(index - 1)}><ChevronLeft size={17} /></button>
                  <select className="max-w-36 rounded-md bg-surface p-1 text-sm font-semibold" aria-label="Current page" value={index}
                    onChange={event => select(Number(event.target.value))}>
                    {pages.map((p, i) => <option key={i} value={i}>Page {i + 1} of {pages.length}</option>)}
                  </select>
                  <button className={icon} disabled={index === pages.length - 1} aria-label="Next page" onClick={() => select(index + 1)}><ChevronRight size={17} /></button>
                </div>
                <div className="flex">
                  <button className={icon} disabled={!!busy} aria-label="Rotate clockwise" title="Rotate clockwise" onClick={rotate}><RotateCw size={17} /></button>
                  <button className={icon} aria-label={zoom ? "Fit page" : "Zoom in"} title={zoom ? "Fit page" : "Zoom in"} onClick={() => setZoom(!zoom)}>
                    {zoom ? <ZoomOut size={18} /> : <ZoomIn size={18} />}
                  </button>
                </div>
              </div>
              <Preview key={index} image={page.image} zoom={zoom} number={index + 1} />
            </section>
            <section className="flex min-w-0 flex-col" aria-label="Review">
              <div className="flex min-h-14 flex-wrap items-center justify-between gap-2 px-4 py-2">
                <h2 className="text-sm font-semibold">Recognized text</h2>
                {page.original && <span className="rounded-md bg-sage-bg px-2 py-1 text-xs text-sage">{page.confidence}% confidence</span>}
              </div>
              {page.original === undefined ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 border-t border-hairline p-7 text-center">
                  <ScanText size={28} className="text-ink-muted" />
                  <h3 className="font-semibold">{busy ? "Preparing your text" : "Ready to read"}</h3>
                  <p className="max-w-72 text-sm leading-relaxed text-ink-muted">
                    Rotate any sideways scans first. Recognition reads each page in order so you can review and edit the text here.
                  </p>
                  <span className={label}>English · 2.8 MB language file</span>
                </div>
              ) : (
                <>
                  {page.original === "" && <p className="px-4 pb-3 text-sm text-ink-muted">No text detected. Type missing text or leave this page blank.</p>}
                  <textarea key={index} className="min-h-52 w-full flex-1 resize-none border-y border-hairline bg-canvas p-4 text-base leading-relaxed"
                    value={page.text} aria-label={`Page ${index + 1} text`} readOnly={!!busy}
                    onChange={event => { update(index, { ...page, text: event.target.value }); setError(""); setNotice(""); }} />
                  <div className="flex flex-wrap items-center justify-between gap-2 p-3">
                    <span className={label}>{page.text.match(/\S+/g)?.length ?? 0} words · Page {index + 1}</span>
                    <button className={button} disabled={!!busy || page.original === page.text}
                      onClick={() => {
                        update(index, { ...page, text: page.original! });
                        setError("");
                        setNotice("");
                      }}><Undo2 size={14} />Restore OCR</button>
                  </div>
                </>
              )}
            </section>
          </div>
        </div>
      )}
      <p className="text-xs leading-relaxed text-ink-muted">
        The PDF keeps the visible scan and adds a hidden text layer. Keep line breaks in place for accurate selection.
      </p>
    </div>
  );
}
