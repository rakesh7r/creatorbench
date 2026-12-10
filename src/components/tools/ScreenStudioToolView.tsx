"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  Circle,
  Download,
  ImagePlus,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  Pause,
  Play,
  RotateCcw,
  Square,
  Timer,
  X,
} from "lucide-react";
import {
  drawScreenStudioFrame,
  formatRecordClock,
  getResolutionDimensions,
  mixRecordingAudioStreams,
  SCREEN_BACKDROP_PRESETS,
  type RecordingResolution,
  type ScreenBackdropMode,
  type ScreenBackdropPreset,
  type WebcamCorner,
  type WebcamShape,
} from "@/lib/screen-studio";

interface ScreenStudioToolViewProps {
  onRunComplete: () => void;
}

export function ScreenStudioToolView({
  onRunComplete,
}: ScreenStudioToolViewProps) {
  // Capture state
  const [screenActive, setScreenActive] = useState(false);
  const [webcamActive, setWebcamActive] = useState(false);
  const [micActive, setMicActive] = useState(true);
  const [resolution, setResolution] = useState<RecordingResolution>("1080p");
  const [useCountdown, setUseCountdown] = useState(true);
  const [countdown, setCountdown] = useState<number | null>(null);

  // Recording state
  const [recordingState, setRecordingState] = useState<
    "idle" | "recording" | "paused"
  >("idle");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Styling controls
  const [backdropMode, setBackdropMode] =
    useState<ScreenBackdropMode>("preset");
  const [preset, setPreset] = useState<ScreenBackdropPreset>(
    SCREEN_BACKDROP_PRESETS[0]
  );
  const [customStart, setCustomStart] = useState("#1C1412");
  const [customEnd, setCustomEnd] = useState("#DF8457");
  const [bgImage, setBgImage] = useState<HTMLImageElement | null>(null);
  const [bgBlur, setBgBlur] = useState(6);
  const [bgDim, setBgDim] = useState(0.2);

  const [padding, setPadding] = useState(52);
  const [borderRadius, setBorderRadius] = useState(14);
  const [shadowDepth, setShadowDepth] = useState(28);

  const [webcamCorner, setWebcamCorner] =
    useState<WebcamCorner>("bottom-left");
  const [webcamShape, setWebcamShape] = useState<WebcamShape>("circle");
  const [webcamSizePct, setWebcamSizePct] = useState(22);
  const [mirrorWebcam, setMirrorWebcam] = useState(true);
  const [accentRingColor, setAccentRingColor] = useState("#DF8457");

  // Media refs
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bgInputRef = useRef<HTMLInputElement>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const webcamVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const webcamStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  // Keep latest render parameters in a ref so the 30fps compositor loop never restarts
  const renderConfigRef = useRef({
    showWebcam: webcamActive,
    backdropMode,
    preset,
    customStart,
    customEnd,
    bgImage,
    bgBlur,
    bgDim,
    padding,
    borderRadius,
    shadowDepth,
    webcamCorner,
    webcamShape,
    webcamSizePct,
    mirrorWebcam,
    accentRingColor,
  });

  useEffect(() => {
    renderConfigRef.current = {
      showWebcam: webcamActive,
      backdropMode,
      preset,
      customStart,
      customEnd,
      bgImage,
      bgBlur,
      bgDim,
      padding,
      borderRadius,
      shadowDepth,
      webcamCorner,
      webcamShape,
      webcamSizePct,
      mirrorWebcam,
      accentRingColor,
    };
  }, [
    webcamActive,
    backdropMode,
    preset,
    customStart,
    customEnd,
    bgImage,
    bgBlur,
    bgDim,
    padding,
    borderRadius,
    shadowDepth,
    webcamCorner,
    webcamShape,
    webcamSizePct,
    mirrorWebcam,
    accentRingColor,
  ]);

  // Continuous compositor loop (runs smoothly at ~30fps)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { width, height } = getResolutionDimensions(resolution);
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let lastDraw = 0;

    const loop = (now: number) => {
      if (now - lastDraw >= 32) {
        lastDraw = now;
        const cfg = renderConfigRef.current;
        drawScreenStudioFrame(ctx, {
          width,
          height,
          screenVideo: screenVideoRef.current,
          webcamVideo: webcamVideoRef.current,
          ...cfg,
        });
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [resolution]);

  // Recording clock
  useEffect(() => {
    if (recordingState !== "recording") return;
    const id = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [recordingState]);

  const stopScreen = useCallback(() => {
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = null;
      screenVideoRef.current = null;
    }
    setScreenActive(false);
  }, []);

  const stopWebcam = useCallback(() => {
    webcamStreamRef.current?.getTracks().forEach((t) => t.stop());
    webcamStreamRef.current = null;
    if (webcamVideoRef.current) {
      webcamVideoRef.current.srcObject = null;
      webcamVideoRef.current = null;
    }
    setWebcamActive(false);
  }, []);

  const stopMic = useCallback(() => {
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;
  }, []);

  // Cleanup all streams on unmount
  useEffect(() => {
    return () => {
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
      audioCtxRef.current?.close().catch(() => {});
      stopScreen();
      stopWebcam();
      stopMic();
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleToggleScreen = async () => {
    setErrorMsg(null);
    if (screenActive) {
      stopScreen();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30, max: 60 } },
        audio: true,
      });
      const videoEl = document.createElement("video");
      videoEl.srcObject = stream;
      videoEl.muted = true;
      videoEl.playsInline = true;
      await videoEl.play();

      stream.getVideoTracks()[0]?.addEventListener("ended", () => {
        stopScreen();
      });

      screenStreamRef.current = stream;
      screenVideoRef.current = videoEl;
      setScreenActive(true);
      if (recordedUrl) {
        URL.revokeObjectURL(recordedUrl);
        setRecordedUrl(null);
      }
    } catch {
      setErrorMsg("Screen capture cancelled or permission denied.");
    }
  };

  const handleToggleWebcam = async () => {
    setErrorMsg(null);
    if (webcamActive) {
      stopWebcam();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 640 } },
        audio: false,
      });
      const videoEl = document.createElement("video");
      videoEl.srcObject = stream;
      videoEl.muted = true;
      videoEl.playsInline = true;
      await videoEl.play();

      webcamStreamRef.current = stream;
      webcamVideoRef.current = videoEl;
      setWebcamActive(true);
    } catch {
      setErrorMsg("Webcam permission denied.");
    }
  };

  const beginActualRecording = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setErrorMsg(null);

    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }

    // Acquire microphone stream if mic toggle is enabled
    let activeMic: MediaStream | null = null;
    if (micActive) {
      try {
        activeMic = await navigator.mediaDevices.getUserMedia({ audio: true });
        micStreamRef.current = activeMic;
      } catch {
        setErrorMsg("Mic unavailable — recording video without microphone.");
      }
    }

    const canvasStream = canvas.captureStream(30);
    const mixed = mixRecordingAudioStreams(screenStreamRef.current, activeMic);
    audioCtxRef.current = mixed.audioContext;

    const combined = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...mixed.tracks,
    ]);

    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
      ? "video/webm;codecs=vp9,opus"
      : MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
        ? "video/webm;codecs=vp8,opus"
        : "video/webm";

    chunksRef.current = [];
    const recorder = new MediaRecorder(combined, {
      mimeType,
      videoBitsPerSecond: resolution === "1080p" ? 6_000_000 : 3_500_000,
    });

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };

    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: "video/webm" });
      setRecordedUrl(URL.createObjectURL(blob));
      setRecordingState("idle");
      audioCtxRef.current?.close().catch(() => {});
      audioCtxRef.current = null;
      stopMic();
      onRunComplete();
    };

    recorderRef.current = recorder;
    setElapsedSec(0);
    recorder.start(250);
    setRecordingState("recording");
  }, [micActive, onRunComplete, recordedUrl, resolution, stopMic]);

  // Countdown handler
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      const id = window.setTimeout(() => {
        setCountdown(null);
        beginActualRecording();
      }, 0);
      return () => window.clearTimeout(id);
    }
    const id = window.setTimeout(() => {
      setCountdown((c) => (c !== null ? c - 1 : null));
    }, 850);
    return () => window.clearTimeout(id);
  }, [countdown, beginActualRecording]);

  const handleStartRecordClick = () => {
    if (!screenActive && !webcamActive) {
      setErrorMsg("Select “Share Screen” or enable “Webcam” first.");
      return;
    }
    if (useCountdown) {
      setCountdown(3);
    } else {
      beginActualRecording();
    }
  };

  const handlePauseResume = () => {
    const rec = recorderRef.current;
    if (!rec) return;
    if (rec.state === "recording") {
      rec.pause();
      setRecordingState("paused");
    } else if (rec.state === "paused") {
      rec.resume();
      setRecordingState("recording");
    }
  };

  const handleStopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  };

  const handleBgImageUpload = (file: File) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => setBgImage(img);
    img.src = url;
  };

  const isBusy = recordingState !== "idle" || countdown !== null;

  return (
    <div className="mx-auto w-full max-w-[1180px] space-y-5 px-5 py-7 lg:px-9">
      {/* Header & Capture Controls */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">
            Screen &amp; Webcam Studio
          </h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            Record Loom &amp; Screen Studio-style product demos with custom
            backdrops, rounded frames, and webcam bubbles — no 5-min cap.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isBusy}
            onClick={handleToggleScreen}
            className={`inline-flex items-center gap-1.5 rounded-[5px] border px-3 py-2 text-[12px] font-medium transition-colors disabled:opacity-45 ${
              screenActive
                ? "border-sage-border bg-sage-bg text-sage"
                : "border-hairline bg-surface text-ink hover:border-hairline-strong"
            }`}
          >
            {screenActive ? <MonitorOff size={13} /> : <Monitor size={13} />}
            <span>{screenActive ? "Stop Screen" : "Share Screen"}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleWebcam}
            className={`inline-flex items-center gap-1.5 rounded-[5px] border px-3 py-2 text-[12px] font-medium transition-colors ${
              webcamActive
                ? "border-sage-border bg-sage-bg text-sage"
                : "border-hairline bg-surface text-ink hover:border-hairline-strong"
            }`}
          >
            {webcamActive ? <CameraOff size={13} /> : <Camera size={13} />}
            <span>{webcamActive ? "Webcam On" : "Webcam"}</span>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => setMicActive((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-[5px] border px-3 py-2 text-[12px] font-medium transition-colors disabled:opacity-45 ${
              micActive
                ? "border-hairline-strong bg-surface text-ink"
                : "border-hairline bg-surface text-ink-muted"
            }`}
          >
            {micActive ? <Mic size={13} className="text-butter" /> : <MicOff size={13} />}
            <span>{micActive ? "Mic On" : "Mic Muted"}</span>
          </button>

          {recordingState === "idle" ? (
            <button
              type="button"
              disabled={countdown !== null}
              onClick={handleStartRecordClick}
              className="inline-flex items-center gap-1.5 rounded-[5px] bg-butter px-4 py-2 text-[12px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover active:scale-[0.99] disabled:opacity-50"
            >
              <Circle size={11} className="fill-current" />
              <span>Start Recording</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePauseResume}
                className="inline-flex items-center gap-1.5 rounded-[5px] border border-hairline-strong bg-surface px-3 py-2 text-[12px] font-medium text-ink hover:bg-surface-hover"
              >
                {recordingState === "paused" ? (
                  <Play size={12} />
                ) : (
                  <Pause size={12} />
                )}
                <span>{recordingState === "paused" ? "Resume" : "Pause"}</span>
              </button>
              <button
                type="button"
                onClick={handleStopRecording}
                className="inline-flex items-center gap-1.5 rounded-[5px] bg-red-500 px-3.5 py-2 text-[12px] font-semibold text-white hover:bg-red-600"
              >
                <Square size={11} className="fill-current" />
                <span className="tabular-nums font-mono">
                  Stop ({formatRecordClock(elapsedSec)})
                </span>
              </button>
            </div>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-[5px] border border-hairline-strong bg-surface px-3.5 py-2.5 text-[12px] text-butter">
          {errorMsg}
        </div>
      )}

      {/* Main Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Control Dock */}
        <div className="space-y-4 lg:col-span-4">
          {/* Backdrop Card */}
          <div className="space-y-3.5 rounded-[6px] border border-hairline bg-surface p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                Studio Backdrop
              </span>
              <div className="flex gap-1">
                {(["1080p", "720p"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    disabled={isBusy}
                    onClick={() => setResolution(r)}
                    className={`rounded border px-2 py-0.5 font-mono text-[10.5px] disabled:opacity-45 ${
                      resolution === r
                        ? "border-butter bg-butter font-semibold text-butter-ink"
                        : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: "preset", label: "Presets" },
                  { id: "custom-gradient", label: "Gradient" },
                  { id: "image", label: "Wallpaper" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setBackdropMode(m.id)}
                  className={`rounded-[4px] border py-1.5 text-[11px] font-medium ${
                    backdropMode === m.id
                      ? "border-butter bg-butter font-semibold text-butter-ink"
                      : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {backdropMode === "preset" && (
              <div className="grid grid-cols-3 gap-1.5">
                {SCREEN_BACKDROP_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPreset(p)}
                    className={`flex flex-col items-center gap-1 rounded-[4px] border p-1.5 text-[10px] ${
                      preset.id === p.id
                        ? "border-butter bg-surface-elevated text-ink"
                        : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                    }`}
                  >
                    <span
                      className="h-5 w-full rounded-[3px]"
                      style={{
                        background: `linear-gradient(135deg, ${p.start}, ${p.end})`,
                      }}
                    />
                    <span>{p.label}</span>
                  </button>
                ))}
              </div>
            )}

            {backdropMode === "custom-gradient" && (
              <div className="grid grid-cols-2 gap-2.5 rounded-[5px] border border-hairline bg-canvas p-2.5 text-[11.5px]">
                <label className="flex items-center justify-between text-ink-muted">
                  <span>Start</span>
                  <input
                    type="color"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                    className="h-6 w-8 cursor-pointer bg-transparent"
                  />
                </label>
                <label className="flex items-center justify-between text-ink-muted">
                  <span>End</span>
                  <input
                    type="color"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    className="h-6 w-8 cursor-pointer bg-transparent"
                  />
                </label>
              </div>
            )}

            {backdropMode === "image" && (
              <div className="space-y-2.5 rounded-[5px] border border-hairline bg-canvas p-2.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => bgInputRef.current?.click()}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[4px] border border-hairline bg-surface py-1.5 text-[11.5px] text-ink hover:border-butter"
                  >
                    <ImagePlus size={12} />
                    <span>{bgImage ? "Swap Wallpaper" : "Upload Wallpaper"}</span>
                  </button>
                  {bgImage && (
                    <button
                      type="button"
                      onClick={() => setBgImage(null)}
                      className="rounded border border-hairline p-1.5 text-ink-muted hover:text-ink"
                    >
                      <X size={11} />
                    </button>
                  )}
                  <input
                    ref={bgInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleBgImageUpload(f);
                      e.target.value = "";
                    }}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                  <label className="space-y-1">
                    <div className="flex justify-between text-ink-muted">
                      <span>Blur</span>
                      <span className="font-mono text-butter">{bgBlur}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={20}
                      step={2}
                      value={bgBlur}
                      onChange={(e) => setBgBlur(Number(e.target.value))}
                      className="w-full"
                    />
                  </label>
                  <label className="space-y-1">
                    <div className="flex justify-between text-ink-muted">
                      <span>Dim</span>
                      <span className="font-mono text-butter">
                        {Math.round(bgDim * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.7}
                      step={0.05}
                      value={bgDim}
                      onChange={(e) => setBgDim(Number(e.target.value))}
                      className="w-full"
                    />
                  </label>
                </div>
              </div>
            )}

            {/* Framing Sliders */}
            <div className="grid grid-cols-2 gap-3 pt-1 text-[11.5px]">
              <label className="space-y-1">
                <div className="flex justify-between text-ink-muted">
                  <span>Padding</span>
                  <span className="font-mono text-butter">{padding}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={96}
                  step={4}
                  value={padding}
                  onChange={(e) => setPadding(Number(e.target.value))}
                  className="w-full"
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between text-ink-muted">
                  <span>Corners</span>
                  <span className="font-mono text-butter">{borderRadius}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={28}
                  step={2}
                  value={borderRadius}
                  onChange={(e) => setBorderRadius(Number(e.target.value))}
                  className="w-full"
                />
              </label>
            </div>

            <div className="flex items-center justify-between gap-4 text-[11.5px]">
              <label className="flex-1 space-y-1">
                <div className="flex justify-between text-ink-muted">
                  <span>Shadow</span>
                  <span className="font-mono text-butter">{shadowDepth}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={56}
                  step={4}
                  value={shadowDepth}
                  onChange={(e) => setShadowDepth(Number(e.target.value))}
                  className="w-full"
                />
              </label>

              <button
                type="button"
                onClick={() => setUseCountdown((v) => !v)}
                className={`mt-3 inline-flex items-center gap-1 rounded-[4px] border px-2 py-1 font-mono text-[10.5px] ${
                  useCountdown
                    ? "border-butter bg-butter/15 text-butter"
                    : "border-hairline bg-canvas text-ink-muted"
                }`}
              >
                <Timer size={11} />
                <span>3-2-1</span>
              </button>
            </div>
          </div>

          {/* Webcam Bubble Controls */}
          <div className="space-y-3 rounded-[6px] border border-hairline bg-surface p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                Webcam Bubble
              </span>
              <div className="flex gap-1">
                {(["circle", "rounded"] as const).map((sh) => (
                  <button
                    key={sh}
                    type="button"
                    onClick={() => setWebcamShape(sh)}
                    className={`rounded border px-2 py-0.5 font-mono text-[10.5px] capitalize ${
                      webcamShape === sh
                        ? "border-butter bg-butter font-semibold text-butter-ink"
                        : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                    }`}
                  >
                    {sh}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: "top-left", label: "Top Left" },
                  { id: "top-right", label: "Top Right" },
                  { id: "bottom-left", label: "Bottom Left" },
                  { id: "bottom-right", label: "Bottom Right" },
                ] as const
              ).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setWebcamCorner(c.id)}
                  className={`rounded-[4px] border py-1 text-[11px] ${
                    webcamCorner === c.id
                      ? "border-butter bg-butter font-semibold text-butter-ink"
                      : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="space-y-1 text-[11.5px]">
              <div className="flex justify-between text-ink-muted">
                <span>Bubble Size</span>
                <span className="font-mono text-butter">{webcamSizePct}%</span>
              </div>
              <input
                type="range"
                min={12}
                max={32}
                step={2}
                value={webcamSizePct}
                onChange={(e) => setWebcamSizePct(Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div className="flex items-center justify-between text-[11.5px]">
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-ink-muted">
                <input
                  type="checkbox"
                  checked={mirrorWebcam}
                  onChange={(e) => setMirrorWebcam(e.target.checked)}
                />
                <span>Mirror webcam</span>
              </label>

              <label className="inline-flex items-center gap-1.5 text-ink-muted">
                <span>Ring</span>
                <input
                  type="color"
                  value={accentRingColor}
                  onChange={(e) => setAccentRingColor(e.target.value)}
                  className="h-5 w-7 cursor-pointer bg-transparent"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Right: Live Compositor Stage / Instant Take Review */}
        <div className="flex flex-col overflow-hidden rounded-[6px] border border-hairline bg-surface lg:col-span-8">
          <div className="flex items-center justify-between border-b border-hairline px-4 py-2 text-[11px] text-ink-muted">
            <span className="inline-flex items-center gap-2 font-mono">
              {recordingState === "recording" ? (
                <>
                  <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
                  <span className="text-red-400">
                    RECORDING · {formatRecordClock(elapsedSec)}
                  </span>
                </>
              ) : recordingState === "paused" ? (
                <span className="text-butter">
                  PAUSED · {formatRecordClock(elapsedSec)}
                </span>
              ) : recordedUrl ? (
                <span className="text-sage">TAKE READY FOR REVIEW</span>
              ) : (
                <span>LIVE STUDIO COMPOSITOR · {resolution.toUpperCase()}</span>
              )}
            </span>

            {recordedUrl && recordingState === "idle" && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(recordedUrl);
                    setRecordedUrl(null);
                  }}
                  className="inline-flex items-center gap-1 rounded border border-hairline bg-canvas px-2 py-0.5 text-[11px] text-ink hover:border-hairline-strong"
                >
                  <RotateCcw size={11} />
                  <span>New Take</span>
                </button>
                <a
                  href={recordedUrl}
                  download={`creatorkit-screen-${resolution}.webm`}
                  className="inline-flex items-center gap-1 rounded bg-butter px-2.5 py-0.5 font-semibold text-butter-ink hover:bg-butter-hover"
                >
                  <Download size={11} />
                  <span>Download WebM</span>
                </a>
              </div>
            )}
          </div>

          <div className="relative flex flex-1 items-center justify-center bg-canvas bg-dot-grid p-4 min-h-[420px]">
            {countdown !== null && countdown > 0 && (
              <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/60 backdrop-blur-[2px]">
                <span className="font-mono text-[96px] font-bold text-butter">
                  {countdown}
                </span>
              </div>
            )}

            {recordedUrl && recordingState === "idle" ? (
              <video
                src={recordedUrl}
                controls
                className="aspect-video w-full rounded-[5px] border border-hairline-strong bg-black shadow-lg"
              />
            ) : (
              <canvas
                ref={canvasRef}
                className="aspect-video w-full rounded-[5px] border border-hairline-strong shadow-lg"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
