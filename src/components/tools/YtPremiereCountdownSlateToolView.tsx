"use client";

import { Download, Film, Pause, Play, RotateCcw, Timer } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { loadImageFromFile } from "@/lib/annotator-studio";
import { endscreenWebmMimeType } from "@/lib/yt-endscreen-template";
import {
  DEFAULT_CHAT_PROMPT,
  DEFAULT_PREMIERE_DURATION,
  PREMIERE_DURATIONS,
  PREMIERE_HEIGHT,
  PREMIERE_THEMES,
  PREMIERE_WIDTH,
  drawPremiereSlate,
  type PremiereSlate,
  type PremiereTheme,
} from "@/lib/yt-premiere-countdown-slate";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

const panel = "min-w-0 rounded-xl border border-hairline bg-surface";
const field = "min-h-9 w-full rounded-md border border-hairline bg-canvas px-2.5 text-sm text-ink focus-visible:outline-2 focus-visible:outline-butter";
const label = "grid gap-1.5 text-xs font-medium text-ink-muted";
const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-hairline bg-canvas px-3 py-2 text-xs font-semibold text-ink hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-50";
const primaryButton = "inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-md bg-butter px-3 py-2 text-xs font-bold text-butter-ink hover:brightness-105 focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-50";

const textFields = [
  { key: "title", label: "Episode title", maxLength: 100 },
  { key: "subtitle", label: "Subtitle / guest", maxLength: 80 },
  { key: "hostHandle", label: "Host handle", maxLength: 48 },
  { key: "chatPrompt", label: "Live-chat prompt", maxLength: 100 },
] as const;
const assetFields = [
  { key: "backgroundImage", label: "Background photo" },
  { key: "logo", label: "Logo" },
] as const;
type Asset = (typeof assetFields)[number]["key"];
type Format = "png" | "webm";

function encodePng(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("The browser could not encode the PNG."));
    }, "image/png");
  });
}

async function recordWebm(ctx: CanvasRenderingContext2D, slate: PremiereSlate, signal: AbortSignal) {
  const mimeType = endscreenWebmMimeType();
  if (!mimeType) throw new Error("WebM recording is unavailable in this browser.");
  if (document.hidden) throw new Error("Keep this tab visible while recording.");
  signal.throwIfAborted();

  const frameRate = 30;
  const stream = ctx.canvas.captureStream(frameRate);
  let frame = 0;
  let cleanup: (() => void) | undefined;
  try {
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 8_000_000 });
    return await new Promise<Blob>((resolve, reject) => {
      const chunks: Blob[] = [];
      const abort = () => reject(signal.reason);
      const checkVisibility = () => {
        if (document.hidden) reject(new Error("The tab was hidden during recording. Keep it visible and try again."));
      };
      signal.addEventListener("abort", abort, { once: true });
      document.addEventListener("visibilitychange", checkVisibility);
      cleanup = () => {
        signal.removeEventListener("abort", abort);
        document.removeEventListener("visibilitychange", checkVisibility);
        recorder.ondataavailable = recorder.onerror = recorder.onstop = null;
        if (recorder.state !== "inactive") recorder.stop();
      };

      let finished = false;
      recorder.ondataavailable = ({ data }) => {
        if (data.size) chunks.push(data);
      };
      recorder.onerror = () => reject(new Error("The browser could not record the WebM."));
      recorder.onstop = () => {
        if (finished && chunks.length) resolve(new Blob(chunks, { type: "video/webm" }));
        else reject(new Error("The browser stopped before the countdown could be recorded."));
      };

      recorder.start(1000);
      let start: number | undefined;
      let finalFrameAt: number | undefined;
      function tick(now: number) {
        start ??= now;
        const elapsed = (now - start) / 1000;
        try {
          drawPremiereSlate(ctx, slate, elapsed);
          if (elapsed >= slate.duration) finalFrameAt ??= now;
          // Leave one capture interval for the final 00:00 frame.
          if (finalFrameAt !== undefined && now - finalFrameAt >= 1000 / frameRate) {
            finished = true;
            recorder.stop();
          } else {
            frame = requestAnimationFrame(tick);
          }
        } catch (error) {
          reject(error);
        }
      }
      frame = requestAnimationFrame(tick);
    });
  } finally {
    cancelAnimationFrame(frame);
    try {
      cleanup?.();
    } finally {
      for (const track of stream.getTracks()) track.stop();
    }
  }
}

export function YtPremiereCountdownSlateToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const elapsed = useRef(0);
  const playbackStart = useRef(0);
  const activeExport = useRef<AbortController | null>(null);
  const [slate, setSlate] = useState<PremiereSlate>({
    title: "The Creator's Cut",
    subtitle: "",
    hostHandle: "",
    chatPrompt: DEFAULT_CHAT_PROMPT,
    duration: DEFAULT_PREMIERE_DURATION,
    theme: "studio-noir",
  });
  const [pendingAssets, setPendingAssets] = useState<Partial<Record<Asset, boolean>>>({});
  const [playing, setPlaying] = useState(false);
  const [exporting, setExporting] = useState<Format | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    drawPremiereSlate(ctx, slate, elapsed.current);
    if (!playing) return;

    playbackStart.current = performance.now() - elapsed.current * 1000;
    const tick = (now: number) => {
      elapsed.current = Math.min(slate.duration, Math.max(0, (now - playbackStart.current) / 1000));
      drawPremiereSlate(ctx, slate, elapsed.current);
      if (elapsed.current >= slate.duration) setPlaying(false);
      else frame = requestAnimationFrame(tick);
    };
    let frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, slate]);

  useEffect(() => () => activeExport.current?.abort(), []);

  function restartPreview() {
    elapsed.current = 0;
    playbackStart.current = performance.now();
    setPlaying(true);
  }

  async function changeAsset(asset: (typeof assetFields)[number], file: File) {
    setError("");
    setPendingAssets((current) => ({ ...current, [asset.key]: true }));
    try {
      const image = await loadImageFromFile(file);
      setSlate((current) => ({ ...current, [asset.key]: image }));
    } catch {
      setError(`Could not open the ${asset.label.toLowerCase()}. Choose a supported image file.`);
    } finally {
      setPendingAssets((current) => ({ ...current, [asset.key]: false }));
    }
  }

  const pending = Object.values(pendingAssets).some(Boolean);

  useIncomingPayload(incomingPayload, ({ kind, file }) => {
    if (kind === "image" && file) void changeAsset(assetFields[0], file);
  });

  async function exportFile(format: Format) {
    if (activeExport.current || pending) return;
    const controller = new AbortController();
    activeExport.current = controller;
    setPlaying(false);
    setExporting(format);
    setError("");
    setNotice("");

    try {
      const canvas = document.createElement("canvas");
      canvas.width = PREMIERE_WIDTH;
      canvas.height = PREMIERE_HEIGHT;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("The browser could not create a 2D canvas.");
      drawPremiereSlate(ctx, slate);
      const blob = format === "png" ? await encodePng(canvas) : await recordWebm(ctx, slate, controller.signal);
      controller.signal.throwIfAborted();

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `youtube-premiere-${format === "png" ? "slate" : "countdown"}.${format}`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(`Download started for ${link.download}.`);
      onRunComplete?.();
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Could not export the premiere slate.");
    } finally {
      activeExport.current = null;
      if (!controller.signal.aborted) setExporting(null);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1320px] px-4 py-6 text-ink sm:px-7 lg:py-8">
      <header className="mb-6 flex items-start gap-3 border-b border-hairline pb-5">
        <span className="rounded-lg bg-butter p-2.5 text-butter-ink"><Timer size={21} aria-hidden="true" /></span>
        <div>
          <h1 className="text-2xl font-bold tracking-display">YouTube Premiere Countdown &amp; Live-Chat Waiting Slate</h1>
          <p className="mt-1 text-sm text-ink-muted">Create a branded countdown and give viewers a prompt to break the ice in chat.</p>
        </div>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-labelledby="premiere-preview" className={`${panel} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <h2 id="premiere-preview" className="text-sm font-semibold">Live preview</h2>
            <span className="font-mono text-xs text-ink-muted">16:9 · 1920 × 1080</span>
          </div>
          <div className="border-y border-hairline bg-canvas bg-dot-grid p-3 sm:p-5">
            <canvas
              ref={canvasRef}
              width={PREMIERE_WIDTH}
              height={PREMIERE_HEIGHT}
              aria-label="Premiere countdown slate preview"
              className="block aspect-video w-full rounded-md border border-hairline bg-surface shadow-sm"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 px-4 py-3">
            <button
              type="button"
              className={button}
              disabled={Boolean(exporting)}
              onClick={() => {
                if (!playing && elapsed.current >= slate.duration) elapsed.current = 0;
                setPlaying(!playing);
              }}
            >
              {playing ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
              {playing ? "Pause" : "Play preview"}
            </button>
            <button type="button" className={button} disabled={Boolean(exporting)} onClick={restartPreview}>
              <RotateCcw size={14} aria-hidden="true" /> Restart
            </button>
          </div>
        </section>

        <div className="min-w-0 space-y-4">
          <section aria-labelledby="premiere-design" className={`${panel} p-4`}>
            <h2 id="premiere-design" className="mb-3 text-sm font-semibold">Design</h2>
            <fieldset aria-labelledby="premiere-design" disabled={Boolean(exporting)} className="space-y-3 disabled:opacity-60">
              {textFields.map((item) => (
                <label key={item.key} className={label}>
                  {item.label}
                  <input
                    className={field}
                    value={slate[item.key]}
                    maxLength={item.maxLength}
                    onChange={(event) => {
                      const value = event.target.value;
                      setSlate((current) => ({ ...current, [item.key]: value }));
                    }}
                  />
                </label>
              ))}
              <label className={label}>
                Countdown duration
                <select
                  className={field}
                  value={slate.duration}
                  onChange={(event) => {
                    const duration = Number(event.target.value);
                    elapsed.current = 0;
                    setPlaying(false);
                    setSlate((current) => ({ ...current, duration }));
                  }}
                >
                  {PREMIERE_DURATIONS.map((duration) => <option key={duration} value={duration}>{duration} seconds</option>)}
                </select>
              </label>
              <label className={label}>
                Theme
                <select
                  className={field}
                  value={slate.theme}
                  onChange={(event) => {
                    const theme = event.target.value as PremiereTheme;
                    setSlate((current) => ({ ...current, theme }));
                  }}
                >
                  {Object.entries(PREMIERE_THEMES).map(([key, theme]) => <option key={key} value={key}>{theme.name}</option>)}
                </select>
              </label>
              {assetFields.map((asset) => (
                <div key={asset.key} className="flex items-end gap-2">
                  <label className={`${label} min-w-0 flex-1`}>
                    <span>{asset.label}{pendingAssets[asset.key] ? " · Loading…" : slate[asset.key] ? " · Ready" : ""}</span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={pendingAssets[asset.key]}
                      className="min-w-0 rounded-md border border-hairline bg-canvas p-1 text-xs text-ink focus-visible:outline-2 focus-visible:outline-butter file:mr-2 file:rounded file:border-0 file:bg-surface file:px-2 file:py-1"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) void changeAsset(asset, file);
                        event.target.value = "";
                      }}
                    />
                  </label>
                  {slate[asset.key] && (
                    <button
                      type="button"
                      className={button}
                      disabled={pendingAssets[asset.key]}
                      aria-label={`Remove ${asset.label.toLowerCase()}`}
                      onClick={() => setSlate((current) => ({ ...current, [asset.key]: undefined }))}
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
            </fieldset>
          </section>

          <section aria-labelledby="premiere-export" className={`${panel} space-y-3 p-4`}>
            <h2 id="premiere-export" className="text-sm font-semibold">Export</h2>
            <button type="button" className={primaryButton} disabled={Boolean(exporting) || pending} onClick={() => void exportFile("webm")}>
              <Film size={15} aria-hidden="true" /> {exporting === "webm" ? "Recording WebM…" : "Download animated WebM"}
            </button>
            <button type="button" className={`${button} w-full`} disabled={Boolean(exporting) || pending} onClick={() => void exportFile("png")}>
              <Download size={14} aria-hidden="true" /> Download PNG slate
            </button>
            <p className="text-xs text-ink-muted">
              {exporting === "webm"
                ? `Keep this tab visible for the ${slate.duration}-second recording.`
                : "The PNG captures the opening frame. The WebM records the full countdown."}
            </p>
            {error && <p role="alert" className="text-xs text-red-500 dark:text-red-400">{error}</p>}
            <p role="status" className="text-xs text-sage empty:sr-only">{notice}</p>
          </section>
        </div>
      </div>
    </div>
  );
}
