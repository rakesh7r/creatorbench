"use client";

import { useEffect, useRef, useState } from "react";
import {
  Archive, ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, Heart, Images,
  Maximize2, MessageCircle, Repeat2, Share, Upload, X,
} from "lucide-react";
import {
  buildMediaGridZip, DEFAULT_MEDIA_FOCUS, getMediaCrop, getMediaGrid, MAX_MEDIA_ZOOM,
  mediaSlotFilename, type MediaExportFormat, type MediaFocus,
} from "@/lib/x-media-grid-composer";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import { getIncomingFiles } from "@/lib/universal-drop";
import type { IncomingPayload } from "@/types/workbench";

interface MediaImage {
  id: string;
  name: string;
  bitmap: ImageBitmap;
  focus: MediaFocus;
}

const panel = "rounded-2xl border border-hairline bg-surface p-4 sm:p-5";
const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-hairline-strong px-3 py-2 text-xs font-semibold hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";
const primary = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg bg-butter px-3 py-2 text-xs font-semibold text-butter-ink hover:bg-butter-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";
const iconButton = "inline-flex size-8 shrink-0 items-center justify-center rounded-lg hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-35";
const limits = { images: 4, edge: 2048, bytes: 5_000_000 };

function paintCrop(canvas: HTMLCanvasElement, image: MediaImage, ratio: number, maxEdge: number, flatten: boolean) {
  const { bitmap, focus } = image;
  const crop = getMediaCrop(bitmap, ratio, focus);
  const scale = Math.min(1, maxEdge / Math.max(crop.width, crop.height));
  canvas.width = Math.max(1, Math.round(crop.width * scale));
  canvas.height = Math.max(1, Math.round(crop.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Image rendering is unavailable in this browser.");
  if (flatten) {
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
}

function CropPreview({ image, ratio, format, expanded = false }: {
  image: MediaImage;
  ratio: number;
  format: MediaExportFormat;
  expanded?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (canvas.current) paintCrop(canvas.current, image, ratio, expanded ? limits.edge : 768, format === "jpg");
  }, [image, ratio, format, expanded]);
  return <canvas ref={canvas} role="img" aria-label={image.name} className="block size-full" />;
}

async function encodeCrop(image: MediaImage, ratio: number, format: MediaExportFormat) {
  const canvas = document.createElement("canvas");
  let maxEdge = limits.edge;
  const type = format === "jpg" ? "image/jpeg" : "image/png";
  while (true) {
    paintCrop(canvas, image, ratio, maxEdge, format === "jpg");
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => {
        if (result?.type === type) resolve(result);
        else reject(new Error(`Could not encode ${image.name} as ${format.toUpperCase()}.`));
      }, type, 0.94);
    });
    if (blob.size <= limits.bytes) return blob;
    maxEdge = Math.floor(Math.max(canvas.width, canvas.height) * 0.8);
  }
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function demoScreenshots() {
  const examples = [
    { title: "Overview", subtitle: "FIELDNOTES / WORKSPACE", color: "#bbd6be", width: 1120, height: 1280 },
    { title: "Activity", subtitle: "FIELDNOTES / REPORTS", color: "#e8c7a5", width: 1600, height: 900 },
    { title: "Library", subtitle: "FIELDNOTES / ASSETS", color: "#c8c8e8", width: 1600, height: 900 },
    { title: "Launch notes", subtitle: "FIELDNOTES / DOCS", color: "#b4d2dd", width: 1600, height: 900 },
  ];

  return examples.map(({ title, subtitle, color, width, height }) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image rendering is unavailable in this browser.");

    context.fillStyle = color;
    context.fillRect(0, 0, width, height);
    context.fillStyle = "#faf9f5";
    context.fillRect(48, 48, width - 96, height - 96);
    context.fillStyle = "#1e2824";
    context.fillRect(48, 48, width - 96, 72);
    context.fillStyle = "#f5f4ed";
    context.font = "600 26px sans-serif";
    context.fillText(subtitle, 80, 94);
    context.fillStyle = "#1e2824";
    context.font = "600 76px sans-serif";
    context.fillText(title, 94, 240);

    const cardWidth = (width - 216) / 3;
    const chartHeight = height - 532;
    for (let column = 0; column < 3; column += 1) {
      const left = 94 + column * (cardWidth + 14);
      context.fillStyle = color;
      context.fillRect(left, 290, cardWidth, 132);
      context.fillStyle = "#1e2824";
      context.font = "600 44px sans-serif";
      context.fillText(String(24 + column * 12), left + 24, 370);
    }
    context.fillStyle = "#edf0eb";
    context.fillRect(94, 452, width - 188, chartHeight);
    const barWidth = (width - 260) / 9;
    [0.26, 0.4, 0.31, 0.52, 0.44, 0.64, 0.57, 0.76, 0.85].forEach((fraction, index) => {
      const barHeight = (chartHeight - 56) * fraction;
      context.fillStyle = color;
      context.fillRect(128 + index * barWidth, height - 108 - barHeight, barWidth - 14, barHeight);
    });

    return { name: `${title}.png`, data: canvas };
  });
}

const cropControls = [
  { key: "x", label: "Focal X", min: 0, max: 1 },
  { key: "y", label: "Focal Y", min: 0, max: 1 },
  { key: "zoom", label: "Zoom", min: 1, max: MAX_MEDIA_ZOOM },
] as const;

export function XMediaGridComposerToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}) {
  const [images, setImages] = useState<MediaImage[]>([]);
  const [selectedId, setSelectedId] = useState<string>();
  const [natural, setNatural] = useState(false);
  const [dark, setDark] = useState(false);
  const [format, setFormat] = useState<MediaExportFormat>("png");
  const [expanded, setExpanded] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const bitmaps = useRef(new Set<ImageBitmap>());
  const operation = useRef<AbortController | null>(null);

  useEffect(() => {
    const loaded = bitmaps.current;
    return () => {
      operation.current?.abort();
      loaded.forEach((bitmap) => bitmap.close());
      loaded.clear();
    };
  }, []);

  const selected = images.find((image) => image.id === selectedId) ?? images[0];
  const single = images[0]?.bitmap;
  const grid = getMediaGrid(images.length || 1, natural && single ? single.width / single.height : undefined);
  const gridRatio = grid.columns.reduce((total, width) => total + width, 0)
    * grid.ratios[0] / grid.columns[0] / (images.length === 4 ? 2 : 1);

  async function runActivity(message: string, work: (signal: AbortSignal) => Promise<void>) {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setBusy(true);
    setStatus(message);
    try {
      await work(controller.signal);
    } catch (error) {
      if (!controller.signal.aborted) setStatus(error instanceof Error ? error.message : "The operation failed.");
    } finally {
      operation.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function addImages(getSources: () => { name: string; data: Blob | HTMLCanvasElement }[]) {
    return runActivity("Loading images…", async (signal) => {
      const sources = getSources();
      const available = limits.images - images.length;
      const loaded: MediaImage[] = [];
      const failed: string[] = [];
      for (const { data, name } of sources.slice(0, available)) {
        let bitmap: ImageBitmap;
        try {
          bitmap = await createImageBitmap(data);
        } catch {
          failed.push(name);
          if (signal.aborted) return;
          continue;
        }
        if (signal.aborted) {
          bitmap.close();
          return;
        }
        bitmaps.current.add(bitmap);
        loaded.push({ id: crypto.randomUUID(), name, bitmap, focus: DEFAULT_MEDIA_FOCUS });
      }
      setImages((current) => [...current, ...loaded]);
      if (loaded.length && !selected) setSelectedId(loaded[0].id);
      setStatus([
        loaded.length ? `Added ${loaded.length} ${loaded.length === 1 ? "image" : "images"}.` : "",
        failed.length ? `Could not open ${failed.join(", ")}.` : "",
        sources.length > available ? "The grid holds up to four images." : "",
      ].filter(Boolean).join(" "));
    });
  }

  useIncomingPayload(incomingPayload, (payload) => {
    if (payload.kind === "image") {
      void addImages(() => getIncomingFiles(payload).map((data) => ({ name: data.name, data })));
    }
  });

  function moveImage(from: number, to: number) {
    setImages((current) => {
      const next = [...current];
      [next[from], next[to]] = [next[to], next[from]];
      return next;
    });
  }

  function exportImages(index?: number) {
    return runActivity("Preparing download…", async (signal) => {
      if (index !== undefined) {
        const result = await encodeCrop(images[index], grid.ratios[index], format);
        if (signal.aborted) return;
        const name = mediaSlotFilename(index, format);
        downloadBlob(result, name);
        setStatus(`Downloaded ${name}.`);
      } else {
        const crops: Blob[] = [];
        for (const [slot, image] of images.entries()) {
          crops.push(await encodeCrop(image, grid.ratios[slot], format));
          if (signal.aborted) return;
        }
        const zip = await buildMediaGridZip(crops, format);
        if (signal.aborted) return;
        downloadBlob(zip, "x-media-grid.zip");
        setStatus("Downloaded x-media-grid.zip in attachment order.");
      }
      onRunComplete?.();
    });
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 text-ink sm:px-6 lg:px-8">
      <header className="flex items-start gap-3">
        <div className="rounded-xl border border-hairline bg-surface p-2.5 text-butter">
          <Images size={22} aria-hidden="true" />
        </div>
        <div>
          <h1 className="tracking-display text-xl font-semibold sm:text-2xl">X Media Grid &amp; Crop Studio</h1>
          <p className="mt-1 text-sm text-ink-muted">Frame up to four images for the X timeline and download them in attachment order.</p>
        </div>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <section className={`${panel} space-y-4`} aria-label="Images and crops">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Images <span className="ms-1 text-xs font-normal text-ink-muted">{images.length} / 4</span></h2>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={button} disabled={busy || images.length >= limits.images} onClick={() => picker.current?.click()}>
                <Upload size={14} aria-hidden="true" /> Add images
              </button>
              {!images.length && (
                <button type="button" className={button} disabled={busy} onClick={() => void addImages(demoScreenshots)}>
                  Load demo screenshots
                </button>
              )}
            </div>
            <input ref={picker} type="file" accept="image/*" multiple hidden aria-label="Add local images"
              onChange={(event) => {
                const files = Array.from(event.currentTarget.files ?? []);
                event.currentTarget.value = "";
                if (files.length) void addImages(() => files.map((data) => ({ name: data.name, data })));
              }} />
          </div>

          {!images.length && (
            <p className="bg-dot-grid rounded-xl border border-dashed border-hairline-strong bg-canvas p-5 text-sm text-ink-muted">
              Add local images to arrange your grid. All processing stays in your browser.
            </p>
          )}

          {images.length > 0 && (
            <ol className="space-y-2">
              {images.map((image, index) => (
                <li key={image.id} className={`flex items-center gap-1 rounded-lg border bg-canvas p-1.5 ${image === selected ? "border-butter" : "border-hairline"}`}>
                  <button type="button" className="min-w-0 flex-1 truncate rounded px-1.5 py-1 text-left text-xs focus-visible:outline-2 focus-visible:outline-butter"
                    title={image.name} aria-pressed={image === selected} onClick={() => setSelectedId(image.id)}>
                    <span className="mr-2 font-mono text-ink-muted">{index + 1}</span>{image.name}
                  </button>
                  <button type="button" className={iconButton} disabled={busy || index === 0} aria-label={`Move slot ${index + 1} earlier`} onClick={() => moveImage(index, index - 1)}>
                    <ArrowUp size={14} aria-hidden="true" />
                  </button>
                  <button type="button" className={iconButton} disabled={busy || index === images.length - 1} aria-label={`Move slot ${index + 1} later`} onClick={() => moveImage(index, index + 1)}>
                    <ArrowDown size={14} aria-hidden="true" />
                  </button>
                  <button type="button" className={iconButton} disabled={busy} aria-label={`Download slot ${index + 1}`} title={`Download slot ${index + 1}`} onClick={() => void exportImages(index)}>
                    <Download size={14} aria-hidden="true" />
                  </button>
                  <button type="button" className={iconButton} disabled={busy} aria-label={`Remove slot ${index + 1}`}
                    onClick={() => {
                      setImages((current) => current.filter(({ id }) => id !== image.id));
                      bitmaps.current.delete(image.bitmap);
                      image.bitmap.close();
                    }}>
                    <X size={14} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ol>
          )}

          {selected && (
            <fieldset disabled={busy} className="space-y-2 rounded-xl border border-hairline bg-canvas px-3 pb-3">
              <legend className="px-1 text-xs font-semibold">Slot {images.indexOf(selected) + 1} crop</legend>
              {images.length === 1 && (
                <label className="flex items-center justify-between gap-2 text-xs">
                  Single-image aspect ratio
                  <select className={button} value={natural ? "natural" : "16:9"} onChange={(event) => setNatural(event.target.value === "natural")}>
                    <option value="16:9">16:9</option>
                    <option value="natural">Natural</option>
                  </select>
                </label>
              )}
              {cropControls.map(({ key, label, min, max }) => (
                <label key={key} className="block text-xs">
                  <span className="flex justify-between">
                    {label}
                    <span className="font-mono text-ink-muted">{key === "zoom" ? `${selected.focus.zoom.toFixed(2)}×` : `${Math.round(selected.focus[key] * 100)}%`}</span>
                  </span>
                  <input type="range" min={min} max={max} step={0.01} value={selected.focus[key]} className="mt-1 w-full accent-butter"
                    aria-valuetext={key === "zoom" ? `${selected.focus.zoom.toFixed(2)} times` : `${Math.round(selected.focus[key] * 100)} percent`}
                    onChange={(event) => {
                      const value = event.currentTarget.valueAsNumber;
                      setImages((current) => current.map((image) => image.id === selected.id
                        ? { ...image, focus: { ...image.focus, [key]: value } }
                        : image));
                    }} />
                </label>
              ))}
            </fieldset>
          )}

          <div className="flex flex-wrap items-end justify-between gap-2 border-t border-hairline pt-3">
            <label className="flex items-center gap-2 text-xs font-medium">
              Format
              <select className={button} value={format} disabled={busy}
                onChange={(event) => setFormat(event.target.value === "jpg" ? "jpg" : "png")}>
                <option value="png">PNG</option>
                <option value="jpg">JPG</option>
              </select>
            </label>
            <button type="button" className={primary} disabled={busy || !images.length} onClick={() => void exportImages()}>
              <Archive size={14} aria-hidden="true" /> Download ordered ZIP
            </button>
          </div>
          <p role="status" className="text-xs text-ink-muted empty:sr-only">{status}</p>
        </section>

        <section className={panel} aria-label="X timeline post preview">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">X Timeline Post Preview</h2>
            <div className="flex gap-1" role="group" aria-label="Preview appearance">
              {["Light", "Lights Out"].map((theme, index) => (
                <button key={theme} type="button" className={`${button} aria-pressed:border-butter aria-pressed:bg-butter/10`}
                  aria-pressed={dark === Boolean(index)} onClick={() => setDark(Boolean(index))}>
                  {theme}
                </button>
              ))}
            </div>
          </div>

          <article className={`rounded-xl border p-3 sm:p-4 ${dark ? "border-[#2f3336] bg-black text-[#e7e9ea]" : "border-[#cfd9de] bg-white text-[#0f1419]"}`}>
            <div className="flex items-start gap-2.5">
              <div aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-[#265746] text-xs font-bold text-white">FN</div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-1.5 text-sm">
                  <span className="font-bold">Fieldnotes Studio</span>
                  <span className={dark ? "text-[#8b98a5]" : "text-[#536471]"}>@fieldnotes · now</span>
                </div>
                <p className="mt-0.5 text-sm">A closer look at what we’ve been building.</p>

                {images.length ? (
                  <div className={`mt-3 grid overflow-hidden rounded-xl ring-1 ${dark ? "ring-[#2f3336]" : "ring-[#cfd9de]"}`}
                    style={{
                      aspectRatio: gridRatio,
                      gridTemplateColumns: grid.columns.map((width) => `minmax(0, ${width}fr)`).join(" "),
                      gridTemplateRows: `repeat(${grid.rows}, minmax(0, 1fr))`,
                    }}>
                    {images.map((image, index) => (
                      <button key={image.id} type="button" aria-label={`Click to expand slot ${index + 1}: ${image.name}`}
                        className={`group relative min-h-0 min-w-0 cursor-zoom-in overflow-hidden focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1d9bf0] ${images.length > 1 ? `after:pointer-events-none after:absolute after:inset-0 after:border ${dark ? "after:border-black" : "after:border-white"}` : ""}`}
                        style={{ gridRow: images.length === 3 && index === 0 ? "span 2" : undefined }}
                        onClick={() => {
                          setExpanded(index);
                          dialog.current?.showModal();
                        }}>
                        <CropPreview image={image} ratio={grid.ratios[index]} format={format} />
                        <span aria-hidden="true" className="pointer-events-none absolute bottom-2 right-2 rounded-full bg-black/70 p-1.5 text-white opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100">
                          <Maximize2 size={14} />
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className={`mt-3 grid aspect-video place-items-center rounded-xl border border-dashed px-4 text-center text-xs ${dark ? "border-[#2f3336] text-[#8b98a5]" : "border-[#cfd9de] text-[#536471]"}`}>
                    Your images will appear here.
                  </div>
                )}

                <div aria-hidden="true" className={`mt-3 flex max-w-sm justify-between ${dark ? "text-[#8b98a5]" : "text-[#536471]"}`}>
                  <MessageCircle size={16} /><Repeat2 size={16} /><Heart size={16} /><Share size={16} />
                </div>
              </div>
            </div>
          </article>
          {images.length > 0 && <p className="mt-2 text-xs text-ink-muted">Click any image to expand it.</p>}
        </section>
      </div>

      <dialog ref={dialog} aria-label="Click to Expand preview" onClose={() => setExpanded(null)}
        className="m-auto w-[min(94vw,64rem)] max-w-none rounded-2xl border border-hairline bg-surface p-3 text-ink backdrop:bg-black/80 sm:p-4"
        onKeyDown={(event) => {
          if (expanded === null) return;
          if (event.key === "ArrowLeft") setExpanded(Math.max(0, expanded - 1));
          if (event.key === "ArrowRight") setExpanded(Math.min(images.length - 1, expanded + 1));
        }}>
        {expanded !== null && images[expanded] && (
          <>
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="truncate text-sm font-medium">{images[expanded].name}</p>
              <button type="button" className={iconButton} aria-label="Close expanded preview" onClick={() => dialog.current?.close()} autoFocus>
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <div className="mx-auto overflow-hidden rounded-lg bg-black"
              style={{ aspectRatio: grid.ratios[expanded], width: `min(100%, calc(70dvh * ${grid.ratios[expanded]}))` }}>
              <CropPreview image={images[expanded]} ratio={grid.ratios[expanded]} format={format} expanded />
            </div>
            <div className="mt-3 flex items-center justify-center gap-3">
              <button type="button" className={iconButton} disabled={expanded === 0} aria-label="Previous image" onClick={() => setExpanded(expanded - 1)}>
                <ChevronLeft size={16} aria-hidden="true" />
              </button>
              <p aria-live="polite" className="text-xs text-ink-muted">{expanded + 1} / {images.length}</p>
              <button type="button" className={iconButton} disabled={expanded === images.length - 1} aria-label="Next image" onClick={() => setExpanded(expanded + 1)}>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}
