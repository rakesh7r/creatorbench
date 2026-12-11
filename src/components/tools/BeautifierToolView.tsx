"use client";

import { useEffect, useRef, useState } from "react";
import { Download, ImagePlus, RefreshCw, Sparkles, Upload, X } from "lucide-react";
import {
  BEAUTIFIER_BACKGROUNDS,
  renderBeautifiedCanvas,
  type BeautifierAspect,
  type BeautifierBackground,
  type BeautifierBgMode,
  type BeautifierWindowFrame,
} from "@/lib/creator-canvas";
import type { IncomingPayload } from "@/types/workbench";

interface BeautifierToolViewProps {
  incomingPayload: IncomingPayload | null;
  onRunComplete: () => void;
}

export function BeautifierToolView({
  incomingPayload,
  onRunComplete,
}: BeautifierToolViewProps) {
  const [file, setFile] = useState<File | null>(() =>
    incomingPayload?.kind === "image" && incomingPayload.file
      ? incomingPayload.file
      : null
  );
  const [bgMode, setBgMode] = useState<BeautifierBgMode>("preset");
  const [background, setBackground] = useState<BeautifierBackground>(
    BEAUTIFIER_BACKGROUNDS[0]
  );
  const [customStart, setCustomStart] = useState("#1D1614");
  const [customEnd, setCustomEnd] = useState("#DF8457");
  const [customAngle, setCustomAngle] = useState(135);
  const [customBgFile, setCustomBgFile] = useState<File | null>(null);
  const [bgBlur, setBgBlur] = useState(4);
  const [bgDim, setBgDim] = useState(0.15);

  const [padding, setPadding] = useState(72);
  const [borderRadius, setBorderRadius] = useState(10);
  const [shadowDepth, setShadowDepth] = useState(28);
  const [windowFrame, setWindowFrame] =
    useState<BeautifierWindowFrame>("macos");
  const [aspect, setAspect] = useState<BeautifierAspect>("16:9");
  const [caption, setCaption] = useState("creatorbench.local");
  const [rendering, setRendering] = useState(false);
  const [output, setOutput] = useState<{
    url: string;
    width: number;
    height: number;
  } | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const bgInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!file) return;

    let cancelled = false;
    let urlToRevoke: string | null = null;

    async function render() {
      if (!file) return;
      setRendering(true);
      try {
        const res = await renderBeautifiedCanvas(file, {
          background,
          backgroundMode: bgMode,
          customGradient: {
            start: customStart,
            end: customEnd,
            angleDeg: customAngle,
          },
          customBackgroundImage: customBgFile,
          bgBlur,
          bgDim,
          shadowDepth,
          padding,
          borderRadius,
          windowFrame,
          aspect,
          caption,
        });
        if (cancelled) {
          URL.revokeObjectURL(res.url);
          return;
        }
        urlToRevoke = res.url;
        setOutput({ url: res.url, width: res.width, height: res.height });
      } finally {
        if (!cancelled) setRendering(false);
      }
    }

    render();
    return () => {
      cancelled = true;
      if (urlToRevoke) URL.revokeObjectURL(urlToRevoke);
    };
  }, [
    file,
    bgMode,
    background,
    customStart,
    customEnd,
    customAngle,
    customBgFile,
    bgBlur,
    bgDim,
    shadowDepth,
    padding,
    borderRadius,
    windowFrame,
    aspect,
    caption,
  ]);

  const handleDownload = () => {
    if (!output) return;
    const a = document.createElement("a");
    a.href = output.url;
    a.download = `creatorbench-framed-${aspect.replace(":", "x")}.png`;
    a.click();
    onRunComplete();
  };

  return (
    <div className="mx-auto w-full max-w-[1160px] space-y-6 px-5 py-7 lg:px-9">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">
            Screenshot Beautifier
          </h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            Wrap product screenshots in custom uploaded backgrounds, gradients,
            shadows, and macOS frames with zero watermarks.
          </p>
        </div>

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-[5px] border border-hairline bg-surface px-3.5 py-2 text-[12px] font-medium text-ink transition-colors hover:border-hairline-strong hover:bg-surface-hover"
        >
          <Upload size={13} />
          <span>{file ? "Replace screenshot" : "Upload screenshot"}</span>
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
            <Sparkles size={18} />
          </span>
          <div className="text-[14px] font-semibold text-ink">
            Drop a screenshot here, click to browse, or press ⌘V
          </div>
          <p className="mt-1 text-[12px] text-ink-muted">
            Supports custom uploaded wallpaper backgrounds, custom gradients, and
            high-DPI PNG export.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Controls */}
          <div className="space-y-4 lg:col-span-4">
            <div className="space-y-4 rounded-[6px] border border-hairline bg-surface p-4">
              {/* Background Mode Tabs */}
              <div>
                <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                  Backdrop Type
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: "preset", label: "Presets" },
                      { id: "custom-gradient", label: "Gradient" },
                      { id: "image", label: "Upload Image" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setBgMode(m.id)}
                      className={`rounded-[4px] border py-1.5 text-[11px] font-medium transition-colors ${
                        bgMode === m.id
                          ? "border-butter bg-butter font-semibold text-butter-ink"
                          : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {bgMode === "preset" && (
                <div className="grid grid-cols-3 gap-1.5">
                  {BEAUTIFIER_BACKGROUNDS.map((bg) => (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => setBackground(bg)}
                      className={`group flex flex-col items-center gap-1 rounded-[4px] border p-1.5 text-[10px] transition-colors ${
                        background.id === bg.id
                          ? "border-butter bg-surface-elevated text-ink"
                          : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                      }`}
                    >
                      <span
                        className="h-6 w-full rounded-[3px]"
                        style={{
                          background: `linear-gradient(135deg, ${bg.stops[0]}, ${bg.stops[1]})`,
                        }}
                      />
                      <span className="truncate">{bg.label}</span>
                    </button>
                  ))}
                </div>
              )}

              {bgMode === "custom-gradient" && (
                <div className="space-y-3 rounded-[5px] border border-hairline bg-canvas p-3">
                  <div className="grid grid-cols-2 gap-2.5 text-[11.5px]">
                    <label className="flex items-center justify-between gap-2 text-ink-muted">
                      <span>Start</span>
                      <input
                        type="color"
                        value={customStart}
                        onChange={(e) => setCustomStart(e.target.value)}
                        className="h-6 w-9 cursor-pointer rounded border border-hairline bg-transparent"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 text-ink-muted">
                      <span>End</span>
                      <input
                        type="color"
                        value={customEnd}
                        onChange={(e) => setCustomEnd(e.target.value)}
                        className="h-6 w-9 cursor-pointer rounded border border-hairline bg-transparent"
                      />
                    </label>
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-[11.5px]">
                      <span className="text-ink-muted">Angle</span>
                      <span className="tabular-nums font-mono text-butter">
                        {customAngle}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={360}
                      step={15}
                      value={customAngle}
                      onChange={(e) => setCustomAngle(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                </div>
              )}

              {bgMode === "image" && (
                <div className="space-y-3 rounded-[5px] border border-hairline bg-canvas p-3">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => bgInputRef.current?.click()}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[4px] border border-hairline bg-surface py-1.5 text-[11.5px] font-medium text-ink hover:border-butter"
                    >
                      <ImagePlus size={13} />
                      <span className="truncate max-w-[160px]">
                        {customBgFile ? customBgFile.name : "Upload wallpaper"}
                      </span>
                    </button>
                    {customBgFile && (
                      <button
                        type="button"
                        onClick={() => setCustomBgFile(null)}
                        title="Clear background"
                        className="rounded border border-hairline p-1.5 text-ink-muted hover:text-ink"
                      >
                        <X size={12} />
                      </button>
                    )}
                    <input
                      ref={bgInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) setCustomBgFile(f);
                        e.target.value = "";
                      }}
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-[11.5px]">
                      <span className="text-ink-muted">Backdrop Blur</span>
                      <span className="tabular-nums font-mono text-butter">
                        {bgBlur}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={24}
                      step={2}
                      value={bgBlur}
                      onChange={(e) => setBgBlur(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-[11.5px]">
                      <span className="text-ink-muted">Dim Overlay</span>
                      <span className="tabular-nums font-mono text-butter">
                        {Math.round(bgDim * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.7}
                      step={0.05}
                      value={bgDim}
                      onChange={(e) => setBgDim(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                  Aspect Ratio
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(["auto", "16:9", "4:5", "1:1"] as const).map((ratio) => (
                    <button
                      key={ratio}
                      type="button"
                      onClick={() => setAspect(ratio)}
                      className={`rounded-[4px] border py-1.5 font-mono text-[11px] transition-colors ${
                        aspect === ratio
                          ? "border-butter bg-butter font-semibold text-butter-ink"
                          : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                      }`}
                    >
                      {ratio}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                  Window Frame
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: "macos", label: "macOS Dark" },
                      { id: "macos-light", label: "macOS Light" },
                      { id: "minimal", label: "Minimal" },
                      { id: "none", label: "None" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setWindowFrame(f.id)}
                      className={`rounded-[4px] border py-1.5 font-mono text-[11px] transition-colors ${
                        windowFrame === f.id
                          ? "border-butter bg-butter font-semibold text-butter-ink"
                          : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {(windowFrame === "macos" || windowFrame === "macos-light") && (
                <div>
                  <label className="mb-1 block text-[12px] text-ink-muted">
                    Title Bar Label
                  </label>
                  <input
                    type="text"
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="yourproduct.com"
                    className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 font-mono text-[12px] text-ink outline-none focus:border-butter"
                  />
                </div>
              )}

              <div>
                <div className="mb-1 flex justify-between text-[12px]">
                  <span className="text-ink-muted">Padding</span>
                  <span className="tabular-nums font-mono text-butter">
                    {padding}px
                  </span>
                </div>
                <input
                  type="range"
                  min={24}
                  max={140}
                  step={8}
                  value={padding}
                  onChange={(e) => setPadding(Number(e.target.value))}
                  className="w-full"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between text-[12px]">
                  <span className="text-ink-muted">Corner Radius</span>
                  <span className="tabular-nums font-mono text-butter">
                    {borderRadius}px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={24}
                  step={2}
                  value={borderRadius}
                  onChange={(e) => setBorderRadius(Number(e.target.value))}
                  className="w-full"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between text-[12px]">
                  <span className="text-ink-muted">Shadow Depth</span>
                  <span className="tabular-nums font-mono text-butter">
                    {shadowDepth}px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={60}
                  step={4}
                  value={shadowDepth}
                  onChange={(e) => setShadowDepth(Number(e.target.value))}
                  className="w-full"
                />
              </div>
            </div>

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
              <span>Export High-Res PNG</span>
            </button>
          </div>

          {/* Preview */}
          <div className="flex flex-col overflow-hidden rounded-[6px] border border-hairline bg-surface lg:col-span-8">
            <div className="flex items-center justify-between border-b border-hairline px-4 py-2 text-[11px] text-ink-muted">
              <span className="truncate font-mono">{file.name}</span>
              {output && (
                <span className="tabular-nums font-mono text-sage">
                  {output.width} × {output.height}px
                </span>
              )}
            </div>
            <div className="flex flex-1 items-center justify-center bg-canvas bg-dot-grid p-5 min-h-[380px]">
              {output ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={output.url}
                  alt="Framed screenshot preview"
                  className="max-h-[480px] max-w-full rounded-[4px] border border-hairline object-contain"
                />
              ) : (
                <span className="text-[12px] text-ink-subtle">
                  Rendering frame locally...
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
