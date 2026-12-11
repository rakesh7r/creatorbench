"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CircleAlert, Download, Film, Grid3X3, Upload } from "lucide-react";
import {
  clampTextOffset, COVER_PRESETS, drawGridCrop, gridCrop, isTextGridSafe,
  REEL_HEIGHT, REEL_WIDTH, renderReelCover,
  type CoverBackdrop, type CoverDesign, type CoverPreset, type GridRatio,
} from "@/lib/ig-reel-cover-studio";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

const panel = "min-w-0 rounded-2xl border border-hairline bg-surface p-4 sm:p-5";
const field = "w-full min-w-0 rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-butter";
const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-hairline-strong px-3 py-2 text-xs font-semibold hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";
const primary = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg bg-butter px-3 py-2 text-xs font-semibold text-butter-ink hover:bg-butter-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";
const range = "w-full accent-butter focus-visible:outline-2 focus-visible:outline-butter";
const ratios = ["3:4", "1:1"] as const;
const initialPreset = "Bold Center Pill";
const profileTiles = ["bg-stone-500/35", "bg-rose-900/30", "bg-amber-800/35", "bg-teal-800/30", "bg-indigo-900/35"];

export function IgReelCoverStudioToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}) {
  const [preset, setPreset] = useState<CoverPreset>(initialPreset);
  const [design, setDesign] = useState<CoverDesign>({
    ...COVER_PRESETS[initialPreset],
    headline: "Make your next Reel count",
    kicker: "CREATOR NOTES",
    offset: 0,
  });
  const [source, setSource] = useState<{ url: string; name: string; video: boolean } | null>(null);
  const [backdrop, setBackdrop] = useState<CoverBackdrop | null>(null);
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [frameReady, setFrameReady] = useState(false);
  const [ratio, setRatio] = useState<GridRatio>("3:4");
  const [guides, setGuides] = useState({ "3:4": true, "1:1": true });
  const [bounds, setBounds] = useState<ReturnType<typeof renderReelCover>>(null);
  const [format, setFormat] = useState<"png" | "jpg">("png");
  const [exporting, setExporting] = useState(false);
  const [status, setStatus] = useState("");
  const pickerRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const fullRef = useRef<HTMLCanvasElement>(null);
  const gridRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!source) return;
    let image: HTMLImageElement | undefined;
    if (!source.video) {
      image = new Image();
      image.onload = () => {
        if (image) {
          setBackdrop({ image, width: image.naturalWidth, height: image.naturalHeight });
          setStatus("Still image loaded.");
        }
      };
      image.onerror = () => setStatus("This still image could not be decoded.");
      image.src = source.url;
    }
    return () => {
      if (image) image.onload = image.onerror = null;
      URL.revokeObjectURL(source.url);
    };
  }, [source]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const cover = fullRef.current;
      const full = cover?.getContext("2d");
      const grid = gridRef.current?.getContext("2d");
      if (!cover || !full || !grid) return;
      setBounds(renderReelCover(full, design, backdrop));
      drawGridCrop(grid, cover, ratio);
    });
    return () => cancelAnimationFrame(frame);
  }, [backdrop, design, ratio]);

  function updateDesign(patch: Partial<CoverDesign>) {
    setDesign((current) => ({ ...current, ...patch }));
  }

  function loadBackdrop(file: File | null) {
    setBackdrop(null);
    setDuration(0);
    setTime(0);
    setFrameReady(false);
    setStatus("");
    if (!file) {
      setSource(null);
      return;
    }
    const video = file.type.startsWith("video/") || /\.(mp4|m4v|mov|webm|ogv|avi|mkv)$/i.test(file.name);
    setSource({ url: URL.createObjectURL(file), name: file.name, video });
  }

  useIncomingPayload(incomingPayload, ({ kind, file }) => {
    if ((kind === "video" || kind === "image") && file) loadBackdrop(file);
  });

  function captureFrame() {
    const video = videoRef.current;
    if (!video || video.seeking || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth) return;
    const frame = document.createElement("canvas");
    frame.width = video.videoWidth;
    frame.height = video.videoHeight;
    const ctx = frame.getContext("2d");
    if (!ctx) {
      setStatus("Could not create a frame canvas.");
      return;
    }
    try {
      ctx.drawImage(video, 0, 0);
      setBackdrop({ image: frame, width: frame.width, height: frame.height });
      setStatus(`Captured frame at ${video.currentTime.toFixed(2)} s.`);
    } catch {
      setStatus("Could not capture this video frame.");
    }
  }

  async function downloadCover(crop: boolean) {
    setExporting(true);
    setStatus("");
    try {
      const cover = document.createElement("canvas");
      cover.width = REEL_WIDTH;
      cover.height = REEL_HEIGHT;
      const full = cover.getContext("2d");
      if (!full) throw new Error("Canvas unavailable");
      renderReelCover(full, design, backdrop);

      let output = cover;
      if (crop) {
        output = document.createElement("canvas");
        const { width, height } = gridCrop("3:4");
        output.width = width;
        output.height = height;
        const grid = output.getContext("2d");
        if (!grid) throw new Error("Canvas unavailable");
        drawGridCrop(grid, cover, "3:4");
      }
      const blob = await new Promise<Blob | null>((resolve) => {
        output.toBlob(resolve, format === "png" ? "image/png" : "image/jpeg", 0.95);
      });
      if (!blob) throw new Error("Encoding failed");
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `reel-cover-${output.width}x${output.height}.${format}`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus(`Downloaded ${output.width}×${output.height} cover.`);
    } catch {
      setStatus("Could not export the cover. Try downloading again.");
      return;
    } finally {
      setExporting(false);
    }
    onRunComplete?.();
  }

  const crop = gridCrop(ratio);
  const unsafe = bounds ? ratios.filter((value) => !isTextGridSafe(bounds, value)) : [];
  const safeOffset = bounds ? clampTextOffset(design.offset, bounds, ratio) : design.offset;
  const exportDisabled = exporting || Boolean(source && !backdrop);

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 text-ink sm:px-6 lg:px-8">
      <header className="flex items-start gap-3">
        <div className="rounded-xl border border-hairline bg-surface p-2.5 text-butter">
          <Film size={22} aria-hidden="true" />
        </div>
        <div>
          <h1 className="tracking-display text-xl font-semibold sm:text-2xl">Reels &amp; TikTok Cover Studio</h1>
          <p className="mt-1 text-sm text-ink-muted">Grab a local frame and check how the cover crops on your profile grid.</p>
        </div>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(270px,0.85fr)_minmax(0,1.65fr)]">
        <div className="order-2 space-y-4 lg:order-1">
          <section className={panel}>
            <h2 className="mb-3 font-semibold">Backdrop</h2>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={button} onClick={() => pickerRef.current?.click()}>
                <Upload size={14} aria-hidden="true" /> {source ? "Replace media" : "Open video or image"}
              </button>
              {source && <button type="button" className={button} onClick={() => loadBackdrop(null)}>Use gradient</button>}
              <input ref={pickerRef} type="file" accept="video/*,image/*" aria-label="Open video or image" hidden
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) loadBackdrop(file);
                  event.target.value = "";
                }} />
            </div>
            {source && <p className="mt-2 truncate text-xs text-ink-muted" title={source.name}>{source.name}</p>}
            {source?.video && (
              <div className="mt-3 space-y-2">
                <video key={source.url} ref={videoRef} src={source.url} aria-label="Video frame source"
                  muted playsInline preload="auto" className="h-44 w-full rounded-lg bg-black object-contain"
                  onDurationChange={(event) => {
                    const value = event.currentTarget.duration;
                    setDuration(Number.isFinite(value) ? value : 0);
                  }}
                  onLoadedData={(event) => setFrameReady(!event.currentTarget.seeking)}
                  onSeeking={() => setFrameReady(false)}
                  onSeeked={(event) => {
                    setTime(event.currentTarget.currentTime);
                    setFrameReady(event.currentTarget.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA);
                  }}
                  onError={() => {
                    setFrameReady(false);
                    setDuration(0);
                    setStatus("This video could not be decoded. Try a browser-compatible MP4 or WebM.");
                  }} />
                <label className="block text-xs font-medium">
                  <span className="flex justify-between gap-2">
                    Scrub video
                    <span className="font-mono text-ink-muted">{time.toFixed(2)} / {duration.toFixed(2)} s</span>
                  </span>
                  <input type="range" className={range} min={0} max={duration} step="any" value={time} disabled={!duration}
                    onChange={(event) => {
                      const video = videoRef.current;
                      const seconds = Number(event.target.value);
                      if (!video || video.currentTime === seconds) return;
                      setFrameReady(false);
                      setTime(seconds);
                      video.currentTime = seconds;
                    }} />
                </label>
                <button type="button" className={button} onClick={captureFrame} disabled={!frameReady}>
                  <Camera size={14} aria-hidden="true" /> Grab frame
                </button>
              </div>
            )}
          </section>

          <section className={`${panel} space-y-3`}>
            <h2 className="font-semibold">Typography</h2>
            <label className="block space-y-1 text-xs font-medium">
              Layout preset
              <select className={field} value={preset} onChange={(event) => {
                const next = event.target.value as CoverPreset;
                setPreset(next);
                updateDesign({ ...COVER_PRESETS[next], offset: 0 });
              }}>
                {Object.keys(COVER_PRESETS).map((name) => <option key={name}>{name}</option>)}
              </select>
            </label>
            <label className="block space-y-1 text-xs font-medium">
              Headline
              <textarea className={field} rows={2} maxLength={200} value={design.headline}
                onChange={(event) => updateDesign({ headline: event.target.value })} />
            </label>
            <label className="block space-y-1 text-xs font-medium">
              Kicker or series tag
              <input className={field} maxLength={64} value={design.kicker}
                onChange={(event) => updateDesign({ kicker: event.target.value })} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs font-medium">
                Pill highlight
                <select className={field} value={design.pill}
                  onChange={(event) => updateDesign({ pill: event.target.value as CoverDesign["pill"] })}>
                  <option value="none">None</option>
                  <option value="light">Butter</option>
                  <option value="dark">Ink</option>
                </select>
              </label>
              <label className="block space-y-1 text-xs font-medium">
                Font weight
                <select className={field} value={design.weight}
                  onChange={(event) => updateDesign({ weight: Number(event.target.value) })}>
                  <option value={400}>Regular</option>
                  <option value={700}>Bold</option>
                  <option value={800}>Extra bold</option>
                  <option value={900}>Black</option>
                </select>
              </label>
            </div>
            {([
              { key: "fontSize", label: "Font size", min: 36, max: 180, unit: " px" },
              { key: "scrim", label: "Scrim intensity", min: 0, max: 100, unit: "%" },
              { key: "offset", label: "Vertical offset", min: -960, max: 960, unit: " px" },
            ] as const).map(({ key, label, min, max, unit }) => (
              <label key={key} className="block text-xs font-medium">
                <span className="flex justify-between gap-2">
                  {label}
                  <span className="font-mono text-ink-muted">{Math.round(design[key])}{unit}</span>
                </span>
                <input type="range" className={range} min={min} max={max} step={key === "offset" ? "any" : 1} value={design[key]}
                  onChange={(event) => updateDesign({ [key]: Math.round(Number(event.target.value)) })} />
              </label>
            ))}
            <button type="button" className={button} disabled={Math.abs(safeOffset - design.offset) < 0.000001}
              onClick={() => updateDesign({ offset: safeOffset })}>
              Move text into {ratio} safe area
            </button>
          </section>
        </div>

        <section className={`order-1 space-y-4 lg:order-2 ${panel}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Cover preview</h2>
            {unsafe.length > 0 && (
              <span role="status" className="inline-flex items-center gap-1.5 rounded-full border border-butter/40 bg-butter/10 px-2.5 py-1 text-xs font-medium text-ink">
                <CircleAlert size={14} aria-hidden="true" /> Outside {unsafe.join(" and ")} text-safe area
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 items-start gap-3 rounded-xl border border-hairline bg-canvas p-2.5 sm:gap-5 sm:p-4">
            <figure className="min-w-0 space-y-2">
              <figcaption className="text-xs font-semibold sm:text-sm">Reels Tab <span className="text-ink-muted">9:16</span></figcaption>
              <div className="relative mx-auto w-full max-w-[205px] overflow-hidden rounded-lg bg-black">
                <canvas ref={fullRef} width={REEL_WIDTH} height={REEL_HEIGHT} role="img" aria-label="Full 9:16 cover preview" className="block h-auto w-full" />
                {ratios.map((value) => {
                  const guide = gridCrop(value);
                  return guides[value] && (
                    <div key={value} aria-hidden="true"
                      className={`pointer-events-none absolute inset-x-0 border-y border-dashed ${value === "3:4" ? "border-amber-200" : "border-cyan-200"}`}
                      style={{ top: `${guide.y / REEL_HEIGHT * 100}%`, height: `${guide.height / REEL_HEIGHT * 100}%` }} />
                  );
                })}
              </div>
              <fieldset className="flex flex-wrap justify-center gap-x-3 gap-y-1">
                <legend className="sr-only">Crop guides</legend>
                {ratios.map((value) => (
                  <label key={value} className="flex items-center gap-1 text-xs text-ink-muted">
                    <input type="checkbox" className="accent-butter" checked={guides[value]}
                      onChange={(event) => setGuides({ ...guides, [value]: event.target.checked })} />
                    <span aria-hidden="true" className={`w-2.5 border-t border-dashed ${value === "3:4" ? "border-amber-400" : "border-cyan-400"}`} />
                    {value} guide
                  </label>
                ))}
              </fieldset>
            </figure>
            <figure className="min-w-0 space-y-2">
              <figcaption className="text-xs font-semibold sm:text-sm">Instagram Profile Grid</figcaption>
              <div className="overflow-hidden rounded-lg border border-hairline bg-surface">
                <div className="flex items-center justify-between gap-2 border-b border-hairline px-2 py-1.5">
                  <Grid3X3 size={14} className="shrink-0 text-ink-muted" aria-hidden="true" />
                  <div role="group" aria-label="Profile crop ratio" className="flex gap-0.5 rounded-md bg-canvas p-0.5">
                    {ratios.map((value) => (
                      <button type="button" key={value} aria-pressed={ratio === value} onClick={() => setRatio(value)}
                        className={`rounded px-1.5 py-0.5 text-xs font-semibold ${ratio === value ? "bg-butter text-butter-ink" : "text-ink-muted hover:text-ink"}`}>
                        {value}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-[repeat(3,minmax(74px,1fr))] gap-0.5 bg-canvas p-0.5">
                  <canvas ref={gridRef} width={crop.width} height={crop.height} role="img"
                    aria-label={`Centered ${ratio} cover in the profile grid`} className="block h-auto w-full" />
                  {profileTiles.map((color) => (
                    <div key={color} aria-hidden="true" className={color} style={{ aspectRatio: crop.width / crop.height }} />
                  ))}
                </div>
              </div>
              <p className="text-center font-mono text-xs text-ink-muted">{crop.width}×{crop.height}</p>
            </figure>
          </div>

          <div className="flex flex-wrap items-end gap-2 border-t border-hairline pt-4">
            <label className="block space-y-1 text-xs font-medium">
              Format
              <select className={field} value={format} onChange={(event) => setFormat(event.target.value as typeof format)}>
                <option value="png">PNG</option>
                <option value="jpg">JPG</option>
              </select>
            </label>
            <button type="button" className={primary} disabled={exportDisabled} onClick={() => void downloadCover(false)}>
              <Download size={14} aria-hidden="true" /> Download 9:16
            </button>
            <button type="button" className={button} disabled={exportDisabled} onClick={() => void downloadCover(true)}>
              <Download size={14} aria-hidden="true" /> Download 3:4
            </button>
          </div>
          <p role="status" className="text-xs text-ink-muted empty:sr-only">{status}</p>
        </section>
      </div>
    </div>
  );
}
