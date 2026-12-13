"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Film,
  Loader2,
  Merge,
  Mic,
  Palette,
  Pause,
  Play,
  Redo2,
  Scissors,
  ShieldCheck,
  Sparkles,
  Square,
  StepBack,
  StepForward,
  Type,
  Undo2,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
} from "lucide-react";
import { useEditorHistory } from "@/lib/video-editor/use-editor-history";
import {
  CAPTION_PRESETS,
  DEFAULT_CAPTION_STYLE,
  chunkWordsIntoSegments,
  cycleWordEmphasis,
  findActiveSegment,
  findActiveWordState,
  formatCompactTimestamp,
  insertCaption,
  mergeSegmentWithNext,
  nudgeSegmentTiming,
  parseSubtitleToWords,
  rechunkSegments,
  renderAnimatedCaptionFrame,
  renderSafeZoneOverlay,
  serializeSegmentsToSrt,
  serializeSegmentsToVtt,
  shiftCaptions,
  splitSegmentAtWord,
  updateWordInSegments,
  type CaptionPresetId,
  type CaptionSegment,
  type CaptionStyle,
  type ExportContainerFormat,
  type ExportQualityMode,
  type WordEmphasis,
} from "@/lib/auto-caption-studio";
import {
  isWhisperAbortError,
  transcribeBlobToCaptionWords,
  type WhisperModelId,
  type WhisperProgress,
} from "@/lib/auto-caption-studio/whisper-words";
import { generateBuiltInDemoClip } from "@/lib/auto-caption-studio/demo-generator";
import {
  exportBurnedCaptionVideo,
  isAbortError,
  type CaptionExportProgress,
  type CaptionExportResult,
} from "@/lib/auto-caption-studio/video-exporter";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

interface AutoCaptionStudioToolViewProps {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}

type StudioTab = "transcript" | "style";

const PRIMARY_SWATCHES = ["#FFFFFF", "#F4EFEA", "#FFF3B0", "#E4E4E7", "#110F0E"];
const ACTIVE_SWATCHES = ["#FFE600", "#7C3AED", "#38BDF8", "#22C55E", "#DF8457", "#F97316"];
const ACCENT_SWATCHES = ["#4ADE80", "#10B981", "#FACC15", "#F59E0B", "#A9BA8A", "#EC4899"];
const STROKE_SWATCHES = ["#000000", "#09090B", "#1E1B4B", "#FFFFFF"];

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

function triggerTextDownload(content: string, filename: string, mime: string): void {
  triggerBlobDownload(new Blob([content], { type: mime }), filename);
}

function getBaseName(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, "").trim() || "auto-captions";
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function aspectLabel(width: number, height: number): string {
  if (!width || !height) return "9:16";
  const ratio = width / height;
  if (Math.abs(ratio - 9 / 16) < 0.08) return "9:16";
  if (Math.abs(ratio - 16 / 9) < 0.08) return "16:9";
  if (Math.abs(ratio - 1) < 0.08) return "1:1";
  if (Math.abs(ratio - 4 / 5) < 0.08) return "4:5";
  return `${width}×${height}`;
}

function emphasisBadgeClasses(emphasis: WordEmphasis): string {
  if (emphasis === "alert") {
    return "border-[#FF3B30]/60 bg-[#FF3B30]/15 text-[#FF6B63]";
  }
  if (emphasis === "accent") {
    return "border-sage-border bg-sage-bg text-sage";
  }
  return "border-hairline bg-canvas text-ink";
}

function emphasisLabel(emphasis: WordEmphasis): string {
  if (emphasis === "alert") return "Alert";
  if (emphasis === "accent") return "Accent";
  return "Normal";
}

function probeFiniteVideoDuration(
  url: string,
  signal: AbortSignal,
): Promise<number | null> {
  return new Promise((resolve) => {
    if (signal.aborted || typeof document === "undefined") {
      resolve(null);
      return;
    }

    const probe = document.createElement("video");
    probe.preload = "metadata";
    probe.muted = true;
    probe.playsInline = true;

    let settled = false;
    const finish = (value: number | null) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener("abort", onAbort);
      window.clearTimeout(timeoutId);
      probe.onloadedmetadata = null;
      probe.ondurationchange = null;
      probe.onseeked = null;
      probe.onerror = null;
      probe.removeAttribute("src");
      probe.load();
      resolve(value);
    };

    const readDuration = () => {
      if (Number.isFinite(probe.duration) && probe.duration > 0) {
        finish(probe.duration);
        return true;
      }
      if (probe.seekable.length > 0) {
        const end = probe.seekable.end(probe.seekable.length - 1);
        if (Number.isFinite(end) && end > 0) {
          finish(end);
          return true;
        }
      }
      return false;
    };

    const onAbort = () => finish(null);
    signal.addEventListener("abort", onAbort, { once: true });
    const timeoutId = window.setTimeout(() => {
      if (!readDuration()) finish(null);
    }, 3000);

    probe.onerror = () => finish(null);
    probe.ondurationchange = () => {
      readDuration();
    };
    probe.onseeked = () => {
      if (!readDuration()) finish(null);
    };
    probe.onloadedmetadata = () => {
      if (readDuration()) return;
      if (probe.duration === Infinity) {
        try {
          probe.currentTime = 1e10;
        } catch {
          finish(null);
        }
      } else {
        finish(null);
      }
    };

    probe.src = url;
  });
}

export function AutoCaptionStudioToolView({
  incomingPayload,
  onRunComplete,
}: AutoCaptionStudioToolViewProps) {
  // Media state
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoDims, setVideoDims] = useState<{ width: number; height: number }>({
    width: 540,
    height: 960,
  });
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [showSafeZone, setShowSafeZone] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [isGeneratingDemo, setIsGeneratingDemo] = useState(false);

  // Caption segments with full Undo/Redo history
  const history = useEditorHistory<CaptionSegment[]>([], 60);
  const segments = history.state;

  const [captionText, setCaptionText] = useState("");
  const [captionStart, setCaptionStart] = useState("0");
  const [captionEnd, setCaptionEnd] = useState("2");

  // Studio tabs & selection
  const [activeTab, setActiveTab] = useState<StudioTab>("transcript");
  const [selectedWordRef, setSelectedWordRef] = useState<{
    segmentId: string;
    wordId: string;
  } | null>(null);

  // Style configuration
  const [style, setStyle] = useState<CaptionStyle>(DEFAULT_CAPTION_STYLE);

  // Whisper transcription state
  const [whisperModel, setWhisperModel] = useState<WhisperModelId>(
    "Xenova/whisper-tiny.en",
  );
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [whisperProgress, setWhisperProgress] = useState<WhisperProgress | null>(
    null,
  );

  // Export state
  const [exportQuality, setExportQuality] = useState<ExportQualityMode>("1080p");
  const [exportFormat, setExportFormat] = useState<ExportContainerFormat>("mp4");
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] =
    useState<CaptionExportProgress | null>(null);
  const [exportedResult, setExportedResult] =
    useState<CaptionExportResult | null>(null);

  // Status banner
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // DOM & async refs
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const subtitleInputRef = useRef<HTMLInputElement>(null);
  const whisperAbortRef = useRef<AbortController | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  const durationProbeAbortRef = useRef<AbortController | null>(null);
  const wordSnapshotTakenRef = useRef<string | null>(null);

  // Latest values ref for zero-lag animation loop
  const segmentsRef = useRef(segments);
  const styleRef = useRef(style);
  const safeZoneRef = useRef(showSafeZone);
  const videoDimsRef = useRef(videoDims);

  useEffect(() => {
    segmentsRef.current = segments;
  }, [segments]);

  useEffect(() => {
    styleRef.current = style;
  }, [style]);

  useEffect(() => {
    safeZoneRef.current = showSafeZone;
  }, [showSafeZone]);

  useEffect(() => {
    videoDimsRef.current = videoDims;
  }, [videoDims]);

  // Object URL & async task cleanup on replacement / unmount
  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  useEffect(() => {
    return () => {
      if (exportedResult?.url) URL.revokeObjectURL(exportedResult.url);
    };
  }, [exportedResult]);

  useEffect(() => {
    return () => {
      whisperAbortRef.current?.abort();
      exportAbortRef.current?.abort();
      durationProbeAbortRef.current?.abort();
    };
  }, []);

  const totalWordCount = useMemo(
    () => segments.reduce((sum, seg) => sum + seg.words.length, 0),
    [segments],
  );

  // Pure overlay canvas painter (uses the exact shared renderer as video export)
  const drawOverlayAtTime = useCallback((timeSec: number) => {
    const canvas = overlayCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dims = videoDimsRef.current;
    const maxEdge = 1280;
    const scale = Math.min(1, maxEdge / Math.max(dims.width, dims.height, 1));
    const w = Math.max(2, Math.round((dims.width * scale) / 2) * 2);
    const h = Math.max(2, Math.round((dims.height * scale) / 2) * 2);

    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    ctx.clearRect(0, 0, w, h);
    if (safeZoneRef.current) {
      renderSafeZoneOverlay(ctx, w, h);
    }
    renderAnimatedCaptionFrame(
      ctx,
      w,
      h,
      timeSec,
      segmentsRef.current,
      styleRef.current,
    );
  }, []);

  // Redraw overlay immediately on edits, style tweaks, safe-zone toggle, or paused seek
  useEffect(() => {
    drawOverlayAtTime(currentTime);
  }, [currentTime, segments, style, showSafeZone, videoDims, drawOverlayAtTime]);

  // Synchronized playback loop using requestVideoFrameCallback + rAF fallback
  useEffect(() => {
    if (!isPlaying || !videoUrl) return;
    const video = videoRef.current;
    if (!video) return;

    let rafId = 0;
    let vfcId: number | null = null;
    let active = true;

    const syncFrame = (mediaTime?: number) => {
      if (!active) return;
      const t =
        typeof mediaTime === "number" && Number.isFinite(mediaTime)
          ? mediaTime
          : video.currentTime;
      setCurrentTime(t);
      drawOverlayAtTime(t);
    };

    const scheduleNextVfc = () => {
      if (!active || !video.requestVideoFrameCallback) return;
      vfcId = video.requestVideoFrameCallback((_now, metadata) => {
        syncFrame(metadata.mediaTime);
        if (!video.paused && !video.ended) {
          scheduleNextVfc();
        }
      });
    };

    const rafTick = () => {
      if (!active) return;
      syncFrame();
      if (!video.paused && !video.ended) {
        rafId = requestAnimationFrame(rafTick);
      }
    };

    if (typeof video.requestVideoFrameCallback === "function") {
      scheduleNextVfc();
    }
    // Always run rAF alongside for 60fps smooth spring-pop animation between 24/30fps video frames
    rafId = requestAnimationFrame(rafTick);

    return () => {
      active = false;
      cancelAnimationFrame(rafId);
      if (vfcId !== null && typeof video.cancelVideoFrameCallback === "function") {
        video.cancelVideoFrameCallback(vfcId);
      }
    };
  }, [isPlaying, videoUrl, drawOverlayAtTime]);

  // Global keyboard shortcuts: Cmd/Ctrl+Z (Undo), Cmd/Ctrl+Shift+Z / Cmd/Ctrl+Y (Redo), Space (Play/Pause)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const inEditable = Boolean(
        target &&
          (target.isContentEditable ||
            target.closest("input, textarea, select, [role=textbox]")),
      );

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        if (inEditable) return;
        event.preventDefault();
        if (event.shiftKey) history.redo();
        else history.undo();
        return;
      }

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "y") {
        if (inEditable) return;
        event.preventDefault();
        history.redo();
        return;
      }

      if (
        event.key === " " &&
        !inEditable &&
        !(target && target.closest("button, a")) &&
        videoUrl &&
        !isExporting
      ) {
        event.preventDefault();
        const video = videoRef.current;
        if (!video) return;
        if (video.paused || video.ended) {
          if (video.ended) video.currentTime = 0;
          void video.play().catch(() => undefined);
        } else {
          video.pause();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [history, videoUrl, isExporting]);

  const loadLocalVideo = useCallback((file: File) => {
    if (!file.size) {
      setErrorMessage("Choose a non-empty video file.");
      return;
    }
    whisperAbortRef.current?.abort();
    exportAbortRef.current?.abort();
    durationProbeAbortRef.current?.abort();
    setIsTranscribing(false);
    setWhisperProgress(null);
    setIsExporting(false);
    setExportProgress(null);
    setExportedResult(null);
    setErrorMessage(null);
    setIsPlaying(false);
    setDuration(0);
    setCurrentTime(0);

    // Keep subtitles imported before the first video, never carry a prior clip's transcript across.
    if (videoUrl) history.reset([]);
    setSelectedWordRef(null);
    setCaptionStart("0");
    setCaptionEnd("2");
    setCaptionText("");
    const nextUrl = URL.createObjectURL(file);
    setVideoFile(file);
    setVideoUrl(nextUrl);
    setStatusMessage(`Loaded ${file.name} locally — ready to transcribe or import captions.`);
  }, [history, videoUrl]);

  const handleImportSubtitles = useCallback(
    async (file?: File, text?: string) => {
      if (!file && text === undefined) return;
      setErrorMessage(null);
      try {
        const content = text ?? (await file?.text()) ?? "";
        const words = parseSubtitleToWords(content, file?.name);
        if (words.length === 0) {
          setErrorMessage("No valid SRT or VTT cues found in that file.");
          return;
        }
        const chunked = chunkWordsIntoSegments(words, style.maxWordsPerLine);
        history.pushSnapshot(chunked);
        setSelectedWordRef(null);
        setActiveTab("transcript");
        setStatusMessage(
          `Imported ${words.length} timed words (${chunked.length} short-form lines) from ${file?.name ?? "pasted subtitles"}.`,
        );
      } catch {
        setErrorMessage("Could not read subtitle file.");
      }
    },
    [history, style.maxWordsPerLine],
  );

  useIncomingPayload(incomingPayload, ({ kind, file, text }) => {
    if (kind === "video" && file) loadLocalVideo(file);
    if (kind === "subtitle") void handleImportSubtitles(file, text);
  });

  const handleLoadBuiltInDemo = async () => {
    if (isGeneratingDemo || isTranscribing || isExporting) return;
    setIsGeneratingDemo(true);
    setErrorMessage(null);
    setStatusMessage("Generating playable 9:16 local demo clip…");
    try {
      const demo = await generateBuiltInDemoClip();
      const nextUrl = URL.createObjectURL(demo.file);
      const chunked = chunkWordsIntoSegments(demo.words, style.maxWordsPerLine);
      setExportedResult(null);
      setVideoFile(demo.file);
      setVideoUrl(nextUrl);
      setVideoDims({ width: 540, height: 960 });
      setDuration(demo.durationSec);
      setCurrentTime(0.35);
      setIsPlaying(false);
      history.reset(chunked);
      setSelectedWordRef(null);
      setStatusMessage(
        `Loaded 9:16 studio demo (${demo.words.length} timed words). Try all 5 presets or export real MP4!`,
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not generate built-in demo clip.",
      );
    } finally {
      setIsGeneratingDemo(false);
    }
  };

  const handleDropOnStage = (event: React.DragEvent) => {
    event.preventDefault();
    setIsDraggingOver(false);
    if (isExporting) return;
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (
      file.type.startsWith("video/") ||
      /\.(mp4|mov|webm|m4v)$/i.test(lower)
    ) {
      loadLocalVideo(file);
    } else if (lower.endsWith(".srt") || lower.endsWith(".vtt")) {
      void handleImportSubtitles(file);
    } else {
      setErrorMessage("Drop a local video (MP4, MOV, WebM) or subtitle (.srt, .vtt) file.");
    }
  };

  const handleTranscribeWhisper = async () => {
    if (!videoFile || isTranscribing || isExporting) return;
    const controller = new AbortController();
    whisperAbortRef.current = controller;
    setIsTranscribing(true);
    setErrorMessage(null);
    setWhisperProgress({
      status: "decoding",
      phase: "decoding",
      progress: 5,
      message: "Decoding audio…",
    });

    try {
      const words = await transcribeBlobToCaptionWords(videoFile, {
        modelId: whisperModel,
        signal: controller.signal,
        onProgress: (info) =>
          setWhisperProgress((prev) => ({
            ...info,
            progress: Math.max(
              prev?.progress ?? 0,
              typeof info.progress === "number" && Number.isFinite(info.progress)
                ? info.progress
                : (prev?.progress ?? 0),
            ),
          })),
      });
      if (controller.signal.aborted) return;

      if (words.length === 0) {
        setErrorMessage(
          "No speech detected in this clip. Try a clip with spoken dialogue or import an .srt/.vtt file.",
        );
        return;
      }

      const chunked = chunkWordsIntoSegments(words, style.maxWordsPerLine);
      history.pushSnapshot(chunked);
      setSelectedWordRef(null);
      setActiveTab("transcript");
      setStatusMessage(
        `Transcribed ${words.length} word-level timestamps into ${chunked.length} short-form lines locally.`,
      );
    } catch (err) {
      if (isWhisperAbortError(err) || controller.signal.aborted) {
        setStatusMessage("Local transcription cancelled.");
      } else {
        setErrorMessage(
          err instanceof Error ? err.message : "Local Whisper transcription failed.",
        );
      }
    } finally {
      if (whisperAbortRef.current === controller) {
        whisperAbortRef.current = null;
      }
      setIsTranscribing(false);
      setWhisperProgress(null);
    }
  };

  const handleCancelWhisper = () => {
    whisperAbortRef.current?.abort();
  };

  const handleSeek = useCallback(
    (nextTime: number) => {
      const maxT = duration > 0 ? duration : Math.max(nextTime, 0);
      const clamped = Math.max(0, Math.min(maxT, nextTime));
      const video = videoRef.current;
      if (video && videoUrl) {
        video.currentTime = clamped;
      }
      setCurrentTime(clamped);
      drawOverlayAtTime(clamped);
    },
    [duration, videoUrl, drawOverlayAtTime],
  );

  const handleTogglePlay = async () => {
    const video = videoRef.current;
    if (!video || !videoUrl || isExporting) return;
    if (video.paused || video.ended) {
      if (video.ended) video.currentTime = 0;
      try {
        await video.play();
        setIsPlaying(true);
      } catch {
        setErrorMessage("Playback was blocked by the browser. Click Play again.");
      }
    } else {
      video.pause();
      setIsPlaying(false);
    }
  };

  const handleSelectPreset = (presetId: CaptionPresetId) => {
    const preset = CAPTION_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setStyle((prev) => ({
      ...prev,
      preset: preset.id,
      ...preset.defaults,
    }));
  };

  const handleChangeMaxWordsPerLine = (nextMax: number) => {
    setStyle((prev) => ({ ...prev, maxWordsPerLine: nextMax }));
    if (segments.length > 0) {
      history.pushSnapshot((prev) => rechunkSegments(prev, nextMax));
      setSelectedWordRef(null);
    }
  };

  function setCaptionRange(time: number) {
    const next = segments.find((segment) => segment.start > time);
    setCaptionStart(time.toFixed(3));
    setCaptionEnd(Math.min(time + 2, duration || Infinity, next?.start ?? Infinity).toFixed(3));
  }

  function addCaption() {
    try {
      const end = Number(captionEnd);
      if (duration && end > duration + 0.0005) throw new Error("The caption ends after this video.");
      const updated = insertCaption(segments, captionText, Number(captionStart), end, style.maxWordsPerLine);
      history.pushSnapshot(updated);
      wordSnapshotTakenRef.current = null;
      setCaptionText("");
      setCaptionRange(end);
      setErrorMessage(null);
      setStatusMessage("Caption added. Use Undo to remove it.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not add caption.");
    }
  }

  const handleWordTextChange = (
    segmentId: string,
    wordId: string,
    nextText: string,
  ) => {
    const editKey = `${segmentId}:${wordId}`;
    if (wordSnapshotTakenRef.current !== editKey) {
      wordSnapshotTakenRef.current = editKey;
      history.pushSnapshot((prev) =>
        updateWordInSegments(prev, segmentId, wordId, { text: nextText }),
      );
    } else {
      history.setState((prev) =>
        updateWordInSegments(prev, segmentId, wordId, { text: nextText }),
      );
    }
  };

  const handleCycleEmphasis = (
    segmentId: string,
    wordId: string,
    currentEmphasis: WordEmphasis,
  ) => {
    wordSnapshotTakenRef.current = null;
    history.pushSnapshot((prev) =>
      updateWordInSegments(prev, segmentId, wordId, {
        emphasis: cycleWordEmphasis(currentEmphasis),
      }),
    );
  };

  const handleNudgeSegment = (
    segmentId: string,
    edge: "start" | "end",
    deltaSec: number,
  ) => {
    wordSnapshotTakenRef.current = null;
    history.pushSnapshot((prev) =>
      nudgeSegmentTiming(prev, segmentId, edge, deltaSec),
    );
  };

  const handleSplitSegment = (segmentId: string, wordIndex: number) => {
    wordSnapshotTakenRef.current = null;
    history.pushSnapshot((prev) => splitSegmentAtWord(prev, segmentId, wordIndex));
    setSelectedWordRef(null);
  };

  const handleMergeWithNext = (segmentId: string) => {
    wordSnapshotTakenRef.current = null;
    history.pushSnapshot((prev) => mergeSegmentWithNext(prev, segmentId));
    setSelectedWordRef(null);
  };

  const handleExportSrt = () => {
    if (segments.length === 0) return;
    const srt = serializeSegmentsToSrt(segments);
    triggerTextDownload(
      srt,
      `${getBaseName(videoFile?.name ?? "auto-captions")}.srt`,
      "application/x-subrip;charset=utf-8",
    );
    onRunComplete?.();
    setStatusMessage(`Exported ${segments.length} lines as .srt.`);
  };

  const handleExportVtt = () => {
    if (segments.length === 0) return;
    const vtt = serializeSegmentsToVtt(segments);
    triggerTextDownload(
      vtt,
      `${getBaseName(videoFile?.name ?? "auto-captions")}.vtt`,
      "text/vtt;charset=utf-8",
    );
    onRunComplete?.();
    setStatusMessage(`Exported ${segments.length} lines as .vtt.`);
  };

  const handleExportBurnedVideo = async () => {
    if (!videoFile || isExporting || isTranscribing) return;
    const video = videoRef.current;
    if (video && !video.paused) {
      video.pause();
      setIsPlaying(false);
    }

    const controller = new AbortController();
    exportAbortRef.current = controller;
    setIsExporting(true);
    setErrorMessage(null);
    setExportedResult(null);
    setExportProgress({
      phase: "preparing",
      percent: 1,
      detail: "Starting local video export…",
    });

    try {
      const result = await exportBurnedCaptionVideo({
        sourceBlob: videoFile,
        sourceName: videoFile.name,
        segments,
        style,
        quality: exportQuality,
        format: exportFormat,
        signal: controller.signal,
        onProgress: (info) => setExportProgress(info),
      });

      if (controller.signal.aborted) {
        URL.revokeObjectURL(result.url);
        return;
      }

      setExportedResult(result);
      const anchor = document.createElement("a");
      anchor.href = result.url;
      anchor.download = result.filename;
      anchor.click();
      onRunComplete?.();
      setStatusMessage(
        `Exported ${result.filename} (${result.width}×${result.height} · ${formatBytes(result.bytes)}) with synced audio!`,
      );
    } catch (err) {
      if (isAbortError(err) || controller.signal.aborted) {
        setStatusMessage("Video export cancelled.");
      } else {
        setErrorMessage(
          err instanceof Error ? err.message : "Could not export burned-in video.",
        );
      }
    } finally {
      if (exportAbortRef.current === controller) {
        exportAbortRef.current = null;
      }
      setIsExporting(false);
    }
  };

  const handleCancelExport = () => {
    exportAbortRef.current?.abort();
  };

  // Active playback tracking for transcript highlight
  const activeSegment = findActiveSegment(segments, currentTime);
  const activeWordIndex = activeSegment
    ? findActiveWordState(activeSegment, currentTime).activeWordIndex
    : -1;

  const isPortrait = videoDims.height > videoDims.width;

  return (
    <div className="mx-auto w-full max-w-[1320px] space-y-5 px-5 py-6 lg:px-8">
      {/* Studio Header */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-sage-border bg-sage-bg px-2 py-0.5 font-mono text-[10px] font-medium text-sage">
              <span className="h-1.5 w-1.5 rounded-full bg-sage" />
              100% IN-BROWSER · ZERO WATERMARKS
            </span>
            <span className="font-mono text-[11px] text-ink-subtle">
              WHISPER AI · 5 ANIMATED PRESETS · MP4 / WEBM / SRT / VTT
            </span>
          </div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">
            Auto-Caption Studio
          </h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            Word-level local Whisper transcription, frame-accurate Submagic &amp;
            Hormozi animations, and burned-in MP4 export with synced audio.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={videoInputRef}
            type="file"
            accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) loadLocalVideo(file);
              event.target.value = "";
            }}
          />
          <input
            ref={subtitleInputRef}
            type="file"
            accept=".srt,.vtt,text/vtt,application/x-subrip"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void handleImportSubtitles(file);
              event.target.value = "";
            }}
          />

          <button
            type="button"
            disabled={isExporting || isTranscribing}
            onClick={() => videoInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-[6px] bg-butter px-3.5 py-2 text-[12.5px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover disabled:opacity-50"
          >
            <Film size={14} strokeWidth={2} />
            <span>{videoFile ? "Replace Video" : "Import Video"}</span>
          </button>

          <button
            type="button"
            disabled={isExporting}
            onClick={() => subtitleInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-[6px] border border-hairline bg-surface px-3 py-2 text-[12.5px] font-medium text-ink transition-colors hover:border-hairline-strong hover:bg-surface-hover disabled:opacity-50"
          >
            <Upload size={13} />
            <span>Import SRT / VTT</span>
          </button>

          <button
            type="button"
            disabled={isGeneratingDemo || isExporting || isTranscribing}
            onClick={() => void handleLoadBuiltInDemo()}
            className="inline-flex items-center gap-1.5 rounded-[6px] border border-hairline bg-surface px-3 py-2 text-[12.5px] font-medium text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink disabled:opacity-50"
          >
            {isGeneratingDemo ? (
              <Loader2 size={13} className="animate-spin text-butter" />
            ) : (
              <Sparkles size={13} className="text-butter" />
            )}
            <span>{isGeneratingDemo ? "Building Demo…" : "Load Built-In Demo"}</span>
          </button>
        </div>
      </header>

      {/* Status & Error feedback */}
      {errorMessage && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-[6px] border border-[#FF3B30]/40 bg-[#FF3B30]/10 px-3.5 py-2.5 text-[12.5px] text-[#FF8A80]"
        >
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="font-mono text-[11px] underline hover:text-ink"
          >
            Dismiss
          </button>
        </div>
      )}

      {statusMessage && !errorMessage && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-[6px] border border-sage-border bg-sage-bg px-3.5 py-2 text-[12px] text-sage"
        >
          <Check size={13} className="shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Main 2-Column Studio Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* LEFT COLUMN: Live Preview + Whisper AI + Export */}
        <section className="space-y-4 xl:col-span-6">
          {/* Live Stage Container */}
          <div
            onDragOver={(event) => {
              event.preventDefault();
              setIsDraggingOver(true);
            }}
            onDragLeave={() => setIsDraggingOver(false)}
            onDrop={handleDropOnStage}
            className={`overflow-hidden rounded-[8px] border transition-colors ${
              isDraggingOver
                ? "border-butter bg-surface-elevated"
                : "border-hairline bg-surface"
            }`}
          >
            {/* Stage Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-3.5 py-2 text-[11px]">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    isExporting || isTranscribing
                      ? "animate-pulse bg-butter"
                      : videoUrl
                        ? "bg-sage"
                        : "bg-ink-subtle"
                  }`}
                />
                <span className="truncate font-mono text-ink-muted">
                  {videoFile?.name ?? "Drop MP4, MOV, or WebM (9:16 · 1:1 · 16:9)"}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {videoUrl && (
                  <span className="rounded-[4px] border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-ink-subtle tabular-nums">
                    {aspectLabel(videoDims.width, videoDims.height)} ·{" "}
                    {videoDims.width}×{videoDims.height}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setShowSafeZone((prev) => !prev)}
                  className={`inline-flex items-center gap-1 rounded-[4px] border px-2 py-0.5 font-mono text-[10.5px] transition-colors ${
                    showSafeZone
                      ? "border-sage-border bg-sage-bg text-sage"
                      : "border-hairline bg-canvas text-ink-muted hover:border-hairline-strong hover:text-ink"
                  }`}
                  title="Preview TikTok, Reels & Shorts UI safe zones (preview only)"
                >
                  <ShieldCheck size={11} />
                  <span>Safe-Zone</span>
                </button>
              </div>
            </div>

            {/* Video + Pixel-Matched Canvas Overlay Viewport */}
            <div className="relative flex min-h-[340px] max-h-[540px] w-full items-center justify-center bg-[#090807] p-3">
              {videoUrl ? (
                <div
                  className="relative overflow-hidden rounded-[6px] bg-black shadow-2xl"
                  style={
                    isPortrait
                      ? {
                          height: "min(500px, 60vh)",
                          aspectRatio: `${videoDims.width} / ${videoDims.height}`,
                          maxWidth: "100%",
                        }
                      : {
                          width: "100%",
                          maxHeight: "460px",
                          aspectRatio: `${videoDims.width} / ${videoDims.height}`,
                        }
                  }
                >
                  <video
                    key={videoUrl}
                    ref={videoRef}
                    src={videoUrl}
                    playsInline
                    preload="auto"
                    muted={isMuted}
                    onError={() => setErrorMessage("This video could not be decoded. Try an H.264 MP4 or WebM file.")}
                    onLoadedMetadata={(event) => {
                      const v = event.currentTarget;
                      const w = v.videoWidth || 540;
                      const h = v.videoHeight || 960;
                      setVideoDims({ width: w, height: h });
                      if (Number.isFinite(v.duration) && v.duration > 0) {
                        setDuration(v.duration);
                        if (v.duration < 2) setCaptionEnd(v.duration.toFixed(3));
                      } else if (v.duration === Infinity && videoUrl) {
                        durationProbeAbortRef.current?.abort();
                        const probeController = new AbortController();
                        durationProbeAbortRef.current = probeController;
                        void probeFiniteVideoDuration(videoUrl, probeController.signal).then(
                          (probedDuration) => {
                            if (
                              !probeController.signal.aborted &&
                              probedDuration !== null &&
                              probedDuration > 0
                            ) {
                              setDuration(probedDuration);
                            }
                          },
                        );
                      }
                      drawOverlayAtTime(v.currentTime || 0);
                    }}
                    onDurationChange={(event) => {
                      const d = event.currentTarget.duration;
                      if (Number.isFinite(d) && d > 0) {
                        setDuration(d);
                      }
                    }}
                    onLoadedData={() => {
                      drawOverlayAtTime(videoRef.current?.currentTime ?? 0);
                    }}
                    onSeeked={() => {
                      const t = videoRef.current?.currentTime ?? 0;
                      setCurrentTime(t);
                      drawOverlayAtTime(t);
                    }}
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                    onEnded={() => setIsPlaying(false)}
                    className="h-full w-full object-fill"
                  />
                  <canvas
                    ref={overlayCanvasRef}
                    aria-label="Animated caption preview overlay"
                    className="pointer-events-none absolute inset-0 h-full w-full"
                  />
                </div>
              ) : (
                <div className="bg-dot-grid flex w-full flex-col items-center justify-center rounded-[6px] border border-dashed border-hairline-strong bg-canvas/80 px-6 py-14 text-center">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-hairline bg-surface text-butter">
                    <Film size={22} />
                  </div>
                  <p className="text-[14px] font-semibold text-ink">
                    Drop a vertical, square, or widescreen video here
                  </p>
                  <p className="mt-1 max-w-md text-[12px] text-ink-muted">
                    MP4, MOV, or WebM. Everything stays on your device — transcribe
                    words locally with Whisper or test immediately with our built-in
                    9:16 demo clip.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => videoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-[6px] bg-butter px-3.5 py-2 text-[12px] font-semibold text-butter-ink hover:bg-butter-hover"
                    >
                      <Film size={13} />
                      <span>Choose Local Video</span>
                    </button>
                    <button
                      type="button"
                      disabled={isGeneratingDemo}
                      onClick={() => void handleLoadBuiltInDemo()}
                      className="inline-flex items-center gap-1.5 rounded-[6px] border border-hairline-strong bg-surface px-3.5 py-2 text-[12px] font-medium text-ink hover:bg-surface-hover disabled:opacity-50"
                    >
                      {isGeneratingDemo ? (
                        <Loader2 size={13} className="animate-spin text-butter" />
                      ) : (
                        <Sparkles size={13} className="text-butter" />
                      )}
                      <span>Load Built-In Demo</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Export Overlay Progress Modal */}
              {isExporting && exportProgress && (
                <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]">
                  <div className="w-full max-w-[360px] space-y-3 rounded-[8px] border border-hairline-strong bg-surface p-4 shadow-xl">
                    <div className="flex items-center justify-between text-[12.5px] font-semibold text-ink">
                      <span className="flex items-center gap-2">
                        <Loader2 size={14} className="animate-spin text-butter" />
                        <span>Burning Captions ({exportFormat.toUpperCase()})</span>
                      </span>
                      <span className="font-mono text-butter tabular-nums">
                        {exportProgress.percent}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-canvas">
                      <div
                        className="h-full bg-butter transition-all duration-150"
                        style={{ width: `${Math.max(2, exportProgress.percent)}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono text-[11px] text-ink-muted">
                        {exportProgress.detail}
                      </span>
                      <button
                        type="button"
                        onClick={handleCancelExport}
                        className="inline-flex shrink-0 items-center gap-1 rounded-[5px] border border-hairline-strong bg-canvas px-2.5 py-1 text-[11px] font-medium text-ink-muted hover:text-ink"
                      >
                        <Square size={10} />
                        <span>Cancel</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Playback & Scrubber Controls */}
            <div className="space-y-2.5 border-t border-hairline bg-surface p-3.5">
              {/* Segment timeline visual indicators */}
              <div className="relative h-2 w-full overflow-hidden rounded-full bg-canvas">
                {duration > 0 &&
                  segments.map((seg) => {
                    const leftPct = Math.min(100, (seg.start / duration) * 100);
                    const widthPct = Math.max(
                      0.8,
                      Math.min(100 - leftPct, ((seg.end - seg.start) / duration) * 100),
                    );
                    const isSegActive = activeSegment?.id === seg.id;
                    return (
                      <div
                        key={seg.id}
                        className={`absolute inset-y-0 rounded-full transition-colors ${
                          isSegActive ? "bg-butter" : "bg-ink-subtle/45"
                        }`}
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      />
                    );
                  })}
              </div>

              <input
                type="range"
                min={0}
                max={Math.max(0.1, duration)}
                step={0.02}
                value={Math.min(currentTime, Math.max(0.1, duration))}
                disabled={!videoUrl || isExporting}
                onChange={(event) => handleSeek(Number(event.target.value))}
                aria-label="Scrub video timeline"
                className="w-full cursor-pointer"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!videoUrl || isExporting}
                    onClick={() => void handleTogglePlay()}
                    aria-label={isPlaying ? "Pause video" : "Play video"}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] bg-butter text-butter-ink transition-colors hover:bg-butter-hover disabled:opacity-45"
                  >
                    {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                  </button>

                  <button
                    type="button"
                    disabled={!videoUrl || isExporting}
                    onClick={() => handleSeek(currentTime - 1)}
                    className="inline-flex h-8 items-center gap-1 rounded-[6px] border border-hairline bg-canvas px-2 font-mono text-[11px] text-ink-muted hover:border-hairline-strong hover:text-ink disabled:opacity-45"
                    title="Back 1 second"
                  >
                    <StepBack size={12} />
                    <span>1s</span>
                  </button>

                  <button
                    type="button"
                    disabled={!videoUrl || isExporting}
                    onClick={() => handleSeek(currentTime + 1)}
                    className="inline-flex h-8 items-center gap-1 rounded-[6px] border border-hairline bg-canvas px-2 font-mono text-[11px] text-ink-muted hover:border-hairline-strong hover:text-ink disabled:opacity-45"
                    title="Forward 1 second"
                  >
                    <span>1s</span>
                    <StepForward size={12} />
                  </button>

                  <button
                    type="button"
                    disabled={!videoUrl || isExporting}
                    onClick={() => setIsMuted((m) => !m)}
                    aria-label={isMuted ? "Unmute" : "Mute"}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-hairline bg-canvas text-ink-muted hover:border-hairline-strong hover:text-ink disabled:opacity-45"
                  >
                    {isMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
                  </button>

                  <span className="ml-1 font-mono text-[12px] tabular-nums text-ink">
                    {formatCompactTimestamp(currentTime)}
                    <span className="text-ink-subtle">
                      {" "}
                      / {formatCompactTimestamp(duration)}
                    </span>
                  </span>
                </div>

                <span className="hidden font-mono text-[10.5px] text-ink-subtle sm:inline">
                  <kbd className="kbd-chip rounded px-1">Space</kbd> play ·{" "}
                  <kbd className="kbd-chip rounded px-1">⌘Z</kbd> undo
                </span>
              </div>
            </div>
          </div>

          {/* Local Whisper AI Transcription Card */}
          <div className="space-y-3 rounded-[8px] border border-hairline bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Mic size={15} className="text-butter" />
                <div>
                  <h2 className="text-[13px] font-semibold text-ink">
                    Auto-Transcribe Locally (Whisper AI)
                  </h2>
                  <p className="text-[11.5px] text-ink-muted">
                    Word-level timestamps via local Whisper WASM — cached locally in
                    your browser.
                  </p>
                </div>
              </div>

              <div className="inline-flex rounded-[6px] border border-hairline bg-canvas p-0.5 text-[11px]">
                <button
                  type="button"
                  disabled={isTranscribing}
                  onClick={() => setWhisperModel("Xenova/whisper-tiny.en")}
                  className={`rounded-[4px] px-2.5 py-1 font-medium transition-colors ${
                    whisperModel === "Xenova/whisper-tiny.en"
                      ? "bg-surface-elevated text-ink"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  Tiny · Fast
                </button>
                <button
                  type="button"
                  disabled={isTranscribing}
                  onClick={() => setWhisperModel("Xenova/whisper-base.en")}
                  className={`rounded-[4px] px-2.5 py-1 font-medium transition-colors ${
                    whisperModel === "Xenova/whisper-base.en"
                      ? "bg-surface-elevated text-ink"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  Base · Accurate
                </button>
              </div>
            </div>

            {isTranscribing && whisperProgress ? (
              <div className="space-y-2 rounded-[6px] border border-hairline-strong bg-canvas p-3">
                <div className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="flex items-center gap-2 font-medium text-ink">
                    <Loader2 size={13} className="animate-spin text-butter" />
                    <span>{whisperProgress.message ?? "Transcribing…"}</span>
                  </span>
                  <div className="flex items-center gap-2">
                    {typeof whisperProgress.progress === "number" && (
                      <span className="font-mono text-[11px] text-butter tabular-nums">
                        {Math.round(whisperProgress.progress)}%
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={handleCancelWhisper}
                      className="inline-flex items-center gap-1 rounded-[4px] border border-hairline-strong bg-surface px-2 py-0.5 text-[11px] text-ink-muted hover:text-ink"
                    >
                      <Square size={10} />
                      <span>Cancel</span>
                    </button>
                  </div>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface">
                  <div
                    className="h-full bg-butter transition-[width] duration-200"
                    style={{
                      width: `${Math.max(
                        4,
                        Math.min(100, whisperProgress.progress ?? 0),
                      )}%`,
                    }}
                  />
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!videoFile || isExporting}
                  onClick={() => void handleTranscribeWhisper()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[6px] bg-butter px-3.5 py-2 text-[12.5px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover disabled:opacity-45"
                >
                  <Wand2 size={14} />
                  <span>
                    {segments.length > 0
                      ? "Re-Transcribe Video Locally"
                      : "Auto-Transcribe Video Locally"}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Export Burned-In Video + Subtitles Card */}
          <div className="space-y-3 rounded-[8px] border border-hairline bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[13px] font-semibold text-ink">
                  Export Burned-In Video &amp; Subtitles
                </h2>
                <p className="text-[11.5px] text-ink-muted">
                  Frame-accurate animated captions with synced original audio — zero
                  watermarks.
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                <div className="inline-flex rounded-[6px] border border-hairline bg-canvas p-0.5 text-[11px]">
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={() => setExportQuality("1080p")}
                    className={`rounded-[4px] px-2 py-1 font-mono transition-colors ${
                      exportQuality === "1080p"
                        ? "bg-surface-elevated text-ink"
                        : "text-ink-muted hover:text-ink"
                    }`}
                  >
                    1080p
                  </button>
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={() => setExportQuality("720p")}
                    className={`rounded-[4px] px-2 py-1 font-mono transition-colors ${
                      exportQuality === "720p"
                        ? "bg-surface-elevated text-ink"
                        : "text-ink-muted hover:text-ink"
                    }`}
                  >
                    720p Fast
                  </button>
                </div>

                <div className="inline-flex rounded-[6px] border border-hairline bg-canvas p-0.5 text-[11px]">
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={() => setExportFormat("mp4")}
                    className={`rounded-[4px] px-2 py-1 font-mono transition-colors ${
                      exportFormat === "mp4"
                        ? "bg-surface-elevated text-ink"
                        : "text-ink-muted hover:text-ink"
                    }`}
                  >
                    MP4
                  </button>
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={() => setExportFormat("webm")}
                    className={`rounded-[4px] px-2 py-1 font-mono transition-colors ${
                      exportFormat === "webm"
                        ? "bg-surface-elevated text-ink"
                        : "text-ink-muted hover:text-ink"
                    }`}
                  >
                    WebM
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!videoFile || isExporting || isTranscribing}
                onClick={() => void handleExportBurnedVideo()}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[6px] bg-butter px-4 py-2.5 text-[12.5px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover disabled:opacity-45"
              >
                <Download size={14} />
                <span>
                  Export Burned {exportFormat.toUpperCase()} ({exportQuality})
                </span>
              </button>

              <button
                type="button"
                disabled={segments.length === 0}
                onClick={handleExportSrt}
                className="inline-flex items-center gap-1.5 rounded-[6px] border border-hairline-strong bg-canvas px-3 py-2.5 text-[12px] font-medium text-ink transition-colors hover:bg-surface-hover disabled:opacity-45"
              >
                <FileText size={13} />
                <span>.SRT</span>
              </button>

              <button
                type="button"
                disabled={segments.length === 0}
                onClick={handleExportVtt}
                className="inline-flex items-center gap-1.5 rounded-[6px] border border-hairline-strong bg-canvas px-3 py-2.5 text-[12px] font-medium text-ink transition-colors hover:bg-surface-hover disabled:opacity-45"
              >
                <FileText size={13} />
                <span>.VTT</span>
              </button>
            </div>

            {exportedResult && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-sage-border bg-sage-bg px-3 py-2 text-[11.5px] text-sage">
                <span className="truncate font-mono">
                  {exportedResult.filename} · {exportedResult.width}×
                  {exportedResult.height} · {formatBytes(exportedResult.bytes)}
                </span>
                <a
                  href={exportedResult.url}
                  download={exportedResult.filename}
                  className="inline-flex shrink-0 items-center gap-1 font-semibold underline hover:text-ink"
                >
                  <Download size={12} />
                  <span>Download</span>
                </a>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT COLUMN: Focused Transcript & Style Studio */}
        <section className="flex flex-col rounded-[8px] border border-hairline bg-surface xl:col-span-6">
          {/* Top Tabs + Undo / Redo */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-4 py-3">
            <div className="inline-flex rounded-[6px] border border-hairline bg-canvas p-0.5">
              <button
                type="button"
                onClick={() => setActiveTab("transcript")}
                className={`inline-flex items-center gap-1.5 rounded-[5px] px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                  activeTab === "transcript"
                    ? "bg-surface-elevated text-ink"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                <Type size={13} />
                <span>Transcript &amp; Timing</span>
                <span className="rounded bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-ink-subtle tabular-nums">
                  {segments.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("style")}
                className={`inline-flex items-center gap-1.5 rounded-[5px] px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                  activeTab === "style"
                    ? "bg-surface-elevated text-ink"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                <Palette size={13} />
                <span>Caption Style</span>
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={!history.canUndo}
                onClick={() => {
                  wordSnapshotTakenRef.current = null;
                  history.undo();
                }}
                title="Undo (Cmd/Ctrl+Z)"
                aria-label="Undo"
                className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-hairline bg-canvas text-ink-muted hover:border-hairline-strong hover:text-ink disabled:opacity-35"
              >
                <Undo2 size={14} />
              </button>
              <button
                type="button"
                disabled={!history.canRedo}
                onClick={() => {
                  wordSnapshotTakenRef.current = null;
                  history.redo();
                }}
                title="Redo (Cmd/Ctrl+Shift+Z)"
                aria-label="Redo"
                className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-hairline bg-canvas text-ink-muted hover:border-hairline-strong hover:text-ink disabled:opacity-35"
              >
                <Redo2 size={14} />
              </button>
            </div>
          </div>

          {/* TAB 1: Fast Word & Timing Editor */}
          {activeTab === "transcript" && (
            <div className="flex flex-1 flex-col p-4">
              {/* Quick bar: word stats + Max Words/Line right where editors need it */}
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-hairline bg-canvas px-3 py-2 text-[11.5px]">
                <span className="text-ink-muted">
                  <strong className="font-mono text-ink tabular-nums">
                    {totalWordCount}
                  </strong>{" "}
                  words ·{" "}
                  <strong className="font-mono text-ink tabular-nums">
                    {segments.length}
                  </strong>{" "}
                  lines · Click any word to seek &amp; edit
                </span>

                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-ink-subtle">Words/line:</span>
                  <div className="inline-flex rounded-[5px] border border-hairline bg-surface p-0.5">
                    {[2, 3, 4, 5].map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => handleChangeMaxWordsPerLine(count)}
                        className={`h-6 w-6 rounded-[4px] font-mono text-[11px] font-semibold transition-colors ${
                          style.maxWordsPerLine === count
                            ? "bg-butter text-butter-ink"
                            : "text-ink-muted hover:text-ink"
                        }`}
                      >
                        {count}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <form className="mb-3 space-y-2 rounded-lg border border-hairline bg-canvas p-3 text-xs"
                onSubmit={(event) => { event.preventDefault(); addCaption(); }}>
                <label className="block font-medium text-ink" htmlFor="manual-caption">Add a timed caption</label>
                <input id="manual-caption" required aria-label="Caption text" placeholder="Type a caption…" value={captionText}
                  className="w-full rounded border border-hairline bg-surface px-2 py-2"
                  onChange={(event) => setCaptionText(event.target.value)} />
                <div className="flex flex-wrap items-end gap-2">
                  <label>Start (s)
                    <input required type="number" min="0" step="0.001" value={captionStart}
                      className="mt-1 block w-24 rounded border border-hairline bg-surface p-1.5 font-mono"
                      onChange={(event) => setCaptionStart(event.target.value)} />
                  </label>
                  <label>End (s)
                    <input required type="number" min="0" step="0.001" value={captionEnd}
                      className="mt-1 block w-24 rounded border border-hairline bg-surface p-1.5 font-mono"
                      onChange={(event) => setCaptionEnd(event.target.value)} />
                  </label>
                  {videoUrl && <button type="button" className="rounded border border-hairline px-2 py-1.5"
                    onClick={() => setCaptionRange(videoRef.current?.currentTime ?? currentTime)}>Use playhead</button>}
                  <button disabled={!captionText.trim() || isTranscribing || isExporting}
                    className="rounded bg-butter px-3 py-1.5 font-semibold text-butter-ink disabled:opacity-50">Add caption</button>
                </div>
              </form>
              {segments.length > 0 && (
                <form className="mb-3 flex flex-wrap items-center gap-2 text-xs"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const offset = Number(new FormData(event.currentTarget).get("offset"));
                    try {
                      history.pushSnapshot(shiftCaptions(segments, offset, duration));
                      wordSnapshotTakenRef.current = null;
                      setErrorMessage(null);
                      setStatusMessage(`Moved all captions by ${offset} seconds.`);
                    } catch (error) {
                      setErrorMessage(error instanceof Error ? error.message : "Could not adjust sync.");
                    }
                  }}>
                  <label className="flex items-center gap-2">Sync offset (s)
                    <input name="offset" required type="number" step="0.001" placeholder="±0.5"
                      className="w-24 rounded border border-hairline bg-canvas p-1.5 font-mono" />
                  </label>
                  <button disabled={isTranscribing || isExporting}
                    className="rounded border border-hairline-strong px-2 py-1.5">Shift all captions</button>
                  <span className="text-ink-muted">Negative moves earlier</span>
                </form>
              )}
              {segments.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center rounded-[6px] border border-dashed border-hairline-strong bg-canvas/50 px-6 py-12 text-center">
                  <p className="text-[13.5px] font-semibold text-ink">
                    No timed captions yet
                  </p>
                  <p className="mt-1 max-w-sm text-[12px] text-ink-muted">
                    {videoFile
                      ? "Run Auto-Transcribe locally with Whisper, or import an existing .srt / .vtt file."
                      : "Import a video or load the built-in 9:16 demo clip to start editing word-level captions."}
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    {videoFile ? (
                      <button
                        type="button"
                        disabled={isTranscribing}
                        onClick={() => void handleTranscribeWhisper()}
                        className="inline-flex items-center gap-1.5 rounded-[6px] bg-butter px-3.5 py-2 text-[12px] font-semibold text-butter-ink hover:bg-butter-hover disabled:opacity-45"
                      >
                        <Wand2 size={13} />
                        <span>Auto-Transcribe Locally</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isGeneratingDemo}
                        onClick={() => void handleLoadBuiltInDemo()}
                        className="inline-flex items-center gap-1.5 rounded-[6px] bg-butter px-3.5 py-2 text-[12px] font-semibold text-butter-ink hover:bg-butter-hover disabled:opacity-45"
                      >
                        <Sparkles size={13} />
                        <span>Load Built-In Demo</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => subtitleInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-[6px] border border-hairline-strong bg-surface px-3 py-2 text-[12px] font-medium text-ink hover:bg-surface-hover"
                    >
                      <Upload size={13} />
                      <span>Import SRT / VTT</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="max-h-[640px] space-y-2.5 overflow-y-auto pr-1">
                  {segments.map((segment, segIdx) => {
                    const isSegActive = activeSegment?.id === segment.id;
                    const selectedWord =
                      selectedWordRef?.segmentId === segment.id
                        ? segment.words.find((w) => w.id === selectedWordRef.wordId)
                        : null;
                    const selectedWordIndex = selectedWord
                      ? segment.words.findIndex((w) => w.id === selectedWord.id)
                      : -1;

                    return (
                      <div
                        key={segment.id}
                        className={`rounded-[7px] border p-3 transition-colors ${
                          isSegActive
                            ? "border-butter/70 bg-surface-elevated"
                            : "border-hairline bg-canvas/70 hover:border-hairline-strong"
                        }`}
                      >
                        {/* Segment Header: Index + Start/End Nudge (±0.05s) */}
                        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleSeek(segment.start)}
                              className={`inline-flex items-center gap-1 rounded-[4px] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold ${
                                isSegActive
                                  ? "bg-butter text-butter-ink"
                                  : "bg-surface text-ink-muted hover:text-ink"
                              }`}
                              title="Jump to start of caption line"
                            >
                              <Play size={9} />
                              <span>#{segIdx + 1}</span>
                            </button>

                            {/* Start timing nudge */}
                            <div className="inline-flex items-center rounded-[4px] border border-hairline bg-surface">
                              <button
                                type="button"
                                onClick={() =>
                                  handleNudgeSegment(segment.id, "start", -0.05)
                                }
                                title="Start −0.05s"
                                aria-label={`Nudge segment ${segIdx + 1} start earlier by 0.05 seconds`}
                                className="px-1 py-0.5 text-ink-muted hover:text-ink"
                              >
                                <ChevronLeft size={12} />
                              </button>
                              <span className="px-1 font-mono text-[10.5px] tabular-nums text-ink-muted">
                                {formatCompactTimestamp(segment.start)}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleNudgeSegment(segment.id, "start", 0.05)
                                }
                                title="Start +0.05s"
                                aria-label={`Nudge segment ${segIdx + 1} start later by 0.05 seconds`}
                                className="px-1 py-0.5 text-ink-muted hover:text-ink"
                              >
                                <ChevronRight size={12} />
                              </button>
                            </div>

                            <span className="text-ink-subtle">→</span>

                            {/* End timing nudge */}
                            <div className="inline-flex items-center rounded-[4px] border border-hairline bg-surface">
                              <button
                                type="button"
                                onClick={() =>
                                  handleNudgeSegment(segment.id, "end", -0.05)
                                }
                                title="End −0.05s"
                                aria-label={`Nudge segment ${segIdx + 1} end earlier by 0.05 seconds`}
                                className="px-1 py-0.5 text-ink-muted hover:text-ink"
                              >
                                <ChevronLeft size={12} />
                              </button>
                              <span className="px-1 font-mono text-[10.5px] tabular-nums text-ink-muted">
                                {formatCompactTimestamp(segment.end)}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleNudgeSegment(segment.id, "end", 0.05)
                                }
                                title="End +0.05s"
                                aria-label={`Nudge segment ${segIdx + 1} end later by 0.05 seconds`}
                                className="px-1 py-0.5 text-ink-muted hover:text-ink"
                              >
                                <ChevronRight size={12} />
                              </button>
                            </div>
                          </div>

                          <button type="button" aria-label={`Delete caption ${segIdx + 1}`}
                            className="rounded border border-hairline px-2 py-1 text-ink-muted hover:text-ink"
                            onClick={() => {
                              history.pushSnapshot(segments.filter((line) => line.id !== segment.id));
                              setSelectedWordRef(null);
                              wordSnapshotTakenRef.current = null;
                              setCaptionStart(String(segment.start));
                              setCaptionEnd(String(segment.end));
                            }}>Delete</button>
                          {segIdx < segments.length - 1 && (
                            <button
                              type="button"
                              onClick={() => handleMergeWithNext(segment.id)}
                              className="inline-flex items-center gap-1 rounded-[4px] border border-hairline bg-surface px-2 py-0.5 text-[10.5px] text-ink-muted hover:border-hairline-strong hover:text-ink"
                              title="Merge with next caption line"
                            >
                              <Merge size={11} />
                              <span>Merge Next</span>
                            </button>
                          )}
                        </div>

                        {/* Interactive Word Chips */}
                        <div className="flex flex-wrap gap-1.5">
                          {segment.words.map((word, wordIdx) => {
                            const isWordPlaying =
                              isSegActive && activeWordIndex === wordIdx;
                            const isSelected =
                              selectedWordRef?.segmentId === segment.id &&
                              selectedWordRef?.wordId === word.id;

                            return (
                              <button
                                key={word.id}
                                type="button"
                                onClick={() => {
                                  wordSnapshotTakenRef.current = null;
                                  setSelectedWordRef({
                                    segmentId: segment.id,
                                    wordId: word.id,
                                  });
                                  handleSeek(word.start + 0.01);
                                }}
                                className={`inline-flex items-center gap-1.5 rounded-[5px] border px-2.5 py-1 text-[13px] font-semibold transition-all ${emphasisBadgeClasses(
                                  word.emphasis,
                                )} ${
                                  isSelected
                                    ? "ring-2 ring-butter"
                                    : isWordPlaying
                                      ? "border-butter bg-butter/15 text-ink"
                                      : "hover:border-hairline-strong"
                                }`}
                              >
                                <span>{word.text}</span>
                                {word.emphasis !== "none" && (
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      word.emphasis === "alert"
                                        ? "bg-[#FF3B30]"
                                        : "bg-sage"
                                    }`}
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>

                        {/* Selected Word Inline Editor Bar */}
                        {selectedWord && (
                          <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-[6px] border border-hairline-strong bg-surface p-2">
                            <input
                              type="text"
                              value={selectedWord.text}
                              aria-label="Edit selected word text"
                              onChange={(event) =>
                                handleWordTextChange(
                                  segment.id,
                                  selectedWord.id,
                                  event.target.value,
                                )
                              }
                              onBlur={() => {
                                wordSnapshotTakenRef.current = null;
                              }}
                              className="min-w-[110px] flex-1 rounded-[5px] border border-hairline-strong bg-canvas px-2.5 py-1 text-[12.5px] font-medium text-ink focus:border-butter focus:outline-none"
                            />

                            <button
                              type="button"
                              onClick={() =>
                                handleCycleEmphasis(
                                  segment.id,
                                  selectedWord.id,
                                  selectedWord.emphasis,
                                )
                              }
                              className={`inline-flex items-center gap-1.5 rounded-[5px] border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${emphasisBadgeClasses(
                                selectedWord.emphasis,
                              )}`}
                              title="Cycle emphasis: Normal → Accent → Alert"
                            >
                              <Sparkles size={11} />
                              <span>{emphasisLabel(selectedWord.emphasis)}</span>
                            </button>

                            {selectedWordIndex > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleSplitSegment(segment.id, selectedWordIndex)
                                }
                                className="inline-flex items-center gap-1 rounded-[5px] border border-hairline bg-canvas px-2.5 py-1 text-[11.5px] font-medium text-ink-muted hover:border-hairline-strong hover:text-ink"
                                title="Split into a new caption line starting at this word"
                              >
                                <Scissors size={11} />
                                <span>Split Here</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Presets & Clean Style Controls */}
          {activeTab === "style" && (
            <div className="space-y-5 p-4">
              {/* 5 Animated Caption Presets */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-[12.5px] font-semibold text-ink">
                    Animated Caption Presets
                  </h2>
                  <span className="font-mono text-[10.5px] text-ink-subtle">
                    FRAME-ACCURATE CANVAS 2D
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {CAPTION_PRESETS.map((preset) => {
                    const isSelected = style.preset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectPreset(preset.id)}
                        className={`flex flex-col items-start rounded-[7px] border p-3 text-left transition-all ${
                          isSelected
                            ? "border-butter bg-surface-elevated ring-1 ring-butter/40"
                            : "border-hairline bg-canvas/70 hover:border-hairline-strong"
                        }`}
                      >
                        <div className="mb-2 flex w-full items-center justify-between">
                          <span className="text-[12.5px] font-semibold text-ink">
                            {preset.name}
                          </span>
                          {/* Mini visual specimen swatch */}
                          <span
                            className="rounded px-1.5 py-0.5 text-[10px] font-black tracking-tight"
                            style={{
                              backgroundColor:
                                preset.id === "submagic-pill"
                                  ? preset.defaults.activeColor
                                  : preset.id === "apple-glass"
                                    ? "rgba(255,255,255,0.12)"
                                    : "#110F0E",
                              color:
                                preset.id === "submagic-pill"
                                  ? "#FFFFFF"
                                  : preset.defaults.activeColor,
                              textTransform: preset.defaults.uppercase
                                ? "uppercase"
                                : "none",
                            }}
                          >
                            {preset.id === "hormozi-bold"
                              ? "VIRAL"
                              : preset.id === "submagic-pill"
                                ? "Word"
                                : preset.id === "mrbeast-impact"
                                  ? "POP!"
                                  : preset.id === "karaoke-sweep"
                                    ? "Sweep"
                                    : "Glass"}
                          </span>
                        </div>
                        <p className="text-[11px] leading-snug text-ink-muted">
                          {preset.tagline}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Layout & Chunking Controls */}
              <div className="grid grid-cols-1 gap-4 rounded-[7px] border border-hairline bg-canvas/70 p-3.5 sm:grid-cols-2">
                {/* Position Y% */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-medium text-ink">Vertical Position</span>
                    <span className="font-mono text-[11px] text-butter tabular-nums">
                      {style.positionY}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={12}
                    max={90}
                    step={1}
                    value={style.positionY}
                    aria-label="Caption vertical position percentage"
                    onChange={(event) =>
                      setStyle((prev) => ({
                        ...prev,
                        positionY: Number(event.target.value),
                      }))
                    }
                    className="w-full cursor-pointer"
                  />
                  <div className="flex flex-wrap gap-1">
                    {[
                      { label: "Top", val: 20 },
                      { label: "Center", val: 50 },
                      { label: "Safe 74%", val: 74 },
                      { label: "Lower", val: 84 },
                    ].map((snap) => (
                      <button
                        key={snap.label}
                        type="button"
                        onClick={() =>
                          setStyle((prev) => ({ ...prev, positionY: snap.val }))
                        }
                        className="rounded-[4px] border border-hairline bg-surface px-2 py-0.5 font-mono text-[10px] text-ink-muted hover:border-hairline-strong hover:text-ink"
                      >
                        {snap.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Font Size */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-medium text-ink">Font Size</span>
                    <span className="font-mono text-[11px] text-butter tabular-nums">
                      {style.fontSize}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={28}
                    max={88}
                    step={2}
                    value={style.fontSize}
                    aria-label="Caption font size"
                    onChange={(event) =>
                      setStyle((prev) => ({
                        ...prev,
                        fontSize: Number(event.target.value),
                      }))
                    }
                    className="w-full cursor-pointer"
                  />
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11.5px] font-medium text-ink">
                      Uppercase
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={style.uppercase}
                      onClick={() =>
                        setStyle((prev) => ({
                          ...prev,
                          uppercase: !prev.uppercase,
                        }))
                      }
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[10.5px] font-semibold transition-colors ${
                        style.uppercase
                          ? "border-butter bg-butter text-butter-ink"
                          : "border-hairline bg-surface text-ink-muted"
                      }`}
                    >
                      {style.uppercase ? "ALL CAPS" : "Mixed Case"}
                    </button>
                  </div>
                </div>

                {/* Max Words / Line */}
                <div className="space-y-1.5 sm:col-span-2">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-medium text-ink">
                      Max Words Per Line
                    </span>
                    <span className="text-[11px] text-ink-muted">
                      Re-chunks immediately without re-transcribing
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[2, 3, 4, 5].map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => handleChangeMaxWordsPerLine(count)}
                        className={`rounded-[5px] border py-1.5 font-mono text-[12px] font-semibold transition-colors ${
                          style.maxWordsPerLine === count
                            ? "border-butter bg-butter text-butter-ink"
                            : "border-hairline bg-surface text-ink-muted hover:border-hairline-strong hover:text-ink"
                        }`}
                      >
                        {count} words
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Color Swatches */}
              <div className="grid grid-cols-1 gap-3 rounded-[7px] border border-hairline bg-canvas/70 p-3.5 sm:grid-cols-2">
                {(
                  [
                    {
                      label: "Primary Text",
                      key: "primaryColor" as const,
                      swatches: PRIMARY_SWATCHES,
                    },
                    {
                      label: "Active Word / Pill",
                      key: "activeColor" as const,
                      swatches: ACTIVE_SWATCHES,
                    },
                    {
                      label: "Accent Emphasis",
                      key: "accentColor" as const,
                      swatches: ACCENT_SWATCHES,
                    },
                    {
                      label: "Stroke / Outline",
                      key: "strokeColor" as const,
                      swatches: STROKE_SWATCHES,
                    },
                  ] as const
                ).map((item) => (
                  <div key={item.key} className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11.5px]">
                      <span className="font-medium text-ink">{item.label}</span>
                      <span className="font-mono text-[10.5px] uppercase text-ink-subtle">
                        {style[item.key]}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {item.swatches.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() =>
                            setStyle((prev) => ({ ...prev, [item.key]: hex }))
                          }
                          aria-label={`Set ${item.label} to ${hex}`}
                          className={`h-6 w-6 rounded-[5px] border transition-transform hover:scale-105 ${
                            style[item.key].toLowerCase() === hex.toLowerCase()
                              ? "border-butter ring-2 ring-butter/50"
                              : "border-hairline-strong"
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                      <input
                        type="color"
                        value={style[item.key]}
                        aria-label={`Custom ${item.label} color`}
                        onChange={(event) =>
                          setStyle((prev) => ({
                            ...prev,
                            [item.key]: event.target.value,
                          }))
                        }
                        className="h-6 w-7 cursor-pointer rounded border border-hairline bg-transparent p-0"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
