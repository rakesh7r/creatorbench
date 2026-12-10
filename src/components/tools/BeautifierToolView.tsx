"use client";

import { useEffect, useRef, useState } from "react";
import { Download, RefreshCw, Sparkles, Upload } from "lucide-react";
import {
  BEAUTIFIER_BACKGROUNDS,
  renderBeautifiedCanvas,
  type BeautifierAspect,
  type BeautifierBackground,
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
  const [file, setFile] = useState<File | null>(null);
  const [background, setBackground] = useState<BeautifierBackground>(
    BEAUTIFIER_BACKGROUNDS[0]
  );
  const [padding, setPadding] = useState(72);
  const [borderRadius, setBorderRadius] = useState(10);
  const [windowFrame, setWindowFrame] = useState<"macos" | "minimal" | "none">(
    "macos"
  );
  const [aspect, setAspect] = useState<BeautifierAspect>("16:9");
  const [caption, setCaption] = useState("creatorkit.local");
  const [rendering, setRendering] = useState(false);
  const [output, setOutput] = useState<{
    url: string;
    width: number;
    height: number;
  } | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (incomingPayload?.kind === "image" && incomingPayload.file) {
      setFile(incomingPayload.file);
    }
  }, [incomingPayload]);

  useEffect(() => {
    if (!file) {
      setOutput(null);
      return;
    }

    let cancelled = false;
    let urlToRevoke: string | null = null;

    async function render() {
      if (!file) return;
      setRendering(true);
      try {
        const res = await renderBeautifiedCanvas(file, {
          background,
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
        onRunComplete();
      } finally {
        if (!cancelled) setRendering(false);
      }
    }

    render();
    return () => {
      cancelled = true;
      if (urlToRevoke) URL.revokeObjectURL(urlToRevoke);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, background, padding, borderRadius, windowFrame, aspect, caption]);

  const handleDownload = () => {
    if (!output) return;
    const a = document.createElement("a");
    a.href = output.url;
    a.download = `creatorkit-framed-${aspect.replace(":", "x")}.png`;
    a.click();
  };

  return (
    <div className="mx-auto w-full max-w-[1160px] space-y-6 px-5 py-7 lg:px-9">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">
            Screenshot Beautifier
          </h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            Wrap product screenshots and launch visuals in warm studio backdrops
            with zero watermarks.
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
            Exports crisp high-DPI PNGs directly from your browser Canvas.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Controls */}
          <div className="space-y-4 lg:col-span-4">
            <div className="space-y-4 rounded-[6px] border border-hairline bg-surface p-4">
              <div>
                <label className="mb-2 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                  Backdrop Preset
                </label>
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
              </div>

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
                <div className="grid grid-cols-3 gap-1.5">
                  {(["macos", "minimal", "none"] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setWindowFrame(f)}
                      className={`rounded-[4px] border py-1.5 font-mono text-[11px] capitalize transition-colors ${
                        windowFrame === f
                          ? "border-butter bg-butter font-semibold text-butter-ink"
                          : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              {windowFrame === "macos" && (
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
                  className="max-h-[460px] max-w-full rounded-[4px] border border-hairline object-contain"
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
