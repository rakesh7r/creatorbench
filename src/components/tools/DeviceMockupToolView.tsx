"use client";

import { useEffect, useRef, useState } from "react";
import {
  ClipboardPaste,
  Download,
  Globe,
  ImagePlus,
  Laptop,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Tablet,
  Upload,
  X,
} from "lucide-react";
import {
  DEVICE_FINISHES,
  MOCKUP_PRESETS,
  renderDeviceMockup,
  type DeviceFinish,
  type DeviceType,
  type MockupAspect,
  type MockupBgMode,
  type MockupPreset,
  type MockupTextTone,
  type ScreenFitMode,
} from "@/lib/device-mockup";
import type { IncomingPayload } from "@/types/workbench";

interface DeviceMockupToolViewProps {
  incomingPayload: IncomingPayload | null;
  onRunComplete: () => void;
}

const DEVICE_OPTIONS: Array<{
  id: DeviceType;
  label: string;
  icon: typeof Smartphone;
}> = [
  { id: "iphone-16-pro", label: "iPhone 16 Pro", icon: Smartphone },
  { id: "macbook-pro", label: "MacBook Pro", icon: Laptop },
  { id: "ipad-pro", label: "iPad Pro", icon: Tablet },
  { id: "browser", label: "Clean Browser", icon: Globe },
];

const FINISH_LIST = Object.values(DEVICE_FINISHES);
const ASPECT_OPTIONS: MockupAspect[] = ["16:9", "4:5", "1:1", "9:16"];

export function DeviceMockupToolView({
  incomingPayload,
  onRunComplete,
}: DeviceMockupToolViewProps) {
  const [file, setFile] = useState<File | null>(() =>
    incomingPayload?.kind === "image" && incomingPayload.file
      ? incomingPayload.file
      : null
  );
  const [device, setDevice] = useState<DeviceType>("iphone-16-pro");
  const [finish, setFinish] = useState<DeviceFinish>("titanium-black");
  const [aspect, setAspect] = useState<MockupAspect>("16:9");

  const [bgMode, setBgMode] = useState<MockupBgMode>("preset");
  const [preset, setPreset] = useState<MockupPreset>(MOCKUP_PRESETS[0]);
  const [customStart, setCustomStart] = useState("#1D1614");
  const [customEnd, setCustomEnd] = useState("#DF8457");
  const [customAngle, setCustomAngle] = useState(135);
  const [customBgFile, setCustomBgFile] = useState<File | null>(null);
  const [bgBlur, setBgBlur] = useState(6);
  const [bgDim, setBgDim] = useState(0.18);

  const [deviceScale, setDeviceScale] = useState(0.92);
  const [verticalOffset, setVerticalOffset] = useState(0);
  const [shadowDepth, setShadowDepth] = useState(32);
  const [screenFit, setScreenFit] = useState<ScreenFitMode>("cover");

  const [headline, setHeadline] = useState("Ship sharper product launches");
  const [subtitle, setSubtitle] = useState(
    "Studio hardware frames rendered 100% locally in your browser."
  );
  const [textTone, setTextTone] = useState<MockupTextTone>("auto");
  const [browserUrl, setBrowserUrl] = useState("app.creatorbench.local");

  const [isDragging, setIsDragging] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [output, setOutput] = useState<{
    url: string;
    width: number;
    height: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const bgInputRef = useRef<HTMLInputElement>(null);

  // Local ⌘V screenshot paste directly inside Device Mockup Studio
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const targetEl = e.target as HTMLElement | null;
      if (
        targetEl &&
        (targetEl.tagName === "INPUT" || targetEl.tagName === "TEXTAREA")
      ) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const pastedFile = item.getAsFile();
          if (pastedFile) {
            e.preventDefault();
            setFile(pastedFile);
            return;
          }
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  // Re-render high-res canvas whenever options or screenshot change
  useEffect(() => {
    let cancelled = false;
    let urlToRevoke: string | null = null;

    async function render() {
      setRendering(true);
      try {
        const res = await renderDeviceMockup(file, {
          device,
          finish,
          aspect,
          backgroundMode: bgMode,
          preset,
          customGradient: {
            start: customStart,
            end: customEnd,
            angleDeg: customAngle,
          },
          customBackgroundImage: customBgFile,
          bgBlur,
          bgDim,
          deviceScale,
          verticalOffset,
          shadowDepth,
          headline,
          subtitle,
          textTone,
          screenFit,
          browserUrl,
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
    device,
    finish,
    aspect,
    bgMode,
    preset,
    customStart,
    customEnd,
    customAngle,
    customBgFile,
    bgBlur,
    bgDim,
    deviceScale,
    verticalOffset,
    shadowDepth,
    headline,
    subtitle,
    textTone,
    screenFit,
    browserUrl,
  ]);

  const handleDownload = () => {
    if (!output) return;
    const a = document.createElement("a");
    a.href = output.url;
    a.download = `creatorbench-${device}-${aspect.replace(":", "x")}.png`;
    a.click();
    onRunComplete();
  };

  const handleReset = () => {
    setDevice("iphone-16-pro");
    setFinish("titanium-black");
    setAspect("16:9");
    setBgMode("preset");
    setPreset(MOCKUP_PRESETS[0]);
    setCustomStart("#1D1614");
    setCustomEnd("#DF8457");
    setCustomAngle(135);
    setCustomBgFile(null);
    setBgBlur(6);
    setBgDim(0.18);
    setDeviceScale(0.92);
    setVerticalOffset(0);
    setShadowDepth(32);
    setScreenFit("cover");
    setHeadline("Ship sharper product launches");
    setSubtitle("Studio hardware frames rendered 100% locally in your browser.");
    setTextTone("auto");
    setBrowserUrl("app.creatorbench.local");
  };

  return (
    <div className="mx-auto w-full max-w-[1220px] space-y-6 px-5 py-7 lg:px-9">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">
            Device Mockup Studio
          </h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            Wrap app and web screenshots in vector iPhone 16 Pro, MacBook Pro,
            iPad Pro, and browser frames with zero uploads.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-[5px] border border-hairline bg-surface px-3 py-2 text-[12px] font-medium text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink"
          >
            <RotateCcw size={13} />
            <span>Reset</span>
          </button>

          {file && (
            <button
              type="button"
              onClick={() => setFile(null)}
              className="inline-flex items-center gap-1.5 rounded-[5px] border border-hairline bg-surface px-3 py-2 text-[12px] font-medium text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink"
            >
              <X size={13} />
              <span>Use Demo UI</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-[5px] border border-hairline bg-surface px-3.5 py-2 text-[12px] font-medium text-ink transition-colors hover:border-hairline-strong hover:bg-surface-hover"
          >
            <Upload size={13} />
            <span>{file ? "Replace screenshot" : "Upload screenshot"}</span>
          </button>
          <input
            ref={fileInputRef}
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
      </div>

      {/* Main 2-column studio grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Controls Rail */}
        <div className="space-y-4 lg:col-span-4">
          {/* Device & Finish Card */}
          <div className="space-y-4 rounded-[6px] border border-hairline bg-surface p-4">
            <div>
              <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                Hardware Frame
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {DEVICE_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = device === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDevice(opt.id)}
                      className={`flex items-center gap-2 rounded-[4px] border px-2.5 py-2 text-[11.5px] font-medium transition-colors ${
                        active
                          ? "border-butter bg-butter font-semibold text-butter-ink"
                          : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                      }`}
                    >
                      <Icon size={13} />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                Device Finish
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {FINISH_LIST.map((f) => {
                  const active = finish === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFinish(f.id)}
                      className={`flex items-center justify-center gap-1.5 rounded-[4px] border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                        active
                          ? "border-butter bg-surface-elevated text-ink"
                          : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                      }`}
                    >
                      <span
                        className="h-3 w-3 shrink-0 rounded-full border border-white/20"
                        style={{ backgroundColor: f.swatch }}
                      />
                      <span className="truncate">
                        {f.label.split(" ")[1] ?? f.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {device === "browser" && (
              <div>
                <label className="mb-1 block text-[11.5px] text-ink-muted">
                  Browser Address Bar
                </label>
                <input
                  type="text"
                  value={browserUrl}
                  onChange={(e) => setBrowserUrl(e.target.value)}
                  placeholder="app.yourproduct.com"
                  className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 font-mono text-[12px] text-ink outline-none focus:border-butter"
                />
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                Aspect Ratio
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {ASPECT_OPTIONS.map((ratio) => (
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
          </div>

          {/* Backdrop Card */}
          <div className="space-y-4 rounded-[6px] border border-hairline bg-surface p-4">
            <div>
              <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                Backdrop
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { id: "transparent", label: "PNG" },
                    { id: "preset", label: "Presets" },
                    { id: "custom-gradient", label: "Gradient" },
                    { id: "image", label: "Wallpaper" },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setBgMode(m.id)}
                    className={`rounded-[4px] border py-1.5 text-[10.5px] font-medium transition-colors ${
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

            {bgMode === "transparent" && (
              <p className="rounded-[4px] border border-hairline bg-canvas px-3 py-2 text-[11.5px] text-ink-muted">
                Exports with a clean alpha-transparent background for Figma,
                Keynote, and landing pages.
              </p>
            )}

            {bgMode === "preset" && (
              <div className="grid grid-cols-3 gap-1.5">
                {MOCKUP_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPreset(p)}
                    className={`flex flex-col items-center gap-1 rounded-[4px] border p-1.5 text-[10px] transition-colors ${
                      preset.id === p.id
                        ? "border-butter bg-surface-elevated text-ink"
                        : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                    }`}
                  >
                    <span
                      className="h-6 w-full rounded-[3px]"
                      style={{
                        background: `linear-gradient(${p.angleDeg}deg, ${p.stops[0]}, ${p.stops[1]})`,
                      }}
                    />
                    <span className="truncate">{p.label}</span>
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
                    <span className="max-w-[170px] truncate">
                      {customBgFile ? customBgFile.name : "Upload wallpaper"}
                    </span>
                  </button>
                  {customBgFile && (
                    <button
                      type="button"
                      onClick={() => setCustomBgFile(null)}
                      title="Clear wallpaper"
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
          </div>

          {/* Framing & Copy Card */}
          <div className="space-y-4 rounded-[6px] border border-hairline bg-surface p-4">
            <label className="block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
              Framing & Shadow
            </label>

            <div>
              <div className="mb-1 flex justify-between text-[12px]">
                <span className="text-ink-muted">Device Scale</span>
                <span className="tabular-nums font-mono text-butter">
                  {Math.round(deviceScale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.55}
                max={1.15}
                step={0.02}
                value={deviceScale}
                onChange={(e) => setDeviceScale(Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-[12px]">
                <span className="text-ink-muted">Vertical Offset</span>
                <span className="tabular-nums font-mono text-butter">
                  {verticalOffset > 0 ? `+${verticalOffset}` : verticalOffset}px
                </span>
              </div>
              <input
                type="range"
                min={-180}
                max={180}
                step={6}
                value={verticalOffset}
                onChange={(e) => setVerticalOffset(Number(e.target.value))}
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

            {file && (
              <div className="flex items-center justify-between pt-1">
                <span className="text-[12px] text-ink-muted">Screen Fit</span>
                <div className="flex gap-1">
                  {(
                    [
                      { id: "cover", label: "Fill" },
                      { id: "contain", label: "Fit" },
                    ] as const
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setScreenFit(mode.id)}
                      className={`rounded-[4px] border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        screenFit === mode.id
                          ? "border-butter bg-butter font-semibold text-butter-ink"
                          : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2.5 border-t border-hairline pt-3.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                  App Store / Launch Copy
                </label>
                <div className="flex gap-1">
                  {(["auto", "light", "dark"] as const).map((tone) => (
                    <button
                      key={tone}
                      type="button"
                      onClick={() => setTextTone(tone)}
                      className={`rounded border px-1.5 py-0.5 font-mono text-[10px] capitalize transition-colors ${
                        textTone === tone
                          ? "border-butter bg-surface-elevated text-ink"
                          : "border-hairline bg-canvas text-ink-subtle hover:text-ink"
                      }`}
                    >
                      {tone}
                    </button>
                  ))}
                </div>
              </div>

              <input
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="Optional headline above device..."
                className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-[12px] text-ink placeholder:text-ink-subtle outline-none focus:border-butter"
              />
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Optional subtitle..."
                className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-[12px] text-ink placeholder:text-ink-subtle outline-none focus:border-butter"
              />
            </div>
          </div>

          {/* Primary Export CTA */}
          <button
            type="button"
            disabled={!output || rendering}
            onClick={handleDownload}
            className="flex w-full items-center justify-center gap-2 rounded-[5px] bg-butter px-4 py-2.5 text-[13px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover active:scale-[0.99] disabled:opacity-50"
          >
            {rendering ? (
              <RefreshCw size={14} className="animate-spin" />
            ) : (
              <Download size={14} />
            )}
            <span>Export High-Res PNG</span>
          </button>
        </div>

        {/* Right Preview Stage */}
        <div className="flex flex-col overflow-hidden rounded-[6px] border border-hairline bg-surface lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-4 py-2.5 text-[11px] text-ink-muted">
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate font-mono">
                {file ? file.name : "Built-in Demo UI (drop or paste screenshot)"}
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <kbd className="kbd-chip hidden items-center gap-1 rounded px-1.5 py-0.5 text-[10px] sm:inline-flex">
                <ClipboardPaste size={10} />
                <span>⌘V paste</span>
              </kbd>
              {output && (
                <span className="tabular-nums font-mono text-sage">
                  {output.width} × {output.height}px
                </span>
              )}
            </div>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const dropped = e.dataTransfer.files?.[0];
              if (dropped && dropped.type.startsWith("image/")) {
                setFile(dropped);
              }
            }}
            className={`relative flex min-h-[460px] flex-1 items-center justify-center bg-canvas bg-dot-grid p-5 transition-colors ${
              isDragging ? "ring-2 ring-inset ring-butter" : ""
            }`}
          >
            {output ? (
              <div
                className="relative flex items-center justify-center rounded-[4px] border border-hairline"
                style={
                  bgMode === "transparent"
                    ? {
                        backgroundImage:
                          "linear-gradient(45deg, rgba(128,128,128,0.16) 25%, transparent 25%), linear-gradient(-45deg, rgba(128,128,128,0.16) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(128,128,128,0.16) 75%), linear-gradient(-45deg, transparent 75%, rgba(128,128,128,0.16) 75%)",
                        backgroundSize: "16px 16px",
                        backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
                      }
                    : undefined
                }
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={output.url}
                  alt="Device mockup preview"
                  className="max-h-[600px] max-w-full rounded-[4px] object-contain"
                />
              </div>
            ) : (
              <span className="text-[12px] text-ink-subtle">
                Rendering device mockup locally...
              </span>
            )}

            {isDragging && (
              <div className="pointer-events-none absolute inset-3 flex items-center justify-center rounded-[5px] border border-dashed border-butter bg-canvas/85 text-[13px] font-semibold text-butter">
                Drop screenshot to place inside {DEVICE_OPTIONS.find((d) => d.id === device)?.label}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
