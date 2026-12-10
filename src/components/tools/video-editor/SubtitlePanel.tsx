"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Crosshair,
  Download,
  LoaderCircle,
  Merge,
  Minus,
  Plus,
  Replace,
  Scissors,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  createSubtitleCueId,
  isWhisperAbortError,
  parseSubtitles,
  serializeSrt,
  serializeVtt,
  shiftSubtitleCues,
  transcribeAudioWithWhisper,
  type WhisperModelId,
  type WhisperProgress,
} from "@/lib/video-editor/whisper-subtitles";
import type {
  SubtitleCue,
  SubtitleStyleConfig,
  SubtitleStylePreset,
} from "@/types/video-editor";

export interface SubtitlePanelProps {
  sourceBlob: Blob | null;
  currentTime: number;
  cues: SubtitleCue[];
  style: SubtitleStyleConfig;
  onChangeCues: (cues: SubtitleCue[]) => void;
  onChangeStyle: (style: SubtitleStyleConfig) => void;
  onSeek: (timeSec: number) => void;
  autoTranscribeKey?: string | null;
  onRequestBurnExport?: () => void;
}

const MODELS: ReadonlyArray<{ id: WhisperModelId; label: string }> = [
  { id: "Xenova/whisper-tiny.en", label: "Tiny · Fast ~40MB" },
  { id: "Xenova/whisper-base.en", label: "Base · Accurate ~75MB" },
];

const PRESETS: ReadonlyArray<{ id: SubtitleStylePreset; label: string; detail: string }> = [
  { id: "bold-pop", label: "Bold Pop", detail: "Heavy stroke and a punch word" },
  { id: "pill", label: "Pill", detail: "Rounded backdrop on each line" },
  { id: "minimal", label: "Minimal", detail: "Quiet type with a soft shadow" },
  { id: "cinema", label: "Cinema", detail: "Lower-third film serif" },
];

const GLOBAL_OFFSET_STEPS = [
  { delta: -0.5, label: "-0.5s" },
  { delta: -0.1, label: "-0.1s" },
  { delta: 0.1, label: "+0.1s" },
  { delta: 0.5, label: "+0.5s" },
] as const;

const TEXT_SWATCHES = ["#FFFFFF", "#F4EFEA", "#FFF3B0", "#110F0E"] as const;
const ACCENT_SWATCHES = ["#FACC15", "#DF8457", "#A9BA8A", "#FFFFFF"] as const;
const OUTLINE_SWATCHES = ["#110F0E", "#000000", "#F4EFEA"] as const;

function roundSeconds(seconds: number): number {
  if (!Number.isFinite(seconds) || seconds < 0) return 0;
  return Math.round(seconds * 1000) / 1000;
}

function formatDurationBadge(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  return `${safe.toFixed(1)}s`;
}

function sortCues(cues: SubtitleCue[]): SubtitleCue[] {
  return [...cues].sort((a, b) => a.startTime - b.startTime || a.endTime - b.endTime);
}

function updateCue(
  cues: SubtitleCue[],
  id: string,
  patch: Partial<Pick<SubtitleCue, "startTime" | "endTime" | "text">>,
): SubtitleCue[] {
  return sortCues(
    cues.map((cue) => {
      if (cue.id !== id) return cue;
      const startTime =
        patch.startTime !== undefined ? roundSeconds(Math.max(0, patch.startTime)) : cue.startTime;
      let endTime =
        patch.endTime !== undefined ? roundSeconds(Math.max(0, patch.endTime)) : cue.endTime;
      if (endTime < startTime + 0.1) endTime = roundSeconds(startTime + 0.1);
      return {
        ...cue,
        startTime,
        endTime,
        text: patch.text !== undefined ? patch.text : cue.text,
      };
    }),
  );
}

function nudgeCueEdge(
  cues: SubtitleCue[],
  id: string,
  edge: "start" | "end",
  deltaSec: number,
): SubtitleCue[] {
  const target = cues.find((cue) => cue.id === id);
  if (!target) return cues;
  if (edge === "start") {
    const nextStart = roundSeconds(Math.max(0, target.startTime + deltaSec));
    const nextEnd = roundSeconds(Math.max(nextStart + 0.1, target.endTime));
    return updateCue(cues, id, { startTime: nextStart, endTime: nextEnd });
  }
  const nextEnd = roundSeconds(Math.max(target.startTime + 0.1, target.endTime + deltaSec));
  return updateCue(cues, id, { endTime: nextEnd });
}

function setCueEdgeToPlayhead(
  cues: SubtitleCue[],
  id: string,
  edge: "start" | "end",
  playheadSec: number,
): SubtitleCue[] {
  const target = cues.find((cue) => cue.id === id);
  if (!target) return cues;
  const clampedPlayhead = roundSeconds(Math.max(0, playheadSec));
  if (edge === "start") {
    return updateCue(cues, id, {
      startTime: clampedPlayhead,
      endTime: roundSeconds(Math.max(clampedPlayhead + 0.1, target.endTime)),
    });
  }
  return updateCue(cues, id, {
    endTime: roundSeconds(Math.max(target.startTime + 0.1, clampedPlayhead)),
  });
}

function splitCue(cue: SubtitleCue): [SubtitleCue, SubtitleCue] {
  const words = cue.text.trim().split(/\s+/).filter(Boolean);
  const span = Math.max(0.2, cue.endTime - cue.startTime);
  if (words.length < 2) {
    const mid = roundSeconds(cue.startTime + span / 2);
    return [
      { ...cue, endTime: mid },
      {
        id: createSubtitleCueId(),
        startTime: mid,
        endTime: Math.max(cue.endTime, roundSeconds(mid + 0.1)),
        text: "New line",
      },
    ];
  }

  const cut = Math.ceil(words.length / 2);
  const left = words.slice(0, cut).join(" ");
  const right = words.slice(cut).join(" ");
  const ratio = left.length / Math.max(1, left.length + right.length);
  const mid = roundSeconds(
    Math.min(cue.endTime - 0.1, Math.max(cue.startTime + 0.1, cue.startTime + span * ratio)),
  );
  return [
    { ...cue, endTime: mid, text: left },
    {
      id: createSubtitleCueId(),
      startTime: mid,
      endTime: Math.max(cue.endTime, roundSeconds(mid + 0.1)),
      text: right,
    },
  ];
}

function mergeCueWithNext(orderedCues: SubtitleCue[], index: number): SubtitleCue[] {
  const current = orderedCues[index];
  const next = orderedCues[index + 1];
  if (!current || !next) return orderedCues;

  const combinedText = [current.text.trim(), next.text.trim()].filter(Boolean).join(" ");
  const merged: SubtitleCue = {
    id: current.id,
    startTime: roundSeconds(Math.min(current.startTime, next.startTime)),
    endTime: roundSeconds(
      Math.max(Math.min(current.startTime, next.startTime) + 0.1, current.endTime, next.endTime),
    ),
    text: combinedText,
  };

  return sortCues([
    ...orderedCues.slice(0, index),
    merged,
    ...orderedCues.slice(index + 2),
  ]);
}

function addCueAtPlayhead(cues: SubtitleCue[], time: number): SubtitleCue[] {
  const startTime = roundSeconds(Math.max(0, time));
  const next = sortCues(cues).find((cue) => cue.startTime >= startTime + 0.15);
  const proposedEnd = next ? Math.min(startTime + 2.5, next.startTime) : startTime + 2.5;
  const endTime = roundSeconds(Math.max(startTime + 0.4, proposedEnd));
  return sortCues([
    ...cues,
    {
      id: createSubtitleCueId(),
      startTime,
      endTime,
      text: "New subtitle",
    },
  ]);
}

function activeCueId(cues: SubtitleCue[], time: number): string | null {
  for (let index = cues.length - 1; index >= 0; index -= 1) {
    const cue = cues[index];
    if (cue && time >= cue.startTime && time < cue.endTime) return cue.id;
  }
  return null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildSearchRegex(query: string, caseInsensitive: boolean): RegExp | null {
  if (!query) return null;
  return new RegExp(escapeRegExp(query), caseInsensitive ? "gi" : "g");
}

function countMatchesInText(text: string, query: string, caseInsensitive: boolean): number {
  const regex = buildSearchRegex(query, caseInsensitive);
  if (!regex) return 0;
  return text.match(regex)?.length ?? 0;
}

function replaceAllInCues(
  cues: SubtitleCue[],
  query: string,
  replacement: string,
  caseInsensitive: boolean,
): { nextCues: SubtitleCue[]; replacedCount: number; affectedCues: number } {
  const regex = buildSearchRegex(query, caseInsensitive);
  if (!regex) return { nextCues: cues, replacedCount: 0, affectedCues: 0 };

  let replacedCount = 0;
  let affectedCues = 0;

  const nextCues = cues.map((cue) => {
    const matches = cue.text.match(regex);
    if (!matches || matches.length === 0) return cue;
    replacedCount += matches.length;
    affectedCues += 1;
    return {
      ...cue,
      text: cue.text.replace(regex, () => replacement),
    };
  });

  return { nextCues, replacedCount, affectedCues };
}

function colorInputValue(value: string, fallback: string): string {
  if (/^#[0-9a-fA-F]{6}$/.test(value)) return value;
  if (/^#[0-9a-fA-F]{3}$/.test(value)) {
    const r = value[1] ?? "0";
    const g = value[2] ?? "0";
    const b = value[3] ?? "0";
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return fallback;
}

function progressLabel(progress: WhisperProgress): string {
  if (progress.message) return progress.message;
  switch (progress.status) {
    case "decoding":
      return "Decoding clip audio…";
    case "initiate":
    case "download":
    case "loading-model":
      return "Loading Whisper model…";
    case "progress":
      return "Downloading Whisper model…";
    case "done":
      return "Model file ready";
    case "ready":
      return "Whisper model ready";
    case "transcribing":
      return "Transcribing speech on device…";
    case "fallback":
      return "WebGPU unavailable, switching to WASM…";
    default:
      return "Working…";
  }
}

function downloadText(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function WorkflowStepper({
  busy,
  hasCues,
  burnEnabled,
  onRequestBurnExport,
}: {
  busy: boolean;
  hasCues: boolean;
  burnEnabled: boolean;
  onRequestBurnExport?: () => void;
}) {
  const step1Done = !busy && hasCues;
  const step1Active = busy || !hasCues;
  const step2Active = !busy && hasCues;
  const step3Ready = hasCues && burnEnabled;

  return (
    <nav
      aria-label="Subtitle workflow"
      className="flex flex-wrap items-center gap-1 rounded-[6px] border border-hairline bg-surface px-2.5 py-2 text-[11px]"
    >
      <span
        className={`inline-flex items-center gap-1 rounded-[4px] px-1.5 py-0.5 font-medium transition-colors ${
          step1Done
            ? "border border-sage-border bg-sage-bg text-sage"
            : step1Active
              ? "bg-butter/15 font-semibold text-butter"
              : "text-ink-muted"
        }`}
      >
        {step1Done ? <Check size={11} aria-hidden /> : null}
        <span>1. Auto-Transcribe</span>
      </span>

      <ArrowRight size={11} className="shrink-0 text-ink-subtle" aria-hidden />

      <span
        className={`inline-flex items-center gap-1 rounded-[4px] px-1.5 py-0.5 font-medium transition-colors ${
          step2Active
            ? "bg-butter/15 font-semibold text-butter"
            : "text-ink-muted"
        }`}
      >
        <span>2. Edit &amp; Sync</span>
      </span>

      <ArrowRight size={11} className="shrink-0 text-ink-subtle" aria-hidden />

      {onRequestBurnExport && hasCues ? (
        <button
          type="button"
          onClick={onRequestBurnExport}
          className={`inline-flex items-center gap-1 rounded-[4px] px-1.5 py-0.5 font-medium transition-colors ${
            step3Ready
              ? "border border-sage-border bg-sage-bg text-sage hover:border-butter hover:text-ink"
              : "text-ink-muted hover:text-ink"
          }`}
        >
          <span>3. Burn into Video</span>
        </button>
      ) : (
        <span
          className={`inline-flex items-center gap-1 rounded-[4px] px-1.5 py-0.5 font-medium ${
            step3Ready ? "text-sage" : "text-ink-subtle"
          }`}
        >
          <span>3. Burn into Video</span>
        </span>
      )}
    </nav>
  );
}

function TranscriptionStatusBanner({
  phase,
  isAutoRun,
  onCancel,
}: {
  phase: WhisperProgress;
  isAutoRun: boolean;
  onCancel: () => void;
}) {
  const percent =
    phase.progress !== undefined && Number.isFinite(phase.progress)
      ? Math.max(0, Math.min(100, Math.round(phase.progress)))
      : null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="space-y-2 rounded-[6px] border border-butter/40 bg-surface-elevated p-2.5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2">
          <LoaderCircle size={13} className="mt-0.5 shrink-0 animate-spin text-butter" />
          <div className="min-w-0">
            <p className="text-[11.5px] font-semibold leading-snug text-ink">
              {progressLabel(phase)}
            </p>
            <p className="mt-0.5 text-[10.5px] leading-snug text-ink-muted">
              {isAutoRun
                ? "Running locally in background — you can keep editing."
                : "Processing on-device — nothing leaves this browser."}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex shrink-0 items-center gap-1 rounded-[4px] border border-hairline-strong bg-canvas px-2 py-1 text-[10.5px] font-medium text-ink transition-colors hover:border-butter hover:text-butter"
        >
          <X size={11} aria-hidden />
          <span>Cancel</span>
        </button>
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2 text-[10px]">
          <span className="truncate font-mono text-ink-subtle">
            {phase.file ? phase.file : phase.phase ?? phase.status}
          </span>
          {percent !== null && (
            <span className="shrink-0 font-mono tabular-nums text-sage">{percent}%</span>
          )}
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-canvas">
          <div
            className={`h-full rounded-full bg-butter transition-[width] duration-200 ${
              percent === null ? "w-1/3 animate-pulse" : ""
            }`}
            style={percent === null ? undefined : { width: `${percent}%` }}
          />
        </div>
      </div>
    </div>
  );
}

function ToggleField({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2 text-[12px] text-ink"
    >
      <span
        className={`relative h-4 w-7 shrink-0 rounded-full border border-hairline transition-colors ${
          checked ? "bg-butter" : "bg-canvas"
        }`}
      >
        <span
          className={`absolute top-[1px] size-3 rounded-full transition-transform ${
            checked ? "translate-x-[14px] bg-butter-ink" : "translate-x-[1px] bg-ink-muted"
          }`}
        />
      </span>
      <span>{label}</span>
    </button>
  );
}

function SliderField({
  label,
  valueLabel,
  min,
  max,
  step,
  value,
  onChange,
}: {
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (next: number) => void;
}) {
  return (
    <label className="space-y-1.5">
      <span className="flex items-center justify-between gap-2 text-[11px]">
        <span className="text-ink-muted">{label}</span>
        <span className="font-mono tabular-nums text-ink">{valueLabel}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-full"
      />
    </label>
  );
}

function ColorField({
  label,
  value,
  fallback,
  swatches,
  onChange,
}: {
  label: string;
  value: string;
  fallback: string;
  swatches: readonly string[];
  onChange: (next: string) => void;
}) {
  const current = colorInputValue(value, fallback);
  return (
    <div className="space-y-1.5">
      <span className="block text-[11px] text-ink-muted">{label}</span>
      <div className="flex items-center gap-1.5">
        <input
          type="color"
          value={current}
          aria-label={label}
          onChange={(event) => onChange(event.target.value)}
          className="h-6 w-7 cursor-pointer rounded border border-hairline bg-transparent p-0.5"
        />
        {swatches.map((hex) => {
          const selected = current.toLowerCase() === hex.toLowerCase();
          return (
            <button
              key={hex}
              type="button"
              aria-label={`${label} ${hex}`}
              onClick={() => onChange(hex)}
              className={`h-5 w-5 rounded-[3px] border transition-transform active:scale-95 ${
                selected ? "border-butter" : "border-hairline-strong"
              }`}
              style={{ backgroundColor: hex }}
            />
          );
        })}
      </div>
    </div>
  );
}

function FindReplaceBar({
  findQuery,
  replaceText,
  caseInsensitive,
  matchCount,
  disabled,
  onChangeFind,
  onChangeReplace,
  onToggleCaseInsensitive,
  onReplaceAll,
}: {
  findQuery: string;
  replaceText: string;
  caseInsensitive: boolean;
  matchCount: number;
  disabled: boolean;
  onChangeFind: (value: string) => void;
  onChangeReplace: (value: string) => void;
  onToggleCaseInsensitive: () => void;
  onReplaceAll: () => void;
}) {
  return (
    <div className="space-y-2 border-b border-hairline bg-canvas/60 px-3 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-muted">
          <Replace size={11} aria-hidden />
          <span>Find &amp; Replace</span>
        </span>
        <div className="flex items-center gap-1.5">
          {findQuery.length > 0 && (
            <span
              className={`rounded border px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                matchCount > 0
                  ? "border-sage-border bg-sage-bg text-sage"
                  : "border-hairline bg-surface text-ink-subtle"
              }`}
            >
              {matchCount} {matchCount === 1 ? "match" : "matches"}
            </span>
          )}
          <button
            type="button"
            aria-pressed={caseInsensitive}
            aria-label="Case-insensitive search"
            title={caseInsensitive ? "Case-insensitive (click for exact case)" : "Exact case (click for case-insensitive)"}
            onClick={onToggleCaseInsensitive}
            className={`rounded-[4px] border px-1.5 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
              caseInsensitive
                ? "border-butter bg-butter/15 text-butter"
                : "border-hairline bg-surface text-ink-muted hover:text-ink"
            }`}
          >
            Aa
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[1fr_1fr_auto]">
        <div className="relative">
          <Search
            size={11}
            className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-ink-subtle"
            aria-hidden
          />
          <input
            type="text"
            value={findQuery}
            disabled={disabled}
            placeholder="Find brand or word…"
            aria-label="Find in subtitles"
            onChange={(event) => onChangeFind(event.target.value)}
            className="w-full rounded-[4px] border border-hairline bg-surface py-1 pr-6 pl-6 text-[11.5px] text-ink outline-none placeholder:text-ink-subtle focus:border-butter disabled:opacity-45"
          />
          {findQuery.length > 0 && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => onChangeFind("")}
              className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-0.5 text-ink-subtle hover:text-ink"
            >
              <X size={10} />
            </button>
          )}
        </div>

        <input
          type="text"
          value={replaceText}
          disabled={disabled}
          placeholder="Replace with…"
          aria-label="Replace subtitle text"
          onChange={(event) => onChangeReplace(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && findQuery.length > 0 && matchCount > 0) {
              event.preventDefault();
              onReplaceAll();
            }
          }}
          className="w-full rounded-[4px] border border-hairline bg-surface px-2 py-1 text-[11.5px] text-ink outline-none placeholder:text-ink-subtle focus:border-butter disabled:opacity-45"
        />

        <button
          type="button"
          disabled={disabled || findQuery.length === 0 || matchCount === 0}
          onClick={onReplaceAll}
          className="inline-flex items-center justify-center rounded-[4px] border border-hairline-strong bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink transition-colors hover:border-butter hover:text-butter disabled:opacity-40"
        >
          Replace All
        </button>
      </div>
    </div>
  );
}

function TimingOffsetBar({
  disabled,
  onShift,
}: {
  disabled: boolean;
  onShift: (deltaSec: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-canvas/40 px-3 py-2">
      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-muted">
        <Clock size={11} aria-hidden />
        <span>Global timing offset</span>
      </span>
      <div className="flex items-center gap-1">
        {GLOBAL_OFFSET_STEPS.map((step) => (
          <button
            key={step.label}
            type="button"
            disabled={disabled}
            onClick={() => onShift(step.delta)}
            className="rounded-[4px] border border-hairline bg-surface px-2 py-0.5 font-mono text-[10.5px] tabular-nums text-ink transition-colors hover:border-butter hover:text-butter active:scale-95 disabled:opacity-40"
          >
            {step.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function CueTimestampControl({
  label,
  value,
  cueIndex,
  edge,
  onChange,
  onNudge,
  onSetToPlayhead,
}: {
  label: "Start" | "End";
  value: number;
  cueIndex: number;
  edge: "start" | "end";
  onChange: (next: number) => void;
  onNudge: (deltaSec: number) => void;
  onSetToPlayhead: () => void;
}) {
  const edgeLabel = edge === "start" ? "start" : "end";
  return (
    <div
      className="flex flex-wrap items-center gap-1"
      onClick={(event) => event.stopPropagation()}
    >
      <span className="w-7 text-[10px] font-medium uppercase tracking-wide text-ink-subtle">
        {label}
      </span>
      <button
        type="button"
        aria-label={`Nudge cue ${cueIndex + 1} ${edgeLabel} -0.1s`}
        title={`Nudge ${edgeLabel} -0.1s`}
        onClick={() => onNudge(-0.1)}
        className="inline-flex h-6 items-center justify-center rounded border border-hairline bg-surface px-1 font-mono text-[10px] text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink"
      >
        <Minus size={10} aria-hidden />
        <span className="ml-0.5">0.1</span>
      </button>
      <input
        type="number"
        min={0}
        step={0.01}
        value={value}
        aria-label={`Cue ${cueIndex + 1} ${edgeLabel}`}
        onChange={(event) => {
          const next = Number(event.target.value);
          if (Number.isFinite(next)) onChange(next);
        }}
        className="h-6 w-[66px] rounded border border-hairline bg-surface px-1.5 font-mono text-[11px] tabular-nums text-ink outline-none focus:border-butter"
      />
      <button
        type="button"
        aria-label={`Nudge cue ${cueIndex + 1} ${edgeLabel} +0.1s`}
        title={`Nudge ${edgeLabel} +0.1s`}
        onClick={() => onNudge(0.1)}
        className="inline-flex h-6 items-center justify-center rounded border border-hairline bg-surface px-1 font-mono text-[10px] text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink"
      >
        <Plus size={10} aria-hidden />
        <span className="ml-0.5">0.1</span>
      </button>
      <button
        type="button"
        aria-label={`Set cue ${cueIndex + 1} ${edgeLabel} to playhead`}
        title={`Set ${label} to Playhead`}
        onClick={onSetToPlayhead}
        className="inline-flex h-6 items-center gap-1 rounded border border-hairline bg-surface px-1.5 text-[10px] font-medium text-ink-muted transition-colors hover:border-butter hover:text-butter"
      >
        <Crosshair size={10} aria-hidden />
        <span>Playhead</span>
      </button>
    </div>
  );
}

function CueRow({
  index,
  cue,
  active,
  matchCount,
  canMergeNext,
  rowRef,
  onSeek,
  onChange,
  onNudge,
  onSetToPlayhead,
  onSplit,
  onMergeNext,
  onDelete,
}: {
  index: number;
  cue: SubtitleCue;
  active: boolean;
  matchCount: number;
  canMergeNext: boolean;
  rowRef?: (node: HTMLDivElement | null) => void;
  onSeek: (timeSec: number) => void;
  onChange: (patch: Partial<Pick<SubtitleCue, "startTime" | "endTime" | "text">>) => void;
  onNudge: (edge: "start" | "end", deltaSec: number) => void;
  onSetToPlayhead: (edge: "start" | "end") => void;
  onSplit: () => void;
  onMergeNext: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      ref={rowRef}
      data-cue-id={cue.id}
      onClick={() => onSeek(cue.startTime)}
      className={`cursor-pointer rounded-[5px] border p-2.5 transition-colors ${
        active
          ? "border-butter bg-surface-elevated"
          : matchCount > 0
            ? "border-sage-border bg-canvas"
            : "border-hairline bg-canvas hover:border-hairline-strong"
      }`}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onSeek(cue.startTime);
            }}
            className={`rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums transition-colors ${
              active
                ? "bg-butter font-semibold text-butter-ink"
                : "border border-hairline bg-surface text-ink-muted hover:text-ink"
            }`}
          >
            #{index + 1}
          </button>
          <span className="font-mono text-[10px] tabular-nums text-ink-subtle">
            {formatDurationBadge(cue.endTime - cue.startTime)}
          </span>
          {matchCount > 0 && (
            <span className="rounded border border-sage-border bg-sage-bg px-1 py-0.5 font-mono text-[9.5px] tabular-nums text-sage">
              {matchCount}×
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label={`Split cue ${index + 1}`}
            title="Split cue"
            onClick={(event) => {
              event.stopPropagation();
              onSplit();
            }}
            className="rounded p-1 text-ink-subtle transition-colors hover:bg-surface-hover hover:text-ink"
          >
            <Scissors size={12} />
          </button>
          {canMergeNext && (
            <button
              type="button"
              aria-label={`Merge cue ${index + 1} with next`}
              title="Merge with next cue"
              onClick={(event) => {
                event.stopPropagation();
                onMergeNext();
              }}
              className="rounded p-1 text-ink-subtle transition-colors hover:bg-surface-hover hover:text-ink"
            >
              <Merge size={12} />
            </button>
          )}
          <button
            type="button"
            aria-label={`Delete cue ${index + 1}`}
            title="Delete cue"
            onClick={(event) => {
              event.stopPropagation();
              onDelete();
            }}
            className="rounded p-1 text-ink-subtle transition-colors hover:bg-surface-hover hover:text-ink"
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>

      <div className="mb-2 space-y-1.5">
        <CueTimestampControl
          label="Start"
          value={cue.startTime}
          cueIndex={index}
          edge="start"
          onChange={(startTime) => onChange({ startTime })}
          onNudge={(delta) => onNudge("start", delta)}
          onSetToPlayhead={() => onSetToPlayhead("start")}
        />
        <CueTimestampControl
          label="End"
          value={cue.endTime}
          cueIndex={index}
          edge="end"
          onChange={(endTime) => onChange({ endTime })}
          onNudge={(delta) => onNudge("end", delta)}
          onSetToPlayhead={() => onSetToPlayhead("end")}
        />
      </div>

      <textarea
        rows={2}
        value={cue.text}
        aria-label={`Cue ${index + 1} text`}
        placeholder="Subtitle text"
        onClick={(event) => event.stopPropagation()}
        onChange={(event) => onChange({ text: event.target.value })}
        className="w-full resize-none rounded-[4px] border border-hairline bg-surface px-2.5 py-1.5 text-[12.5px] leading-[1.45] text-ink outline-none placeholder:text-ink-subtle focus:border-butter"
      />
    </div>
  );
}

function BurnInStyleCard({
  style,
  open,
  onToggleOpen,
  onPatchStyle,
}: {
  style: SubtitleStyleConfig;
  open: boolean;
  onToggleOpen: () => void;
  onPatchStyle: (patch: Partial<SubtitleStyleConfig>) => void;
}) {
  return (
    <div className="rounded-[6px] border border-hairline bg-surface p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleOpen}
          aria-expanded={open}
          className="inline-flex items-center gap-1.5 text-[12px] font-semibold tracking-display text-ink hover:text-butter"
        >
          {open ? <ChevronDown size={13} aria-hidden /> : <ChevronRight size={13} aria-hidden />}
          <span>Burn-in style</span>
        </button>
        <ToggleField
          label={style.enabled ? "Enabled" : "Off"}
          checked={style.enabled}
          onChange={(enabled) => onPatchStyle({ enabled })}
        />
      </div>

      {open && (
        <div className="mt-3 space-y-3">
          <div className="grid grid-cols-2 gap-1.5">
            {PRESETS.map((preset) => {
              const selected = style.preset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onPatchStyle({ preset: preset.id })}
                  className={`rounded-[5px] border p-2 text-left transition-colors ${
                    selected
                      ? "border-butter bg-surface-elevated"
                      : "border-hairline bg-canvas hover:border-hairline-strong"
                  }`}
                >
                  <span className="block text-[12px] font-semibold text-ink">{preset.label}</span>
                  <span className="mt-0.5 block text-[10.5px] leading-snug text-ink-muted">
                    {preset.detail}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-3">
            <SliderField
              label="Font Size"
              valueLabel={`${Math.round(style.fontSize)}px`}
              min={24}
              max={72}
              step={1}
              value={style.fontSize}
              onChange={(fontSize) => onPatchStyle({ fontSize })}
            />
            <SliderField
              label="Vertical Position Y"
              valueLabel={`${Math.round(style.positionY * 100)}%`}
              min={0.1}
              max={0.95}
              step={0.01}
              value={style.positionY}
              onChange={(positionY) => onPatchStyle({ positionY })}
            />
            <SliderField
              label="Max Chars/Line"
              valueLabel={`${Math.round(style.maxCharsPerLine)}`}
              min={12}
              max={60}
              step={1}
              value={style.maxCharsPerLine}
              onChange={(maxCharsPerLine) => onPatchStyle({ maxCharsPerLine })}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 border-t border-hairline pt-3 sm:grid-cols-3">
            <ColorField
              label="Text"
              value={style.textColor}
              fallback="#FFFFFF"
              swatches={TEXT_SWATCHES}
              onChange={(textColor) => onPatchStyle({ textColor })}
            />
            <ColorField
              label="Accent"
              value={style.accentColor}
              fallback="#FACC15"
              swatches={ACCENT_SWATCHES}
              onChange={(accentColor) => onPatchStyle({ accentColor })}
            />
            <ColorField
              label="Outline"
              value={style.outlineColor}
              fallback="#110F0E"
              swatches={OUTLINE_SWATCHES}
              onChange={(outlineColor) => onPatchStyle({ outlineColor })}
            />
          </div>

          <ToggleField
            label="Uppercase"
            checked={style.uppercase}
            onChange={(uppercase) => onPatchStyle({ uppercase })}
          />
        </div>
      )}
    </div>
  );
}

export function SubtitlePanel({
  sourceBlob,
  currentTime,
  cues,
  style,
  onChangeCues,
  onChangeStyle,
  onSeek,
  autoTranscribeKey,
  onRequestBurnExport,
}: SubtitlePanelProps) {
  const [modelId, setModelId] = useState<WhisperModelId>("Xenova/whisper-tiny.en");
  const [busy, setBusy] = useState(false);
  const [isAutoRun, setIsAutoRun] = useState(false);
  const [phase, setPhase] = useState<WhisperProgress | null>(null);
  const [banner, setBanner] = useState<{ tone: "sage" | "ink"; text: string } | null>(null);
  const [findQuery, setFindQuery] = useState("");
  const [replaceText, setReplaceText] = useState("");
  const [caseInsensitive, setCaseInsensitive] = useState(true);
  const [styleOpen, setStyleOpen] = useState(true);

  const fileRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const activeRowRef = useRef<HTMLDivElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const runIdRef = useRef(0);
  const handledAutoKeysRef = useRef<Set<string>>(new Set());
  const onChangeCuesRef = useRef(onChangeCues);
  const cuesCountRef = useRef(cues.length);

  useEffect(() => {
    onChangeCuesRef.current = onChangeCues;
  }, [onChangeCues]);

  useEffect(() => {
    cuesCountRef.current = cues.length;
  }, [cues.length]);

  useEffect(() => {
    return () => {
      runIdRef.current += 1;
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
    };
  }, []);

  const ordered = useMemo(() => sortCues(cues), [cues]);
  const activeId = activeCueId(ordered, currentTime);

  const matchCountsById = useMemo(() => {
    const counts = new Map<string, number>();
    if (!findQuery) return counts;
    for (const cue of ordered) {
      const count = countMatchesInText(cue.text, findQuery, caseInsensitive);
      if (count > 0) counts.set(cue.id, count);
    }
    return counts;
  }, [ordered, findQuery, caseInsensitive]);

  const totalMatches = useMemo(() => {
    let total = 0;
    for (const count of matchCountsById.values()) total += count;
    return total;
  }, [matchCountsById]);

  useEffect(() => {
    const list = listRef.current;
    const row = activeRowRef.current;
    if (!list || !row) return;
    const listRect = list.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    if (rowRect.top < listRect.top) {
      list.scrollTop -= listRect.top - rowRect.top;
    } else if (rowRect.bottom > listRect.bottom) {
      list.scrollTop += rowRect.bottom - listRect.bottom;
    }
  }, [activeId]);

  const patchStyle = (patch: Partial<SubtitleStyleConfig>) => {
    onChangeStyle({ ...style, ...patch });
  };

  const cancelTranscription = useCallback((showBanner = true) => {
    const activeController = abortControllerRef.current;
    if (!activeController) return;
    runIdRef.current += 1;
    abortControllerRef.current = null;
    activeController.abort();
    setBusy(false);
    setIsAutoRun(false);
    setPhase(null);
    if (showBanner) {
      setBanner({
        tone: "ink",
        text: "Transcription cancelled.",
      });
    }
  }, []);

  const runTranscription = useCallback(
    async (blob: Blob, selectedModel: WhisperModelId, triggeredAutomatically: boolean) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const runId = runIdRef.current + 1;
      runIdRef.current = runId;

      setBusy(true);
      setIsAutoRun(triggeredAutomatically);
      setBanner(null);
      setPhase({
        status: "decoding",
        phase: "decoding",
        message: "Decoding clip audio…",
      });

      try {
        const next = await transcribeAudioWithWhisper(blob, {
          modelId: selectedModel,
          signal: controller.signal,
          onProgress: (progress) => {
            if (runIdRef.current === runId) {
              setPhase(progress);
            }
          },
        });
        if (runIdRef.current !== runId || controller.signal.aborted) return;
        onChangeCuesRef.current(next);
        setPhase(null);
        setBanner({
          tone: "sage",
          text:
            next.length === 0
              ? "No speech detected in this clip."
              : `Generated ${next.length} subtitle cues on this device.`,
        });
      } catch (error) {
        if (runIdRef.current !== runId) return;
        setPhase(null);
        if (isWhisperAbortError(error) || controller.signal.aborted) {
          setBanner({
            tone: "ink",
            text: "Transcription cancelled.",
          });
        } else {
          setBanner({
            tone: "ink",
            text: error instanceof Error ? error.message : "Transcription failed.",
          });
        }
      } finally {
        if (runIdRef.current === runId) {
          if (abortControllerRef.current === controller) {
            abortControllerRef.current = null;
          }
          setBusy(false);
          setIsAutoRun(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    const key = autoTranscribeKey?.trim();
    if (!key || !sourceBlob || cues.length > 0) return;
    if (handledAutoKeysRef.current.has(key)) return;

    const timerId = window.setTimeout(() => {
      if (handledAutoKeysRef.current.has(key) || cuesCountRef.current > 0) return;
      handledAutoKeysRef.current.add(key);
      void runTranscription(sourceBlob, modelId, true);
    }, 0);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [autoTranscribeKey, sourceBlob, cues.length, modelId, runTranscription]);

  const generate = () => {
    if (!sourceBlob || busy) return;
    void runTranscription(sourceBlob, modelId, false);
  };

  const importFile = async (file: File) => {
    cancelTranscription(false);
    try {
      const parsed = parseSubtitles(await file.text(), file.name);
      onChangeCues(parsed);
      setBanner({
        tone: parsed.length === 0 ? "ink" : "sage",
        text:
          parsed.length === 0
            ? `No cues found in ${file.name}.`
            : `Imported ${parsed.length} cues from ${file.name}.`,
      });
    } catch (error) {
      setBanner({
        tone: "ink",
        text: error instanceof Error ? error.message : "Could not import that subtitle file.",
      });
    }
  };

  const handleReplaceAll = () => {
    if (!findQuery || totalMatches === 0) return;
    const { nextCues, replacedCount, affectedCues } = replaceAllInCues(
      ordered,
      findQuery,
      replaceText,
      caseInsensitive,
    );
    if (replacedCount === 0) return;
    onChangeCues(nextCues);
    setBanner({
      tone: "sage",
      text: `Replaced ${replacedCount} ${replacedCount === 1 ? "occurrence" : "occurrences"} across ${affectedCues} ${affectedCues === 1 ? "cue" : "cues"}.`,
    });
  };

  const handleGlobalShift = (deltaSec: number) => {
    if (ordered.length === 0) return;
    onChangeCues(shiftSubtitleCues(ordered, deltaSec));
  };

  return (
    <section className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto bg-canvas text-ink">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[13px] font-semibold tracking-display text-ink">Subtitles</h2>
          <p className="mt-0.5 text-[11.5px] leading-snug text-ink-muted">
            Local Whisper. Nothing leaves this browser.
          </p>
        </div>
        <span className="shrink-0 rounded border border-sage-border bg-sage-bg px-1.5 py-0.5 text-[10px] font-medium text-sage">
          On-device
        </span>
      </header>

      <WorkflowStepper
        busy={busy}
        hasCues={ordered.length > 0}
        burnEnabled={style.enabled}
        onRequestBurnExport={onRequestBurnExport}
      />

      {busy && phase && (
        <TranscriptionStatusBanner
          phase={phase}
          isAutoRun={isAutoRun}
          onCancel={() => cancelTranscription(true)}
        />
      )}

      <div className="space-y-2.5 rounded-[6px] border border-hairline bg-surface p-3">
        <div className="grid grid-cols-2 gap-1.5">
          {MODELS.map((model) => {
            const selected = model.id === modelId;
            return (
              <button
                key={model.id}
                type="button"
                disabled={busy}
                onClick={() => setModelId(model.id)}
                className={`rounded-[5px] border px-2 py-1.5 text-left text-[11px] font-semibold leading-tight transition-colors disabled:opacity-50 ${
                  selected
                    ? "border-butter bg-butter text-butter-ink"
                    : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                }`}
              >
                {model.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={!sourceBlob || busy}
          onClick={generate}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-[5px] bg-butter px-3 py-2 text-[12px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover active:scale-[0.99] disabled:opacity-40"
        >
          {busy ? <LoaderCircle size={13} className="animate-spin" /> : <Sparkles size={13} />}
          <span>
            {busy
              ? "Transcribing Locally…"
              : ordered.length > 0
                ? "Re-Transcribe with Local Whisper"
                : "Generate Auto-Subtitles (Local Whisper)"}
          </span>
        </button>

        {!sourceBlob && (
          <p className="text-[11px] text-ink-subtle">Record or load a clip to generate subtitles.</p>
        )}

        {banner && (
          <p
            className={`rounded-[4px] border px-2.5 py-1.5 text-[11.5px] leading-snug ${
              banner.tone === "sage"
                ? "border-sage-border bg-sage-bg text-sage"
                : "border-hairline bg-canvas text-ink"
            }`}
          >
            {banner.text}
          </p>
        )}

        <div className="flex flex-wrap gap-1.5 border-t border-hairline pt-2.5">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-[11.5px] font-medium text-ink transition-colors hover:border-hairline-strong"
          >
            <Upload size={12} />
            <span>Import .srt / .vtt</span>
          </button>
          <button
            type="button"
            disabled={ordered.length === 0}
            onClick={() =>
              downloadText("subtitles.srt", serializeSrt(ordered), "application/x-subrip")
            }
            className="inline-flex items-center gap-1.5 rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-[11.5px] font-medium text-ink transition-colors hover:border-hairline-strong disabled:opacity-40"
          >
            <Download size={12} />
            <span>Download .srt</span>
          </button>
          <button
            type="button"
            disabled={ordered.length === 0}
            onClick={() => downloadText("subtitles.vtt", serializeVtt(ordered), "text/vtt")}
            className="inline-flex items-center gap-1.5 rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-[11.5px] font-medium text-ink transition-colors hover:border-hairline-strong disabled:opacity-40"
          >
            <Download size={12} />
            <span>Download .vtt</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".srt,.vtt,text/vtt,application/x-subrip"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void importFile(file);
            }}
          />
        </div>
      </div>

      {onRequestBurnExport && ordered.length > 0 && (
        <button
          type="button"
          onClick={onRequestBurnExport}
          className="inline-flex w-full shrink-0 items-center justify-center gap-1.5 rounded-[5px] bg-butter px-3.5 py-2.5 text-[12.5px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover active:scale-[0.99]"
        >
          <span>Burn Subtitles &amp; Export →</span>
        </button>
      )}

      <div className="flex min-h-[300px] flex-1 flex-col overflow-hidden rounded-[6px] border border-hairline bg-surface">
        <div className="flex items-center justify-between gap-2 border-b border-hairline px-3 py-2.5">
          <div className="flex items-center gap-2">
            <h3 className="text-[12px] font-semibold tracking-display text-ink">
              Transcript &amp; Timing
            </h3>
            <span className="rounded border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-ink-muted">
              {ordered.length}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onChangeCues(addCueAtPlayhead(ordered, currentTime))}
            className="inline-flex items-center gap-1 rounded-[4px] bg-butter px-2 py-1 text-[11px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover active:scale-95"
          >
            <Plus size={12} />
            <span>Add at playhead</span>
          </button>
        </div>

        <FindReplaceBar
          findQuery={findQuery}
          replaceText={replaceText}
          caseInsensitive={caseInsensitive}
          matchCount={totalMatches}
          disabled={ordered.length === 0}
          onChangeFind={setFindQuery}
          onChangeReplace={setReplaceText}
          onToggleCaseInsensitive={() => setCaseInsensitive((prev) => !prev)}
          onReplaceAll={handleReplaceAll}
        />

        <TimingOffsetBar disabled={ordered.length === 0} onShift={handleGlobalShift} />

        <div ref={listRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
          {ordered.length === 0 ? (
            <div className="rounded-[5px] border border-dashed border-hairline bg-canvas px-3 py-8 text-center">
              <p className="text-[12.5px] leading-relaxed text-ink-muted">
                No cues yet. Generate with local Whisper, import an .srt or .vtt file, or add one
                at the playhead.
              </p>
            </div>
          ) : (
            ordered.map((cue, index) => (
              <CueRow
                key={cue.id}
                index={index}
                cue={cue}
                active={cue.id === activeId}
                matchCount={matchCountsById.get(cue.id) ?? 0}
                canMergeNext={index < ordered.length - 1}
                rowRef={
                  cue.id === activeId
                    ? (node) => {
                        activeRowRef.current = node;
                      }
                    : undefined
                }
                onSeek={onSeek}
                onChange={(patch) => onChangeCues(updateCue(ordered, cue.id, patch))}
                onNudge={(edge, delta) => onChangeCues(nudgeCueEdge(ordered, cue.id, edge, delta))}
                onSetToPlayhead={(edge) =>
                  onChangeCues(setCueEdgeToPlayhead(ordered, cue.id, edge, currentTime))
                }
                onSplit={() => {
                  const [left, right] = splitCue(cue);
                  onChangeCues(
                    sortCues(ordered.flatMap((item) => (item.id === cue.id ? [left, right] : [item]))),
                  );
                }}
                onMergeNext={() => onChangeCues(mergeCueWithNext(ordered, index))}
                onDelete={() => onChangeCues(ordered.filter((item) => item.id !== cue.id))}
              />
            ))
          )}
        </div>
      </div>

      <BurnInStyleCard
        style={style}
        open={styleOpen}
        onToggleOpen={() => setStyleOpen((prev) => !prev)}
        onPatchStyle={patchStyle}
      />
    </section>
  );
}
