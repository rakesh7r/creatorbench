"use client";

import { ClipTimeField } from "./ClipTimeField";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { Download, Film, ImageDown, Pause, Play, Upload } from "lucide-react";
import { clipMimeType, type ClipFormat, createVideoAudio, exportVideoClip, formatVideoTime } from "@/lib/video-trimmer";
import {
  clamp,
  clampTrim,
  cropRect,
  drawShortsFrame,
  MAX_CROP_ZOOM,
  SHORTS_GUIDE_SECONDS,
  SHORTS_SIZES,
  SPLIT_LIMITS,
  splitRegions,
  validateTrim,
  type Focus,
  type Rect,
  type ShortsFraming,
  type Size,
  type Trim,
} from "@/lib/yt-shorts-extractor";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

const BUTTON = "inline-flex items-center justify-center gap-2 rounded-md border border-hairline bg-surface px-3 py-2 font-medium text-ink hover:bg-surface-hover disabled:opacity-50";
const PRIMARY = "inline-flex items-center justify-center gap-2 rounded-md bg-butter px-3.5 py-2 font-semibold text-butter-ink hover:bg-butter-hover disabled:opacity-50";
const PANEL = "min-w-0 space-y-3 rounded-xl border border-hairline bg-surface p-4";
const FIELD = "block w-full rounded-md border border-hairline bg-canvas px-2.5 py-2 text-sm text-ink";
const PREVIEW = { width: 360, height: 640 };
const CENTER = { x: 0.5, y: 0.5, zoom: 1 };
const MODES = {
  "focal-crop": "Focal crop",
  "blur-backdrop": "Blur backdrop",
  "split-screen": "Split screen",
} as const;
const REGION_LABELS = { focus: "Focal crop", top: "Top · Facecam", bottom: "Bottom · Main content" };

type Region = keyof typeof REGION_LABELS;

export function YtShortsExtractorToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}) {
  const [source, setSource] = useState<{ file: File; revision: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const picker = useRef<HTMLInputElement>(null);

  function load(file: File) {
    if (busy) return;
    if (!file.size || (!/\.(mp4|webm|mov)$/i.test(file.name) && !["video/mp4", "video/webm", "video/quicktime"].includes(file.type))) {
      setError("Choose a non-empty MP4, WebM, or MOV video.");
      return;
    }
    setError("");
    setSource((previous) => ({ file, revision: (previous?.revision ?? 0) + 1 }));
  }

  useIncomingPayload(incomingPayload, ({ kind, file }) => {
    if (kind === "video" && file) load(file);
  });

  return (
    <div
      className="mx-auto w-full max-w-[1320px] space-y-5 px-5 py-7 text-sm lg:px-9"
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = busy ? "none" : "copy";
        if (!busy) setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        const file = event.dataTransfer.files[0];
        if (file) load(file);
      }}
    >
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline pb-5">
        <div className="flex items-start gap-3">
          <span className="rounded-lg bg-butter p-2.5 text-butter-ink"><Film size={21} /></span>
          <div>
            <h1 className="text-2xl font-bold tracking-display text-ink">Long-to-Short 9:16 Reframer &amp; Split-Screen</h1>
            <p className="mt-1 text-ink-muted">Trim horizontal footage into vertical clips. Your video stays on this device.</p>
          </div>
        </div>
        <input
          type="file" ref={picker} hidden disabled={busy}
          accept=".mp4,.webm,.mov,video/mp4,video/webm,video/quicktime"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (file) load(file);
            event.currentTarget.value = "";
          }}
        />
        {source && <button type="button" className={BUTTON} disabled={busy} onClick={() => picker.current?.click()}><Upload size={15} /> Replace video</button>}
      </header>

      {error && <p role="alert" className="text-red-500 dark:text-red-400">{error}</p>}
      <div className={dragging ? "rounded-xl ring-2 ring-butter ring-offset-4 ring-offset-canvas" : ""}>
        {source ? (
          <ShortsEditor key={source.revision} file={source.file} onBusyChange={setBusy} onRunComplete={onRunComplete} />
        ) : (
          <button
            type="button"
            className="flex min-h-72 w-full flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-hairline-strong bg-surface p-6 text-ink hover:bg-surface-hover"
            onClick={() => picker.current?.click()}
          >
            <Upload size={26} className="text-sage" />
            <span className="text-lg font-semibold">Choose or drop a video</span>
            <span className="text-ink-muted">MP4, WebM, or MOV</span>
          </button>
        )}
      </div>
    </div>
  );
}

function RangeField({ label, value, min = 0, max, step = 1, display, onChange }: {
  label: string; value: number; min?: number; max: number; step?: number | "any";
  display: string; onChange: (value: number) => void;
}) {
  return (
    <label className="block space-y-1 text-xs text-ink-muted">
      <span className="flex justify-between gap-2"><span>{label}</span><span className="font-mono tabular-nums text-ink">{display}</span></span>
      <input
        className="block w-full accent-butter" type="range" min={min} max={max} step={step}
        value={value} aria-valuetext={display} onChange={(event) => onChange(event.target.valueAsNumber)}
      />
    </label>
  );
}

function makeBackdrop() {
  const canvas = document.createElement("canvas");
  canvas.width = 9;
  canvas.height = 16;
  return canvas.getContext("2d", { alpha: false });
}

function ShortsEditor({ file, onBusyChange, onRunComplete }: {
  file: File;
  onBusyChange: (busy: boolean) => void;
  onRunComplete?: () => void;
}) {
  const [source, setSource] = useState<(Size & { duration: number }) | null>(null);
  const [mode, setMode] = useState<ShortsFraming["mode"]>("focal-crop");
  const [regions, setRegions] = useState<Record<Region, Focus>>({
    focus: CENTER,
    top: { x: 0, y: 0, zoom: 3 },
    bottom: CENTER,
  });
  const [activeRegion, setActiveRegion] = useState<"top" | "bottom">("top");
  const [split, setSplit] = useState(0.5);
  const [hookSeconds, setHookSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [hook, setHook] = useState("");
  const [caption, setCaption] = useState("");
  const [captionPosition, setCaptionPosition] = useState<"top" | "bottom">("bottom");
  const [safeZone, setSafeZone] = useState(true);
  const [quality, setQuality] = useState<keyof typeof SHORTS_SIZES>("full");
  const [trim, setTrim] = useState<Trim>({ start: 0, end: 0 });
  const [playhead, setPlayhead] = useState(0);
  const [frameReady, setFrameReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [exporting, setExporting] = useState<ClipFormat | "png" | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const backdropRef = useRef<CanvasRenderingContext2D | null>(null);
  const audioRef = useRef<ReturnType<typeof createVideoAudio> | null>(null);
  const exportRef = useRef<AbortController | null>(null);
  const drag = useRef<{ region: Region; x: number; y: number; left: number; top: number; crop: Rect } | null>(null);

  const duration = source?.duration ?? 0;
  const clip = validateTrim(trim, duration);
  const region = mode === "split-screen" ? activeRegion : "focus";
  const focus = regions[region];
  const busy = exporting !== null;
  const framing = useCallback((): ShortsFraming => {
    if (mode === "split-screen") return { mode, split, top: regions.top, bottom: regions.bottom };
    if (mode === "blur-backdrop") return { mode, caption, captionPosition };
    return { mode, focus: regions.focus };
  }, [caption, captionPosition, mode, regions, split]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const url = URL.createObjectURL(file);
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    let timeout = 0;

    function initialize() {
      if (!video) return;
      const { duration, videoWidth: width, videoHeight: height } = video;
      if (!Number.isFinite(duration) || duration <= 0 || !width || !height) {
        setError("This video needs a readable picture track and duration.");
        return;
      }
      setSource({ width, height, duration });
      setTrim({ start: 0, end: Math.min(duration, SHORTS_GUIDE_SECONDS) });
      setFrameReady(video.readyState >= 2 && !video.seeking);
    }

    video.addEventListener("loadedmetadata", () => {
      if (video.duration !== Infinity || !video.videoWidth) {
        initialize();
        return;
      }
      // Some WebM recordings omit duration until the browser seeks past the last frame.
      timeout = window.setTimeout(initialize, 10000);
      video.addEventListener("seeked", () => {
        window.clearTimeout(timeout);
        video.currentTime = 0;
        initialize();
      }, { ...options, once: true });
      video.currentTime = 1e10;
    }, options);
    backdropRef.current = makeBackdrop();
    video.src = url;

    return () => {
      listeners.abort();
      window.clearTimeout(timeout);
      exportRef.current?.abort();
      video.pause();
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
      void audioRef.current?.context.close().catch(() => {});
      audioRef.current = null;
    };
  }, [file]);

  const hookAt = useCallback((time: number) =>
    !hookSeconds || time - trim.start < hookSeconds ? hook : "", [hook, hookSeconds, trim.start]);

  const drawPreview = useCallback(() => {
    const video = videoRef.current;
    const ctx = canvasRef.current?.getContext("2d", { alpha: false });
    if (source && video && ctx && video.readyState >= 2 && !video.seeking) {
      drawShortsFrame(ctx, video, source, framing(), hookAt(video.currentTime), backdropRef.current);
    }
  }, [framing, hookAt, source]);

  useEffect(() => {
    if (!source || busy) return;
    drawPreview();
    if (!playing) return;

    let frame = 0;
    function tick() {
      const video = videoRef.current;
      if (!video || video.paused || exportRef.current) return;
      if (video.currentTime >= trim.end) {
        video.pause();
        if (video.currentTime > trim.end) video.currentTime = trim.end;
        return;
      }
      drawPreview();
      frame = requestAnimationFrame(tick);
    }

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [busy, drawPreview, playing, source, trim.end]);

  function seek(time: number) {
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    if (video.currentTime !== time) {
      setFrameReady(false);
      video.currentTime = time;
      setPlayhead(time);
    }
  }

  function changeTrim(edge: keyof Trim, value: number) {
    const next = clampTrim({ ...trim, [edge]: value }, duration, edge);
    setTrim(next);
    seek(next[edge]);
  }

  async function togglePlayback() {
    const video = videoRef.current;
    if (!video || !clip.valid || exportRef.current) return;
    if (!video.paused) {
      video.pause();
      return;
    }
    try {
      setError("");
      if (video.currentTime < trim.start || video.currentTime >= trim.end) seek(trim.start);
      await Promise.all([video.play(), audioRef.current?.context.resume()]);
    } catch {
      video.pause();
      setError("Preview playback could not start.");
    }
  }

  function updateFocus(key: Region, value: Partial<Focus>) {
    setRegions((current) => ({ ...current, [key]: { ...current[key], ...value } }));
  }

  function dragCrop(event: PointerEvent<HTMLDivElement>) {
    if (busy || !source) return;
    const { width, height } = event.currentTarget.getBoundingClientRect();
    if (!width || !height) return;
    if (event.type === "pointerdown") {
      if (event.button !== 0 || !event.isPrimary || !(event.target instanceof HTMLElement)) return;
      const { cropRegion } = event.target.dataset;
      const box = boxes.find(([key]) => key === cropRegion);
      if (!box) return;
      const [key, crop] = box;
      if (key !== "focus") setActiveRegion(key);
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { region: key, x: event.clientX, y: event.clientY, left: crop.x, top: crop.y, crop };
      return;
    }
    const origin = drag.current;
    if (!origin || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const xTravel = source.width - origin.crop.width;
    const yTravel = source.height - origin.crop.height;
    const left = origin.left + (event.clientX - origin.x) * source.width / width;
    const top = origin.top + (event.clientY - origin.y) * source.height / height;
    updateFocus(origin.region, {
      x: xTravel > 0 ? clamp(left / xTravel, 0, 1) : regions[origin.region].x,
      y: yTravel > 0 ? clamp(top / yTravel, 0, 1) : regions[origin.region].y,
    });
  }

  async function download(format: ClipFormat | "png") {
    const video = videoRef.current;
    if (!source || !video || video.readyState < 2 || video.seeking || exportRef.current || (format !== "png" && !clip.valid)) return;
    const controller = new AbortController();
    exportRef.current = controller;
    onBusyChange(true);
    setExporting(format);
    setProgress(0);
    setError("");
    setNotice("");
    video.pause();

    try {
      const canvas = document.createElement("canvas");
      const size = SHORTS_SIZES[quality];
      canvas.width = size.width;
      canvas.height = size.height;
      const ctx = canvas.getContext("2d", { alpha: false });
      if (!ctx) throw new Error("The browser could not create the export canvas.");
      const layout = framing();
      const backdrop = backdropRef.current;
      const renderFrame = () => drawShortsFrame(ctx, video, source, layout, hookAt(video.currentTime), backdrop);
      let blob: Blob;
      if (format === "png") {
        renderFrame();
        blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob((image) => {
            if (image) resolve(image);
            else reject(new Error("The browser could not encode the PNG."));
          }, "image/png");
        });
      } else {
        const audio = muted ? null : (audioRef.current ??= createVideoAudio(video));
        blob = await exportVideoClip({
          video, canvas, renderFrame, audio, format, ...trim, speed: 1,
          signal: controller.signal, onProgress: setProgress,
        });
      }
      controller.signal.throwIfAborted();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${file.name.replace(/\.[^.]+$/, "") || "video"}-short.${format}`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(`${format.toUpperCase()} download started.`);
      onRunComplete?.();
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError(failure instanceof Error ? failure.message : "The export failed.");
      }
    } finally {
      exportRef.current = null;
      onBusyChange(false);
      setExporting(null);
    }
  }

  const splitBoxes = source && mode === "split-screen"
    ? splitRegions(source, PREVIEW, split, regions.top, regions.bottom)
    : null;
  const boxes: [Region, Rect][] = splitBoxes
    ? [["top", splitBoxes.top.crop], ["bottom", splitBoxes.bottom.crop]]
    : source && mode === "focal-crop" ? [["focus", cropRect(source, PREVIEW, regions.focus)]] : [];
  const output = SHORTS_SIZES[quality];

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-4">
        <div className="grid items-start gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.75fr)]">
          <section aria-label="Source video" className="min-w-0 overflow-hidden rounded-xl border border-hairline bg-surface">
            <div className="px-4 py-3">
              <h2 className="font-semibold text-ink">Source video</h2>
              <p className="truncate text-xs text-ink-muted" title={file.name}>{file.name}</p>
            </div>
            <div className="border-y border-hairline bg-canvas p-3">
              <div
                className="relative overflow-hidden rounded-md bg-[#12100f]"
                onPointerDown={dragCrop} onPointerMove={dragCrop}
                onLostPointerCapture={() => { drag.current = null; }}
              >
                <video
                  ref={videoRef} muted={muted} playsInline preload="auto" hidden={!source}
                  className="h-auto w-full"
                  aria-label="Source video frame"
                  onLoadedData={() => { setFrameReady(true); drawPreview(); }}
                  onSeeking={() => setFrameReady(false)}
                  onSeeked={({ currentTarget }) => {
                    setFrameReady(!currentTarget.seeking);
                    setPlayhead(currentTarget.currentTime);
                    if (!exportRef.current) drawPreview();
                  }}
                  onTimeUpdate={({ currentTarget }) => setPlayhead(currentTarget.currentTime)}
                  onPlaying={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                  onEnded={() => setPlaying(false)}
                  onError={() => {
                    setSource(null);
                    setFrameReady(false);
                    setError("This browser could not open the video. Try H.264 MP4 or WebM.");
                  }}
                />
                {!source && <p className="px-3 py-10 text-center text-white">{error ? "Preview unavailable" : "Opening local video…"}</p>}
                {source && boxes.map(([key, box]) => (
                  <div
                    key={key}
                    data-crop-region={key}
                    className={`absolute touch-none border-2 ${busy ? "" : "cursor-move"} ${key === region ? "z-10 border-butter" : "border-white"}`}
                    style={{
                      left: `${box.x / source.width * 100}%`, top: `${box.y / source.height * 100}%`,
                      width: `${box.width / source.width * 100}%`, height: `${box.height / source.height * 100}%`,
                    }}
                    aria-hidden="true"
                  >
                    <span className={`pointer-events-none absolute left-0 top-0 max-w-full truncate px-1 text-[10px] font-semibold ${key === region ? "bg-butter text-butter-ink" : "bg-black text-white"}`}>
                      {REGION_LABELS[key]}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            {source && boxes.length > 0 && <p className="px-4 py-3 text-xs text-ink-muted">Drag a crop box or adjust its position and zoom in Framing.</p>}
          </section>

          <section aria-label="Shorts preview" className="min-w-0 overflow-hidden rounded-xl border border-hairline bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <h2 className="font-semibold text-ink">Live preview</h2>
              <span className="font-mono text-xs text-ink-muted">9:16</span>
            </div>
            <div className="border-t border-hairline bg-canvas bg-dot-grid p-3">
              <div className="relative mx-auto max-w-[240px] overflow-hidden rounded-md bg-[#12100f]">
                <canvas ref={canvasRef} width={PREVIEW.width} height={PREVIEW.height} className="block h-auto w-full" role="img" aria-label="Reframed vertical video" />
                {source && safeZone && (
                  <div aria-hidden="true" className="pointer-events-none absolute inset-[10%_18%_21%_6%] rounded-sm border border-dashed border-white shadow-[0_0_0_1px_#0008]" />
                )}
              </div>
            </div>
          </section>
        </div>

        {source && (
          <fieldset disabled={busy} className={PANEL}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold text-ink">Trim &amp; playback</h2>
              <span className={`text-xs ${clip.overGuide ? "font-semibold text-red-500 dark:text-red-400" : "text-ink-muted"}`}>
                {clip.seconds.toFixed(2)}s · {clip.overGuide ? "Over 60s Shorts guide" : "Within 60s Shorts guide"}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={BUTTON} onClick={() => void togglePlayback()}>
                {playing ? <Pause size={15} /> : <Play size={15} />} {playing ? "Pause" : "Play selection"}
              </button>
              <button type="button" className={BUTTON} onClick={() => changeTrim("start", playhead)}>Set in at playhead</button>
              <button type="button" className={BUTTON} onClick={() => changeTrim("end", playhead)}>Set out at playhead</button>
              {clip.overGuide && <button type="button" className={BUTTON} onClick={() => changeTrim("end", trim.start + SHORTS_GUIDE_SECONDS)}>Set duration to 60s</button>}
            </div>
            <RangeField label="Playhead" max={duration} step="any" value={playhead} display={formatVideoTime(playhead)} onChange={seek} />
            <div className="grid gap-3 sm:grid-cols-2">
              <ClipTimeField label="In" seconds={trim.start} onCommit={(value) => changeTrim("start", value)} />
              <ClipTimeField label="Out" seconds={trim.end} onCommit={(value) => changeTrim("end", value)} />
              <RangeField label="Trim in" max={duration} step="any" value={trim.start} display={formatVideoTime(trim.start)} onChange={(value) => changeTrim("start", value)} />
              <RangeField label="Trim out" max={duration} step="any" value={trim.end} display={formatVideoTime(trim.end)} onChange={(value) => changeTrim("end", value)} />
            </div>
          </fieldset>
        )}
      </div>

      <div className="min-w-0 space-y-4">
        <fieldset disabled={!source || busy} aria-label="Framing" className={PANEL}>
          <h2 className="font-semibold text-ink">Framing</h2>
          <div className="grid grid-cols-3 gap-2">
            {Object.entries(MODES).map(([key, label]) => (
              <button
                key={key} type="button" aria-pressed={mode === key}
                className={`min-h-12 rounded-md border px-1 py-2 text-xs font-medium disabled:opacity-50 ${mode === key ? "border-butter bg-butter text-butter-ink" : "border-hairline bg-canvas text-ink hover:border-hairline-strong"}`}
                onClick={() => setMode(key as ShortsFraming["mode"])}
              >
                {label}
              </button>
            ))}
          </div>
          {mode === "split-screen" && (
            <>
              <RangeField
                label="Split ratio (top / bottom)" min={SPLIT_LIMITS.min * 100} max={SPLIT_LIMITS.max * 100}
                value={Math.round(split * 100)} display={`${Math.round(split * 100)} / ${100 - Math.round(split * 100)}`}
                onChange={(value) => setSplit(value / 100)}
              />
              <div className="grid grid-cols-2 gap-2">
                {(["top", "bottom"] as const).map((key) => (
                  <button
                    key={key} type="button" className={activeRegion === key ? PRIMARY : BUTTON}
                    aria-pressed={activeRegion === key} onClick={() => setActiveRegion(key)}
                  >
                    {REGION_LABELS[key]}
                  </button>
                ))}
              </div>
            </>
          )}
          {mode !== "blur-backdrop" && (
            <div className="space-y-2" role="group" aria-label={REGION_LABELS[region]}>
              <RangeField label="Horizontal position" max={100} value={Math.round(focus.x * 100)} display={`${Math.round(focus.x * 100)}%`} onChange={(x) => updateFocus(region, { x: x / 100 })} />
              <RangeField label="Vertical position" max={100} value={Math.round(focus.y * 100)} display={`${Math.round(focus.y * 100)}%`} onChange={(y) => updateFocus(region, { y: y / 100 })} />
              <RangeField label="Zoom" min={1} max={MAX_CROP_ZOOM} step={0.1} value={focus.zoom} display={`${focus.zoom.toFixed(1)}×`} onChange={(zoom) => updateFocus(region, { zoom })} />
            </div>
          )}
          <label className="block space-y-1 text-xs text-ink-muted">
            <span>Top hook title</span>
            <input className={FIELD} value={hook} placeholder="Optional" maxLength={90} onChange={(event) => setHook(event.target.value)} />
          </label>
          {hook.trim() && <label className="block space-y-1 text-xs text-ink-muted">
            Show title for
            <select className={FIELD} value={hookSeconds} onChange={(event) => setHookSeconds(Number(event.target.value))}>
              <option value={0}>Entire clip</option>
              {[1, 2, 3, 5, 10].map((n) => <option key={n} value={n}>First {n} s</option>)}
            </select>
          </label>}
          {mode === "blur-backdrop" && (
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
              <label className="block space-y-1 text-xs text-ink-muted">
                <span>Caption bar</span>
                <input className={FIELD} value={caption} placeholder="Optional" maxLength={90} onChange={(event) => setCaption(event.target.value)} />
              </label>
              <label className="block space-y-1 text-xs text-ink-muted">
                <span>Position</span>
                <select className={FIELD} value={captionPosition} onChange={(event) => setCaptionPosition(event.target.value === "top" ? "top" : "bottom")}>
                  <option value="top">Top</option>
                  <option value="bottom">Bottom</option>
                </select>
              </label>
            </div>
          )}
          <label className="flex items-center gap-2 text-xs text-ink-muted">
            <input type="checkbox" className="accent-butter" checked={safeZone} onChange={(event) => setSafeZone(event.target.checked)} />
            Show Shorts UI safe-zone guide
          </label>
        </fieldset>

        <fieldset aria-label="Export" className={PANEL}>
          <h2 className="font-semibold text-ink">Export</h2>
          <label className="block space-y-1 text-xs text-ink-muted">
            <span>Output size</span>
            <select className={FIELD} value={quality} disabled={busy} onChange={(event) => setQuality(event.target.value === "fast" ? "fast" : "full")}>
              <option value="full">1080 × 1920</option>
              <option value="fast">720 × 1280 · Fast</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={muted} disabled={busy} onChange={(event) => setMuted(event.target.checked)} />
            Mute audio
          </label>
          {(["mp4", "webm"] as const).map((format) => (
            <button type="button" key={format} className={`${format === "mp4" ? PRIMARY : BUTTON} w-full`}
              disabled={!source || !frameReady || busy || !clip.valid || !clipMimeType(format, !muted)}
              onClick={() => void download(format)}>
              <Download size={15} /> {exporting === format ? `Recording… ${progress}%` : `Export ${format === "mp4" ? "MP4" : "WebM"} ${muted ? "without audio" : "with audio"}`}
            </button>
          ))}
          {source && !clipMimeType("mp4", !muted) && <p className="text-xs text-ink-muted">MP4 recording is unavailable in this browser. Use WebM or try Chrome.</p>}
          {busy && exporting !== "png" && <button type="button" className={BUTTON} onClick={() => exportRef.current?.abort()}>Cancel export</button>}
          <button type="button" className={`${BUTTON} w-full`} disabled={!source || !frameReady || busy} onClick={() => void download("png")}>
            <ImageDown size={15} /> {exporting === "png" ? "Rendering…" : "Download PNG frame"}
          </button>
          <p className="text-xs text-ink-muted">{output.width} × {output.height} · Records in real time. Keep this tab visible.</p>
          {error && <p role="alert" className="text-xs text-red-500 dark:text-red-400">{error}</p>}
          {notice && <p role="status" className="text-xs text-sage">{notice}</p>}
        </fieldset>
      </div>
    </div>
  );
}
