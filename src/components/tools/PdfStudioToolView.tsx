"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, Copy, Download, FileStack, Plus, RotateCw, ShieldCheck, Trash2, Upload,
} from "lucide-react";
import { formatBytes } from "@/lib/image-processor";
import {
  buildPdf, normalizeRotation, parsePageRange, pdfFilename, readPdf, splitPdfPages,
  type PdfPageEdit, type PdfSource,
} from "@/lib/pdf-studio";
import { getIncomingFiles } from "@/lib/universal-drop";
import type { IncomingPayload } from "@/types/workbench";

type Source = PdfSource & { id: string };
type PageCard = PdfPageEdit & { id: string; selected: boolean; source: Source };
type Mode = "merge" | "extract" | "split";
type Output = { name: string; blob: Blob; pageCount: number };

const panel = "min-w-0 rounded-xl border border-hairline bg-surface p-4 sm:p-5";
const field = "w-full min-w-0 rounded-md border border-hairline-strong bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-butter";
const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-hairline-strong px-3 py-2 text-xs font-semibold hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-40";
const primary = "inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-butter px-4 py-2 text-sm font-semibold text-butter-ink hover:bg-butter-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-40";
const iconButton = "inline-flex size-8 items-center justify-center rounded-md text-ink-muted hover:bg-surface-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-30";
const modes: { value: Mode; label: string }[] = [
  { value: "merge", label: "Merge" },
  { value: "extract", label: "Extract" },
  { value: "split", label: "Split" },
];

function download({ name, blob }: Output) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function dimensions(width: number, height: number, rotation: number) {
  const sideways = rotation === 90 || rotation === 270;
  return `${Number((sideways ? height : width).toFixed(2))} × ${Number((sideways ? width : height).toFixed(2))} pt`;
}

async function loadFiles(files: readonly File[], signal: AbortSignal) {
  const loaded: Source[] = [];
  const errors: string[] = [];
  for (const file of files) {
    if (signal.aborted) break;
    try {
      loaded.push({ ...await readPdf(file), id: crypto.randomUUID() });
    } catch (error) {
      const message = error instanceof Error ? error.message : "This file could not be opened.";
      errors.push(`${file.name} — ${message}`);
    }
  }
  return { loaded, errors };
}

export default function PdfStudioToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete: () => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const lifetime = useRef<AbortController | null>(null);
  const [sources, setSources] = useState<Source[]>([]);
  const [pages, setPages] = useState<PageCard[]>([]);
  const [mode, setMode] = useState<Mode>("merge");
  const [extractBy, setExtractBy] = useState<"selection" | "range">("selection");
  const [range, setRange] = useState("");
  const [splitSize, setSplitSize] = useState("5");
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [numberPages, setNumberPages] = useState(false);
  const [filename, setFilename] = useState("document.pdf");
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState<"import" | "export" | null>(incomingPayload?.kind === "pdf" ? "import" : null);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [exportError, setExportError] = useState("");
  const [outputs, setOutputs] = useState<Output[]>([]);

  function invalidateExport() {
    setOutputs([]);
    setExportError("");
  }

  function finishImport({ loaded, errors }: Awaited<ReturnType<typeof loadFiles>>, signal: AbortSignal) {
    if (signal.aborted) return;
    const importedPages = loaded.flatMap((source) => source.pages.map(({ rotation }, index) => ({
      source, index, rotation, id: `${source.id}-${index}`, selected: false,
    })));
    if (loaded.length) {
      setSources((current) => [...current, ...loaded]);
      changePages((current) => [...current, ...importedPages]);
    }
    setImportErrors(errors);
    setBusy(null);
  }

  const finishInitialImport = useEffectEvent(finishImport);
  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    if (incomingPayload?.kind === "pdf") {
      void loadFiles(getIncomingFiles(incomingPayload), controller.signal)
        .then((result) => finishInitialImport(result, controller.signal));
    }
    return () => controller.abort();
  }, [incomingPayload]);

  function addFiles(files: File[]) {
    const signal = lifetime.current?.signal;
    if (!files.length || busy || !signal || signal.aborted) return;
    setBusy("import");
    setImportErrors([]);
    void loadFiles(files, signal).then((result) => finishImport(result, signal));
  }

  function changePages(update: (current: PageCard[]) => PageCard[]) {
    invalidateExport();
    setPages(update);
  }

  function movePage(from: number, to: number) {
    changePages((current) => {
      const next = [...current];
      [next[from], next[to]] = [next[to], next[from]];
      return next;
    });
  }

  const selectedCount = pages.filter(({ selected }) => selected).length;
  const chunkSize = Number(splitSize);
  const validSplitSize = /^\d+$/.test(splitSize) && Number.isSafeInteger(chunkSize) && chunkSize > 0;
  const outputCount = mode === "split" && validSplitSize ? Math.ceil(pages.length / chunkSize) : 1;
  const canExport = pages.length > 0 && (mode !== "split" || validSplitSize) &&
    (mode !== "extract" || (extractBy === "selection" ? selectedCount > 0 : range.trim().length > 0));

  async function exportPdfs() {
    const signal = lifetime.current?.signal;
    if (!canExport || busy || !signal || signal.aborted) return;
    setExportError("");
    if (outputs.length === 1) {
      download(outputs[0]);
      return;
    }
    setBusy("export");
    try {
      let groups: PageCard[][] = [pages];
      if (mode === "extract") {
        groups = [extractBy === "range"
          ? parsePageRange(range, pages.length).map((index) => pages[index])
          : pages.filter(({ selected }) => selected)];
      } else if (mode === "split") {
        groups = splitPdfPages(pages, chunkSize);
      }
      const next: Output[] = [];
      for (const [index, group] of groups.entries()) {
        if (signal.aborted) return;
        const bytes = await buildPdf(group, { title, author, numberPages });
        next.push({
          name: pdfFilename(filename, groups.length > 1 ? index + 1 : undefined),
          blob: new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
          pageCount: group.length,
        });
      }
      if (signal.aborted) return;
      setOutputs(next);
      if (next.length === 1) download(next[0]);
      onRunComplete();
    } catch (error) {
      if (!signal.aborted) {
        const message = error instanceof Error ? error.message : "The PDF could not be built.";
        setExportError(message);
      }
    } finally {
      if (!signal.aborted) setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 text-ink sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-butter text-butter-ink">
            <FileStack size={21} />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-display sm:text-3xl">PDF Studio</h1>
            <p className="mt-1 text-sm text-ink-muted">Merge documents, rearrange pages, and extract or split PDFs.</p>
          </div>
        </div>
        <p className="inline-flex items-center gap-1.5 rounded-md border border-sage-border bg-sage-bg px-2.5 py-1 text-xs font-medium text-sage">
          <ShieldCheck size={14} /> Files stay in your browser
        </p>
      </header>

      <fieldset className="min-w-0" disabled={busy !== null}>
        <legend className="sr-only">PDF workspace</legend>
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_310px]">
          <div className="min-w-0 space-y-5">
            <section className={panel} aria-labelledby="pdf-sources">
              <h2 id="pdf-sources" className="mb-3 font-semibold">Source files</h2>
              <div
                onDragOver={(event) => {
                  event.preventDefault();
                  if (!busy) setDragging(true);
                }}
                onDragLeave={(event) => {
                  if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
                    setDragging(false);
                  }
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragging(false);
                  addFiles(Array.from(event.dataTransfer.files));
                }}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed bg-canvas p-4 ${dragging ? "border-butter" : "border-hairline-strong"}`}
              >
                <div className="flex items-center gap-3">
                  <Upload size={19} className="shrink-0 text-ink-muted" />
                  <div>
                    <p className="text-sm font-medium">Drop PDFs here</p>
                    <p className="mt-0.5 text-xs text-ink-muted">Pages are added in file order.</p>
                  </div>
                </div>
                <button type="button" className={button} onClick={() => picker.current?.click()}>
                  <Plus size={15} /> Add PDFs
                </button>
                <input
                  ref={picker}
                  type="file"
                  accept=".pdf,application/pdf"
                  multiple
                  hidden
                  aria-label="Add PDFs"
                  onChange={(event) => {
                    addFiles(Array.from(event.currentTarget.files ?? []));
                    event.currentTarget.value = "";
                  }}
                />
              </div>
              {busy === "import" && <p className="mt-3 text-sm text-sage" role="status">Reading PDFs…</p>}
              {importErrors.length > 0 && (
                <ul className="mt-3 space-y-1 text-sm text-ink" role="alert">
                  {importErrors.map((error, index) => <li key={index} className="wrap-anywhere">{error}</li>)}
                </ul>
              )}
              {sources.length > 0 && (
                <ul className="mt-3 divide-y divide-hairline">
                  {sources.map((source, index) => (
                    <li key={source.id} className="flex items-start gap-3 py-2.5 last:pb-0">
                      <span className="shrink-0 rounded bg-sage-bg px-1.5 py-0.5 font-mono text-[11px] text-sage">PDF {index + 1}</span>
                      <div className="min-w-0 flex-1">
                        <p className="wrap-anywhere text-sm font-medium">{source.name}</p>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          {source.pages.length} {source.pages.length === 1 ? "page" : "pages"} · {formatBytes(source.bytes)} ·{" "}
                          {[...new Set(source.pages.map(({ width, height, rotation }) =>
                            dimensions(width, height, rotation)))].join(" / ")}
                        </p>
                      </div>
                      <button
                        type="button"
                        className={iconButton}
                        aria-label={`Remove source ${source.name}, PDF ${index + 1}`}
                        title="Remove source and its pages"
                        onClick={() => {
                          setSources((current) => current.filter((item) => item !== source));
                          changePages((current) => current.filter((page) => page.source !== source));
                        }}
                      ><Trash2 size={15} /></button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className={panel} aria-labelledby="pdf-pages">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 id="pdf-pages" className="font-semibold">Page organizer</h2>
                  <p className="mt-0.5 text-xs text-ink-muted" aria-live="polite">
                    {pages.length} {pages.length === 1 ? "page" : "pages"}
                    {mode === "extract" && extractBy === "selection" && ` · ${selectedCount} selected`}
                  </p>
                </div>
                {mode === "extract" && extractBy === "selection" && pages.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" className={button} disabled={selectedCount === pages.length}
                      onClick={() => changePages((current) => current.map((page) => ({ ...page, selected: true })))}>
                      Select all
                    </button>
                    <button type="button" className={button} disabled={!selectedCount}
                      onClick={() => changePages((current) => current.map((page) => ({ ...page, selected: false })))}>
                      Clear selection
                    </button>
                  </div>
                )}
              </div>
              {pages.length === 0 ? (
                <p className="mt-3 rounded-lg border border-dashed border-hairline-strong p-5 text-sm text-ink-muted">
                  Add PDFs to organize their pages.
                </p>
              ) : (
                <ol className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(min(100%,12rem),1fr))] gap-3">
                  {pages.map((page, position) => {
                    const { width, height } = page.source.pages[page.index];
                    const sideways = page.rotation === 90 || page.rotation === 270;
                    const ratio = sideways ? height / width : width / height;
                    const sourceNumber = sources.indexOf(page.source) + 1;
                    const pageName = `page ${position + 1}`;
                    const actions = [
                      { label: "Move left", icon: ArrowLeft, disabled: position === 0, run: () => movePage(position, position - 1) },
                      { label: "Move right", icon: ArrowRight, disabled: position === pages.length - 1, run: () => movePage(position, position + 1) },
                      { label: "Rotate 90°", icon: RotateCw, run: () => changePages((current) =>
                        current.map((item) => item.id === page.id ? { ...item, rotation: normalizeRotation(item.rotation + 90) } : item)) },
                      { label: "Duplicate", icon: Copy, run: () => {
                        const duplicate = { ...page, id: crypto.randomUUID(), selected: false };
                        changePages((current) => [...current.slice(0, position + 1), duplicate, ...current.slice(position + 1)]);
                      } },
                      { label: "Delete", icon: Trash2, run: () => changePages((current) => current.filter((item) => item.id !== page.id)) },
                    ];
                    const selecting = mode === "extract" && extractBy === "selection";
                    return (
                      <li key={page.id} className={`overflow-hidden rounded-lg border bg-canvas ${selecting && page.selected ? "border-sage" : "border-hairline"}`}>
                        <div className="flex items-center justify-between gap-2 px-2.5 pt-2.5">
                          <span className="rounded bg-sage-bg px-1.5 py-0.5 font-mono text-[11px] text-sage" title={page.source.name}>
                            PDF {sourceNumber}
                          </span>
                          {selecting && (
                            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-ink-muted">
                              <input type="checkbox" className="accent-butter" checked={page.selected}
                                aria-label={`Extract ${pageName}`}
                                onChange={(event) => {
                                  const selected = event.currentTarget.checked;
                                  changePages((current) => current.map((item) =>
                                    item.id === page.id ? { ...item, selected } : item));
                                }} />
                              Select
                            </label>
                          )}
                        </div>
                        <div className="grid h-24 place-items-center px-2" aria-hidden="true">
                          <div
                            style={{ width: Math.min(110, 72 * ratio), height: Math.min(72, 110 / ratio) }}
                            className="grid place-items-center rounded-sm border border-hairline-strong bg-surface-elevated font-mono text-xl font-semibold tabular-nums text-ink"
                          >{position + 1}</div>
                        </div>
                        <div className="px-2.5 pb-2 text-xs">
                          <p className="font-semibold">Page {position + 1}</p>
                          <p className="mt-0.5 text-ink-muted">Source page {page.index + 1} · {page.rotation}°</p>
                          <p className="mt-0.5 font-mono text-[11px] text-ink-muted">{dimensions(width, height, page.rotation)}</p>
                        </div>
                        <div className="flex flex-wrap items-center justify-between border-t border-hairline px-1 py-0.5">
                          {actions.map(({ label, icon: Icon, disabled, run }) => (
                            <button key={label} type="button" className={iconButton} disabled={disabled}
                              aria-label={`${label} ${pageName}`} title={label} onClick={run}>
                              <Icon size={15} />
                            </button>
                          ))}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
          </div>

          <section className={`${panel} space-y-4`} aria-labelledby="pdf-export">
            <h2 id="pdf-export" className="font-semibold">PDF export</h2>
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-hairline bg-canvas p-1" role="group" aria-label="Export mode">
              {modes.map(({ value, label }) => (
                <button key={value} type="button" aria-pressed={mode === value}
                  className={`rounded-md px-2 py-2 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-butter ${mode === value ? "bg-butter text-butter-ink" : "text-ink-muted hover:bg-surface-hover"}`}
                  onClick={() => { if (mode !== value) { setMode(value); invalidateExport(); } }}>
                  {label}
                </button>
              ))}
            </div>

            {mode === "merge" && <p className="text-xs text-ink-muted">Export all pages in organizer order.</p>}
            {mode === "extract" && (
              <fieldset className="space-y-2">
                <legend className="mb-2 text-xs font-semibold">Pages to extract</legend>
                <label className="flex items-center gap-2 text-sm">
                  <input type="radio" name="pdf-extract-by" className="accent-butter" checked={extractBy === "selection"}
                    onChange={() => { setExtractBy("selection"); invalidateExport(); }} />
                  Select page cards
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="radio" name="pdf-extract-by" className="accent-butter" checked={extractBy === "range"}
                    onChange={() => { setExtractBy("range"); invalidateExport(); }} />
                  Enter a page range
                </label>
                {extractBy === "range" && (
                  <>
                    <input className={field} aria-label="Page range" aria-describedby="pdf-range-hint"
                      placeholder="1-3, 5, 8-10" value={range}
                      onChange={(event) => { setRange(event.currentTarget.value); invalidateExport(); }} />
                    <p id="pdf-range-hint" className="text-xs text-ink-muted">Use page numbers from the organizer.</p>
                  </>
                )}
              </fieldset>
            )}
            {mode === "split" && (
              <label className="block space-y-1 text-xs font-semibold">
                <span>Pages per PDF</span>
                <input className={field} type="number" min={1} step={1} value={splitSize}
                  aria-invalid={!validSplitSize}
                  onChange={(event) => { setSplitSize(event.currentTarget.value); invalidateExport(); }} />
                <span className="block font-normal text-ink-muted">
                  {validSplitSize ? "Split the organizer into consecutive files." : "Enter a positive whole number."}
                </span>
              </label>
            )}

            <div className="space-y-3 border-t border-hairline pt-4">
              <label className="block space-y-1 text-xs font-semibold">
                <span>PDF title</span>
                <input className={field} value={title} placeholder="Optional"
                  onChange={(event) => { setTitle(event.currentTarget.value); invalidateExport(); }} />
              </label>
              <label className="block space-y-1 text-xs font-semibold">
                <span>Author</span>
                <input className={field} value={author} placeholder="Optional"
                  onChange={(event) => { setAuthor(event.currentTarget.value); invalidateExport(); }} />
              </label>
              <label className="block space-y-1 text-xs font-semibold">
                <span>Output filename</span>
                <input className={field} value={filename} placeholder="document.pdf"
                  onChange={(event) => { setFilename(event.currentTarget.value); invalidateExport(); }} />
              </label>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1 accent-butter" checked={numberPages}
                  onChange={(event) => { setNumberPages(event.currentTarget.checked); invalidateExport(); }} />
                <span>Stamp page numbers <span className="block text-xs text-ink-muted">Page X of Y in each PDF</span></span>
              </label>
            </div>

            {exportError && <p className="wrap-anywhere rounded-md border border-hairline-strong bg-canvas p-2 text-xs" role="alert">{exportError}</p>}
            {outputs.length < 2 && (
              <button type="button" className={`${primary} w-full`} disabled={!canExport || busy !== null} onClick={() => void exportPdfs()}>
                <Download size={16} />
                {busy === "export" ? "Building PDFs…" : outputCount > 1 ? `Build ${outputCount} PDFs` : "Download PDF"}
              </button>
            )}
            <div aria-live="polite" role="status">
              {busy === "export" && <span className="sr-only">Building PDFs locally.</span>}
              {outputs.length > 0 && (
                <ul className="space-y-2">
                  {outputs.map((output) => (
                    <li key={output.name} className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-hairline bg-canvas p-2.5">
                      <div className="min-w-0">
                        <p className="wrap-anywhere text-xs font-semibold">{output.name}</p>
                        <p className="mt-1 text-xs text-sage">
                          {output.pageCount} {output.pageCount === 1 ? "page" : "pages"} · {output.blob.size.toLocaleString()} bytes
                        </p>
                      </div>
                      {outputs.length > 1 && (
                        <button type="button" className={`${iconButton} shrink-0`} aria-label={`Download ${output.name}`}
                          title="Download PDF" onClick={() => download(output)}><Download size={17} /></button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      </fieldset>
    </div>
  );
}
