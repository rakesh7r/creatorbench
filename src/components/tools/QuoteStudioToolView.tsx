"use client";

import { useEffect, useRef, useState } from "react";
import {
  BadgeCheck,
  Check,
  Copy,
  Download,
  ImagePlus,
  Moon,
  RotateCcw,
  Star,
  Sun,
  Upload,
  X,
} from "lucide-react";
import {
  copyQuoteCardToClipboard,
  DEFAULT_QUOTE_CONFIG,
  drawQuoteCard,
  exportQuoteCardPng,
  getQuoteDimensions,
  loadImageFromFile,
  QUOTE_ACCENT_SWATCHES,
  QUOTE_GRADIENT_PRESETS,
  type QuoteAspect,
  type QuoteBackdropMode,
  type QuoteCardConfig,
  type QuoteFontStyle,
  type QuoteTemplate,
} from "@/lib/quote-studio";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

interface QuoteStudioToolViewProps {
  incomingPayload: IncomingPayload | null;
  onRunComplete: () => void;
}

type ControlTab = "content" | "style";

export function QuoteStudioToolView({
  incomingPayload,
  onRunComplete,
}: QuoteStudioToolViewProps) {
  const [config, setConfig] = useState<QuoteCardConfig>(() => ({
    ...DEFAULT_QUOTE_CONFIG,
    quote:
      incomingPayload?.kind === "text" && incomingPayload.text?.trim()
        ? incomingPayload.text.trim()
        : DEFAULT_QUOTE_CONFIG.quote,
  }));

  const [activeTab, setActiveTab] = useState<ControlTab>("content");
  const [avatarImage, setAvatarImage] = useState<HTMLImageElement | null>(null);
  const [avatarName, setAvatarName] = useState<string | null>(null);
  const [backdropImage, setBackdropImage] = useState<HTMLImageElement | null>(
    null
  );
  const [backdropName, setBackdropName] = useState<string | null>(null);

  const [exporting, setExporting] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">(
    "idle"
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const backdropInputRef = useRef<HTMLInputElement>(null);

  const dims = getQuoteDimensions(config.aspect);
  const exportScale = 2;

  const updateConfig = <K extends keyof QuoteCardConfig>(
    key: K,
    value: QuoteCardConfig[K]
  ) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  // Synchronous live Canvas preview render
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = dims.width;
    canvas.height = dims.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    drawQuoteCard(ctx, dims.width, dims.height, config, {
      avatarImage,
      backdropImage,
    });
  }, [config, avatarImage, backdropImage, dims.width, dims.height]);

  const handleAvatarUpload = async (file: File) => {
    try {
      const img = await loadImageFromFile(file);
      setAvatarImage(img);
      setAvatarName(file.name);
    } catch {
      setStatusMessage("Could not decode avatar image.");
    }
  };

  const handleBackdropUpload = async (file: File) => {
    try {
      const img = await loadImageFromFile(file);
      setBackdropImage(img);
      setBackdropName(file.name);
      updateConfig("backdropMode", "image");
    } catch {
      setStatusMessage("Could not decode backdrop image.");
    }
  };

  useIncomingPayload(incomingPayload, ({ kind, file }) => {
    if (kind === "image" && file) void handleBackdropUpload(file);
  });

  const handleExportPng = async () => {
    setExporting(true);
    setStatusMessage(null);
    try {
      const res = await exportQuoteCardPng(
        config,
        { avatarImage, backdropImage },
        exportScale
      );
      const a = document.createElement("a");
      a.href = res.url;
      a.download = `creatorbench-quote-${config.template}-${config.aspect.replace(":", "x")}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(res.url), 1000);
      onRunComplete();
    } catch {
      setStatusMessage("Failed to export PNG.");
    } finally {
      setExporting(false);
    }
  };

  const handleCopyImage = async () => {
    setStatusMessage(null);
    try {
      await copyQuoteCardToClipboard(
        config,
        { avatarImage, backdropImage },
        exportScale
      );
      setCopyState("copied");
      onRunComplete();
      setTimeout(() => setCopyState("idle"), 2000);
    } catch {
      setCopyState("error");
      setStatusMessage(
        "Clipboard image copy unavailable in this browser context. Use Export PNG."
      );
      setTimeout(() => setCopyState("idle"), 2500);
    }
  };

  const handleReset = () => {
    setConfig(DEFAULT_QUOTE_CONFIG);
    setAvatarImage(null);
    setAvatarName(null);
    setBackdropImage(null);
    setBackdropName(null);
    setStatusMessage(null);
  };

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-6 px-5 py-7 lg:px-9">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">
            Social Quote &amp; Testimonial Studio
          </h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            Turn tweets, customer reviews, and pull-quotes into high-DPI social
            cards — 100% locally in your browser.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-[5px] border border-hairline bg-surface px-3 py-2 text-[12px] font-medium text-ink-muted transition-colors hover:border-hairline-strong hover:bg-surface-hover hover:text-ink"
          >
            <RotateCcw size={13} />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={handleCopyImage}
            className="inline-flex items-center gap-1.5 rounded-[5px] border border-hairline bg-surface px-3.5 py-2 text-[12px] font-medium text-ink transition-colors hover:border-hairline-strong hover:bg-surface-hover"
          >
            {copyState === "copied" ? (
              <>
                <Check size={13} className="text-sage" />
                <span className="text-sage">Copied PNG</span>
              </>
            ) : (
              <>
                <Copy size={13} />
                <span>Copy Image</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={exporting}
            onClick={handleExportPng}
            className="inline-flex items-center gap-1.5 rounded-[5px] bg-butter px-4 py-2 text-[12px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover active:scale-[0.99] disabled:opacity-50"
          >
            <Download size={13} strokeWidth={2.2} />
            <span>{exporting ? "Exporting..." : "Export 2× PNG"}</span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="rounded-[5px] border border-hairline-strong bg-surface px-3.5 py-2 text-[12px] text-ink-muted">
          {statusMessage}
        </div>
      )}

      {/* Main Studio Grid */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left Controls */}
        <div className="space-y-4 lg:col-span-5">
          {/* Template & Surface Quick Bar */}
          <div className="space-y-3 rounded-[6px] border border-hairline bg-surface p-4">
            <div>
              <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                Card Template
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: "social", label: "Social Post" },
                    { id: "testimonial", label: "Testimonial" },
                    { id: "pull-quote", label: "Pull-Quote" },
                  ] as { id: QuoteTemplate; label: string }[]
                ).map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => updateConfig("template", tpl.id)}
                    className={`rounded-[4px] border py-1.5 text-[11.5px] font-medium transition-colors ${
                      config.template === tpl.id
                        ? "border-butter bg-butter font-semibold text-butter-ink"
                        : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                    }`}
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {/* Surface */}
              <div>
                <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                  Card Surface
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateConfig("surface", "dark")}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-[4px] border py-1.5 text-[11.5px] font-medium transition-colors ${
                      config.surface === "dark"
                        ? "border-butter bg-butter font-semibold text-butter-ink"
                        : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                    }`}
                  >
                    <Moon size={12} />
                    <span>Dark</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateConfig("surface", "light")}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-[4px] border py-1.5 text-[11.5px] font-medium transition-colors ${
                      config.surface === "light"
                        ? "border-butter bg-butter font-semibold text-butter-ink"
                        : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                    }`}
                  >
                    <Sun size={12} />
                    <span>Light</span>
                  </button>
                </div>
              </div>

              {/* Aspect Ratio */}
              <div>
                <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                  Aspect Ratio
                </label>
                <div className="grid grid-cols-3 gap-1">
                  {(["16:9", "4:5", "1:1"] as QuoteAspect[]).map((ratio) => (
                    <button
                      key={ratio}
                      type="button"
                      onClick={() => updateConfig("aspect", ratio)}
                      className={`rounded-[4px] border py-1.5 font-mono text-[11px] transition-colors ${
                        config.aspect === ratio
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
          </div>

          {/* Tabbed Editor Panel */}
          <div className="overflow-hidden rounded-[6px] border border-hairline bg-surface">
            <div className="grid grid-cols-2 border-b border-hairline bg-canvas p-1">
              <button
                type="button"
                onClick={() => setActiveTab("content")}
                className={`rounded-[4px] py-1.5 text-[12px] font-medium transition-colors ${
                  activeTab === "content"
                    ? "bg-surface text-ink shadow-xs"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                Content &amp; Author
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("style")}
                className={`rounded-[4px] py-1.5 text-[12px] font-medium transition-colors ${
                  activeTab === "style"
                    ? "bg-surface text-ink shadow-xs"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                Backdrop &amp; Typography
              </button>
            </div>

            {activeTab === "content" ? (
              <div className="space-y-4 p-4">
                {/* Quote Body */}
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                      Quote Text
                    </label>
                    <span className="tabular-nums font-mono text-[10px] text-ink-subtle">
                      {config.quote.length} chars
                    </span>
                  </div>
                  <textarea
                    rows={4}
                    value={config.quote}
                    onChange={(e) => updateConfig("quote", e.target.value)}
                    placeholder="Write your post, testimonial, or pull-quote..."
                    className="w-full resize-y rounded-[4px] border border-hairline bg-canvas px-3 py-2 text-[13px] leading-[1.5] text-ink outline-none focus:border-butter"
                  />
                </div>

                {/* Author + Avatar Upload */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                      Author Name
                    </label>
                    <input
                      type="text"
                      value={config.authorName}
                      onChange={(e) =>
                        updateConfig("authorName", e.target.value)
                      }
                      className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-[12.5px] text-ink outline-none focus:border-butter"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                      Avatar Photo
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => avatarInputRef.current?.click()}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-[12px] font-medium text-ink transition-colors hover:border-butter"
                      >
                        <Upload size={12} />
                        <span className="max-w-[120px] truncate">
                          {avatarName ?? "Upload photo"}
                        </span>
                      </button>
                      {avatarImage && (
                        <button
                          type="button"
                          onClick={() => {
                            setAvatarImage(null);
                            setAvatarName(null);
                          }}
                          title="Remove avatar"
                          className="rounded-[4px] border border-hairline bg-canvas p-1.5 text-ink-muted hover:text-ink"
                        >
                          <X size={13} />
                        </button>
                      )}
                    </div>
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleAvatarUpload(f);
                        e.target.value = "";
                      }}
                    />
                  </div>
                </div>

                {/* Template-Specific Fields */}
                {config.template === "social" && (
                  <>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                          Handle
                        </label>
                        <input
                          type="text"
                          value={config.handle}
                          onChange={(e) =>
                            updateConfig("handle", e.target.value)
                          }
                          className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 font-mono text-[12px] text-ink outline-none focus:border-butter"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                          Timestamp
                        </label>
                        <input
                          type="text"
                          value={config.timestamp}
                          onChange={(e) =>
                            updateConfig("timestamp", e.target.value)
                          }
                          placeholder="10:42 AM · Apr 14, 2026"
                          className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-[12px] text-ink outline-none focus:border-butter"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[5px] border border-hairline bg-canvas px-3 py-2">
                      <button
                        type="button"
                        onClick={() =>
                          updateConfig("verified", !config.verified)
                        }
                        className={`inline-flex items-center gap-1.5 rounded-[4px] border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                          config.verified
                            ? "border-butter bg-butter text-butter-ink"
                            : "border-hairline bg-surface text-ink-muted hover:text-ink"
                        }`}
                      >
                        <BadgeCheck size={13} />
                        <span>Verified Badge</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          updateConfig("showMetrics", !config.showMetrics)
                        }
                        className={`inline-flex items-center gap-1.5 rounded-[4px] border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                          config.showMetrics
                            ? "border-butter bg-butter text-butter-ink"
                            : "border-hairline bg-surface text-ink-muted hover:text-ink"
                        }`}
                      >
                        <span>Engagement Row</span>
                      </button>
                    </div>

                    {config.showMetrics && (
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="mb-1 block text-[10.5px] text-ink-subtle">
                            Likes
                          </label>
                          <input
                            type="text"
                            value={config.likes}
                            onChange={(e) =>
                              updateConfig("likes", e.target.value)
                            }
                            className="w-full rounded-[4px] border border-hairline bg-canvas px-2 py-1 font-mono text-[12px] text-ink outline-none focus:border-butter"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10.5px] text-ink-subtle">
                            Reposts
                          </label>
                          <input
                            type="text"
                            value={config.reposts}
                            onChange={(e) =>
                              updateConfig("reposts", e.target.value)
                            }
                            className="w-full rounded-[4px] border border-hairline bg-canvas px-2 py-1 font-mono text-[12px] text-ink outline-none focus:border-butter"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10.5px] text-ink-subtle">
                            Replies
                          </label>
                          <input
                            type="text"
                            value={config.replies}
                            onChange={(e) =>
                              updateConfig("replies", e.target.value)
                            }
                            className="w-full rounded-[4px] border border-hairline bg-canvas px-2 py-1 font-mono text-[12px] text-ink outline-none focus:border-butter"
                          />
                        </div>
                      </div>
                    )}
                  </>
                )}

                {config.template === "testimonial" && (
                  <>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                        Customer Role &amp; Company
                      </label>
                      <input
                        type="text"
                        value={config.role}
                        onChange={(e) => updateConfig("role", e.target.value)}
                        placeholder="Head of Design, Acme Co."
                        className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-[12.5px] text-ink outline-none focus:border-butter"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                        Star Rating
                      </label>
                      <div className="flex items-center gap-1.5">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => updateConfig("rating", n)}
                            aria-label={`Set ${n} star rating`}
                            className={`flex h-8 w-8 items-center justify-center rounded-[4px] border transition-colors ${
                              n <= config.rating
                                ? "border-butter bg-surface-elevated text-butter"
                                : "border-hairline bg-canvas text-ink-subtle hover:text-ink"
                            }`}
                          >
                            <Star
                              size={14}
                              fill={
                                n <= config.rating ? "currentColor" : "none"
                              }
                            />
                          </button>
                        ))}
                        <span className="ml-2 tabular-nums font-mono text-[11px] text-ink-muted">
                          {config.rating}.0 / 5.0
                        </span>
                      </div>
                    </div>
                  </>
                )}

                {config.template === "pull-quote" && (
                  <div>
                    <label className="mb-1 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                      Role / Source Attribution
                    </label>
                    <input
                      type="text"
                      value={config.role}
                      onChange={(e) => updateConfig("role", e.target.value)}
                      placeholder="Design Engineer, Studio North"
                      className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-[12.5px] text-ink outline-none focus:border-butter"
                    />
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4 p-4">
                {/* Backdrop Mode */}
                <div>
                  <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                    Backdrop Source
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "preset", label: "Presets" },
                        { id: "custom-gradient", label: "2-Color" },
                        { id: "image", label: "Wallpaper" },
                      ] as { id: QuoteBackdropMode; label: string }[]
                    ).map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => updateConfig("backdropMode", mode.id)}
                        className={`rounded-[4px] border py-1.5 text-[11.5px] font-medium transition-colors ${
                          config.backdropMode === mode.id
                            ? "border-butter bg-butter font-semibold text-butter-ink"
                            : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                </div>

                {config.backdropMode === "preset" && (
                  <div className="grid grid-cols-3 gap-1.5">
                    {QUOTE_GRADIENT_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => updateConfig("presetId", preset.id)}
                        className={`flex flex-col items-center gap-1 rounded-[4px] border p-1.5 text-[10px] transition-colors ${
                          config.presetId === preset.id
                            ? "border-butter bg-surface-elevated text-ink"
                            : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                        }`}
                      >
                        <span
                          className="h-6 w-full rounded-[3px]"
                          style={{
                            background: `linear-gradient(${preset.angleDeg}deg, ${preset.stops[0]}, ${preset.stops[1]})`,
                          }}
                        />
                        <span className="truncate">{preset.label}</span>
                      </button>
                    ))}
                  </div>
                )}

                {config.backdropMode === "custom-gradient" && (
                  <div className="space-y-3 rounded-[5px] border border-hairline bg-canvas p-3">
                    <div className="grid grid-cols-2 gap-3 text-[11.5px]">
                      <label className="flex items-center justify-between gap-2 text-ink-muted">
                        <span>Start</span>
                        <input
                          type="color"
                          value={config.customGradientStart}
                          onChange={(e) =>
                            updateConfig("customGradientStart", e.target.value)
                          }
                          className="h-6 w-9 cursor-pointer rounded border border-hairline bg-transparent"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-2 text-ink-muted">
                        <span>End</span>
                        <input
                          type="color"
                          value={config.customGradientEnd}
                          onChange={(e) =>
                            updateConfig("customGradientEnd", e.target.value)
                          }
                          className="h-6 w-9 cursor-pointer rounded border border-hairline bg-transparent"
                        />
                      </label>
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between text-[11.5px]">
                        <span className="text-ink-muted">Angle</span>
                        <span className="tabular-nums font-mono text-butter">
                          {config.customGradientAngle}°
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={360}
                        step={15}
                        value={config.customGradientAngle}
                        onChange={(e) =>
                          updateConfig(
                            "customGradientAngle",
                            Number(e.target.value)
                          )
                        }
                        className="w-full"
                      />
                    </div>
                  </div>
                )}

                {config.backdropMode === "image" && (
                  <div className="space-y-3 rounded-[5px] border border-hairline bg-canvas p-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => backdropInputRef.current?.click()}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[4px] border border-hairline bg-surface py-1.5 text-[11.5px] font-medium text-ink transition-colors hover:border-butter"
                      >
                        <ImagePlus size={13} />
                        <span className="max-w-[180px] truncate">
                          {backdropName ?? "Upload backdrop wallpaper"}
                        </span>
                      </button>
                      {backdropImage && (
                        <button
                          type="button"
                          onClick={() => {
                            setBackdropImage(null);
                            setBackdropName(null);
                          }}
                          title="Clear wallpaper"
                          className="rounded-[4px] border border-hairline p-1.5 text-ink-muted hover:text-ink"
                        >
                          <X size={12} />
                        </button>
                      )}
                      <input
                        ref={backdropInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleBackdropUpload(f);
                          e.target.value = "";
                        }}
                      />
                    </div>

                    <div>
                      <div className="mb-1 flex justify-between text-[11.5px]">
                        <span className="text-ink-muted">Backdrop Blur</span>
                        <span className="tabular-nums font-mono text-butter">
                          {config.bgBlur}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={24}
                        step={2}
                        value={config.bgBlur}
                        onChange={(e) =>
                          updateConfig("bgBlur", Number(e.target.value))
                        }
                        className="w-full"
                      />
                    </div>

                    <div>
                      <div className="mb-1 flex justify-between text-[11.5px]">
                        <span className="text-ink-muted">Dim Overlay</span>
                        <span className="tabular-nums font-mono text-butter">
                          {Math.round(config.bgDim * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={0.75}
                        step={0.05}
                        value={config.bgDim}
                        onChange={(e) =>
                          updateConfig("bgDim", Number(e.target.value))
                        }
                        className="w-full"
                      />
                    </div>
                  </div>
                )}

                {/* Font Style */}
                <div>
                  <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                    Typography
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "sans", label: "Sans" },
                        { id: "serif", label: "Serif" },
                        { id: "mono", label: "Mono" },
                      ] as { id: QuoteFontStyle; label: string }[]
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => updateConfig("fontStyle", f.id)}
                        className={`rounded-[4px] border py-1.5 text-[11.5px] font-medium transition-colors ${
                          config.fontStyle === f.id
                            ? "border-butter bg-butter font-semibold text-butter-ink"
                            : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Accent Color */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                      Accent Color
                    </label>
                    <span className="font-mono text-[10.5px] uppercase text-ink-muted">
                      {config.accentColor}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {QUOTE_ACCENT_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => updateConfig("accentColor", hex)}
                        aria-label={`Select accent ${hex}`}
                        className={`h-6 w-6 rounded-full border transition-transform hover:scale-105 ${
                          config.accentColor.toLowerCase() === hex.toLowerCase()
                            ? "border-ink ring-2 ring-butter/60"
                            : "border-hairline"
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                    <input
                      type="color"
                      value={config.accentColor}
                      onChange={(e) =>
                        updateConfig("accentColor", e.target.value)
                      }
                      aria-label="Custom accent color"
                      className="ml-auto h-6 w-9 cursor-pointer rounded border border-hairline bg-transparent"
                    />
                  </div>
                </div>

                {/* Card Radius & Shadow */}
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <div className="mb-1 flex justify-between text-[11.5px]">
                      <span className="text-ink-muted">Card Radius</span>
                      <span className="tabular-nums font-mono text-butter">
                        {config.cardRadius}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={8}
                      max={32}
                      step={2}
                      value={config.cardRadius}
                      onChange={(e) =>
                        updateConfig("cardRadius", Number(e.target.value))
                      }
                      className="w-full"
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-[11.5px]">
                      <span className="text-ink-muted">Shadow</span>
                      <span className="tabular-nums font-mono text-butter">
                        {config.shadowDepth}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={48}
                      step={4}
                      value={config.shadowDepth}
                      onChange={(e) =>
                        updateConfig("shadowDepth", Number(e.target.value))
                      }
                      className="w-full"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Live Preview */}
        <div className="flex flex-col overflow-hidden rounded-[6px] border border-hairline bg-surface lg:sticky lg:top-16 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-hairline px-4 py-2.5 text-[11px] text-ink-muted">
            <span className="flex items-center gap-2 font-mono">
              <span className="h-1.5 w-1.5 rounded-full bg-sage" />
              <span>Live Canvas Preview</span>
            </span>
            <span className="tabular-nums font-mono text-sage">
              {dims.width * exportScale} × {dims.height * exportScale}px (2×
              PNG)
            </span>
          </div>

          <div className="flex min-h-[420px] items-center justify-center bg-canvas bg-dot-grid p-5 sm:p-7">
            <canvas
              ref={canvasRef}
              className="max-h-[540px] w-auto max-w-full rounded-[4px] border border-hairline object-contain shadow-sm"
            />
          </div>

          <div className="flex items-center justify-between border-t border-hairline bg-surface px-4 py-2 text-[11px] text-ink-subtle">
            <span>Zero watermarks · Rendered locally on HTML5 Canvas</span>
            <span className="font-mono uppercase">{config.aspect}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
