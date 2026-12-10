"use client";

import { Clock, Download, FileText, Subtitles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type {
  ExportFormat,
  ExportSettings,
  SubtitleStyleConfig,
  SubtitleStylePreset,
} from "@/types/video-editor";

export interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  settings: ExportSettings;
  onChangeSettings: (next: ExportSettings) => void;
  totalDurationSec: number;
  onStartExport: (
    onProgress: (info: {
      phase: string;
      percent: number;
      detail: string;
    }) => void,
    signal: AbortSignal,
  ) => Promise<{ url: string; filename: string; bytes: number }>;
  subtitleCount?: number;
  subtitleStyle?: SubtitleStyleConfig;
  onDownloadSrt?: () => void;
  onDownloadVtt?: () => void;
}

interface ExportResult {
  url: string;
  filename: string;
  bytes: number;
  format: ExportFormat;
  burnedSubtitles: boolean;
}

type ExportStatus = "idle" | "exporting" | "done" | "error";

const FORMATS: { value: ExportFormat; label: string }[] = [
  { value: "mp4", label: "MP4 · H.264" },
  { value: "webm", label: "WebM" },
  { value: "gif", label: "GIF" },
];

const RESOLUTION_LABELS: Record<ExportSettings["resolution"], string> = {
  "720p": "720p",
  "1080p": "1080p",
  "2k": "2K",
  "4k": "4K",
};

const RESOLUTIONS: { value: ExportSettings["resolution"]; label: string }[] = (
  ["720p", "1080p", "2k", "4k"] as const
).map((value) => ({ value, label: RESOLUTION_LABELS[value] }));

const FRAME_RATES: { value: ExportSettings["fps"]; label: string }[] = [
  { value: 30, label: "30" },
  { value: 60, label: "60" },
];

const QUALITIES: { value: ExportSettings["quality"]; label: string }[] = [
  { value: "high", label: "High" },
  { value: "balanced", label: "Balanced" },
  { value: "compact", label: "Compact" },
];

const SUBTITLE_PRESET_LABELS: Record<SubtitleStylePreset, string> = {
  "bold-pop": "Bold Pop",
  pill: "Pill",
  minimal: "Minimal",
  cinema: "Cinema",
};

function formatElapsedClock(totalSec: number): string {
  const safe = Number.isFinite(totalSec) && totalSec > 0 ? Math.floor(totalSec) : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function formatRemainingEta(
  elapsedSec: number,
  progressPct: number,
): string {
  if (progressPct >= 98) return "Almost done…";
  if (progressPct < 3 || elapsedSec < 1.5) return "Calculating…";
  const remainingSec = Math.max(
    1,
    Math.round((elapsedSec * (100 - progressPct)) / progressPct),
  );
  if (remainingSec < 60) {
    return `~${remainingSec}s left`;
  }
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  return secs > 0 ? `~${mins}m ${secs}s left` : `~${mins}m left`;
}

function formatCueCount(count: number): string {
  return `${count} ${count === 1 ? "cue" : "cues"}`;
}

function formatDuration(totalSec: number): string {
  if (!Number.isFinite(totalSec) || totalSec < 0) return "0s";
  if (totalSec < 60) {
    const digits = totalSec >= 10 ? 1 : 2;
    return `${totalSec.toFixed(digits)}s`;
  }
  const minutes = Math.floor(totalSec / 60);
  const seconds = Math.floor(totalSec % 60);
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function formatExactSize(bytes: number): string {
  const exact = `${new Intl.NumberFormat("en-US").format(Math.max(0, Math.round(bytes)))} bytes`;
  if (bytes < 1024) return exact;
  const units = ["KB", "MB", "GB"] as const;
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  const digits = value >= 10 ? 1 : 2;
  return `${exact} (${value.toFixed(digits)} ${units[unitIndex]})`;
}

function phaseLabel(phase: string): string {
  switch (phase) {
    case "initializing":
      return "Preparing encoder";
    case "loading-ffmpeg":
      return "Loading FFmpeg";
    case "encoding-audio":
      return "Encoding audio";
    case "finalizing":
      return "Finalizing";
    case "rendering-frames":
      return "Rendering frames";
    case "encoding":
      return "Encoding";
    case "done":
      return "Finished";
    default:
      return phase || "Working";
  }
}

function outputSummary(settings: ExportSettings, totalDurationSec: number): string {
  const duration = formatDuration(totalDurationSec);
  if (settings.format === "gif") {
    return `GIF · 640px wide · 12 fps · ${duration}`;
  }
  const formatLabel = settings.format === "mp4" ? "MP4" : "WebM";
  const quality =
    settings.quality === "high"
      ? "High"
      : settings.quality === "compact"
        ? "Compact"
        : "Balanced";
  const resolution = RESOLUTION_LABELS[settings.resolution] ?? settings.resolution;
  return `${formatLabel} · ${resolution} · ${settings.fps} fps · ${quality} · ${duration}`;
}

function ChoiceRow<T extends string | number>({
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  disabled?: boolean;
  onChange: (next: T) => void;
}) {
  return (
    <div className={disabled ? "opacity-50" : undefined}>
      <div
        id={`${label}-label`}
        className="mb-1.5 font-mono text-[10.5px] uppercase tracking-[0.06em] text-ink-subtle"
      >
        {label}
      </div>
      <div
        role="radiogroup"
        aria-labelledby={`${label}-label`}
        className="flex rounded-[5px] border border-hairline bg-canvas p-0.5"
      >
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <button
              key={String(option.value)}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={disabled}
              onClick={() => onChange(option.value)}
              className={`flex-1 rounded-[4px] px-2 py-1.5 text-[12px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-butter disabled:cursor-not-allowed ${
                selected
                  ? "bg-butter font-semibold text-butter-ink"
                  : "text-ink-muted hover:bg-surface-hover hover:text-ink"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-[5px] border border-hairline bg-canvas px-3 py-2.5 text-left transition-colors hover:border-hairline-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-butter disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span>
        <span className="block text-[13px] font-medium text-ink">{label}</span>
        <span className="mt-0.5 block text-[11px] text-ink-muted">
          {description}
        </span>
      </span>
      <span
        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
          checked ? "bg-butter" : "bg-hairline-strong"
        }`}
        aria-hidden="true"
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full transition-transform ${
            checked
              ? "translate-x-4 bg-butter-ink"
              : "translate-x-0.5 bg-ink"
          }`}
        />
      </span>
    </button>
  );
}

function BurnSubtitlesCard({
  checked,
  disabled,
  subtitleCount,
  subtitleStyle,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  subtitleCount?: number;
  subtitleStyle?: SubtitleStyleConfig;
  onChange: (next: boolean) => void;
}) {
  const hasCount = subtitleCount !== undefined;
  const safeCount = hasCount ? Math.max(0, subtitleCount) : undefined;
  const styleHidden = subtitleStyle ? !subtitleStyle.enabled : false;
  const willBurn = checked && !styleHidden && (safeCount === undefined || safeCount > 0);
  const presetLabel = subtitleStyle
    ? SUBTITLE_PRESET_LABELS[subtitleStyle.preset]
    : null;

  let badgeLabel = "Off";
  let badgeClass = "border-hairline bg-surface text-ink-muted";
  if (checked) {
    if (safeCount === 0) {
      badgeLabel = "No cues";
    } else if (styleHidden) {
      badgeLabel = "Hidden in style";
      badgeClass = "border-butter/40 bg-butter/10 text-butter";
    } else {
      badgeLabel = "Burn-in ON";
      badgeClass = "border-butter/45 bg-butter/18 text-butter";
    }
  }

  let statusDescription: string;
  if (!checked) {
    statusDescription =
      safeCount && safeCount > 0
        ? `Exporting clean video without burned-in text (${formatCueCount(safeCount)} stay available as .SRT / .VTT).`
        : "Exporting clean video without burned-in captions.";
  } else if (safeCount === 0) {
    statusDescription =
      "No subtitle cues yet — transcribe or add cues in the Subtitles tab to burn them into frames.";
  } else if (styleHidden) {
    statusDescription =
      "Subtitles are turned off in the Subtitles panel — enable them there to burn text into frames.";
  } else if (safeCount !== undefined) {
    statusDescription = `${formatCueCount(safeCount)} will be burned directly into every rendered frame.`;
  } else {
    statusDescription = "Cue text will be burned directly into every rendered frame.";
  }

  return (
    <div
      className={`rounded-[6px] border px-3 py-2.5 transition-colors ${
        willBurn
          ? "border-butter/45 bg-butter/[0.06]"
          : "border-hairline bg-canvas"
      } ${disabled ? "opacity-55" : ""}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <Subtitles
              size={14}
              className={willBurn ? "shrink-0 text-butter" : "shrink-0 text-ink-muted"}
            />
            <span className="text-[13px] font-medium text-ink">
              Burn Subtitles into Video
            </span>
            <span
              className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium ${badgeClass}`}
            >
              {badgeLabel}
            </span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
            {statusDescription}
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label="Burn subtitles into video"
          disabled={disabled}
          onClick={() => onChange(!checked)}
          className={`relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter disabled:cursor-not-allowed ${
            checked ? "bg-butter" : "bg-hairline-strong"
          }`}
        >
          <span
            className={`absolute top-0.5 left-0 h-4 w-4 rounded-full transition-transform ${
              checked
                ? "translate-x-4 bg-butter-ink"
                : "translate-x-0.5 bg-ink"
            }`}
          />
        </button>
      </div>

      {(hasCount || presetLabel) && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-hairline/70 pt-2 text-[10.5px]">
          {safeCount !== undefined && (
            <span className="inline-flex items-center rounded border border-hairline bg-surface px-1.5 py-0.5 font-mono tabular-nums text-ink-muted">
              {formatCueCount(safeCount)}
            </span>
          )}
          {presetLabel && subtitleStyle && (
            <span className="inline-flex items-center gap-1.5 rounded border border-hairline bg-surface px-1.5 py-0.5 font-mono text-ink-muted">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full border border-hairline-strong"
                style={{ backgroundColor: subtitleStyle.accentColor }}
              />
              <span>Style: {presetLabel}</span>
              <span className="text-ink-subtle">·</span>
              <span>{subtitleStyle.fontSize}px</span>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export function ExportModal({
  open,
  onClose,
  settings,
  onChangeSettings,
  totalDurationSec,
  onStartExport,
  subtitleCount,
  subtitleStyle,
  onDownloadSrt,
  onDownloadVtt,
}: ExportModalProps) {
  const [status, setStatus] = useState<ExportStatus>("idle");
  const [phase, setPhase] = useState("");
  const [progress, setProgress] = useState(0);
  const [detail, setDetail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [exportStartedAt, setExportStartedAt] = useState<number | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [prevOpen, setPrevOpen] = useState(open);
  const abortRef = useRef<AbortController | null>(null);
  const resultRef = useRef<ExportResult | null>(null);
  const mountedRef = useRef(true);
  const titleId = "video-export-title";

  if (open !== prevOpen) {
    setPrevOpen(open);
    setStatus("idle");
    setPhase("");
    setProgress(0);
    setDetail("");
    setError(null);
    setResult(null);
    setExportStartedAt(null);
    setElapsedSec(0);
  }

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
      const url = resultRef.current?.url;
      if (url) URL.revokeObjectURL(url);
    };
  }, []);

  useEffect(() => {
    if (open) return;
    abortRef.current?.abort();
    const url = resultRef.current?.url;
    resultRef.current = null;
    if (url) URL.revokeObjectURL(url);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (abortRef.current) {
        abortRef.current.abort();
        return;
      }
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (status !== "exporting" || exportStartedAt === null) return;
    const intervalId = window.setInterval(() => {
      setElapsedSec(Math.max(0, (Date.now() - exportStartedAt) / 1000));
    }, 500);
    return () => window.clearInterval(intervalId);
  }, [status, exportStartedAt]);

  if (!open) return null;

  const exporting = status === "exporting";
  const gif = settings.format === "gif";
  const durationInvalid =
    !Number.isFinite(totalDurationSec) || totalDurationSec < 0;
  const clampedProgress = Math.max(0, Math.min(100, progress));

  const patch = (partial: Partial<ExportSettings>) => {
    onChangeSettings({ ...settings, ...partial });
  };

  const handleDismiss = () => {
    abortRef.current?.abort();
    onClose();
  };

  const handleExport = () => {
    const controller = new AbortController();
    abortRef.current = controller;
    if (resultRef.current) {
      URL.revokeObjectURL(resultRef.current.url);
      resultRef.current = null;
    }
    setResult(null);
    setError(null);
    setStatus("exporting");
    setPhase("loading-ffmpeg");
    setProgress(0);
    setDetail("Preparing export");
    setExportStartedAt(Date.now());
    setElapsedSec(0);

    const startedFormat = settings.format;
    const startedBurnedSubtitles =
      settings.burnSubtitles &&
      (subtitleCount ?? 0) > 0 &&
      subtitleStyle?.enabled !== false;

    void onStartExport((info) => {
      if (!mountedRef.current || controller.signal.aborted) return;
      setPhase(info.phase);
      setProgress(Math.max(0, Math.min(100, info.percent)));
      setDetail(info.detail);
    }, controller.signal).then(
      (next) => {
        if (abortRef.current === controller) abortRef.current = null;
        if (controller.signal.aborted || !mountedRef.current) {
          URL.revokeObjectURL(next.url);
          return;
        }
        const finished: ExportResult = {
          url: next.url,
          filename: next.filename,
          bytes: next.bytes,
          format: startedFormat,
          burnedSubtitles: startedBurnedSubtitles,
        };
        resultRef.current = finished;
        setResult(finished);
        setStatus("done");
        setPhase("done");
        setProgress(100);
        setDetail("Export ready");
      },
      (reason: unknown) => {
        if (abortRef.current === controller) abortRef.current = null;
        if (!mountedRef.current) return;
        const aborted =
          controller.signal.aborted ||
          (reason instanceof DOMException && reason.name === "AbortError") ||
          (reason instanceof Error && reason.name === "AbortError");
        if (aborted) {
          setStatus("idle");
          setPhase("");
          setProgress(0);
          setDetail("");
          return;
        }
        setStatus("error");
        setError(reason instanceof Error ? reason.message : "Export failed");
      },
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-4 py-6">
      <div
        className="fixed inset-0"
        onClick={exporting ? undefined : handleDismiss}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-busy={exporting}
        className="relative z-10 flex max-h-[min(720px,calc(100vh-3rem))] w-full max-w-[480px] flex-col overflow-hidden rounded-[6px] border border-hairline-strong bg-surface"
      >
        <div className="flex items-start justify-between gap-3 border-b border-hairline px-4 py-3">
          <div>
            <h2
              id={titleId}
              className="text-[15px] font-semibold tracking-display text-ink"
            >
              Export video
            </h2>
            <p className="mt-0.5 text-[12px] text-ink-muted">
              {outputSummary(settings, totalDurationSec)}
            </p>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label={exporting ? "Cancel export" : "Close export"}
            className="rounded-[6px] p-1 text-ink-muted hover:bg-surface-hover hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-butter"
          >
            <X size={15} />
          </button>
        </div>

        <div className="space-y-3 overflow-y-auto px-4 py-3.5">
          <ChoiceRow
            label="Format"
            value={settings.format}
            options={FORMATS}
            disabled={exporting}
            onChange={(format) => patch({ format })}
          />
          <ChoiceRow
            label="Resolution"
            value={settings.resolution}
            options={RESOLUTIONS}
            disabled={exporting || gif}
            onChange={(resolution) => patch({ resolution })}
          />
          <ChoiceRow
            label="FPS"
            value={settings.fps}
            options={FRAME_RATES}
            disabled={exporting || gif}
            onChange={(fps) => patch({ fps })}
          />
          <ChoiceRow
            label="Quality"
            value={settings.quality}
            options={QUALITIES}
            disabled={exporting}
            onChange={(quality) => patch({ quality })}
          />
          {gif ? (
            <p className="text-[11.5px] leading-relaxed text-ink-muted">
              GIF exports at 12 fps and 640px wide, with burned-in frames and
              no audio. Resolution and frame rate stay saved for MP4 and WebM.
            </p>
          ) : null}

          <BurnSubtitlesCard
            checked={settings.burnSubtitles}
            disabled={exporting}
            subtitleCount={subtitleCount}
            subtitleStyle={subtitleStyle}
            onChange={(burnSubtitles) => patch({ burnSubtitles })}
          />
          <ToggleRow
            label="Include music"
            description={
              gif
                ? "GIFs cannot include audio"
                : "Mix the soundtrack into the export"
            }
            checked={settings.includeMusic && !gif}
            disabled={exporting || gif}
            onChange={(includeMusic) => patch({ includeMusic })}
          />

          {exporting ? (
            <div className="rounded-[6px] border border-hairline bg-canvas px-3 py-3">
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <p className="text-[13px] font-medium text-ink" aria-live="polite">
                  {phaseLabel(phase)}
                </p>
                <p className="tabular-nums font-mono text-[12px] text-butter">
                  {Math.round(clampedProgress)}%
                </p>
              </div>
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(clampedProgress)}
                aria-label={phaseLabel(phase)}
                className="h-1.5 overflow-hidden rounded-full bg-surface"
              >
                <div
                  className="h-full rounded-full bg-butter transition-[width] duration-150 ease-linear"
                  style={{ width: `${clampedProgress}%` }}
                />
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-ink-muted">{detail}</span>
                <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-ink-subtle">
                  <Clock size={11} className="shrink-0" />
                  <span>Elapsed {formatElapsedClock(elapsedSec)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-ink-muted">
                    {formatRemainingEta(elapsedSec, clampedProgress)}
                  </span>
                </span>
              </div>
            </div>
          ) : null}

          {error ? (
            <p
              role="alert"
              className="rounded-[5px] border border-hairline-strong bg-canvas px-3 py-2 text-[12px] text-ink"
            >
              <span className="font-semibold text-butter">Export failed. </span>
              {error}
            </p>
          ) : null}

          {result && status === "done" ? (
            <div className="rounded-[6px] border border-sage-border bg-sage-bg px-3.5 py-3">
              <div className="flex items-center justify-between gap-2">
                <div className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-sage">
                  Ready
                </div>
                {result.burnedSubtitles ? (
                  <span className="rounded border border-sage-border bg-canvas/60 px-1.5 py-0.5 font-mono text-[10px] text-sage">
                    Subtitles burned in
                  </span>
                ) : null}
              </div>
              <div className="mt-1 truncate font-mono text-[12px] text-ink">
                {result.filename}
              </div>
              <div className="mt-0.5 text-[12px] text-ink">
                {formatExactSize(result.bytes)}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <a
                  href={result.url}
                  download={result.filename}
                  className="inline-flex items-center gap-1.5 rounded-[4px] bg-butter px-3.5 py-1.5 text-[12px] font-semibold text-butter-ink hover:bg-butter-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter"
                >
                  <Download size={13} />
                  Download {result.format.toUpperCase()}
                </a>
                {(subtitleCount ?? 0) > 0 && onDownloadSrt ? (
                  <button
                    type="button"
                    onClick={onDownloadSrt}
                    className="inline-flex items-center gap-1.5 rounded-[4px] border border-hairline-strong bg-canvas px-2.5 py-1.5 text-[12px] font-medium text-ink transition-colors hover:bg-surface-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-butter"
                  >
                    <FileText size={12} />
                    Download .SRT
                  </button>
                ) : null}
                {(subtitleCount ?? 0) > 0 && onDownloadVtt ? (
                  <button
                    type="button"
                    onClick={onDownloadVtt}
                    className="inline-flex items-center gap-1.5 rounded-[4px] border border-hairline-strong bg-canvas px-2.5 py-1.5 text-[12px] font-medium text-ink transition-colors hover:bg-surface-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-butter"
                  >
                    <FileText size={12} />
                    Download .VTT
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-hairline bg-canvas px-4 py-2.5">
          <span className="text-[11px] text-ink-muted">
            {durationInvalid
              ? "Duration is unavailable"
              : "Runs locally in your browser"}
          </span>
          {exporting ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="rounded-[4px] border border-hairline-strong px-3 py-1.5 text-[12px] font-medium text-ink hover:bg-surface-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-butter"
            >
              Cancel
            </button>
          ) : (
            <button
              type="button"
              onClick={handleExport}
              disabled={durationInvalid}
              className="rounded-[4px] bg-butter px-3.5 py-1.5 text-[12px] font-semibold text-butter-ink hover:bg-butter-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter disabled:cursor-not-allowed disabled:opacity-50"
            >
              {status === "done" ? "Export again" : "Export"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
