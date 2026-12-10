"use client";

import { Download, Film, ListVideo, Pause, Play } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatChapterTime, parseChapterTime } from "@/lib/chapter-builder";
import {
  clampOverlayTime,
  DEFAULT_OVERLAY_STYLE,
  drawProgressBarOverlay,
  exportOverlayPng,
  exportOverlayWebm,
  FAST_PREVIEW_SECONDS,
  getActiveChapter,
  MAX_BAR_HEIGHT,
  MIN_BAR_HEIGHT,
  OVERLAY_HEIGHT,
  OVERLAY_WIDTH,
  parseOverlayTimeline,
  type OverlayStyle,
} from "@/lib/yt-progress-bar-overlay";

const panel = "min-w-0 rounded-xl border border-hairline bg-surface";
const field = "min-h-9 w-full rounded-md border border-hairline bg-canvas px-2.5 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-butter";
const label = "grid gap-1.5 text-xs font-medium text-ink-muted";
const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-hairline bg-canvas px-3 py-2 text-xs font-semibold text-ink hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-50";
const primary = "inline-flex min-h-9 items-center justify-center gap-2 rounded-md bg-butter px-3 py-2 text-xs font-bold text-butter-ink hover:bg-butter-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-50";

const tutorialChapters = "00:00 Setup\n00:25 Record the demo\n01:10 Edit the footage\n02:05 Publish";
const tutorialDuration = "02:40";

export function YtProgressBarOverlayToolView({ onRunComplete }: { onRunComplete?: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const clock = useRef(0);
  const activeExport = useRef<AbortController | null>(null);
  const [chapters, setChapters] = useState(tutorialChapters);
  const [durationText, setDurationText] = useState(tutorialDuration);
  const [style, setStyle] = useState<OverlayStyle>(DEFAULT_OVERLAY_STYLE);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [fastPreview, setFastPreview] = useState(false);
  const [exporting, setExporting] = useState<{ format: "png" | "webm"; duration: number } | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const timeline = useMemo(() => parseOverlayTimeline(chapters, durationText), [chapters, durationText]);
  const duration = timeline?.duration ?? 0;
  const playhead = clampOverlayTime(time, duration);
  const activeChapter = timeline && getActiveChapter(timeline, playhead);
  const inputError = !timeline && ((parseChapterTime(durationText) ?? 0) > 0
    ? "Add a timestamp before the video ends, or clear the chapters for a reading timer."
    : "Enter a positive duration in seconds, MM:SS, or H:MM:SS.");

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (ctx) drawProgressBarOverlay(ctx, timeline, style, playhead);
  }, [timeline, style, playhead]);

  useEffect(() => {
    if (!playing || !duration) return;
    const startedAt = performance.now() - clock.current * 1000;
    function tick(now: number) {
      clock.current = clampOverlayTime((now - startedAt) / 1000, duration);
      setTime(clock.current);
      if (clock.current < duration) frame = requestAnimationFrame(tick);
      else setPlaying(false);
    }
    let frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [duration, playing]);

  useEffect(() => () => activeExport.current?.abort(), []);

  function seek(seconds: number) {
    clock.current = seconds;
    setTime(seconds);
  }

  function togglePlayback() {
    if (!playing) seek(playhead === duration ? 0 : playhead);
    setPlaying(!playing);
  }

  async function exportFile(format: "png" | "webm") {
    if (!timeline || activeExport.current) return;
    const controller = new AbortController();
    activeExport.current = controller;
    setPlaying(false);
    setExporting({ format, duration: fastPreview ? Math.min(FAST_PREVIEW_SECONDS, duration) : duration });
    setNotice("");
    setError("");

    try {
      const blob = format === "png"
        ? await exportOverlayPng(timeline, style, playhead)
        : await exportOverlayWebm(timeline, style, fastPreview, controller.signal);
      controller.signal.throwIfAborted();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `chapter-progress${format === "webm" && fastPreview ? "-preview" : ""}.${format}`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(`Download started for ${link.download}.`);
      onRunComplete?.();
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Could not export the overlay.");
    } finally {
      activeExport.current = null;
      if (!controller.signal.aborted) setExporting(null);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1320px] px-4 py-6 text-ink sm:px-7 lg:py-8">
      <header className="mb-6 flex items-start gap-3 border-b border-hairline pb-5">
        <span className="rounded-lg bg-butter p-2.5 text-butter-ink"><ListVideo size={21} aria-hidden="true" /></span>
        <div>
          <h1 className="text-2xl font-bold tracking-display">Chapter Progress Bar &amp; Reading-Timer Video Overlay</h1>
          <p className="mt-1 text-sm text-ink-muted">Turn chapter timestamps or a reading duration into an overlay for your footage.</p>
        </div>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          <section aria-labelledby="progress-overlay-preview" className={`${panel} overflow-hidden`}>
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <h2 id="progress-overlay-preview" className="text-sm font-semibold">Live preview</h2>
              <span className="font-mono text-xs text-ink-muted">16:9 · 1920 × 1080</span>
            </div>
            <div className="border-y border-hairline bg-canvas bg-dot-grid p-3 sm:p-5">
              <canvas
                ref={canvasRef}
                width={OVERLAY_WIDTH}
                height={OVERLAY_HEIGHT}
                aria-label="Chapter progress overlay preview"
                className="block aspect-video w-full rounded-md border border-hairline"
              />
            </div>
            <div className="space-y-3 px-4 py-3">
              <label className={label}>
                <span className="flex flex-wrap justify-between gap-2">
                  Preview position
                  <span className="font-mono">{formatChapterTime(playhead)} / {formatChapterTime(duration)}</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={duration}
                  step={0.01}
                  value={playhead}
                  aria-valuetext={formatChapterTime(playhead)}
                  disabled={!timeline || Boolean(exporting)}
                  className="w-full accent-butter"
                  onChange={(event) => {
                    setPlaying(false);
                    seek(Number(event.target.value));
                  }}
                />
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" className={button} disabled={!timeline || Boolean(exporting)} onClick={togglePlayback}>
                  {playing ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
                  {playing ? "Pause" : "Play preview"}
                </button>
                {activeChapter?.title && <p className="min-w-0 truncate text-xs text-ink-muted">{activeChapter.title}</p>}
              </div>
            </div>
          </section>

          <section aria-labelledby="progress-overlay-chapters" className={`${panel} space-y-3 p-4`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="progress-overlay-chapters" className="text-sm font-semibold">Timeline</h2>
              <button type="button" className={button} onClick={() => {
                setChapters(tutorialChapters);
                setDurationText(tutorialDuration);
                setPlaying(false);
                seek(0);
              }}>Load tutorial preset</button>
            </div>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px]">
              <label className={label}>
                YouTube chapters
                <textarea
                  className={`${field} py-2 font-mono`}
                  rows={5}
                  value={chapters}
                  placeholder="00:00 Introduction"
                  onChange={(event) => {
                    setChapters(event.target.value);
                    setPlaying(false);
                  }}
                />
                <span>Paste one timestamp per line. Leave blank for a reading timer.</span>
              </label>
              <label className={`${label} self-start`}>
                Total video duration
                <input className={field} value={durationText} placeholder="MM:SS" onChange={(event) => {
                  setDurationText(event.target.value);
                  setPlaying(false);
                }} />
              </label>
            </div>
            {inputError && <p role="status" className="text-xs text-red-600 dark:text-red-400">{inputError}</p>}
          </section>
        </div>

        <div className="min-w-0 space-y-4">
          <section aria-labelledby="progress-overlay-design" className={`${panel} space-y-3 p-4`}>
            <h2 id="progress-overlay-design" className="text-sm font-semibold">Design</h2>
            <label className={label}>
              Placement
              <select className={field} value={style.placement} onChange={(event) => {
                setStyle({ ...style, placement: event.target.value === "top" ? "top" : "bottom" });
              }}>
                <option value="top">Top edge</option>
                <option value="bottom">Bottom edge</option>
              </select>
            </label>
            <label className={label}>
              Bar height · {style.height} px
              <input
                type="range"
                min={MIN_BAR_HEIGHT}
                max={MAX_BAR_HEIGHT}
                value={style.height}
                className="w-full accent-butter"
                onChange={(event) => setStyle({ ...style, height: Number(event.target.value) })}
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(["accent", "track"] as const).map((key) => (
                <label key={key} className={`${label} capitalize`}>
                  {key} color
                  <input type="color" className={`${field} cursor-pointer p-1`} value={style[key]} onChange={(event) => {
                    setStyle({ ...style, [key]: event.target.value });
                  }} />
                </label>
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs font-medium">
              <input type="checkbox" className="accent-butter" checked={style.pill} onChange={(event) => setStyle({ ...style, pill: event.target.checked })} />
              Rounded pills
            </label>
            <label className="flex items-center gap-2 text-xs font-medium">
              <input type="checkbox" className="accent-butter" checked={style.labels} onChange={(event) => setStyle({ ...style, labels: event.target.checked })} />
              Show chapter labels
            </label>
          </section>

          <section aria-labelledby="progress-overlay-export" className={`${panel} space-y-3 p-4`}>
            <h2 id="progress-overlay-export" className="text-sm font-semibold">Export</h2>
            <label className={label}>
              WebM duration
              <select className={field} value={fastPreview ? "fast" : "full"} disabled={Boolean(exporting)} onChange={(event) => {
                setFastPreview(event.target.value === "fast");
              }}>
                <option value="full">Full timeline{timeline ? ` · ${formatChapterTime(duration)}` : ""}</option>
                <option value="fast">Fast preview · up to {FAST_PREVIEW_SECONDS} seconds</option>
              </select>
            </label>
            <p className="text-xs text-ink-muted">
              {fastPreview ? "Fast preview speeds up the entire timeline." : "Full WebM records in real time."}
            </p>
            <div className="grid gap-2">
              <button type="button" className={primary} disabled={!timeline || Boolean(exporting)} onClick={() => void exportFile("webm")}>
                <Film size={15} aria-hidden="true" />{exporting?.format === "webm" ? "Recording WebM…" : "Download animated WebM"}
              </button>
              <button type="button" className={button} disabled={!timeline || Boolean(exporting)} onClick={() => void exportFile("png")}>
                <Download size={14} aria-hidden="true" />{exporting?.format === "png" ? "Encoding PNG…" : "Download transparent PNG"}
              </button>
            </div>
            {exporting?.format === "webm" && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p role="status" className="text-xs text-ink-muted">Keep this tab visible for the {formatChapterTime(exporting.duration)} recording.</p>
                <button type="button" className={button} onClick={() => {
                  activeExport.current?.abort();
                  setExporting(null);
                  setNotice("Recording canceled.");
                }}>Cancel recording</button>
              </div>
            )}
            {error && <p role="alert" className="text-xs text-red-600 dark:text-red-400">{error}</p>}
            <p role="status" className="text-xs text-sage empty:sr-only">{notice}</p>
          </section>
        </div>
      </div>
    </div>
  );
}
