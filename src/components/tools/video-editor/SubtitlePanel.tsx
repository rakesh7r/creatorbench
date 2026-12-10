"use client";

import { useEffect, useRef, useState } from "react";
import {
  Download,
  LoaderCircle,
  Plus,
  Scissors,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import {
  createSubtitleCueId,
  parseSubtitles,
  serializeSrt,
  serializeVtt,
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

const TEXT_SWATCHES = ["#FFFFFF", "#F4EFEA", "#FFF3B0", "#110F0E"] as const;
const ACCENT_SWATCHES = ["#FACC15", "#DF8457", "#A9BA8A", "#FFFFFF"] as const;
const OUTLINE_SWATCHES = ["#110F0E", "#000000", "#F4EFEA"] as const;

function roundSeconds(seconds: number): number {
  if (!Number.isFinite(seconds) || seconds < 0) return 0;
  return Math.round(seconds * 1000) / 1000;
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
        patch.startTime !== undefined ? roundSeconds(patch.startTime) : cue.startTime;
      let endTime = patch.endTime !== undefined ? roundSeconds(patch.endTime) : cue.endTime;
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

function progressLabel(status: string): string {
  switch (status) {
    case "decoding":
      return "Reading audio";
    case "initiate":
    case "download":
    case "loading-model":
      return "Preparing Whisper";
    case "progress":
      return "Downloading model";
    case "done":
      return "Model file ready";
    case "ready":
      return "Model ready";
    case "transcribing":
      return "Transcribing on device";
    case "fallback":
      return "WebGPU unavailable, using WASM";
    default:
      return "Working";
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
        className={`relative h-4 w-7 shrink-0 rounded-full border border-hairline ${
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
              className={`h-5 w-5 rounded-[3px] border ${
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

function CueRow({
  index,
  cue,
  active,
  rowRef,
  onSeek,
  onChange,
  onSplit,
  onDelete,
}: {
  index: number;
  cue: SubtitleCue;
  active: boolean;
  rowRef?: (node: HTMLDivElement | null) => void;
  onSeek: (timeSec: number) => void;
  onChange: (patch: Partial<Pick<SubtitleCue, "startTime" | "endTime" | "text">>) => void;
  onSplit: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      ref={rowRef}
      data-cue-id={cue.id}
      onClick={() => onSeek(cue.startTime)}
      className={`rounded-[5px] border p-2.5 transition-colors ${
        active ? "border-butter bg-surface-elevated" : "border-hairline bg-canvas"
      }`}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onSeek(cue.startTime);
            }}
            className={`rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
              active
                ? "bg-butter font-semibold text-butter-ink"
                : "border border-hairline bg-surface text-ink-muted hover:text-ink"
            }`}
          >
            #{index + 1}
          </button>
          <label className="flex items-center gap-1 text-[10.5px] text-ink-subtle">
            <span>In</span>
            <input
              type="number"
              min={0}
              step={0.01}
              value={cue.startTime}
              aria-label={`Cue ${index + 1} start`}
              onClick={(event) => event.stopPropagation()}
              onChange={(event) => {
                const next = Number(event.target.value);
                if (Number.isFinite(next)) onChange({ startTime: next });
              }}
              className="w-[68px] rounded border border-hairline bg-surface px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-ink outline-none focus:border-butter"
            />
          </label>
          <label className="flex items-center gap-1 text-[10.5px] text-ink-subtle">
            <span>Out</span>
            <input
              type="number"
              min={0}
              step={0.01}
              value={cue.endTime}
              aria-label={`Cue ${index + 1} end`}
              onClick={(event) => event.stopPropagation()}
              onChange={(event) => {
                const next = Number(event.target.value);
                if (Number.isFinite(next)) onChange({ endTime: next });
              }}
              className="w-[68px] rounded border border-hairline bg-surface px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-ink outline-none focus:border-butter"
            />
          </label>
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
            className="rounded p-1 text-ink-subtle hover:bg-surface-hover hover:text-ink"
          >
            <Scissors size={12} />
          </button>
          <button
            type="button"
            aria-label={`Delete cue ${index + 1}`}
            title="Delete cue"
            onClick={(event) => {
              event.stopPropagation();
              onDelete();
            }}
            className="rounded p-1 text-ink-subtle hover:bg-surface-hover hover:text-ink"
          >
            <Trash2 size={12} />
          </button>
        </div>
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

export function SubtitlePanel({
  sourceBlob,
  currentTime,
  cues,
  style,
  onChangeCues,
  onChangeStyle,
  onSeek,
}: SubtitlePanelProps) {
  const [modelId, setModelId] = useState<WhisperModelId>("Xenova/whisper-tiny.en");
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<WhisperProgress | null>(null);
  const [banner, setBanner] = useState<{ tone: "sage" | "ink"; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const activeRowRef = useRef<HTMLDivElement | null>(null);

  const ordered = sortCues(cues);
  const activeId = activeCueId(ordered, currentTime);
  const percent =
    phase?.progress !== undefined && Number.isFinite(phase.progress)
      ? Math.max(0, Math.min(100, Math.round(phase.progress)))
      : null;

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

  const generate = async () => {
    if (!sourceBlob || busy) return;
    setBusy(true);
    setBanner(null);
    setPhase({ status: "decoding" });
    try {
      const next = await transcribeAudioWithWhisper(sourceBlob, {
        modelId,
        onProgress: (progress) => setPhase(progress),
      });
      onChangeCues(next);
      setPhase(null);
      setBanner({
        tone: "sage",
        text:
          next.length === 0
            ? "No speech detected in this clip."
            : `Generated ${next.length} subtitle cues on this device.`,
      });
    } catch (error) {
      setPhase(null);
      setBanner({
        tone: "ink",
        text: error instanceof Error ? error.message : "Transcription failed.",
      });
    } finally {
      setBusy(false);
    }
  };

  const importFile = async (file: File) => {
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

  return (
    <section className="flex h-full min-h-0 flex-col gap-3 bg-canvas text-ink">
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
                className={`rounded-[5px] border px-2 py-1.5 text-left text-[11px] font-semibold leading-tight disabled:opacity-50 ${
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
          onClick={() => {
            void generate();
          }}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-[5px] bg-butter px-3 py-2 text-[12px] font-semibold text-butter-ink hover:bg-butter-hover disabled:opacity-40"
        >
          {busy ? <LoaderCircle size={13} className="animate-spin" /> : <Sparkles size={13} />}
          <span>Generate Auto-Subtitles (Local Whisper)</span>
        </button>

        {!sourceBlob && (
          <p className="text-[11px] text-ink-subtle">Record or load a clip to generate subtitles.</p>
        )}

        {phase && (
          <div className="space-y-1.5" aria-live="polite">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-ink-muted">{progressLabel(phase.status)}</span>
              {percent !== null && (
                <span className="font-mono tabular-nums text-sage">{percent}%</span>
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
            {phase.file && (
              <p className="truncate font-mono text-[10px] text-ink-subtle">{phase.file}</p>
            )}
          </div>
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
            className="inline-flex items-center gap-1.5 rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-[11.5px] font-medium text-ink hover:border-hairline-strong"
          >
            <Upload size={12} />
            <span>Import .srt / .vtt</span>
          </button>
          <button
            type="button"
            disabled={ordered.length === 0}
            onClick={() => downloadText("subtitles.srt", serializeSrt(ordered), "application/x-subrip")}
            className="inline-flex items-center gap-1.5 rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-[11.5px] font-medium text-ink hover:border-hairline-strong disabled:opacity-40"
          >
            <Download size={12} />
            <span>Export .srt</span>
          </button>
          <button
            type="button"
            disabled={ordered.length === 0}
            onClick={() => downloadText("subtitles.vtt", serializeVtt(ordered), "text/vtt")}
            className="inline-flex items-center gap-1.5 rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-[11.5px] font-medium text-ink hover:border-hairline-strong disabled:opacity-40"
          >
            <Download size={12} />
            <span>Export .vtt</span>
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

      <div className="space-y-3 rounded-[6px] border border-hairline bg-surface p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[12px] font-semibold tracking-display text-ink">Burn-in style</h3>
          <ToggleField
            label={style.enabled ? "Enabled" : "Off"}
            checked={style.enabled}
            onChange={(enabled) => patchStyle({ enabled })}
          />
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {PRESETS.map((preset) => {
            const selected = style.preset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => patchStyle({ preset: preset.id })}
                className={`rounded-[5px] border p-2 text-left ${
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
            onChange={(fontSize) => patchStyle({ fontSize })}
          />
          <SliderField
            label="Vertical Position Y"
            valueLabel={`${Math.round(style.positionY * 100)}%`}
            min={0.1}
            max={0.95}
            step={0.01}
            value={style.positionY}
            onChange={(positionY) => patchStyle({ positionY })}
          />
          <SliderField
            label="Max Chars/Line"
            valueLabel={`${Math.round(style.maxCharsPerLine)}`}
            min={12}
            max={60}
            step={1}
            value={style.maxCharsPerLine}
            onChange={(maxCharsPerLine) => patchStyle({ maxCharsPerLine })}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 border-t border-hairline pt-3 sm:grid-cols-3">
          <ColorField
            label="Text"
            value={style.textColor}
            fallback="#FFFFFF"
            swatches={TEXT_SWATCHES}
            onChange={(textColor) => patchStyle({ textColor })}
          />
          <ColorField
            label="Accent"
            value={style.accentColor}
            fallback="#FACC15"
            swatches={ACCENT_SWATCHES}
            onChange={(accentColor) => patchStyle({ accentColor })}
          />
          <ColorField
            label="Outline"
            value={style.outlineColor}
            fallback="#110F0E"
            swatches={OUTLINE_SWATCHES}
            onChange={(outlineColor) => patchStyle({ outlineColor })}
          />
        </div>

        <ToggleField
          label="Uppercase"
          checked={style.uppercase}
          onChange={(uppercase) => patchStyle({ uppercase })}
        />
      </div>

      <div className="flex min-h-[280px] flex-1 flex-col overflow-hidden rounded-[6px] border border-hairline bg-surface">
        <div className="flex items-center justify-between gap-2 border-b border-hairline px-3 py-2.5">
          <div className="flex items-center gap-2">
            <h3 className="text-[12px] font-semibold tracking-display text-ink">Cues</h3>
            <span className="rounded border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-ink-muted">
              {ordered.length}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onChangeCues(addCueAtPlayhead(ordered, currentTime))}
            className="inline-flex items-center gap-1 rounded-[4px] bg-butter px-2 py-1 text-[11px] font-semibold text-butter-ink hover:bg-butter-hover"
          >
            <Plus size={12} />
            <span>Add at playhead</span>
          </button>
        </div>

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
                rowRef={
                  cue.id === activeId
                    ? (node) => {
                        activeRowRef.current = node;
                      }
                    : undefined
                }
                onSeek={onSeek}
                onChange={(patch) => onChangeCues(updateCue(ordered, cue.id, patch))}
                onSplit={() => {
                  const [left, right] = splitCue(cue);
                  onChangeCues(sortCues(ordered.flatMap((item) => (item.id === cue.id ? [left, right] : [item]))));
                }}
                onDelete={() => onChangeCues(ordered.filter((item) => item.id !== cue.id))}
              />
            ))
          )}
        </div>
      </div>
    </section>
  );
}
