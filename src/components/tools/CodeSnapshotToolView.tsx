"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  Download,
  ImagePlus,
  RefreshCw,
  RotateCcw,
  X,
} from "lucide-react";
import {
  CODE_BACKGROUNDS,
  CODE_LANGUAGES,
  CODE_THEMES,
  renderCodeSnapshotCanvas,
  type CodeAspect,
  type CodeBackground,
  type CodeBgMode,
  type CodeLanguage,
  type CodeTheme,
  type CodeWindowFrame,
} from "@/lib/code-snapshot";
import type { IncomingPayload } from "@/types/workbench";

interface CodeSnapshotToolViewProps {
  incomingPayload: IncomingPayload | null;
  onRunComplete: () => void;
}

type ControlTab = "style" | "backdrop" | "frame";

export function CodeSnapshotToolView({
  incomingPayload,
  onRunComplete,
}: CodeSnapshotToolViewProps) {
  const defaultLang = CODE_LANGUAGES[0];

  const [language, setLanguage] = useState<CodeLanguage>(defaultLang.id);
  const [code, setCode] = useState<string>(() =>
    incomingPayload?.kind === "text" && incomingPayload.text?.trim()
      ? incomingPayload.text
      : defaultLang.sample
  );
  const [filename, setFilename] = useState<string>(defaultLang.defaultFilename);

  const [controlTab, setControlTab] = useState<ControlTab>("style");
  const [theme, setTheme] = useState<CodeTheme>(CODE_THEMES[0]);
  const [useCustomAccent, setUseCustomAccent] = useState(false);
  const [customAccent, setCustomAccent] = useState("#DF8457");

  const [showLineNumbers, setShowLineNumbers] = useState(true);
  const [enableDiff, setEnableDiff] = useState(true);
  const [focusLines, setFocusLines] = useState("");
  const [fontSize, setFontSize] = useState(15);

  const [bgMode, setBgMode] = useState<CodeBgMode>("preset");
  const [background, setBackground] = useState<CodeBackground>(
    CODE_BACKGROUNDS[0]
  );
  const [customStart, setCustomStart] = useState("#1D1614");
  const [customEnd, setCustomEnd] = useState("#DF8457");
  const [customAngle, setCustomAngle] = useState(135);
  const [customBgFile, setCustomBgFile] = useState<File | null>(null);
  const [bgBlur, setBgBlur] = useState(4);
  const [bgDim, setBgDim] = useState(0.18);

  const [aspect, setAspect] = useState<CodeAspect>("auto");
  const [windowFrame, setWindowFrame] = useState<CodeWindowFrame>("macos");
  const [padding, setPadding] = useState(56);
  const [borderRadius, setBorderRadius] = useState(12);
  const [shadowDepth, setShadowDepth] = useState(32);

  const [rendering, setRendering] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">(
    "idle"
  );
  const [output, setOutput] = useState<{
    blob: Blob;
    url: string;
    width: number;
    height: number;
  } | null>(null);

  const bgInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    let urlToRevoke: string | null = null;

    const timer = window.setTimeout(async () => {
      setRendering(true);
      try {
        const res = await renderCodeSnapshotCanvas({
          code,
          language,
          theme,
          customAccent: useCustomAccent ? customAccent : null,
          filename,
          windowFrame,
          showLineNumbers,
          enableDiff,
          focusLines,
          fontSize,
          padding,
          borderRadius,
          shadowDepth,
          aspect,
          backgroundMode: bgMode,
          background,
          customGradient: {
            start: customStart,
            end: customEnd,
            angleDeg: customAngle,
          },
          customBackgroundImage: customBgFile,
          bgBlur,
          bgDim,
          scale: 2,
        });

        if (cancelled) {
          URL.revokeObjectURL(res.url);
          return;
        }
        urlToRevoke = res.url;
        setOutput(res);
      } finally {
        if (!cancelled) setRendering(false);
      }
    }, 60);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (urlToRevoke) URL.revokeObjectURL(urlToRevoke);
    };
  }, [
    code,
    language,
    theme,
    useCustomAccent,
    customAccent,
    filename,
    windowFrame,
    showLineNumbers,
    enableDiff,
    focusLines,
    fontSize,
    padding,
    borderRadius,
    shadowDepth,
    aspect,
    bgMode,
    background,
    customStart,
    customEnd,
    customAngle,
    customBgFile,
    bgBlur,
    bgDim,
  ]);

  const handleLanguageChange = (nextLang: CodeLanguage) => {
    const prevDef = CODE_LANGUAGES.find((l) => l.id === language);
    const nextDef = CODE_LANGUAGES.find((l) => l.id === nextLang);
    setLanguage(nextLang);
    if (nextDef) {
      if (!filename.trim() || filename === prevDef?.defaultFilename) {
        setFilename(nextDef.defaultFilename);
      }
      if (!code.trim() || code === prevDef?.sample) {
        setCode(nextDef.sample);
      }
    }
  };

  const handleLoadSample = () => {
    const langDef = CODE_LANGUAGES.find((l) => l.id === language);
    if (!langDef) return;
    setCode(langDef.sample);
    setFilename(langDef.defaultFilename);
  };

  const handleDownload = () => {
    if (!output) return;
    const base =
      filename
        .trim()
        .replace(/[^a-zA-Z0-9._-]+/g, "-")
        .replace(/^-+|-+$/g, "") || "code-snapshot";
    const a = document.createElement("a");
    a.href = output.url;
    a.download = `${base}-2x.png`;
    a.click();
    onRunComplete();
  };

  const handleCopyImage = async () => {
    if (!output) return;
    try {
      if (
        typeof navigator === "undefined" ||
        !navigator.clipboard ||
        typeof ClipboardItem === "undefined"
      ) {
        throw new Error("Clipboard image API unavailable");
      }
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": output.blob }),
      ]);
      setCopyState("copied");
      onRunComplete();
    } catch {
      setCopyState("error");
    } finally {
      window.setTimeout(() => setCopyState("idle"), 2000);
    }
  };

  const handleCodeKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const nextValue = code.slice(0, start) + "  " + code.slice(end);
      setCode(nextValue);
      window.requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 2;
      });
    }
  };

  const lineCount = code.split("\n").length;

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-6 px-5 py-7 lg:px-9">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">
            Code Snapshot Studio
          </h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            Turn snippets into crisp 2× Retina syntax cards with git diffs,
            focus lines, and custom wallpapers — 100% locally.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!output || rendering}
            onClick={handleCopyImage}
            className="inline-flex items-center gap-1.5 rounded-[5px] border border-hairline bg-surface px-3.5 py-2 text-[12px] font-medium text-ink transition-colors hover:border-hairline-strong hover:bg-surface-hover disabled:opacity-50"
          >
            {copyState === "copied" ? (
              <>
                <Check size={13} className="text-sage" />
                <span className="text-sage">Copied PNG</span>
              </>
            ) : copyState === "error" ? (
              <span>Clipboard blocked</span>
            ) : (
              <>
                <Copy size={13} />
                <span>Copy PNG</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={!output || rendering}
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 rounded-[5px] bg-butter px-3.5 py-2 text-[12px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover disabled:opacity-50"
          >
            {rendering ? (
              <RefreshCw size={13} className="animate-spin" />
            ) : (
              <Download size={13} />
            )}
            <span>Export 2× PNG</span>
          </button>
        </div>
      </div>

      {/* Main 2-column Studio */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Controls */}
        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-[6px] border border-hairline bg-surface p-4 space-y-4">
            {/* Control Section Tabs */}
            <div className="grid grid-cols-3 gap-1 rounded-[5px] border border-hairline bg-canvas p-1">
              {(
                [
                  { id: "style", label: "Style" },
                  { id: "backdrop", label: "Backdrop" },
                  { id: "frame", label: "Frame" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setControlTab(tab.id)}
                  className={`rounded-[4px] py-1.5 text-[11.5px] font-medium transition-colors ${
                    controlTab === tab.id
                      ? "bg-butter font-semibold text-butter-ink"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {controlTab === "style" && (
              <div className="space-y-4">
                {/* Syntax Themes */}
                <div>
                  <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                    Syntax Theme
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {CODE_THEMES.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTheme(t)}
                        className={`flex items-center gap-2 rounded-[4px] border px-2.5 py-2 text-left text-[11px] transition-colors ${
                          theme.id === t.id
                            ? "border-butter bg-surface-elevated font-medium text-ink"
                            : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                        }`}
                      >
                        <span
                          className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border border-white/15"
                          style={{ backgroundColor: t.cardBg }}
                        >
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: t.accent }}
                          />
                        </span>
                        <span className="truncate">{t.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Custom Accent Override */}
                <div className="flex items-center justify-between rounded-[5px] border border-hairline bg-canvas px-3 py-2">
                  <label className="flex cursor-pointer items-center gap-2 text-[12px] text-ink-muted">
                    <input
                      type="checkbox"
                      checked={useCustomAccent}
                      onChange={(e) => setUseCustomAccent(e.target.checked)}
                      className="accent-butter"
                    />
                    <span>Custom Accent</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10.5px] text-ink-subtle">
                      {useCustomAccent ? customAccent.toUpperCase() : "Theme"}
                    </span>
                    <input
                      type="color"
                      value={customAccent}
                      onChange={(e) => {
                        setCustomAccent(e.target.value);
                        setUseCustomAccent(true);
                      }}
                      className="h-6 w-8 cursor-pointer rounded border border-hairline bg-transparent"
                    />
                  </div>
                </div>

                {/* Line Numbers & Git Diff Toggles */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setShowLineNumbers((v) => !v)}
                    className={`rounded-[4px] border px-2.5 py-2 text-[11.5px] font-medium transition-colors ${
                      showLineNumbers
                        ? "border-butter bg-butter font-semibold text-butter-ink"
                        : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                    }`}
                  >
                    Line Numbers: {showLineNumbers ? "On" : "Off"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEnableDiff((v) => !v)}
                    className={`rounded-[4px] border px-2.5 py-2 text-[11.5px] font-medium transition-colors ${
                      enableDiff
                        ? "border-butter bg-butter font-semibold text-butter-ink"
                        : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                    }`}
                  >
                    Git Diff (+/-): {enableDiff ? "On" : "Off"}
                  </button>
                </div>

                {/* Focus Lines */}
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-[12px] text-ink-muted">
                      Focus Lines
                    </label>
                    {focusLines && (
                      <button
                        type="button"
                        onClick={() => setFocusLines("")}
                        className="text-[10.5px] text-ink-subtle hover:text-ink"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={focusLines}
                    onChange={(e) => setFocusLines(e.target.value)}
                    placeholder="e.g. 2, 5-7 (dims other lines)"
                    className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 font-mono text-[12px] text-ink placeholder:text-ink-subtle outline-none focus:border-butter"
                  />
                </div>

                {/* Font Size */}
                <div>
                  <div className="mb-1 flex justify-between text-[12px]">
                    <span className="text-ink-muted">Font Size</span>
                    <span className="tabular-nums font-mono text-butter">
                      {fontSize}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={12}
                    max={22}
                    step={1}
                    value={fontSize}
                    onChange={(e) => setFontSize(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
              </div>
            )}

            {controlTab === "backdrop" && (
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                    Backdrop Type
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "preset", label: "Presets" },
                        { id: "custom-gradient", label: "Gradient" },
                        { id: "image", label: "Wallpaper" },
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
                    {CODE_BACKGROUNDS.map((bg) => (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() => setBackground(bg)}
                        className={`flex flex-col items-center gap-1 rounded-[4px] border p-1.5 text-[10px] transition-colors ${
                          background.id === bg.id
                            ? "border-butter bg-surface-elevated text-ink"
                            : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                        }`}
                      >
                        <span
                          className="h-6 w-full rounded-[3px]"
                          style={{
                            background: `linear-gradient(${bg.angleDeg}deg, ${bg.stops[0]}, ${bg.stops[1]})`,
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
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[4px] border border-hairline bg-surface py-1.5 text-[11.5px] font-medium text-ink transition-colors hover:border-butter"
                      >
                        <ImagePlus size={13} />
                        <span className="max-w-[160px] truncate">
                          {customBgFile
                            ? customBgFile.name
                            : "Upload wallpaper"}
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
            )}

            {controlTab === "frame" && (
              <div className="space-y-4">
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
                    Window Chrome
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "macos", label: "macOS" },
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

                {windowFrame !== "none" && (
                  <div>
                    <label className="mb-1 block text-[12px] text-ink-muted">
                      Filename / Tab Title
                    </label>
                    <input
                      type="text"
                      value={filename}
                      onChange={(e) => setFilename(e.target.value)}
                      placeholder="index.ts"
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
                    max={128}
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
            )}
          </div>

          {/* Primary Export Actions */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!output || rendering}
              onClick={handleCopyImage}
              className="flex items-center justify-center gap-1.5 rounded-[5px] border border-hairline bg-surface px-3 py-2.5 text-[12.5px] font-medium text-ink transition-colors hover:border-hairline-strong hover:bg-surface-hover disabled:opacity-50"
            >
              {copyState === "copied" ? (
                <>
                  <Check size={13} className="text-sage" />
                  <span className="text-sage">Copied</span>
                </>
              ) : (
                <>
                  <Copy size={13} />
                  <span>Copy PNG</span>
                </>
              )}
            </button>
            <button
              type="button"
              disabled={!output || rendering}
              onClick={handleDownload}
              className="flex items-center justify-center gap-1.5 rounded-[5px] bg-butter px-3 py-2.5 text-[12.5px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover disabled:opacity-50"
            >
              {rendering ? (
                <RefreshCw size={13} className="animate-spin" />
              ) : (
                <Download size={13} />
              )}
              <span>Download 2×</span>
            </button>
          </div>
        </div>

        {/* Right Live Preview & Code Editor */}
        <div className="space-y-4 lg:col-span-8">
          {/* Live High-DPI Preview */}
          <div className="flex flex-col overflow-hidden rounded-[6px] border border-hairline bg-surface">
            <div className="flex items-center justify-between border-b border-hairline px-4 py-2 text-[11px] text-ink-muted">
              <div className="flex items-center gap-2 min-w-0">
                <span className="truncate font-mono text-ink">
                  {filename.trim() || "untitled"}
                </span>
                <span className="rounded border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-ink-subtle">
                  {theme.label}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {rendering && (
                  <RefreshCw size={11} className="animate-spin text-ink-subtle" />
                )}
                {output && (
                  <span className="tabular-nums font-mono text-sage">
                    {output.width} × {output.height}px · 2×
                  </span>
                )}
              </div>
            </div>

            <div className="flex min-h-[340px] items-center justify-center bg-canvas bg-dot-grid p-5">
              {output ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={output.url}
                  alt="Code snapshot live preview"
                  className="max-h-[440px] max-w-full rounded-[4px] border border-hairline object-contain"
                />
              ) : (
                <span className="text-[12px] text-ink-subtle">
                  Rendering 2× snapshot locally...
                </span>
              )}
            </div>
          </div>

          {/* Code Editor */}
          <div className="overflow-hidden rounded-[6px] border border-hairline bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-3.5 py-2">
              <div className="flex flex-wrap items-center gap-1">
                {CODE_LANGUAGES.map((lang) => (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => handleLanguageChange(lang.id)}
                    className={`rounded-[4px] px-2 py-1 font-mono text-[10.5px] transition-colors ${
                      language === lang.id
                        ? "bg-butter font-semibold text-butter-ink"
                        : "text-ink-muted hover:bg-surface-hover hover:text-ink"
                    }`}
                  >
                    {lang.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleLoadSample}
                className="inline-flex items-center gap-1 rounded-[4px] border border-hairline bg-canvas px-2 py-1 text-[10.5px] text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink"
              >
                <RotateCcw size={11} />
                <span>Reset sample</span>
              </button>
            </div>

            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={handleCodeKeyDown}
              spellCheck={false}
              rows={10}
              placeholder="Paste or type your code here..."
              className="block w-full resize-y bg-canvas px-4 py-3 font-mono text-[12.5px] leading-[1.6] text-ink placeholder:text-ink-subtle outline-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline bg-surface px-3.5 py-2 text-[11px] text-ink-subtle">
              <span>
                Tip: Prefix lines with <code className="font-mono text-sage">+</code> or{" "}
                <code className="font-mono text-ink-muted">-</code> for git diff highlights.
              </span>
              <span className="tabular-nums font-mono">
                {lineCount} {lineCount === 1 ? "line" : "lines"} · {code.length} chars
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
