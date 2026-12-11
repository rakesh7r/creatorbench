"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  Download,
  ImagePlus,
  RefreshCw,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import {
  renderWatermarkedImage,
  type WatermarkFontStyle,
  type WatermarkPosition,
} from "@/lib/creator-canvas";
import {
  inspectImageMetadata,
  type BasicMetadataReport,
} from "@/lib/image-processor";
import type { IncomingPayload } from "@/types/workbench";

interface WatermarkToolViewProps {
  incomingPayload: IncomingPayload | null;
  onRunComplete: () => void;
}

export function WatermarkToolView({
  incomingPayload,
  onRunComplete,
}: WatermarkToolViewProps) {
  const [file, setFile] = useState<File | null>(() =>
    incomingPayload?.kind === "image" && incomingPayload.file
      ? incomingPayload.file
      : null
  );
  const [mode, setMode] = useState<"text" | "logo">("text");
  const [text, setText] = useState("@yourhandle");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoScale, setLogoScale] = useState(0.2);
  const [opacity, setOpacity] = useState(0.45);
  const [fontSize, setFontSize] = useState(32);
  const [fontStyle, setFontStyle] = useState<WatermarkFontStyle>("sans");
  const [color, setColor] = useState("#F4EFEA");
  const [position, setPosition] = useState<WatermarkPosition>("bottom-right");
  const [rotationDeg, setRotationDeg] = useState(0);
  const [margin, setMargin] = useState(28);
  const [rendering, setRendering] = useState(false);
  const [meta, setMeta] = useState<BasicMetadataReport | null>(null);
  const [output, setOutput] = useState<{
    url: string;
    width: number;
    height: number;
  } | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!file) return;

    let cancelled = false;
    let urlToRevoke: string | null = null;

    async function run() {
      if (!file) return;
      setRendering(true);
      try {
        const [report, rendered] = await Promise.all([
          inspectImageMetadata(file),
          renderWatermarkedImage(file, {
            mode,
            text,
            logoFile,
            logoScale,
            opacity,
            fontSize,
            fontStyle,
            color,
            position,
            rotationDeg,
            margin,
          }),
        ]);
        if (cancelled) {
          URL.revokeObjectURL(rendered.url);
          return;
        }
        urlToRevoke = rendered.url;
        setMeta(report);
        setOutput({
          url: rendered.url,
          width: rendered.width,
          height: rendered.height,
        });
      } finally {
        if (!cancelled) setRendering(false);
      }
    }

    run();
    return () => {
      cancelled = true;
      if (urlToRevoke) URL.revokeObjectURL(urlToRevoke);
    };
  }, [
    file,
    mode,
    text,
    logoFile,
    logoScale,
    opacity,
    fontSize,
    fontStyle,
    color,
    position,
    rotationDeg,
    margin,
  ]);

  const handleDownload = () => {
    if (!output) return;
    const a = document.createElement("a");
    a.href = output.url;
    a.download = "creatorbench-protected.png";
    a.click();
    onRunComplete();
  };

  return (
    <div className="mx-auto w-full max-w-[1120px] space-y-6 px-5 py-7 lg:px-9">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">
            Watermark &amp; EXIF Guard
          </h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            Stamp text or custom PNG logo watermarks with rotation &amp; tiling,
            and scrub camera/GPS EXIF metadata locally.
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
            <ShieldCheck size={18} />
          </span>
          <div className="text-[14px] font-semibold text-ink">
            Drop an image to stamp a text/logo watermark or strip EXIF data
          </div>
          <p className="mt-1 text-[12px] text-ink-muted">
            Supports transparent PNG logos, diagonal tiling, and full metadata
            scrubbing.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-4">
            <div className="space-y-4 rounded-[6px] border border-hairline bg-surface p-4">
              {/* Text vs Logo toggle */}
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: "text", label: "Text Mark" },
                    { id: "logo", label: "Logo Image" },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMode(m.id)}
                    className={`rounded-[4px] border py-1.5 text-[11.5px] font-medium transition-colors ${
                      mode === m.id
                        ? "border-butter bg-butter font-semibold text-butter-ink"
                        : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {mode === "text" ? (
                <>
                  <div>
                    <label className="mb-1 block text-[12px] text-ink-muted">
                      Watermark Text (blank = EXIF scrub only)
                    </label>
                    <input
                      type="text"
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      placeholder="@yourhandle"
                      className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 font-mono text-[12px] text-ink outline-none focus:border-butter"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {(["sans", "mono", "serif"] as const).map((fs) => (
                      <button
                        key={fs}
                        type="button"
                        onClick={() => setFontStyle(fs)}
                        className={`rounded-[4px] border py-1 text-[11px] capitalize ${
                          fontStyle === fs
                            ? "border-butter bg-butter font-semibold text-butter-ink"
                            : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                        }`}
                      >
                        {fs}
                      </button>
                    ))}
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-[12px]">
                      <span className="text-ink-muted">Font Size</span>
                      <span className="tabular-nums font-mono text-butter">
                        {fontSize}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={14}
                      max={72}
                      step={2}
                      value={fontSize}
                      onChange={(e) => setFontSize(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>

                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-ink-muted">Ink Color</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={color}
                        onChange={(e) => setColor(e.target.value)}
                        className="h-6 w-8 cursor-pointer bg-transparent"
                      />
                      <span className="font-mono text-[11px] text-ink">
                        {color.toUpperCase()}
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-3 rounded-[5px] border border-hairline bg-canvas p-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[4px] border border-hairline bg-surface py-1.5 text-[11.5px] font-medium text-ink hover:border-butter"
                    >
                      <ImagePlus size={13} />
                      <span className="truncate max-w-[160px]">
                        {logoFile ? logoFile.name : "Upload PNG logo"}
                      </span>
                    </button>
                    {logoFile && (
                      <button
                        type="button"
                        onClick={() => setLogoFile(null)}
                        className="rounded border border-hairline p-1.5 text-ink-muted hover:text-ink"
                      >
                        <X size={12} />
                      </button>
                    )}
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) setLogoFile(f);
                        e.target.value = "";
                      }}
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-[11.5px]">
                      <span className="text-ink-muted">Logo Scale</span>
                      <span className="tabular-nums font-mono text-butter">
                        {Math.round(logoScale * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.08}
                      max={0.5}
                      step={0.02}
                      value={logoScale}
                      onChange={(e) => setLogoScale(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                  Placement
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: "top-left", label: "Top L" },
                      { id: "top-right", label: "Top R" },
                      { id: "center", label: "Center" },
                      { id: "bottom-left", label: "Bot L" },
                      { id: "bottom-right", label: "Bot R" },
                      { id: "tile", label: "Tile" },
                    ] as const
                  ).map((pos) => (
                    <button
                      key={pos.id}
                      type="button"
                      onClick={() => setPosition(pos.id)}
                      className={`rounded-[4px] border py-1.5 text-[11px] transition-colors ${
                        position === pos.id
                          ? "border-butter bg-butter font-semibold text-butter-ink"
                          : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                      }`}
                    >
                      {pos.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 flex justify-between text-[12px]">
                  <span className="text-ink-muted">Opacity</span>
                  <span className="tabular-nums font-mono text-butter">
                    {Math.round(opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={0.95}
                  step={0.05}
                  value={opacity}
                  onChange={(e) => setOpacity(Number(e.target.value))}
                  className="w-full"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="mb-1 flex justify-between text-[11.5px]">
                    <span className="text-ink-muted">Rotation</span>
                    <span className="tabular-nums font-mono text-butter">
                      {rotationDeg}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-45}
                    max={45}
                    step={5}
                    value={rotationDeg}
                    onChange={(e) => setRotationDeg(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-[11.5px]">
                    <span className="text-ink-muted">Margin</span>
                    <span className="tabular-nums font-mono text-butter">
                      {margin}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={12}
                    max={96}
                    step={4}
                    value={margin}
                    onChange={(e) => setMargin(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
              </div>
            </div>

            {meta && (
              <div className="flex items-center justify-between rounded-[6px] border border-hairline bg-surface px-4 py-2.5 text-[12px]">
                <span className="text-ink-muted">EXIF / GPS Headers</span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-sage">
                  <Check size={12} />
                  <span>{meta.hasExifMarker ? "Detected → Scrubbed" : "Clean"}</span>
                </span>
              </div>
            )}

            <button
              type="button"
              disabled={!output || rendering}
              onClick={handleDownload}
              className="flex w-full items-center justify-center gap-2 rounded-[5px] bg-butter px-4 py-2.5 text-[13px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover disabled:opacity-50"
            >
              {rendering ? (
                <RefreshCw size={14} className="animate-spin" />
              ) : (
                <Download size={14} />
              )}
              <span>Export Protected PNG</span>
            </button>
          </div>

          <div className="flex flex-col overflow-hidden rounded-[6px] border border-hairline bg-surface lg:col-span-8">
            <div className="flex items-center justify-between border-b border-hairline px-4 py-2 text-[11px] text-ink-muted">
              <span className="truncate font-mono">{file.name}</span>
              <span className="font-mono text-sage">EXIF stripped locally</span>
            </div>
            <div className="flex flex-1 items-center justify-center bg-canvas bg-dot-grid p-5 min-h-[380px]">
              {output ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={output.url}
                  alt="Watermarked preview"
                  className="max-h-[460px] max-w-full rounded-[4px] border border-hairline object-contain"
                />
              ) : (
                <span className="text-[12px] text-ink-subtle">
                  Rendering locally...
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
