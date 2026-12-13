"use client";

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type MouseEvent,
} from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  FileAudio,
  FileText,
  Film,
  Loader2,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  Scissors,
  Sparkles,
  Subtitles,
  Undo2,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import {
  baseName,
  BREATH_SEC,
  buildCleanTranscript,
  buildRemappedSubtitles,
  buildTokens,
  commitHistory,
  compileKeepRanges,
  countCuts,
  countFillers,
  countLongSilences,
  correctTranscriptWord,
  createHistory,
  DEFAULT_EDL_FPS,
  DEFAULT_FILLER_PHRASES,
  DEFAULT_SILENCE_THRESHOLD_SEC,
  detectMediaKind,
  EDL_FPS_OPTIONS,
  findActiveTokenIndex,
  formatClock,
  formatCmx3600Edl,
  insertSilenceTokens,
  mapSourceToEdited,
  parseCustomFillers,
  redoHistory,
  removeAllFillers,
  resolvePlaybackSkip,
  restoreAllCuts,
  selectRange,
  setTokensDeleted,
  shortenSilences,
  SILENCE_THRESHOLD_OPTIONS,
  tagFillers,
  toggleTokensDeleted,
  undoHistory,
  type AudioExportFormat,
  type EditHistory,
  type MediaKind,
  type TranscriptToken,
} from "@/lib/text-video-editor";
import {
  analyzeMediaWaveform,
  isWhisperAbortError,
  transcribeMediaLocally,
  type WhisperModelId,
  type WhisperProgress,
} from "@/lib/text-video-editor/whisper";
import {
  describeFfmpegExportError,
  exportStitchedMedia,
  isAbortError,
  type CutExportProgress,
} from "@/lib/text-video-editor/exporter";
import { parseSubtitleToWords } from "@/lib/auto-caption-studio";
import { generateBuiltInDemoClip } from "@/lib/text-video-editor/demo-clip";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

interface LoadedMedia {
  file: File;
  url: string;
  name: string;
  kind: MediaKind;
  isDemo: boolean;
}

interface ExportArtifact {
  url: string;
  filename: string;
  bytes: number;
  mimeType: string;
}

const panel = "min-w-0 rounded-2xl border border-hairline bg-surface p-4 sm:p-5";
const field =
  "min-w-0 rounded-lg border border-hairline-strong bg-canvas px-3 py-1.5 text-xs text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-butter";
const button =
  "inline-flex min-h-8 items-center justify-center gap-1.5 rounded-lg border border-hairline-strong px-2.5 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:cursor-not-allowed disabled:opacity-45";
const primary =
  "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg bg-butter px-3.5 py-2 text-xs font-semibold text-butter-ink transition-colors hover:bg-butter-hover focus-visible:outline-2 focus-visible:outline-butter disabled:cursor-not-allowed disabled:opacity-45";

const PLAYBACK_RATES = [1, 1.25, 1.5, 2] as const;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function triggerDownloadUrl(url: string, filename: string): void {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
}

function downloadTextFile(content: string, filename: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  triggerDownloadUrl(url, filename);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function TextVideoEditorToolView({
  incomingPayload,
  onRunComplete,
}: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}) {
  const [media, setMedia] = useState<LoadedMedia | null>(null);
  const [duration, setDuration] = useState(0);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  // Transcript edit history
  const [history, setHistory] = useState<EditHistory<TranscriptToken[]>>(() =>
    createHistory([]),
  );
  const tokens = history.present;
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [anchorId, setAnchorId] = useState<string | null>(null);

  // Detection controls
  const [modelId, setModelId] = useState<WhisperModelId>("Xenova/whisper-tiny.en");
  const [silenceThreshold, setSilenceThreshold] = useState<number>(
    DEFAULT_SILENCE_THRESHOLD_SEC,
  );
  const [customFillersInput, setCustomFillersInput] = useState("");
  const [showCustomFillers, setShowCustomFillers] = useState(false);

  // Transcription / Demo / Export async states
  const [transcribing, setTranscribing] = useState(false);
  const [transcribeProgress, setTranscribeProgress] =
    useState<WhisperProgress | null>(null);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<CutExportProgress | null>(
    null,
  );
  const [exportArtifact, setExportArtifact] = useState<ExportArtifact | null>(
    null,
  );
  const [audioExportFormat, setAudioExportFormat] =
    useState<AudioExportFormat>("wav");
  const [edlFps, setEdlFps] = useState<number>(DEFAULT_EDL_FPS);

  // Playback state
  const [previewEdited, setPreviewEdited] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);

  // Feedback banners
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  // Refs
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const pickerRef = useRef<HTMLInputElement>(null);
  const cutBarRef = useRef<HTMLDivElement>(null);
  const transcriptBoxRef = useRef<HTMLDivElement>(null);
  const activeTokenElRef = useRef<HTMLButtonElement | null>(null);

  const transcribeAbortRef = useRef<AbortController | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  const waveformAbortRef = useRef<AbortController | null>(null);
  const mediaUrlRef = useRef<string | null>(null);
  const exportUrlRef = useRef<string | null>(null);

  const getMediaElement = useCallback((): HTMLMediaElement | null => {
    return media?.kind === "audio" ? audioRef.current : videoRef.current;
  }, [media?.kind]);

  // Derived filler phrases
  const allFillerPhrases = useMemo(() => {
    const custom = parseCustomFillers(customFillersInput);
    return custom.length > 0
      ? [...DEFAULT_FILLER_PHRASES, ...custom]
      : DEFAULT_FILLER_PHRASES;
  }, [customFillersInput]);

  // Compiled keep/cut timeline
  const compiled = useMemo(
    () => compileKeepRanges(tokens, duration),
    [tokens, duration],
  );

  // Live counts
  const keptFillersCount = useMemo(() => countFillers(tokens, true), [tokens]);
  const totalFillersCount = useMemo(() => countFillers(tokens, false), [tokens]);
  const longSilencesCount = useMemo(
    () => countLongSilences(tokens, silenceThreshold, BREATH_SEC),
    [tokens, silenceThreshold],
  );
  const cutTokensCount = useMemo(() => countCuts(tokens), [tokens]);
  const wordCount = useMemo(
    () => tokens.filter((t) => t.kind === "word" && !t.deleted).length,
    [tokens],
  );
  const activeTokenIndex = useMemo(
    () => findActiveTokenIndex(tokens, currentTime),
    [tokens, currentTime],
  );
  const editedCurrentTime = useMemo(
    () => mapSourceToEdited(currentTime, compiled.keep),
    [currentTime, compiled.keep],
  );

  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;

  // Keep refs of object URLs synced & revoke everything on unmount
  useEffect(() => {
    mediaUrlRef.current = media?.url ?? null;
  }, [media?.url]);

  useEffect(() => {
    exportUrlRef.current = exportArtifact?.url ?? null;
  }, [exportArtifact?.url]);

  useEffect(() => {
    return () => {
      transcribeAbortRef.current?.abort();
      exportAbortRef.current?.abort();
      waveformAbortRef.current?.abort();
      if (mediaUrlRef.current) URL.revokeObjectURL(mediaUrlRef.current);
      if (exportUrlRef.current) URL.revokeObjectURL(exportUrlRef.current);
    };
  }, []);

  const clearExportArtifact = useCallback(() => {
    setExportArtifact((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return null;
    });
  }, []);

  const commitTokens = useCallback(
    (updater: (prev: TranscriptToken[]) => TranscriptToken[]) => {
      setHistory((prev) => {
        const next = updater(prev.present);
        return commitHistory(prev, next);
      });
      clearExportArtifact();
    },
    [clearExportArtifact],
  );

  // Sync playback rate on media element
  useEffect(() => {
    const el = getMediaElement();
    if (el) el.playbackRate = playbackRate;
  }, [getMediaElement, playbackRate, media?.url]);

  // Real-time gapless edited playback monitor via requestAnimationFrame
  useEffect(() => {
    if (!media || !playing) return;
    let rafId = 0;

    const tick = () => {
      const el = getMediaElement();
      if (!el) return;

      const t = el.currentTime;
      if (previewEdited && compiled.keep.length > 0 && compiled.cuts.length > 0) {
        const skip = resolvePlaybackSkip(t, compiled.keep);
        if (skip.action === "seek") {
          el.currentTime = skip.to;
          setCurrentTime(skip.to);
        } else if (skip.action === "end") {
          el.pause();
          const lastEnd = compiled.keep[compiled.keep.length - 1]?.end ?? t;
          el.currentTime = lastEnd;
          setCurrentTime(lastEnd);
          setPlaying(false);
          return;
        } else {
          setCurrentTime(t);
        }
      } else {
        setCurrentTime(t);
      }

      if (!el.paused && !el.ended) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [media, playing, previewEdited, compiled.keep, compiled.cuts.length, getMediaElement]);

  // Gently keep active word visible inside transcript box during playback
  useEffect(() => {
    if (!playing || activeTokenIndex < 0) return;
    const el = activeTokenElRef.current;
    const container = transcriptBoxRef.current;
    if (!el || !container) return;
    const elRect = el.getBoundingClientRect();
    const boxRect = container.getBoundingClientRect();
    if (elRect.top < boxRect.top + 24 || elRect.bottom > boxRect.bottom - 24) {
      el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [playing, activeTokenIndex]);

  // Load a local video or audio file
  const loadMediaFile = useCallback(
    (file: File, options?: { isDemo?: boolean; presetPeaks?: number[]; presetDuration?: number; presetTokens?: TranscriptToken[] }) => {
      const kind = detectMediaKind(file.name, file.type);
      if (!kind) {
        setErrorMessage(
          "Unsupported file format. Drop an MP4, MOV, WebM video or WAV, MP3, M4A audio file.",
        );
        return;
      }

      transcribeAbortRef.current?.abort();
      transcribeAbortRef.current = null;
      exportAbortRef.current?.abort();
      exportAbortRef.current = null;
      waveformAbortRef.current?.abort();
      waveformAbortRef.current = null;

      setTranscribing(false);
      setTranscribeProgress(null);
      setExporting(false);
      setExportProgress(null);
      clearExportArtifact();
      setPlaying(false);
      setCurrentTime(0);
      setSelectedIds(new Set());
      setAnchorId(null);
      setErrorMessage("");

      const nextUrl = URL.createObjectURL(file);
      setMedia((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return {
          file,
          url: nextUrl,
          name: file.name,
          kind,
          isDemo: options?.isDemo ?? false,
        };
      });

      if (options?.presetDuration !== undefined) {
        setDuration(options.presetDuration);
      } else {
        setDuration(0);
      }

      if (options?.presetTokens) {
        setHistory(createHistory(options.presetTokens));
        setStatusMessage(
          "Demo clip loaded — try Remove All Fillers, Shorten Silences, or double-click any word.",
        );
      } else {
        setHistory(createHistory([]));
        setStatusMessage(
          `Loaded ${file.name}. Click "Transcribe Locally" to generate word-level timestamps.`,
        );
      }

      if (options?.presetPeaks) {
        setPeaks(options.presetPeaks);
      } else {
        setPeaks([]);
        const controller = new AbortController();
        waveformAbortRef.current = controller;
        void analyzeMediaWaveform(file, 180, controller.signal)
          .then(({ peaks: decodedPeaks, durationSec }) => {
            if (controller.signal.aborted) return;
            setPeaks(decodedPeaks);
            setDuration((prev) => (prev > 0 ? prev : durationSec));
          })
          .catch(() => {
            // Waveform preview is best-effort; Whisper or media metadata will still work
          });
      }
    },
    [clearExportArtifact],
  );

  useIncomingPayload(incomingPayload, ({ kind, file }) => {
    if ((kind === "video" || kind === "audio") && file) void loadMediaFile(file);
  });

  // Built-in demo clip synthesis
  const handleLoadDemo = async () => {
    if (loadingDemo || transcribing || exporting) return;
    setLoadingDemo(true);
    setErrorMessage("");
    setStatusMessage("Synthesizing local demo video with fillers & pauses…");
    try {
      const demo = await generateBuiltInDemoClip();
      const initialTokens = buildTokens(demo.words, {
        duration: demo.durationSec,
        silenceThreshold,
        fillers: allFillerPhrases,
      });
      loadMediaFile(demo.file, {
        isDemo: true,
        presetDuration: demo.durationSec,
        presetPeaks: demo.peaks,
        presetTokens: initialTokens,
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not generate demo clip.",
      );
      setStatusMessage("");
    } finally {
      setLoadingDemo(false);
    }
  };

  const subtitlePicker = useRef<HTMLInputElement>(null);
  const [readingSubtitles, setReadingSubtitles] = useState(false);

  async function importTranscript(file: File) {
    if (!media || !duration || readingSubtitles) return;
    setReadingSubtitles(true);
    setErrorMessage("");
    try {
      const content = await file.text();
      if (mediaUrlRef.current !== media.url) return;
      const words = parseSubtitleToWords(content, file.name)
        .filter((word) => word.start < duration);
      if (!words.length) throw new Error("No valid SRT or VTT captions within this clip.");
      const imported = buildTokens(words, { duration, silenceThreshold, fillers: allFillerPhrases });
      commitTokens(() => imported);
      setSelectedIds(new Set());
      setAnchorId(null);
      setStatusMessage(`Imported ${words.length} words from ${file.name}. Word timing is estimated within each cue. Preview cuts before exporting.`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not read subtitles.");
    } finally {
      setReadingSubtitles(false);
    }
  }

  // Run local Whisper transcription
  const handleTranscribe = async () => {
    if (!media || transcribing) return;
    transcribeAbortRef.current?.abort();
    const controller = new AbortController();
    transcribeAbortRef.current = controller;

    setTranscribing(true);
    setErrorMessage("");
    setStatusMessage("");
    setTranscribeProgress({
      status: "decoding",
      phase: "decoding",
      progress: 5,
      message: "Decoding audio…",
    });

    try {
      const result = await transcribeMediaLocally(media.file, {
        modelId,
        signal: controller.signal,
        onProgress: (info) => setTranscribeProgress(info),
      });
      if (controller.signal.aborted) return;

      const effectiveDuration = Math.max(duration, result.durationSec);
      setDuration(effectiveDuration);
      if (result.peaks.length > 0) setPeaks(result.peaks);

      if (result.words.length === 0) {
        setErrorMessage(
          "No spoken words were detected in this audio track. Try Whisper Base or check the clip audio.",
        );
        return;
      }

      const built = buildTokens(result.words, {
        duration: effectiveDuration,
        silenceThreshold,
        fillers: allFillerPhrases,
      });
      setHistory(createHistory(built));
      setSelectedIds(new Set());
      setAnchorId(null);
      clearExportArtifact();

      const fillersFound = countFillers(built, false);
      const pausesFound = built.filter((t) => t.kind === "silence").length;
      setStatusMessage(
        `Transcribed ${result.words.length} words locally (${result.device.toUpperCase()}) · ${fillersFound} fillers & ${pausesFound} pauses tagged.`,
      );
    } catch (err) {
      if (isWhisperAbortError(err) || controller.signal.aborted) {
        setStatusMessage("Transcription cancelled.");
      } else {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Local Whisper transcription failed.",
        );
      }
    } finally {
      if (transcribeAbortRef.current === controller) {
        transcribeAbortRef.current = null;
      }
      setTranscribing(false);
    }
  };

  const handleCancelTranscribe = () => {
    transcribeAbortRef.current?.abort();
  };

  // Re-tag custom fillers live without losing cuts
  const handleCustomFillersChange = (nextValue: string) => {
    setCustomFillersInput(nextValue);
    if (tokens.length === 0) return;
    const custom = parseCustomFillers(nextValue);
    const phrases =
      custom.length > 0
        ? [...DEFAULT_FILLER_PHRASES, ...custom]
        : DEFAULT_FILLER_PHRASES;
    setHistory((prev) => ({
      ...prev,
      present: tagFillers(prev.present, phrases),
    }));
  };

  // Change silence detection threshold & re-insert inline silence chips
  const handleSilenceThresholdChange = (nextThreshold: number) => {
    setSilenceThreshold(nextThreshold);
    if (tokens.length === 0) return;
    commitTokens((prev) =>
      tagFillers(
        insertSilenceTokens(prev, nextThreshold, duration),
        allFillerPhrases,
      ),
    );
  };

  // Playback helpers
  const seekTo = useCallback(
    (seconds: number) => {
      const el = getMediaElement();
      const clamped = Math.max(0, Math.min(seconds, duration || seconds));
      if (el) el.currentTime = clamped;
      setCurrentTime(clamped);
    },
    [duration, getMediaElement],
  );

  const togglePlayback = useCallback(() => {
    const el = getMediaElement();
    if (!el || !media) return;

    if (!el.paused) {
      el.pause();
      return;
    }

    if (previewEdited && compiled.keep.length > 0) {
      const skip = resolvePlaybackSkip(el.currentTime, compiled.keep);
      if (skip.action === "seek") {
        el.currentTime = skip.to;
        setCurrentTime(skip.to);
      } else if (skip.action === "end") {
        const firstStart = compiled.keep[0].start;
        el.currentTime = firstStart;
        setCurrentTime(firstStart);
      }
    } else if (duration > 0 && el.currentTime >= duration - 0.05) {
      el.currentTime = 0;
      setCurrentTime(0);
    }

    void el.play().catch(() => {
      setErrorMessage("Playback could not start in this browser.");
    });
  }, [compiled.keep, duration, getMediaElement, media, previewEdited]);

  // Token click / Shift+click / double-click
  const handleTokenClick = (
    token: TranscriptToken,
    event: MouseEvent<HTMLButtonElement>,
  ) => {
    if (event.shiftKey && anchorId) {
      const ids = selectRange(tokens, anchorId, token.id);
      setSelectedIds(new Set(ids));
    } else {
      setSelectedIds(new Set([token.id]));
      setAnchorId(token.id);
    }
    seekTo(token.start);
  };

  const handleTokenDoubleClick = (token: TranscriptToken) => {
    commitTokens((prev) => toggleTokensDeleted(prev, [token.id]));
    setSelectedIds(new Set([token.id]));
    setAnchorId(token.id);
  };

  // 1-Click cleanup actions
  const handleRemoveAllFillers = () => {
    if (keptFillersCount === 0) return;
    const count = keptFillersCount;
    commitTokens((prev) => removeAllFillers(prev));
    setStatusMessage(
      `Cut ${count} filler ${count === 1 ? "word" : "words"} with ±30ms syllable guard.`,
    );
  };

  const handleShortenSilences = () => {
    if (longSilencesCount === 0) return;
    const count = longSilencesCount;
    commitTokens((prev) => shortenSilences(prev, silenceThreshold, BREATH_SEC));
    setStatusMessage(
      `Shortened ${count} ${count === 1 ? "pause" : "pauses"} > ${silenceThreshold.toFixed(1)}s down to ${BREATH_SEC}s natural breath.`,
    );
  };

  const handleRestoreAll = () => {
    if (cutTokensCount === 0) return;
    commitTokens((prev) => restoreAllCuts(prev));
    setStatusMessage("Restored all cuts.");
  };

  const handleCutSelection = () => {
    if (selectedIds.size === 0) return;
    commitTokens((prev) => setTokensDeleted(prev, selectedIds, true));
  };

  const handleRestoreSelection = () => {
    if (selectedIds.size === 0) return;
    commitTokens((prev) => setTokensDeleted(prev, selectedIds, false));
  };

  const handleUndo = useCallback(() => {
    setHistory((prev) => undoHistory(prev));
    clearExportArtifact();
  }, [clearExportArtifact]);

  const handleRedo = useCallback(() => {
    setHistory((prev) => redoHistory(prev));
    clearExportArtifact();
  }, [clearExportArtifact]);

  // Global keyboard shortcuts (Undo/Redo, Backspace/Delete cut toggle, Space)
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing) return;
    const target = event.target as HTMLElement | null;
    const isTyping =
      target &&
      (target.isContentEditable ||
        Boolean(target.closest("input, textarea, select, [role=textbox]")));
    if (isTyping) return;

    const mod = event.metaKey || event.ctrlKey;
    const key = event.key.toLowerCase();

    if (mod && key === "z") {
      event.preventDefault();
      if (event.shiftKey) handleRedo();
      else handleUndo();
      return;
    }
    if (mod && key === "y") {
      event.preventDefault();
      handleRedo();
      return;
    }
    if (
      (event.key === "Backspace" || event.key === "Delete") &&
      selectedIds.size > 0
    ) {
      event.preventDefault();
      commitTokens((prev) => toggleTokensDeleted(prev, selectedIds));
      return;
    }
    if (event.key === "Escape" && selectedIds.size > 0) {
      setSelectedIds(new Set());
      setAnchorId(null);
      return;
    }
    if (
      event.key === " " &&
      media &&
      !(target && target.closest("button, a"))
    ) {
      event.preventDefault();
      if (!event.repeat) togglePlayback();
    }
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  // Cut-map timeline bar scrubbing
  const handleCutBarClick = (event: MouseEvent<HTMLDivElement>) => {
    if (!cutBarRef.current || duration <= 0) return;
    const rect = cutBarRef.current.getBoundingClientRect();
    const ratio = Math.max(
      0,
      Math.min(1, (event.clientX - rect.left) / Math.max(1, rect.width)),
    );
    seekTo(ratio * duration);
  };

  // Drag-and-drop handlers
  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) loadMediaFile(file);
  };

  // Real FFmpeg.wasm stitched export
  const handleExportStitched = async () => {
    if (!media || exporting || compiled.keep.length === 0) return;
    exportAbortRef.current?.abort();
    const controller = new AbortController();
    exportAbortRef.current = controller;

    setExporting(true);
    setErrorMessage("");
    setExportProgress({
      phase: "loading-ffmpeg",
      percent: 2,
      detail: "Loading FFmpeg.wasm…",
    });

    try {
      const result = await exportStitchedMedia({
        file: media.file,
        sourceName: media.name,
        mediaKind: media.kind,
        keep: compiled.keep,
        editedDurationSec: compiled.editedDuration,
        audioFormat: audioExportFormat,
        onProgress: (info) => setExportProgress(info),
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;

      const url = URL.createObjectURL(result.blob);
      setExportArtifact((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return {
          url,
          filename: result.filename,
          bytes: result.bytes,
          mimeType: result.mimeType,
        };
      });
      triggerDownloadUrl(url, result.filename);
      setStatusMessage(
        `Exported ${result.filename} (${formatBytes(result.bytes)}) — ${compiled.keep.length} segments stitched cleanly.`,
      );
      onRunComplete?.();
    } catch (err) {
      if (isAbortError(err) || controller.signal.aborted) {
        setStatusMessage("Export cancelled.");
      } else {
        setErrorMessage(describeFfmpegExportError(err));
      }
    } finally {
      if (exportAbortRef.current === controller) {
        exportAbortRef.current = null;
      }
      setExporting(false);
    }
  };

  const handleCancelExport = () => {
    exportAbortRef.current?.abort();
  };

  // Secondary creator exports
  const handleExportSubtitles = (format: "srt" | "vtt") => {
    if (tokens.length === 0 || compiled.keep.length === 0) return;
    const content = buildRemappedSubtitles(tokens, compiled.keep, format);
    if (!content.trim() || content === "WEBVTT\n\n") {
      setErrorMessage("No kept words available to export subtitles.");
      return;
    }
    const stem = baseName(media?.name ?? "transcript");
    const mime =
      format === "srt"
        ? "application/x-subrip;charset=utf-8"
        : "text/vtt;charset=utf-8";
    downloadTextFile(content, `${stem}-edited.${format}`, mime);
    setStatusMessage(
      `Downloaded remapped ${format.toUpperCase()} subtitles synced to the edited timeline.`,
    );
    onRunComplete?.();
  };

  const handleExportTranscript = (format: "md" | "txt") => {
    if (tokens.length === 0) return;
    const content = buildCleanTranscript(tokens, {
      format,
      title: media ? baseName(media.name) : "Edited transcript",
      compiled,
    });
    if (!content.trim()) {
      setErrorMessage("No kept words available to export transcript.");
      return;
    }
    const stem = baseName(media?.name ?? "transcript");
    const mime =
      format === "md"
        ? "text/markdown;charset=utf-8"
        : "text/plain;charset=utf-8";
    downloadTextFile(content, `${stem}-clean.${format}`, mime);
    setStatusMessage(
      `Downloaded clean ${format.toUpperCase()} transcript with cuts removed.`,
    );
    onRunComplete?.();
  };

  const handleExportEdl = () => {
    if (compiled.keep.length === 0) return;
    try {
      const content = formatCmx3600Edl(compiled.keep, {
        title: media ? baseName(media.name) : "CreatorBench Text Edit",
        clipName: media?.name ?? "source.mp4",
        fps: edlFps,
        mediaKind: media?.kind ?? "video",
      });
      const stem = baseName(media?.name ?? "edit");
      downloadTextFile(content, `${stem}-${edlFps}fps.edl`, "text/plain;charset=utf-8");
      setStatusMessage(
        `Downloaded CMX 3600 EDL (${edlFps} fps) for Premiere Pro / DaVinci Resolve.`,
      );
      onRunComplete?.();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not build CMX 3600 EDL.",
      );
    }
  };

  const selectedWord = selectedIds.size === 1
    ? tokens.find((token) => token.kind === "word" && selectedIds.has(token.id))
    : undefined;
  const selectedTokensAreAllCut = useMemo(() => {
    if (selectedIds.size === 0) return false;
    return tokens
      .filter((t) => selectedIds.has(t.id))
      .every((t) => t.deleted || (t.trimTo ?? null) !== null);
  }, [selectedIds, tokens]);

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 text-ink sm:px-6 lg:px-8">
      {/* Studio Header */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="rounded-xl border border-hairline bg-surface p-2.5 text-butter">
            <Scissors size={22} aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="tracking-display text-xl font-semibold sm:text-2xl">
                Text-Based Video Editor &amp; Filler-Word Cutter
              </h1>
              <span className="rounded-full border border-sage-border bg-sage-bg px-2.5 py-0.5 text-[11px] font-semibold text-sage">
                100% Local · Zero Hour Caps
              </span>
            </div>
            <p className="mt-1 text-sm text-ink-muted">
              Edit talking-head videos and podcasts like a document. Local Whisper word timestamps, 1-click filler &amp; silence cutting, gapless preview, and FFmpeg MP4 export.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={button}
            onClick={() => void handleLoadDemo()}
            disabled={loadingDemo || transcribing || exporting}
          >
            {loadingDemo ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Sparkles size={14} className="text-butter" />
            )}
            {loadingDemo ? "Building Demo…" : "Load Demo Clip"}
          </button>
          <button
            type="button"
            className={primary}
            onClick={() => pickerRef.current?.click()}
            disabled={loadingDemo || transcribing || exporting}
          >
            <Upload size={14} />
            {media ? "Open Another File" : "Open Video / Audio"}
          </button>
          <input
            ref={pickerRef}
            type="file"
            accept="video/mp4,video/quicktime,video/webm,audio/wav,audio/mpeg,audio/mp4,audio/x-m4a,.mp4,.mov,.webm,.mkv,.wav,.mp3,.m4a,.ogg,.flac"
            aria-label="Open local video or audio file"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) loadMediaFile(file);
              event.target.value = "";
            }}
          />
        </div>
      </header>

      {/* Status / Error Feedback */}
      {errorMessage && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-ink"
        >
          <div className="flex items-start gap-2">
            <AlertCircle size={15} className="mt-0.5 shrink-0 text-rose-400" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss error"
            className="text-ink-muted hover:text-ink"
            onClick={() => setErrorMessage("")}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {statusMessage && !errorMessage && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-xl border border-sage-border bg-sage-bg px-4 py-2.5 text-xs font-medium text-sage"
        >
          <CheckCircle2 size={14} className="shrink-0" />
          <span>{statusMessage}</span>
        </p>
      )}

      {/* Empty Dropzone State */}
      {!media ? (
        <section
          aria-label="Import media"
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`bg-dot-grid flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-16 text-center transition-colors ${
            isDragging
              ? "border-butter bg-butter/10"
              : "border-hairline-strong bg-surface"
          }`}
        >
          <div className="mb-4 flex items-center gap-3 text-butter">
            <div className="rounded-xl border border-hairline bg-canvas p-3">
              <Film size={24} />
            </div>
            <div className="rounded-xl border border-hairline bg-canvas p-3">
              <FileAudio size={24} />
            </div>
          </div>
          <h2 className="tracking-display text-lg font-semibold">
            Drop a talking-head video or podcast audio
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-ink-muted">
            Supports MP4, MOV, WebM, WAV, MP3, and M4A. Transcription and FFmpeg stitching run strictly in your browser — nothing is ever uploaded.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              className={primary}
              onClick={() => pickerRef.current?.click()}
              disabled={loadingDemo}
            >
              <Upload size={15} /> Choose Local Media
            </button>
            <button
              type="button"
              className={button}
              onClick={() => void handleLoadDemo()}
              disabled={loadingDemo}
            >
              {loadingDemo ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Sparkles size={14} className="text-butter" />
              )}
              {loadingDemo ? "Synthesizing Demo Clip…" : "Try Built-In Demo Clip"}
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* Main Workspace Grid: Player Left + Transcript Editor Right */}
          <div className="grid items-start gap-5 lg:grid-cols-[1.05fr_1.15fr]">
            {/* LEFT COLUMN: Media Preview, Gapless Toggle, Cut-Map Timeline */}
            <section className={`${panel} space-y-4`} aria-label="Media preview and timeline">
              {/* Top Mode Switcher & File Meta */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold" title={media.name}>
                    {media.name}
                  </p>
                  <p className="text-[11px] text-ink-muted">
                    {media.kind === "video" ? "Video" : "Audio"} · {formatBytes(media.file.size)}
                    {media.isDemo ? " · Built-in demo" : ""}
                  </p>
                </div>

                {/* Preview Edited Cut vs Original Uncut Segmented Toggle */}
                <div
                  role="group"
                  aria-label="Playback preview mode"
                  className="inline-flex rounded-lg border border-hairline-strong bg-canvas p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => setPreviewEdited(true)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                      previewEdited
                        ? "bg-butter text-butter-ink"
                        : "text-ink-muted hover:text-ink"
                    }`}
                  >
                    Preview Edited Cut
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewEdited(false)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                      !previewEdited
                        ? "bg-pill-bg text-pill-ink"
                        : "text-ink-muted hover:text-ink"
                    }`}
                  >
                    Original Uncut
                  </button>
                </div>
              </div>

              {/* Video or Audio Stage */}
              {media.kind === "video" ? (
                <div className="relative overflow-hidden rounded-xl border border-hairline bg-black">
                  <video
                    key={media.url}
                    ref={videoRef}
                    src={media.url}
                    playsInline
                    preload="auto"
                    className="aspect-video max-h-[44vh] w-full object-contain"
                    onLoadedMetadata={(event) => {
                      const sec = event.currentTarget.duration;
                      if (Number.isFinite(sec) && sec > 0) setDuration(sec);
                    }}
                    onTimeUpdate={(event) => {
                      if (!playing) setCurrentTime(event.currentTarget.currentTime);
                    }}
                    onPlay={() => setPlaying(true)}
                    onPause={() => setPlaying(false)}
                    onEnded={() => setPlaying(false)}
                    onClick={togglePlayback}
                  />
                  {previewEdited && compiled.cuts.length > 0 && (
                    <span className="pointer-events-none absolute top-2.5 left-2.5 rounded-md border border-emerald-500/40 bg-black/70 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300 backdrop-blur-xs">
                      EDITED PREVIEW · SKIPPING {compiled.cuts.length} {compiled.cuts.length === 1 ? "CUT" : "CUTS"}
                    </span>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-hairline bg-canvas p-5">
                  <audio
                    key={media.url}
                    ref={audioRef}
                    src={media.url}
                    preload="auto"
                    onLoadedMetadata={(event) => {
                      const sec = event.currentTarget.duration;
                      if (Number.isFinite(sec) && sec > 0) setDuration(sec);
                    }}
                    onTimeUpdate={(event) => {
                      if (!playing) setCurrentTime(event.currentTarget.currentTime);
                    }}
                    onPlay={() => setPlaying(true)}
                    onPause={() => setPlaying(false)}
                    onEnded={() => setPlaying(false)}
                  />
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="rounded-lg bg-butter/15 p-2 text-butter">
                        <FileAudio size={18} />
                      </span>
                      <div>
                        <p className="text-xs font-semibold">Podcast / Audio Deck</p>
                        <p className="font-mono text-[11px] text-ink-muted">
                          {previewEdited ? "Gapless edited preview active" : "Original uncut stream"}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-lg font-semibold tabular-nums text-butter">
                      {formatClock(previewEdited ? editedCurrentTime : currentTime)}
                    </span>
                  </div>
                </div>
              )}

              {/* Visual Cut-Map Timeline Bar (Green Kept vs Red Cut + Waveform) */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-3 text-ink-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2 rounded-xs bg-emerald-500" /> Kept ({compiled.keep.length})
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2 rounded-xs bg-rose-500" /> Cut ({compiled.cuts.length})
                    </span>
                  </div>
                  <span className="font-mono tabular-nums text-ink-muted">
                    {previewEdited
                      ? `Edited ${formatClock(editedCurrentTime)} / ${formatClock(compiled.editedDuration)}`
                      : `Source ${formatClock(currentTime)} / ${formatClock(duration)}`}
                  </span>
                </div>

                <div
                  ref={cutBarRef}
                  role="slider"
                  tabIndex={0}
                  aria-label="Cut-map timeline scrubber"
                  aria-valuemin={0}
                  aria-valuemax={Math.round(duration * 10) / 10}
                  aria-valuenow={Math.round(currentTime * 10) / 10}
                  onClick={handleCutBarClick}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowLeft") {
                      event.preventDefault();
                      seekTo(currentTime - 1);
                    } else if (event.key === "ArrowRight") {
                      event.preventDefault();
                      seekTo(currentTime + 1);
                    }
                  }}
                  className="relative h-14 w-full cursor-pointer overflow-hidden rounded-xl border border-hairline-strong bg-canvas select-none focus-visible:outline-2 focus-visible:outline-butter"
                >
                  {/* Kept (green) ranges */}
                  {duration > 0 &&
                    compiled.keep.map((range, idx) => (
                      <div
                        key={`k-${idx}`}
                        className="absolute inset-y-0 bg-emerald-500/30 border-r border-emerald-400/25"
                        style={{
                          left: `${(range.start / duration) * 100}%`,
                          width: `${((range.end - range.start) / duration) * 100}%`,
                        }}
                      />
                    ))}

                  {/* Cut (red) ranges */}
                  {duration > 0 &&
                    compiled.cuts.map((range, idx) => (
                      <div
                        key={`c-${idx}`}
                        className="absolute inset-y-0 bg-rose-500/45 border-x border-rose-500/60"
                        style={{
                          left: `${(range.start / duration) * 100}%`,
                          width: `${((range.end - range.start) / duration) * 100}%`,
                        }}
                      />
                    ))}

                  {/* Waveform amplitude overlay */}
                  {peaks.length > 0 && (
                    <div className="pointer-events-none absolute inset-0 flex items-center gap-px px-0.5">
                      {peaks.map((amp, i) => (
                        <div
                          key={i}
                          className="flex-1 rounded-full bg-ink/45"
                          style={{ height: `${Math.max(8, Math.round(amp * 82))}%` }}
                        />
                      ))}
                    </div>
                  )}

                  {/* Solid bottom cut-map ribbon */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1.5 bg-surface-elevated">
                    {duration > 0 &&
                      compiled.keep.map((range, idx) => (
                        <span
                          key={`rk-${idx}`}
                          className="absolute inset-y-0 bg-emerald-500"
                          style={{
                            left: `${(range.start / duration) * 100}%`,
                            width: `${((range.end - range.start) / duration) * 100}%`,
                          }}
                        />
                      ))}
                    {duration > 0 &&
                      compiled.cuts.map((range, idx) => (
                        <span
                          key={`rc-${idx}`}
                          className="absolute inset-y-0 bg-rose-500"
                          style={{
                            left: `${(range.start / duration) * 100}%`,
                            width: `${((range.end - range.start) / duration) * 100}%`,
                          }}
                        />
                      ))}
                  </div>

                  {/* Playhead needle */}
                  {duration > 0 && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-ink shadow-[0_0_6px_rgba(0,0,0,0.7)]"
                      style={{
                        left: `${Math.min(100, Math.max(0, (currentTime / duration) * 100))}%`,
                      }}
                    />
                  )}
                </div>
              </div>

              {/* Transport Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    className={button}
                    onClick={() => seekTo(currentTime - 5)}
                    disabled={duration <= 0}
                  >
                    −5s
                  </button>
                  <button
                    type="button"
                    className={primary}
                    onClick={togglePlayback}
                    disabled={duration <= 0}
                    aria-keyshortcuts="Space"
                  >
                    {playing ? <Pause size={14} /> : <Play size={14} />}
                    {playing ? "Pause" : "Play"}
                  </button>
                  <button
                    type="button"
                    className={button}
                    onClick={() => seekTo(currentTime + 5)}
                    disabled={duration <= 0}
                  >
                    +5s
                  </button>
                </div>

                {/* Speed Selector */}
                <div className="flex items-center gap-1">
                  {PLAYBACK_RATES.map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => setPlaybackRate(rate)}
                      className={`rounded-md px-2 py-1 font-mono text-[11px] font-semibold transition-colors ${
                        playbackRate === rate
                          ? "bg-surface-active text-ink border border-hairline-strong"
                          : "text-ink-muted hover:text-ink"
                      }`}
                    >
                      {rate}x
                    </button>
                  ))}
                </div>
              </div>

              {/* Duration Savings Readout */}
              <div className="grid grid-cols-3 divide-x divide-hairline rounded-xl border border-hairline bg-canvas py-2.5 text-center">
                <div className="px-2">
                  <p className="text-[11px] text-ink-muted">Original</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                    {formatClock(compiled.originalDuration)}
                  </p>
                </div>
                <div className="px-2">
                  <p className="text-[11px] text-ink-muted">Edited</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-butter">
                    {formatClock(compiled.editedDuration)}
                  </p>
                </div>
                <div className="px-2">
                  <p className="text-[11px] text-ink-muted">Time Saved</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-sage">
                    {compiled.savedSec > 0
                      ? `−${compiled.savedSec.toFixed(1)}s (${compiled.savedPct}%)`
                      : "0.0s (0%)"}
                  </p>
                </div>
              </div>

              {/* Local Whisper Transcription Card */}
              <div className="rounded-xl border border-hairline bg-canvas p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Wand2 size={15} className="text-butter" />
                    <span className="text-xs font-semibold">
                      Local Whisper Transcription
                    </span>
                  </div>
                  <select
                    aria-label="Whisper model"
                    value={modelId}
                    disabled={transcribing}
                    onChange={(event) =>
                      setModelId(event.target.value as WhisperModelId)
                    }
                    className={field}
                  >
                    <option value="Xenova/whisper-tiny.en">
                      whisper-tiny.en (Fast · ~40 MB)
                    </option>
                    <option value="Xenova/whisper-base.en">
                      whisper-base.en (Accurate · ~75 MB)
                    </option>
                  </select>
                </div>

                {transcribing && transcribeProgress ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-1.5 text-ink">
                        <Loader2 size={13} className="animate-spin text-butter" />
                        {transcribeProgress.message ?? "Transcribing locally…"}
                      </span>
                      <span className="font-mono tabular-nums text-ink-muted">
                        {typeof transcribeProgress.progress === "number"
                          ? `${Math.round(transcribeProgress.progress)}%`
                          : ""}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-elevated">
                      <div
                        className="h-full rounded-full bg-butter transition-all duration-200"
                        style={{
                          width: `${Math.max(8, Math.min(100, transcribeProgress.progress ?? 20))}%`,
                        }}
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        className={button}
                        onClick={handleCancelTranscribe}
                      >
                        <X size={13} /> Cancel Transcription
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] text-ink-muted">
                      Runs on-device via WebGPU/WASM with word-level timestamps.
                    </p>
                    <input hidden ref={subtitlePicker} type="file" accept=".srt,.vtt,text/vtt,application/x-subrip"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        if (file) void importTranscript(file);
                      }} />
                    <button type="button" className={button} disabled={!duration || exporting || loadingDemo || readingSubtitles}
                      onClick={() => subtitlePicker.current?.click()}>
                      <Subtitles size={14} /> {readingSubtitles ? "Reading…" : "Import SRT / VTT"}
                    </button>
                    <button
                      type="button"
                      className={primary}
                      onClick={() => void handleTranscribe()}
                      disabled={exporting || loadingDemo || readingSubtitles}
                    >
                      <Wand2 size={14} />
                      {tokens.length > 0 ? "Re-Transcribe Locally" : "Transcribe Locally"}
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* RIGHT COLUMN: Document-Style Interactive Transcript Editor */}
            <section className={`${panel} flex flex-col gap-3.5`} aria-label="Transcript editor">
              {/* Top Row: Title + Undo/Redo */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold">
                    Transcript Editor
                    {tokens.length > 0 && (
                      <span className="ml-2 font-mono text-xs font-normal text-ink-muted">
                        {wordCount} words kept
                        {totalFillersCount > 0
                          ? ` · ${keptFillersCount}/${totalFillersCount} fillers`
                          : ""}
                      </span>
                    )}
                  </h2>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    className={button}
                    onClick={handleUndo}
                    disabled={!canUndo}
                    title="Undo (Cmd/Ctrl+Z)"
                    aria-label="Undo"
                  >
                    <Undo2 size={13} /> Undo
                  </button>
                  <button
                    type="button"
                    className={button}
                    onClick={handleRedo}
                    disabled={!canRedo}
                    title="Redo (Cmd/Ctrl+Shift+Z)"
                    aria-label="Redo"
                  >
                    <Redo2 size={13} /> Redo
                  </button>
                </div>
              </div>

              {/* 1-Click Cleanup Toolbar */}
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-hairline bg-canvas p-2.5">
                <button
                  type="button"
                  onClick={handleRemoveAllFillers}
                  disabled={keptFillersCount === 0}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-45 in-[[data-theme=light]]:text-amber-900"
                >
                  <Sparkles size={13} />
                  Remove All Fillers ({keptFillersCount})
                </button>

                <button
                  type="button"
                  onClick={handleShortenSilences}
                  disabled={longSilencesCount === 0}
                  className={button}
                  title={`Trim pauses > ${silenceThreshold.toFixed(1)}s to a ${BREATH_SEC}s natural breath`}
                >
                  <Clock size={13} className="text-butter" />
                  Shorten Silences &gt; {silenceThreshold.toFixed(1)}s ({longSilencesCount})
                </button>

                <button
                  type="button"
                  onClick={handleRestoreAll}
                  disabled={cutTokensCount === 0}
                  className={button}
                >
                  <RotateCcw size={13} /> Restore All Cuts
                </button>
              </div>

              {/* Silence Threshold & Custom Fillers Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-ink-muted">
                    Silence chip threshold:
                  </span>
                  {SILENCE_THRESHOLD_OPTIONS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => handleSilenceThresholdChange(sec)}
                      className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors ${
                        silenceThreshold === sec
                          ? "border-butter bg-butter/15 text-butter"
                          : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                      }`}
                    >
                      &gt; {sec.toFixed(1)}s
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  className="text-[11px] font-semibold text-ink-muted underline-offset-2 hover:text-ink hover:underline"
                  onClick={() => setShowCustomFillers((v) => !v)}
                >
                  {showCustomFillers ? "Hide custom fillers" : "+ Custom filler words"}
                </button>
              </div>

              {showCustomFillers && (
                <div className="rounded-xl border border-hairline bg-canvas p-3 space-y-1.5">
                  <label className="block text-[11px] font-semibold text-ink">
                    Custom filler words or phrases (comma-separated)
                  </label>
                  <input
                    type="text"
                    className={`${field} w-full`}
                    placeholder="e.g. actually, right, so yeah, honestly"
                    value={customFillersInput}
                    onChange={(event) =>
                      handleCustomFillersChange(event.target.value)
                    }
                  />
                  <p className="text-[11px] text-ink-muted">
                    Default fillers always active: um, uh, umm, uhh, er, ah, you know, i mean, basically, literally, sort of, kind of.
                  </p>
                </div>
              )}

              {/* Contextual Range Selection Bar */}
              {selectedIds.size > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-butter/40 bg-butter/10 px-3 py-2 text-xs">
                  <span className="font-semibold">
                    {selectedIds.size}{" "}
                    {selectedIds.size === 1 ? "token" : "tokens"} selected
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      className={primary}
                      onClick={handleCutSelection}
                      disabled={selectedTokensAreAllCut}
                    >
                      <Scissors size={13} /> Cut Selection
                    </button>
                    <button
                      type="button"
                      className={button}
                      onClick={handleRestoreSelection}
                    >
                      <RotateCcw size={13} /> Restore Selection
                    </button>
                    <button
                      type="button"
                      className={button}
                      onClick={() => {
                        setSelectedIds(new Set());
                        setAnchorId(null);
                      }}
                    >
                      Clear
                    </button>
                  </div>
                </div>
              )}

              {selectedWord && (
                <form key={selectedWord.id + ":" + selectedWord.text}
                  className="flex flex-wrap items-end gap-2 text-xs"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const text = String(new FormData(event.currentTarget).get("word") ?? "").trim();
                    if (!text || text === selectedWord.text) return;
                    commitTokens((prev) => correctTranscriptWord(prev, selectedWord.id, text, allFillerPhrases));
                    setStatusMessage("Transcript and subtitles updated. The recording and cut times are unchanged.");
                  }}>
                  <label className="min-w-0 flex-1">Correct selected word
                    <input className={`${field} mt-1 w-full`} name="word" required maxLength={100}
                      defaultValue={selectedWord.text} />
                  </label>
                  <button type="submit" className={button}>Apply correction</button>
                </form>
              )}

              {/* Interactive Transcript Surface */}
              <div
                ref={transcriptBoxRef}
                className="min-h-[290px] max-h-[460px] overflow-y-auto rounded-xl border border-hairline bg-canvas p-4 leading-relaxed"
              >
                {tokens.length === 0 ? (
                  <div className="flex h-full min-h-[240px] flex-col items-center justify-center text-center">
                    <Wand2 size={24} className="mb-2 text-ink-muted" />
                    <p className="text-sm font-semibold">No transcript yet</p>
                    <p className="mt-1 max-w-sm text-xs text-ink-muted">
                      Import SRT / VTT or click <strong className="text-ink">Transcribe Locally</strong>. Select words to correct the transcript or cut the recording.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-baseline gap-x-1 gap-y-2 text-[15px]">
                    {tokens.map((token, index) => {
                      const isActive = index === activeTokenIndex;
                      const isSelected = selectedIds.has(token.id);
                      const isTrimmed =
                        token.kind === "silence" &&
                        !token.deleted &&
                        (token.trimTo ?? null) !== null;
                      const isCut = token.deleted;

                      if (token.kind === "silence") {
                        const chipLabel = isTrimmed
                          ? `⏸ ${token.text} → ${token.trimTo}s`
                          : `⏸ ${token.text}`;
                        return (
                          <button
                            key={token.id}
                            ref={isActive ? activeTokenElRef : undefined}
                            type="button"
                            onClick={(event) => handleTokenClick(token, event)}
                            onDoubleClick={() => handleTokenDoubleClick(token)}
                            title={
                              isCut
                                ? "Cut pause — double-click or press Backspace to restore"
                                : isTrimmed
                                  ? `Shortened to ${token.trimTo}s breath — double-click to restore`
                                  : `Dead-air pause (${token.text}) — click to seek, double-click to cut`
                            }
                            className={`inline-flex items-center rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-semibold transition-all select-none ${
                              isSelected ? "ring-2 ring-butter" : ""
                            } ${
                              isActive
                                ? "border-butter bg-butter text-butter-ink"
                                : isCut
                                  ? "border-rose-500/35 bg-rose-500/10 text-ink-muted line-through opacity-45"
                                  : isTrimmed
                                    ? "border-sage-border bg-sage-bg text-sage"
                                    : "border-hairline-strong bg-surface-elevated text-ink-muted hover:border-butter/60 hover:text-ink"
                            }`}
                          >
                            [{chipLabel}]
                          </button>
                        );
                      }

                      return (
                        <button
                          key={token.id}
                          ref={isActive ? activeTokenElRef : undefined}
                          type="button"
                          onClick={(event) => handleTokenClick(token, event)}
                          onDoubleClick={() => handleTokenDoubleClick(token)}
                          title={
                            isCut
                              ? "Cut word — double-click or press Backspace to restore"
                              : token.isFiller
                                ? "Detected filler word — click to seek, double-click to cut"
                                : `${formatClock(token.start)} — click to seek, double-click to cut`
                          }
                          className={`rounded-md px-1 py-0.5 text-left transition-all select-none ${
                            isSelected ? "ring-2 ring-butter" : ""
                          } ${
                            isActive
                              ? "bg-butter font-semibold text-butter-ink"
                              : isCut
                                ? "bg-rose-500/10 text-ink-muted line-through decoration-rose-400/80 opacity-45 hover:opacity-75"
                                : token.isFiller
                                  ? "border border-amber-500/40 bg-amber-500/15 font-medium text-amber-300 hover:bg-amber-500/25 in-[[data-theme=light]]:text-amber-900"
                                  : "text-ink hover:bg-surface-hover"
                          }`}
                        >
                          {token.text}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Interaction Legend */}
              <p className="text-[11px] text-ink-muted leading-relaxed">
                <strong className="text-ink">Click</strong> seek ·{" "}
                <strong className="text-ink">Double-click</strong> or{" "}
                <kbd className="kbd-chip rounded px-1">Backspace</kbd> cut/restore ·{" "}
                <kbd className="kbd-chip rounded px-1">Shift</kbd>+Click select range ·{" "}
                <kbd className="kbd-chip rounded px-1">⌘/Ctrl+Z</kbd> undo ·{" "}
                <kbd className="kbd-chip rounded px-1">Space</kbd> play/pause
              </p>
            </section>
          </div>

          {/* BOTTOM EXPORT STUDIO */}
          <section className={`${panel} space-y-4`} aria-label="Export studio">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold">
                  Export Stitched Media, Remapped Subtitles &amp; NLE Cut List
                </h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Frame-accurate FFmpeg.wasm <code className="font-mono">filter_complex</code> trim+concat with zero A/V drift, plus edited-timeline captions and CMX 3600 EDL.
                </p>
              </div>
              <span className="font-mono text-xs tabular-nums text-ink-muted">
                {compiled.keep.length} kept {compiled.keep.length === 1 ? "segment" : "segments"} ·{" "}
                {formatClock(compiled.editedDuration)} output
              </span>
            </div>

            <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
              {/* Primary FFmpeg Export Card */}
              <div className="rounded-xl border border-hairline bg-canvas p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {media.kind === "video" ? (
                      <Film size={16} className="text-butter" />
                    ) : (
                      <FileAudio size={16} className="text-butter" />
                    )}
                    <span className="text-xs font-semibold">
                      {media.kind === "video"
                        ? "Stitched Video Export (H.264 MP4)"
                        : "Stitched Audio Export"}
                    </span>
                  </div>

                  {media.kind === "audio" && (
                    <div className="inline-flex rounded-lg border border-hairline-strong bg-surface p-0.5">
                      {(["wav", "mp3"] as const).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          disabled={exporting}
                          onClick={() => setAudioExportFormat(fmt)}
                          className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold uppercase ${
                            audioExportFormat === fmt
                              ? "bg-butter text-butter-ink"
                              : "text-ink-muted hover:text-ink"
                          }`}
                        >
                          {fmt}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {exporting && exportProgress ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5">
                        <Loader2 size={13} className="animate-spin text-butter" />
                        {exportProgress.detail}
                      </span>
                      <span className="font-mono tabular-nums text-ink-muted">
                        {exportProgress.percent}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-elevated">
                      <div
                        className="h-full rounded-full bg-butter transition-all duration-200"
                        style={{ width: `${Math.max(4, exportProgress.percent)}%` }}
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        className={button}
                        onClick={handleCancelExport}
                      >
                        <X size={13} /> Cancel Export
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className={primary}
                      onClick={() => void handleExportStitched()}
                      disabled={
                        compiled.keep.length === 0 || transcribing || loadingDemo
                      }
                    >
                      <Download size={14} />
                      {media.kind === "video"
                        ? "Export Stitched MP4"
                        : `Export Stitched ${audioExportFormat.toUpperCase()}`}
                    </button>

                    {exportArtifact && (
                      <button
                        type="button"
                        className={button}
                        onClick={() =>
                          triggerDownloadUrl(
                            exportArtifact.url,
                            exportArtifact.filename,
                          )
                        }
                      >
                        <Download size={13} className="text-sage" />
                        Re-download {exportArtifact.filename} (
                        {formatBytes(exportArtifact.bytes)})
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Remapped Subtitles, Clean Transcript & CMX 3600 EDL */}
              <div className="rounded-xl border border-hairline bg-canvas p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">
                    Subtitles, Transcript &amp; NLE EDL
                  </span>
                  <label className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                    EDL FPS
                    <select
                      aria-label="EDL frame rate"
                      value={edlFps}
                      onChange={(event) => setEdlFps(Number(event.target.value))}
                      className={`${field} py-0.5 font-mono`}
                    >
                      {EDL_FPS_OPTIONS.map((fps) => (
                        <option key={fps} value={fps}>
                          {fps} fps
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={button}
                    disabled={tokens.length === 0 || compiled.keep.length === 0}
                    onClick={() => handleExportSubtitles("srt")}
                  >
                    <Subtitles size={13} /> Remapped .SRT
                  </button>
                  <button
                    type="button"
                    className={button}
                    disabled={tokens.length === 0 || compiled.keep.length === 0}
                    onClick={() => handleExportSubtitles("vtt")}
                  >
                    <Subtitles size={13} /> Remapped .VTT
                  </button>
                  <button
                    type="button"
                    className={button}
                    disabled={tokens.length === 0}
                    onClick={() => handleExportTranscript("md")}
                  >
                    <FileText size={13} /> Clean .MD
                  </button>
                  <button
                    type="button"
                    className={button}
                    disabled={tokens.length === 0}
                    onClick={() => handleExportTranscript("txt")}
                  >
                    <FileText size={13} /> Clean .TXT
                  </button>
                  <button
                    type="button"
                    className={button}
                    disabled={compiled.keep.length === 0}
                    onClick={handleExportEdl}
                  >
                    <Scissors size={13} /> CMX 3600 .EDL
                  </button>
                </div>

                <p className="text-[11px] text-ink-muted">
                  SRT &amp; VTT timestamps automatically shift to match your edited cuts. Import the .EDL into Premiere Pro or DaVinci Resolve to relink full-res footage.
                </p>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
