"use client";

import {
  useEffect, useEffectEvent, useRef, useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  ArrowDown, ArrowUp, Download, FileStack, FileText, Grip, Loader2,
  Minus, MousePointer2, Plus, RotateCw, ScanLine, ShieldCheck, Trash2, Upload,
} from "lucide-react";
import { formatBytes } from "@/lib/image-processor";
import { normalizeRotation, pdfFilename } from "@/lib/pdf-studio";
import { getIncomingFiles } from "@/lib/universal-drop";
import { estimateCompression, exportPdf, type ExportOptions } from "@/lib/pdf-editor-studio/exporter";
import type { FormValues } from "@/lib/pdf-editor-studio/form-filler";
import {
  markLabels, paintMarks, rotateMark, type Mark, type MarkKind, type Rect, type RedactionStyle,
} from "@/lib/pdf-editor-studio/marks";
import { readSource, renderPage, setPreviewFields, type EditorPage, type Source } from "@/lib/pdf-editor-studio/renderer";
import { makeSampleNda } from "@/lib/pdf-editor-studio/sample-nda";
import {
  captureSignature, readSignatures, signatureFonts, typeSignature, uploadSignature, writeSignatures, type Signature,
} from "@/lib/pdf-editor-studio/signature-store";
import type { IncomingPayload } from "@/types/workbench";
import type { PDFPageProxy } from "pdfjs-dist";

export interface PdfEditorStudioToolViewProps {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}

const button = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md border border-hairline-strong bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-40";
const primary = "inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-butter px-4 py-2 text-sm font-semibold text-butter-ink hover:bg-butter-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-40";
const iconButton = "inline-flex size-8 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-surface-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-30";
const input = "w-full min-w-0 rounded-md border border-hairline-strong bg-canvas px-2.5 py-2 text-xs text-ink focus-visible:outline-2 focus-visible:outline-butter";
const pane = "min-w-0 rounded-xl border border-hairline bg-surface";
const section = "space-y-3 border-b border-hairline p-3.5 last:border-b-0";
const label = "block space-y-1.5 text-xs font-medium text-ink-muted";
const tools: MarkKind[] = ["redaction", "text", "highlight", "check", "date", "callout", "signature"];
const emptyValues: FormValues = new Map();
type Tool = "select" | MarkKind;
type Point = { x: number; y: number };
type Gesture = { pointer: number; start: Point; mark: Mark; action: "new" | "move" | "resize" };

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function message(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong.";
}

function point(event: ReactPointerEvent, element: HTMLElement): Point {
  const rect = element.getBoundingClientRect();
  return {
    x: clamp((event.clientX - rect.left) / rect.width, 0, 1),
    y: clamp((event.clientY - rect.top) / rect.height, 0, 1),
  };
}

function updateGesture(gesture: Gesture, end: Point): Mark {
  const { start, mark, action } = gesture;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (action === "move") {
    return { ...mark, x: clamp(mark.x + dx, 0, 1 - mark.w), y: clamp(mark.y + dy, 0, 1 - mark.h) };
  }
  if (action === "resize") {
    return { ...mark, w: clamp(mark.w + dx, 0.005, 1 - mark.x), h: clamp(mark.h + dy, 0.005, 1 - mark.y) };
  }
  return { ...mark, x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), w: Math.abs(dx), h: Math.abs(dy) };
}

function keepOnPage(rect: Rect): Rect {
  const w = clamp(rect.w, 0.005, 1);
  const h = clamp(rect.h, 0.005, 1);
  return { w, h, x: clamp(rect.x, 0, 1 - w), y: clamp(rect.y, 0, 1 - h) };
}

function Thumbnail({ page }: { page: EditorPage }) {
  const element = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [image, setImage] = useState("");
  const { source, index, rotation, marks } = page;
  useEffect(() => {
    const target = element.current;
    if (!target || visible) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setVisible(true);
    }, { rootMargin: "160px" });
    observer.observe(target);
    return () => observer.disconnect();
  }, [visible]);
  useEffect(() => {
    if (!visible) return;
    const controller = new AbortController();
    void (async () => {
      const pdfPage = await source.pdf.getPage(index + 1);
      const { width, height } = pdfPage.getViewport({ scale: 1, rotation });
      const canvas = await renderPage(pdfPage, rotation, 185 / Math.max(width, height), controller.signal);
      try {
        await paintMarks(canvas, marks, width, false, controller.signal);
        controller.signal.throwIfAborted();
        setImage(canvas.toDataURL());
      } finally {
        canvas.width = canvas.height = 0;
      }
    })().catch(() => {});
    return () => controller.abort();
  }, [source, index, rotation, marks, visible]);

  return (
    <div ref={element} className="grid h-[92px] place-items-center overflow-hidden rounded border border-hairline bg-canvas">
      {/* eslint-disable-next-line @next/next/no-img-element -- Browser-generated PDF thumbnail. */}
      {image ? <img src={image} alt="" className="max-h-[86px] max-w-full shadow-sm" draggable={false} />
        : <FileText size={22} className="text-ink-subtle" />}
    </div>
  );
}

function PageSurface({ page, values, zoom, tool, selected, signature, style, onSelect, onMark, onError }: {
  page: EditorPage;
  values: FormValues;
  zoom: number | "fit";
  tool: Tool;
  selected: string | null;
  signature: Signature | undefined;
  style: RedactionStyle;
  onSelect: (id: string | null) => void;
  onMark: (mark: Mark) => void;
  onError: (error: string) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const background = useRef<HTMLCanvasElement>(null);
  const foreground = useRef<HTMLCanvasElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const [proxy, setProxy] = useState<PDFPageProxy>();
  const [available, setAvailable] = useState(0);
  const [draft, setDraft] = useState<Mark>();
  const [ready, setReady] = useState(false);
  const [renderFailed, setRenderFailed] = useState(false);
  const { source, index, rotation } = page;
  const viewport = proxy?.getViewport({ scale: 1, rotation });
  const pointsWidth = viewport?.width ?? 0;
  const pointsHeight = viewport?.height ?? 0;
  const width = Math.max(1, zoom === "fit" ? available - 32 : pointsWidth * zoom / 100);
  const height = pointsWidth ? width * pointsHeight / pointsWidth : 0;
  const report = useEffectEvent(onError);

  useEffect(() => {
    const target = scroller.current;
    if (!target) return;
    const observer = new ResizeObserver(([entry]) => setAvailable(entry.contentRect.width));
    observer.observe(target);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    let cancelled = false;
    void source.pdf.getPage(index + 1).then((result) => {
      if (!cancelled) setProxy(result);
    }).catch((error) => {
      if (!cancelled) {
        setRenderFailed(true);
        report(message(error));
      }
    });
    return () => { cancelled = true; };
  }, [source, index]);
  useEffect(() => {
    const target = background.current;
    if (!proxy || !target || width <= 1 || !height) return;
    const controller = new AbortController();
    const { signal } = controller;
    const scale = Math.min(window.devicePixelRatio || 1, 4096 / Math.max(width, height), Math.sqrt(8_000_000 / (width * height)));
    void (async () => {
      const mode = await setPreviewFields(source.pdf, proxy, values, signal);
      const rendered = await renderPage(proxy, rotation, width / pointsWidth * scale, signal, mode);
      try {
        signal.throwIfAborted();
        target.width = rendered.width;
        target.height = rendered.height;
        target.getContext("2d")?.drawImage(rendered, 0, 0);
        setReady(true);
        setRenderFailed(false);
      } finally {
        rendered.width = rendered.height = 0;
      }
    })().catch((error) => {
      if (!signal.aborted) {
        setRenderFailed(true);
        report(message(error));
      }
    });
    return () => controller.abort();
  }, [proxy, source, values, rotation, width, height, pointsWidth]);
  useEffect(() => {
    const target = foreground.current;
    if (!target || width <= 1 || !height) return;
    const controller = new AbortController();
    const { signal } = controller;
    const marks = draft ? [...page.marks.filter(({ id }) => id !== draft.id), draft] : page.marks;
    const canvas = document.createElement("canvas");
    const scale = Math.min(window.devicePixelRatio || 1, 3000 / Math.max(width, height));
    canvas.width = Math.ceil(width * scale);
    canvas.height = Math.ceil(height * scale);
    void paintMarks(canvas, marks, pointsWidth, true, signal).then(() => {
      if (signal.aborted) return;
      target.width = canvas.width;
      target.height = canvas.height;
      target.getContext("2d")?.drawImage(canvas, 0, 0);
    }).catch((error) => { if (!signal.aborted) report(message(error)); }).finally(() => {
      canvas.width = canvas.height = 0;
    });
    return () => controller.abort();
  }, [page.marks, draft, width, height, pointsWidth]);

  function begin(event: ReactPointerEvent, mark?: Mark, action: Gesture["action"] = "new") {
    const element = surface.current;
    if (!element || !ready || renderFailed || gesture.current || event.button !== 0) return;
    if (!mark && tool === "select") {
      onSelect(null);
      return;
    }
    if (!mark && tool === "signature" && !signature) return;
    event.stopPropagation();
    event.preventDefault();
    const start = point(event, element);
    if (!mark) {
      if (tool === "select") return;
      mark = {
        ...start, id: crypto.randomUUID(), w: 0, h: 0, kind: tool, turns: 0,
        style, color: tool === "highlight" ? "#ffd326" : "#172842",
        size: tool === "check" ? 24 : 14,
        text: tool === "check" ? "✓" : tool === "date" ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date()) :
          tool === "callout" ? "Add a note" : tool === "text" ? "Add text" : "",
        image: tool === "signature" ? signature?.image : undefined,
      };
    }
    onSelect(mark.id);
    gesture.current = { pointer: event.pointerId, start, mark, action };
    element.setPointerCapture(event.pointerId);
    setDraft(mark);
  }

  function finish(event: ReactPointerEvent<HTMLDivElement>) {
    const active = gesture.current;
    if (!active || active.pointer !== event.pointerId) return;
    gesture.current = null;
    setDraft(undefined);
    let mark = updateGesture(active, point(event, event.currentTarget));
    if (active.action === "new" && (mark.w * width < 4 || mark.h * height < 4)) {
      if (mark.kind === "redaction" || mark.kind === "highlight") {
        onSelect(null);
        return;
      }
      const w = mark.kind === "check" ? 0.07 : mark.kind === "signature" ? 0.28 : 0.32;
      const h = mark.kind === "signature" && signature ? clamp(w * width / height / signature.aspect, 0.025, 0.2) :
        mark.kind === "callout" ? 0.12 : 0.07;
      mark = { ...mark, ...keepOnPage({ ...active.start, w, h }) };
    }
    onMark(mark);
  }

  const visibleMarks = draft ? [...page.marks.filter(({ id }) => id !== draft.id), draft] : page.marks;

  return (
    <div ref={scroller} className="bg-dot-grid relative min-h-[420px] flex-1 overflow-auto bg-canvas" aria-label="PDF page viewer">
      {renderFailed && <p className="p-5 text-sm text-ink-muted">This page could not be rendered.</p>}
      {!ready && !renderFailed && <div role="status" className="flex items-center justify-center gap-2 py-20 text-xs text-ink-muted"><Loader2 size={15} className="animate-spin" /> Rendering page…</div>}
      {height > 0 && (
        <div className="w-max min-w-full px-4 py-5">
          <div ref={surface} aria-label="PDF editing surface"
            className={`relative mx-auto isolate overflow-hidden bg-white shadow-lg ${tool === "select" ? "" : "touch-none cursor-crosshair"} ${ready && !renderFailed ? "" : "invisible"}`}
            style={{ width, height }}
            onPointerDown={(event) => begin(event)}
            onPointerMove={(event) => {
              const active = gesture.current;
              if (active?.pointer === event.pointerId) setDraft(updateGesture(active, point(event, event.currentTarget)));
            }}
            onPointerUp={finish}
            onLostPointerCapture={() => { gesture.current = null; setDraft(undefined); }}>
            <canvas ref={background} className="pointer-events-none absolute inset-0 size-full" />
            <canvas ref={foreground} className="pointer-events-none absolute inset-0 size-full" />
            {visibleMarks.map((mark) => {
              const focused = selected === mark.id;
              const editing = tool === "select";
              const blur = mark.kind === "redaction" && mark.style === "blur";
              return (
                <div key={mark.id}
                  className={`absolute ${mark.kind === "redaction" ? "z-10" : ""} ${blur ? "bg-black/25 backdrop-blur-[7px]" : ""} ${focused ? "outline-2 outline-blue-500" : ""} ${editing ? "" : "pointer-events-none"}`}
                  style={{ left: `${mark.x * 100}%`, top: `${mark.y * 100}%`, width: `${mark.w * 100}%`, height: `${mark.h * 100}%` }}>
                  {editing && (
                    <button type="button" aria-label={`Move ${markLabels[mark.kind]}`}
                      className="absolute inset-0 size-full touch-none cursor-move border border-blue-500/30 focus-visible:outline-2 focus-visible:outline-blue-500"
                      onClick={() => onSelect(mark.id)}
                      onPointerDown={(event) => begin(event, mark, "move")}
                      onKeyDown={(event) => {
                        const step = event.shiftKey ? 0.025 : 0.005;
                        const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
                        const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
                        if (dx || dy) {
                          event.preventDefault();
                          onMark({ ...mark, ...keepOnPage({ ...mark, x: mark.x + dx, y: mark.y + dy }) });
                        }
                      }} />
                  )}
                  {focused && editing && (
                    <button type="button" aria-label={`Resize ${markLabels[mark.kind]}`}
                      className="absolute right-0 bottom-0 size-3.5 touch-none cursor-nwse-resize border border-white bg-blue-600 focus-visible:outline-2 focus-visible:outline-blue-600"
                      onPointerDown={(event) => begin(event, mark, "resize")}
                      onKeyDown={(event) => {
                        const step = event.shiftKey ? 0.025 : 0.005;
                        const dw = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
                        const dh = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
                        if (dw || dh) {
                          event.preventDefault();
                          onMark(updateGesture({ pointer: 0, mark, action: "resize", start: { x: 0, y: 0 } }, { x: dw, y: dh }));
                        }
                      }} />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function SignaturePanel({ signatures, selected, onChoose, onSave, onRemove, onError }: {
  signatures: Signature[];
  selected: string | undefined;
  onChoose: (signature: Signature) => void;
  onSave: (signature: Signature) => void;
  onRemove: (id: string) => void;
  onError: (error: string) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stroke = useRef<{ pointer: number; previous: Point; end: Point } | null>(null);
  const upload = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState("Draw");
  const [typed, setTyped] = useState("");
  const [font, setFont] = useState<keyof typeof signatureFonts>("Cursive");
  const [uploaded, setUploaded] = useState<Signature>();
  const [uploading, setUploading] = useState(false);

  function signaturePoint(event: ReactPointerEvent<HTMLCanvasElement>) {
    const target = event.currentTarget;
    const relative = point(event, target);
    return { x: relative.x * target.width, y: relative.y * target.height };
  }

  function save() {
    try {
      const text = typed.trim();
      const signature = mode === "Type" && text ? typeSignature(text, font)
        : mode === "Draw" && canvas.current ? captureSignature(canvas.current, "Drawn signature")
          : mode === "Upload" ? uploaded : undefined;
      if (!signature) throw new Error("Add a signature or initials first.");
      onSave(signature);
    } catch (error) {
      onError(message(error));
    }
  }

  return (
    <div className={section}>
      <h2 className="text-sm font-semibold">Signature &amp; initials</h2>
      {signatures.length > 0 && (
        <ul className="max-h-36 space-y-1.5 overflow-auto">
          {signatures.map((signature) => (
            <li key={signature.id} className="flex gap-1">
              <button type="button" className={`${button} flex-1 justify-start ${selected === signature.id ? "border-butter" : ""}`}
                onClick={() => onChoose(signature)} aria-pressed={selected === signature.id}>
                {/* eslint-disable-next-line @next/next/no-img-element -- Local PNG from the signature pad. */}
                <img src={signature.image} alt="" className="h-6 w-14 rounded-sm bg-white object-contain" />
                <span className="min-w-0 truncate">{signature.label}</span>
              </button>
              <button type="button" className={iconButton} aria-label={`Remove ${signature.label}`} onClick={() => onRemove(signature.id)}><Trash2 size={14} /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="grid grid-cols-3 gap-1">
        {["Draw", "Type", "Upload"].map((item) => (
          <button type="button" key={item} className={`${button} ${item === mode ? "border-butter" : ""}`}
            aria-pressed={item === mode} onClick={() => setMode(item)}>{item}</button>
        ))}
      </div>
      <div hidden={mode !== "Draw"} className="space-y-1.5">
        <canvas ref={canvas} width={720} height={220}
          aria-label="Draw signature or initials"
          className="w-full touch-none rounded-md border border-hairline-strong bg-white"
          onPointerDown={(event) => {
            if (stroke.current || event.button !== 0) return;
            const target = event.currentTarget;
            const ctx = target.getContext("2d");
            if (!ctx) return;
            const p = signaturePoint(event);
            stroke.current = { pointer: event.pointerId, previous: p, end: p };
            target.setPointerCapture(event.pointerId);
            ctx.fillStyle = ctx.strokeStyle = "#172842";
            ctx.lineWidth = 6;
            ctx.lineCap = ctx.lineJoin = "round";
            ctx.beginPath();
            ctx.arc(p.x, p.y, 3, 0, 2 * Math.PI);
            ctx.fill();
          }}
          onPointerMove={(event) => {
            const active = stroke.current;
            const ctx = event.currentTarget.getContext("2d");
            if (!active || active.pointer !== event.pointerId || !ctx) return;
            const p = signaturePoint(event);
            const mid = { x: (p.x + active.previous.x) / 2, y: (p.y + active.previous.y) / 2 };
            ctx.beginPath();
            ctx.moveTo(active.end.x, active.end.y);
            ctx.quadraticCurveTo(active.previous.x, active.previous.y, mid.x, mid.y);
            ctx.stroke();
            stroke.current = { pointer: active.pointer, previous: p, end: mid };
          }}
          onPointerUp={(event) => {
            const active = stroke.current;
            const ctx = event.currentTarget.getContext("2d");
            if (!active || active.pointer !== event.pointerId || !ctx) return;
            const p = signaturePoint(event);
            ctx.beginPath();
            ctx.moveTo(active.end.x, active.end.y);
            ctx.quadraticCurveTo(active.previous.x, active.previous.y, p.x, p.y);
            ctx.stroke();
            stroke.current = null;
          }}
          onLostPointerCapture={() => { stroke.current = null; }} />
        <button type="button" className="text-xs text-ink-muted underline underline-offset-2" onClick={() => {
          const target = canvas.current;
          target?.getContext("2d")?.clearRect(0, 0, target.width, target.height);
        }}>Clear drawing</button>
      </div>
      {mode === "Type" && (
        <>
          <label className={label}><span>Signature text</span><input className={input} value={typed} maxLength={40}
            onChange={(event) => setTyped(event.currentTarget.value)} /></label>
          <label className={label}><span>Style</span><select className={input} value={font}
            onChange={(event) => setFont(event.currentTarget.value as keyof typeof signatureFonts)}>
            {Object.keys(signatureFonts).map((choice) => <option key={choice}>{choice}</option>)}
          </select></label>
          {typed && <div className="wrap-anywhere rounded-md bg-white px-2 py-1 text-2xl text-[#172842]"
            style={{ fontFamily: signatureFonts[font], fontStyle: font === "Serif" ? "italic" : undefined }}>{typed}</div>}
        </>
      )}
      {mode === "Upload" && (
        <>
          <input ref={upload} type="file" className="hidden" accept="image/png" aria-label="Upload signature PNG"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (!file) return;
              setUploading(true);
              setUploaded(undefined);
              void uploadSignature(file).then(setUploaded).catch((error) => onError(message(error)))
                .finally(() => setUploading(false));
            }} />
          <button type="button" className={button} disabled={uploading} onClick={() => upload.current?.click()}>
            <Upload size={14} /> {uploading ? "Reading PNG…" : "Choose PNG"}
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element -- Local uploaded signature preview. */}
          {uploaded && <img src={uploaded.image} alt={uploaded.label} className="max-h-20 rounded bg-white object-contain p-1" />}
        </>
      )}
      <button type="button" className={`${button} w-full`} disabled={uploading} onClick={save}><Plus size={14} /> Save and place signature</button>
      {selected && <p className="text-xs text-ink-muted">Click or drag on the page to place your signature.</p>}
    </div>
  );
}

export function PdfEditorStudioToolView({ incomingPayload, onRunComplete }: PdfEditorStudioToolViewProps) {
  const picker = useRef<HTMLInputElement>(null);
  const lifetime = useRef<AbortController>(null);
  const operation = useRef<"import" | "export" | null>(null);
  const draggedPage = useRef<string>(null);
  const dragDepth = useRef(0);
  const [pages, setPages] = useState<EditorPage[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [markId, setMarkId] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>("select");
  const [zoom, setZoom] = useState<number | "fit">("fit");
  const [redactionStyle, setRedactionStyle] = useState<RedactionStyle>("black");
  const [signatureId, setSignatureId] = useState<string>();
  const [signatures, setSignatures] = useState<Signature[]>([]);
  const [formValues, setFormValues] = useState<ReadonlyMap<Source, FormValues>>(new Map());
  const [deletedProtected, setDeletedProtected] = useState<ReadonlySet<Source>>(new Set());
  const [options, setOptions] = useState<ExportOptions>({ trueRedact: true, dpi: 200, compress: false, quality: 0.78 });
  const [busy, setBusy] = useState<"import" | "export" | null>(incomingPayload?.kind === "pdf" ? "import" : null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [dropping, setDropping] = useState(false);
  const [estimate, setEstimate] = useState<{
    bytes: number; pages: EditorPage[]; options: ExportOptions; formValues: ReadonlyMap<Source, FormValues>;
  }>();
  const activeIndex = pages.findIndex(({ id }) => id === activeId);
  const active = pages[activeIndex];
  const selectedMark = active?.marks.find(({ id }) => id === markId);
  const selectedSignature = signatures.find(({ id }) => id === signatureId);
  const selectedPages = pages.filter(({ selected }) => selected);
  const sources = [...new Set(pages.map(({ source }) => source))];
  const originalBytes = sources.reduce((bytes, source) => bytes + source.bytes, 0);
  const protectedSources = new Set(deletedProtected);
  for (const { source, marks } of pages) {
    if (marks.some(({ kind }) => kind === "redaction")) protectedSources.add(source);
  }
  const hasMasks = pages.some(({ marks }) => marks.some(({ kind }) => kind === "redaction"));
  const currentEstimate = estimate?.pages === pages && estimate.options === options && estimate.formValues === formValues
    ? estimate.bytes
    : undefined;

  async function addFiles(files: readonly File[] | "sample", signal: AbortSignal) {
    if (operation.current || signal.aborted || (files !== "sample" && !files.length)) return;
    operation.current = "import";
    setBusy("import");
    setError("");
    setStatus("");
    const imported: EditorPage[] = [];
    const errors: string[] = [];
    try {
      const input = files === "sample" ? [await makeSampleNda()] : files;
      for (const file of input) {
        if (signal.aborted) break;
        try {
          const source = await readSource(file, signal);
          imported.push(...source.pages.map(({ rotation }, index) => ({
            id: `${source.id}-${index}`, source, index, rotation, marks: [], selected: false,
          })));
        } catch (failure) {
          errors.push(`${file.name} — ${message(failure)}`);
        }
      }
      if (!signal.aborted) {
        setPages((current) => [...current, ...imported]);
        if (imported.length) {
          setActiveId((current) => current ?? imported[0].id);
          setStatus(`Added ${imported.length} ${imported.length === 1 ? "page" : "pages"}.`);
        }
      }
    } catch (failure) {
      errors.push(message(failure));
    } finally {
      operation.current = null;
      if (!signal.aborted) {
        setBusy(null);
        setError(errors.join("\n"));
      }
    }
  }

  const importIncoming = useEffectEvent((payload: IncomingPayload, signal: AbortSignal) => {
    void addFiles(getIncomingFiles(payload), signal);
  });
  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    const timer = window.setTimeout(() => setSignatures(readSignatures()), 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, []);
  useEffect(() => {
    const signal = lifetime.current?.signal;
    if (!signal || incomingPayload?.kind !== "pdf") return;
    const timer = window.setTimeout(() => importIncoming(incomingPayload, signal), 0);
    return () => window.clearTimeout(timer);
  }, [incomingPayload]);

  useEffect(() => {
    if (!options.compress || !pages.length || busy) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void estimateCompression(pages, options, formValues, controller.signal).then((bytes) => {
        if (!controller.signal.aborted) setEstimate({ bytes, pages, options, formValues });
      }).catch(() => {
        if (!controller.signal.aborted) setEstimate({ bytes: 0, pages, options, formValues });
      });
    }, 420);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [options, pages, formValues, busy]);

  function importFiles(files: readonly File[] | "sample") {
    const signal = lifetime.current?.signal;
    if (signal) void addFiles(files, signal);
  }

  function selectPage(id: string) {
    setActiveId(id);
    setMarkId(null);
  }

  function editPage(id: string, update: (page: EditorPage) => EditorPage) {
    setPages((current) => current.map((page) => page.id === id ? update(page) : page));
  }

  function movePage(id: string, to: number) {
    setPages((current) => {
      const from = current.findIndex((page) => page.id === id);
      if (from < 0 || to < 0 || to >= current.length || from === to) return current;
      const ordered = current.slice();
      const [page] = ordered.splice(from, 1);
      ordered.splice(to, 0, page);
      return ordered;
    });
  }

  function deletePage() {
    if (!active) return;
    const remaining = pages.filter(({ id }) => id !== active.id);
    if (!remaining.some(({ source }) => source === active.source)) {
      active.source.close();
      setFormValues((current) => {
        const next = new Map(current);
        next.delete(active.source);
        return next;
      });
      setDeletedProtected((current) => {
        const next = new Set(current);
        next.delete(active.source);
        return next;
      });
    } else if (active.marks.some(({ kind }) => kind === "redaction")) {
      setDeletedProtected((current) => new Set(current).add(active.source));
    }
    setPages(remaining);
    setActiveId(remaining[Math.min(activeIndex, remaining.length - 1)]?.id ?? null);
    setMarkId(null);
  }

  function saveMark(mark: Mark) {
    if (!active) return;
    editPage(active.id, (page) => ({
      ...page,
      marks: page.marks.some(({ id }) => id === mark.id)
        ? page.marks.map((item) => item.id === mark.id ? mark : item)
        : [...page.marks, mark],
    }));
    setMarkId(mark.id);
  }

  function setField(source: Source, name: string, value: string | boolean) {
    setFormValues((current) => new Map(current).set(source, new Map(current.get(source)).set(name, value)));
  }

  function chooseSignature(signature: Signature) {
    setSignatureId(signature.id);
    setTool("signature");
  }

  function saveSignatures(next: Signature[]) {
    try {
      writeSignatures(next);
      setError("");
    } catch {
      setError("Browser storage is unavailable or full. Signatures can still be used during this session.");
    }
    setSignatures(next);
  }

  async function download(pagesToExport: EditorPage[], extracted: boolean) {
    const signal = lifetime.current?.signal;
    if (!pagesToExport.length || !signal || signal.aborted || operation.current) return;
    operation.current = "export";
    setBusy("export");
    setError("");
    setStatus("");
    try {
      const blob = await exportPdf(pagesToExport, protectedSources, options, formValues, signal);
      signal.throwIfAborted();
      const stem = pagesToExport[0].source.name.replace(/\.pdf$/i, "");
      const filename = pdfFilename(`${stem}-${extracted ? "extracted" : options.compress ? "compressed" : "edited"}`);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus(`Downloaded ${filename} · ${formatBytes(blob.size)}`);
      onRunComplete?.();
    } catch (failure) {
      if (!signal.aborted) setError(message(failure));
    } finally {
      operation.current = null;
      if (!signal.aborted) setBusy(null);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1540px] space-y-4 px-4 py-6 sm:px-6 lg:px-8"
      onDragEnter={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        dragDepth.current++;
        setDropping(true);
      }}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = busy ? "none" : "copy";
      }}
      onDragLeave={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (!dragDepth.current) setDropping(false);
      }}
      onDrop={(event) => {
        if (!event.dataTransfer.files.length) return;
        event.preventDefault();
        event.stopPropagation();
        dragDepth.current = 0;
        setDropping(false);
        importFiles(Array.from(event.dataTransfer.files));
      }}>
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-4">
        <div>
          <p className="mb-1 inline-flex items-center gap-1.5 font-mono text-[11px] text-sage"><ShieldCheck size={13} /> Files stay on this device</p>
          <h1 className="text-[24px] font-bold tracking-display text-ink">PDF Editor, Sign &amp; True-Redact Studio</h1>
          <p className="mt-1 text-[13px] text-ink-muted">Edit pages, fill forms, sign, and permanently cover sensitive content.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input ref={picker} type="file" accept="application/pdf,.pdf" multiple className="hidden" aria-label="Choose PDF files"
            onChange={(event) => {
              importFiles(Array.from(event.currentTarget.files ?? []));
              event.currentTarget.value = "";
            }} />
          <button type="button" className={active ? button : primary} disabled={busy !== null} onClick={() => picker.current?.click()}>
            <Upload size={15} /> {active ? "Add PDFs" : "Open PDFs"}
          </button>
          <button type="button" className={button} disabled={busy !== null} onClick={() => importFiles("sample")}>
            <FileText size={15} /> Try sample NDA
          </button>
        </div>
      </header>

      {error && <p role="alert" className="whitespace-pre-line rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-ink">{error}</p>}
      <div aria-live="polite" role="status" className={busy || status ? "flex items-center gap-2 text-xs text-ink-muted" : "sr-only"}>
        {busy && <Loader2 size={14} className="animate-spin text-butter" />}
        {busy === "import" ? "Opening PDFs…" : busy === "export" ? "Building PDF on this device…" : status}
      </div>

      {!active ? (
        <div className={`bg-dot-grid grid min-h-80 place-items-center rounded-xl border border-dashed bg-surface px-6 py-14 text-center ${dropping ? "border-butter" : "border-hairline-strong"}`}>
          <div className="space-y-3">
            <div className="mx-auto grid size-12 place-items-center rounded-xl border border-hairline bg-canvas text-butter"><FileStack size={23} /></div>
            <h2 className="text-base font-semibold text-ink">Drop PDFs here</h2>
            <p className="text-sm text-ink-muted">Open one or more files, or try the two-page NDA with fillable fields.</p>
          </div>
        </div>
      ) : (
        <fieldset disabled={busy !== null} className={`min-w-0 space-y-3 text-ink ${dropping ? "rounded-xl outline-2 outline-butter" : ""}`}>
          <div className={`${pane} flex flex-wrap items-center gap-1.5 p-2`} aria-label="Editing tools" role="group">
            <button type="button" className={`${button} ${tool === "select" ? "border-butter text-butter" : ""}`} aria-pressed={tool === "select"}
              onClick={() => setTool("select")}><MousePointer2 size={14} /> Select</button>
            {tools.map((item) => (
              <button type="button" key={item} className={`${button} ${tool === item ? "border-butter text-butter" : ""}`} aria-pressed={tool === item}
                onClick={() => { setTool(item); setMarkId(null); }}>
                {item === "redaction" && <ScanLine size={14} />}
                {markLabels[item]}
              </button>
            ))}
            {tool === "redaction" && (
              <label className="ml-1 flex items-center gap-1.5 text-xs text-ink-muted">
                <span>Mask</span>
                <select className={input} value={redactionStyle} onChange={(event) => setRedactionStyle(event.currentTarget.value as RedactionStyle)}>
                  <option value="black">Solid black</option><option value="white">Solid white</option><option value="blur">Blur preview</option>
                </select>
              </label>
            )}
          </div>

          <div className="grid min-w-0 items-start gap-3 lg:grid-cols-[154px_minmax(0,1fr)_264px]">
            <aside className={pane} aria-label="Pages">
              <div className="flex items-center justify-between gap-2 border-b border-hairline p-3">
                <h2 className="text-sm font-semibold">Pages</h2>
                <span className="font-mono text-xs tabular-nums text-ink-muted">{pages.length}</span>
              </div>
              <ol className="flex max-h-[62vh] gap-2 overflow-auto p-2 lg:block lg:space-y-2">
                {pages.map((page, index) => (
                  <li key={page.id} draggable={busy === null}
                    className={`w-32 shrink-0 rounded-md border p-1.5 lg:w-auto ${page.id === active.id ? "border-butter bg-butter/5" : "border-hairline bg-canvas"}`}
                    onDragStart={(event) => {
                      draggedPage.current = page.id;
                      event.dataTransfer.effectAllowed = "move";
                      event.dataTransfer.setData("text/plain", page.id);
                    }}
                    onDragEnd={() => { draggedPage.current = null; }}
                    onDragOver={(event) => { if (draggedPage.current) event.preventDefault(); }}
                    onDrop={(event) => {
                      if (!draggedPage.current) return;
                      event.preventDefault();
                      event.stopPropagation();
                      movePage(draggedPage.current, index);
                      draggedPage.current = null;
                    }}>
                    <button type="button" className="block w-full rounded text-left focus-visible:outline-2 focus-visible:outline-butter"
                      aria-label={`View page ${index + 1} from ${page.source.name}`} aria-current={page.id === active.id ? "page" : undefined}
                      onClick={() => selectPage(page.id)}>
                      <Thumbnail page={page} />
                    </button>
                    <div className="mt-1.5 flex items-center justify-between gap-1 text-xs text-ink-muted">
                      <label className="flex items-center gap-1.5">
                        <input type="checkbox" className="accent-butter" checked={page.selected} aria-label={`Select page ${index + 1} for extraction`}
                          onChange={(event) => {
                            const selected = event.currentTarget.checked;
                            editPage(page.id, (current) => ({ ...current, selected }));
                          }} />
                        Page {index + 1}
                      </label>
                      <Grip size={14} className="cursor-grab text-ink-subtle" aria-hidden="true" />
                    </div>
                  </li>
                ))}
              </ol>
              <div className="space-y-2 border-t border-hairline p-2">
                <div className="flex flex-wrap justify-between">
                  <button type="button" className={iconButton} aria-label="Move page up" title="Move page up"
                    disabled={activeIndex === 0} onClick={() => movePage(active.id, activeIndex - 1)}><ArrowUp size={15} /></button>
                  <button type="button" className={iconButton} aria-label="Move page down" title="Move page down"
                    disabled={activeIndex === pages.length - 1} onClick={() => movePage(active.id, activeIndex + 1)}><ArrowDown size={15} /></button>
                  <button type="button" className={iconButton} aria-label="Rotate page clockwise" title="Rotate page clockwise"
                    onClick={() => editPage(active.id, (page) => ({
                      ...page, rotation: normalizeRotation(page.rotation + 90), marks: page.marks.map(rotateMark),
                    }))}><RotateCw size={15} /></button>
                  <button type="button" className={iconButton} aria-label="Delete page" title="Delete page"
                    onClick={deletePage}><Trash2 size={15} /></button>
                </div>
                <button type="button" className={`${button} w-full`} disabled={!selectedPages.length}
                  onClick={() => void download(selectedPages, true)}>Extract selected{selectedPages.length ? ` (${selectedPages.length})` : ""}</button>
              </div>
            </aside>

            <section className={`${pane} flex min-h-[500px] flex-col overflow-hidden lg:h-[min(75vh,880px)]`} aria-label="Page workspace">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold" title={active.source.name}>{active.source.name}</p>
                  <p className="text-[11px] text-ink-muted">Page {activeIndex + 1} of {pages.length}</p>
                </div>
                <div className="flex items-center gap-1" role="group" aria-label="Zoom">
                  <button type="button" className={iconButton} aria-label="Zoom out"
                    disabled={zoom === 50} onClick={() => setZoom(clamp((zoom === "fit" ? 100 : zoom) - 25, 50, 200))}><Minus size={14} /></button>
                  <select className={`${input} w-auto`} aria-label="Page zoom" value={zoom}
                    onChange={(event) => setZoom(event.currentTarget.value === "fit" ? "fit" : Number(event.currentTarget.value))}>
                    <option value="fit">Fit width</option>
                    {[50, 75, 100, 125, 150, 175, 200].map((size) => <option key={size} value={size}>{size}%</option>)}
                  </select>
                  <button type="button" className={iconButton} aria-label="Zoom in"
                    disabled={zoom === 200} onClick={() => setZoom(clamp((zoom === "fit" ? 100 : zoom) + 25, 50, 200))}><Plus size={14} /></button>
                </div>
              </div>
              <PageSurface key={`${active.id}:${active.rotation}`} page={active} values={formValues.get(active.source) ?? emptyValues}
                zoom={zoom} tool={busy ? "select" : tool} selected={markId} signature={selectedSignature} style={redactionStyle}
                onSelect={setMarkId} onMark={saveMark} onError={setError} />
              <p className="border-t border-hairline px-3 py-2 text-[11px] text-ink-muted">
                {tool === "select" ? "Select a mark to move or resize it. Arrow keys adjust the focused control."
                  : tool === "redaction" || tool === "highlight" ? "Drag over the area to cover."
                  : tool === "signature" && !selectedSignature ? "Create or choose a signature before placing it."
                  : "Click to place, or drag to set the size."}
              </p>
            </section>

            <aside className={pane} aria-label="Editing options">
              <div className={section}>
                <h2 className="text-sm font-semibold">Export PDF</h2>
                <label className="flex items-start gap-2 text-xs font-medium">
                  <input type="checkbox" className="mt-0.5 accent-butter" checked={options.trueRedact}
                    onChange={(event) => setOptions({ ...options, trueRedact: event.currentTarget.checked })} />
                  <span>True Flatten Redact <span className="mt-1 block font-normal text-ink-muted">Exports PDFs with redactions as page images to remove the underlying PDF objects.</span></span>
                </label>
                {hasMasks && !options.trueRedact && !options.compress && (
                  <p className="rounded-md border border-red-500/40 bg-red-500/10 p-2 text-xs font-semibold">Overlay only. Covered content remains recoverable in this export.</p>
                )}
                <label className={label}><span>Raster resolution</span><select className={input} value={options.dpi}
                  onChange={(event) => setOptions({ ...options, dpi: Number(event.currentTarget.value) as ExportOptions["dpi"] })}>
                  {[150, 200, 300].map((dpi) => <option key={dpi} value={dpi}>{dpi} DPI</option>)}
                </select></label>
                <label className="flex items-center gap-2 text-xs font-medium">
                  <input type="checkbox" className="accent-butter" checked={options.compress}
                    onChange={(event) => setOptions({ ...options, compress: event.currentTarget.checked })} /> Compress PDF
                </label>
                {options.compress && (
                  <div className="space-y-2">
                    <p className="text-xs text-ink-muted">Converts pages to JPEG images. Text selection and interactive fields are removed.</p>
                    <label className={label}><span>JPEG quality {Math.round(options.quality * 100)}%</span>
                      <input className="w-full accent-butter" type="range" min="25" max="95" step="1"
                        value={Math.round(options.quality * 100)} onChange={(event) => setOptions({ ...options, quality: Number(event.currentTarget.value) / 100 })} />
                    </label>
                    <p aria-live="polite" className="font-mono text-[11px] text-ink-muted">
                      {formatBytes(originalBytes)} input → {currentEstimate === undefined ? "estimating…"
                        : currentEstimate ? `≈ ${formatBytes(currentEstimate)} estimated` : "estimate unavailable"}
                    </p>
                  </div>
                )}
                <button type="button" className={`${primary} w-full`} onClick={() => void download(pages, false)}><Download size={15} /> Download PDF</button>
              </div>

              {active.marks.length > 0 && (
                <div className={section}>
                  <h2 className="text-sm font-semibold">Page marks</h2>
                  <label className={label}><span>Selected mark</span>
                    <select className={input} value={markId ?? ""} onChange={(event) => {
                      setMarkId(event.currentTarget.value || null);
                      setTool("select");
                    }}>
                      <option value="">Choose a mark</option>
                      {active.marks.map((mark, index) => <option key={mark.id} value={mark.id}>{index + 1}. {markLabels[mark.kind]}</option>)}
                    </select>
                  </label>
                  {selectedMark && (
                    <>
                      {["text", "callout", "date"].includes(selectedMark.kind) && (
                        <label className={label}><span>Text</span><textarea className={input} rows={2} value={selectedMark.text}
                          onChange={(event) => saveMark({ ...selectedMark, text: event.currentTarget.value })} /></label>
                      )}
                      {["text", "callout", "date", "check"].includes(selectedMark.kind) && (
                        <label className={label}><span>Font size {selectedMark.size} pt</span>
                          <input className="w-full accent-butter" type="range" min="6" max="72" value={selectedMark.size}
                            onChange={(event) => saveMark({ ...selectedMark, size: Number(event.currentTarget.value) })} /></label>
                      )}
                      {["text", "highlight", "check", "date", "callout"].includes(selectedMark.kind) && (
                        <label className="flex items-center gap-2 text-xs text-ink-muted"><span>Color</span>
                          <input className="h-7 w-10 cursor-pointer" type="color" value={selectedMark.color}
                            onChange={(event) => saveMark({ ...selectedMark, color: event.currentTarget.value })} /></label>
                      )}
                      {selectedMark.kind === "redaction" && (
                        <label className={label}><span>Mask</span>
                          <select className={input} value={selectedMark.style}
                            onChange={(event) => saveMark({ ...selectedMark, style: event.currentTarget.value as RedactionStyle })}>
                            <option value="black">Solid black</option><option value="white">Solid white</option><option value="blur">Blur preview</option>
                          </select>
                          {selectedMark.style === "blur" && <span className="block">Blur previews export as solid black.</span>}
                        </label>
                      )}
                      <button type="button" className={button} onClick={() => {
                        editPage(active.id, (page) => ({ ...page, marks: page.marks.filter(({ id }) => id !== selectedMark.id) }));
                        setMarkId(null);
                      }}><Trash2 size={13} /> Remove mark</button>
                    </>
                  )}
                </div>
              )}

              {active.source.fields.length > 0 && (
                <div className={section}>
                  <h2 className="text-sm font-semibold">Form fields</h2>
                  <p className="truncate text-xs text-ink-muted" title={active.source.name}>{active.source.name}</p>
                  {active.source.fields.map((field) => {
                    const value = formValues.get(active.source)?.get(field.name) ?? field.value;
                    if (field.kind === "checkbox") {
                      return <label key={field.name} className="flex items-start gap-2 text-xs">
                        <input type="checkbox" checked={value === true} className="mt-0.5 accent-butter"
                          onChange={(event) => setField(active.source, field.name, event.currentTarget.checked)} />
                        {field.name}
                      </label>;
                    }
                    const props = {
                      className: input, maxLength: field.maxLength, value: String(value),
                      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setField(active.source, field.name, event.currentTarget.value),
                    };
                    return <label key={field.name} className={label}><span className="wrap-anywhere">{field.name}</span>
                      {field.multiline ? <textarea {...props} rows={3} /> : <input {...props} />}</label>;
                  })}
                </div>
              )}

              <SignaturePanel signatures={signatures} selected={signatureId} onChoose={chooseSignature}
                onSave={(signature) => {
                  saveSignatures([...signatures.filter(({ id }) => id !== signature.id), signature]);
                  chooseSignature(signature);
                }}
                onRemove={(id) => {
                  saveSignatures(signatures.filter((signature) => signature.id !== id));
                  if (signatureId === id) setSignatureId(undefined);
                }}
                onError={setError} />
            </aside>
          </div>
        </fieldset>
      )}
    </div>
  );
}

export default PdfEditorStudioToolView;
