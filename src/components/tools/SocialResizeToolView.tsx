"use client";

import { useEffect, useRef, useState } from "react";
import { Crop, Download, RefreshCw, Upload } from "lucide-react";
import {
  renderSocialResize,
  SOCIAL_PRESETS,
  type SocialPreset,
} from "@/lib/creator-canvas";
import type { IncomingPayload } from "@/types/workbench";

interface SocialResizeToolViewProps {
  incomingPayload: IncomingPayload | null;
  onRunComplete: () => void;
}

export function SocialResizeToolView({
  incomingPayload,
  onRunComplete,
}: SocialResizeToolViewProps) {
  const [file, setFile] = useState<File | null>(null);
  const [preset, setPreset] = useState<SocialPreset>(SOCIAL_PRESETS[0]);
  const [fitMode, setFitMode] = useState<"cover" | "contain">("cover");
  const [bgFill, setBgFill] = useState("#110F0E");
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

    async function run() {
      if (!file) return;
      setRendering(true);
      try {
        const res = await renderSocialResize(file, preset, fitMode, bgFill);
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

    run();
    return () => {
      cancelled = true;
      if (urlToRevoke) URL.revokeObjectURL(urlToRevoke);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, preset, fitMode, bgFill]);

  const handleDownload = () => {
    if (!output) return;
    const a = document.createElement("a");
    a.href = output.url;
    a.download = `${preset.id}-${preset.width}x${preset.height}.png`;
    a.click();
  };

  return (
    <div className="mx-auto w-full max-w-[1160px] space-y-6 px-5 py-7 lg:px-9">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">
            Social Crop &amp; Resize
          </h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            Repurpose one master visual into YouTube thumbnails, Reels, IG
            posts, and OG preview cards locally.
          </p>
        </div>

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-[5px] border border-hairline bg-surface px-3.5 py-2 text-[12px] font-medium text-ink transition-colors hover:border-hairline-strong hover:bg-surface-hover"
        >
          <Upload size={13} />
          <span>{file ? "Choose another image" : "Select master image"}</span>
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
            <Crop size={18} />
          </span>
          <div className="text-[14px] font-semibold text-ink">
            Drop an image to resize for every social channel
          </div>
          <p className="mt-1 text-[12px] text-ink-muted">
            YouTube 16:9 · IG 4:5 · Reels 9:16 · X/OG 1200×630 · LinkedIn Banner
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            {/* Platform Preset Grid */}
            <div className="overflow-hidden rounded-[6px] border border-hairline bg-hairline">
              <div className="grid grid-cols-2 gap-px">
                {SOCIAL_PRESETS.map((p) => {
                  const active = preset.id === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPreset(p)}
                      className={`p-3 text-left transition-colors ${
                        active
                          ? "bg-butter text-butter-ink"
                          : "bg-surface text-ink hover:bg-surface-elevated"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[12.5px] font-semibold">
                          {p.platform}
                        </span>
                        <span
                          className={`font-mono text-[10px] ${
                            active ? "text-butter-ink/75" : "text-ink-subtle"
                          }`}
                        >
                          {p.ratio}
                        </span>
                      </div>
                      <div
                        className={`mt-0.5 text-[11px] ${
                          active ? "text-butter-ink/80" : "text-ink-muted"
                        }`}
                      >
                        {p.label}
                      </div>
                      <div
                        className={`mt-1.5 tabular-nums font-mono text-[10px] ${
                          active ? "text-butter-ink/85" : "text-ink-subtle"
                        }`}
                      >
                        {p.width} × {p.height}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Fit Mode */}
            <div className="space-y-3 rounded-[6px] border border-hairline bg-surface p-4">
              <div>
                <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                  Framing Mode
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(["cover", "contain"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setFitMode(m)}
                      className={`rounded-[4px] border py-1.5 font-mono text-[12px] capitalize transition-colors ${
                        fitMode === m
                          ? "border-butter bg-butter font-semibold text-butter-ink"
                          : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                      }`}
                    >
                      {m === "cover" ? "Fill (Crop)" : "Fit (Letterbox)"}
                    </button>
                  ))}
                </div>
              </div>

              {fitMode === "contain" && (
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-ink-muted">Letterbox Fill</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={bgFill}
                      onChange={(e) => setBgFill(e.target.value)}
                      className="h-6 w-8 cursor-pointer rounded-[3px] border border-hairline bg-transparent"
                    />
                    <span className="font-mono text-[11px] text-ink">
                      {bgFill.toUpperCase()}
                    </span>
                  </div>
                </div>
              )}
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
              <span>
                Download {preset.platform} ({preset.width}×{preset.height})
              </span>
            </button>
          </div>

          {/* Preview */}
          <div className="flex flex-col overflow-hidden rounded-[6px] border border-hairline bg-surface lg:col-span-7">
            <div className="flex items-center justify-between border-b border-hairline px-4 py-2 text-[11px] text-ink-muted">
              <span className="font-mono">
                {preset.platform} · {preset.label}
              </span>
              <span className="tabular-nums font-mono text-sage">
                {preset.width} × {preset.height}px
              </span>
            </div>
            <div className="flex flex-1 items-center justify-center bg-canvas bg-dot-grid p-5 min-h-[380px]">
              {output ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={output.url}
                  alt="Resized preview"
                  className="max-h-[440px] max-w-full rounded-[4px] border border-hairline object-contain"
                />
              ) : (
                <span className="text-[12px] text-ink-subtle">
                  Resizing locally...
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
