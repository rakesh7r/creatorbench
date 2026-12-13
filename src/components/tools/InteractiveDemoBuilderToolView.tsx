"use client";

import { useEffect, useEffectEvent, useRef, useState, type PointerEvent } from "react";
import {
  ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Copy, Download,
  Film, ImagePlus, MonitorPlay, MousePointer2, Pause, Play, Plus, RotateCcw, Sparkles, Trash2,
} from "lucide-react";
import {
  BACKDROPS, DEFAULT_STYLE, MOTION_SECONDS, STAGE_HEIGHT, STAGE_WIDTH, clamp, createHotspot, moveStep, parseTour, serializeTour,
  type DemoStep, type DemoStyle, type Hotspot, type Point,
} from "@/lib/interactive-demo-builder/model";
import { decodeImage, mediaKind, readScreenshot, stepFromSource } from "@/lib/interactive-demo-builder/media";
import { makeSampleTour } from "@/lib/interactive-demo-builder/sample";
import { renderDemoFrame, stageLayout, type Rect } from "@/lib/interactive-demo-builder/renderer";
import { getIncomingFiles } from "@/lib/universal-drop";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

export interface InteractiveDemoBuilderToolViewProps {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}

const button = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-hairline bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:border-hairline-strong hover:bg-canvas disabled:pointer-events-none disabled:opacity-40";
const primary = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg bg-butter px-3 py-1.5 text-xs font-bold text-[#241a12] hover:brightness-95 disabled:pointer-events-none disabled:opacity-40";
const field = "w-full rounded-lg border border-hairline bg-canvas px-2.5 py-1.5 text-sm text-ink focus:border-butter focus:outline-none";
const caption = "text-xs font-medium text-ink-muted";
const panel = "rounded-xl border border-hairline bg-surface";

type ExportFormat = "html" | "mp4" | "gif";

function download(blob: Blob, extension: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `product-tour.${extension}`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function positionButton(element: HTMLButtonElement | null, rect: Rect | null) {
  if (!element) return;
  element.hidden = !rect;
  if (!rect) return;
  element.style.left = `${rect.x / STAGE_WIDTH * 100}%`;
  element.style.top = `${rect.y / STAGE_HEIGHT * 100}%`;
  element.style.width = `${rect.width / STAGE_WIDTH * 100}%`;
  element.style.height = `${rect.height / STAGE_HEIGHT * 100}%`;
}

function DemoCanvas({ step, previous, style, preview, place, advance }: {
  step: DemoStep;
  previous: DemoStep | null;
  style: DemoStyle;
  preview: boolean;
  place: (point: Point) => void;
  advance: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const markerButton = useRef<HTMLButtonElement>(null);
  const ctaButton = useRef<HTMLButtonElement>(null);
  const pointer = useRef<number | null>(null);
  const [images, setImages] = useState<{ current: HTMLImageElement; previous: HTMLImageElement | null; src: string; previousSrc: string | undefined }>();
  const [error, setError] = useState<string | null>(null);
  const src = step.src;
  const previousSrc = previous?.src;

  useEffect(() => {
    let active = true;
    void Promise.all([
      decodeImage(src),
      previousSrc && previousSrc !== src ? decodeImage(previousSrc) : null,
    ]).then(([current, prior]) => {
      if (!active) return;
      setImages({ current, previous: previousSrc === src ? current : prior, src, previousSrc });
      setError(null);
    }).catch(() => {
      if (active) setError("The screenshot could not be displayed.");
    });
    return () => { active = false; };
  }, [src, previousSrc]);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d", { alpha: false });
    if (!ctx || !images || images.src !== src || images.previousSrc !== previousSrc) return;
    const prior = previous && images.previous ? { step: previous, image: images.previous } : null;
    const started = performance.now();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    function paint(now: number) {
      if (!ctx || !images) return;
      const elapsed = reduced ? Infinity : (now - started) / 1000;
      const { hotspot, cta } = renderDemoFrame(ctx, { step, image: images.current }, prior, style, elapsed, !preview);
      if (preview) {
        positionButton(markerButton.current, hotspot ? { ...hotspot, width: 32, height: 32 } : null);
        positionButton(ctaButton.current, cta);
      }
      if (preview && !reduced && (hotspot || (prior && elapsed < MOTION_SECONDS))) raf = requestAnimationFrame(paint);
    }
    paint(started);
    return () => cancelAnimationFrame(raf);
  }, [images, previous, previousSrc, preview, src, step, style]);

  function getPoint(event: PointerEvent<HTMLCanvasElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const { base } = stageLayout(step, style, 1);
    return {
      x: ((event.clientX - bounds.left) * STAGE_WIDTH / bounds.width - base.x) / base.width,
      y: ((event.clientY - bounds.top) * STAGE_HEIGHT / bounds.height - base.y) / base.height,
    };
  }

  const overlay = "absolute z-10 cursor-pointer rounded-md outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#222031]";
  return (
    <div className="relative isolate aspect-video overflow-hidden rounded-lg bg-[#262031]">
      <canvas
        ref={canvas}
        width={STAGE_WIDTH * 2}
        height={STAGE_HEIGHT * 2}
        className={`block h-full w-full ${preview ? "" : "cursor-crosshair touch-none"}`}
        aria-label={`${preview ? "Preview of" : "Click or drag to position the hotspot on"} ${step.name}`}
        onPointerDown={(event) => {
          if (preview || event.button !== 0 || pointer.current !== null) return;
          const point = getPoint(event);
          if (point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1) return;
          pointer.current = event.pointerId;
          event.currentTarget.setPointerCapture(event.pointerId);
          place(point);
        }}
        onPointerMove={(event) => {
          if (pointer.current !== event.pointerId) return;
          const { x, y } = getPoint(event);
          place({ x: clamp(x, 0, 1), y: clamp(y, 0, 1) });
        }}
        onLostPointerCapture={() => { pointer.current = null; }}
      />
      {preview && step.hotspot && (
        <>
          <span className="sr-only">{step.hotspot.title} {step.hotspot.description}</span>
          <button ref={markerButton} type="button" className={`${overlay} -translate-x-1/2 -translate-y-1/2 min-h-6 min-w-6`}
            aria-label={step.hotspot.cta || "Advance tour"} onClick={advance} />
          {step.hotspot.cta.trim() && (
            <button ref={ctaButton} type="button" className={`${overlay} min-h-6`} onClick={advance} aria-label={step.hotspot.cta} />
          )}
        </>
      )}
      {error && <div className="absolute inset-0 grid place-items-center bg-surface text-sm text-ink">{error}</div>}
    </div>
  );
}

function VideoSource({ file, capture }: { file: File; capture: (step: DemoStep) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [timestamp, setTimestamp] = useState("0");

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    const url = URL.createObjectURL(file);
    element.src = url;
    return () => {
      element.pause();
      element.removeAttribute("src");
      element.load();
      URL.revokeObjectURL(url);
    };
  }, [file]);

  function captureFrame() {
    const element = video.current;
    if (!element || element.seeking || element.readyState < 2) return;
    element.pause();
    try {
      const name = file.name.replace(/\.[^.]+$/, "");
      capture(stepFromSource(element, `${name} · ${element.currentTime.toFixed(2)}s`, element.videoWidth, element.videoHeight));
      setError(null);
    } catch {
      setError("This video frame could not be captured.");
    }
  }

  return (
    <div className="mt-3 grid items-start gap-3 sm:grid-cols-[minmax(0,300px)_1fr]">
      <video ref={video} preload="auto" controls playsInline className="max-h-52 w-full rounded-lg bg-[#211c2c]"
        aria-label={`Source video ${file.name}`}
        onLoadedData={() => setReady(true)}
        onSeeking={() => setReady(false)}
        onSeeked={() => setReady(true)}
        onDurationChange={(event) => setDuration(event.currentTarget.duration)}
        onError={() => { setReady(false); setError("This video could not be decoded. Try an MP4 or WebM supported by your browser."); }}
      />
      <div className="space-y-2">
        <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
          event.preventDefault();
          if (!video.current || !Number.isFinite(duration) || !timestamp.trim()) return;
          video.current.pause();
          video.current.currentTime = clamp(Number(timestamp), 0, Math.max(0, duration - 0.001));
        }}>
          <label className={caption}>Timestamp in seconds
            <input className={`${field} mt-1 max-w-36`} type="number" min="0" max={Number.isFinite(duration) ? duration : undefined}
              step="any" value={timestamp} onChange={(event) => setTimestamp(event.target.value)} />
          </label>
          <button type="submit" className={button} disabled={!duration || !Number.isFinite(duration)}>Seek</button>
        </form>
        <button className={primary} disabled={!ready} onClick={captureFrame}><Plus size={14} /> Capture Frame as Step</button>
        {error && <p role="alert" className="text-xs text-ink">{error}</p>}
      </div>
    </div>
  );
}

export function InteractiveDemoBuilderToolView({ incomingPayload, onRunComplete }: InteractiveDemoBuilderToolViewProps) {
  const [steps, setSteps] = useState<DemoStep[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [previousId, setPreviousId] = useState<string | null>(null);
  const [style, setStyle] = useState<DemoStyle>(DEFAULT_STYLE);
  const [preview, setPreview] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [videos, setVideos] = useState<File[]>([]);
  const [videoIndex, setVideoIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState<{ format: ExportFormat; progress: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const projectPicker = useRef<HTMLInputElement>(null);
  const importLock = useRef(false);
  const dragDepth = useRef(0);
  const exportController = useRef<AbortController | null>(null);

  const index = Math.max(0, steps.findIndex((step) => step.id === activeId));
  const current = steps[index];
  const previous = preview && previousId ? steps.find((step) => step.id === previousId) ?? null : null;
  const hotspot = current?.hotspot;
  const video = videos[videoIndex];

  useEffect(() => () => { exportController.current?.abort(); }, []);

  function select(step: DemoStep) {
    if (current?.id === step.id) return;
    setPreviousId(preview ? current?.id ?? null : null);
    setActiveId(step.id);
  }

  const playNext = useEffectEvent(() => {
    if (index < steps.length - 1) select(steps[index + 1]);
    else setPlaying(false);
  });

  useEffect(() => {
    if (!preview || !playing || !current) return;
    const timer = window.setTimeout(playNext, current.dwell * 1000);
    return () => window.clearTimeout(timer);
  }, [current, playing, preview]);

  function append(added: DemoStep[]) {
    if (!added.length) return;
    setSteps((existing) => [...existing, ...added]);
    setActiveId(added[0].id);
    setPreviousId(null);
    setPlaying(false);
  }

  function saveProject() {
    try {
      download(new Blob([serializeTour(steps, style)], { type: "application/json" }), "tour.json");
      setNotice("Saved editable steps, screenshots and styling. Original video files are excluded.");
      setError(null);
    } catch {
      setError("Project too large to save. Try fewer or smaller screenshots.");
    }
  }

  async function openProject(file: File) {
    if (importLock.current || exportController.current) return;
    importLock.current = true;
    setLoading(true);
    setNotice(null);
    setError(null);
    try {
      const project = parseTour(await file.text());
      for (const step of project.steps) {
        const image = await decodeImage(step.src);
        if (image.naturalWidth !== step.width || image.naturalHeight !== step.height) {
          throw new Error("Invalid screenshot size.");
        }
      }
      if ((steps.length || videos.length) && !window.confirm("Replace this tour and its source videos? Save your current project first if you want to keep it.")) return;
      setMode(false);
      setSteps(project.steps);
      setStyle(project.style);
      setActiveId(project.steps[0].id);
      setVideos([]);
      setVideoIndex(0);
      setNotice(`Opened ${project.steps.length} steps from ${file.name}.`);
    } catch {
      setError("Could not open this project. Choose an intact .tour.json file from Save project.");
    } finally {
      importLock.current = false;
      setLoading(false);
    }
  }

  async function addFiles(files: File[]) {
    if (!files.length) return;
    if (files.length === 1 && /\.json$/i.test(files[0].name)) return openProject(files[0]);
    if (importLock.current) {
      setNotice("Wait for the current import to finish before adding more media.");
      return;
    }
    importLock.current = true;
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const imageFiles = files.filter((file) => mediaKind(file) === "image");
      const videoFiles = files.filter((file) => mediaKind(file) === "video");
      if (videoFiles.length) {
        setVideoIndex(videos.length);
        setVideos((existing) => [...existing, ...videoFiles]);
      }
      const images: DemoStep[] = [];
      const failed: string[] = [];
      for (const file of imageFiles) {
        try {
          images.push(await readScreenshot(file));
        } catch {
          failed.push(file.name);
        }
      }
      append(images);
      const unsupported = files.length - imageFiles.length - videoFiles.length;
      const problems = [
        failed.length ? `Could not read ${failed.join(", ")}.` : "",
        unsupported ? `Skipped ${unsupported} unsupported ${unsupported === 1 ? "file" : "files"}.` : "",
      ].filter(Boolean);
      if (problems.length) setError(problems.join(" "));
    } finally {
      importLock.current = false;
      setLoading(false);
    }
  }

  useIncomingPayload(incomingPayload, (payload) => addFiles(getIncomingFiles(payload)));

  function sample() {
    try {
      append(makeSampleTour());
      if (!steps.length && style.title === DEFAULT_STYLE.title) {
        setStyle((existing) => ({ ...existing, title: "Fieldwork product tour" }));
      }
      setPreview(true);
      setError(null);
      setNotice(null);
    } catch {
      setError("The sample tour could not be created.");
    }
  }

  function updateStep(patch: Partial<DemoStep>) {
    setSteps((existing) => existing.map((step) => step.id === current?.id ? { ...step, ...patch } : step));
  }

  function place(point: Point) {
    setSteps((existing) => existing.map((step) => step.id === current?.id
      ? { ...step, hotspot: step.hotspot ? { ...step.hotspot, ...point } : createHotspot(point) }
      : step));
  }

  function updateHotspot(patch: Partial<Hotspot>) {
    if (hotspot) updateStep({ hotspot: { ...hotspot, ...patch } });
  }

  function updateStyle(patch: Partial<DemoStyle>) {
    setStyle((existing) => ({ ...existing, ...patch }));
  }

  function duplicate() {
    if (!current) return;
    const copy = { ...current, id: crypto.randomUUID(), name: `${current.name} copy` };
    setSteps((existing) => [...existing.slice(0, index + 1), copy, ...existing.slice(index + 1)]);
    setActiveId(copy.id);
    setPreviousId(null);
    setPlaying(false);
  }

  function remove() {
    const remaining = steps.filter((step) => step.id !== current?.id);
    setSteps(remaining);
    setActiveId(remaining[Math.min(index, remaining.length - 1)]?.id ?? null);
    setPreviousId(null);
    setPlaying(false);
  }

  function setMode(isPreview: boolean) {
    setPreview(isPreview);
    setPlaying(false);
    setPreviousId(null);
  }

  function navigate(direction: number) {
    if (!steps.length) return;
    setPlaying(false);
    const next = direction > 0 ? (index + 1) % steps.length : Math.max(0, index - 1);
    select(steps[next]);
  }

  async function exportDemo(format: ExportFormat) {
    if (exportController.current || !steps.length) return;
    const controller = new AbortController();
    exportController.current = controller;
    setExporting({ format, progress: 0 });
    setNotice(null);
    setError(null);
    try {
      let result: { blob: Blob; extension: string };
      if (format === "html") {
        const { buildInteractiveHtml } = await import("@/lib/interactive-demo-builder/html-exporter");
        result = { blob: new Blob([buildInteractiveHtml(steps, style)], { type: "text/html;charset=utf-8" }), extension: "html" };
      } else {
        const { exportWalkthrough } = await import("@/lib/interactive-demo-builder/video-exporter");
        result = await exportWalkthrough(steps, style, format, (progress) => setExporting({ format, progress }), controller.signal);
      }
      controller.signal.throwIfAborted();
      if (!result.blob.size) throw new Error("The export did not contain any data.");
      download(result.blob, result.extension);
      setNotice(result.extension === "webm" ? "Downloaded 1080p WebM using this browser’s video encoder." : `Downloaded ${result.extension.toUpperCase()}.`);
      onRunComplete?.();
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "The tour could not be exported.");
    } finally {
      exportController.current = null;
      setExporting(null);
    }
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 px-4 py-5 text-ink sm:px-8"
      onDragEnter={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        event.stopPropagation();
        dragDepth.current += 1;
        setDragging(true);
      }}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = "copy";
      }}
      onDragLeave={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.stopPropagation();
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (!dragDepth.current) setDragging(false);
      }}
      onDrop={(event) => {
        if (!event.dataTransfer.files.length) return;
        event.preventDefault();
        event.stopPropagation();
        dragDepth.current = 0;
        setDragging(false);
        void addFiles(Array.from(event.dataTransfer.files));
      }}>
      <input ref={projectPicker} type="file" accept=".json,application/json" hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void openProject(file);
          event.target.value = "";
        }} />
      <input ref={picker} type="file" accept="image/*,.mp4,.webm,video/mp4,video/webm" multiple hidden
        onChange={(event) => {
          void addFiles(Array.from(event.target.files ?? []));
          event.target.value = "";
        }} />
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Interactive Product Demo Builder</h1>
          <p className="mt-1 text-sm text-ink-muted">Build a clickable product tour from screenshots or a screen recording.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={button} onClick={() => picker.current?.click()} disabled={loading}><ImagePlus size={15} /> {loading ? "Importing…" : "Import media"}</button>
          <button className={button} onClick={() => projectPicker.current?.click()} disabled={loading || !!exporting}>Open project</button>
          <button className={button} onClick={saveProject} disabled={loading || !steps.length}><Download size={14} /> Save project</button>
          <button className={button} onClick={sample} disabled={loading}><Sparkles size={15} /> Sample tour</button>
        </div>
      </header>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          <section aria-label="Tour stage" className={`${panel} overflow-hidden ${dragging ? "ring-2 ring-butter" : ""}`}
            onKeyDown={(event) => {
              if (!preview || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
              if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                event.preventDefault();
                navigate(event.key === "ArrowRight" ? 1 : -1);
              }
            }}>
            <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-hairline px-3 py-2.5">
              <span className="flex min-w-0 items-center gap-2 text-sm font-semibold"><MonitorPlay size={17} /> <span className="truncate">{current?.name ?? "Tour stage"}</span></span>
              {current && (
                <div className="flex items-center gap-1 rounded-lg bg-canvas p-0.5">
                  <button className={`${button} min-h-7 ${!preview ? "border-hairline-strong" : "border-transparent bg-transparent"}`}
                    onClick={() => setMode(false)} aria-pressed={!preview}><MousePointer2 size={13} /> Edit</button>
                  <button className={`${button} min-h-7 ${preview ? "border-hairline-strong" : "border-transparent bg-transparent"}`}
                    onClick={() => setMode(true)} aria-pressed={preview}><Play size={13} /> Preview</button>
                </div>
              )}
            </div>
            <div className="p-3">
              {current ? (
                <DemoCanvas step={current} previous={previous} style={style} preview={preview} place={place} advance={() => navigate(1)} />
              ) : (
                <div className="grid min-h-64 place-items-center rounded-lg bg-gradient-to-br from-[#30223d] via-[#492c42] to-[#85534e] px-5 py-12 text-center text-[#fff7ed] sm:min-h-88">
                  <div className="max-w-sm">
                    <Film size={32} strokeWidth={1.5} className="mx-auto mb-4 text-[#ffce84]" />
                    <h2 className="text-xl font-semibold">Drop screenshots or a video</h2>
                    <p className="mt-2 text-sm text-[#f2ddd8]">Import your own media or start with a four-step sample tour.</p>
                    <button className={`${primary} mt-5`} onClick={sample} disabled={loading}><Sparkles size={15} /> Load sample tour</button>
                  </div>
                </div>
              )}
            </div>
            {current && (preview ? (
              <nav aria-label="Preview navigation" className="flex flex-wrap items-center gap-2 border-t border-hairline px-3 py-2.5">
                <button className={button} disabled={index === 0} onClick={() => navigate(-1)}><ChevronLeft size={15} /> Previous</button>
                <button className={button} onClick={() => navigate(1)}>
                  {index === steps.length - 1 ? <><RotateCcw size={14} /> Restart</> : <>Next <ChevronRight size={15} /></>}
                </button>
                <span aria-live="polite" className="px-1 font-mono text-xs text-ink-muted">{index + 1} / {steps.length}</span>
                <progress aria-label="Tour progress" value={index + 1} max={steps.length} className="min-w-16 flex-1 accent-butter" />
                <button className={button} onClick={() => {
                  if (!playing && index === steps.length - 1 && steps.length > 1) select(steps[0]);
                  setPlaying(!playing);
                }}>{playing ? <><Pause size={14} /> Pause tour</> : <><Play size={14} /> Play tour</>}</button>
              </nav>
            ) : <p className="px-4 pb-3 text-xs text-ink-muted">Click the screenshot to place a hotspot. Drag to refine its position.</p>)}
          </section>

          {video && (
            <section className={`${panel} p-3`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold"><Film size={16} /> Video source</h2>
                {videos.length > 1 && <select aria-label="Video source" className={`${field} max-w-64`}
                  value={videoIndex} onChange={(event) => setVideoIndex(Number(event.target.value))}>
                  {videos.map((source, i) => <option key={i} value={i}>{source.name}</option>)}
                </select>}
              </div>
              <VideoSource key={videoIndex} file={video} capture={(step) => append([step])} />
            </section>
          )}

          {current && (
            <section className={`${panel} p-3`} aria-label="Step sequence">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">Steps <span className="ml-1 font-mono text-xs font-normal text-ink-muted">{steps.length}</span></h2>
                <div className="flex flex-wrap gap-1.5">
                  <button className={button} aria-label="Move step earlier" title="Move step earlier" disabled={index === 0}
                    onClick={() => setSteps((existing) => moveStep(existing, index, index - 1))}><ArrowLeft size={15} /></button>
                  <button className={button} aria-label="Move step later" title="Move step later" disabled={index === steps.length - 1}
                    onClick={() => setSteps((existing) => moveStep(existing, index, index + 1))}><ArrowRight size={15} /></button>
                  <button className={button} onClick={duplicate}><Copy size={14} /> Duplicate</button>
                  <button className={button} onClick={remove}><Trash2 size={14} /> Delete</button>
                </div>
              </div>
              <ol className="flex gap-2 overflow-x-auto p-0.5 pb-2">
                {steps.map((step, i) => (
                  <li key={step.id} className="shrink-0">
                    <button type="button" onClick={() => { setPlaying(false); select(step); }} aria-current={i === index ? "step" : undefined}
                      title={step.name} className={`w-32 overflow-hidden rounded-lg border text-left ${i === index ? "border-butter ring-1 ring-butter" : "border-hairline hover:border-hairline-strong"}`}>
                      {/* A local data URI is already decoded and sized by the importer. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={step.src} alt="" loading="lazy" className="aspect-video w-full bg-[#262031] object-contain" />
                      <span className="flex items-center justify-between gap-1 px-2 py-1.5 text-xs">
                        <span className="truncate">{i + 1}. {step.name}</span><span className="shrink-0 font-mono text-ink-muted">{step.dwell}s</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>

        <aside className="min-w-0 space-y-4">
          {current && (
            <>
              <section className={`${panel} space-y-3 p-4`}>
                <h2 className="text-sm font-semibold">Step settings</h2>
                <label className={caption}>Step name
                  <input className={`${field} mt-1`} maxLength={120} value={current.name}
                    onChange={(event) => updateStep({ name: event.target.value })} />
                </label>
                <label className={caption}>Dwell duration <span className="float-right font-mono">{current.dwell.toFixed(1)}s</span>
                  <input className="mt-1 block w-full accent-butter" type="range" min="1.5" max="8" step="0.1"
                    value={current.dwell} onChange={(event) => updateStep({ dwell: Number(event.target.value) })} />
                </label>
                {hotspot ? (
                  <>
                    <div className="flex items-center justify-between gap-2 border-t border-hairline pt-3">
                      <h3 className="text-xs font-semibold">Hotspot and callout</h3>
                      <button className={`${button} min-h-7 px-2`} onClick={() => updateStep({ hotspot: null })}>Remove</button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {(["x", "y"] as const).map((axis) => (
                        <label key={axis} className={caption}>{axis.toUpperCase()} position (%)
                          <input type="number" min={0} max={100} step="0.1" className={`${field} mt-1`}
                            value={Math.round(hotspot[axis] * 1000) / 10}
                            onChange={(event) => updateHotspot({ [axis]: clamp(Number(event.target.value), 0, 100) / 100 })} />
                        </label>
                      ))}
                    </div>
                    <label className={`${caption} block`}>Title
                      <input className={`${field} mt-1`} maxLength={90} value={hotspot.title} onChange={(event) => updateHotspot({ title: event.target.value })} />
                    </label>
                    <label className={`${caption} block`}>Description
                      <textarea className={`${field} mt-1 min-h-16 resize-y`} maxLength={240} value={hotspot.description}
                        onChange={(event) => updateHotspot({ description: event.target.value })} />
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className={caption}>CTA label
                        <input className={`${field} mt-1`} maxLength={30} value={hotspot.cta} onChange={(event) => updateHotspot({ cta: event.target.value })} />
                      </label>
                      <label className={caption}>Placement
                        <select className={`${field} mt-1`} value={hotspot.placement} onChange={(event) => updateHotspot({ placement: event.target.value as Hotspot["placement"] })}>
                          <option value="auto">Auto</option><option value="top">Top</option><option value="bottom">Bottom</option>
                          <option value="left">Left</option><option value="right">Right</option>
                        </select>
                      </label>
                    </div>
                  </>
                ) : <button className={button} onClick={() => { setMode(false); place({ x: 0.5, y: 0.5 }); }}><Plus size={14} /> Add hotspot</button>}
              </section>

              <section className={`${panel} space-y-3 p-4`}>
                <h2 className="text-sm font-semibold">Framing and motion</h2>
                <div className="grid grid-cols-[1fr_auto] items-end gap-2">
                  <label className={caption}>Brand title
                    <input className={`${field} mt-1`} maxLength={70} value={style.title} onChange={(event) => updateStyle({ title: event.target.value })} />
                  </label>
                  <label className={caption}>Accent
                    <input className="mt-1 block h-[34px] w-12 cursor-pointer rounded-lg border border-hairline bg-canvas px-1" type="color"
                      value={style.accent} onChange={(event) => updateStyle({ accent: event.target.value })} />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className={caption}>Backdrop
                    <select className={`${field} mt-1`} value={style.backdrop} onChange={(event) => updateStyle({ backdrop: event.target.value as DemoStyle["backdrop"] })}>
                      {Object.keys(BACKDROPS).map((name) => <option key={name}>{name}</option>)}
                    </select>
                  </label>
                  <label className={caption}>Transition
                    <select className={`${field} mt-1`} value={style.transition} onChange={(event) => updateStyle({ transition: event.target.value as DemoStyle["transition"] })}>
                      <option>Fade</option><option>Zoom</option><option>Slide</option>
                    </select>
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {([
                    { key: "padding", label: "Padding", min: 0, max: 105 },
                    { key: "radius", label: "Corners", min: 0, max: 36 },
                  ] as const).map(({ key, label, min, max }) => (
                    <label className={caption} key={key}>{label} <span className="float-right font-mono">{style[key]}</span>
                      <input type="range" min={min} max={max} className="mt-1 block w-full accent-butter" value={style[key]}
                        onChange={(event) => updateStyle({ [key]: Number(event.target.value) })} />
                    </label>
                  ))}
                </div>
                {([
                  { key: "chrome", label: "macOS browser chrome" },
                  { key: "spotlight", label: "Spotlight dimming" },
                  { key: "autoZoom", label: "Auto-zoom camera" },
                ] as const).map(({ key, label }) => (
                  <label className="flex items-center gap-2 text-xs text-ink" key={key}>
                    <input type="checkbox" className="accent-butter" checked={style[key]} onChange={(event) => updateStyle({ [key]: event.target.checked })} /> {label}
                  </label>
                ))}
                <label className={`${caption} block`}>Zoom scale <span className="float-right font-mono">{style.zoom.toFixed(2)}×</span>
                  <input type="range" min="1" max="2.2" step="0.05" className="mt-1 block w-full accent-butter" disabled={!style.autoZoom}
                    value={style.zoom} onChange={(event) => updateStyle({ zoom: Number(event.target.value) })} />
                </label>
              </section>
            </>
          )}

          {(current || error || notice || exporting) && (
            <section className={`${panel} space-y-2 p-4`}>
              {current && <>
                <h2 className="text-sm font-semibold">Export tour</h2>
                <button className={`${primary} w-full`} disabled={!!exporting} onClick={() => void exportDemo("html")}><Download size={15} /> Interactive HTML</button>
                <div className="grid grid-cols-2 gap-2">
                  <button className={button} disabled={!!exporting} onClick={() => void exportDemo("mp4")}>1080p MP4</button>
                  <button className={button} disabled={!!exporting} onClick={() => void exportDemo("gif")}>1080p GIF</button>
                </div>
              </>}
              {exporting && (
                <div className="space-y-2">
                  <p role="status" className={caption}>Exporting {exporting.format.toUpperCase()} · {Math.round(exporting.progress * 100)}%</p>
                  <progress aria-label="Export progress" className="block w-full accent-butter" value={exporting.progress} max={1} />
                  <button className={button} onClick={() => exportController.current?.abort()}>Cancel export</button>
                </div>
              )}
              {notice && <p role="status" className={caption}>{notice}</p>}
              {error && <p role="alert" className="break-words text-xs text-ink">{error}</p>}
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

export default InteractiveDemoBuilderToolView;
