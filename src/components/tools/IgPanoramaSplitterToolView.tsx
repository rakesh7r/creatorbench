"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Archive, ChevronLeft, ChevronRight, Download, ImagePlus, Upload } from "lucide-react";
import {
  drawPanorama, encodePanoramaSlide, exportPanoramaZip, panoramaLayout,
  PANORAMA_COUNT, PANORAMA_SLIDE_HEIGHTS, PANORAMA_ZOOM,
  type PanoramaAspect, type PanoramaFit, type PanoramaFormat,
} from "@/lib/ig-panorama-splitter";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

interface Source {
  image: HTMLImageElement | HTMLCanvasElement;
  name: string;
  width: number;
  height: number;
}

const panel = "min-w-0 rounded-2xl border border-hairline bg-surface p-4 sm:p-5";
const field = "mt-1.5 w-full rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-butter";
const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-hairline-strong px-3 py-2 text-xs font-semibold hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";
const primary = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg bg-butter px-3 py-2 text-xs font-semibold text-butter-ink hover:bg-butter-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";

function makeDemo(): Source {
  const image = document.createElement("canvas");
  const width = image.width = 3600;
  const height = image.height = 1500;
  const context = image.getContext("2d");
  if (!context) throw new Error("Could not create the demo panorama.");

  const sky = context.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#18345e");
  sky.addColorStop(0.53, "#f2aa8d");
  sky.addColorStop(1, "#f4d1a4");
  context.fillStyle = sky;
  context.fillRect(0, 0, width, height);

  context.fillStyle = "#ffe3a6";
  context.beginPath();
  context.arc(2370, 520, 132, 0, 2 * Math.PI);
  context.fill();

  for (const [layer, color] of ["#826784", "#555e7c", "#2f5167", "#173e4f"].entries()) {
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(0, height);
    for (let x = 0; x <= width; x += 20) {
      const ridge = Math.sin(x / 290 + layer) * 138 + Math.cos(x / 139 - layer) * 77;
      context.lineTo(x, 735 + layer * 150 + ridge);
    }
    context.lineTo(width, height);
    context.fill();
  }

  context.strokeStyle = "#f7c894";
  context.lineCap = "round";
  context.lineWidth = 32;
  context.beginPath();
  context.moveTo(-30, 1180);
  context.bezierCurveTo(780, 1390, 1100, 920, 2020, 1200);
  context.bezierCurveTo(2680, 1400, 3080, 1150, 3630, 1280);
  context.stroke();
  return { image, name: "Mountain panorama demo", width, height };
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function IgPanoramaSplitterToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}) {
  const [source, setSource] = useState<Source | null>(null);
  const [count, setCount] = useState(4);
  const [aspect, setAspect] = useState<PanoramaAspect>("4:5");
  const [fit, setFit] = useState<PanoramaFit>("letterbox");
  const [zoom, setZoom] = useState(100);
  const [verticalOffset, setVerticalOffset] = useState(0);
  const [background, setBackground] = useState("#17181d");
  const [counter, setCounter] = useState(false);
  const [swipeCue, setSwipeCue] = useState(false);
  const [format, setFormat] = useState<PanoramaFormat>("png");
  const [active, setActive] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [activity, setActivity] = useState("");
  const [error, setError] = useState("");

  const picker = useRef<HTMLInputElement>(null);
  const overview = useRef<HTMLCanvasElement>(null);
  const carousel = useRef<HTMLDivElement>(null);
  const operation = useRef<AbortController | null>(null);

  const layout = useMemo(() => source && panoramaLayout(source.width, source.height, {
    count, aspect, fit, zoom, verticalOffset,
  }), [source, count, aspect, fit, zoom, verticalOffset]);
  const style = useMemo(() => ({ background, counter, swipeCue }), [background, counter, swipeCue]);
  const height = PANORAMA_SLIDE_HEIGHTS[aspect];
  const slideIndex = Math.min(active, count - 1);
  const busy = Boolean(activity);

  useEffect(() => () => operation.current?.abort(), []);

  useEffect(() => {
    if (!source || !layout || !overview.current || !carousel.current) return;
    drawPanorama(overview.current, source.image, layout, style);
    carousel.current.querySelectorAll("canvas").forEach((canvas, index) => {
      drawPanorama(canvas, source.image, layout, style, layout.slides[index]);
    });
  }, [source, layout, style]);

  function goToSlide(index: number) {
    const track = carousel.current;
    if (!track) return;
    track.scrollLeft = index * track.clientWidth;
    setActive(index);
  }

  function replaceSource(next: Source) {
    setSource(next);
    setZoom(100);
    setVerticalOffset(0);
    goToSlide(0);
  }

  async function run(label: string, action: (signal: AbortSignal) => Promise<void>) {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setActivity(label);
    setError("");
    try {
      await action(controller.signal);
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(cause instanceof Error ? cause.message : "Could not complete this action.");
      }
    } finally {
      operation.current = null;
      if (!controller.signal.aborted) setActivity("");
    }
  }

  function loadImage(file: File) {
    void run("Opening image…", async (signal) => {
      const url = URL.createObjectURL(file);
      const image = new Image();
      try {
        image.src = url;
        try {
          await image.decode();
        } catch {
          throw new Error("This image could not be opened. Try a PNG, JPG, or WebP.");
        }
        if (!signal.aborted) {
          replaceSource({ image, name: file.name, width: image.naturalWidth, height: image.naturalHeight });
        }
      } finally {
        URL.revokeObjectURL(url);
      }
    });
  }

  useIncomingPayload(incomingPayload, ({ kind, file }) => {
    if (kind === "image" && file) loadImage(file);
  });

  function loadDemo() {
    void run("Creating demo…", async () => replaceSource(makeDemo()));
  }

  function exportSlides(asZip: boolean) {
    if (!source || !layout) return;
    void run(asZip ? "Preparing ZIP…" : "Preparing slide…", async (signal) => {
      const canvas = document.createElement("canvas");
      const result = asZip
        ? { filename: "instagram-panorama.zip", blob: await exportPanoramaZip(canvas, source.image, layout, style, format, signal) }
        : await encodePanoramaSlide(canvas, source.image, layout, layout.slides[slideIndex], style, format);
      if (signal.aborted) return;
      download(result.blob, result.filename);
      onRunComplete?.();
    });
  }

  return (
    <div className="mx-auto w-full max-w-[1120px] space-y-6 px-5 py-7 lg:px-9">
      <header className="border-b border-hairline pb-5">
        <h1 className="text-2xl font-bold tracking-display text-ink">Instagram Carousel Panorama Splitter</h1>
        <p className="mt-1 text-sm text-ink-muted">Turn one wide image into 2–10 seamless slides. Your image stays in this browser.</p>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(15rem,1fr)_minmax(0,2fr)]">
        <div className="space-y-4">
          <section className={panel}>
            <h2 className="mb-3 text-base font-semibold text-ink">Panorama image</h2>
            <div
              className={`space-y-3 rounded-xl border border-dashed p-4 text-center ${dragging ? "border-butter bg-surface-hover" : "border-hairline-strong bg-canvas"}`}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = busy ? "none" : "copy";
                setDragging(!busy);
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
              }}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                const file = event.dataTransfer.files[0];
                if (file) loadImage(file);
              }}
            >
              <ImagePlus aria-hidden="true" className="mx-auto size-5 text-ink-muted" />
              <p className="break-all text-sm text-ink">{source?.name ?? "Drop a wide photo or graphic"}</p>
              {source && <p className="text-xs text-ink-muted">{source.width} × {source.height} px</p>}
              <button type="button" className={button} disabled={busy} onClick={() => picker.current?.click()}>
                <Upload aria-hidden="true" className="size-4" /> {source ? "Replace image" : "Choose image"}
              </button>
              <input ref={picker} type="file" accept="image/*" hidden onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) loadImage(file);
                event.target.value = "";
              }} />
            </div>
            <button type="button" className={`${button} mt-3 w-full`} disabled={busy} onClick={loadDemo}>Try demo panorama</button>
          </section>

          <fieldset className={panel} disabled={busy}>
            <h2 className="mb-3 text-base font-semibold text-ink">Slide settings</h2>
            <div className="space-y-4 text-sm text-ink-muted">
              <label className="block">
                <span className="flex justify-between">Slides <output className="font-mono text-ink">{count}</output></span>
                <input type="range" min={PANORAMA_COUNT.min} max={PANORAMA_COUNT.max} value={count}
                  className="mt-2 w-full accent-butter" onChange={(event) => {
                    const next = event.target.valueAsNumber;
                    if (slideIndex >= next) goToSlide(next - 1);
                    setCount(next);
                  }} />
              </label>
              <label className="block">
                Slide aspect ratio
                <select className={field} value={aspect} onChange={(event) => setAspect(event.target.value as PanoramaAspect)}>
                  <option value="4:5">4:5 · 1080 × 1350</option>
                  <option value="1:1">1:1 · 1080 × 1080</option>
                </select>
              </label>
              <label className="block">
                Image fit
                <select className={field} value={fit} onChange={(event) => setFit(event.target.value as PanoramaFit)}>
                  <option value="letterbox">Fit with background</option>
                  <option value="cover">Crop to fill</option>
                </select>
              </label>
              <label className="block">
                <span className="flex justify-between">Zoom <output className="font-mono text-ink">{zoom}%</output></span>
                <input type="range" min={PANORAMA_ZOOM.min} max={PANORAMA_ZOOM.max} value={zoom}
                  className="mt-2 w-full accent-butter" onChange={(event) => setZoom(event.target.valueAsNumber)} />
              </label>
              <label className="block">
                <span className="flex justify-between">Vertical offset <output className="font-mono text-ink">{verticalOffset}%</output></span>
                <input type="range" min="-100" max="100" value={verticalOffset}
                  className="mt-2 w-full accent-butter" onChange={(event) => setVerticalOffset(event.target.valueAsNumber)} />
              </label>
              <label className="flex items-center justify-between gap-3">
                Background fill
                <input type="color" value={background} onChange={(event) => setBackground(event.target.value)}
                  className="h-8 w-12 rounded border border-hairline-strong bg-canvas p-0.5" />
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={counter} onChange={(event) => setCounter(event.target.checked)} className="accent-butter" />
                Slide counter
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={swipeCue} onChange={(event) => setSwipeCue(event.target.checked)} className="accent-butter" />
                Swipe arrow
              </label>
            </div>
          </fieldset>
        </div>

        <div className="space-y-4">
          <section className={panel}>
            <h2 className="text-base font-semibold text-ink">Seam &amp; Swipe Preview</h2>
            {layout ? (
              <>
                <p className="mt-1 text-xs text-ink-muted">Select a slice in the panorama or swipe across the carousel to inspect each cut.</p>
                <div className="relative mt-4 overflow-hidden rounded-lg bg-canvas">
                  <canvas ref={overview} width={108 * count} height={height / 10}
                    className="block h-auto w-full" role="img" aria-label="Framed panorama with vertical slide cuts" />
                  <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
                    {layout.slides.map(({ index }) => (
                      <button key={index} type="button" aria-label={`Preview slide ${index + 1}`}
                        aria-current={index === slideIndex ? "true" : undefined}
                        className={`border-white/80 hover:bg-white/15 focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-butter ${index > 0 ? "border-l border-dashed" : ""} ${index === slideIndex ? "ring-2 ring-butter ring-inset" : ""}`}
                        onClick={() => goToSlide(index)} />
                    ))}
                  </div>
                </div>

                <div className="mx-auto mt-5 max-w-[18rem]">
                  <div ref={carousel} role="region" aria-label="Swipeable carousel preview" tabIndex={0}
                    className="flex snap-x snap-mandatory overflow-x-auto rounded-xl bg-canvas [scrollbar-width:none] focus-visible:outline-2 focus-visible:outline-butter"
                    onScroll={(event) => {
                      const track = event.currentTarget;
                      if (track.clientWidth) {
                        setActive(Math.min(count - 1, Math.max(0, Math.round(track.scrollLeft / track.clientWidth))));
                      }
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                        event.preventDefault();
                        const direction = event.key === "ArrowLeft" ? -1 : 1;
                        goToSlide(Math.min(count - 1, Math.max(0, slideIndex + direction)));
                      }
                    }}>
                    {layout.slides.map(({ index }) => (
                      <canvas key={index} width={324} height={height * 0.3}
                        className="h-auto w-full shrink-0 snap-start snap-always"
                        role="img" aria-label={`Slide ${index + 1} of ${count}`} />
                    ))}
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <button type="button" className={button} aria-label="Previous slide" disabled={slideIndex === 0}
                      onClick={() => goToSlide(slideIndex - 1)}><ChevronLeft aria-hidden="true" className="size-4" /></button>
                    <span aria-live="polite" className="font-mono text-xs text-ink-muted">{slideIndex + 1} / {count}</span>
                    <button type="button" className={button} aria-label="Next slide" disabled={slideIndex === count - 1}
                      onClick={() => goToSlide(slideIndex + 1)}><ChevronRight aria-hidden="true" className="size-4" /></button>
                  </div>
                </div>
              </>
            ) : (
              <p className="mt-4 rounded-xl border border-dashed border-hairline-strong bg-canvas p-6 text-center text-sm text-ink-muted">
                Choose an image or try the demo to preview the cuts.
              </p>
            )}
          </section>

          <section className={panel}>
            <h2 className="text-base font-semibold text-ink">Export</h2>
            <label className="mt-3 block text-sm text-ink-muted">
              File format
              <select className={field} value={format} disabled={busy} onChange={(event) => setFormat(event.target.value as PanoramaFormat)}>
                <option value="png">PNG · Lossless</option>
                <option value="jpg">JPG · 95% quality</option>
              </select>
            </label>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={button} disabled={!layout || busy}
                onClick={() => exportSlides(false)}><Download aria-hidden="true" className="size-4" /> Download slide {slideIndex + 1}</button>
              <button type="button" className={primary} disabled={!layout || busy}
                onClick={() => exportSlides(true)}><Archive aria-hidden="true" className="size-4" /> Download all as ZIP</button>
            </div>
            {activity && <p role="status" className="mt-3 text-xs text-ink-muted">{activity}</p>}
          </section>
          {error && <p role="alert" className="rounded-lg border border-hairline bg-surface p-3 text-sm text-ink">{error}</p>}
        </div>
      </div>
    </div>
  );
}
