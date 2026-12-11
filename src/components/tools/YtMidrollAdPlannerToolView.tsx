"use client";

import { useEffect, useState } from "react";
import { Clipboard, Download, ListVideo, Plus, Trash2, Upload } from "lucide-react";
import { parseChapterList, parseChapterTime } from "@/lib/chapter-builder";
import {
  canPlaceMidroll, formatMidrollCsv, formatMidrollEdl, formatMidrollList, formatMidrollTime,
  INTRO_SECONDS, isMidrollEligible, MAX_VIDEO_SECONDS, MIDROLL_STRATEGIES, midrollPlacementLabel,
  OUTRO_SECONDS, suggestMidrollSlots, type MidrollSpacing,
} from "@/lib/yt-midroll-ad-planner";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

const panel = "min-w-0 rounded-2xl border border-hairline bg-surface p-4 sm:p-5";
const field = "min-w-0 rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-butter";
const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-hairline-strong px-3 py-2 text-xs font-semibold hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";
const primary = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg bg-butter px-3 py-2 text-xs font-semibold text-butter-ink hover:bg-butter-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";

export function YtMidrollAdPlannerToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}) {
  const [durationInput, setDurationInput] = useState("");
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [markerInput, setMarkerInput] = useState("");
  const [spacing, setSpacing] = useState<MidrollSpacing>(150);
  const [slotTimes, setSlotTimes] = useState<number[]>([]);
  const [time, setTime] = useState(0);
  const [status, setStatus] = useState("");

  const parsedDuration = parseChapterTime(durationInput);
  const duration = parsedDuration && parsedDuration <= MAX_VIDEO_SECONDS ? parsedDuration : 0;
  const eligible = isMidrollEligible(duration);
  const playhead = Math.min(time, duration);
  const markers = new Map<number, string>();
  for (const { start, title } of parseChapterList(markerInput)) {
    if (start < duration && !markers.has(start)) markers.set(start, title);
  }
  const markerTimes = new Set(markers.keys());
  const slots = slotTimes.filter((seconds) => canPlaceMidroll(seconds, duration)).sort((a, b) => a - b);
  const hasSlot = slots.includes(playhead);
  const canAddAt = (seconds: number) => canPlaceMidroll(seconds, duration) && !slots.includes(seconds);
  const timestamps = formatMidrollList(slots);
  const percent = (seconds: number) => `${seconds / duration * 100}%`;

  useEffect(() => {
    if (!pendingFile) return;
    const media = document.createElement(pendingFile.type.startsWith("audio/") ? "audio" : "video");
    const url = URL.createObjectURL(pendingFile);
    const unavailable = "Could not read this file’s duration. Enter it manually or try a browser-compatible file.";

    function finish(message: string) {
      setStatus(message);
      setPendingFile(null);
    }

    const timeout = window.setTimeout(() => finish(unavailable), 15000);
    media.preload = "metadata";
    media.onloadedmetadata = () => {
      const seconds = Math.floor(media.duration);
      if (!Number.isFinite(seconds) || seconds < 1) {
        finish(unavailable);
      } else {
        setDurationInput(formatMidrollTime(seconds));
        setTime(0);
        finish(`Duration loaded from ${pendingFile.name}.`);
      }
    };
    media.onerror = () => finish(unavailable);
    media.src = url;

    return () => {
      window.clearTimeout(timeout);
      media.onloadedmetadata = media.onerror = null;
      media.removeAttribute("src");
      media.load();
      URL.revokeObjectURL(url);
    };
  }, [pendingFile]);

  function loadFile(file: File) {
    setPendingFile(file);
    setStatus(`Reading duration from ${file.name}…`);
  }

  useIncomingPayload(incomingPayload, ({ kind, file }) => {
    if ((kind === "video" || kind === "audio") && file) loadFile(file);
  });

  function suggestSlots() {
    const next = suggestMidrollSlots(duration, spacing, [...markerTimes]);
    setSlotTimes(next);
    setTime(next[0] ?? 0);
    setStatus(`Suggested ${next.length} ad slots.`);
  }

  function nudgeSlot(seconds: number) {
    if (!hasSlot || !canAddAt(seconds)) return;
    setSlotTimes(slots.map((slot) => slot === playhead ? seconds : slot));
    setTime(seconds);
    setStatus(`Ad slot moved to ${formatMidrollTime(seconds)}.`);
  }

  async function copyTimestamps() {
    try {
      await navigator.clipboard.writeText(timestamps);
    } catch {
      setStatus("Clipboard access is unavailable. Select and copy the timestamp list below.");
      return;
    }
    setStatus("Timestamps copied.");
    onRunComplete?.();
  }

  function download(format: "txt" | "csv" | "edl") {
    const content = format === "csv" ? formatMidrollCsv(slots, markerTimes) :
      format === "edl" ? formatMidrollEdl(slots) : timestamps;
    const url = URL.createObjectURL(new Blob([content], {
      type: format === "csv" ? "text/csv;charset=utf-8" : "text/plain;charset=utf-8",
    }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `youtube-midroll-slots.${format}`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus(`Downloaded ${format.toUpperCase()} slots.`);
    onRunComplete?.();
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 text-ink sm:px-6 lg:px-8">
      <header className="flex items-start gap-3">
        <div className="rounded-xl border border-hairline bg-surface p-2.5 text-butter">
          <ListVideo size={22} aria-hidden="true" />
        </div>
        <div>
          <h1 className="tracking-display text-xl font-semibold sm:text-2xl">YouTube Mid-Roll Ad-Break &amp; Natural Pause Planner</h1>
          <p className="mt-1 text-sm text-ink-muted">Plan manual ad slots around chapter changes, scene cuts, and pauses.</p>
        </div>
      </header>

      <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
        <section className={panel} aria-labelledby="midroll-setup-heading">
          <h2 id="midroll-setup-heading" className="font-semibold">Video and strategy</h2>
          <div
            className="bg-dot-grid mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-hairline-strong bg-canvas p-3"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              const file = event.dataTransfer.files[0];
              if (file) loadFile(file);
            }}
          >
            <label className="flex flex-col gap-1 text-xs font-medium">
              Total video duration
              <input
                className={`${field} w-36 font-mono`}
                value={durationInput}
                placeholder="MM:SS"
                aria-invalid={Boolean(durationInput.trim()) && !duration}
                aria-describedby="midroll-eligibility"
                onChange={(event) => {
                  setPendingFile(null);
                  setDurationInput(event.target.value);
                  setStatus("");
                }}
              />
            </label>
            <label className={`${button} cursor-pointer focus-within:outline-2 focus-within:outline-butter`}>
              <Upload size={14} aria-hidden="true" /> Open local media
              <input
                type="file"
                accept="audio/*,video/*"
                className="sr-only"
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  if (file) loadFile(file);
                  event.currentTarget.value = "";
                }}
              />
            </label>
            <p className="basis-full text-xs text-ink-muted">Drop a video or audio file here to read its duration locally.</p>
          </div>
          <p id="midroll-eligibility" className={`mt-2 text-xs ${eligible ? "text-sage" : "text-ink-muted"}`}>
            {eligible ? "Meets the 8-minute duration requirement for monetized videos." :
              durationInput.trim() && !duration ? "Enter a valid duration up to 12 hours (MM:SS or HH:MM:SS)." :
              "YouTube mid-roll ads require a monetized video at least 8 minutes long."}
          </p>
          <label className="mt-4 flex flex-col gap-1 text-xs font-medium">
            Placement strategy
            <select
              className={field}
              value={spacing}
              onChange={(event) => {
                const strategy = MIDROLL_STRATEGIES.find(({ spacing }) => String(spacing) === event.target.value);
                if (strategy) setSpacing(strategy.spacing);
              }}
            >
              {MIDROLL_STRATEGIES.map(({ label, spacing }) => (
                <option key={spacing} value={spacing}>{label} · about every {formatMidrollTime(spacing)}</option>
              ))}
            </select>
          </label>
        </section>

        <section className={panel}>
          <label className="flex flex-col gap-2">
            <span className="font-semibold">Transition and pause markers <span className="text-xs font-normal text-ink-muted">(optional)</span></span>
            <span className="text-xs text-ink-muted">Paste YouTube chapters, scene cuts, or silence markers. Use one whole-second timestamp per line.</span>
            <textarea
              className={`${field} min-h-32 w-full resize-y font-mono`}
              placeholder={"00:00 Introduction\n02:34 New chapter\n04:54 Pause"}
              value={markerInput}
              onChange={(event) => setMarkerInput(event.target.value)}
            />
          </label>
          {markerInput.trim() && <p className="mt-2 text-xs text-ink-muted">{markers.size} markers within the video.</p>}
        </section>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[1.4fr_1fr]">
        <section className={panel} aria-labelledby="midroll-timeline-heading">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="midroll-timeline-heading" className="font-semibold">Ad slot timeline</h2>
            <button type="button" className={primary} disabled={!eligible} onClick={suggestSlots}>
              {slots.length ? "Replace with suggestions" : "Suggest ad slots"}
            </button>
          </div>

          {duration > 0 ? (
            <>
              <div className="mt-4 flex items-center justify-between gap-2 text-xs">
                <span className="text-ink-muted">Playhead</span>
                <span className="font-mono tabular-nums">{formatMidrollTime(playhead)} / {formatMidrollTime(duration)}</span>
              </div>
              <div className="relative mx-2 mt-3 h-12 rounded-md border border-hairline bg-surface-elevated">
                <span className="absolute inset-y-0 left-0 rounded-l-md bg-ink/10" title="Protected intro"
                  style={{ width: percent(Math.min(INTRO_SECONDS, duration)) }} />
                <span className="absolute inset-y-0 right-0 rounded-r-md bg-ink/10" title="Protected outro"
                  style={{ width: percent(Math.min(OUTRO_SECONDS, Math.max(duration - INTRO_SECONDS, 0))) }} />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 z-10 w-px bg-ink"
                  style={{ left: percent(playhead) }}
                />
                {[...markers].map(([seconds, title]) => {
                  const label = `${formatMidrollTime(seconds)} ${title || "Transition or pause"}`;
                  return (
                    <button
                      key={seconds} type="button" title={label} aria-label={`Jump to ${label}`}
                      className="absolute top-1/2 flex h-1/2 w-3 -translate-x-1/2 justify-center rounded hover:bg-canvas focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-butter"
                      style={{ left: percent(seconds) }}
                      onClick={() => setTime(seconds)}
                    >
                      <span className="h-full w-px bg-ink-muted" />
                    </button>
                  );
                })}
                {slots.map((seconds) => {
                  const label = midrollPlacementLabel(seconds, markerTimes);
                  return (
                    <button
                      key={seconds} type="button" title={`${formatMidrollTime(seconds)} · ${label}`}
                      aria-label={`Select ad slot at ${formatMidrollTime(seconds)}, ${label}`}
                      aria-pressed={playhead === seconds}
                      className="absolute top-0 z-10 flex h-1/2 w-5 -translate-x-1/2 items-center justify-center rounded hover:bg-canvas focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-butter"
                      style={{ left: percent(seconds) }}
                      onClick={() => setTime(seconds)}
                    >
                      <span className={`size-2.5 rounded-full ${markerTimes.has(seconds) ? "bg-sage" : "bg-amber-500"}`} />
                    </button>
                  );
                })}
              </div>
              <input
                type="range" aria-label="Scrub ad slot timeline" aria-valuetext={formatMidrollTime(playhead)}
                className="mt-2 w-full" min={0} max={duration} value={playhead}
                onChange={(event) => setTime(Number(event.target.value))}
              />
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
                <li><span aria-hidden="true" className="mr-1 inline-block size-2 rounded-sm bg-ink/15" />Protected zones (first 60s, last 30s)</li>
                <li><span aria-hidden="true" className="mr-1 inline-block h-2 w-px bg-ink-muted" />Chapter / pause marker</li>
                <li><span aria-hidden="true" className="mr-1 inline-block size-2 rounded-full bg-sage" />Natural Pause</li>
                <li><span aria-hidden="true" className="mr-1 inline-block size-2 rounded-full bg-amber-500" />Check Transition</li>
              </ul>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button type="button" className={button} disabled={!canAddAt(playhead)} onClick={() => {
                  setSlotTimes([...slots, playhead]);
                  setStatus(`Ad slot added at ${formatMidrollTime(playhead)}.`);
                }}>
                  <Plus size={14} aria-hidden="true" /> Add at playhead
                </button>
                <button type="button" aria-label="Nudge selected slot back one second" className={button}
                  disabled={!hasSlot || !canAddAt(playhead - 1)} onClick={() => nudgeSlot(playhead - 1)}>−1 sec</button>
                <button type="button" aria-label="Nudge selected slot forward one second" className={button}
                  disabled={!hasSlot || !canAddAt(playhead + 1)} onClick={() => nudgeSlot(playhead + 1)}>+1 sec</button>
                <button type="button" className={button} disabled={!hasSlot} onClick={() => {
                  setSlotTimes(slots.filter((seconds) => seconds !== playhead));
                  setStatus(`Ad slot removed at ${formatMidrollTime(playhead)}.`);
                }}>
                  <Trash2 size={14} aria-hidden="true" /> Remove selected slot
                </button>
              </div>
              <p className="mt-3 text-xs text-ink-muted">Listen at amber slots and move them if they interrupt speech or action.</p>
            </>
          ) : (
            <p className="mt-4 rounded-lg border border-dashed border-hairline-strong p-4 text-sm text-ink-muted">
              Enter a duration to open the timeline.
            </p>
          )}
          <p role="status" className="mt-3 break-words text-xs text-ink-muted empty:sr-only">{status}</p>
        </section>

        <section className={panel} aria-labelledby="midroll-export-heading">
          <h2 id="midroll-export-heading" className="font-semibold">Ad slots &amp; exports</h2>
          {slots.length > 0 && (
            <ol className="mt-3 max-h-64 space-y-1 overflow-y-auto rounded-lg border border-hairline bg-canvas p-2">
              {slots.map((seconds) => (
                <li key={seconds}>
                  <button
                    type="button" aria-pressed={playhead === seconds}
                    className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter aria-pressed:bg-surface-active"
                    onClick={() => setTime(seconds)}
                  >
                    <span className="font-mono text-sm tabular-nums">{formatMidrollTime(seconds)}</span>
                    <span className={markerTimes.has(seconds) ? "text-sage" : "text-ink-muted"}>
                      <span aria-hidden="true" className={`mr-1.5 inline-block size-2 rounded-full ${markerTimes.has(seconds) ? "bg-sage" : "bg-amber-500"}`} />
                      {midrollPlacementLabel(seconds, markerTimes)}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          )}
          <label className="mt-3 flex flex-col gap-1 text-xs font-medium">
            YouTube Studio timestamps (MM:SS)
            <textarea readOnly className={`${field} min-h-24 w-full resize-y font-mono`}
              value={timestamps} placeholder="Ad slot timestamps will appear here" />
          </label>
          <p className="mt-2 text-xs text-ink-muted">In YouTube Studio, add each timestamp as a manual ad slot.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={primary} disabled={!timestamps} onClick={() => void copyTimestamps()}>
              <Clipboard size={14} aria-hidden="true" /> Copy timestamps
            </button>
            {(["txt", "csv", "edl"] as const).map((format) => (
              <button key={format} type="button" className={button} disabled={!timestamps} onClick={() => download(format)}>
                <Download size={14} aria-hidden="true" /> {format === "edl" ? "EDL (30 fps)" : format.toUpperCase()}
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
