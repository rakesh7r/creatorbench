"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  Download,
  FlipHorizontal2,
  FlipVertical2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Timer,
  Video,
} from "lucide-react";
import {
  computeScrollPixelsPerSecond,
  DEFAULT_PROMPTER_SCRIPT,
  estimateScriptStats,
  formatClock,
  parseScriptParagraphs,
} from "@/lib/teleprompter";
import type { IncomingPayload } from "@/types/workbench";

interface TeleprompterToolViewProps {
  incomingPayload: IncomingPayload | null;
  onRunComplete: () => void;
}

export function TeleprompterToolView({
  incomingPayload,
  onRunComplete,
}: TeleprompterToolViewProps) {
  const [script, setScript] = useState(() =>
    (incomingPayload?.kind === "text" || incomingPayload?.kind === "subtitle") && incomingPayload.text
      ? incomingPayload.text
      : DEFAULT_PROMPTER_SCRIPT
  );
  const [wpm, setWpm] = useState(145);
  const [fontSize, setFontSize] = useState(44);
  const [lineHeight, setLineHeight] = useState(1.48);
  const [columnWidth, setColumnWidth] = useState(72);
  const [mirrorX, setMirrorX] = useState(false);
  const [flipY, setFlipY] = useState(false);
  const [prompterTheme, setPrompterTheme] = useState<
    "dark" | "contrast" | "light"
  >("dark");
  const [useCountdown, setUseCountdown] = useState(true);
  const [countdownVal, setCountdownVal] = useState<number | null>(null);
  const [showGuide, setShowGuide] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [progressPct, setProgressPct] = useState(0);

  // Optional local webcam + recording
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number | null>(null);

  const stats = useMemo(() => estimateScriptStats(script, wpm), [script, wpm]);
  const paragraphs = useMemo(() => parseScriptParagraphs(script), [script]);

  const updateScrollProgress = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
    setProgressPct(Math.min(100, Math.round((el.scrollTop / maxScroll) * 100)));
  }, []);

  // Smooth rAF scroll loop
  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      lastFrameRef.current = null;
      return;
    }

    const pxPerSec = computeScrollPixelsPerSecond(wpm, fontSize);

    const step = (now: number) => {
      const el = scrollRef.current;
      if (!el) return;

      if (lastFrameRef.current !== null) {
        const dt = (now - lastFrameRef.current) / 1000;
        const maxScroll = el.scrollHeight - el.clientHeight;
        if (el.scrollTop >= maxScroll - 1) {
          setIsPlaying(false);
          setProgressPct(100);
          onRunComplete();
          return;
        }
        el.scrollTop += pxPerSec * dt;
        updateScrollProgress();
      }
      lastFrameRef.current = now;
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, wpm, fontSize, onRunComplete, updateScrollProgress]);

  const handlePlayToggle = useCallback(() => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (countdownVal !== null) {
      setCountdownVal(null);
      return;
    }
    if (useCountdown) {
      setCountdownVal(3);
    } else {
      setIsPlaying(true);
    }
  }, [isPlaying, countdownVal, useCountdown]);

  useEffect(() => {
    if (countdownVal === null) return;
    if (countdownVal <= 0) {
      const id = window.setTimeout(() => {
        setCountdownVal(null);
        setIsPlaying(true);
      }, 0);
      return () => window.clearTimeout(id);
    }
    const id = window.setTimeout(() => {
      setCountdownVal((c) => (c !== null ? c - 1 : null));
    }, 850);
    return () => window.clearTimeout(id);
  }, [countdownVal]);

  const handleReset = useCallback(() => {
    setIsPlaying(false);
    setCountdownVal(null);
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
    setProgressPct(0);
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    const el = stageRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      await el.requestFullscreen?.();
    } else {
      await document.exitFullscreen?.();
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // Keyboard shortcuts while not typing in inputs
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "TEXTAREA" || target.tagName === "INPUT")
      ) {
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        handlePlayToggle();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setWpm((v) => Math.min(240, v + 10));
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setWpm((v) => Math.max(70, v - 10));
      } else if (e.key.toLowerCase() === "r") {
        handleReset();
      } else if (e.key.toLowerCase() === "m") {
        setMirrorX((v) => !v);
      } else if (e.key.toLowerCase() === "f") {
        handleToggleFullscreen();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handlePlayToggle, handleReset, handleToggleFullscreen]);

  // Webcam management
  const stopCamera = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setIsRecording(false);
  }, []);

  const toggleCamera = async () => {
    if (cameraActive) {
      stopCamera();
      return;
    }
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: true,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError(
        "Camera or mic permission denied. Allow access to record locally."
      );
    }
  };

  useEffect(() => {
    return () => {
      stopCamera();
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isRecording) return;
    const id = window.setInterval(() => {
      setRecordSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRecording]);

  const toggleRecording = () => {
    if (!streamRef.current) return;

    if (isRecording) {
      recorderRef.current?.stop();
      setIsRecording(false);
      setIsPlaying(false);
      return;
    }

    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }

    recordedChunksRef.current = [];
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
      ? "video/webm;codecs=vp9,opus"
      : "video/webm";
    const recorder = new MediaRecorder(streamRef.current, { mimeType });

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) recordedChunksRef.current.push(e.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(recordedChunksRef.current, { type: "video/webm" });
      setRecordedUrl(URL.createObjectURL(blob));
      onRunComplete();
    };

    recorderRef.current = recorder;
    setRecordSeconds(0);
    recorder.start(250);
    setIsRecording(true);
    setIsPlaying(true);
  };

  return (
    <div className="mx-auto w-full max-w-[1160px] space-y-5 px-5 py-7 lg:px-9">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">
            Teleprompter &amp; Script Studio
          </h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            Smooth WPM auto-scroll, beam-splitter mirror mode, cue highlighting,
            and optional local webcam recording.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleCamera}
            className={`inline-flex items-center gap-1.5 rounded-[5px] border px-3 py-2 text-[12px] font-medium transition-colors ${
              cameraActive
                ? "border-sage-border bg-sage-bg text-sage"
                : "border-hairline bg-surface text-ink hover:border-hairline-strong"
            }`}
          >
            {cameraActive ? <CameraOff size={13} /> : <Camera size={13} />}
            <span>{cameraActive ? "Disable Camera" : "Webcam Overlay"}</span>
          </button>

          {cameraActive && (
            <button
              type="button"
              onClick={toggleRecording}
              className={`inline-flex items-center gap-1.5 rounded-[5px] px-3.5 py-2 text-[12px] font-semibold transition-colors ${
                isRecording
                  ? "bg-red-500 text-white hover:bg-red-600"
                  : "bg-butter text-butter-ink hover:bg-butter-hover"
              }`}
            >
              <Video size={13} />
              <span>
                {isRecording
                  ? `Stop REC (${formatClock(recordSeconds)})`
                  : "Record Take"}
              </span>
            </button>
          )}

          {recordedUrl && (
            <a
              href={recordedUrl}
              download="teleprompter-take.webm"
              className="inline-flex items-center gap-1.5 rounded-[5px] border border-sage-border bg-sage-bg px-3 py-2 text-[12px] font-semibold text-sage hover:opacity-90"
            >
              <Download size={13} />
              <span>Download WebM</span>
            </a>
          )}
        </div>
      </div>

      {cameraError && (
        <div className="rounded-[5px] border border-hairline-strong bg-surface px-3.5 py-2.5 text-[12px] text-butter">
          {cameraError}
        </div>
      )}

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-[5px] border border-hairline bg-surface px-3.5 py-2.5">
          <div className="text-[10.5px] uppercase tracking-[0.06em] text-ink-subtle">
            Estimated Read Time
          </div>
          <div className="mt-0.5 tabular-nums font-mono text-[14px] font-semibold text-butter">
            {stats.formattedDuration}
          </div>
        </div>
        <div className="rounded-[5px] border border-hairline bg-surface px-3.5 py-2.5">
          <div className="text-[10.5px] uppercase tracking-[0.06em] text-ink-subtle">
            Pace (WPM)
          </div>
          <div className="mt-0.5 tabular-nums font-mono text-[14px] font-semibold text-ink">
            {wpm} wpm
          </div>
        </div>
        <div className="rounded-[5px] border border-hairline bg-surface px-3.5 py-2.5">
          <div className="text-[10.5px] uppercase tracking-[0.06em] text-ink-subtle">
            Words / Cues
          </div>
          <div className="mt-0.5 tabular-nums font-mono text-[14px] font-semibold text-ink">
            {stats.words} / {stats.cues}
          </div>
        </div>
        <div className="rounded-[5px] border border-hairline bg-surface px-3.5 py-2.5">
          <div className="text-[10.5px] uppercase tracking-[0.06em] text-ink-subtle">
            Progress
          </div>
          <div className="mt-0.5 tabular-nums font-mono text-[14px] font-semibold text-sage">
            {progressPct}%
          </div>
        </div>
      </div>

      {/* Prompter Stage */}
      <div
        ref={stageRef}
        className={`relative overflow-hidden rounded-[6px] border border-hairline-strong ${
          prompterTheme === "light" ? "bg-[#F5F1EC]" : "bg-[#0C0B0A]"
        } ${
          isFullscreen ? "flex h-screen flex-col" : "flex h-[480px] flex-col"
        }`}
      >
        {countdownVal !== null && countdownVal > 0 && (
          <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-black/60 backdrop-blur-[2px]">
            <span className="font-mono text-[96px] font-bold text-butter">
              {countdownVal}
            </span>
          </div>
        )}
        {/* Optional local webcam background */}
        {cameraActive && (
          <video
            ref={videoRef}
            muted
            playsInline
            className="pointer-events-none absolute inset-0 h-full w-full -scale-x-100 object-cover opacity-35"
          />
        )}

        {/* Stage Transport Bar */}
        <div className="relative z-20 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#141210]/90 px-4 py-2.5 backdrop-blur">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handlePlayToggle}
              className="inline-flex items-center gap-1.5 rounded-[4px] bg-butter px-3.5 py-1.5 text-[12px] font-semibold text-butter-ink hover:bg-butter-hover"
            >
              {isPlaying ? <Pause size={13} /> : <Play size={13} />}
              <span>{isPlaying ? "Pause" : "Prompt"}</span>
            </button>

            <button
              type="button"
              onClick={handleReset}
              title="Reset to top (R)"
              className="inline-flex items-center gap-1 rounded-[4px] border border-white/15 px-2.5 py-1.5 text-[12px] text-[#E6DFD8] hover:bg-white/10"
            >
              <RotateCcw size={13} />
              <span>Reset</span>
            </button>

            <button
              type="button"
              onClick={() => setMirrorX((v) => !v)}
              title="Mirror horizontally for glass rigs (M)"
              className={`inline-flex items-center gap-1 rounded-[4px] border px-2 py-1.5 text-[11.5px] transition-colors ${
                mirrorX
                  ? "border-butter bg-butter/20 text-butter"
                  : "border-white/15 text-[#E6DFD8] hover:bg-white/10"
              }`}
            >
              <FlipHorizontal2 size={13} />
              <span>Flip X</span>
            </button>

            <button
              type="button"
              onClick={() => setFlipY((v) => !v)}
              title="Flip vertically for inverted rigs"
              className={`inline-flex items-center gap-1 rounded-[4px] border px-2 py-1.5 text-[11.5px] transition-colors ${
                flipY
                  ? "border-butter bg-butter/20 text-butter"
                  : "border-white/15 text-[#E6DFD8] hover:bg-white/10"
              }`}
            >
              <FlipVertical2 size={13} />
              <span>Flip Y</span>
            </button>

            <button
              type="button"
              onClick={() => setUseCountdown((v) => !v)}
              title="3-2-1 Countdown before scrolling"
              className={`inline-flex items-center gap-1 rounded-[4px] border px-2 py-1.5 text-[11.5px] transition-colors ${
                useCountdown
                  ? "border-butter bg-butter/20 text-butter"
                  : "border-white/15 text-[#E6DFD8] hover:bg-white/10"
              }`}
            >
              <Timer size={13} />
              <span>3-2-1</span>
            </button>

            <div className="flex items-center gap-1 rounded-[4px] border border-white/15 p-0.5 text-[10.5px]">
              {(
                [
                  { id: "dark", label: "Dark" },
                  { id: "contrast", label: "Hi-Con" },
                  { id: "light", label: "Paper" },
                ] as const
              ).map((th) => (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => setPrompterTheme(th.id)}
                  className={`rounded px-1.5 py-0.5 font-mono ${
                    prompterTheme === th.id
                      ? "bg-butter font-semibold text-butter-ink"
                      : "text-[#BDB4AC] hover:text-white"
                  }`}
                >
                  {th.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[11.5px] text-[#BDB4AC]">
            <label className="flex items-center gap-2">
              <span className="font-mono">WPM</span>
              <input
                type="range"
                min={70}
                max={240}
                step={5}
                value={wpm}
                onChange={(e) => setWpm(Number(e.target.value))}
                className="w-24"
              />
              <span className="w-8 tabular-nums font-mono text-white">
                {wpm}
              </span>
            </label>

            <label className="flex items-center gap-2">
              <span className="font-mono">Size</span>
              <input
                type="range"
                min={26}
                max={74}
                step={2}
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
                className="w-20"
              />
              <span className="w-7 tabular-nums font-mono text-white">
                {fontSize}
              </span>
            </label>

            <label className="hidden items-center gap-2 sm:flex">
              <span className="font-mono">Leading</span>
              <input
                type="range"
                min={1.2}
                max={2.0}
                step={0.08}
                value={lineHeight}
                onChange={(e) => setLineHeight(Number(e.target.value))}
                className="w-16"
              />
            </label>

            <label className="hidden items-center gap-2 md:flex">
              <span className="font-mono">Width</span>
              <input
                type="range"
                min={45}
                max={94}
                step={2}
                value={columnWidth}
                onChange={(e) => setColumnWidth(Number(e.target.value))}
                className="w-16"
              />
            </label>

            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={showGuide}
                onChange={(e) => setShowGuide(e.target.checked)}
              />
              <span>Eye-line</span>
            </label>

            <button
              type="button"
              onClick={handleToggleFullscreen}
              title="Fullscreen (F)"
              className="rounded-[4px] border border-white/15 p-1.5 text-[#E6DFD8] hover:bg-white/10"
            >
              {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>
          </div>
        </div>

        {/* Eye-Line Reading Guide */}
        {showGuide && (
          <div className="pointer-events-none absolute inset-x-0 top-[34%] z-10 flex items-center justify-between border-y border-butter/35 bg-butter/[0.06] px-4 py-7">
            <span className="h-0 w-0 border-y-[6px] border-l-[9px] border-y-transparent border-l-butter" />
            <span className="h-0 w-0 border-y-[6px] border-r-[9px] border-y-transparent border-r-butter" />
          </div>
        )}

        {/* Scrolling Script Viewport */}
        <div
          ref={scrollRef}
          onScroll={updateScrollProgress}
          className="relative z-10 flex-1 overflow-y-auto px-6 py-28"
        >
          <div
            style={{
              maxWidth: `${columnWidth}%`,
              fontSize: `${fontSize}px`,
              lineHeight,
              transform: `${mirrorX ? "scaleX(-1)" : ""} ${
                flipY ? "scaleY(-1)" : ""
              }`.trim() || undefined,
            }}
            className={`mx-auto space-y-6 font-semibold tracking-tight select-none ${
              prompterTheme === "contrast"
                ? "text-[#FFE169]"
                : prompterTheme === "light"
                  ? "text-[#171311]"
                  : "text-[#F6F1EC]"
            }`}
          >
            {paragraphs.map((tokens, pIdx) => (
              <p key={pIdx} className="min-h-[0.6em]">
                {tokens.map((tok, tIdx) =>
                  tok.type === "cue" ? (
                    <span
                      key={tIdx}
                      className="mx-1 inline-block rounded-[4px] border border-butter/40 bg-butter/20 px-2 py-0.5 align-middle font-mono text-[0.42em] font-semibold tracking-wider text-butter"
                    >
                      {tok.value}
                    </span>
                  ) : (
                    <span key={tIdx}>{tok.value}</span>
                  )
                )}
              </p>
            ))}
            <div className="h-64" />
          </div>
        </div>

        {/* Shortcut Footer */}
        <div className="relative z-20 flex items-center justify-between border-t border-white/10 bg-[#141210]/90 px-4 py-1.5 font-mono text-[10.5px] text-[#8E857D]">
          <span>Space: Play/Pause · ↑/↓: Speed · R: Reset · M: Mirror · F: Fullscreen</span>
          <span>100% Local · Zero Upload</span>
        </div>
      </div>

      {/* Script Editor */}
      <div className="rounded-[6px] border border-hairline bg-surface p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-semibold text-ink">
            Script Editor
          </span>
          <span className="font-mono text-[11px] text-ink-subtle">
            Wrap cues in [BRACKETS] like [PAUSE] or [B-ROLL]
          </span>
        </div>
        <textarea
          value={script}
          onChange={(e) => setScript(e.target.value)}
          rows={7}
          className="w-full rounded-[5px] border border-hairline bg-canvas p-3 text-[13px] leading-relaxed text-ink outline-none focus:border-butter"
          placeholder="Paste your YouTube, Reels, or podcast script here..."
        />
      </div>
    </div>
  );
}
