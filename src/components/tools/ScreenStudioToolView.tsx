"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  CheckCircle2,
  Download,
  Film,
  ImagePlus,
  LoaderCircle,
  Music2,
  PlusCircle,
  Redo2,
  SlidersHorizontal,
  Subtitles,
  Undo2,
  Video,
  X,
} from "lucide-react";
import { EditorStage } from "@/components/tools/video-editor/EditorStage";
import { ExportModal } from "@/components/tools/video-editor/ExportModal";
import { MusicPanel } from "@/components/tools/video-editor/MusicPanel";
import { RecorderPanel } from "@/components/tools/video-editor/RecorderPanel";
import { SubtitlePanel } from "@/components/tools/video-editor/SubtitlePanel";
import { TimelineBar } from "@/components/tools/video-editor/TimelineBar";
import { exportVideo } from "@/lib/video-editor/webcodecs-export";
import { mixProjectAudioToWav } from "@/lib/video-editor/music-mixer";
import {
  renderEditorStageFrame,
  STAGE_BACKDROP_PRESETS,
} from "@/lib/video-editor/stage-renderer";
import {
  createTimelineId,
  evaluateZoomAtTime,
  generateZoomKeyframesFromMouse,
  getTotalOutputDuration,
  mapOutputTimeToSource,
  splitSegmentAtOutputTime,
} from "@/lib/video-editor/timeline";
import { useEditorHistory } from "@/lib/video-editor/use-editor-history";
import { extractAudioWaveformPeaks } from "@/lib/video-editor/waveform";
import {
  serializeSrt,
  serializeVtt,
  transcribeAudioWithWhisper,
  type WhisperProgress,
} from "@/lib/video-editor/whisper-subtitles";
import {
  DEFAULT_BACKDROP_CONFIG,
  DEFAULT_EXPORT_SETTINGS,
  DEFAULT_MUSIC_CONFIG,
  DEFAULT_SUBTITLE_STYLE,
  DEFAULT_WEBCAM_OVERLAY,
  type BackdropConfig,
  type ClipSegment,
  type EditorAspectRatio,
  type EditorMode,
  type ExportSettings,
  type MusicTrackConfig,
  type RecordedTakePayload,
  type SubtitleCue,
  type SubtitleStyleConfig,
  type WebcamOverlayConfig,
  type WebcamShape,
  type ZoomKeyframe,
} from "@/types/video-editor";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

interface ScreenStudioToolViewProps {
  incomingPayload?: IncomingPayload | null;
  onRunComplete: () => void;
}

type InspectorTab = "subtitles" | "music" | "stage";

interface TimelineHistoryState {
  segments: ClipSegment[];
  zoomKeyframes: ZoomKeyframe[];
  cues: SubtitleCue[];
}

interface AutoTranscribeState {
  status: "idle" | "running" | "done" | "error";
  label: string;
  percent: number | null;
  cueCount?: number;
}

const INITIAL_HISTORY_STATE: TimelineHistoryState = {
  segments: [],
  zoomKeyframes: [],
  cues: [],
};

const WEBCAM_SHAPES: ReadonlyArray<{ id: WebcamShape; label: string }> = [
  { id: "circle", label: "Circle" },
  { id: "square", label: "Square" },
  { id: "rect-16-9", label: "16:9" },
  { id: "rect-4-3", label: "4:3" },
];

const WEBCAM_CORNER_PRESETS: ReadonlyArray<{
  label: string;
  x: number;
  y: number;
}> = [
  { label: "Top Left", x: 0.14, y: 0.18 },
  { label: "Top Right", x: 0.86, y: 0.18 },
  { label: "Bottom Left", x: 0.14, y: 0.82 },
  { label: "Bottom Right", x: 0.86, y: 0.82 },
];

const COALESCE_WINDOW_MS = 450;

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function getActiveSubtitleAtTime(
  cues: readonly SubtitleCue[],
  outputTime: number,
): string {
  for (let i = cues.length - 1; i >= 0; i -= 1) {
    const cue = cues[i];
    if (cue && outputTime >= cue.startTime && outputTime < cue.endTime) {
      return cue.text;
    }
  }
  return "";
}

function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

function formatWhisperStatusLabel(progress: WhisperProgress): string {
  switch (progress.status) {
    case "decoding":
      return "Reading audio…";
    case "initiate":
    case "download":
    case "loading-model":
      return "Loading Whisper…";
    case "progress":
      return "Downloading model…";
    case "ready":
    case "done":
      return "Preparing captions…";
    case "transcribing":
      return "Auto-transcribing…";
    case "fallback":
      return "Transcribing (WASM)…";
    default:
      return "Auto-transcribing…";
  }
}

function createPreviewVideo(url: string, muted: boolean): HTMLVideoElement {
  const video = document.createElement("video");
  video.src = url;
  video.preload = "auto";
  video.playsInline = true;
  video.muted = muted;
  video.addEventListener(
    "loadedmetadata",
    () => {
      try {
        video.currentTime = 0.001;
      } catch {
        // Seek before buffering completes can be ignored safely.
      }
    },
    { once: true },
  );
  video.load();
  return video;
}

function disposeVideoElement(video: HTMLVideoElement | null): void {
  if (!video) return;
  video.pause();
  video.removeAttribute("src");
  video.load();
}

function revokeTakeObjectUrls(take: RecordedTakePayload | null): void {
  if (!take) return;
  if (take.screenUrl.startsWith("blob:")) {
    URL.revokeObjectURL(take.screenUrl);
  }
  if (take.webcamUrl?.startsWith("blob:")) {
    URL.revokeObjectURL(take.webcamUrl);
  }
}

function createExportVideo(
  url: string,
  signal?: AbortSignal,
): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Export cancelled", "AbortError"));
      return;
    }

    const video = document.createElement("video");
    video.src = url;
    video.preload = "auto";
    video.playsInline = true;
    video.muted = true;

    const cleanup = () => {
      video.removeEventListener("loadeddata", onReady);
      video.removeEventListener("canplay", onReady);
      video.removeEventListener("error", onError);
      signal?.removeEventListener("abort", onAbort);
    };

    const onReady = () => {
      cleanup();
      resolve(video);
    };

    const onError = () => {
      cleanup();
      disposeVideoElement(video);
      reject(new Error("Could not load source video for export."));
    };

    const onAbort = () => {
      cleanup();
      disposeVideoElement(video);
      reject(new DOMException("Export cancelled", "AbortError"));
    };

    video.addEventListener("loadeddata", onReady, { once: true });
    video.addEventListener("canplay", onReady, { once: true });
    video.addEventListener("error", onError, { once: true });
    signal?.addEventListener("abort", onAbort, { once: true });
    video.load();
  });
}

function seekVideoElement(
  video: HTMLVideoElement,
  targetTimeSec: number,
  signal?: AbortSignal,
): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException("Export cancelled", "AbortError"));
  }

  const maxSeek =
    Number.isFinite(video.duration) && video.duration > 0
      ? Math.max(0, video.duration - 0.001)
      : Math.max(0, targetTimeSec);
  const clamped = clamp(targetTimeSec, 0, maxSeek);

  if (Math.abs(video.currentTime - clamped) < 0.004 && video.readyState >= 2) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const timeoutId = window.setTimeout(() => {
      finish(resolve);
    }, 1500);

    const finish = (cb: () => void) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      video.removeEventListener("seeked", onSeeked);
      signal?.removeEventListener("abort", onAbort);
      cb();
    };

    const onSeeked = () => finish(resolve);
    const onAbort = () =>
      finish(() => reject(new DOMException("Export cancelled", "AbortError")));

    video.addEventListener("seeked", onSeeked, { once: true });
    signal?.addEventListener("abort", onAbort, { once: true });

    try {
      video.currentTime = clamped;
    } catch {
      finish(resolve);
    }
  });
}

function buildZoomKeyframeAtPlayhead(
  currentTime: number,
  totalDuration: number,
): ZoomKeyframe | null {
  if (totalDuration <= 0) return null;
  const desiredDuration = Math.min(2.2, Math.max(0.6, totalDuration));
  const startTime = Math.max(
    0,
    Math.min(currentTime, totalDuration - desiredDuration),
  );
  const endTime = Math.min(totalDuration, startTime + desiredDuration);
  return {
    id: createTimelineId("zoom"),
    startTime: Math.round(startTime * 1000) / 1000,
    endTime: Math.round(endTime * 1000) / 1000,
    scale: 1.85,
    targetX: 0.5,
    targetY: 0.5,
    easeSec: 0.35,
  };
}

interface StageInspectorPanelProps {
  hasWebcamTrack: boolean;
  webcam: WebcamOverlayConfig;
  onChangeWebcam: (next: WebcamOverlayConfig) => void;
  backdrop: BackdropConfig;
  onChangeBackdrop: (next: BackdropConfig) => void;
  onLoadWallpaper: (file: File) => void;
}

function StageInspectorPanel({
  hasWebcamTrack,
  webcam,
  onChangeWebcam,
  backdrop,
  onChangeBackdrop,
  onLoadWallpaper,
}: StageInspectorPanelProps) {
  const wallpaperInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="space-y-4 text-ink">
      {/* Webcam Overlay Section */}
      <section className="space-y-3 rounded-[6px] border border-hairline bg-canvas/60 p-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[12px] font-semibold tracking-display text-ink">
              Webcam Overlay
            </h3>
            <p className="text-[11px] text-ink-muted">
              {hasWebcamTrack
                ? "Drag directly on the stage or snap to a corner."
                : "No webcam track in this clip."}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={webcam.enabled}
            disabled={!hasWebcamTrack}
            onClick={() =>
              onChangeWebcam({ ...webcam, enabled: !webcam.enabled })
            }
            className={`relative h-5 w-9 shrink-0 rounded-full border border-hairline transition-colors disabled:opacity-40 ${
              webcam.enabled && hasWebcamTrack ? "bg-butter" : "bg-surface"
            }`}
            aria-label="Toggle webcam overlay"
          >
            <span
              className={`absolute top-0.5 h-3.5 w-3.5 rounded-full transition-transform ${
                webcam.enabled && hasWebcamTrack
                  ? "translate-x-4 bg-butter-ink"
                  : "translate-x-0.5 bg-ink-muted"
              }`}
            />
          </button>
        </div>

        <div
          className={`space-y-3 ${!hasWebcamTrack || !webcam.enabled ? "pointer-events-none opacity-45" : ""}`}
        >
          {/* Shape selector */}
          <div className="space-y-1.5">
            <span className="block text-[11px] text-ink-muted">Shape</span>
            <div className="grid grid-cols-4 gap-1">
              {WEBCAM_SHAPES.map((shape) => {
                const active = webcam.shape === shape.id;
                return (
                  <button
                    key={shape.id}
                    type="button"
                    onClick={() =>
                      onChangeWebcam({ ...webcam, shape: shape.id })
                    }
                    className={`rounded-[4px] border px-2 py-1 text-[11px] font-medium transition-colors ${
                      active
                        ? "border-butter bg-butter font-semibold text-butter-ink"
                        : "border-hairline bg-surface text-ink-muted hover:text-ink"
                    }`}
                  >
                    {shape.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Corner snap presets */}
          <div className="space-y-1.5">
            <span className="block text-[11px] text-ink-muted">
              Quick Position
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {WEBCAM_CORNER_PRESETS.map((corner) => (
                <button
                  key={corner.label}
                  type="button"
                  onClick={() =>
                    onChangeWebcam({
                      ...webcam,
                      x: corner.x,
                      y: corner.y,
                    })
                  }
                  className="rounded-[4px] border border-hairline bg-surface px-2 py-1 text-[11px] text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink"
                >
                  {corner.label}
                </button>
              ))}
            </div>
          </div>

          {/* Size slider */}
          <label className="block space-y-1 text-[11px]">
            <span className="flex justify-between text-ink-muted">
              <span>Size</span>
              <span className="font-mono tabular-nums text-butter">
                {webcam.sizePct}%
              </span>
            </span>
            <input
              type="range"
              min={12}
              max={42}
              step={1}
              value={webcam.sizePct}
              onChange={(event) =>
                onChangeWebcam({
                  ...webcam,
                  sizePct: Number(event.target.value),
                })
              }
              className="w-full"
            />
          </label>

          {/* Corner radius for non-circle shapes */}
          {webcam.shape !== "circle" && (
            <label className="block space-y-1 text-[11px]">
              <span className="flex justify-between text-ink-muted">
                <span>Corner Radius</span>
                <span className="font-mono tabular-nums text-butter">
                  {webcam.borderRadius}px
                </span>
              </span>
              <input
                type="range"
                min={0}
                max={32}
                step={2}
                value={webcam.borderRadius}
                onChange={(event) =>
                  onChangeWebcam({
                    ...webcam,
                    borderRadius: Number(event.target.value),
                  })
                }
                className="w-full"
              />
            </label>
          )}

          {/* Ring color & width */}
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
            <label className="block space-y-1 text-[11px]">
              <span className="flex justify-between text-ink-muted">
                <span>Ring Width</span>
                <span className="font-mono tabular-nums text-butter">
                  {webcam.ringWidth}px
                </span>
              </span>
              <input
                type="range"
                min={0}
                max={8}
                step={1}
                value={webcam.ringWidth}
                onChange={(event) =>
                  onChangeWebcam({
                    ...webcam,
                    ringWidth: Number(event.target.value),
                  })
                }
                className="w-full"
              />
            </label>
            <label className="flex flex-col items-end gap-1 text-[11px] text-ink-muted">
              <span>Ring Color</span>
              <input
                type="color"
                value={webcam.ringColor}
                onChange={(event) =>
                  onChangeWebcam({ ...webcam, ringColor: event.target.value })
                }
                className="h-6 w-8 cursor-pointer rounded border border-hairline bg-transparent p-0.5"
              />
            </label>
          </div>

          {/* Mirror & Shadow toggles */}
          <div className="flex items-center gap-4 pt-0.5 text-[11.5px]">
            <label className="flex cursor-pointer items-center gap-1.5 text-ink">
              <input
                type="checkbox"
                checked={webcam.mirror}
                onChange={(event) =>
                  onChangeWebcam({ ...webcam, mirror: event.target.checked })
                }
              />
              <span>Mirror</span>
            </label>
            <label className="flex cursor-pointer items-center gap-1.5 text-ink">
              <input
                type="checkbox"
                checked={webcam.shadow}
                onChange={(event) =>
                  onChangeWebcam({ ...webcam, shadow: event.target.checked })
                }
              />
              <span>Drop Shadow</span>
            </label>
          </div>
        </div>
      </section>

      {/* Studio Backdrop & Framing Section */}
      <section className="space-y-3 rounded-[6px] border border-hairline bg-canvas/60 p-3">
        <div>
          <h3 className="text-[12px] font-semibold tracking-display text-ink">
            Studio Backdrop &amp; Frame
          </h3>
          <p className="text-[11px] text-ink-muted">
            Style the canvas surrounding your screen recording.
          </p>
        </div>

        {/* Backdrop Mode Tabs */}
        <div className="grid grid-cols-3 gap-1">
          {(
            [
              { id: "preset", label: "Presets" },
              { id: "custom-gradient", label: "Gradient" },
              { id: "image", label: "Wallpaper" },
            ] as const
          ).map((modeOption) => (
            <button
              key={modeOption.id}
              type="button"
              onClick={() =>
                onChangeBackdrop({ ...backdrop, mode: modeOption.id })
              }
              className={`rounded-[4px] border py-1 text-[11px] font-medium transition-colors ${
                backdrop.mode === modeOption.id
                  ? "border-butter bg-butter font-semibold text-butter-ink"
                  : "border-hairline bg-surface text-ink-muted hover:text-ink"
              }`}
            >
              {modeOption.label}
            </button>
          ))}
        </div>

        {backdrop.mode === "preset" && (
          <div className="grid grid-cols-3 gap-1.5">
            {STAGE_BACKDROP_PRESETS.map((preset) => {
              const selected = backdrop.presetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    onChangeBackdrop({
                      ...backdrop,
                      mode: "preset",
                      presetId: preset.id,
                    })
                  }
                  className={`flex flex-col items-center gap-1 rounded-[4px] border p-1.5 text-[10px] transition-colors ${
                    selected
                      ? "border-butter bg-surface-elevated text-ink"
                      : "border-hairline bg-surface text-ink-muted hover:text-ink"
                  }`}
                >
                  <span
                    className="h-5 w-full rounded-[3px]"
                    style={{
                      background: `linear-gradient(135deg, ${preset.start}, ${preset.end})`,
                    }}
                  />
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {backdrop.mode === "custom-gradient" && (
          <div className="grid grid-cols-2 gap-2.5 rounded-[5px] border border-hairline bg-surface p-2.5 text-[11.5px]">
            <label className="flex items-center justify-between text-ink-muted">
              <span>Start</span>
              <input
                type="color"
                value={backdrop.customStart}
                onChange={(event) =>
                  onChangeBackdrop({
                    ...backdrop,
                    customStart: event.target.value,
                  })
                }
                className="h-6 w-8 cursor-pointer bg-transparent"
              />
            </label>
            <label className="flex items-center justify-between text-ink-muted">
              <span>End</span>
              <input
                type="color"
                value={backdrop.customEnd}
                onChange={(event) =>
                  onChangeBackdrop({
                    ...backdrop,
                    customEnd: event.target.value,
                  })
                }
                className="h-6 w-8 cursor-pointer bg-transparent"
              />
            </label>
          </div>
        )}

        {backdrop.mode === "image" && (
          <div className="space-y-2.5 rounded-[5px] border border-hairline bg-surface p-2.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => wallpaperInputRef.current?.click()}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[4px] border border-hairline bg-canvas py-1.5 text-[11.5px] text-ink hover:border-butter"
              >
                <ImagePlus size={12} />
                <span>
                  {backdrop.imageUrl ? "Swap Wallpaper" : "Upload Wallpaper"}
                </span>
              </button>
              {backdrop.imageUrl && (
                <button
                  type="button"
                  onClick={() =>
                    onChangeBackdrop({ ...backdrop, imageUrl: null })
                  }
                  aria-label="Remove wallpaper"
                  className="rounded border border-hairline p-1.5 text-ink-muted hover:text-ink"
                >
                  <X size={12} />
                </button>
              )}
              <input
                ref={wallpaperInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  if (file) onLoadWallpaper(file);
                }}
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-[11px]">
              <label className="space-y-1">
                <span className="flex justify-between text-ink-muted">
                  <span>Blur</span>
                  <span className="font-mono tabular-nums text-butter">
                    {backdrop.blurPx}px
                  </span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={20}
                  step={1}
                  value={backdrop.blurPx}
                  onChange={(event) =>
                    onChangeBackdrop({
                      ...backdrop,
                      blurPx: Number(event.target.value),
                    })
                  }
                  className="w-full"
                />
              </label>
              <label className="space-y-1">
                <span className="flex justify-between text-ink-muted">
                  <span>Dim</span>
                  <span className="font-mono tabular-nums text-butter">
                    {Math.round(backdrop.dimOpacity * 100)}%
                  </span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={0.75}
                  step={0.05}
                  value={backdrop.dimOpacity}
                  onChange={(event) =>
                    onChangeBackdrop({
                      ...backdrop,
                      dimOpacity: Number(event.target.value),
                    })
                  }
                  className="w-full"
                />
              </label>
            </div>
          </div>
        )}

        {/* Framing Sliders */}
        <div className="space-y-2.5 border-t border-hairline pt-2.5 text-[11px]">
          <label className="block space-y-1">
            <span className="flex justify-between text-ink-muted">
              <span>Stage Padding</span>
              <span className="font-mono tabular-nums text-butter">
                {backdrop.padding}px
              </span>
            </span>
            <input
              type="range"
              min={0}
              max={96}
              step={4}
              value={backdrop.padding}
              onChange={(event) =>
                onChangeBackdrop({
                  ...backdrop,
                  padding: Number(event.target.value),
                })
              }
              className="w-full"
            />
          </label>
          <label className="block space-y-1">
            <span className="flex justify-between text-ink-muted">
              <span>Card Corners</span>
              <span className="font-mono tabular-nums text-butter">
                {backdrop.borderRadius}px
              </span>
            </span>
            <input
              type="range"
              min={0}
              max={28}
              step={2}
              value={backdrop.borderRadius}
              onChange={(event) =>
                onChangeBackdrop({
                  ...backdrop,
                  borderRadius: Number(event.target.value),
                })
              }
              className="w-full"
            />
          </label>
          <label className="block space-y-1">
            <span className="flex justify-between text-ink-muted">
              <span>Drop Shadow</span>
              <span className="font-mono tabular-nums text-butter">
                {backdrop.shadowDepth}px
              </span>
            </span>
            <input
              type="range"
              min={0}
              max={56}
              step={4}
              value={backdrop.shadowDepth}
              onChange={(event) =>
                onChangeBackdrop({
                  ...backdrop,
                  shadowDepth: Number(event.target.value),
                })
              }
              className="w-full"
            />
          </label>
        </div>
      </section>
    </div>
  );
}

export function ScreenStudioToolView({
  incomingPayload,
  onRunComplete,
}: ScreenStudioToolViewProps) {
  // Core Studio Mode & Active Take
  const [initialPayload, setInitialPayload] = useState(incomingPayload);
  const [transcribeOnImport, setTranscribeOnImport] = useState(false);
  const [mode, setMode] = useState<EditorMode>("record");
  const [activeTake, setActiveTake] = useState<RecordedTakePayload | null>(
    null,
  );
  const [screenVideo, setScreenVideo] = useState<HTMLVideoElement | null>(null);
  const [webcamVideo, setWebcamVideo] = useState<HTMLVideoElement | null>(null);
  const [loadedBg, setLoadedBg] = useState<{
    url: string;
    image: HTMLImageElement;
  } | null>(null);
  const [loadedWaveform, setLoadedWaveform] = useState<{
    blob: Blob;
    peaks: number[];
  } | null>(null);

  useEffect(() => {
    const blob = activeTake?.screenBlob ?? null;
    if (!blob) return;
    let cancelled = false;
    void extractAudioWaveformPeaks(blob, 180).then((peaks) => {
      if (!cancelled) setLoadedWaveform({ blob, peaks });
    });
    return () => {
      cancelled = true;
    };
  }, [activeTake?.screenBlob]);

  const waveformPeaks = useMemo(
    () =>
      activeTake?.screenBlob && loadedWaveform?.blob === activeTake.screenBlob
        ? loadedWaveform.peaks
        : [],
    [activeTake, loadedWaveform],
  );

  // Visual, Audio, Subtitle & Export Config
  const [aspect, setAspect] = useState<EditorAspectRatio>("16:9");
  const [backdrop, setBackdrop] = useState<BackdropConfig>(
    DEFAULT_BACKDROP_CONFIG,
  );
  const [webcam, setWebcam] = useState<WebcamOverlayConfig>(
    DEFAULT_WEBCAM_OVERLAY,
  );
  const [subtitleStyle, setSubtitleStyle] = useState<SubtitleStyleConfig>(
    DEFAULT_SUBTITLE_STYLE,
  );
  const [music, setMusic] = useState<MusicTrackConfig>(DEFAULT_MUSIC_CONFIG);
  const [exportSettings, setExportSettings] = useState<ExportSettings>(
    DEFAULT_EXPORT_SETTINGS,
  );

  // Undoable Timeline & Subtitle History
  const history = useEditorHistory<TimelineHistoryState>(
    INITIAL_HISTORY_STATE,
    60,
  );
  const { segments, zoomKeyframes, cues } = history.state;

  // Selection, Transport & UI State
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [selectedSegmentId, setSelectedSegmentId] = useState<string | null>(
    null,
  );
  const [selectedZoomId, setSelectedZoomId] = useState<string | null>(null);
  const [pickingZoomTarget, setPickingZoomTarget] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>(incomingPayload?.kind === "image" ? "stage" : "subtitles");
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [confirmNewOpen, setConfirmNewOpen] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [autoTranscribe, setAutoTranscribe] = useState<AutoTranscribeState>({
    status: "idle",
    label: "",
    percent: null,
  });

  // Mutable refs for 60fps playback clock, cleanup & async race guards
  const activeTakeRef = useRef<RecordedTakePayload | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const webcamVideoRef = useRef<HTMLVideoElement | null>(null);
  const musicAudioUrlRef = useRef<string | null>(null);
  const segmentsRef = useRef<ClipSegment[]>(segments);
  const currentTimeRef = useRef(0);
  const isPlayingRef = useRef(false);
  const autoTranscribeJobRef = useRef(0);
  const userTouchedCuesRef = useRef(false);
  const lastCoalesceRef = useRef<{ kind: string; timestamp: number }>({
    kind: "",
    timestamp: 0,
  });

  useEffect(() => {
    segmentsRef.current = segments;
  }, [segments]);

  useEffect(() => {
    currentTimeRef.current = currentTime;
  }, [currentTime]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    musicAudioUrlRef.current = music.audioUrl;
  }, [music.audioUrl]);

  // Derived timeline values (avoids cascading setState in effects)
  const totalDuration = useMemo(
    () => getTotalOutputDuration(segments),
    [segments],
  );
  const clampedCurrentTime =
    totalDuration > 0 ? clamp(currentTime, 0, totalDuration) : 0;

  const effectiveSelectedSegmentId = useMemo(
    () =>
      selectedSegmentId && segments.some((seg) => seg.id === selectedSegmentId)
        ? selectedSegmentId
        : null,
    [segments, selectedSegmentId],
  );

  const effectiveSelectedZoomId = useMemo(
    () =>
      selectedZoomId && zoomKeyframes.some((kf) => kf.id === selectedZoomId)
        ? selectedZoomId
        : null,
    [zoomKeyframes, selectedZoomId],
  );

  const effectivePickingZoomTarget =
    pickingZoomTarget && effectiveSelectedZoomId !== null;

  const activeBgImage =
    backdrop.mode === "image" &&
    backdrop.imageUrl &&
    loadedBg?.url === backdrop.imageUrl
      ? loadedBg.image
      : null;

  const zoomState = useMemo(
    () => evaluateZoomAtTime(clampedCurrentTime, zoomKeyframes),
    [clampedCurrentTime, zoomKeyframes],
  );

  const activeSubtitleText = useMemo(
    () => getActiveSubtitleAtTime(cues, clampedCurrentTime),
    [cues, clampedCurrentTime],
  );

  const hasMouseTrack = useMemo(
    () => Boolean(activeTake?.mouseTrack.some((pt) => pt.clicked)),
    [activeTake],
  );

  const hasUnsavedEdits = isDirty || history.canUndo;

  // Load backdrop wallpaper image asynchronously whenever backdrop imageUrl changes
  useEffect(() => {
    if (backdrop.mode !== "image" || !backdrop.imageUrl) return;
    const url = backdrop.imageUrl;
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (!cancelled) {
        setLoadedBg({ url, image: img });
      }
    };
    img.src = url;
    return () => {
      cancelled = true;
      img.onload = null;
    };
  }, [backdrop.mode, backdrop.imageUrl]);

  // Full cleanup on unmount
  useEffect(() => {
    return () => {
      autoTranscribeJobRef.current += 1;
      disposeVideoElement(screenVideoRef.current);
      disposeVideoElement(webcamVideoRef.current);
      screenVideoRef.current = null;
      webcamVideoRef.current = null;
      revokeTakeObjectUrls(activeTakeRef.current);
      activeTakeRef.current = null;
      if (musicAudioUrlRef.current?.startsWith("blob:")) {
        URL.revokeObjectURL(musicAudioUrlRef.current);
      }
    };
  }, []);

  // Synchronize HTMLVideoElements to a specific output timeline timestamp
  const syncVideosToOutputTime = useCallback(
    (
      outputTimeSec: number,
      activeSegments: ClipSegment[],
      shouldPlay: boolean,
      forceSeek = false,
    ) => {
      const mapped = mapOutputTimeToSource(outputTimeSec, activeSegments);
      const sVid = screenVideoRef.current;
      const wVid = webcamVideoRef.current;

      if (!mapped) {
        sVid?.pause();
        wVid?.pause();
        return;
      }

      if (sVid) {
        const targetRate = clamp(mapped.speed, 0.5, 3);
        if (Math.abs(sVid.playbackRate - targetRate) > 0.01) {
          sVid.playbackRate = targetRate;
        }
        sVid.muted = mapped.segment.muted;
        sVid.volume = clamp(mapped.segment.volume, 0, 1);

        const drift = Math.abs(sVid.currentTime - mapped.sourceTime);
        if (forceSeek || drift > 0.18 * targetRate) {
          try {
            sVid.currentTime = mapped.sourceTime;
          } catch {
            // Ignore transient seek errors while buffering.
          }
        }

        if (shouldPlay) {
          if (sVid.paused) {
            void sVid.play().catch(() => undefined);
          }
        } else if (!sVid.paused) {
          sVid.pause();
        }
      }

      if (wVid) {
        const targetRate = clamp(mapped.speed, 0.5, 3);
        if (Math.abs(wVid.playbackRate - targetRate) > 0.01) {
          wVid.playbackRate = targetRate;
        }
        wVid.muted = true;

        const drift = Math.abs(wVid.currentTime - mapped.sourceTime);
        if (forceSeek || drift > 0.18 * targetRate) {
          try {
            wVid.currentTime = mapped.sourceTime;
          } catch {
            // Ignore transient seek errors while buffering.
          }
        }

        if (shouldPlay) {
          if (wVid.paused) {
            void wVid.play().catch(() => undefined);
          }
        } else if (!wVid.paused) {
          wVid.pause();
        }
      }
    },
    [],
  );

  // Sync video elements when segments change while paused (e.g. trim/delete/undo)
  useEffect(() => {
    if (mode !== "edit" || isPlaying) return;
    syncVideosToOutputTime(clampedCurrentTime, segments, false, true);
  }, [mode, isPlaying, clampedCurrentTime, segments, syncVideosToOutputTime]);

  // Smooth requestAnimationFrame synced playback clock
  useEffect(() => {
    if (mode !== "edit" || !isPlaying) {
      screenVideoRef.current?.pause();
      webcamVideoRef.current?.pause();
      return;
    }

    let rafId = 0;
    let lastNow = performance.now();
    let lastSegmentId: string | null = null;

    syncVideosToOutputTime(
      currentTimeRef.current,
      segmentsRef.current,
      true,
      true,
    );

    const tick = (now: number) => {
      const dtSec = clamp((now - lastNow) / 1000, 0, 0.1);
      lastNow = now;

      const activeSegments = segmentsRef.current;
      const duration = getTotalOutputDuration(activeSegments);

      if (duration <= 0) {
        setIsPlaying(false);
        return;
      }

      const nextTime = currentTimeRef.current + dtSec;
      if (nextTime >= duration) {
        currentTimeRef.current = duration;
        setCurrentTime(duration);
        setIsPlaying(false);
        screenVideoRef.current?.pause();
        webcamVideoRef.current?.pause();
        return;
      }

      const mapped = mapOutputTimeToSource(nextTime, activeSegments);
      const segmentChanged =
        mapped !== null &&
        lastSegmentId !== null &&
        mapped.segment.id !== lastSegmentId;
      if (mapped) {
        lastSegmentId = mapped.segment.id;
      }

      syncVideosToOutputTime(nextTime, activeSegments, true, segmentChanged);
      currentTimeRef.current = nextTime;
      setCurrentTime(nextTime);

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      screenVideoRef.current?.pause();
      webcamVideoRef.current?.pause();
    };
  }, [mode, isPlaying, syncVideosToOutputTime]);

  // Coalesced history writer for high-frequency edits (sliders / text typing)
  const commitTimelineEdit = useCallback(
    (
      kind: string,
      discrete: boolean,
      updater: (prev: TimelineHistoryState) => TimelineHistoryState,
    ) => {
      const now = performance.now();
      const canCoalesce =
        !discrete &&
        lastCoalesceRef.current.kind === kind &&
        now - lastCoalesceRef.current.timestamp < COALESCE_WINDOW_MS;

      if (canCoalesce) {
        history.setState(updater);
      } else {
        history.pushSnapshot(updater);
      }

      lastCoalesceRef.current = {
        kind: discrete ? "" : kind,
        timestamp: now,
      };
      setIsDirty(true);
    },
    [history],
  );

  // Cancel background Whisper auto-transcription
  const cancelAutoTranscription = useCallback(() => {
    autoTranscribeJobRef.current += 1;
    setAutoTranscribe({ status: "idle", label: "", percent: null });
  }, []);

  // Launch non-blocking background Whisper transcription when a take has no cues
  const startBackgroundAutoTranscription = useCallback(
    (blob: Blob) => {
      const jobId = autoTranscribeJobRef.current + 1;
      autoTranscribeJobRef.current = jobId;
      userTouchedCuesRef.current = false;

      setAutoTranscribe({
        status: "running",
        label: "Reading audio…",
        percent: null,
      });

      void transcribeAudioWithWhisper(blob, {
        modelId: "Xenova/whisper-tiny.en",
        onProgress: (progress) => {
          if (autoTranscribeJobRef.current !== jobId) return;
          const pct =
            progress.progress !== undefined &&
            Number.isFinite(progress.progress)
              ? Math.round(clamp(progress.progress, 0, 100))
              : null;
          setAutoTranscribe({
            status: "running",
            label: formatWhisperStatusLabel(progress),
            percent: pct,
          });
        },
      })
        .then((generatedCues) => {
          if (
            autoTranscribeJobRef.current !== jobId ||
            userTouchedCuesRef.current
          ) {
            return;
          }
          if (generatedCues.length > 0) {
            history.pushSnapshot((prev) => ({
              ...prev,
              cues: generatedCues,
            }));
          }
          setAutoTranscribe({
            status: "done",
            label:
              generatedCues.length > 0
                ? `${generatedCues.length} captions added`
                : "No speech detected",
            percent: 100,
            cueCount: generatedCues.length,
          });
        })
        .catch(() => {
          if (autoTranscribeJobRef.current !== jobId) return;
          // Silently clear on silent clips or unavailable audio tracks so editing stays uninterrupted.
          setAutoTranscribe({ status: "idle", label: "", percent: null });
        });
    },
    [history],
  );

  // Handle a freshly recorded or imported take from RecorderPanel
  const handleTakeReady = useCallback(
    (take: RecordedTakePayload) => {
      setIsPlaying(false);
      cancelAutoTranscription();

      // Clean up any previous take media elements and object URLs
      disposeVideoElement(screenVideoRef.current);
      disposeVideoElement(webcamVideoRef.current);
      revokeTakeObjectUrls(activeTakeRef.current);

      activeTakeRef.current = take;
      setActiveTake(take);

      const nextScreenVideo = createPreviewVideo(take.screenUrl, false);
      const nextWebcamVideo = take.webcamUrl
        ? createPreviewVideo(take.webcamUrl, true)
        : null;

      screenVideoRef.current = nextScreenVideo;
      webcamVideoRef.current = nextWebcamVideo;
      setScreenVideo(nextScreenVideo);
      setWebcamVideo(nextWebcamVideo);

      const safeDuration = Math.max(
        0.2,
        Number.isFinite(take.durationSec) ? take.durationSec : 0.2,
      );
      const initialSegment: ClipSegment = {
        id: createTimelineId("seg"),
        sourceStart: 0,
        sourceEnd: Math.round(safeDuration * 1000) / 1000,
        speed: 1,
        volume: 1,
        muted: false,
      };

      const initialZooms = take.mouseTrack.some((pt) => pt.clicked)
        ? generateZoomKeyframesFromMouse(take.mouseTrack, [initialSegment])
        : [];

      history.reset({
        segments: [initialSegment],
        zoomKeyframes: initialZooms,
        cues: take.initialCues,
      });

      currentTimeRef.current = 0;
      setCurrentTime(0);
      setSelectedSegmentId(initialSegment.id);
      setSelectedZoomId(null);
      setPickingZoomTarget(false);
      setExportModalOpen(false);
      setConfirmNewOpen(false);
      setIsDirty(false);
      setInitialPayload(null);
      setMode("edit");

      // Automatically transcribe audio in the background if no live captions were captured
      if (transcribeOnImport && take.initialCues.length === 0) {
        startBackgroundAutoTranscription(take.screenBlob);
      }
    },
    [cancelAutoTranscription, history, startBackgroundAutoTranscription, transcribeOnImport],
  );

  // Return to Record Mode (cleanly releasing current take resources)
  const returnToRecordMode = useCallback(() => {
    setIsPlaying(false);
    setConfirmNewOpen(false);
    setExportModalOpen(false);
    setPickingZoomTarget(false);
    cancelAutoTranscription();

    disposeVideoElement(screenVideoRef.current);
    disposeVideoElement(webcamVideoRef.current);
    screenVideoRef.current = null;
    webcamVideoRef.current = null;
    setScreenVideo(null);
    setWebcamVideo(null);

    revokeTakeObjectUrls(activeTakeRef.current);
    activeTakeRef.current = null;
    setActiveTake(null);

    history.reset(INITIAL_HISTORY_STATE);
    currentTimeRef.current = 0;
    setCurrentTime(0);
    setSelectedSegmentId(null);
    setSelectedZoomId(null);
    setIsDirty(false);
    setMode("record");
  }, [cancelAutoTranscription, history]);

  const handleRequestNewRecording = useCallback(() => {
    setIsPlaying(false);
    if (hasUnsavedEdits) {
      setConfirmNewOpen(true);
    } else {
      returnToRecordMode();
    }
  }, [hasUnsavedEdits, returnToRecordMode]);

  // Transport controls
  const handleSeek = useCallback(
    (outputTime: number) => {
      const clamped =
        totalDuration > 0 ? clamp(outputTime, 0, totalDuration) : 0;
      currentTimeRef.current = clamped;
      setCurrentTime(clamped);
      syncVideosToOutputTime(clamped, segments, isPlayingRef.current, true);
    },
    [totalDuration, segments, syncVideosToOutputTime],
  );

  const handleTogglePlay = useCallback(() => {
    if (totalDuration <= 0) return;
    if (isPlayingRef.current) {
      setIsPlaying(false);
      return;
    }
    if (currentTimeRef.current >= totalDuration - 0.05) {
      currentTimeRef.current = 0;
      setCurrentTime(0);
    }
    setIsPlaying(true);
  }, [totalDuration]);

  const handleStepTime = useCallback(
    (deltaSec: number) => {
      handleSeek(currentTimeRef.current + deltaSec);
    },
    [handleSeek],
  );

  // Timeline, Zoom & Subtitle handlers wired to undo/redo history
  const handleChangeSegments = useCallback(
    (next: ClipSegment[]) => {
      const discrete = next.length !== segments.length;
      commitTimelineEdit("segments", discrete, (prev) => ({
        ...prev,
        segments: next,
      }));
    },
    [segments.length, commitTimelineEdit],
  );

  const handleChangeZoomKeyframes = useCallback(
    (next: ZoomKeyframe[]) => {
      const discrete = next.length !== zoomKeyframes.length;
      commitTimelineEdit("zoom", discrete, (prev) => ({
        ...prev,
        zoomKeyframes: next,
      }));
    },
    [zoomKeyframes.length, commitTimelineEdit],
  );

  const handleChangeCues = useCallback(
    (next: SubtitleCue[]) => {
      userTouchedCuesRef.current = true;
      if (autoTranscribe.status === "running") {
        cancelAutoTranscription();
      }
      const discrete = next.length !== cues.length;
      commitTimelineEdit("cues", discrete, (prev) => ({
        ...prev,
        cues: next,
      }));
    },
    [
      autoTranscribe.status,
      cancelAutoTranscription,
      cues.length,
      commitTimelineEdit,
    ],
  );

  const handleUpdateCueTiming = useCallback(
    (cueId: string, startTime: number, endTime: number) => {
      userTouchedCuesRef.current = true;
      commitTimelineEdit("cues-timing", false, (prev) => ({
        ...prev,
        cues: prev.cues
          .map((cue) =>
            cue.id === cueId
              ? {
                  ...cue,
                  startTime: Math.max(0, Math.round(startTime * 1000) / 1000),
                  endTime: Math.max(
                    Math.round((startTime + 0.1) * 1000) / 1000,
                    Math.round(endTime * 1000) / 1000,
                  ),
                }
              : cue,
          )
          .sort((a, b) => a.startTime - b.startTime || a.endTime - b.endTime),
      }));
    },
    [commitTimelineEdit],
  );

  const handleSelectCue = useCallback(() => {
    setInspectorTab("subtitles");
  }, []);

  const downloadSubtitleFile = useCallback(
    (content: string, extension: "srt" | "vtt") => {
      if (!content.trim()) return;
      const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `screen-studio-subtitles.${extension}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    [],
  );

  const handleDownloadSrt = useCallback(() => {
    downloadSubtitleFile(serializeSrt(cues), "srt");
  }, [cues, downloadSubtitleFile]);

  const handleDownloadVtt = useCallback(() => {
    downloadSubtitleFile(serializeVtt(cues), "vtt");
  }, [cues, downloadSubtitleFile]);

  const handleAutoGenerateZoom = useCallback(() => {
    if (!activeTake) return;
    const generated = generateZoomKeyframesFromMouse(
      activeTake.mouseTrack,
      segments,
    );
    commitTimelineEdit("zoom-auto", true, (prev) => ({
      ...prev,
      zoomKeyframes: generated,
    }));
    setSelectedZoomId(generated[0]?.id ?? null);
    setSelectedSegmentId(null);
  }, [activeTake, segments, commitTimelineEdit]);

  const handlePickZoomTarget = useCallback(
    (targetX: number, targetY: number) => {
      if (!effectiveSelectedZoomId) {
        setPickingZoomTarget(false);
        return;
      }
      commitTimelineEdit("zoom-target", true, (prev) => ({
        ...prev,
        zoomKeyframes: prev.zoomKeyframes.map((kf) =>
          kf.id === effectiveSelectedZoomId ? { ...kf, targetX, targetY } : kf,
        ),
      }));
      setPickingZoomTarget(false);
    },
    [effectiveSelectedZoomId, commitTimelineEdit],
  );

  const handleSplitAtPlayheadShortcut = useCallback(() => {
    const next = splitSegmentAtOutputTime(segments, clampedCurrentTime);
    if (next.length === segments.length) return;
    commitTimelineEdit("segments-split", true, (prev) => ({
      ...prev,
      segments: next,
    }));
  }, [segments, clampedCurrentTime, commitTimelineEdit]);

  const handleAddZoomAtPlayheadShortcut = useCallback(() => {
    const newKf = buildZoomKeyframeAtPlayhead(
      clampedCurrentTime,
      totalDuration,
    );
    if (!newKf) return;
    commitTimelineEdit("zoom-add", true, (prev) => ({
      ...prev,
      zoomKeyframes: [...prev.zoomKeyframes, newKf].sort(
        (a, b) => a.startTime - b.startTime,
      ),
    }));
    setSelectedSegmentId(null);
    setSelectedZoomId(newKf.id);
  }, [clampedCurrentTime, totalDuration, commitTimelineEdit]);

  const handleChangeBackdrop = useCallback((next: BackdropConfig) => {
    setBackdrop(next);
    setIsDirty(true);
  }, []);

  function loadWallpaper(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      const imageUrl = reader.result;
      if (typeof imageUrl === "string") {
        setBackdrop((current) => ({ ...current, mode: "image", imageUrl }));
        setIsDirty(true);
      }
    };
    reader.readAsDataURL(file);
  }

  useIncomingPayload(incomingPayload, ({ kind, file }) => {
    if (kind === "image" && file) loadWallpaper(file);
  });

  const handleChangeWebcam = useCallback((next: WebcamOverlayConfig) => {
    setWebcam(next);
    setIsDirty(true);
  }, []);

  const handleChangeSubtitleStyle = useCallback((next: SubtitleStyleConfig) => {
    setSubtitleStyle(next);
    setIsDirty(true);
  }, []);

  const handleChangeMusic = useCallback((next: MusicTrackConfig) => {
    setMusic(next);
    setIsDirty(true);
  }, []);

  // Global Edit Mode Keyboard Shortcuts
  useEffect(() => {
    if (mode !== "edit" || exportModalOpen || confirmNewOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isEditableEventTarget(event.target)) return;

      const lower = event.key.toLowerCase();
      const mod = event.metaKey || event.ctrlKey;

      if (mod && lower === "z") {
        event.preventDefault();
        if (event.shiftKey) {
          history.redo();
        } else {
          history.undo();
        }
        return;
      }

      if (mod && lower === "y") {
        event.preventDefault();
        history.redo();
        return;
      }

      if (mod || event.altKey) return;

      if (event.code === "Space" || event.key === " ") {
        event.preventDefault();
        handleTogglePlay();
        return;
      }

      if (lower === "s") {
        // TimelineBar also handles "S" when mounted; guard against double-splitting.
        if (event.defaultPrevented) return;
        event.preventDefault();
        handleSplitAtPlayheadShortcut();
        return;
      }

      if (lower === "z") {
        event.preventDefault();
        handleAddZoomAtPlayheadShortcut();
        return;
      }

      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        if (event.defaultPrevented) return;
        event.preventDefault();
        const step = event.shiftKey ? 0.05 : 0.5;
        handleStepTime(event.key === "ArrowLeft" ? -step : step);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    mode,
    exportModalOpen,
    confirmNewOpen,
    history,
    handleTogglePlay,
    handleSplitAtPlayheadShortcut,
    handleAddZoomAtPlayheadShortcut,
    handleStepTime,
  ]);

  // Dismiss "New Recording" confirmation dialog on Escape
  useEffect(() => {
    if (!confirmNewOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setConfirmNewOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmNewOpen]);

  // FFmpeg.wasm Export Pipeline
  const handleStartExport = useCallback(
    async (
      onProgress: (info: {
        phase: string;
        percent: number;
        detail: string;
      }) => void,
      signal: AbortSignal,
    ): Promise<{ url: string; filename: string; bytes: number }> => {
      const take = activeTakeRef.current;
      if (!take || segments.length === 0 || totalDuration <= 0) {
        throw new Error("Load or record a video clip before exporting.");
      }

      setIsPlaying(false);

      let exportScreenVideo: HTMLVideoElement | null = null;
      let exportWebcamVideo: HTMLVideoElement | null = null;

      try {
        onProgress({
          phase: "loading-ffmpeg",
          percent: 0,
          detail: "Preparing source media…",
        });

        const [loadedScreen, loadedWebcam] = await Promise.all([
          createExportVideo(take.screenUrl, signal),
          take.webcamUrl && webcam.enabled
            ? createExportVideo(take.webcamUrl, signal).catch(() => null)
            : Promise.resolve(null),
        ]);
        exportScreenVideo = loadedScreen;
        exportWebcamVideo = loadedWebcam;

        if (signal.aborted) {
          throw new DOMException("Export cancelled", "AbortError");
        }

        // Mix clip audio and optional background music into a single WAV track
        let mixedAudioWavBlob: Blob | null = null;
        if (exportSettings.format !== "gif") {
          onProgress({
            phase: "loading-ffmpeg",
            percent: 1,
            detail: "Mixing audio tracks…",
          });
          const effectiveMusic: MusicTrackConfig = exportSettings.includeMusic
            ? music
            : { ...music, enabled: false };
          try {
            mixedAudioWavBlob = await mixProjectAudioToWav({
              screenBlob: take.screenBlob,
              segments,
              music: effectiveMusic,
            });
          } catch {
            mixedAudioWavBlob = null;
          }
        }

        if (signal.aborted) {
          throw new DOMException("Export cancelled", "AbortError");
        }

        const effectiveSubtitleStyle: SubtitleStyleConfig =
          exportSettings.burnSubtitles
            ? subtitleStyle
            : { ...subtitleStyle, enabled: false };

        const exported = await exportVideo({
          settings: exportSettings,
          aspect,
          totalDurationSec: totalDuration,
          mixedAudioWavBlob,
          onProgress,
          signal,
          renderFrameAtTime: async (ctx, width, height, outputTimeSec) => {
            const mapped = mapOutputTimeToSource(outputTimeSec, segments);
            if (mapped) {
              await Promise.all([
                exportScreenVideo
                  ? seekVideoElement(
                      exportScreenVideo,
                      mapped.sourceTime,
                      signal,
                    )
                  : Promise.resolve(),
                exportWebcamVideo && webcam.enabled
                  ? seekVideoElement(
                      exportWebcamVideo,
                      mapped.sourceTime,
                      signal,
                    )
                  : Promise.resolve(),
              ]);
            }

            const evaluatedZoom = evaluateZoomAtTime(
              outputTimeSec,
              zoomKeyframes,
            );
            const activeText = exportSettings.burnSubtitles
              ? getActiveSubtitleAtTime(cues, outputTimeSec)
              : "";

            renderEditorStageFrame(ctx, {
              width,
              height,
              aspect,
              screenVideo: exportScreenVideo,
              webcamVideo: exportWebcamVideo,
              bgImage: activeBgImage,
              backdrop,
              webcam,
              zoomScale: evaluatedZoom.scale,
              zoomTargetX: evaluatedZoom.targetX,
              zoomTargetY: evaluatedZoom.targetY,
              activeSubtitleText: activeText,
              subtitleStyle: effectiveSubtitleStyle,
            });
          },
        });

        setIsDirty(false);
        onRunComplete();

        return {
          url: exported.url,
          filename: exported.filename,
          bytes: exported.bytes,
        };
      } finally {
        disposeVideoElement(exportScreenVideo);
        disposeVideoElement(exportWebcamVideo);
      }
    },
    [
      segments,
      totalDuration,
      webcam,
      exportSettings,
      music,
      subtitleStyle,
      aspect,
      zoomKeyframes,
      cues,
      activeBgImage,
      backdrop,
      onRunComplete,
    ],
  );

  // =========================================================================
  // RECORD MODE
  // =========================================================================
  if (mode === "record") {
    return (
      <div className="mx-auto w-full max-w-[1260px] space-y-5 px-5 py-7 lg:px-9">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
          <div>
            <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-full border border-sage-border bg-sage-bg px-2.5 py-0.5 text-[10.5px] font-medium text-sage">
              <Video size={11} />
              <span>Unified Recorder &amp; Video Editor · 100% Local</span>
            </div>
            <h1 className="text-[24px] font-bold tracking-display text-ink">
              Creator Video Studio
            </h1>
            <p className="mt-1 text-[13px] text-ink-muted">
              Record dual-track screen + webcam demos or drop an existing clip —
              then cut, auto-zoom clicks, burn Whisper subtitles, mix music, and
              export locally.
            </p>
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-ink-muted">
          <input type="checkbox" checked={transcribeOnImport}
            onChange={(event) => setTranscribeOnImport(event.target.checked)} />
          Auto-transcribe after recording or import (downloads a speech model on first use)
        </label>
        <RecorderPanel
          incomingPayload={initialPayload}
          backdrop={backdrop}
          onChangeBackdrop={setBackdrop}
          webcam={webcam}
          onChangeWebcam={setWebcam}
          onTakeReady={handleTakeReady}
        />
      </div>
    );
  }

  // =========================================================================
  // EDIT MODE
  // =========================================================================
  return (
    <div className="mx-auto flex w-full max-w-[1520px] flex-col gap-4 px-4 py-5 lg:px-7">
      {/* Studio Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-hairline bg-surface px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRequestNewRecording}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-hairline bg-canvas px-3 text-xs font-medium text-ink transition-colors hover:border-hairline-strong hover:bg-surface-hover"
          >
            <PlusCircle size={13} className="text-butter" />
            <span>New Recording</span>
          </button>

          <div
            className="mx-0.5 hidden h-5 w-px bg-hairline sm:block"
            aria-hidden="true"
          />

          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              disabled={!history.canUndo}
              onClick={history.undo}
              title="Undo (Cmd/Ctrl + Z)"
              aria-label="Undo"
              className="inline-flex h-8 items-center gap-1 rounded-md border border-hairline bg-canvas px-2.5 text-xs font-medium text-ink transition-colors hover:border-hairline-strong hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Undo2 size={13} />
              <span className="hidden sm:inline">Undo</span>
            </button>
            <button
              type="button"
              disabled={!history.canRedo}
              onClick={history.redo}
              title="Redo (Cmd/Ctrl + Shift + Z)"
              aria-label="Redo"
              className="inline-flex h-8 items-center gap-1 rounded-md border border-hairline bg-canvas px-2.5 text-xs font-medium text-ink transition-colors hover:border-hairline-strong hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Redo2 size={13} />
              <span className="hidden sm:inline">Redo</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Background Auto-Transcription Status Pill */}
          {autoTranscribe.status === "running" && (
            <div
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-2 rounded-full border border-hairline-strong bg-canvas px-3 py-1 text-[11.5px] text-ink"
            >
              <LoaderCircle
                size={12}
                className="shrink-0 animate-spin text-butter"
              />
              <span className="text-ink-muted">{autoTranscribe.label}</span>
              {autoTranscribe.percent !== null && (
                <span className="font-mono text-[11px] tabular-nums text-butter">
                  {autoTranscribe.percent}%
                </span>
              )}
              <button
                type="button"
                onClick={cancelAutoTranscription}
                className="ml-0.5 inline-flex items-center gap-0.5 rounded-full border border-hairline px-1.5 py-0.5 text-[10.5px] font-medium text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink"
              >
                <X size={10} />
                <span>Cancel</span>
              </button>
            </div>
          )}

          {autoTranscribe.status === "done" && (
            <div
              role="status"
              className="inline-flex items-center gap-1.5 rounded-full border border-sage-border bg-sage-bg px-3 py-1 text-[11.5px] font-medium text-sage"
            >
              <CheckCircle2 size={12} className="shrink-0" />
              <span>{autoTranscribe.label}</span>
              <button
                type="button"
                onClick={() =>
                  setAutoTranscribe({ status: "idle", label: "", percent: null })
                }
                aria-label="Dismiss auto-transcription notice"
                className="ml-0.5 rounded-full p-0.5 opacity-75 hover:opacity-100"
              >
                <X size={11} />
              </button>
            </div>
          )}

          {activeTake && (
            <a className="inline-flex items-center gap-1 rounded-md border border-hairline px-3 py-2 text-xs"
              href={activeTake.screenUrl} download={activeTake.screenBlob instanceof File
                ? activeTake.screenBlob.name
                : `screen-original.${activeTake.screenBlob.type.startsWith("video/mp4") ? "mp4" : "webm"}`}>
              <Download size={13} /> Original video
            </a>
          )}
          {activeTake?.webcamUrl && activeTake.webcamBlob && (
            <a className="inline-flex items-center gap-1 rounded-md border border-hairline px-3 py-2 text-xs"
              href={activeTake.webcamUrl}
              download={`webcam-original.${activeTake.webcamBlob.type.startsWith("video/mp4") ? "mp4" : "webm"}`}>
              <Download size={13} /> Webcam track
            </a>
          )}
          {/* Primary Export Trigger */}
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setExportModalOpen(true);
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-butter px-3.5 text-xs font-semibold text-butter-ink transition-colors hover:bg-butter-hover active:scale-[0.99]"
          >
            <Download size={13} />
            <span>Burn &amp; Export</span>
          </button>
        </div>
      </header>

      {/* Main Editor Workspace: Left/Center Stage + Timeline, Right Tabbed Inspector */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_350px] xl:grid-cols-[minmax(0,1fr)_380px]">
        {/* Left/Center Column: Stage + Non-Linear Timeline */}
        <div className="flex min-w-0 flex-col gap-4">
          <EditorStage
            screenVideo={screenVideo}
            webcamVideo={webcamVideo}
            bgImage={activeBgImage}
            aspect={aspect}
            backdrop={backdrop}
            webcam={webcam}
            zoomState={zoomState}
            activeSubtitleText={activeSubtitleText}
            subtitleStyle={subtitleStyle}
            isPlaying={isPlaying}
            currentTime={clampedCurrentTime}
            totalDuration={totalDuration}
            pickingZoomTarget={effectivePickingZoomTarget}
            onTogglePlay={handleTogglePlay}
            onStepTime={handleStepTime}
            onChangeAspect={setAspect}
            onChangeWebcam={handleChangeWebcam}
            onPickZoomTarget={handlePickZoomTarget}
          />

          <TimelineBar
            segments={segments}
            zoomKeyframes={zoomKeyframes}
            cues={cues}
            music={music}
            currentTime={clampedCurrentTime}
            selectedSegmentId={effectiveSelectedSegmentId}
            selectedZoomId={effectiveSelectedZoomId}
            hasMouseTrack={hasMouseTrack}
            onSeek={handleSeek}
            onSelectSegment={setSelectedSegmentId}
            onSelectZoom={(id) => {
              setSelectedZoomId(id);
              if (id === null) setPickingZoomTarget(false);
            }}
            onChangeSegments={handleChangeSegments}
            onChangeZoomKeyframes={handleChangeZoomKeyframes}
            onAutoGenerateZoom={handleAutoGenerateZoom}
            onTogglePickZoomTarget={() =>
              setPickingZoomTarget((prev) => !prev)
            }
            pickingZoomTarget={effectivePickingZoomTarget}
            waveformPeaks={waveformPeaks}
            onUpdateCueTiming={handleUpdateCueTiming}
            onSelectCue={handleSelectCue}
          />

          {/* Compact Keyboard Shortcuts Strip */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border border-hairline bg-surface/60 px-3 py-2 text-[11px] text-ink-muted">
            <span className="inline-flex items-center gap-1.5">
              <Film size={12} className="text-butter" />
              <span className="font-medium text-ink">Shortcuts</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="kbd-chip rounded px-1.5 py-0.5 text-[10px]">
                Space
              </kbd>
              <span>Play/Pause</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="kbd-chip rounded px-1.5 py-0.5 text-[10px]">S</kbd>
              <span>Split</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="kbd-chip rounded px-1.5 py-0.5 text-[10px]">Z</kbd>
              <span>Add Zoom</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="kbd-chip rounded px-1.5 py-0.5 text-[10px]">
                ← / →
              </kbd>
              <span>Step ±0.5s (Shift ±0.05s)</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="kbd-chip rounded px-1.5 py-0.5 text-[10px]">
                ⌘/Ctrl+Z
              </kbd>
              <span>Undo / Redo</span>
            </span>
          </div>
        </div>

        {/* Right Tabbed Inspector */}
        <aside
          aria-label="Editor inspector"
          className="flex min-h-[540px] flex-col overflow-hidden rounded-xl border border-hairline bg-surface lg:max-h-[calc(100vh-10rem)]"
        >
          {/* Inspector Tab Switcher */}
          <div
            role="tablist"
            aria-label="Inspector panels"
            className="grid shrink-0 grid-cols-3 gap-1 border-b border-hairline bg-canvas p-1.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={inspectorTab === "subtitles"}
              onClick={() => setInspectorTab("subtitles")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[11.5px] font-medium transition-colors ${
                inspectorTab === "subtitles"
                  ? "bg-butter font-semibold text-butter-ink"
                  : "text-ink-muted hover:bg-surface-hover hover:text-ink"
              }`}
            >
              <Subtitles size={13} />
              <span>Subtitles</span>
              {cues.length > 0 && (
                <span
                  className={`rounded px-1 font-mono text-[10px] tabular-nums ${
                    inspectorTab === "subtitles"
                      ? "bg-butter-ink/15 text-butter-ink"
                      : "bg-surface text-ink-muted"
                  }`}
                >
                  {cues.length}
                </span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={inspectorTab === "music"}
              onClick={() => setInspectorTab("music")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[11.5px] font-medium transition-colors ${
                inspectorTab === "music"
                  ? "bg-butter font-semibold text-butter-ink"
                  : "text-ink-muted hover:bg-surface-hover hover:text-ink"
              }`}
            >
              <Music2 size={13} />
              <span>Music</span>
              {music.enabled && (
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    inspectorTab === "music" ? "bg-butter-ink" : "bg-sage"
                  }`}
                />
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={inspectorTab === "stage"}
              onClick={() => setInspectorTab("stage")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[11.5px] font-medium transition-colors ${
                inspectorTab === "stage"
                  ? "bg-butter font-semibold text-butter-ink"
                  : "text-ink-muted hover:bg-surface-hover hover:text-ink"
              }`}
            >
              <SlidersHorizontal size={13} />
              <span className="truncate">Webcam &amp; Stage</span>
            </button>
          </div>

          {/* Active Inspector Tab Content */}
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {inspectorTab === "subtitles" && (
              <SubtitlePanel
                sourceBlob={activeTake?.screenBlob ?? null}
                currentTime={clampedCurrentTime}
                cues={cues}
                style={subtitleStyle}
                onChangeCues={handleChangeCues}
                onChangeStyle={handleChangeSubtitleStyle}
                onSeek={handleSeek}
                onRequestBurnExport={() => setExportModalOpen(true)}
              />
            )}

            {inspectorTab === "music" && (
              <MusicPanel music={music} onChangeMusic={handleChangeMusic} />
            )}

            {inspectorTab === "stage" && (
              <StageInspectorPanel
                hasWebcamTrack={Boolean(activeTake?.webcamUrl)}
                webcam={webcam}
                onChangeWebcam={handleChangeWebcam}
                backdrop={backdrop}
                onChangeBackdrop={handleChangeBackdrop}
                onLoadWallpaper={loadWallpaper}
              />
            )}
          </div>
        </aside>
      </div>

      {/* FFmpeg.wasm Export Modal */}
      <ExportModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        settings={exportSettings}
        onChangeSettings={setExportSettings}
        totalDurationSec={totalDuration}
        onStartExport={handleStartExport}
        subtitleCount={cues.length}
        subtitleStyle={subtitleStyle}
        onDownloadSrt={handleDownloadSrt}
        onDownloadVtt={handleDownloadVtt}
      />

      {/* Unsaved Edits Confirmation Dialog for New Recording */}
      {confirmNewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-4">
          <div
            className="fixed inset-0"
            onClick={() => setConfirmNewOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-new-recording-title"
            className="relative z-10 w-full max-w-[400px] rounded-lg border border-hairline-strong bg-surface p-5 shadow-2xl"
          >
            <h2
              id="confirm-new-recording-title"
              className="text-[15px] font-semibold tracking-display text-ink"
            >
              Start a new recording?
            </h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-muted">
              Returning to Record Mode will discard your current clip and any
              unexported timeline, zoom, or subtitle edits.
            </p>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmNewOpen(false)}
                className="rounded-md border border-hairline bg-canvas px-3 py-1.5 text-xs font-medium text-ink hover:border-hairline-strong"
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={returnToRecordMode}
                className="rounded-md bg-butter px-3.5 py-1.5 text-xs font-semibold text-butter-ink hover:bg-butter-hover"
              >
                Discard &amp; Record New
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
