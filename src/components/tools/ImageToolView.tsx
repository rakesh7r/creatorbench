"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  Download,
  RefreshCw,
  ShieldCheck,
  Upload,
} from "lucide-react";
import {
  formatBytes,
  inspectImageMetadata,
  processImageLocally,
  type BasicMetadataReport,
  type OutputImageFormat,
  type ProcessedImageResult,
} from "@/lib/image-processor";
import type { IncomingPayload } from "@/types/workbench";

interface ImageToolViewProps {
  mode: "compress" | "exif";
  defaultQuality: number;
  incomingPayload: IncomingPayload | null;
  onRunComplete: () => void;
}

const WIDTH_PRESETS = [
  { label: "Orig", value: 0 },
  { label: "2560", value: 2560 },
  { label: "1920", value: 1920 },
  { label: "1280", value: 1280 },
  { label: "800", value: 800 },
];

export function ImageToolView({
  mode,
  defaultQuality,
  incomingPayload,
  onRunComplete,
}: ImageToolViewProps) {
  const [file, setFile] = useState<File | null>(() =>
    incomingPayload?.kind === "image" && incomingPayload.file
      ? incomingPayload.file
      : null
  );
  const [format, setFormat] = useState<OutputImageFormat>("image/webp");
  const [quality, setQuality] = useState<number>(defaultQuality);
  const [maxWidth, setMaxWidth] = useState<number>(0);
  const [grayscale, setGrayscale] = useState(false);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [customFilename, setCustomFilename] = useState("");
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessedImageResult | null>(null);
  const [metadata, setMetadata] = useState<BasicMetadataReport | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!file) return;

    let cancelled = false;
    let createdUrl: string | null = null;

    async function run() {
      if (!file) return;
      setProcessing(true);
      setError(null);
      try {
        const [meta, processed] = await Promise.all([
          inspectImageMetadata(file),
          processImageLocally(file, {
            format: mode === "exif" ? "image/png" : format,
            quality: mode === "exif" ? 0.95 : quality,
            maxWidth: maxWidth > 0 ? maxWidth : undefined,
            grayscale,
            brightness,
            contrast,
            customFilename,
          }),
        ]);
        if (cancelled) {
          URL.revokeObjectURL(processed.url);
          return;
        }
        createdUrl = processed.url;
        setMetadata(meta);
        setResult(processed);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to process image."
          );
        }
      } finally {
        if (!cancelled) setProcessing(false);
      }
    }

    run();
    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [file, format, quality, maxWidth, grayscale, brightness, contrast, customFilename, mode]);

  const handleDownload = () => {
    if (!result) return;
    const a = document.createElement("a");
    a.href = result.url;
    a.download =
      mode === "exif"
        ? result.filename.replace("-local.", "-clean.")
        : result.filename;
    a.click();
    onRunComplete();
  };

  return (
    <div className="mx-auto w-full max-w-[1120px] space-y-6 px-5 py-7 lg:px-9">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">
            {mode === "exif" ? "Metadata Scrubber" : "Image Optimizer"}
          </h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            {mode === "exif"
              ? "Re-encodes your image through an offline HTML5 Canvas to permanently strip GPS and EXIF headers."
              : "Compress, resize, apply tone adjustments, and rename PNG/JPG/WebP assets locally."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-[5px] border border-hairline bg-surface px-3.5 py-2 text-[12px] font-medium text-ink transition-colors hover:border-hairline-strong hover:bg-surface-hover"
        >
          <Upload size={13} />
          <span>{file ? "Choose another image" : "Select image"}</span>
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          onChange={(e) => {
            const next = e.target.files?.[0];
            if (next) setFile(next);
            e.target.value = "";
          }}
          className="hidden"
        />
      </div>

      {!file ? (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const dropped = e.dataTransfer.files?.[0];
            if (dropped && dropped.type.startsWith("image/")) setFile(dropped);
          }}
          onClick={() => inputRef.current?.click()}
          className="flex cursor-pointer flex-col items-center justify-center rounded-[6px] border border-dashed border-hairline-strong bg-surface bg-dot-grid px-6 py-16 text-center transition-colors hover:border-butter/60 hover:bg-surface-elevated"
        >
          <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-[5px] border border-hairline bg-canvas text-butter">
            <Upload size={18} />
          </span>
          <div className="text-[14px] font-semibold text-ink">
            Drop an image here, click to browse, or press ⌘V
          </div>
          <p className="mt-1 text-[12px] text-ink-muted">
            Supports PNG, JPEG, WebP, GIF, and AVIF — processed strictly in your
            browser.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Controls & Stats */}
          <div className="space-y-4 lg:col-span-5">
            {mode === "compress" && (
              <div className="space-y-4 rounded-[6px] border border-hairline bg-surface p-4">
                <div>
                  <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                    Output Format
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "image/webp", label: "WebP" },
                        { id: "image/jpeg", label: "JPEG" },
                        { id: "image/png", label: "PNG" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setFormat(opt.id)}
                        className={`rounded-[4px] border px-2.5 py-1.5 font-mono text-[12px] transition-colors ${
                          format === opt.id
                            ? "border-butter bg-butter font-semibold text-butter-ink"
                            : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {format !== "image/png" && (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[12px]">
                      <span className="text-ink-muted">Quality</span>
                      <span className="tabular-nums font-mono text-butter">
                        {Math.round(quality * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={quality}
                      onChange={(e) => setQuality(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                )}

                <div className="space-y-2">
                  <label className="block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                    Max Width Preset (px)
                  </label>
                  <div className="grid grid-cols-5 gap-1">
                    {WIDTH_PRESETS.map((wp) => (
                      <button
                        key={wp.label}
                        type="button"
                        onClick={() => setMaxWidth(wp.value)}
                        className={`rounded-[4px] border py-1 font-mono text-[10.5px] ${
                          maxWidth === wp.value
                            ? "border-butter bg-butter font-semibold text-butter-ink"
                            : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                        }`}
                      >
                        {wp.label}
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={8000}
                    step={100}
                    value={maxWidth}
                    onChange={(e) => setMaxWidth(Number(e.target.value) || 0)}
                    placeholder="Custom max width (0 = original)"
                    className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 font-mono text-[12px] text-ink outline-none focus:border-butter"
                  />
                </div>

                {/* Tone & Filter Adjustments */}
                <div className="space-y-2.5 rounded-[5px] border border-hairline bg-canvas p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                      Tone &amp; Filter
                    </span>
                    <div className="flex items-center gap-3 text-[11.5px]">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-ink-muted">
                        <input
                          type="checkbox"
                          checked={grayscale}
                          onChange={(e) => setGrayscale(e.target.checked)}
                        />
                        <span>Grayscale</span>
                      </label>
                      {(grayscale || brightness !== 100 || contrast !== 100) && (
                        <button
                          type="button"
                          onClick={() => {
                            setGrayscale(false);
                            setBrightness(100);
                            setContrast(100);
                          }}
                          className="font-mono text-[10.5px] text-butter hover:underline"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="mb-1 flex justify-between text-[11px]">
                        <span className="text-ink-muted">Brightness</span>
                        <span className="tabular-nums font-mono text-butter">
                          {brightness}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={50}
                        max={150}
                        step={5}
                        value={brightness}
                        onChange={(e) => setBrightness(Number(e.target.value))}
                        className="w-full"
                      />
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between text-[11px]">
                        <span className="text-ink-muted">Contrast</span>
                        <span className="tabular-nums font-mono text-butter">
                          {contrast}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={50}
                        max={150}
                        step={5}
                        value={contrast}
                        onChange={(e) => setContrast(Number(e.target.value))}
                        className="w-full"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11.5px] text-ink-muted">
                    Custom Output Filename (optional)
                  </label>
                  <input
                    type="text"
                    value={customFilename}
                    onChange={(e) => setCustomFilename(e.target.value)}
                    placeholder="hero-banner-optimized"
                    className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 font-mono text-[12px] text-ink outline-none focus:border-butter"
                  />
                </div>
              </div>
            )}

            {/* Metadata & Savings Summary */}
            {metadata && result && (
              <div className="divide-y divide-hairline rounded-[6px] border border-hairline bg-surface text-[12px]">
                <div className="flex items-center justify-between px-4 py-2.5">
                  <span className="text-ink-muted">Dimensions</span>
                  <span className="tabular-nums font-mono text-ink">
                    {result.width} × {result.height}px
                  </span>
                </div>
                <div className="flex items-center justify-between px-4 py-2.5">
                  <span className="text-ink-muted">Original size</span>
                  <span className="tabular-nums font-mono text-ink">
                    {formatBytes(result.originalBytes)}
                  </span>
                </div>
                <div className="flex items-center justify-between px-4 py-2.5">
                  <span className="text-ink-muted">Output size</span>
                  <span className="tabular-nums font-mono font-semibold text-sage">
                    {formatBytes(result.outputBytes)}{" "}
                    {result.savingsPercent > 0
                      ? `(-${result.savingsPercent}%)`
                      : ""}
                  </span>
                </div>
                <div className="flex items-center justify-between px-4 py-2.5">
                  <span className="text-ink-muted">Source EXIF marker</span>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-ink">
                    {metadata.hasExifMarker ? (
                      <>
                        <ShieldCheck size={12} className="text-butter" />
                        <span>Detected → Stripped</span>
                      </>
                    ) : (
                      <>
                        <Check size={12} className="text-sage" />
                        <span>Clean</span>
                      </>
                    )}
                  </span>
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-[8px] border border-red-400/30 bg-red-500/10 px-3.5 py-2.5 text-[12px] text-red-300">
                {error}
              </div>
            )}

            <button
              type="button"
              disabled={!result || processing}
              onClick={handleDownload}
              className="flex w-full items-center justify-center gap-2 rounded-[5px] bg-butter px-4 py-2.5 text-[13px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover disabled:opacity-50"
            >
              {processing ? (
                <RefreshCw size={14} className="animate-spin" />
              ) : (
                <Download size={14} />
              )}
              <span>
                {mode === "exif"
                  ? "Download Scrubbed Image"
                  : "Download Optimized Image"}
              </span>
            </button>
          </div>

          {/* Preview Canvas */}
          <div className="flex flex-col overflow-hidden rounded-[6px] border border-hairline bg-surface lg:col-span-7">
            <div className="flex items-center justify-between border-b border-hairline px-4 py-2 text-[11px] text-ink-muted">
              <span className="truncate font-mono">
                {result?.filename ?? file.name}
              </span>
              <span className="font-mono text-sage">Local preview</span>
            </div>
            <div className="flex flex-1 items-center justify-center bg-canvas p-4 min-h-[300px]">
              {result ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={result.url}
                  alt="Local preview"
                  className="max-h-[420px] max-w-full rounded-[6px] border border-hairline object-contain"
                />
              ) : (
                <span className="text-[12px] text-ink-subtle">
                  Encoding locally...
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
