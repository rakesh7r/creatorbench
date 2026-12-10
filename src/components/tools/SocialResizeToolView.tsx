"use client";

import { useEffect, useRef, useState } from "react";
import {
  Crop,
  Download,
  ImagePlus,
  Move,
  RefreshCw,
  RotateCcw,
  Upload,
  X,
  ZoomIn,
} from "lucide-react";
import {
  renderSocialResize,
  SOCIAL_PRESETS,
  type SocialBackdropMode,
  type SocialOutputFormat,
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
  const [file, setFile] = useState<File | null>(() =>
    incomingPayload?.kind === "image" && incomingPayload.file
      ? incomingPayload.file
      : null
  );
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceDims, setSourceDims] = useState<{
    width: number;
    height: number;
  } | null>(null);

  const [preset, setPreset] = useState<SocialPreset>(SOCIAL_PRESETS[0]);
  const [useCustomSize, setUseCustomSize] = useState(false);
  const [customWidth, setCustomWidth] = useState(1200);
  const [customHeight, setCustomHeight] = useState(800);

  const [fitMode, setFitMode] = useState<"cover" | "contain">("cover");
  const [focalX, setFocalX] = useState(50);
  const [focalY, setFocalY] = useState(50);
  const [zoom, setZoom] = useState(1);
  const [isDraggingCrop, setIsDraggingCrop] = useState(false);

  const [backdropMode, setBackdropMode] =
    useState<SocialBackdropMode>("blur-self");
  const [bgFill, setBgFill] = useState("#110F0E");
  const [customBackdropFile, setCustomBackdropFile] = useState<File | null>(
    null
  );
  const [backdropBlur, setBackdropBlur] = useState(18);
  const [outputFormat, setOutputFormat] =
    useState<SocialOutputFormat>("image/png");

  const [rendering, setRendering] = useState(false);
  const [output, setOutput] = useState<{
    url: string;
    width: number;
    height: number;
  } | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const bgInputRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<{
    clientX: number;
    clientY: number;
    focalX: number;
    focalY: number;
    stageW: number;
    stageH: number;
  } | null>(null);

  const targetW = useCustomSize ? Math.max(64, customWidth) : preset.width;
  const targetH = useCustomSize ? Math.max(64, customHeight) : preset.height;

  // Load source preview URL & natural dimensions for instant 60fps interactive crop
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    let cancelled = false;

    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      setSourceUrl(url);
      setSourceDims({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.src = url;

    return () => {
      cancelled = true;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  // Render full-resolution export canvas (debounced slightly while dragging/zooming)
  useEffect(() => {
    if (!file) return;

    let cancelled = false;
    let urlToRevoke: string | null = null;

    const timer = window.setTimeout(
      async () => {
        if (!file || cancelled) return;
        setRendering(true);
        try {
          const res = await renderSocialResize(file, {
            width: targetW,
            height: targetH,
            mode: fitMode,
            focalX: focalX / 100,
            focalY: focalY / 100,
            zoom,
            backdropMode,
            bgFill,
            customBackdropFile,
            backdropBlur,
            outputFormat,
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
      },
      isDraggingCrop ? 180 : 40
    );

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (urlToRevoke) URL.revokeObjectURL(urlToRevoke);
    };
  }, [
    file,
    targetW,
    targetH,
    fitMode,
    focalX,
    focalY,
    zoom,
    isDraggingCrop,
    backdropMode,
    bgFill,
    customBackdropFile,
    backdropBlur,
    outputFormat,
  ]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (fitMode !== "cover" || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDraggingCrop(true);
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      focalX,
      focalY,
      stageW: rect.width,
      stageH: rect.height,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    if (!start || !sourceDims) return;

    const baseScale = Math.max(
      start.stageW / sourceDims.width,
      start.stageH / sourceDims.height
    );
    const drawW = sourceDims.width * baseScale * zoom;
    const drawH = sourceDims.height * baseScale * zoom;
    const overflowX = drawW - start.stageW;
    const overflowY = drawH - start.stageH;

    const dx = e.clientX - start.clientX;
    const dy = e.clientY - start.clientY;

    if (overflowX > 1) {
      const nextX = start.focalX - (dx / overflowX) * 100;
      setFocalX(Math.max(0, Math.min(100, Math.round(nextX * 10) / 10)));
    }
    if (overflowY > 1) {
      const nextY = start.focalY - (dy / overflowY) * 100;
      setFocalY(Math.max(0, Math.min(100, Math.round(nextY * 10) / 10)));
    }
  };

  const handlePointerUp = () => {
    dragStartRef.current = null;
    setIsDraggingCrop(false);
  };

  const handleWheelZoom = (e: React.WheelEvent<HTMLDivElement>) => {
    if (fitMode !== "cover") return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.12 : -0.12;
    setZoom((z) =>
      Math.max(1, Math.min(3, Math.round((z + delta) * 100) / 100))
    );
  };

  const resetCrop = () => {
    setFocalX(50);
    setFocalY(50);
    setZoom(1);
  };

  const ext =
    outputFormat === "image/jpeg"
      ? "jpg"
      : outputFormat === "image/webp"
        ? "webp"
        : "png";

  const handleDownload = async () => {
    if (!file) return;
    // Always export exact current state (even if user clicks immediately after dragging)
    const fresh = await renderSocialResize(file, {
      width: targetW,
      height: targetH,
      mode: fitMode,
      focalX: focalX / 100,
      focalY: focalY / 100,
      zoom,
      backdropMode,
      bgFill,
      customBackdropFile,
      backdropBlur,
      outputFormat,
    });
    const a = document.createElement("a");
    a.href = fresh.url;
    a.download = `${useCustomSize ? "custom" : preset.id}-${targetW}x${targetH}.${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(fresh.url), 1000);
    onRunComplete();
  };

  // Compute exact percentage positioning for the interactive 60fps crop preview
  let previewImgStyle: React.CSSProperties | undefined;
  if (fitMode === "cover" && sourceDims) {
    const srcRatio = sourceDims.width / Math.max(1, sourceDims.height);
    const boxRatio = targetW / Math.max(1, targetH);
    const widthPct = (srcRatio > boxRatio ? srcRatio / boxRatio : 1) * zoom * 100;
    const heightPct = (srcRatio < boxRatio ? boxRatio / srcRatio : 1) * zoom * 100;
    const leftPct = (100 - widthPct) * (focalX / 100);
    const topPct = (100 - heightPct) * (focalY / 100);

    previewImgStyle = {
      width: `${widthPct}%`,
      height: `${heightPct}%`,
      left: `${leftPct}%`,
      top: `${topPct}%`,
      maxWidth: "none",
      maxHeight: "none",
    };
  }

  // Fit preview box cleanly inside the preview panel while preserving exact target aspect ratio
  const boxRatio = targetW / Math.max(1, targetH);
  const stageMaxWidth = Math.min(540, Math.round(420 * boxRatio));

  return (
    <div className="mx-auto w-full max-w-[1160px] space-y-6 px-5 py-7 lg:px-9">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">
            Social Crop &amp; Resize
          </h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            Drag and zoom directly on the viewport to frame the exact crop, or
            use blurred self-fill and uploaded backdrops.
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
            if (next) {
              setFile(next);
              resetCrop();
            }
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
            if (dropped && dropped.type.startsWith("image/")) {
              setFile(dropped);
              resetCrop();
            }
          }}
          onClick={() => inputRef.current?.click()}
          className="flex cursor-pointer flex-col items-center justify-center rounded-[6px] border border-dashed border-hairline-strong bg-surface bg-dot-grid px-6 py-16 text-center transition-colors hover:border-butter/60 hover:bg-surface-elevated"
        >
          <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-[5px] border border-hairline bg-canvas text-butter">
            <Crop size={18} />
          </span>
          <div className="text-[14px] font-semibold text-ink">
            Drop an image to resize &amp; crop for every social channel
          </div>
          <p className="mt-1 text-[12px] text-ink-muted">
            YouTube 16:9 · IG 4:5 · Reels 9:16 · X/OG 1200×630 · Custom W×H
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            {/* Platform Preset Grid */}
            <div className="overflow-hidden rounded-[6px] border border-hairline bg-hairline">
              <div className="grid grid-cols-2 gap-px">
                {SOCIAL_PRESETS.map((p) => {
                  const active = !useCustomSize && preset.id === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setUseCustomSize(false);
                        setPreset(p);
                      }}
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

            {/* Custom W x H + Framing Controls */}
            <div className="space-y-4 rounded-[6px] border border-hairline bg-surface p-4">
              <div className="flex items-center justify-between">
                <label className="inline-flex cursor-pointer items-center gap-2 text-[12px] text-ink">
                  <input
                    type="checkbox"
                    checked={useCustomSize}
                    onChange={(e) => setUseCustomSize(e.target.checked)}
                  />
                  <span>Custom dimensions</span>
                </label>

                <div className="flex gap-1">
                  {(
                    [
                      { id: "image/png", label: "PNG" },
                      { id: "image/jpeg", label: "JPG" },
                      { id: "image/webp", label: "WEBP" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setOutputFormat(f.id)}
                      className={`rounded border px-2 py-0.5 font-mono text-[10.5px] ${
                        outputFormat === f.id
                          ? "border-butter bg-butter font-semibold text-butter-ink"
                          : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {useCustomSize && (
                <div className="grid grid-cols-2 gap-2.5 text-[12px]">
                  <label className="space-y-1">
                    <span className="text-[11px] text-ink-subtle">Width (px)</span>
                    <input
                      type="number"
                      min={64}
                      max={4096}
                      value={customWidth}
                      onChange={(e) => setCustomWidth(Number(e.target.value))}
                      className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 font-mono text-[12px] text-ink outline-none focus:border-butter"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-ink-subtle">Height (px)</span>
                    <input
                      type="number"
                      min={64}
                      max={4096}
                      value={customHeight}
                      onChange={(e) => setCustomHeight(Number(e.target.value))}
                      className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 font-mono text-[12px] text-ink outline-none focus:border-butter"
                    />
                  </label>
                </div>
              )}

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
                      className={`rounded-[4px] border py-1.5 font-mono text-[12px] transition-colors ${
                        fitMode === m
                          ? "border-butter bg-butter font-semibold text-butter-ink"
                          : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                      }`}
                    >
                      {m === "cover" ? "Fill (Crop)" : "Fit (Backdrop)"}
                    </button>
                  ))}
                </div>
              </div>

              {fitMode === "cover" && (
                <div className="space-y-3 rounded-[5px] border border-hairline bg-canvas p-3">
                  <div className="flex items-center justify-between text-[11.5px]">
                    <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                      <ZoomIn size={12} className="text-butter" />
                      <span>Crop Zoom</span>
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums font-mono text-butter">
                        {Math.round(zoom * 100)}%
                      </span>
                      {(zoom !== 1 || focalX !== 50 || focalY !== 50) && (
                        <button
                          type="button"
                          onClick={resetCrop}
                          className="inline-flex items-center gap-1 rounded border border-hairline px-1.5 py-0.5 font-mono text-[10px] text-ink-muted hover:text-ink"
                        >
                          <RotateCcw size={10} />
                          <span>Reset</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={3}
                    step={0.05}
                    value={zoom}
                    onChange={(e) => setZoom(Number(e.target.value))}
                    className="w-full"
                  />

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <div className="mb-1 flex justify-between text-[11px]">
                        <span className="text-ink-muted">Pan X</span>
                        <span className="tabular-nums font-mono text-butter">
                          {Math.round(focalX)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={focalX}
                        onChange={(e) => setFocalX(Number(e.target.value))}
                        className="w-full"
                      />
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between text-[11px]">
                        <span className="text-ink-muted">Pan Y</span>
                        <span className="tabular-nums font-mono text-butter">
                          {Math.round(focalY)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={focalY}
                        onChange={(e) => setFocalY(Number(e.target.value))}
                        className="w-full"
                      />
                    </div>
                  </div>
                </div>
              )}

              {fitMode === "contain" && (
                <div className="space-y-3 rounded-[5px] border border-hairline bg-canvas p-3">
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "blur-self", label: "Blur Self" },
                        { id: "solid", label: "Solid Color" },
                        { id: "image", label: "Upload BG" },
                      ] as const
                    ).map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setBackdropMode(b.id)}
                        className={`rounded-[4px] border py-1 text-[11px] font-medium ${
                          backdropMode === b.id
                            ? "border-butter bg-butter font-semibold text-butter-ink"
                            : "border-hairline bg-surface text-ink-muted hover:text-ink"
                        }`}
                      >
                        {b.label}
                      </button>
                    ))}
                  </div>

                  {backdropMode === "solid" && (
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="text-ink-muted">Fill Color</span>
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

                  {backdropMode === "image" && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => bgInputRef.current?.click()}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[4px] border border-hairline bg-surface py-1.5 text-[11.5px] text-ink hover:border-butter"
                      >
                        <ImagePlus size={13} />
                        <span className="truncate max-w-[180px]">
                          {customBackdropFile
                            ? customBackdropFile.name
                            : "Upload custom backdrop"}
                        </span>
                      </button>
                      {customBackdropFile && (
                        <button
                          type="button"
                          onClick={() => setCustomBackdropFile(null)}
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
                          if (f) setCustomBackdropFile(f);
                          e.target.value = "";
                        }}
                      />
                    </div>
                  )}

                  {backdropMode !== "solid" && (
                    <div>
                      <div className="mb-1 flex justify-between text-[11.5px]">
                        <span className="text-ink-muted">Backdrop Blur</span>
                        <span className="tabular-nums font-mono text-butter">
                          {backdropBlur}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={32}
                        step={2}
                        value={backdropBlur}
                        onChange={(e) => setBackdropBlur(Number(e.target.value))}
                        className="w-full"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!file || rendering}
              onClick={handleDownload}
              className="flex w-full items-center justify-center gap-2 rounded-[5px] bg-butter px-4 py-2.5 text-[13px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover disabled:opacity-50"
            >
              {rendering ? (
                <RefreshCw size={14} className="animate-spin" />
              ) : (
                <Download size={14} />
              )}
              <span>
                Download {ext.toUpperCase()} ({targetW}×{targetH})
              </span>
            </button>
          </div>

          {/* Interactive Preview Viewport */}
          <div className="flex flex-col overflow-hidden rounded-[6px] border border-hairline bg-surface lg:col-span-7">
            <div className="flex items-center justify-between border-b border-hairline px-4 py-2 text-[11px] text-ink-muted">
              <span className="inline-flex items-center gap-1.5 font-mono">
                {fitMode === "cover" ? (
                  <>
                    <Move size={11} className="text-butter" />
                    <span>Drag image to pan · Scroll to zoom</span>
                  </>
                ) : (
                  <span>
                    {useCustomSize
                      ? "Custom Canvas"
                      : `${preset.platform} · ${preset.label}`}
                  </span>
                )}
              </span>
              <span className="tabular-nums font-mono text-sage">
                {targetW} × {targetH}px
              </span>
            </div>

            <div className="flex flex-1 flex-col items-center justify-center bg-canvas bg-dot-grid p-5 min-h-[420px]">
              {fitMode === "cover" && sourceUrl && previewImgStyle ? (
                <div
                  ref={stageRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  onWheel={handleWheelZoom}
                  style={{
                    aspectRatio: `${targetW} / ${targetH}`,
                    width: "100%",
                    maxWidth: `${stageMaxWidth}px`,
                  }}
                  className={`relative overflow-hidden rounded-[4px] border-2 touch-none select-none shadow-lg transition-colors ${
                    isDraggingCrop
                      ? "cursor-grabbing border-butter"
                      : "cursor-grab border-hairline-strong hover:border-butter/70"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={sourceUrl}
                    alt="Interactive crop viewport"
                    draggable={false}
                    style={previewImgStyle}
                    className="pointer-events-none absolute select-none"
                  />

                  {/* Rule-of-thirds overlay (always subtle on hover, crisp while dragging) */}
                  <div
                    className={`pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 transition-opacity ${
                      isDraggingCrop ? "opacity-90" : "opacity-30"
                    }`}
                  >
                    <div className="border-r border-b border-white/40" />
                    <div className="border-r border-b border-white/40" />
                    <div className="border-b border-white/40" />
                    <div className="border-r border-b border-white/40" />
                    <div className="border-r border-b border-white/40" />
                    <div className="border-b border-white/40" />
                    <div className="border-r border-white/40" />
                    <div className="border-r border-white/40" />
                    <div />
                  </div>
                </div>
              ) : output ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={output.url}
                  alt="Resized preview"
                  className="max-h-[460px] max-w-full rounded-[4px] border border-hairline object-contain"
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
