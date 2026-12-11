"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Brush, Copy, Download, Eraser, ImagePlus, Pipette, Redo2, Undo2, Upload, WandSparkles } from "lucide-react";
import { loadImageFromFile } from "@/lib/annotator-studio";
import {
  canvasContext,
  encodeCutout,
  keyMask,
  paintMask,
  readPhoto,
  renderCutout,
  sampleColor,
  wandMask,
  type Backdrop,
  type MaskEdit,
  type Point,
} from "@/lib/bg-cutout";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

const button = "inline-flex cursor-pointer items-center justify-center gap-2 rounded-md border border-hairline px-3 py-2 text-xs font-medium text-ink hover:bg-surface-hover disabled:cursor-default disabled:opacity-40";
const primary = "inline-flex cursor-pointer items-center justify-center gap-2 rounded-md bg-butter px-3 py-2 text-xs font-semibold text-butter-ink hover:bg-butter-hover disabled:cursor-default disabled:opacity-50";
const checker = "bg-conic-[#a49d95_25%,#c9c3bb_0_50%,#a49d95_0_75%,#c9c3bb_0] bg-size-[20px_20px]";
const panel = "space-y-3 rounded-lg border border-hairline bg-surface p-4";
const keyPresets = [
  { name: "Green screen", color: "#00ff00" },
  { name: "Blue screen", color: "#0000ff" },
  { name: "White backdrop", color: "#ffffff" },
];
const modes = [
  { id: "wand", title: "Magic wand", Icon: WandSparkles },
  { id: "chroma", title: "Chroma key", Icon: Pipette },
  { id: "brush", title: "Brush", Icon: Brush },
] as const;

const modeHints = {
  wand: "Click a background pixel to remove adjoining pixels of a similar color.",
  chroma: "Click the image to sample a color, then apply the key across the whole image.",
  brush: "Drag on the image to erase or restore the mask.",
};

interface Photo {
  original: ImageData;
  preview: ImageData;
  name: string;
  resized: boolean;
}

interface History {
  entries: MaskEdit[];
  index: number;
}

interface Stroke {
  id: number;
  point: Point;
  base: MaskEdit;
  draft: MaskEdit;
  radius: number;
  softness: number;
  restore: boolean;
  changed: boolean;
}

function Slider({ label, value, min = 0, max, unit = "", onChange }: {
  label: string;
  value: number;
  min?: number;
  max: number;
  unit?: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block space-y-1 text-xs text-ink-muted">
      <span className="flex justify-between gap-3">
        <span>{label}</span>
        <span className="font-mono tabular-nums text-ink">{value}{unit}</span>
      </span>
      <input
        className="block h-5 w-full cursor-pointer"
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

function ColorControl({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="flex items-center gap-2 text-xs text-ink-muted">
      <input
        type="color"
        className="h-7 w-8 shrink-0 cursor-pointer rounded border border-hairline"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {label}
    </label>
  );
}

export default function BgCutoutToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete: () => void;
}) {
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [history, setHistory] = useState<History>({ entries: [], index: 0 });
  const [mode, setMode] = useState<(typeof modes)[number]["id"]>("wand");
  const [tolerance, setTolerance] = useState(25);
  const [keyTolerance, setKeyTolerance] = useState(24);
  const [keyColor, setKeyColor] = useState(keyPresets[0].color);
  const [spill, setSpill] = useState(45);
  const [brushSize, setBrushSize] = useState(48);
  const [softness, setSoftness] = useState(35);
  const [restore, setRestore] = useState(false);
  const [feather, setFeather] = useState(0);
  const [outline, setOutline] = useState(0);
  const [outlineColor, setOutlineColor] = useState("#ffffff");
  const [backdropKind, setBackdropKind] = useState<Backdrop["kind"]>("transparent");
  const [solid, setSolid] = useState("#edb98d");
  const [start, setStart] = useState("#f1c388");
  const [end, setEnd] = useState("#9467aa");
  const [background, setBackground] = useState<{ image: HTMLImageElement; name: string } | null>(null);
  const [compare, setCompare] = useState(false);
  const [split, setSplit] = useState(50);
  const [format, setFormat] = useState<"image/png" | "image/webp">("image/png");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingBackground, setLoadingBackground] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [revision, setRevision] = useState(0);
  const [cursor, setCursor] = useState<Point | null>(null);
  const sourceInput = useRef<HTMLInputElement>(null);
  const backdropInput = useRef<HTMLInputElement>(null);
  const previewCanvas = useRef<HTMLCanvasElement>(null);
  const beforeCanvas = useRef<HTMLCanvasElement>(null);
  const stroke = useRef<Stroke | null>(null);
  const photoRequest = useRef(0);
  const backdropRequest = useRef(0);
  const edit = history.entries[history.index];
  const backdrop = useMemo<Backdrop>(() => {
    if (backdropKind === "solid") return { kind: "solid", color: solid };
    if (backdropKind === "gradient") return { kind: "gradient", start, end };
    if (backdropKind === "image" && background) return { kind: "image", image: background.image };
    return { kind: "transparent" };
  }, [backdropKind, solid, start, end, background]);

  useEffect(() => {
    if (!photo || !beforeCanvas.current || !compare) return;
    const { preview } = photo;
    canvasContext(beforeCanvas.current, preview.width, preview.height).putImageData(preview, 0, 0);
  }, [photo, compare]);

  useEffect(() => {
    const canvas = previewCanvas.current;
    if (!canvas || !photo || !edit) return;
    const frame = requestAnimationFrame(() => {
      try {
        renderCutout(canvas, photo.preview, photo.original.width, stroke.current?.draft ?? edit, { feather, outline, outlineColor }, backdrop);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Could not render the preview.");
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [photo, edit, revision, feather, outline, outlineColor, backdrop]);

  async function openPhoto(file: File) {
    const request = ++photoRequest.current;
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const image = await loadImageFromFile(file);
      if (request !== photoRequest.current) return;
      const { pixels, canvas, resized } = readPhoto(image);
      const scale = Math.min(1, 960 / Math.max(pixels.width, pixels.height));
      let preview = pixels;
      if (scale < 1) {
        const width = Math.max(1, Math.round(pixels.width * scale));
        const height = Math.max(1, Math.round(pixels.height * scale));
        const context = canvasContext(document.createElement("canvas"), width, height);
        context.imageSmoothingQuality = "high";
        context.drawImage(canvas, 0, 0, width, height);
        preview = context.getImageData(0, 0, width, height);
      }
      canvas.width = canvas.height = 1;
      const mask = new Uint8Array(pixels.width * pixels.height).fill(255);
      stroke.current = null;
      setDrawing(false);
      setCursor(null);
      setPhoto({ original: pixels, preview, name: file.name, resized });
      setHistory({ entries: [{ mask }], index: 0 });
    } catch (cause) {
      if (request === photoRequest.current) setError(cause instanceof Error ? cause.message : "Could not open the image.");
    } finally {
      if (request === photoRequest.current) setLoading(false);
    }
  }

  useIncomingPayload(incomingPayload, ({ kind, file }) => {
    if (kind === "image" && file) void openPhoto(file);
  });

  async function openBackground(file: File) {
    const request = ++backdropRequest.current;
    setLoadingBackground(true);
    setError("");
    try {
      const image = await loadImageFromFile(file);
      if (request !== backdropRequest.current) return;
      setBackground({ image, name: file.name });
    } catch (cause) {
      if (request === backdropRequest.current) setError(cause instanceof Error ? cause.message : "Could not open the backdrop.");
    } finally {
      if (request === backdropRequest.current) setLoadingBackground(false);
    }
  }

  function commit(next: MaskEdit) {
    if (next === edit) return;
    const limit = Math.max(4, Math.min(30, Math.floor(48_000_000 / next.mask.length)));
    setHistory((current) => {
      const entries = [...current.entries.slice(Math.max(0, current.index + 1 - limit), current.index + 1), next];
      return { entries, index: entries.length - 1 };
    });
    setNotice("");
  }

  function moveHistory(step: number) {
    if (stroke.current) return;
    setHistory((current) => ({
      ...current,
      index: Math.max(0, Math.min(current.entries.length - 1, current.index + step)),
    }));
    setNotice("");
  }

  function applyAt(point: Point, pointerId?: number) {
    if (!photo || !edit || stroke.current || loading) return;
    if (mode === "wand") {
      const mask = wandMask(photo.original, edit.mask, point, tolerance);
      if (mask !== edit.mask) commit({ ...edit, mask });
    } else if (mode === "chroma") {
      const color = sampleColor(photo.original, point);
      if (color) {
        setKeyColor(color);
        setNotice("Key color sampled from the original.");
      }
    } else {
      const draft = { ...edit, mask: edit.mask.slice() };
      const changed = paintMask(draft.mask, edit.mask, photo.original.width, point, point, brushSize / 2, softness, restore);
      if (pointerId === undefined) {
        if (changed) commit(draft);
      } else {
        stroke.current = { id: pointerId, point, base: edit, draft, radius: brushSize / 2, softness, restore, changed };
        setDrawing(true);
        if (changed) setRevision((value) => value + 1);
      }
    }
  }

  function pointerPoint(event: PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * width / rect.width,
      y: (event.clientY - rect.top) * height / rect.height,
    };
  }

  function paintTo(point: Point) {
    const active = stroke.current;
    if (!active || !photo) return;
    const changed = paintMask(active.draft.mask, active.base.mask, photo.original.width, active.point, point, active.radius, active.softness, active.restore);
    active.point = point;
    active.changed ||= changed;
    if (changed) setRevision((value) => value + 1);
  }

  function endStroke(event: PointerEvent<HTMLCanvasElement>, cancelled = false) {
    const active = stroke.current;
    if (!active || active.id !== event.pointerId) return;
    if (!cancelled) paintTo(pointerPoint(event));
    stroke.current = null;
    setDrawing(false);
    setCursor(null);
    if (!cancelled && active.changed) commit(active.draft);
    else if (active.changed) setRevision((value) => value + 1);
  }

  function handleCanvasKey(event: KeyboardEvent<HTMLCanvasElement>) {
    if (!photo || event.metaKey || event.ctrlKey || event.altKey) return;
    const { width, height } = photo.original;
    const point = cursor ?? { x: width / 2, y: height / 2 };
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      applyAt(point);
      return;
    }
    const distance = event.shiftKey ? 10 : 1;
    const moves: Record<string, Point> = {
      ArrowLeft: { x: -distance, y: 0 }, ArrowRight: { x: distance, y: 0 },
      ArrowUp: { x: 0, y: -distance }, ArrowDown: { x: 0, y: distance },
    };
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      setCursor({
        x: Math.max(0.5, Math.min(width - 0.5, point.x + move.x)),
        y: Math.max(0.5, Math.min(height - 0.5, point.y + move.y)),
      });
    }
  }

  function applyKey(color = keyColor) {
    if (!photo || stroke.current) return;
    setKeyColor(color);
    const next = keyMask(photo.original, edit, color, keyTolerance, spill);
    commit(next);
    setNotice(next === edit ? "The key made no further changes." : "Color key applied.");
  }

  async function exportImage(action: "cutout" | "download" | "copy") {
    if (!photo || !edit || exporting || stroke.current) return;
    setExporting(true);
    setError("");
    setNotice("");
    try {
      if (action === "copy" && (!navigator.clipboard?.write || typeof ClipboardItem === "undefined")) {
        throw new Error("Image clipboard is unavailable in this browser. Download the PNG instead.");
      }
      const canvas = document.createElement("canvas");
      const type = action === "download" ? format : "image/png";
      renderCutout(canvas, photo.original, photo.original.width, edit, { feather, outline, outlineColor }, action === "cutout" ? { kind: "transparent" } : backdrop);
      const encoded = encodeCutout(canvas, type);
      if (action === "copy") {
        await Promise.all([navigator.clipboard.write([new ClipboardItem({ "image/png": encoded })]), encoded]);
        setNotice("PNG copied to the clipboard.");
      } else {
        const blob = await encoded;
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        const extension = type === "image/webp" ? "webp" : "png";
        const name = photo.name.replace(/\.[^.]+$/, "") || "image";
        link.download = `${name}-${action === "cutout" ? "cutout" : "studio"}.${extension}`;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        setNotice(`${extension.toUpperCase()} downloaded.`);
      }
      onRunComplete();
    } catch (cause) {
      setError(action === "copy" && cause instanceof DOMException
        ? "Clipboard access was denied. Download the PNG instead."
        : cause instanceof Error ? cause.message : "Could not export the image.");
    } finally {
      setExporting(false);
    }
  }

  const width = photo?.original.width ?? 1;
  const height = photo?.original.height ?? 1;
  const screenFormat = format === "image/png" ? "PNG" : "WebP";
  const canExport = !exporting && !loading && !drawing;
  const canComposite = canExport && (backdropKind !== "image" || (!!background && !loadingBackground));

  return (
    <section className="mx-auto w-full max-w-[1280px] space-y-5 px-5 py-7 lg:px-9">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-display text-ink">Background Eraser &amp; Chroma Cutout Studio</h1>
          <p className="mt-1 text-sm text-ink-muted">Remove a background, refine the cutout, and export with transparency or a new backdrop.</p>
        </div>
        {photo && (
          <button type="button" className={button} onClick={() => sourceInput.current?.click()}>
            <Upload size={14} /> Replace photo
          </button>
        )}
      </header>

      <input ref={sourceInput} className="hidden" type="file" accept="image/*" onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        if (file) void openPhoto(file);
        event.currentTarget.value = "";
      }} />

      {error && <p role="alert" className="rounded-md border border-hairline bg-surface px-4 py-3 text-sm text-ink">{error}</p>}

      <div
        className={photo ? "grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_318px]" : ""}
        onDragOver={(event) => {
          if (event.dataTransfer.types.includes("Files")) {
            event.preventDefault();
            setDragging(true);
          }
        }}
        onDragLeave={(event) => {
          if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          const file = event.dataTransfer.files[0];
          if (file) void openPhoto(file);
        }}
      >
        {!photo ? (
          <div className={`flex min-h-[340px] flex-col items-center justify-center rounded-lg border border-dashed bg-surface bg-dot-grid px-5 py-10 text-center ${dragging ? "border-butter" : "border-hairline-strong"}`}>
            <div className="mb-4 rounded-lg border border-hairline bg-canvas p-3 text-butter"><Eraser size={25} /></div>
            <h2 className="text-lg font-semibold text-ink">Drop a photo to start</h2>
            <p className="mt-1 text-sm text-sage">Your images stay in this browser.</p>
            <button type="button" className={`${primary} mt-5`} onClick={() => sourceInput.current?.click()}>
              <ImagePlus size={15} /> {loading ? "Opening photo…" : "Choose photo"}
            </button>
          </div>
        ) : (
          <>
            <div className="min-w-0 space-y-4">
              <div className={`overflow-hidden rounded-lg border bg-surface ${dragging ? "border-butter" : "border-hairline"}`}>
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-semibold text-ink" title={photo.name}>{photo.name}</h2>
                    <p className="text-xs text-ink-muted">
                      {loading ? "Opening photo…" : `${width} × ${height} px${photo.resized ? " · Scaled to fit browser memory" : ""}`}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" className={button} disabled={drawing || history.index === 0} onClick={() => moveHistory(-1)}><Undo2 size={14} /> Undo</button>
                    <button type="button" className={button} disabled={drawing || history.index >= history.entries.length - 1} onClick={() => moveHistory(1)}><Redo2 size={14} /> Redo</button>
                  </div>
                </div>

                <div className="flex min-h-52 items-center justify-center border-y border-hairline bg-canvas bg-dot-grid p-3 sm:p-5">
                  <div
                    className={`relative isolate overflow-hidden ${checker}`}
                    style={{ width: `min(100%, ${560 * width / height}px)`, aspectRatio: `${width} / ${height}` }}
                  >
                    <canvas
                      ref={previewCanvas}
                      className="absolute inset-0 h-full w-full touch-none cursor-crosshair focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-butter"
                      tabIndex={0}
                      aria-label="Cutout canvas"
                      aria-describedby="cutout-mode-hint"
                      onFocus={() => setCursor({ x: width / 2, y: height / 2 })}
                      onBlur={() => setCursor(null)}
                      onKeyDown={handleCanvasKey}
                      onPointerDown={(event) => {
                        if (event.button !== 0 || !event.isPrimary || stroke.current) return;
                        const point = pointerPoint(event);
                        setCursor(point);
                        applyAt(point, event.pointerId);
                        if (stroke.current) event.currentTarget.setPointerCapture(event.pointerId);
                      }}
                      onPointerMove={(event) => {
                        if (!event.isPrimary) return;
                        const point = pointerPoint(event);
                        setCursor(point);
                        if (stroke.current?.id === event.pointerId) paintTo(point);
                      }}
                      onPointerLeave={() => setCursor(null)}
                      onPointerUp={(event) => endStroke(event)}
                      onPointerCancel={(event) => endStroke(event, true)}
                      onLostPointerCapture={(event) => endStroke(event, true)}
                    />
                    {compare && (
                      <>
                        <canvas ref={beforeCanvas} aria-hidden="true" className={`pointer-events-none absolute inset-0 h-full w-full ${checker}`} style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }} />
                        {split > 0 && split < 100 && (
                          <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 border-l-2 border-white drop-shadow-sm" style={{ left: `${split}%` }} />
                        )}
                      </>
                    )}
                    {cursor && (
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-white shadow-[0_0_0_1px_#181412] ${mode !== "brush" ? "size-2" : "min-h-1 min-w-1"}`}
                        style={{
                          left: `${cursor.x / width * 100}%`,
                          top: `${cursor.y / height * 100}%`,
                          width: mode === "brush" ? `${brushSize / width * 100}%` : undefined,
                          height: mode === "brush" ? `${brushSize / height * 100}%` : undefined,
                        }}
                      />
                    )}
                  </div>
                </div>

                <div className="space-y-2 px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p id="cutout-mode-hint" className="text-xs text-ink-muted">
                      {modeHints[mode]}
                      <span className="sr-only"> Use the arrow keys to position the cursor and Space to apply. Hold Shift to move faster.</span>
                    </p>
                    <label className="flex items-center gap-2 text-xs text-ink">
                      <input type="checkbox" checked={compare} onChange={(event) => setCompare(event.target.checked)} /> Compare
                    </label>
                  </div>
                  {compare && <Slider label="Before / After split" max={100} value={split} unit="%" onChange={setSplit} />}
                </div>
              </div>

              <div className={panel}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-ink">Export</h2>
                  <span role="status" className="text-xs text-sage">{exporting ? "Preparing image…" : notice || "Processed in your browser"}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="sr-only" htmlFor="cutout-format">Composition format</label>
                  <select id="cutout-format" className="rounded-md border border-hairline bg-canvas px-2 py-2 text-xs text-ink" value={format} onChange={(event) => setFormat(event.target.value === "image/webp" ? "image/webp" : "image/png")}>
                    <option value="image/png">PNG</option>
                    <option value="image/webp">WebP</option>
                  </select>
                  <button type="button" className={primary} disabled={!canComposite} onClick={() => void exportImage("download")}><Download size={14} /> Download {screenFormat}</button>
                  <button type="button" className={button} disabled={!canExport} onClick={() => void exportImage("cutout")}><Download size={14} /> Transparent PNG</button>
                  <button type="button" className={button} disabled={!canComposite} onClick={() => void exportImage("copy")}><Copy size={14} /> Copy PNG</button>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <section className={panel} aria-labelledby="cutout-tools">
                <h2 id="cutout-tools" className="text-sm font-semibold text-ink">Mask tools</h2>
                <div className="grid grid-cols-3 gap-1 rounded-md border border-hairline bg-canvas p-1">
                  {modes.map(({ id, title, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={mode === id}
                      disabled={drawing}
                      className={`flex cursor-pointer flex-col items-center gap-1.5 rounded px-1 py-2 text-[11px] font-medium ${mode === id ? "bg-butter text-butter-ink" : "text-ink-muted hover:bg-surface-hover hover:text-ink"}`}
                      onClick={() => setMode(id)}
                    >
                      <Icon size={15} /> {title}
                    </button>
                  ))}
                </div>
                {mode === "wand" && <Slider label="Tolerance" min={5} max={95} value={tolerance} unit="%" onChange={setTolerance} />}
                {mode === "chroma" && (
                  <>
                    <ColorControl label="Key color" value={keyColor} onChange={setKeyColor} />
                    <div className="flex flex-wrap gap-1.5">
                      {keyPresets.map(({ name, color }) => (
                        <button key={color} type="button" className={`${button} px-2 py-1`} disabled={loading} onClick={() => applyKey(color)}>
                          <span className="size-2.5 rounded-full border border-hairline-strong" style={{ backgroundColor: color }} /> {name}
                        </button>
                      ))}
                    </div>
                    <Slider label="Key tolerance" min={5} max={95} value={keyTolerance} unit="%" onChange={setKeyTolerance} />
                    <Slider label="Spill suppression" max={100} value={spill} unit="%" onChange={setSpill} />
                    <button type="button" className={`${primary} w-full`} disabled={loading} onClick={() => applyKey()}>Apply color key</button>
                  </>
                )}
                {mode === "brush" && (
                  <>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button type="button" className={`${button} ${!restore ? "bg-surface-active" : ""}`} aria-pressed={!restore} onClick={() => setRestore(false)}>Erase</button>
                      <button type="button" className={`${button} ${restore ? "bg-surface-active" : ""}`} aria-pressed={restore} onClick={() => setRestore(true)}>Restore</button>
                    </div>
                    <Slider label="Brush size" min={2} max={360} value={brushSize} unit=" px" onChange={setBrushSize} />
                    <Slider label="Brush softness" max={100} value={softness} unit="%" onChange={setSoftness} />
                  </>
                )}
              </section>

              <section className={panel} aria-labelledby="cutout-edges">
                <h2 id="cutout-edges" className="text-sm font-semibold text-ink">Edge polish</h2>
                <Slider label="Edge feather" max={32} value={feather} unit=" px" onChange={setFeather} />
                <Slider label="Sticker border" max={64} value={outline} unit=" px" onChange={setOutline} />
                {outline > 0 && <ColorControl label="Border color" value={outlineColor} onChange={setOutlineColor} />}
              </section>

              <section className={panel} aria-labelledby="cutout-backdrop">
                <h2 id="cutout-backdrop" className="text-sm font-semibold text-ink">Backdrop</h2>
                <select
                  className="w-full rounded-md border border-hairline bg-canvas px-2.5 py-2 text-xs text-ink"
                  aria-labelledby="cutout-backdrop"
                  value={backdropKind}
                  onChange={(event) => setBackdropKind(event.target.value as Backdrop["kind"])}
                >
                  <option value="transparent">Transparent checkerboard</option>
                  <option value="solid">Solid color</option>
                  <option value="gradient">Studio gradient</option>
                  <option value="image">Custom image</option>
                </select>
                {backdropKind === "solid" && <ColorControl label="Backdrop color" value={solid} onChange={setSolid} />}
                {backdropKind === "gradient" && (
                  <div className="flex flex-wrap gap-x-4 gap-y-2">
                    <ColorControl label="Start color" value={start} onChange={setStart} />
                    <ColorControl label="End color" value={end} onChange={setEnd} />
                  </div>
                )}
                {backdropKind === "image" && (
                  <>
                    <input ref={backdropInput} className="hidden" type="file" accept="image/*" onChange={(event) => {
                      const file = event.currentTarget.files?.[0];
                      if (file) void openBackground(file);
                      event.currentTarget.value = "";
                    }} />
                    <button type="button" className={button} onClick={() => backdropInput.current?.click()}>
                      <Upload size={14} /> {loadingBackground ? "Opening backdrop…" : background ? "Replace backdrop" : "Upload backdrop"}
                    </button>
                    {background && <p className="truncate text-xs text-ink-muted" title={background.name}>{background.name}</p>}
                  </>
                )}
              </section>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
