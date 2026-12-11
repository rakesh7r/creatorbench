"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Lock, Maximize, Play, Volume2 } from "lucide-react";
import {
  encodeWatermarkPng,
  loadWatermarkLogo,
  measureWatermarkContrast,
  renderWatermark,
  WATERMARK_CORNERS,
  WATERMARK_HEIGHT,
  WATERMARK_MAX_BYTES,
  WATERMARK_MAX_PADDING,
  WATERMARK_PRESETS,
  WATERMARK_WIDTH,
} from "@/lib/yt-subscribe-watermark";
import type { WatermarkDesign } from "@/lib/yt-subscribe-watermark";
import type { IncomingPayload } from "@/types/workbench";

const PANEL = "min-w-0 rounded-lg border border-hairline bg-surface";
const LABEL = "grid min-w-0 gap-1.5 text-xs font-medium text-ink-muted";
const INPUT = "min-h-9 w-full rounded-md border border-hairline-strong bg-canvas px-2.5 text-sm text-ink";
const TOGGLE = "min-h-9 rounded-md border border-hairline-strong px-3 text-xs font-medium text-ink hover:bg-surface-hover aria-pressed:border-butter aria-pressed:bg-canvas";
const BINARY = "flex items-center gap-2 text-xs font-medium text-ink";
const BACKDROPS = [
  { name: "Dark Scene", style: "radial-gradient(ellipse at 28% 20%, #4d5066, transparent 55%), linear-gradient(125deg, #283646, #141923 70%)" },
  { name: "Bright Scene", style: "radial-gradient(ellipse at 25% 10%, #fff9e7, transparent 65%), linear-gradient(150deg, #b7dce5, #f4e8d4 70%)" },
  { name: "Screen Recording", style: "#d5dbe7" },
] as const;

type PreviewResult = {
  design: WatermarkDesign;
  logo: HTMLImageElement | undefined;
} & ({ blob: Blob; contrast: (number | null)[] } | { error: string });

function Slider({ label, value, max, unit, disabled, onChange }: {
  label: string;
  value: number;
  max: number;
  unit: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <label className={LABEL + " has-disabled:opacity-50"}>
      <span className="flex justify-between gap-2">
        <span>{label}</span>
        <span className="font-mono tabular-nums text-ink">{value}{unit}</span>
      </span>
      <input
        type="range"
        className="w-full accent-butter"
        min={0}
        max={max}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
      />
    </label>
  );
}

export function YtSubscribeWatermarkToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const initialLogo = incomingPayload?.kind === "image" ? incomingPayload.file : undefined;
  const [design, setDesign] = useState(() =>
    (initialLogo && WATERMARK_PRESETS.find(({ id }) => id === "logo")?.design) || WATERMARK_PRESETS[0].design
  );
  const [scene, setScene] = useState(0);
  const [logoFile, setLogoFile] = useState<File | null>(initialLogo ?? null);
  const [logoResult, setLogoResult] = useState<{
    file: File;
  } & ({ image: HTMLImageElement } | { error: string })>();
  const [preview, setPreview] = useState<PreviewResult>();
  const [downloaded, setDownloaded] = useState<Blob>();
  const [tooltip, setTooltip] = useState<"auto" | "open" | "dismissed">("auto");

  const isLogo = design.preset === "logo";
  const currentLogo = logoResult?.file === logoFile ? logoResult : undefined;
  const logo = isLogo && currentLogo && "image" in currentLogo ? currentLogo.image : undefined;
  const needsLogo = isLogo && !logo;
  const currentPreview = preview?.design === design && preview.logo === logo ? preview : undefined;
  const png = currentPreview && "blob" in currentPreview ? currentPreview : undefined;
  const hasVisibleArtwork = Boolean(png && png.contrast.some((ratio) => ratio !== null));

  useEffect(() => {
    if (!logoFile) return;
    let active = true;
    loadWatermarkLogo(logoFile).then(
      (image) => { if (active) setLogoResult({ file: logoFile, image }); },
      (error: unknown) => {
        if (active) setLogoResult({
          file: logoFile,
          error: error instanceof Error ? error.message : "The logo could not be opened.",
        });
      },
    );
    return () => { active = false; };
  }, [logoFile]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || needsLogo) return;
    let active = true;
    async function updatePreview(target: HTMLCanvasElement) {
      const context = renderWatermark(target, design, logo);
      const pixels = context.getImageData(0, 0, WATERMARK_WIDTH, WATERMARK_HEIGHT);
      const contrast = WATERMARK_CORNERS.map(({ color }) => measureWatermarkContrast(pixels, color));
      const blob = await encodeWatermarkPng(target);
      if (active) setPreview({ design, logo, blob, contrast });
    }
    void updatePreview(canvas).catch((error: unknown) => {
      if (active) setPreview({
        design,
        logo,
        error: error instanceof Error ? error.message : "The watermark could not be rendered.",
      });
    });
    return () => { active = false; };
  }, [design, logo, needsLogo]);

  function updateDesign(patch: Partial<WatermarkDesign>) {
    setDesign((previous) => ({ ...previous, ...patch }));
  }

  function download() {
    if (!png || !hasVisibleArtwork) return;
    const url = URL.createObjectURL(png.blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "youtube-subscribe-watermark.png";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setDownloaded(png.blob);
    onRunComplete?.();
  }

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-5 px-4 py-6 sm:px-8 sm:py-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">YouTube Subscribe Watermark Designer</h1>
          <p className="mt-1.5 text-sm text-ink-muted">Design a transparent watermark and check how it reads in the corner of a video.</p>
        </div>
        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-sage">
          <Lock size={13} aria-hidden="true" /> Images stay in your browser
        </p>
      </header>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <section className={`${PANEL} space-y-4 p-4 sm:p-5`} aria-labelledby="yt-watermark-design">
          <h2 id="yt-watermark-design" className="text-sm font-semibold text-ink">Watermark design</h2>
          <label className={LABEL}>
            Style preset
            <select
              className={INPUT}
              value={design.preset}
              onChange={(event) => {
                const preset = WATERMARK_PRESETS.find(({ id }) => id === event.target.value);
                if (preset) setDesign({ ...preset.design });
              }}
            >
              {WATERMARK_PRESETS.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>

          {isLogo ? (
            <div className="space-y-1.5">
              <label className={LABEL}>
                Channel logo
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  aria-describedby="yt-watermark-logo-status"
                  className={`${INPUT} py-1.5 file:mr-2 file:rounded-sm file:border-0 file:bg-surface-hover file:px-2 file:py-0.5 file:text-xs file:text-ink`}
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    if (file) setLogoFile(file);
                    event.currentTarget.value = "";
                  }}
                />
              </label>
              <p id="yt-watermark-logo-status" className="break-words text-xs text-ink-muted" role="status">
                {currentLogo && "error" in currentLogo ? currentLogo.error
                  : logo ? currentLogo?.file.name : logoFile ? "Opening logo…" : "PNG, JPG, or WebP"}
              </p>
            </div>
          ) : (
            <label className={LABEL}>
              {design.preset === "monogram" ? "Monogram (up to 3 letters)" : "Custom label"}
              <input
                className={INPUT}
                value={design.label}
                onChange={(event) => {
                  const max = design.preset === "monogram" ? 3 : 24;
                  updateDesign({ label: Array.from(event.currentTarget.value).slice(0, max).join("") });
                }}
              />
            </label>
          )}

          <div className="space-y-4 border-t border-hairline pt-4">
            <label className={LABEL + " has-disabled:opacity-50"}>
              {isLogo ? "Ring color" : "Brand accent"}
              <span className="flex min-h-9 items-center gap-2 rounded-md border border-hairline-strong bg-canvas px-2">
                <input
                  type="color"
                  value={design.accent}
                  disabled={isLogo && !design.border}
                  className="h-6 w-7 cursor-pointer bg-transparent"
                  onChange={(event) => updateDesign({ accent: event.currentTarget.value })}
                />
                <span aria-hidden="true" className="font-mono text-[11px]">{design.accent.toUpperCase()}</span>
              </span>
            </label>
            <Slider label="Opacity" value={Math.round(design.opacity * 100)} max={100} unit="%" onChange={(value) => updateDesign({ opacity: value / 100 })} />
            <Slider label="Padding" value={design.padding} max={WATERMARK_MAX_PADDING} unit=" px" onChange={(padding) => updateDesign({ padding })} />
            <Slider
              label="Corner radius"
              value={design.radius}
              max={design.preset === "subscribe" ? 24 : WATERMARK_WIDTH / 2}
              unit=" px"
              disabled={(isLogo || design.preset === "minimal") && !design.border}
              onChange={(radius) => updateDesign({ radius })}
            />
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              <label className={BINARY}>
                <input type="checkbox" checked={design.border} onChange={(event) => updateDesign({ border: event.currentTarget.checked })} />
                {isLogo ? "Logo ring" : "Border"}
              </label>
              {isLogo && (
                <label className={BINARY}>
                  <input type="checkbox" checked={design.shadow} onChange={(event) => updateDesign({ shadow: event.currentTarget.checked })} />
                  Drop shadow
                </label>
              )}
            </div>
          </div>
        </section>

        <div className="grid min-w-0 gap-4">
          <section className={`${PANEL} space-y-3 p-4 sm:p-5`} aria-labelledby="yt-watermark-preview">
            <h2 id="yt-watermark-preview" className="text-sm font-semibold text-ink">YouTube player preview</h2>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Video backdrop">
              {BACKDROPS.map(({ name }, index) => (
                <button key={name} type="button" className={TOGGLE} aria-pressed={scene === index} onClick={() => setScene(index)}>
                  {name}
                </button>
              ))}
            </div>

            <div className="relative aspect-video overflow-hidden rounded-md" style={{ background: BACKDROPS[scene].style }}>
              {scene === 2 && (
                <div aria-hidden="true" className="absolute inset-x-[8%] top-[10%] bottom-[16%] flex flex-col overflow-hidden rounded-md bg-[#f6f8fb] shadow-lg">
                  <div className="flex h-[13%] items-center gap-1 bg-[#b7c1d4] px-3">
                    <span className="size-1.5 rounded-full bg-[#6c7893]" />
                    <span className="size-1.5 rounded-full bg-[#6c7893]" />
                    <span className="size-1.5 rounded-full bg-[#6c7893]" />
                  </div>
                  <div className="flex flex-1">
                    <div className="w-1/4 border-r border-[#cbd2e1] bg-[#dfe5f1]" />
                    <div className="flex w-3/4 flex-col gap-2 p-[6%]">
                      {[42, 85, 68, 76].map((width) => (
                        <span key={width} style={{ width: `${width}%` }} className="h-1.5 rounded-full bg-[#b6c2d8]" />
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div aria-hidden="true" className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-3 pt-3 pb-2 text-white">
                <div className="h-0.5 rounded-full bg-white/40"><div className="h-full w-1/3 rounded-full bg-[#ff0033]" /></div>
                <div className="mt-2 flex items-center gap-3">
                  <Play size={14} fill="currentColor" />
                  <Volume2 size={14} />
                  <span className="font-mono text-[10px]">1:24 / 4:12</span>
                  <Maximize size={14} className="ml-auto" />
                </div>
              </div>

              <div
                className="group absolute right-2 bottom-11 w-[18%] min-w-12 max-w-[90px] sm:right-3"
                onPointerLeave={() => { if (tooltip === "dismissed") setTooltip("auto"); }}
              >
                <button
                  type="button"
                  disabled={needsLogo || !hasVisibleArtwork}
                  aria-label="Keep Subscribe tooltip open"
                  aria-pressed={tooltip === "open"}
                  onClick={() => setTooltip((mode) => mode === "open" ? "dismissed" : "open")}
                  onBlur={() => setTooltip("auto")}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") setTooltip("dismissed");
                  }}
                  className="block aspect-square w-full rounded-md"
                >
                  <canvas
                    ref={canvasRef}
                    width={WATERMARK_WIDTH}
                    height={WATERMARK_HEIGHT}
                    className={`block size-full ${needsLogo ? "invisible" : ""}`}
                    aria-hidden="true"
                  />
                </button>
                {hasVisibleArtwork && tooltip !== "dismissed" && (
                  <span
                    aria-hidden="true"
                    className={`absolute top-1/2 right-full -translate-y-1/2 rounded-md bg-[#20232b] px-2 py-1.5 text-xs font-semibold text-white shadow-md ${tooltip === "auto" ? "invisible group-hover:visible group-focus-within:visible" : ""}`}
                  >
                    Subscribe
                  </span>
                )}
              </div>
              {needsLogo && (
                <p className="absolute inset-x-0 top-1/2 mx-auto w-fit max-w-[90%] -translate-y-1/2 rounded-md bg-black/80 px-3 py-2 text-center text-xs text-white">
                  Open a channel logo to preview this preset.
                </p>
              )}
            </div>
            <p className="text-xs text-ink-muted">Hover, focus, or tap the watermark to preview the Subscribe tooltip.</p>
          </section>

          <section className={`${PANEL} space-y-3 p-4 sm:p-5`} aria-labelledby="yt-watermark-contrast">
            <h2 id="yt-watermark-contrast" className="text-sm font-semibold text-ink">Video corner contrast</h2>
            <dl className="grid grid-cols-2 gap-2">
              {WATERMARK_CORNERS.map(({ name, color }, index) => {
                const ratio = png?.contrast[index];
                return (
                  <div key={name} className="rounded-md border border-hairline bg-canvas p-2.5">
                    <dt className="flex items-center gap-1.5 text-xs text-ink-muted">
                      <span className="size-3 rounded-full border border-hairline-strong" style={{ backgroundColor: color }} aria-hidden="true" />
                      {name}
                    </dt>
                    <dd className="mt-1 text-sm font-semibold tabular-nums text-ink">
                      {ratio == null ? "—" : `${ratio.toFixed(2)}:1`}
                      {ratio != null && ratio < 3 && <span className="ml-1.5 text-xs font-normal text-ink-muted">Low</span>}
                    </dd>
                  </div>
                );
              })}
            </dl>
            <p className="text-xs text-ink-muted">Estimates use the median contrast of visible pixels. Aim for 3:1 or more against each corner.</p>
          </section>
        </div>
      </div>

      <section className={`${PANEL} flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5`} aria-labelledby="yt-watermark-export">
        <div>
          <h2 id="yt-watermark-export" className="text-sm font-semibold text-ink">Transparent PNG · {WATERMARK_WIDTH} × {WATERMARK_HEIGHT} px</h2>
          <p role="status" className="mt-1 text-xs tabular-nums text-ink-muted">
            {currentPreview && "error" in currentPreview ? currentPreview.error
              : png ? `${png.blob.size.toLocaleString()} bytes · 1 MB limit (${WATERMARK_MAX_BYTES.toLocaleString()} bytes)${!hasVisibleArtwork ? " · No visible artwork" : downloaded === png.blob ? " · Download started" : ""}`
              : needsLogo ? "Open a logo to prepare the PNG." : "Preparing PNG…"}
          </p>
        </div>
        <button
          type="button"
          className="inline-flex min-h-9 items-center justify-center gap-2 rounded-md bg-butter px-3 text-xs font-semibold text-butter-ink hover:bg-butter-hover disabled:cursor-not-allowed disabled:opacity-45"
          disabled={!hasVisibleArtwork}
          onClick={download}
        >
          <Download size={15} aria-hidden="true" /> Download PNG
        </button>
      </section>
    </div>
  );
}
