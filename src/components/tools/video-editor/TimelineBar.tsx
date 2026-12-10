"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  Crosshair,
  Film,
  Gauge,
  Music,
  Plus,
  Scissors,
  Sparkles,
  Subtitles,
  Trash2,
  Volume2,
  VolumeX,
  ZoomIn,
} from "lucide-react";
import type {
  BuiltinMusicId,
  ClipSegment,
  MusicTrackConfig,
  SubtitleCue,
  ZoomKeyframe,
} from "@/types/video-editor";
import {
  createTimelineId,
  deleteSegmentById,
  formatTimelineClock,
  getSegmentOutputDuration,
  getSegmentOutputRanges,
  getTotalOutputDuration,
  splitSegmentAtOutputTime,
  TIMELINE_SPEED_OPTIONS,
  updateSegment,
} from "@/lib/video-editor/timeline";
import { sliceWaveformPeaksForRange } from "@/lib/video-editor/waveform";

export interface TimelineBarProps {
  segments: ClipSegment[];
  zoomKeyframes: ZoomKeyframe[];
  cues: SubtitleCue[];
  music: MusicTrackConfig;
  currentTime: number;
  selectedSegmentId: string | null;
  selectedZoomId: string | null;
  hasMouseTrack: boolean;
  onSeek: (outputTime: number) => void;
  onSelectSegment: (id: string | null) => void;
  onSelectZoom: (id: string | null) => void;
  onChangeSegments: (next: ClipSegment[]) => void;
  onChangeZoomKeyframes: (next: ZoomKeyframe[]) => void;
  onAutoGenerateZoom: () => void;
  onTogglePickZoomTarget: () => void;
  pickingZoomTarget: boolean;
  waveformPeaks?: number[];
  onUpdateCueTiming?: (
    cueId: string,
    startTime: number,
    endTime: number
  ) => void;
  onSelectCue?: (cueId: string) => void;
}

type CueDragMode = "move" | "resize-start" | "resize-end";

interface CueDragSession {
  cueId: string;
  mode: CueDragMode;
  pointerId: number;
  startClientX: number;
  initialStart: number;
  initialEnd: number;
  lastEmittedStart: number;
  lastEmittedEnd: number;
  moved: boolean;
}

interface ActiveCueDrag {
  cueId: string;
  mode: CueDragMode;
  startTime: number;
  endTime: number;
}

const MIN_CUE_DURATION_SEC = 0.15;
const CUE_DRAG_THRESHOLD_PX = 3;

const CLIP_TONES = [
  "bg-butter/20 border-butter/45 hover:bg-butter/25",
  "bg-sage-bg border-sage-border hover:bg-sage/20",
  "bg-surface-elevated border-hairline-strong hover:bg-surface-active",
  "bg-butter/12 border-butter/30 hover:bg-butter/18",
] as const;

const BUILTIN_MUSIC_LABELS: Record<BuiltinMusicId, string> = {
  none: "No music",
  "lofi-chill": "Lo-Fi Chill",
  "ambient-pulse": "Ambient Pulse",
  "upbeat-tech": "Upbeat Tech",
};

const TOOLBAR_BTN =
  "inline-flex items-center gap-1.5 rounded-md border border-hairline bg-canvas px-2.5 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-45";

const TOOLBAR_BTN_ACTIVE =
  "inline-flex items-center gap-1.5 rounded-md border border-butter bg-butter px-2.5 py-1.5 text-xs font-semibold text-butter-ink transition-colors hover:bg-butter-hover disabled:cursor-not-allowed disabled:opacity-45";

function computeRulerTicks(totalDuration: number): number[] {
  if (totalDuration <= 0) return [0];
  const candidates = [0.5, 1, 2, 5, 10, 15, 30, 60, 120];
  const step =
    candidates.find((interval) => totalDuration / interval <= 12) ??
    Math.ceil(totalDuration / 10);

  const ticks: number[] = [];
  for (let t = 0; t <= totalDuration + 0.0001; t += step) {
    ticks.push(Math.round(t * 100) / 100);
  }
  return ticks;
}

function formatRulerTick(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const hasFraction = Math.abs(safe - Math.round(safe)) > 0.01;
  if (hasFraction) {
    return `${mins}:${String(secs).padStart(2, "0")}.${Math.round((safe % 1) * 10)}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

function roundTimelineSec(sec: number): number {
  if (!Number.isFinite(sec) || sec < 0) return 0;
  return Math.round(sec * 1000) / 1000;
}

function computeDraggedCueRange(
  session: CueDragSession,
  deltaSec: number,
  totalDuration: number
): { startTime: number; endTime: number } {
  const safeTotal = Math.max(0, totalDuration);
  const initialSpan = Math.max(0, session.initialEnd - session.initialStart);
  const minSpan = Math.min(
    MIN_CUE_DURATION_SEC,
    initialSpan > 0 ? initialSpan : MIN_CUE_DURATION_SEC
  );

  if (session.mode === "move") {
    const clampedSpan = Math.min(initialSpan, safeTotal);
    const maxStart = Math.max(0, safeTotal - clampedSpan);
    const nextStart = Math.min(
      maxStart,
      Math.max(0, session.initialStart + deltaSec)
    );
    const nextEnd = Math.min(safeTotal, nextStart + clampedSpan);
    return {
      startTime: roundTimelineSec(nextStart),
      endTime: roundTimelineSec(nextEnd),
    };
  }

  if (session.mode === "resize-start") {
    const maxStart = Math.max(0, session.initialEnd - minSpan);
    const nextStart = Math.min(
      maxStart,
      Math.max(0, session.initialStart + deltaSec)
    );
    return {
      startTime: roundTimelineSec(nextStart),
      endTime: roundTimelineSec(session.initialEnd),
    };
  }

  const minEnd = Math.min(safeTotal, session.initialStart + minSpan);
  const nextEnd = Math.min(
    safeTotal,
    Math.max(minEnd, session.initialEnd + deltaSec)
  );
  return {
    startTime: roundTimelineSec(session.initialStart),
    endTime: roundTimelineSec(nextEnd),
  };
}

function SegmentWaveform({
  peaks,
  muted,
  selected,
}: {
  peaks: readonly number[];
  muted: boolean;
  selected: boolean;
}) {
  if (peaks.length === 0) return null;
  const viewWidth = peaks.length * 4;
  const viewHeight = 32;
  const toneClass = muted
    ? "text-ink-subtle/20"
    : selected
      ? "text-butter/55"
      : "text-butter/38";

  return (
    <svg
      viewBox={`0 0 ${viewWidth} ${viewHeight}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className={`pointer-events-none absolute inset-x-0.5 inset-y-1 h-[calc(100%-8px)] w-[calc(100%-4px)] ${toneClass}`}
    >
      {peaks.map((peak, idx) => {
        const clamped = Number.isFinite(peak) ? Math.min(1, Math.max(0, peak)) : 0;
        const barHeight = Math.max(2, Math.round(clamped * 28));
        const y = (viewHeight - barHeight) / 2;
        return (
          <rect
            key={idx}
            x={idx * 4 + 0.75}
            y={y}
            width={2.5}
            height={barHeight}
            rx={1.25}
            fill="currentColor"
          />
        );
      })}
    </svg>
  );
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

export function TimelineBar({
  segments,
  zoomKeyframes,
  cues,
  music,
  currentTime,
  selectedSegmentId,
  selectedZoomId,
  hasMouseTrack,
  onSeek,
  onSelectSegment,
  onSelectZoom,
  onChangeSegments,
  onChangeZoomKeyframes,
  onAutoGenerateZoom,
  onTogglePickZoomTarget,
  pickingZoomTarget,
  waveformPeaks,
  onUpdateCueTiming,
  onSelectCue,
}: TimelineBarProps) {
  const tracksAreaRef = useRef<HTMLDivElement>(null);
  const scrubbingRef = useRef(false);
  const cueDragRef = useRef<CueDragSession | null>(null);
  const suppressCueClickRef = useRef(false);
  const [activeCueDrag, setActiveCueDrag] = useState<ActiveCueDrag | null>(
    null
  );

  const totalDuration = useMemo(
    () => getTotalOutputDuration(segments),
    [segments]
  );

  const currentMaxSourceEnd = useMemo(
    () => segments.reduce((max, seg) => Math.max(max, seg.sourceEnd), 0),
    [segments]
  );

  const [waveformDurationState, setWaveformDurationState] = useState<{
    peaks: number[] | undefined;
    sourceDuration: number;
  }>({
    peaks: waveformPeaks,
    sourceDuration: currentMaxSourceEnd,
  });

  if (waveformPeaks !== waveformDurationState.peaks) {
    setWaveformDurationState({
      peaks: waveformPeaks,
      sourceDuration: currentMaxSourceEnd,
    });
  } else if (currentMaxSourceEnd > waveformDurationState.sourceDuration) {
    setWaveformDurationState({
      peaks: waveformPeaks,
      sourceDuration: currentMaxSourceEnd,
    });
  }

  const inferredSourceDuration = Math.max(
    waveformDurationState.sourceDuration,
    currentMaxSourceEnd
  );

  const hasWaveform = Boolean(
    waveformPeaks && waveformPeaks.length > 0 && inferredSourceDuration > 0
  );

  const segmentRanges = useMemo(
    () => getSegmentOutputRanges(segments),
    [segments]
  );

  const rulerTicks = useMemo(
    () => computeRulerTicks(totalDuration),
    [totalDuration]
  );

  const selectedSegment = useMemo(
    () => segments.find((seg) => seg.id === selectedSegmentId) ?? null,
    [segments, selectedSegmentId]
  );

  const selectedZoom = useMemo(
    () => zoomKeyframes.find((kf) => kf.id === selectedZoomId) ?? null,
    [zoomKeyframes, selectedZoomId]
  );

  const canSplit = useMemo(() => {
    if (segments.length === 0 || totalDuration <= 0) return false;
    const next = splitSegmentAtOutputTime(segments, currentTime);
    return next.length > segments.length;
  }, [segments, totalDuration, currentTime]);

  const canDeleteSegment = Boolean(selectedSegment && segments.length > 1);

  const playheadPct =
    totalDuration > 0 ? clampPct((currentTime / totalDuration) * 100) : 0;

  const seekFromClientX = useCallback(
    (clientX: number) => {
      const el = tracksAreaRef.current;
      if (!el || totalDuration <= 0) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      onSeek(Math.round(ratio * totalDuration * 1000) / 1000);
    },
    [onSeek, totalDuration]
  );

  const handleScrubPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;
      scrubbingRef.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      seekFromClientX(event.clientX);
    },
    [seekFromClientX]
  );

  const handleScrubPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!scrubbingRef.current) return;
      seekFromClientX(event.clientX);
    },
    [seekFromClientX]
  );

  const handleScrubPointerUp = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!scrubbingRef.current) return;
      scrubbingRef.current = false;
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    },
    []
  );

  const handleCuePointerDown = useCallback(
    (
      event: ReactPointerEvent<HTMLElement>,
      cue: SubtitleCue,
      mode: CueDragMode
    ) => {
      if (!onUpdateCueTiming || event.button !== 0 || totalDuration <= 0) {
        return;
      }
      event.stopPropagation();
      suppressCueClickRef.current = false;
      event.currentTarget.setPointerCapture(event.pointerId);
      cueDragRef.current = {
        cueId: cue.id,
        mode,
        pointerId: event.pointerId,
        startClientX: event.clientX,
        initialStart: cue.startTime,
        initialEnd: cue.endTime,
        lastEmittedStart: cue.startTime,
        lastEmittedEnd: cue.endTime,
        moved: false,
      };
    },
    [onUpdateCueTiming, totalDuration]
  );

  const handleCuePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const session = cueDragRef.current;
      if (!session || session.pointerId !== event.pointerId) return;
      if (!onUpdateCueTiming || totalDuration <= 0) return;

      const el = tracksAreaRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;

      const deltaPx = event.clientX - session.startClientX;
      if (!session.moved && Math.abs(deltaPx) < CUE_DRAG_THRESHOLD_PX) {
        return;
      }

      session.moved = true;
      const deltaSec = (deltaPx / rect.width) * totalDuration;
      const { startTime, endTime } = computeDraggedCueRange(
        session,
        deltaSec,
        totalDuration
      );

      setActiveCueDrag({
        cueId: session.cueId,
        mode: session.mode,
        startTime,
        endTime,
      });

      if (
        startTime !== session.lastEmittedStart ||
        endTime !== session.lastEmittedEnd
      ) {
        session.lastEmittedStart = startTime;
        session.lastEmittedEnd = endTime;
        onUpdateCueTiming(session.cueId, startTime, endTime);
      }
    },
    [onUpdateCueTiming, totalDuration]
  );

  const handleCuePointerEnd = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const session = cueDragRef.current;
      if (!session || session.pointerId !== event.pointerId) return;

      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      if (session.moved && session.mode === "move") {
        suppressCueClickRef.current = true;
      }
      cueDragRef.current = null;
      setActiveCueDrag(null);
    },
    []
  );

  const handleCueClick = useCallback(
    (cue: SubtitleCue) => {
      if (suppressCueClickRef.current) {
        suppressCueClickRef.current = false;
        return;
      }
      onSeek(cue.startTime);
      onSelectCue?.(cue.id);
    },
    [onSeek, onSelectCue]
  );

  const handleSplitAtPlayhead = useCallback(() => {
    const next = splitSegmentAtOutputTime(segments, currentTime);
    if (next.length === segments.length) return;
    onChangeSegments(next);
  }, [segments, currentTime, onChangeSegments]);

  const handleDeleteSelectedSegment = useCallback(() => {
    if (!selectedSegment || segments.length <= 1) return;
    const removedIdx = segments.findIndex((s) => s.id === selectedSegment.id);
    const next = deleteSegmentById(segments, selectedSegment.id);
    onChangeSegments(next);
    const fallback = next[Math.min(removedIdx, next.length - 1)] ?? null;
    onSelectSegment(fallback ? fallback.id : null);
  }, [selectedSegment, segments, onChangeSegments, onSelectSegment]);

  const handleSegmentSpeedChange = useCallback(
    (speed: number) => {
      if (!selectedSegment) return;
      onChangeSegments(updateSegment(segments, selectedSegment.id, { speed }));
    },
    [selectedSegment, segments, onChangeSegments]
  );

  const handleSegmentPatch = useCallback(
    (patch: Partial<ClipSegment>) => {
      if (!selectedSegment) return;
      onChangeSegments(updateSegment(segments, selectedSegment.id, patch));
    },
    [selectedSegment, segments, onChangeSegments]
  );

  const handleAddZoomAtPlayhead = useCallback(() => {
    if (totalDuration <= 0) return;
    const desiredDuration = Math.min(2.2, Math.max(0.6, totalDuration));
    const startTime = Math.max(
      0,
      Math.min(currentTime, totalDuration - desiredDuration)
    );
    const endTime = Math.min(totalDuration, startTime + desiredDuration);
    const newKf: ZoomKeyframe = {
      id: createTimelineId("zoom"),
      startTime: Math.round(startTime * 1000) / 1000,
      endTime: Math.round(endTime * 1000) / 1000,
      scale: 1.85,
      targetX: 0.5,
      targetY: 0.5,
      easeSec: 0.35,
    };
    const next = [...zoomKeyframes, newKf].sort(
      (a, b) => a.startTime - b.startTime
    );
    onChangeZoomKeyframes(next);
    onSelectSegment(null);
    onSelectZoom(newKf.id);
  }, [
    totalDuration,
    currentTime,
    zoomKeyframes,
    onChangeZoomKeyframes,
    onSelectSegment,
    onSelectZoom,
  ]);

  const handleUpdateZoom = useCallback(
    (id: string, patch: Partial<ZoomKeyframe>) => {
      const next = zoomKeyframes
        .map((kf) => {
          if (kf.id !== id) return kf;
          let startTime = patch.startTime ?? kf.startTime;
          let endTime = patch.endTime ?? kf.endTime;
          startTime = Math.max(0, Math.min(startTime, totalDuration));
          endTime = Math.max(startTime + 0.4, Math.min(endTime, totalDuration));
          if (endTime > totalDuration) {
            endTime = totalDuration;
            startTime = Math.max(0, endTime - 0.4);
          }
          const scale = Math.min(3.0, Math.max(1.2, patch.scale ?? kf.scale));
          const easeSec = Math.min(
            0.8,
            Math.max(0.15, patch.easeSec ?? kf.easeSec)
          );
          return {
            ...kf,
            ...patch,
            id: kf.id,
            startTime: Math.round(startTime * 1000) / 1000,
            endTime: Math.round(endTime * 1000) / 1000,
            scale: Math.round(scale * 100) / 100,
            easeSec: Math.round(easeSec * 100) / 100,
          };
        })
        .sort((a, b) => a.startTime - b.startTime);

      onChangeZoomKeyframes(next);
    },
    [zoomKeyframes, totalDuration, onChangeZoomKeyframes]
  );

  const handleDeleteZoom = useCallback(
    (id: string) => {
      onChangeZoomKeyframes(zoomKeyframes.filter((kf) => kf.id !== id));
      if (selectedZoomId === id) {
        onSelectZoom(null);
      }
    },
    [zoomKeyframes, selectedZoomId, onChangeZoomKeyframes, onSelectZoom]
  );

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableTarget(event.target)) return;
      if (event.key.toLowerCase() === "s") {
        event.preventDefault();
        handleSplitAtPlayhead();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleSplitAtPlayhead]);

  const musicLabel =
    music.sourceKind === "upload" && music.fileName
      ? music.fileName
      : BUILTIN_MUSIC_LABELS[music.builtinId];

  const fadeInPct =
    totalDuration > 0 ? clampPct((music.fadeInSec / totalDuration) * 100) : 0;
  const fadeOutPct =
    totalDuration > 0 ? clampPct((music.fadeOutSec / totalDuration) * 100) : 0;

  return (
    <section
      aria-label="Multi-track video timeline"
      className="rounded-lg border border-hairline bg-surface text-ink"
    >
      {/* Top NLE Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Playhead Clock */}
          <div className="mr-1 inline-flex items-center gap-1.5 rounded-md border border-hairline bg-canvas px-2.5 py-1 font-mono text-xs tabular-nums">
            <span className="font-semibold text-butter">
              {formatTimelineClock(currentTime)}
            </span>
            <span className="text-ink-subtle">/</span>
            <span className="text-ink-muted">
              {formatTimelineClock(totalDuration)}
            </span>
          </div>

          {/* Split at Playhead (S) */}
          <button
            type="button"
            className={TOOLBAR_BTN}
            disabled={!canSplit}
            onClick={handleSplitAtPlayhead}
            title="Split clip at playhead (S)"
          >
            <Scissors size={13} />
            <span>Split</span>
            <kbd className="kbd-chip rounded px-1 py-0.2 text-[10px]">S</kbd>
          </button>

          {/* Delete Cut */}
          <button
            type="button"
            className={TOOLBAR_BTN}
            disabled={!canDeleteSegment}
            onClick={handleDeleteSelectedSegment}
            title={
              segments.length <= 1
                ? "Cannot delete the last remaining clip"
                : "Delete selected clip segment"
            }
          >
            <Trash2 size={13} />
            <span>Delete Cut</span>
          </button>

          {/* Speed Selector for selected segment */}
          <div
            className="inline-flex items-center gap-1 rounded-md border border-hairline bg-canvas px-2 py-1"
            title={
              selectedSegment
                ? "Playback speed for selected clip"
                : "Select a clip segment to change speed"
            }
          >
            <Gauge size={13} className="text-ink-muted" />
            <label htmlFor="timeline-speed-select" className="sr-only">
              Clip speed
            </label>
            <select
              id="timeline-speed-select"
              className="bg-transparent font-mono text-xs font-medium text-ink focus:outline-none disabled:opacity-45"
              disabled={!selectedSegment}
              value={selectedSegment ? selectedSegment.speed : 1}
              onChange={(event) =>
                handleSegmentSpeedChange(Number(event.target.value))
              }
            >
              {TIMELINE_SPEED_OPTIONS.map((spd) => (
                <option key={spd} value={spd} className="bg-surface text-ink">
                  {spd}×
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Zoom Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            className={TOOLBAR_BTN}
            disabled={totalDuration <= 0}
            onClick={handleAddZoomAtPlayhead}
            title="Add a zoom keyframe at the playhead"
          >
            <Plus size={13} />
            <span>Add Zoom Here</span>
          </button>

          <button
            type="button"
            className={pickingZoomTarget ? TOOLBAR_BTN_ACTIVE : TOOLBAR_BTN}
            disabled={!selectedZoom}
            onClick={onTogglePickZoomTarget}
            title={
              selectedZoom
                ? "Click on the video stage to set zoom focus point"
                : "Select a zoom keyframe first to pick its focus target"
            }
          >
            <Crosshair size={13} />
            <span>
              {pickingZoomTarget ? "Click Stage to Pick…" : "Pick Target"}
            </span>
          </button>

          <button
            type="button"
            className={TOOLBAR_BTN}
            disabled={!hasMouseTrack}
            onClick={onAutoGenerateZoom}
            title={
              hasMouseTrack
                ? "Generate smooth zoom keyframes from recorded mouse clicks"
                : "Record a screen take to enable mouse-click auto-zoom"
            }
          >
            <Sparkles size={13} className="text-sage" />
            <span>Auto-Zoom Clicks</span>
          </button>
        </div>
      </div>

      {/* Contextual Trim / Zoom Fine-Tune Inspector */}
      {selectedSegment && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-hairline bg-surface-elevated/60 px-3 py-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-ink">
            <Film size={13} className="text-butter" />
            Clip Trim
          </span>

          {/* Trim In */}
          <div className="inline-flex items-center gap-1.5">
            <span className="text-ink-muted">In</span>
            <button
              type="button"
              className="rounded border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[11px] hover:bg-surface-hover"
              onClick={() =>
                handleSegmentPatch({
                  sourceStart: Math.max(0, selectedSegment.sourceStart - 0.1),
                })
              }
              aria-label="Nudge trim in earlier by 0.1s"
            >
              -0.1s
            </button>
            <input
              type="number"
              step={0.1}
              min={0}
              max={Math.max(0, selectedSegment.sourceEnd - 0.15)}
              value={Number(selectedSegment.sourceStart.toFixed(2))}
              onChange={(event) => {
                const val = Number(event.target.value);
                if (Number.isFinite(val)) {
                  handleSegmentPatch({ sourceStart: val });
                }
              }}
              aria-label="Trim in seconds"
              className="w-16 rounded border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-xs tabular-nums text-ink"
            />
            <button
              type="button"
              className="rounded border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[11px] hover:bg-surface-hover"
              onClick={() =>
                handleSegmentPatch({
                  sourceStart: selectedSegment.sourceStart + 0.1,
                })
              }
              aria-label="Nudge trim in later by 0.1s"
            >
              +0.1s
            </button>
          </div>

          {/* Trim Out */}
          <div className="inline-flex items-center gap-1.5">
            <span className="text-ink-muted">Out</span>
            <button
              type="button"
              className="rounded border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[11px] hover:bg-surface-hover"
              onClick={() =>
                handleSegmentPatch({
                  sourceEnd: selectedSegment.sourceEnd - 0.1,
                })
              }
              aria-label="Nudge trim out earlier by 0.1s"
            >
              -0.1s
            </button>
            <input
              type="number"
              step={0.1}
              min={selectedSegment.sourceStart + 0.15}
              value={Number(selectedSegment.sourceEnd.toFixed(2))}
              onChange={(event) => {
                const val = Number(event.target.value);
                if (Number.isFinite(val)) {
                  handleSegmentPatch({ sourceEnd: val });
                }
              }}
              aria-label="Trim out seconds"
              className="w-16 rounded border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-xs tabular-nums text-ink"
            />
            <button
              type="button"
              className="rounded border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[11px] hover:bg-surface-hover"
              onClick={() =>
                handleSegmentPatch({
                  sourceEnd: selectedSegment.sourceEnd + 0.1,
                })
              }
              aria-label="Nudge trim out later by 0.1s"
            >
              +0.1s
            </button>
          </div>

          {/* Mute Toggle */}
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded border border-hairline bg-canvas px-2 py-0.5 text-xs text-ink hover:bg-surface-hover"
            onClick={() =>
              handleSegmentPatch({ muted: !selectedSegment.muted })
            }
          >
            {selectedSegment.muted ? (
              <>
                <VolumeX size={12} className="text-butter" />
                <span>Muted</span>
              </>
            ) : (
              <>
                <Volume2 size={12} className="text-sage" />
                <span>Audio On</span>
              </>
            )}
          </button>

          <span className="ml-auto font-mono text-[11px] tabular-nums text-ink-muted">
            Out: {getSegmentOutputDuration(selectedSegment).toFixed(2)}s ·{" "}
            {selectedSegment.speed}×
          </span>
        </div>
      )}

      {selectedZoom && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-hairline bg-surface-elevated/60 px-3 py-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-ink">
            <ZoomIn size={13} className="text-butter" />
            Zoom Keyframe
          </span>

          {/* Scale 1.2x - 3.0x */}
          <label className="inline-flex items-center gap-2">
            <span className="text-ink-muted">Scale</span>
            <input
              type="range"
              min={1.2}
              max={3.0}
              step={0.05}
              value={selectedZoom.scale}
              onChange={(event) =>
                handleUpdateZoom(selectedZoom.id, {
                  scale: Number(event.target.value),
                })
              }
              className="w-24 accent-butter"
            />
            <span className="w-10 font-mono tabular-nums text-ink">
              {selectedZoom.scale.toFixed(2)}×
            </span>
          </label>

          {/* Duration */}
          <label className="inline-flex items-center gap-2">
            <span className="text-ink-muted">Duration</span>
            <input
              type="range"
              min={0.5}
              max={Math.max(0.6, Math.min(8, totalDuration))}
              step={0.1}
              value={Number(
                (selectedZoom.endTime - selectedZoom.startTime).toFixed(2)
              )}
              onChange={(event) => {
                const dur = Number(event.target.value);
                handleUpdateZoom(selectedZoom.id, {
                  endTime: selectedZoom.startTime + dur,
                });
              }}
              className="w-24 accent-butter"
            />
            <span className="w-10 font-mono tabular-nums text-ink">
              {(selectedZoom.endTime - selectedZoom.startTime).toFixed(1)}s
            </span>
          </label>

          {/* Ease */}
          <label className="inline-flex items-center gap-2">
            <span className="text-ink-muted">Ease</span>
            <input
              type="range"
              min={0.15}
              max={0.8}
              step={0.05}
              value={selectedZoom.easeSec}
              onChange={(event) =>
                handleUpdateZoom(selectedZoom.id, {
                  easeSec: Number(event.target.value),
                })
              }
              className="w-20 accent-butter"
            />
            <span className="w-10 font-mono tabular-nums text-ink">
              {selectedZoom.easeSec.toFixed(2)}s
            </span>
          </label>

          <span className="font-mono text-[11px] tabular-nums text-ink-muted">
            Target ({Math.round(selectedZoom.targetX * 100)}%,{" "}
            {Math.round(selectedZoom.targetY * 100)}%)
          </span>

          <button
            type="button"
            className="ml-auto inline-flex items-center gap-1 rounded border border-hairline bg-canvas px-2 py-1 text-xs text-ink hover:bg-surface-hover"
            onClick={() => handleDeleteZoom(selectedZoom.id)}
          >
            <Trash2 size={12} />
            <span>Delete Zoom</span>
          </button>
        </div>
      )}

      {/* Multi-Track Grid: Left Labels + Right Interactive Timeline */}
      <div className="grid grid-cols-[96px_minmax(0,1fr)] sm:grid-cols-[116px_minmax(0,1fr)]">
        {/* Track Header Column */}
        <div className="border-r border-hairline bg-canvas/50">
          <div className="flex h-7 items-center border-b border-hairline px-2.5 text-[10px] font-medium uppercase tracking-wider text-ink-subtle">
            Timecode
          </div>
          <div className="flex h-12 items-center gap-1.5 border-b border-hairline px-2.5 text-xs font-medium text-ink">
            <Film size={13} className="shrink-0 text-butter" />
            <span className="truncate">Video</span>
          </div>
          <div className="flex h-10 items-center gap-1.5 border-b border-hairline px-2.5 text-xs font-medium text-ink-muted">
            <ZoomIn size={13} className="shrink-0 text-butter" />
            <span className="truncate">Zoom</span>
          </div>
          <div
            className={`flex h-9 items-center gap-1.5 px-2.5 text-xs font-medium text-ink-muted ${
              music.enabled ? "border-b border-hairline" : ""
            }`}
          >
            <Subtitles size={13} className="shrink-0 text-sage" />
            <span className="truncate">Subtitles</span>
          </div>
          {music.enabled && (
            <div className="flex h-9 items-center gap-1.5 px-2.5 text-xs font-medium text-ink-muted">
              <Music size={13} className="shrink-0 text-sage" />
              <span className="truncate">Music</span>
            </div>
          )}
        </div>

        {/* Right Timeline Lanes + Scrubber */}
        <div ref={tracksAreaRef} className="relative min-w-0 select-none">
          {/* Interactive Ruler */}
          <div
            role="slider"
            tabIndex={0}
            aria-label="Timeline playhead"
            aria-valuemin={0}
            aria-valuemax={Number(totalDuration.toFixed(2))}
            aria-valuenow={Number(currentTime.toFixed(2))}
            onPointerDown={handleScrubPointerDown}
            onPointerMove={handleScrubPointerMove}
            onPointerUp={handleScrubPointerUp}
            onPointerCancel={handleScrubPointerUp}
            onKeyDown={(event) => {
              if (totalDuration <= 0) return;
              const step = event.shiftKey ? 1 : 0.1;
              if (event.key === "ArrowLeft") {
                event.preventDefault();
                onSeek(Math.max(0, currentTime - step));
              } else if (event.key === "ArrowRight") {
                event.preventDefault();
                onSeek(Math.min(totalDuration, currentTime + step));
              } else if (event.key === "Home") {
                event.preventDefault();
                onSeek(0);
              } else if (event.key === "End") {
                event.preventDefault();
                onSeek(totalDuration);
              }
            }}
            className="relative h-7 cursor-ew-resize border-b border-hairline bg-canvas/70"
          >
            {rulerTicks.map((tick) => {
              const leftPct =
                totalDuration > 0 ? clampPct((tick / totalDuration) * 100) : 0;
              return (
                <div
                  key={tick}
                  style={{ left: `${leftPct}%` }}
                  className="pointer-events-none absolute top-0 bottom-0 flex flex-col justify-end"
                >
                  <span className="-translate-x-1/2 pb-1 font-mono text-[10px] tabular-nums text-ink-subtle">
                    {formatRulerTick(tick)}
                  </span>
                  <span className="h-1.5 w-px bg-hairline-strong" />
                </div>
              );
            })}
          </div>

          {/* Track 1: Video Clips */}
          <div className="relative flex h-12 items-center border-b border-hairline bg-canvas/25 px-0.5 py-1.5">
            {segmentRanges.length === 0 ? (
              <div className="flex h-full w-full items-center justify-center text-xs text-ink-subtle">
                No video clips loaded
              </div>
            ) : (
              segmentRanges.map(({ segment, index, outputStart, outputDuration }) => {
                const leftPct =
                  totalDuration > 0
                    ? clampPct((outputStart / totalDuration) * 100)
                    : 0;
                const widthPct =
                  totalDuration > 0
                    ? clampPct((outputDuration / totalDuration) * 100)
                    : 100;
                const isSelected = segment.id === selectedSegmentId;
                const tone = CLIP_TONES[index % CLIP_TONES.length];
                const segmentPeaks =
                  hasWaveform && waveformPeaks
                    ? sliceWaveformPeaksForRange(
                        waveformPeaks,
                        segment.sourceStart,
                        segment.sourceEnd,
                        inferredSourceDuration,
                        Math.max(
                          10,
                          Math.round(
                            (widthPct / 100) *
                              Math.min(waveformPeaks.length, 160)
                          )
                        )
                      )
                    : [];

                return (
                  <button
                    key={segment.id}
                    type="button"
                    style={{
                      left: `${leftPct}%`,
                      width: `${Math.max(widthPct, 1.5)}%`,
                    }}
                    onClick={() => {
                      onSelectZoom(null);
                      onSelectSegment(segment.id);
                    }}
                    title={`Clip ${index + 1} · ${outputDuration.toFixed(1)}s · ${segment.speed}×`}
                    className={`absolute top-1.5 bottom-1.5 flex items-center justify-between gap-1 overflow-hidden rounded-md border px-2 text-left transition-all ${tone} ${
                      isSelected
                        ? "z-10 ring-2 ring-butter ring-offset-1 ring-offset-canvas"
                        : ""
                    }`}
                  >
                    {segmentPeaks.length > 0 && (
                      <SegmentWaveform
                        peaks={segmentPeaks}
                        muted={segment.muted}
                        selected={isSelected}
                      />
                    )}
                    <span
                      className={`relative z-10 truncate text-[11px] font-semibold text-ink ${
                        segmentPeaks.length > 0
                          ? "rounded bg-canvas/65 px-1 py-0.5 backdrop-blur-[1px]"
                          : ""
                      }`}
                    >
                      Clip {index + 1}
                    </span>
                    <span className="relative z-10 flex shrink-0 items-center gap-1">
                      {segment.muted && (
                        <VolumeX size={11} className="text-ink-muted" />
                      )}
                      <span
                        className={`rounded px-1 py-0.5 font-mono text-[10px] tabular-nums ${
                          segment.speed !== 1
                            ? "bg-butter text-butter-ink font-semibold"
                            : "bg-canvas/75 text-ink-muted"
                        }`}
                      >
                        {segment.speed}×
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {/* Track 2: Zoom Keyframes */}
          <div className="relative h-10 border-b border-hairline bg-canvas/15">
            {zoomKeyframes.length === 0 ? (
              <div className="flex h-full items-center px-3 text-[11px] text-ink-subtle">
                No zoom keyframes — click &ldquo;Add Zoom Here&rdquo; or &ldquo;Auto-Zoom Clicks&rdquo;
              </div>
            ) : (
              zoomKeyframes.map((kf) => {
                const leftPct =
                  totalDuration > 0
                    ? clampPct((kf.startTime / totalDuration) * 100)
                    : 0;
                const widthPct =
                  totalDuration > 0
                    ? clampPct(
                        ((kf.endTime - kf.startTime) / totalDuration) * 100
                      )
                    : 0;
                const isSelected = kf.id === selectedZoomId;

                return (
                  <button
                    key={kf.id}
                    type="button"
                    style={{
                      left: `${leftPct}%`,
                      width: `${Math.max(widthPct, 2.5)}%`,
                    }}
                    onClick={() => {
                      onSelectSegment(null);
                      onSelectZoom(kf.id);
                      onSeek(kf.startTime);
                    }}
                    title={`Zoom ${kf.scale.toFixed(2)}× (${formatTimelineClock(kf.startTime)}–${formatTimelineClock(kf.endTime)})`}
                    className={`absolute top-1.5 bottom-1.5 flex items-center justify-center gap-1 overflow-hidden rounded-md border px-1.5 font-mono text-[10px] font-semibold tabular-nums transition-all ${
                      isSelected
                        ? "z-10 border-butter bg-butter text-butter-ink ring-2 ring-butter/50"
                        : "border-butter/50 bg-butter/18 text-ink hover:bg-butter/28"
                    }`}
                  >
                    <ZoomIn size={11} className="shrink-0" />
                    <span className="truncate">{kf.scale.toFixed(1)}×</span>
                  </button>
                );
              })
            )}
          </div>

          {/* Track 3: Subtitles */}
          <div
            className={`relative h-9 bg-canvas/10 ${
              music.enabled ? "border-b border-hairline" : ""
            }`}
          >
            {activeCueDrag && (
              <div className="pointer-events-none absolute top-0.5 right-2 z-30 rounded border border-butter/60 bg-canvas/95 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-butter shadow-sm">
                {formatTimelineClock(activeCueDrag.startTime)} –{" "}
                {formatTimelineClock(activeCueDrag.endTime)}
              </div>
            )}
            {cues.length === 0 ? (
              <div className="flex h-full items-center px-3 text-[11px] text-ink-subtle">
                No subtitle cues
              </div>
            ) : (
              cues.map((cue) => {
                const isDraggingCue = activeCueDrag?.cueId === cue.id;
                const displayStart = isDraggingCue
                  ? activeCueDrag.startTime
                  : cue.startTime;
                const displayEnd = isDraggingCue
                  ? activeCueDrag.endTime
                  : cue.endTime;
                const leftPct =
                  totalDuration > 0
                    ? clampPct((displayStart / totalDuration) * 100)
                    : 0;
                const widthPct =
                  totalDuration > 0
                    ? clampPct(
                        ((displayEnd - displayStart) / totalDuration) * 100
                      )
                    : 0;
                const canDragCue = Boolean(onUpdateCueTiming);

                return (
                  <div
                    key={cue.id}
                    style={{
                      left: `${leftPct}%`,
                      width: `${Math.max(widthPct, 1.8)}%`,
                    }}
                    className={`group absolute top-1.5 bottom-1.5 flex items-center overflow-hidden rounded border transition-colors ${
                      isDraggingCue
                        ? "z-20 border-butter bg-sage/25 ring-1 ring-butter"
                        : "border-sage-border bg-sage-bg hover:bg-sage/20"
                    }`}
                  >
                    {canDragCue && (
                      <div
                        role="separator"
                        aria-orientation="vertical"
                        aria-label={`Adjust start time for ${cue.text}`}
                        onPointerDown={(event) =>
                          handleCuePointerDown(event, cue, "resize-start")
                        }
                        onPointerMove={handleCuePointerMove}
                        onPointerUp={handleCuePointerEnd}
                        onPointerCancel={handleCuePointerEnd}
                        title="Drag to adjust cue start time"
                        className="absolute top-0 bottom-0 left-0 z-10 flex w-1.5 touch-none cursor-ew-resize items-center justify-center"
                      >
                        <span
                          className={`h-3 w-0.5 rounded-full transition-colors ${
                            isDraggingCue &&
                            activeCueDrag.mode === "resize-start"
                              ? "bg-butter"
                              : "bg-sage/50 group-hover:bg-sage"
                          }`}
                        />
                      </div>
                    )}

                    <button
                      type="button"
                      onPointerDown={
                        canDragCue
                          ? (event) => handleCuePointerDown(event, cue, "move")
                          : undefined
                      }
                      onPointerMove={
                        canDragCue ? handleCuePointerMove : undefined
                      }
                      onPointerUp={canDragCue ? handleCuePointerEnd : undefined}
                      onPointerCancel={
                        canDragCue ? handleCuePointerEnd : undefined
                      }
                      onClick={() => handleCueClick(cue)}
                      title={
                        canDragCue
                          ? `${formatTimelineClock(displayStart)}–${formatTimelineClock(displayEnd)} · ${cue.text} (drag to move, drag edges to trim)`
                          : `${formatTimelineClock(displayStart)} – ${cue.text}`
                      }
                      className={`flex h-full w-full items-center overflow-hidden text-left text-[10px] text-sage focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-butter ${
                        canDragCue
                          ? isDraggingCue
                            ? "touch-none cursor-grabbing px-2"
                            : "touch-none cursor-grab px-2"
                          : "cursor-pointer px-1.5"
                      }`}
                    >
                      <span className="truncate">{cue.text}</span>
                    </button>

                    {canDragCue && (
                      <div
                        role="separator"
                        aria-orientation="vertical"
                        aria-label={`Adjust end time for ${cue.text}`}
                        onPointerDown={(event) =>
                          handleCuePointerDown(event, cue, "resize-end")
                        }
                        onPointerMove={handleCuePointerMove}
                        onPointerUp={handleCuePointerEnd}
                        onPointerCancel={handleCuePointerEnd}
                        title="Drag to adjust cue end time"
                        className="absolute top-0 right-0 bottom-0 z-10 flex w-1.5 touch-none cursor-ew-resize items-center justify-center"
                      >
                        <span
                          className={`h-3 w-0.5 rounded-full transition-colors ${
                            isDraggingCue &&
                            activeCueDrag.mode === "resize-end"
                              ? "bg-butter"
                              : "bg-sage/50 group-hover:bg-sage"
                          }`}
                        />
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Track 4: Music (when enabled) */}
          {music.enabled && (
            <div className="relative h-9 bg-canvas/20 p-1.5">
              <div className="relative flex h-full w-full items-center justify-between overflow-hidden rounded border border-sage-border bg-sage-bg px-2.5 text-[11px]">
                {/* Fade-in visual ramp */}
                {fadeInPct > 0 && (
                  <div
                    style={{ width: `${Math.min(fadeInPct, 35)}%` }}
                    className="pointer-events-none absolute top-0 bottom-0 left-0 bg-gradient-to-r from-canvas/60 to-transparent"
                  />
                )}
                {/* Fade-out visual ramp */}
                {fadeOutPct > 0 && (
                  <div
                    style={{ width: `${Math.min(fadeOutPct, 35)}%` }}
                    className="pointer-events-none absolute top-0 right-0 bottom-0 bg-gradient-to-l from-canvas/60 to-transparent"
                  />
                )}
                <span className="relative z-10 flex items-center gap-1.5 truncate font-medium text-sage">
                  <Music size={11} className="shrink-0" />
                  <span className="truncate">{musicLabel}</span>
                </span>
                <span className="relative z-10 shrink-0 font-mono text-[10px] tabular-nums text-ink-muted">
                  Vol {Math.round(music.volume * 100)}%
                  {music.loop ? " · Loop" : ""}
                </span>
              </div>
            </div>
          )}

          {/* Full-Height Playhead Scrubber Line */}
          <div
            style={{ left: `${playheadPct}%` }}
            className="pointer-events-none absolute top-0 bottom-0 z-20 -translate-x-1/2"
          >
            <div className="mx-auto h-3 w-2.5 rounded-b-sm bg-butter shadow-sm" />
            <div className="mx-auto h-[calc(100%-12px)] w-[2px] bg-butter" />
          </div>
        </div>
      </div>
    </section>
  );
}
