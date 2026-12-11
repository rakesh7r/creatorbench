"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Download,
  FileText,
  Film,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  StepBack,
  StepForward,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  addCueAtTime,
  CAPTION_STYLE_PRESETS,
  DEFAULT_CAPTION_STYLE,
  deleteCue,
  drawCaptionOverlay,
  drawStudioPreviewBackdrop,
  formatCompactTime,
  getActiveCue,
  parseSubtitleFile,
  pickSupportedWebmMimeType,
  SAMPLE_CAPTION_CUES,
  serializeSrt,
  serializeVtt,
  updateCue,
  type CaptionCue,
  type CaptionStyleConfig,
  type CaptionStyleId,
} from "@/lib/caption-burner";
import type { IncomingPayload } from "@/types/workbench";

interface CaptionBurnerToolViewProps {
  incomingPayload: IncomingPayload | null;
  onRunComplete: () => void;
}

const TEXT_SWATCHES = ["#FFFFFF", "#FFF3B0", "#F4EFEA", "#110F0E"];
const ACCENT_SWATCHES = ["#FACC15", "#DF8457", "#A9BA8A", "#110F0E", "#2563EB"];

function triggerTextDownload(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function getBaseFileName(fileName: string): string {
  if (!fileName) return "captioned-video";
  return fileName.replace(/\.[^.]+$/, "") || "captioned-video";
}

export function CaptionBurnerToolView({
  incomingPayload,
  onRunComplete,
}: CaptionBurnerToolViewProps) {
  const [videoUrl, setVideoUrl] = useState<string | null>(() =>
    incomingPayload?.kind === "video" && incomingPayload.file
      ? URL.createObjectURL(incomingPayload.file)
      : null
  );
  const [videoName, setVideoName] = useState<string>(() =>
    incomingPayload?.kind === "video" && incomingPayload.file
      ? incomingPayload.file.name
      : ""
  );
  const [videoDims, setVideoDims] = useState<{ width: number; height: number }>(
    { width: 1280, height: 720 }
  );
  const [cues, setCues] = useState<CaptionCue[]>(() => {
    if ((incomingPayload?.kind === "text" || incomingPayload?.kind === "subtitle") && incomingPayload.text) {
      const parsed = parseSubtitleFile(incomingPayload.text, incomingPayload.file?.name);
      if (parsed.length > 0) return parsed;
    }
    return SAMPLE_CAPTION_CUES;
  });
  const [styleConfig, setStyleConfig] = useState<CaptionStyleConfig>(
    DEFAULT_CAPTION_STYLE
  );

  const [currentTime, setCurrentTime] = useState(0.5);
  const [duration, setDuration] = useState(12.5);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isBurning, setIsBurning] = useState(false);
  const [burnProgress, setBurnProgress] = useState(0);
  const [burnedUrl, setBurnedUrl] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const subtitleInputRef = useRef<HTMLInputElement>(null);

  // Audio capture refs (reused across burns so createMediaElementSource is only called once)
  const audioCtxRef = useRef<AudioContext | null>(null);
  const mediaSourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const audioDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const burnCancelRef = useRef(false);

  // Latest state refs for smooth rAF drawing
  const cuesRef = useRef(cues);
  const styleRef = useRef(styleConfig);
  const durationRef = useRef(duration);
  const videoUrlRef = useRef(videoUrl);

  useEffect(() => {
    cuesRef.current = cues;
  }, [cues]);

  useEffect(() => {
    styleRef.current = styleConfig;
  }, [styleConfig]);

  useEffect(() => {
    durationRef.current = duration;
  }, [duration]);

  useEffect(() => {
    videoUrlRef.current = videoUrl;
  }, [videoUrl]);

  // Revoke object URLs on unmount or replacement
  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  useEffect(() => {
    return () => {
      if (burnedUrl) URL.revokeObjectURL(burnedUrl);
    };
  }, [burnedUrl]);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  const renderCanvasFrame = useCallback((timeSec: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const video = videoRef.current;
    const hasVideo = Boolean(videoUrlRef.current && video && video.readyState >= 2);

    if (hasVideo && video) {
      const targetW = video.videoWidth || 1280;
      const targetH = video.videoHeight || 720;
      // Cap canvas at 1920px on longest side for smooth 30fps burning
      const maxEdge = 1920;
      const scale = Math.min(1, maxEdge / Math.max(targetW, targetH));
      const w = Math.max(2, Math.round((targetW * scale) / 2) * 2);
      const h = Math.max(2, Math.round((targetH * scale) / 2) * 2);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.drawImage(video, 0, 0, w, h);
    } else {
      if (canvas.width !== 1280 || canvas.height !== 720) {
        canvas.width = 1280;
        canvas.height = 720;
      }
      drawStudioPreviewBackdrop(
        ctx,
        canvas.width,
        canvas.height,
        timeSec,
        durationRef.current
      );
    }

    const active = getActiveCue(cuesRef.current, timeSec);
    drawCaptionOverlay(
      ctx,
      canvas.width,
      canvas.height,
      active,
      styleRef.current,
      timeSec
    );
  }, []);

  // Re-render frame whenever paused state, cues, style, or time changes
  useEffect(() => {
    if (isPlaying || isBurning) return;
    renderCanvasFrame(currentTime);
  }, [currentTime, cues, styleConfig, videoUrl, videoDims, isPlaying, isBurning, renderCanvasFrame]);

  // Playback loop (works both with a real <video> and in studio preview mode)
  useEffect(() => {
    if (!isPlaying || isBurning) return;
    let rafId = 0;
    let lastPerf = performance.now();

    const tick = (now: number) => {
      const video = videoRef.current;
      if (videoUrlRef.current && video) {
        const t = video.currentTime;
        setCurrentTime(t);
        renderCanvasFrame(t);
        if (!video.paused && !video.ended) {
          rafId = requestAnimationFrame(tick);
        } else {
          setIsPlaying(false);
        }
      } else {
        const dt = (now - lastPerf) / 1000;
        lastPerf = now;
        setCurrentTime((prev) => {
          const next = prev + dt;
          if (next >= durationRef.current) {
            setIsPlaying(false);
            renderCanvasFrame(durationRef.current);
            return durationRef.current;
          }
          renderCanvasFrame(next);
          return next;
        });
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, isBurning, renderCanvasFrame]);

  const handleLoadVideo = (file: File) => {
    if (isBurning) return;
    const nextUrl = URL.createObjectURL(file);
    setIsPlaying(false);
    setVideoUrl(nextUrl);
    setVideoName(file.name);
    setCurrentTime(0);
    setBurnedUrl(null);
    setStatusMessage(`Loaded ${file.name} locally`);
  };

  const handleImportSubtitles = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseSubtitleFile(text, file.name);
      if (parsed.length === 0) {
        setStatusMessage("No valid SRT or VTT cues found in that file.");
        return;
      }
      setCues(parsed);
      setStatusMessage(`Imported ${parsed.length} cues from ${file.name}`);
    } catch {
      setStatusMessage("Could not read subtitle file.");
    }
  };

  const handleDropOnStage = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (file.type.startsWith("video/")) {
      handleLoadVideo(file);
    } else if (
      file.name.toLowerCase().endsWith(".srt") ||
      file.name.toLowerCase().endsWith(".vtt")
    ) {
      void handleImportSubtitles(file);
    }
  };

  const handleTogglePlay = async () => {
    if (isBurning) return;
    const video = videoRef.current;
    if (videoUrl && video) {
      if (video.paused || video.ended) {
        if (video.ended) {
          video.currentTime = 0;
        }
        try {
          await video.play();
          setIsPlaying(true);
        } catch {
          setStatusMessage("Browser blocked playback. Click Play again.");
        }
      } else {
        video.pause();
        setIsPlaying(false);
      }
    } else {
      if (isPlaying) {
        setIsPlaying(false);
      } else {
        if (currentTime >= duration - 0.05) {
          setCurrentTime(0);
        }
        setIsPlaying(true);
      }
    }
  };

  const handleSeek = (nextTime: number) => {
    if (isBurning) return;
    const clamped = Math.max(0, Math.min(duration || 0, nextTime));
    const video = videoRef.current;
    if (videoUrl && video) {
      video.currentTime = clamped;
    }
    setCurrentTime(clamped);
    renderCanvasFrame(clamped);
  };

  const handleAddCueAtCurrentTime = () => {
    const { cues: nextCues } = addCueAtTime(
      cues,
      currentTime,
      2.4,
      "New caption line"
    );
    setCues(nextCues);
    setStatusMessage(`Added cue at ${formatCompactTime(currentTime)}`);
  };

  const handleSelectStyle = (styleId: CaptionStyleId) => {
    const preset = CAPTION_STYLE_PRESETS.find((p) => p.id === styleId);
    if (!preset) return;
    setStyleConfig({
      style: styleId,
      ...preset.defaults,
    });
  };

  const handleExportSrt = () => {
    const content = serializeSrt(cues);
    triggerTextDownload(
      content,
      `${getBaseFileName(videoName)}.srt`,
      "application/x-subrip;charset=utf-8"
    );
    onRunComplete();
    setStatusMessage(`Exported ${cues.length} cues as .srt`);
  };

  const handleExportVtt = () => {
    const content = serializeVtt(cues);
    triggerTextDownload(
      content,
      `${getBaseFileName(videoName)}.vtt`,
      "text/vtt;charset=utf-8"
    );
    onRunComplete();
    setStatusMessage(`Exported ${cues.length} cues as .vtt`);
  };

  const handleCancelBurn = () => {
    burnCancelRef.current = true;
    const video = videoRef.current;
    if (video) video.pause();
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  };

  const handleBurnWebm = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!videoUrl || !video || !canvas) {
      setStatusMessage("Load a local video first to burn captions into .webm.");
      return;
    }
    if (typeof MediaRecorder === "undefined") {
      setStatusMessage("MediaRecorder is not supported in this browser.");
      return;
    }

    burnCancelRef.current = false;
    setIsPlaying(false);
    setIsBurning(true);
    setBurnProgress(0);
    setBurnedUrl(null);
    setStatusMessage("Burning captions locally in real time...");

    video.pause();
    video.muted = false;
    setIsMuted(false);

    // Seek to 0 and wait for seeked event
    await new Promise<void>((resolve) => {
      if (Math.abs(video.currentTime) < 0.01) {
        resolve();
        return;
      }
      const onSeeked = () => {
        video.removeEventListener("seeked", onSeeked);
        resolve();
      };
      video.addEventListener("seeked", onSeeked, { once: true });
      video.currentTime = 0;
    });

    renderCanvasFrame(0);

    // Build combined stream: 30fps canvas video + optional video audio track
    const canvasStream = canvas.captureStream(30);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioContext();
      }
      if (audioCtxRef.current.state === "suspended") {
        await audioCtxRef.current.resume();
      }
      if (!mediaSourceRef.current) {
        mediaSourceRef.current =
          audioCtxRef.current.createMediaElementSource(video);
        audioDestRef.current =
          audioCtxRef.current.createMediaStreamDestination();
        mediaSourceRef.current.connect(audioDestRef.current);
        mediaSourceRef.current.connect(audioCtxRef.current.destination);
      }
      const audioTracks = audioDestRef.current?.stream.getAudioTracks() ?? [];
      tracks.push(...audioTracks);
    } catch {
      // Fallback gracefully to video-only burn if audio capture is unavailable
    }

    const combinedStream = new MediaStream(tracks);
    const mimeType = pickSupportedWebmMimeType();
    const chunks: Blob[] = [];
    const recorder = new MediaRecorder(combinedStream, {
      mimeType,
      videoBitsPerSecond: 6_000_000,
    });
    recorderRef.current = recorder;

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunks.push(ev.data);
      }
    };

    let rafId = 0;

    const cleanupAfterBurn = () => {
      cancelAnimationFrame(rafId);
      canvasStream.getTracks().forEach((t) => t.stop());
      recorderRef.current = null;
      setIsBurning(false);
    };

    recorder.onstop = () => {
      cleanupAfterBurn();
      if (burnCancelRef.current) {
        setBurnProgress(0);
        setStatusMessage("Caption burn cancelled.");
        return;
      }
      const blob = new Blob(chunks, { type: "video/webm" });
      const url = URL.createObjectURL(blob);
      setBurnedUrl(url);
      setBurnProgress(100);
      setStatusMessage("Burned video ready! Downloading .webm...");

      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${getBaseFileName(videoName)}-captioned.webm`;
      anchor.click();
      onRunComplete();
    };

    const drawLoop = () => {
      if (burnCancelRef.current) return;
      const t = video.currentTime;
      renderCanvasFrame(t);
      setCurrentTime(t);
      if (video.duration > 0) {
        setBurnProgress(Math.min(99, Math.round((t / video.duration) * 100)));
      }
      if (!video.ended && !video.paused) {
        rafId = requestAnimationFrame(drawLoop);
      }
    };

    const onEnded = () => {
      renderCanvasFrame(video.duration || video.currentTime);
      if (recorder.state !== "inactive") {
        recorder.stop();
      }
    };

    video.addEventListener("ended", onEnded, { once: true });

    try {
      recorder.start(250);
      await video.play();
      rafId = requestAnimationFrame(drawLoop);
    } catch {
      video.removeEventListener("ended", onEnded);
      if (recorder.state !== "inactive") {
        recorder.stop();
      } else {
        cleanupAfterBurn();
      }
      setStatusMessage("Could not start video burn. Try playing the video once first.");
    }
  };

  const activeCue = getActiveCue(cues, currentTime);

  return (
    <div className="mx-auto w-full max-w-[1260px] space-y-6 px-5 py-7 lg:px-9">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <div className="mb-1.5 flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-sage-border bg-sage-bg px-2 py-0.5 font-mono text-[10px] font-medium text-sage">
              <span className="h-1.5 w-1.5 rounded-full bg-sage" />
              100% IN-BROWSER
            </span>
            <span className="font-mono text-[11px] text-ink-subtle">
              SRT · VTT · WEBM
            </span>
          </div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">
            Caption &amp; Subtitle Burner
          </h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            Import SRT/VTT or write timed cues, style Hormozi-grade captions, and
            burn directly into video with zero uploads.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={videoInputRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime,video/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleLoadVideo(file);
              e.target.value = "";
            }}
            className="hidden"
          />
          <input
            ref={subtitleInputRef}
            type="file"
            accept=".srt,.vtt,text/vtt,application/x-subrip"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleImportSubtitles(file);
              e.target.value = "";
            }}
            className="hidden"
          />

          <button
            type="button"
            disabled={isBurning}
            onClick={() => videoInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-[5px] bg-butter px-3.5 py-2 text-[12.5px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover disabled:opacity-50"
          >
            <Film size={14} strokeWidth={2} />
            <span>{videoUrl ? "Replace Video" : "Load Video"}</span>
          </button>

          <button
            type="button"
            disabled={isBurning}
            onClick={() => subtitleInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-[5px] border border-hairline bg-surface px-3 py-2 text-[12.5px] font-medium text-ink transition-colors hover:border-hairline-strong hover:bg-surface-hover disabled:opacity-50"
          >
            <Upload size={13} />
            <span>Import SRT / VTT</span>
          </button>

          <button
            type="button"
            disabled={isBurning}
            onClick={() => {
              setCues(SAMPLE_CAPTION_CUES);
              setCurrentTime(0.5);
              setStatusMessage("Loaded sample creator cues");
            }}
            className="inline-flex items-center gap-1.5 rounded-[5px] border border-hairline bg-surface px-3 py-2 text-[12.5px] font-medium text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink disabled:opacity-50"
          >
            <Sparkles size={13} />
            <span>Sample Cues</span>
          </button>
        </div>
      </div>

      {/* Main 2-column studio layout */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* LEFT STAGE: Live Canvas Preview + Playback + Exports */}
        <section className="space-y-4 xl:col-span-7">
          {/* Hidden source video element driving canvas frames */}
          <video
            ref={videoRef}
            src={videoUrl ?? undefined}
            playsInline
            muted={isMuted}
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              const nextDur = Number.isFinite(v.duration) ? v.duration : 12.5;
              setDuration(nextDur);
              setVideoDims({
                width: v.videoWidth || 1280,
                height: v.videoHeight || 720,
              });
              renderCanvasFrame(0);
            }}
            onLoadedData={() => renderCanvasFrame(videoRef.current?.currentTime ?? 0)}
            onEnded={() => setIsPlaying(false)}
            className="hidden"
          />

          {/* Live Canvas Stage */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingOver(true);
            }}
            onDragLeave={() => setIsDraggingOver(false)}
            onDrop={handleDropOnStage}
            className={`relative overflow-hidden rounded-[6px] border transition-colors ${
              isDraggingOver
                ? "border-butter bg-surface-elevated"
                : "border-hairline bg-canvas"
            }`}
          >
            <div className="flex items-center justify-between border-b border-hairline bg-surface px-3.5 py-2 text-[11px]">
              <div className="flex items-center gap-2 truncate">
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    isBurning
                      ? "bg-butter animate-pulse"
                      : videoUrl
                        ? "bg-sage"
                        : "bg-ink-subtle"
                  }`}
                />
                <span className="truncate font-mono text-ink-muted">
                  {videoName || "Studio Preview (1280×720) — drop MP4/WebM/MOV or SRT/VTT"}
                </span>
              </div>
              <span className="shrink-0 font-mono text-ink-subtle tabular-nums">
                {videoUrl ? `${videoDims.width}×${videoDims.height}` : "DEMO"}
              </span>
            </div>

            <div className="relative flex aspect-video w-full items-center justify-center bg-[#0B0A09]">
              <canvas
                ref={canvasRef}
                className="max-h-[460px] w-full object-contain"
              />

              {isBurning && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/65 px-6 text-center backdrop-blur-[2px]">
                  <div className="w-full max-w-[320px] space-y-3 rounded-[6px] border border-hairline-strong bg-surface p-4">
                    <div className="flex items-center justify-between text-[12px] font-medium text-ink">
                      <span>Burning captions into WebM...</span>
                      <span className="font-mono tabular-nums text-butter">
                        {burnProgress}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-canvas">
                      <div
                        className="h-full bg-butter transition-all duration-150"
                        style={{ width: `${burnProgress}%` }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleCancelBurn}
                      className="inline-flex items-center gap-1.5 rounded-[4px] border border-hairline bg-canvas px-3 py-1 text-[11.5px] text-ink-muted hover:border-hairline-strong hover:text-ink"
                    >
                      <Square size={11} />
                      <span>Cancel Burn</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Playback & Timeline Scrubber */}
            <div className="space-y-3 border-t border-hairline bg-surface p-3.5">
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={Math.max(0.1, duration)}
                  step={0.05}
                  value={Math.min(currentTime, duration)}
                  disabled={isBurning}
                  onChange={(e) => handleSeek(Number(e.target.value))}
                  aria-label="Video timeline scrubber"
                  className="w-full cursor-pointer"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isBurning}
                    onClick={() => void handleTogglePlay()}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-[5px] bg-butter text-butter-ink transition-colors hover:bg-butter-hover disabled:opacity-50"
                    aria-label={isPlaying ? "Pause" : "Play"}
                  >
                    {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                  </button>

                  <button
                    type="button"
                    disabled={isBurning}
                    onClick={() => handleSeek(currentTime - 1)}
                    className="inline-flex h-8 items-center gap-1 rounded-[5px] border border-hairline bg-canvas px-2 text-[11px] font-mono text-ink-muted hover:border-hairline-strong hover:text-ink disabled:opacity-50"
                    title="Back 1 second"
                  >
                    <StepBack size={12} />
                    <span>1s</span>
                  </button>

                  <button
                    type="button"
                    disabled={isBurning}
                    onClick={() => handleSeek(currentTime + 1)}
                    className="inline-flex h-8 items-center gap-1 rounded-[5px] border border-hairline bg-canvas px-2 text-[11px] font-mono text-ink-muted hover:border-hairline-strong hover:text-ink disabled:opacity-50"
                    title="Forward 1 second"
                  >
                    <span>1s</span>
                    <StepForward size={12} />
                  </button>

                  {videoUrl && (
                    <button
                      type="button"
                      disabled={isBurning}
                      onClick={() => setIsMuted((m) => !m)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-[5px] border border-hairline bg-canvas text-ink-muted hover:border-hairline-strong hover:text-ink disabled:opacity-50"
                      aria-label={isMuted ? "Unmute" : "Mute"}
                    >
                      {isMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
                    </button>
                  )}

                  <span className="ml-1.5 font-mono text-[12px] tabular-nums text-ink-muted">
                    {formatCompactTime(currentTime)}
                    <span className="text-ink-subtle">
                      {" "}
                      / {formatCompactTime(duration)}
                    </span>
                  </span>
                </div>

                <button
                  type="button"
                  disabled={isBurning}
                  onClick={handleAddCueAtCurrentTime}
                  className="inline-flex items-center gap-1.5 rounded-[5px] border border-hairline-strong bg-canvas px-3 py-1.5 text-[12px] font-medium text-ink transition-colors hover:border-butter hover:text-butter disabled:opacity-50"
                >
                  <Plus size={13} />
                  <span>Add Cue at {formatCompactTime(currentTime)}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Export Actions Card */}
          <div className="rounded-[6px] border border-hairline bg-surface p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[13px] font-semibold tracking-display text-ink">
                  Export Captions &amp; Burned Video
                </h2>
                <p className="text-[11.5px] text-ink-muted">
                  Download clean subtitle files or burn styled captions directly
                  into a WebM video.
                </p>
              </div>
              <span className="font-mono text-[11px] text-sage">
                0 bytes uploaded
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={cues.length === 0 || isBurning}
                onClick={handleExportSrt}
                className="inline-flex items-center gap-1.5 rounded-[5px] border border-hairline bg-canvas px-3 py-2 text-[12.5px] font-medium text-ink transition-colors hover:border-hairline-strong hover:bg-surface-hover disabled:opacity-45"
              >
                <FileText size={13} />
                <span>Export .SRT</span>
              </button>

              <button
                type="button"
                disabled={cues.length === 0 || isBurning}
                onClick={handleExportVtt}
                className="inline-flex items-center gap-1.5 rounded-[5px] border border-hairline bg-canvas px-3 py-2 text-[12.5px] font-medium text-ink transition-colors hover:border-hairline-strong hover:bg-surface-hover disabled:opacity-45"
              >
                <FileText size={13} />
                <span>Export .VTT</span>
              </button>

              <button
                type="button"
                disabled={!videoUrl || isBurning}
                onClick={() => void handleBurnWebm()}
                className="inline-flex items-center gap-1.5 rounded-[5px] bg-butter px-4 py-2 text-[12.5px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover disabled:opacity-45"
              >
                <Download size={14} strokeWidth={2.2} />
                <span>
                  {isBurning
                    ? `Burning (${burnProgress}%)...`
                    : "Burn Captions into .WEBM"}
                </span>
              </button>
            </div>

            {statusMessage && (
              <div className="flex items-center justify-between rounded-[4px] border border-hairline bg-canvas px-3 py-2 text-[11.5px] text-ink-muted">
                <span>{statusMessage}</span>
                {burnedUrl && (
                  <a
                    href={burnedUrl}
                    download={`${getBaseFileName(videoName)}-captioned.webm`}
                    className="font-mono font-medium text-butter hover:underline"
                  >
                    Download again
                  </a>
                )}
              </div>
            )}
          </div>
        </section>

        {/* RIGHT PANEL: Style Controls + Timed Cues Editor */}
        <section className="space-y-4 xl:col-span-5">
          {/* Style Controls */}
          <div className="rounded-[6px] border border-hairline bg-surface p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[13px] font-semibold tracking-display text-ink">
                Caption Style
              </h2>
              <button
                type="button"
                onClick={() => setStyleConfig(DEFAULT_CAPTION_STYLE)}
                className="inline-flex items-center gap-1 text-[11px] text-ink-muted hover:text-ink"
              >
                <RotateCcw size={11} />
                <span>Reset</span>
              </button>
            </div>

            {/* 4 Creator Presets */}
            <div className="grid grid-cols-2 gap-2">
              {CAPTION_STYLE_PRESETS.map((preset) => {
                const selected = styleConfig.style === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectStyle(preset.id)}
                    className={`rounded-[5px] border p-2.5 text-left transition-colors ${
                      selected
                        ? "border-butter bg-surface-elevated"
                        : "border-hairline bg-canvas hover:border-hairline-strong"
                    }`}
                  >
                    <div className="text-[12px] font-semibold text-ink">
                      {preset.label}
                    </div>
                    <div className="mt-0.5 line-clamp-2 text-[10.5px] leading-[1.35] text-ink-muted">
                      {preset.desc}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Sliders */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-ink-muted">Font Size</span>
                  <span className="font-mono tabular-nums text-ink">
                    {styleConfig.fontSize}px
                  </span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={72}
                  value={styleConfig.fontSize}
                  onChange={(e) =>
                    setStyleConfig((prev) => ({
                      ...prev,
                      fontSize: Number(e.target.value),
                    }))
                  }
                  className="w-full"
                />
              </label>

              <label className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-ink-muted">Vertical Pos</span>
                  <span className="font-mono tabular-nums text-ink">
                    {styleConfig.verticalPosition}%
                  </span>
                </div>
                <input
                  type="range"
                  min={12}
                  max={92}
                  value={styleConfig.verticalPosition}
                  onChange={(e) =>
                    setStyleConfig((prev) => ({
                      ...prev,
                      verticalPosition: Number(e.target.value),
                    }))
                  }
                  className="w-full"
                />
              </label>

              <label className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-ink-muted">Max Width</span>
                  <span className="font-mono tabular-nums text-ink">
                    {styleConfig.maxWidthPercent}%
                  </span>
                </div>
                <input
                  type="range"
                  min={45}
                  max={95}
                  value={styleConfig.maxWidthPercent}
                  onChange={(e) =>
                    setStyleConfig((prev) => ({
                      ...prev,
                      maxWidthPercent: Number(e.target.value),
                    }))
                  }
                  className="w-full"
                />
              </label>
            </div>

            {/* Colors */}
            <div className="grid grid-cols-2 gap-3 border-t border-hairline pt-3">
              <div className="space-y-1.5">
                <span className="block text-[11px] text-ink-muted">
                  Text Color
                </span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={styleConfig.textColor}
                    onChange={(e) =>
                      setStyleConfig((prev) => ({
                        ...prev,
                        textColor: e.target.value,
                      }))
                    }
                    className="h-6 w-7 cursor-pointer rounded border border-hairline bg-transparent p-0.5"
                    aria-label="Caption text color"
                  />
                  {TEXT_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() =>
                        setStyleConfig((prev) => ({ ...prev, textColor: hex }))
                      }
                      className={`h-5 w-5 rounded-[3px] border ${
                        styleConfig.textColor.toLowerCase() === hex.toLowerCase()
                          ? "border-butter scale-110"
                          : "border-hairline-strong"
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label={`Set text color ${hex}`}
                    />
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-[11px] text-ink-muted">
                  {styleConfig.style === "bold-pop"
                    ? "Word Pop Highlight"
                    : "Pill / Backdrop"}
                </span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={styleConfig.accentColor}
                    onChange={(e) =>
                      setStyleConfig((prev) => ({
                        ...prev,
                        accentColor: e.target.value,
                      }))
                    }
                    className="h-6 w-7 cursor-pointer rounded border border-hairline bg-transparent p-0.5"
                    aria-label="Caption highlight or pill color"
                  />
                  {ACCENT_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() =>
                        setStyleConfig((prev) => ({
                          ...prev,
                          accentColor: hex,
                        }))
                      }
                      className={`h-5 w-5 rounded-[3px] border ${
                        styleConfig.accentColor.toLowerCase() ===
                        hex.toLowerCase()
                          ? "border-butter scale-110"
                          : "border-hairline-strong"
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label={`Set highlight color ${hex}`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Timed Cues Editor */}
          <div className="overflow-hidden rounded-[6px] border border-hairline bg-surface">
            <div className="flex items-center justify-between border-b border-hairline px-4 py-3">
              <div className="flex items-center gap-2">
                <h2 className="text-[13px] font-semibold tracking-display text-ink">
                  Timed Cues
                </h2>
                <span className="rounded border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-ink-muted">
                  {cues.length}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isBurning}
                  onClick={handleAddCueAtCurrentTime}
                  className="inline-flex items-center gap-1 rounded-[4px] bg-butter px-2 py-1 text-[11px] font-semibold text-butter-ink hover:bg-butter-hover disabled:opacity-50"
                >
                  <Plus size={12} />
                  <span>Add</span>
                </button>
                {cues.length > 0 && (
                  <button
                    type="button"
                    disabled={isBurning}
                    onClick={() => setCues([])}
                    className="text-[11px] text-ink-subtle hover:text-ink disabled:opacity-50"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className="max-h-[420px] space-y-2 overflow-y-auto p-3">
              {cues.length === 0 ? (
                <div className="rounded-[5px] border border-dashed border-hairline bg-canvas py-10 text-center">
                  <p className="text-[12.5px] text-ink-muted">
                    No captions yet. Add a cue at the playhead or import an
                    .SRT/.VTT file.
                  </p>
                  <button
                    type="button"
                    onClick={() => setCues(SAMPLE_CAPTION_CUES)}
                    className="mt-3 rounded-[4px] border border-hairline bg-surface px-3 py-1.5 text-[11.5px] font-medium text-ink hover:border-hairline-strong"
                  >
                    Load Sample Cues
                  </button>
                </div>
              ) : (
                cues.map((cue, idx) => {
                  const isActive = activeCue?.id === cue.id;
                  return (
                    <div
                      key={cue.id}
                      className={`rounded-[5px] border p-2.5 transition-colors ${
                        isActive
                          ? "border-butter/70 bg-surface-elevated"
                          : "border-hairline bg-canvas"
                      }`}
                    >
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSeek(cue.start)}
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums transition-colors ${
                              isActive
                                ? "bg-butter text-butter-ink font-semibold"
                                : "border border-hairline bg-surface text-ink-muted hover:text-ink"
                            }`}
                            title="Jump playhead to cue start"
                          >
                            #{idx + 1}
                          </button>

                          <label className="flex items-center gap-1 text-[10.5px] text-ink-subtle">
                            <span>In</span>
                            <input
                              type="number"
                              min={0}
                              step={0.1}
                              value={cue.start}
                              onChange={(e) =>
                                setCues((prev) =>
                                  updateCue(prev, cue.id, {
                                    start: Number(e.target.value),
                                  })
                                )
                              }
                              className="w-[62px] rounded border border-hairline bg-surface px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-ink outline-none focus:border-butter"
                            />
                          </label>

                          <label className="flex items-center gap-1 text-[10.5px] text-ink-subtle">
                            <span>Out</span>
                            <input
                              type="number"
                              min={0.1}
                              step={0.1}
                              value={cue.end}
                              onChange={(e) =>
                                setCues((prev) =>
                                  updateCue(prev, cue.id, {
                                    end: Number(e.target.value),
                                  })
                                )
                              }
                              className="w-[62px] rounded border border-hairline bg-surface px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-ink outline-none focus:border-butter"
                            />
                          </label>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setCues((prev) => deleteCue(prev, cue.id))
                          }
                          aria-label={`Delete cue ${idx + 1}`}
                          className="rounded p-1 text-ink-subtle transition-colors hover:bg-surface-hover hover:text-ink"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>

                      <textarea
                        rows={2}
                        value={cue.text}
                        onChange={(e) =>
                          setCues((prev) =>
                            updateCue(prev, cue.id, { text: e.target.value })
                          )
                        }
                        placeholder="Type caption text..."
                        className="w-full resize-none rounded-[4px] border border-hairline bg-surface px-2.5 py-1.5 text-[12.5px] leading-[1.45] text-ink placeholder:text-ink-subtle outline-none focus:border-butter"
                      />
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
