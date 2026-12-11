"use client";

import { Download, Film, PanelsTopLeft, Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { loadImageFromFile } from "@/lib/annotator-studio";
import {
  DEFAULT_ENDSCREEN_DURATION,
  ENDSCREEN_ELEMENT_NAMES,
  ENDSCREEN_HEIGHT,
  ENDSCREEN_PRESETS,
  ENDSCREEN_WIDTH,
  MAX_ENDSCREEN_DURATION,
  MIN_ENDSCREEN_DURATION,
  clampEndscreenDuration,
  drawEndscreenFrame,
  exportEndscreenPng,
  exportEndscreenWebm,
  getEndscreenSlots,
  type EndscreenPreset,
  type EndscreenScene,
} from "@/lib/yt-endscreen-template";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

const panel = "min-w-0 rounded-xl border border-hairline bg-surface";
const field = "min-h-9 w-full rounded-md border border-hairline bg-canvas px-2.5 text-sm text-ink focus-visible:outline-2 focus-visible:outline-butter";
const labelClass = "grid gap-1.5 text-xs font-medium text-ink-muted";
const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-hairline bg-canvas px-3 py-2 text-xs font-semibold text-ink hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-50";
const primaryButton = "inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-md bg-butter px-3 py-2 text-xs font-bold text-butter-ink hover:brightness-105 focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-50";

type Asset = "backgroundImage" | "logo";
type ExportFormat = "slate" | "overlay" | "webm";

const assetLabels = { backgroundImage: "Background image", logo: "Logo" };
const colorFields = { backgroundStart: "Gradient start", backgroundEnd: "Gradient end", accent: "Accent" };

const filenames: Record<ExportFormat, string> = {
  slate: "youtube-end-screen.png",
  overlay: "youtube-end-screen-overlay.png",
  webm: "youtube-end-screen.webm",
};

export function YtEndscreenTemplateToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const previewTime = useRef(0);
  const activeExport = useRef<AbortController | null>(null);
  const imageRequests = useRef<Partial<Record<Asset, File>>>({});

  const [preset, setPreset] = useState<EndscreenPreset>("two-videos");
  const [secondary, setSecondary] = useState<"channel" | "link">("channel");
  const [headline, setHeadline] = useState("Watch Next");
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [colors, setColors] = useState({ backgroundStart: "#261d45", backgroundEnd: "#101827", accent: "#e6c475" });
  const [assets, setAssets] = useState<Partial<Record<Asset, HTMLImageElement>>>({});
  const [pendingAssets, setPendingAssets] = useState<Partial<Record<Asset, boolean>>>({});
  const [duration, setDuration] = useState(DEFAULT_ENDSCREEN_DURATION);
  const [guides, setGuides] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const slots = getEndscreenSlots(preset, secondary);
  const labelKeys = slots.map((slot, index) => `${preset}-${slot.kind}-${index}`);
  const scene: EndscreenScene = {
    slots,
    labels: slots.map((slot, index) => labels[labelKeys[index]] ?? slot.label),
    headline,
    duration,
    ...colors,
    ...assets,
  };

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    drawEndscreenFrame(ctx, scene, previewTime.current, { guides });
    if (!playing) return;

    let previousTime: number | undefined;
    const tick = (now: number) => {
      previewTime.current = Math.min(duration, previewTime.current + (now - (previousTime ?? now)) / 1000);
      previousTime = now;
      drawEndscreenFrame(ctx, scene, previewTime.current, { guides });
      if (previewTime.current >= duration) setPlaying(false);
      else frame = requestAnimationFrame(tick);
    };
    let frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  });

  useEffect(() => () => activeExport.current?.abort(), []);

  function restartPreview() {
    previewTime.current = 0;
    const ctx = canvasRef.current?.getContext("2d");
    if (ctx) drawEndscreenFrame(ctx, scene, 0, { guides });
    setPlaying(true);
  }

  function togglePlayback() {
    if (!playing && previewTime.current >= duration) previewTime.current = 0;
    setPlaying(!playing);
  }

  async function changeAsset(asset: Asset, file?: File) {
    setError("");
    imageRequests.current[asset] = file;
    setPendingAssets((current) => ({ ...current, [asset]: Boolean(file) }));
    if (!file) {
      setAssets((current) => ({ ...current, [asset]: undefined }));
      return;
    }

    try {
      const image = await loadImageFromFile(file);
      if (imageRequests.current[asset] === file) {
        setAssets((current) => ({ ...current, [asset]: image }));
      }
    } catch {
      if (imageRequests.current[asset] === file) {
        setError(`Could not open ${assetLabels[asset].toLowerCase()}. Choose a supported image file.`);
      }
    } finally {
      if (imageRequests.current[asset] === file) {
        setPendingAssets((current) => ({ ...current, [asset]: false }));
      }
    }
  }

  useIncomingPayload(incomingPayload, ({ kind, file }) => {
    if (kind === "image" && file) void changeAsset("backgroundImage", file);
  });

  async function exportFile(format: ExportFormat) {
    if (activeExport.current || Object.values(pendingAssets).some(Boolean)) return;
    const controller = new AbortController();
    activeExport.current = controller;
    setError("");
    setNotice("");
    setPlaying(false);
    setExporting(format);

    try {
      const blob = format === "webm"
        ? await exportEndscreenWebm(scene, controller.signal)
        : await exportEndscreenPng(scene, format === "overlay");
      controller.signal.throwIfAborted();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filenames[format];
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(`Download started for ${filenames[format]}.`);
      onRunComplete?.();
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Could not export the end screen.");
    } finally {
      activeExport.current = null;
      if (!controller.signal.aborted) setExporting(null);
    }
  }

  const exportDisabled = Boolean(exporting) || Object.values(pendingAssets).some(Boolean);

  return (
    <div className="mx-auto w-full max-w-[1320px] px-4 py-6 text-ink sm:px-7 lg:py-8">
      <header className="mb-6 flex items-start gap-3 border-b border-hairline pb-5">
        <span className="rounded-lg bg-butter p-2.5 text-butter-ink"><PanelsTopLeft size={21} aria-hidden="true" /></span>
        <div>
          <h1 className="text-2xl font-bold tracking-display">YouTube End-Screen &amp; Subscribe Card Studio</h1>
          <p className="mt-1 text-sm text-ink-muted">Design a branded outro and line up your YouTube Studio elements.</p>
        </div>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-labelledby="endscreen-preview" className={`${panel} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <h2 id="endscreen-preview" className="text-sm font-semibold">Live preview</h2>
            <span className="font-mono text-xs text-ink-muted">16:9 · 1920 × 1080</span>
          </div>
          <div className="border-y border-hairline bg-canvas bg-dot-grid p-3 sm:p-5">
            <canvas
              ref={canvasRef}
              width={ENDSCREEN_WIDTH}
              height={ENDSCREEN_HEIGHT}
              aria-label="YouTube outro preview"
              className="block aspect-video w-full rounded-md border border-hairline bg-surface shadow-sm"
            />
          </div>
          <div className="space-y-3 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={button} disabled={Boolean(exporting)} onClick={togglePlayback}>
                {playing ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
                {playing ? "Pause" : "Play preview"}
              </button>
              <button type="button" className={button} disabled={Boolean(exporting)} onClick={restartPreview}>
                <RotateCcw size={14} aria-hidden="true" /> Restart
              </button>
              <label className="ml-auto flex min-h-9 items-center gap-2 text-xs font-medium text-ink-muted">
                <input type="checkbox" checked={guides} onChange={(event) => setGuides(event.target.checked)} className="accent-butter" />
                Show safe-zone guides
              </label>
            </div>
            {guides && (
              <>
                <p className="text-xs text-ink-muted">Measured 1080p placement guides. Add the clickable elements in YouTube Studio using these top-left coordinates.</p>
                <ul aria-label="Element placement" className="grid gap-2 sm:grid-cols-3">
                  {slots.map((slot, index) => (
                    <li key={labelKeys[index]} className="rounded-md border border-hairline bg-canvas px-2.5 py-2">
                      <span className="block text-xs font-semibold">{scene.labels[index] || ENDSCREEN_ELEMENT_NAMES[slot.kind]}</span>
                      <span className="block font-mono text-[11px] text-ink-muted">{ENDSCREEN_ELEMENT_NAMES[slot.kind]} · {slot.width} × {slot.height}</span>
                      <span className="block font-mono text-[11px] text-ink-muted">X {slot.x} · Y {slot.y}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </section>

        <div className="min-w-0 space-y-4">
          <section aria-labelledby="endscreen-design" className={`${panel} space-y-3 p-4`}>
            <h2 id="endscreen-design" className="text-sm font-semibold">Design</h2>
            <label className={labelClass}>
              Layout
              <select className={field} value={preset} onChange={(event) => setPreset(event.target.value as EndscreenPreset)}>
                {Object.entries(ENDSCREEN_PRESETS).map(([id, layout]) => <option key={id} value={id}>{layout.name}</option>)}
              </select>
            </label>
            {preset === "clean-split" && (
              <label className={labelClass}>
                Secondary element
                <select className={field} value={secondary} onChange={(event) => setSecondary(event.target.value === "link" ? "link" : "channel")}>
                  <option value="channel">Channel</option>
                  <option value="link">Link</option>
                </select>
              </label>
            )}
            <label className={labelClass}>
              Headline
              <input className={field} value={headline} onChange={(event) => setHeadline(event.target.value)} maxLength={80} />
            </label>
            <fieldset className="space-y-2">
              <legend className="mb-2 text-xs font-semibold text-ink">Callout labels</legend>
              {slots.map((slot, index) => (
                <label key={labelKeys[index]} className="grid grid-cols-[5rem_minmax(0,1fr)] items-center gap-2 text-xs text-ink-muted">
                  {ENDSCREEN_ELEMENT_NAMES[slot.kind]}{preset === "two-videos" && slot.kind === "video" ? (index === 0 ? " (left)" : " (right)") : ""}
                  <input
                    className={field}
                    value={scene.labels[index]}
                    maxLength={36}
                    onChange={(event) => setLabels({ ...labels, [labelKeys[index]]: event.target.value })}
                  />
                </label>
              ))}
            </fieldset>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(colorFields) as (keyof typeof colorFields)[]).map((key) => (
                <label key={key} className={labelClass}>
                  {colorFields[key]}
                  <input type="color" className={`${field} p-1`} value={colors[key]} onChange={(event) => setColors({ ...colors, [key]: event.target.value })} />
                </label>
              ))}
            </div>
            {(Object.keys(assetLabels) as Asset[]).map((asset) => (
              <div key={asset} className="flex items-end gap-2">
                <label className={`${labelClass} min-w-0 flex-1`}>
                  <span>
                    {assetLabels[asset]}
                    {pendingAssets[asset] ? " · Loading…" : assets[asset] ? " · Ready" : ""}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="min-w-0 rounded-md border border-hairline bg-canvas p-1 text-xs text-ink focus-visible:outline-2 focus-visible:outline-butter file:mr-2 file:rounded file:border-0 file:bg-surface file:px-2 file:py-1"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) void changeAsset(asset, file);
                      event.target.value = "";
                    }}
                  />
                </label>
                {(assets[asset] || pendingAssets[asset]) && (
                  <button type="button" className={button} aria-label={`Remove ${assetLabels[asset].toLowerCase()}`} onClick={() => void changeAsset(asset)}>
                    Remove
                  </button>
                )}
              </div>
            ))}
          </section>

          <section aria-labelledby="endscreen-export" className={`${panel} space-y-3 p-4`}>
            <h2 id="endscreen-export" className="text-sm font-semibold">Export</h2>
            <label className={labelClass}>
              Outro duration · {duration}s
              <input
                type="range"
                min={MIN_ENDSCREEN_DURATION}
                max={MAX_ENDSCREEN_DURATION}
                value={duration}
                onChange={(event) => {
                  const seconds = clampEndscreenDuration(Number(event.target.value));
                  previewTime.current = Math.min(previewTime.current, seconds);
                  setDuration(seconds);
                }}
                className="w-full accent-butter"
              />
            </label>
            <button type="button" className={primaryButton} disabled={exportDisabled} onClick={() => void exportFile("webm")}>
              <Film size={15} aria-hidden="true" /> {exporting === "webm" ? "Recording WebM…" : "Download animated WebM"}
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className={button} disabled={exportDisabled} onClick={() => void exportFile("slate")}>
                <Download size={14} aria-hidden="true" /> PNG slate
              </button>
              <button type="button" className={button} disabled={exportDisabled} onClick={() => void exportFile("overlay")}>
                <Download size={14} aria-hidden="true" /> Transparent PNG
              </button>
            </div>
            <p className="text-xs text-ink-muted">
              {exporting === "webm"
                ? `Keep this tab visible for the ${duration}-second recording.`
                : "Exports are 1080p. The transparent PNG keeps your logo, text and accents over footage."}
            </p>
            {error && <p role="alert" className="text-xs text-red-500 dark:text-red-400">{error}</p>}
            <p role="status" className="text-xs text-sage empty:sr-only">{notice}</p>
          </section>
        </div>
      </div>
    </div>
  );
}
