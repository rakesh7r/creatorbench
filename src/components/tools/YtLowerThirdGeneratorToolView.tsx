"use client";

import { Download, Film, PanelBottom, Play, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_LOWER_THIRD_DURATION,
  LOWER_THIRD_HEIGHT,
  LOWER_THIRD_POSITIONS,
  LOWER_THIRD_PRESETS,
  LOWER_THIRD_WIDTH,
  MAX_LOWER_THIRD_DURATION,
  MIN_LOWER_THIRD_DURATION,
  drawLowerThirdFrame,
  exportLowerThirdPng,
  exportLowerThirdWebm,
  type LowerThirdPosition,
  type LowerThirdPreset,
} from "@/lib/yt-lower-third-generator";

const panel = "min-w-0 rounded-xl border border-hairline bg-surface";
const field = "min-h-9 w-full rounded-md border border-hairline bg-canvas px-2.5 text-sm text-ink focus-visible:outline-2 focus-visible:outline-butter";
const label = "grid gap-1.5 text-xs font-medium text-ink-muted";
const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-hairline bg-canvas px-3 py-2 text-xs font-semibold text-ink hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-50";
const primaryButton = "inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-md bg-butter px-3 py-2 text-xs font-bold text-butter-ink hover:brightness-105 focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-50";

const backdrops = {
  checkerboard: {
    name: "Transparent Checkerboard",
    background: "repeating-conic-gradient(#b7bac2 0% 25%, #e0e2e7 0% 50%) 0 0 / 24px 24px",
  },
  dark: {
    name: "Dark Studio",
    background: "radial-gradient(ellipse at 35% 20%, #454162, #151827 60%, #090a11)",
  },
  bright: {
    name: "Bright Video",
    background: "linear-gradient(150deg, #b8dce9, #f8e6c9 52%, #cce0ca)",
  },
};

type Backdrop = keyof typeof backdrops;
type ExportFormat = "png" | "webm";
type OverlayText = { primary: string; secondary: string };

export function YtLowerThirdGeneratorToolView({ onRunComplete }: { onRunComplete?: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const activeExport = useRef<AbortController | null>(null);
  const [preset, setPreset] = useState<LowerThirdPreset>("speaker");
  const [position, setPosition] = useState<LowerThirdPosition>("bottom-left");
  const [backdrop, setBackdrop] = useState<Backdrop>("checkerboard");
  const [textByPreset, setTextByPreset] = useState<Partial<Record<LowerThirdPreset, OverlayText>>>({});
  const [accent, setAccent] = useState("#e6c475");
  const [duration, setDuration] = useState(DEFAULT_LOWER_THIRD_DURATION);
  const [playbackStart, setPlaybackStart] = useState<number | null>(null);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const { primary, secondary } = textByPreset[preset] ?? LOWER_THIRD_PRESETS[preset];
  const scene = useMemo(() => ({ preset, position, primary, secondary, accent, duration }),
    [preset, position, primary, secondary, accent, duration]);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    if (playbackStart === null) {
      drawLowerThirdFrame(ctx, scene);
      return;
    }

    let frame = 0;
    const tick = (now: number) => {
      const elapsed = (now - playbackStart) / 1000;
      drawLowerThirdFrame(ctx, scene, elapsed);
      if (elapsed >= scene.duration) setPlaybackStart(null);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [scene, playbackStart]);

  useEffect(() => () => activeExport.current?.abort(), []);

  function changeText(key: keyof OverlayText, value: string) {
    setTextByPreset((current) => ({
      ...current,
      [preset]: { ...(current[preset] ?? { primary, secondary }), [key]: value },
    }));
  }

  async function exportFile(format: ExportFormat) {
    if (activeExport.current) return;
    const controller = new AbortController();
    activeExport.current = controller;
    setNotice("");
    setError("");
    setPlaybackStart(null);
    setExporting(format);

    try {
      const blob = format === "webm"
        ? await exportLowerThirdWebm(scene, controller.signal)
        : await exportLowerThirdPng(scene);
      controller.signal.throwIfAborted();

      const filename = `youtube-lower-third.${format}`;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(`Download started for ${filename}.`);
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
        <span className="rounded-lg bg-butter p-2.5 text-butter-ink"><PanelBottom size={21} aria-hidden="true" /></span>
        <h1 className="text-2xl font-bold tracking-display">Transparent Lower-Third &amp; Callout Overlay Generator</h1>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-labelledby="lower-third-preview" className={`${panel} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <h2 id="lower-third-preview" className="text-sm font-semibold">Live preview</h2>
            <span className="font-mono text-xs text-ink-muted">16:9 · 1920 × 1080</span>
          </div>
          <div className="border-y border-hairline bg-canvas bg-dot-grid p-3 sm:p-5">
            <canvas
              ref={canvasRef}
              width={LOWER_THIRD_WIDTH}
              height={LOWER_THIRD_HEIGHT}
              aria-label="Lower-third overlay preview"
              className="block aspect-video w-full rounded-md border border-hairline shadow-sm"
              style={{ background: backdrops[backdrop].background }}
            />
          </div>
          <div className="flex flex-wrap items-end justify-between gap-3 px-4 py-3">
            <div className="flex flex-wrap gap-2">
              <button type="button" className={button} disabled={Boolean(exporting) || playbackStart !== null} onClick={() => setPlaybackStart(performance.now())}>
                <Play size={14} aria-hidden="true" /> Play preview
              </button>
              <button type="button" className={button} disabled={Boolean(exporting)} onClick={() => setPlaybackStart(performance.now())}>
                <RotateCcw size={14} aria-hidden="true" /> Replay
              </button>
            </div>
            <label className={label}>
              Preview backdrop
              <select className={field} value={backdrop} onChange={(event) => setBackdrop(event.target.value as Backdrop)}>
                {Object.entries(backdrops).map(([id, option]) => <option key={id} value={id}>{option.name}</option>)}
              </select>
            </label>
          </div>
        </section>

        <div className="min-w-0 space-y-4">
          <section aria-labelledby="lower-third-design" className={`${panel} space-y-3 p-4`}>
            <h2 id="lower-third-design" className="text-sm font-semibold">Design</h2>
            <label className={label}>
              Style preset
              <select className={field} value={preset} onChange={(event) => setPreset(event.target.value as LowerThirdPreset)}>
                {Object.entries(LOWER_THIRD_PRESETS).map(([id, option]) => <option key={id} value={id}>{option.name}</option>)}
              </select>
            </label>
            <label className={label}>
              Primary text
              <input className={field} value={primary} maxLength={80} onChange={(event) => changeText("primary", event.target.value)} />
            </label>
            <label className={label}>
              Secondary text
              <input className={field} value={secondary} maxLength={80} onChange={(event) => changeText("secondary", event.target.value)} />
            </label>
            <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2">
              <label className={label}>
                Corner position
                <select className={field} value={position} onChange={(event) => setPosition(event.target.value as LowerThirdPosition)}>
                  {Object.entries(LOWER_THIRD_POSITIONS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
              </label>
              <label className={label}>
                Accent color
                <input type="color" className={`${field} p-1`} value={accent} onChange={(event) => setAccent(event.target.value)} />
              </label>
            </div>
            <label className={label}>
              Duration · {duration}s
              <input
                type="range"
                min={MIN_LOWER_THIRD_DURATION}
                max={MAX_LOWER_THIRD_DURATION}
                value={duration}
                onChange={(event) => setDuration(Number(event.target.value))}
                className="w-full accent-butter"
              />
            </label>
          </section>

          <section aria-labelledby="lower-third-export" className={`${panel} space-y-3 p-4`}>
            <h2 id="lower-third-export" className="text-sm font-semibold">Export</h2>
            <button type="button" className={primaryButton} disabled={Boolean(exporting)} onClick={() => void exportFile("webm")}>
              <Film size={15} aria-hidden="true" /> {exporting === "webm" ? "Recording WebM…" : "Download animated WebM"}
            </button>
            <button type="button" className={`${button} w-full`} disabled={Boolean(exporting)} onClick={() => void exportFile("png")}>
              <Download size={14} aria-hidden="true" /> Download transparent PNG
            </button>
            <p className="text-xs text-ink-muted">
              {exporting === "webm" ? "Keep this tab visible until recording finishes." : "The PNG captures the overlay at its resting position. Backdrops are for preview only."}
            </p>
            {error && <p role="alert" className="text-xs text-red-500 dark:text-red-400">{error}</p>}
            <p role="status" className="text-xs text-sage empty:sr-only">{notice}</p>
          </section>
        </div>
      </div>
    </div>
  );
}
