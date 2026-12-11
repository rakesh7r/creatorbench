"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Download,
  ImagePlus,
  Mic,
  Pause,
  Play,
  Square,
  Upload,
  Video,
  X,
} from "lucide-react";
import {
  analyzeAudioBuffer,
  AUDIOGRAM_THEMES,
  drawAudiogramFrame,
  formatShortTime,
  getAudiogramDimensions,
  type AudioAnalysisSummary,
  type AudiogramAspect,
  type AudiogramTheme,
  type WaveStyle,
} from "@/lib/audiogram-studio";
import type { IncomingPayload } from "@/types/workbench";

interface AudiogramToolViewProps {
  incomingPayload: IncomingPayload | null;
  onRunComplete: () => void;
}

export function AudiogramToolView({
  incomingPayload,
  onRunComplete,
}: AudiogramToolViewProps) {
  const [audioFileName, setAudioFileName] = useState<string | null>(null);
  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const [analysis, setAnalysis] = useState<AudioAnalysisSummary | null>(null);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(15);

  const [aspect, setAspect] = useState<AudiogramAspect>("1:1");
  const [waveStyle, setWaveStyle] = useState<WaveStyle>("mirrored");
  const [theme, setTheme] = useState<AudiogramTheme>(AUDIOGRAM_THEMES[0]);
  const [accentOverride, setAccentOverride] = useState<string>("");
  const [backgroundImage, setBackgroundImage] =
    useState<HTMLImageElement | null>(null);
  const [bgBlur, setBgBlur] = useState(6);
  const [bgDim, setBgDim] = useState(0.55);
  const [barCount, setBarCount] = useState(48);
  const [sensitivity, setSensitivity] = useState(1);
  const [title, setTitle] = useState(
    "Why local-first tools are replacing $100/mo creator stacks"
  );
  const [subtitle, setSubtitle] = useState("EPISODE 42 · HIGHLIGHT");
  const [handle, setHandle] = useState("@creatorbench");
  const [coverImage, setCoverImage] = useState<HTMLImageElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportedUrl, setExportedUrl] = useState<string | null>(null);
  const [isRecordingMic, setIsRecordingMic] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const bgInputRef = useRef<HTMLInputElement>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const playStartCtxTimeRef = useRef<number>(0);
  const micRecorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);

  const loadAudioBlob = useCallback(async (blob: Blob, name: string) => {
    try {
      const arrayBuf = await blob.arrayBuffer();
      const ctx = new AudioContext();
      const decoded = await ctx.decodeAudioData(arrayBuf);
      await ctx.close();

      const summary = analyzeAudioBuffer(decoded);
      setAudioFileName(name);
      setAudioBuffer(decoded);
      setAnalysis(summary);
      setTrimStart(0);
      setTrimEnd(Math.min(decoded.duration, 30));
      setStatusMessage(null);
    } catch {
      setStatusMessage("Could not decode audio file. Try MP3, WAV, or M4A.");
    }
  }, []);

  useEffect(() => {
    const file =
      incomingPayload?.kind === "audio" ? incomingPayload.file : undefined;
    if (!file) return;
    let cancelled = false;
    const decodeIncoming = async () => {
      try {
        const arrayBuf = await file.arrayBuffer();
        const ctx = new AudioContext();
        const decoded = await ctx.decodeAudioData(arrayBuf);
        await ctx.close();
        if (cancelled) return;
        const summary = analyzeAudioBuffer(decoded);
        setAudioFileName(file.name);
        setAudioBuffer(decoded);
        setAnalysis(summary);
        setTrimStart(0);
        setTrimEnd(Math.min(decoded.duration, 30));
        setStatusMessage(null);
      } catch {
        if (!cancelled) {
          setStatusMessage("Could not decode audio file. Try MP3, WAV, or M4A.");
        }
      }
    };
    decodeIncoming();
    return () => {
      cancelled = true;
    };
  }, [incomingPayload]);

  const stopPlayback = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    try {
      sourceRef.current?.stop();
    } catch {
      // already stopped
    }
    sourceRef.current = null;
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setIsPlaying(false);
  }, []);

  useEffect(() => {
    return () => {
      stopPlayback();
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      if (exportedUrl) URL.revokeObjectURL(exportedUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Draw idle preview frame whenever styling changes while paused
  useEffect(() => {
    if (isPlaying || isExporting) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { width, height } = getAudiogramDimensions(aspect);
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const synthetic = new Uint8Array(64);
    for (let i = 0; i < synthetic.length; i++) {
      synthetic[i] = Math.round(
        55 + Math.sin(i * 0.45) * 45 + Math.cos(i * 0.19) * 35
      );
    }

    const clipDur = Math.max(1, trimEnd - trimStart);
    drawAudiogramFrame(ctx, {
      width,
      height,
      theme,
      accentOverride: accentOverride || undefined,
      backgroundImage,
      bgBlur,
      bgDim,
      barCount,
      sensitivity,
      waveStyle,
      title,
      subtitle,
      handle,
      coverImage,
      frequencyData: synthetic,
      progress: 0.35,
      elapsedSec: clipDur * 0.35,
      totalSec: clipDur,
    });
  }, [
    aspect,
    theme,
    accentOverride,
    backgroundImage,
    bgBlur,
    bgDim,
    barCount,
    sensitivity,
    waveStyle,
    title,
    subtitle,
    handle,
    coverImage,
    trimStart,
    trimEnd,
    isPlaying,
    isExporting,
  ]);

  const startPlaybackOrExport = async (recordVideo: boolean) => {
    if (!audioBuffer || !canvasRef.current) return;
    stopPlayback();

    const clipDuration = Math.max(0.5, trimEnd - trimStart);
    const { width, height } = getAudiogramDimensions(aspect);
    const canvas = canvasRef.current;
    canvas.width = width;
    canvas.height = height;
    const canvasCtx = canvas.getContext("2d");
    if (!canvasCtx) return;

    const audioCtx = new AudioContext();
    audioCtxRef.current = audioCtx;
    const source = audioCtx.createBufferSource();
    source.buffer = audioBuffer;

    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    analyserRef.current = analyser;

    source.connect(analyser);
    analyser.connect(audioCtx.destination);

    let recorder: MediaRecorder | null = null;
    const chunks: Blob[] = [];

    if (recordVideo) {
      if (exportedUrl) {
        URL.revokeObjectURL(exportedUrl);
        setExportedUrl(null);
      }
      const dest = audioCtx.createMediaStreamDestination();
      analyser.connect(dest);

      const canvasStream = canvas.captureStream(30);
      const combined = new MediaStream([
        ...canvasStream.getVideoTracks(),
        ...dest.stream.getAudioTracks(),
      ]);

      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
        ? "video/webm;codecs=vp9,opus"
        : "video/webm";
      recorder = new MediaRecorder(combined, { mimeType });
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: "video/webm" });
        setExportedUrl(URL.createObjectURL(blob));
        setIsExporting(false);
        setStatusMessage("Audiogram WebM clip ready to download.");
        onRunComplete();
      };
      recorder.start(200);
      setIsExporting(true);
    } else {
      setIsPlaying(true);
    }

    sourceRef.current = source;
    playStartCtxTimeRef.current = audioCtx.currentTime;
    source.start(0, trimStart, clipDuration);

    const freq = new Uint8Array(analyser.frequencyBinCount);

    const renderLoop = () => {
      const elapsed = audioCtx.currentTime - playStartCtxTimeRef.current;
      const progress = Math.min(1, Math.max(0, elapsed / clipDuration));
      analyser.getByteFrequencyData(freq);

      drawAudiogramFrame(canvasCtx, {
        width,
        height,
        theme,
        accentOverride: accentOverride || undefined,
        backgroundImage,
        bgBlur,
        bgDim,
        barCount,
        sensitivity,
        waveStyle,
        title,
        subtitle,
        handle,
        coverImage,
        frequencyData: freq,
        progress,
        elapsedSec: Math.min(clipDuration, elapsed),
        totalSec: clipDuration,
      });

      if (elapsed < clipDuration) {
        rafRef.current = requestAnimationFrame(renderLoop);
      }
    };

    rafRef.current = requestAnimationFrame(renderLoop);

    source.onended = () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (recorder && recorder.state !== "inactive") {
        recorder.stop();
      }
      setIsPlaying(false);
    };
  };

  const toggleMicRecord = async () => {
    if (isRecordingMic) {
      micRecorderRef.current?.stop();
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      setIsRecordingMic(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const chunks: Blob[] = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunks, { type: "audio/webm" });
        loadAudioBlob(blob, `voice-note-${Date.now()}.webm`);
      };
      micRecorderRef.current = rec;
      rec.start();
      setIsRecordingMic(true);
      setStatusMessage("Recording local voice note... click Stop when done.");
    } catch {
      setStatusMessage("Microphone permission denied.");
    }
  };

  const handleCoverUpload = (file: File) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setCoverImage(img);
    };
    img.src = url;
  };

  const handleBackgroundUpload = (file: File) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setBackgroundImage(img);
    };
    img.src = url;
  };

  const clipDuration = Math.max(0.5, trimEnd - trimStart);

  return (
    <div className="mx-auto w-full max-w-[1160px] space-y-6 px-5 py-7 lg:px-9">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">
            Audiogram &amp; Waveform Studio
          </h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            Turn podcast clips or voice memos into animated social waveform
            videos and check Peak/RMS loudness — 100% in your browser.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => audioInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-[5px] border border-hairline bg-surface px-3 py-2 text-[12px] font-medium text-ink hover:border-hairline-strong"
          >
            <Upload size={13} />
            <span>{audioFileName ? "Replace audio" : "Upload MP3 / WAV"}</span>
          </button>
          <input
            ref={audioInputRef}
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) loadAudioBlob(f, f.name);
              e.target.value = "";
            }}
          />

          <button
            type="button"
            onClick={toggleMicRecord}
            className={`inline-flex items-center gap-1.5 rounded-[5px] border px-3 py-2 text-[12px] font-medium transition-colors ${
              isRecordingMic
                ? "border-red-500 bg-red-500 text-white"
                : "border-hairline bg-surface text-ink hover:border-hairline-strong"
            }`}
          >
            {isRecordingMic ? <Square size={12} /> : <Mic size={13} />}
            <span>{isRecordingMic ? "Stop Mic" : "Record Voice"}</span>
          </button>

          <button
            type="button"
            disabled={!audioBuffer || isExporting}
            onClick={() => startPlaybackOrExport(true)}
            className="inline-flex items-center gap-1.5 rounded-[5px] bg-butter px-3.5 py-2 text-[12px] font-semibold text-butter-ink hover:bg-butter-hover disabled:opacity-40"
          >
            <Video size={13} />
            <span>
              {isExporting
                ? `Rendering (${formatShortTime(clipDuration)})...`
                : "Export WebM Video"}
            </span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="flex items-center justify-between rounded-[5px] border border-hairline-strong bg-surface px-3.5 py-2.5 text-[12px] text-ink">
          <span>{statusMessage}</span>
          {exportedUrl && (
            <a
              href={exportedUrl}
              download={`creatorbench-audiogram-${aspect.replace(":", "x")}.webm`}
              className="inline-flex items-center gap-1.5 rounded-[4px] bg-sage-bg px-2.5 py-1 font-semibold text-sage hover:opacity-90"
            >
              <Download size={12} />
              <span>Download WebM</span>
            </a>
          )}
        </div>
      )}

      {/* Loudness & Trim Bar (when audio loaded) */}
      {analysis && (
        <div className="rounded-[6px] border border-hairline bg-surface p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-[12px]">
              <span className="font-mono font-semibold text-ink">
                {audioFileName}
              </span>
              <span className="tabular-nums font-mono text-ink-muted">
                {formatShortTime(analysis.durationSec)} ·{" "}
                {(analysis.sampleRate / 1000).toFixed(1)}kHz
              </span>
            </div>

            <div className="flex items-center gap-3 font-mono text-[11.5px]">
              <span
                className={`rounded px-2 py-0.5 ${
                  analysis.peakDb > -0.5
                    ? "bg-red-500/20 text-red-300"
                    : "bg-sage-bg text-sage"
                }`}
              >
                Peak: {analysis.peakDb} dBFS
              </span>
              <span className="rounded bg-canvas px-2 py-0.5 text-ink-muted">
                RMS: {analysis.rmsDb} dBFS
              </span>
            </div>
          </div>

          {/* Static Waveform Overview */}
          <div className="relative flex h-14 items-end gap-[2px] overflow-hidden rounded-[4px] border border-hairline bg-canvas px-2 py-2">
            {analysis.peaks.map((pk, idx) => {
              const barTime =
                (idx / analysis.peaks.length) * analysis.durationSec;
              const inRange = barTime >= trimStart && barTime <= trimEnd;
              return (
                <div
                  key={idx}
                  style={{ height: `${Math.max(10, Math.round(pk * 100))}%` }}
                  className={`flex-1 rounded-t-[1px] ${
                    inRange ? "bg-butter" : "bg-ink-subtle/30"
                  }`}
                />
              );
            })}
          </div>

          {/* Trim Range Sliders */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-[11.5px]">
            <label className="flex items-center justify-between gap-3 text-ink-muted">
              <span className="font-mono">Start ({formatShortTime(trimStart)})</span>
              <input
                type="range"
                min={0}
                max={Math.max(0, analysis.durationSec - 1)}
                step={0.5}
                value={trimStart}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setTrimStart(val);
                  if (val >= trimEnd - 0.5) {
                    setTrimEnd(Math.min(analysis.durationSec, val + 1));
                  }
                }}
                className="flex-1"
              />
            </label>
            <label className="flex items-center justify-between gap-3 text-ink-muted">
              <span className="font-mono">End ({formatShortTime(trimEnd)})</span>
              <input
                type="range"
                min={Math.min(analysis.durationSec, trimStart + 0.5)}
                max={analysis.durationSec}
                step={0.5}
                value={trimEnd}
                onChange={(e) => setTrimEnd(Number(e.target.value))}
                className="flex-1"
              />
            </label>
          </div>
        </div>
      )}

      {/* Main Split: Controls + Live Canvas Preview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 rounded-[6px] border border-hairline bg-surface p-4 space-y-4">
          {/* Format */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
              Aspect Ratio
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(["1:1", "9:16", "16:9"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setAspect(r)}
                  className={`rounded-[4px] border py-1.5 font-mono text-[11.5px] transition-colors ${
                    aspect === r
                      ? "border-butter bg-butter font-semibold text-butter-ink"
                      : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {/* Wave Style */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
              Waveform Visualizer
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { id: "mirrored", label: "Mirrored" },
                  { id: "bars", label: "Bars" },
                  { id: "line", label: "Line" },
                  { id: "pulse", label: "Pulse" },
                ] as Array<{ id: WaveStyle; label: string }>
              ).map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setWaveStyle(w.id)}
                  className={`rounded-[4px] border py-1.5 text-[11.5px] font-medium transition-colors ${
                    waveStyle === w.id
                      ? "border-butter bg-butter text-butter-ink"
                      : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>
          </div>

          {/* Theme */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
              Studio Theme
            </label>
            <div className="grid grid-cols-2 gap-2">
              {AUDIOGRAM_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTheme(t)}
                  className={`flex items-center gap-2 rounded-[5px] border px-2.5 py-2 text-[12px] transition-colors ${
                    theme.id === t.id
                      ? "border-butter bg-surface-active text-ink"
                      : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                  }`}
                >
                  <span
                    className="h-3.5 w-3.5 rounded-full"
                    style={{ backgroundColor: t.accent }}
                  />
                  <span>{t.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Copy + Cover Art */}
          <div className="space-y-2.5 pt-1">
            <div className="space-y-1">
              <label className="text-[11px] text-ink-subtle">Clip Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-[12.5px] text-ink outline-none focus:border-butter"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-[11px] text-ink-subtle">Eyebrow</label>
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-[12px] text-ink outline-none focus:border-butter"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-ink-subtle">Handle</label>
                <input
                  type="text"
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 font-mono text-[12px] text-ink outline-none focus:border-butter"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => coverInputRef.current?.click()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[4px] border border-hairline bg-canvas py-2 text-[11.5px] text-ink hover:border-butter"
                >
                  <ImagePlus size={13} />
                  <span>{coverImage ? "Swap Cover" : "Cover Art"}</span>
                </button>
                {coverImage && (
                  <button
                    type="button"
                    onClick={() => setCoverImage(null)}
                    className="rounded border border-hairline p-2 text-ink-muted hover:text-ink"
                  >
                    <X size={11} />
                  </button>
                )}
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleCoverUpload(f);
                    e.target.value = "";
                  }}
                />
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => bgInputRef.current?.click()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[4px] border border-hairline bg-canvas py-2 text-[11.5px] text-ink hover:border-butter"
                >
                  <ImagePlus size={13} />
                  <span>{backgroundImage ? "Swap BG" : "Upload BG"}</span>
                </button>
                {backgroundImage && (
                  <button
                    type="button"
                    onClick={() => setBackgroundImage(null)}
                    className="rounded border border-hairline p-2 text-ink-muted hover:text-ink"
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
                    if (f) handleBackgroundUpload(f);
                    e.target.value = "";
                  }}
                />
              </div>
            </div>

            {/* Accent Color + Waveform Density & Gain */}
            <div className="space-y-2.5 rounded-[5px] border border-hairline bg-canvas p-3 text-[11.5px]">
              <div className="flex items-center justify-between">
                <span className="text-ink-muted">Wave Accent</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={accentOverride || theme.accent}
                    onChange={(e) => setAccentOverride(e.target.value)}
                    className="h-5 w-7 cursor-pointer bg-transparent"
                  />
                  <span className="font-mono text-[10.5px] text-ink">
                    {(accentOverride || theme.accent).toUpperCase()}
                  </span>
                  {accentOverride && (
                    <button
                      type="button"
                      onClick={() => setAccentOverride("")}
                      className="text-ink-muted hover:text-ink"
                    >
                      <X size={11} />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <div className="flex justify-between text-ink-muted">
                    <span>Bars</span>
                    <span className="font-mono text-butter">{barCount}</span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={72}
                    step={4}
                    value={barCount}
                    onChange={(e) => setBarCount(Number(e.target.value))}
                    className="w-full"
                  />
                </label>
                <label className="space-y-1">
                  <div className="flex justify-between text-ink-muted">
                    <span>Gain</span>
                    <span className="font-mono text-butter">
                      {sensitivity.toFixed(1)}×
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={2}
                    step={0.1}
                    value={sensitivity}
                    onChange={(e) => setSensitivity(Number(e.target.value))}
                    className="w-full"
                  />
                </label>
              </div>

              {backgroundImage && (
                <div className="grid grid-cols-2 gap-3 border-t border-hairline pt-2.5">
                  <label className="space-y-1">
                    <div className="flex justify-between text-ink-muted">
                      <span>BG Blur</span>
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
                      <span>BG Dim</span>
                      <span className="font-mono text-butter">
                        {Math.round(bgDim * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={0.85}
                      step={0.05}
                      value={bgDim}
                      onChange={(e) => setBgDim(Number(e.target.value))}
                      className="w-full"
                    />
                  </label>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Live Visualizer Preview */}
        <div className="lg:col-span-7 flex flex-col items-center justify-between rounded-[6px] border border-hairline bg-surface bg-dot-grid p-5">
          <div className="mb-3 flex w-full items-center justify-between text-[11.5px] text-ink-muted">
            <span className="font-mono">
              {aspect} · {waveStyle} · Clip {formatShortTime(clipDuration)}
            </span>
            <button
              type="button"
              disabled={!audioBuffer || isExporting}
              onClick={() =>
                isPlaying ? stopPlayback() : startPlaybackOrExport(false)
              }
              className="inline-flex items-center gap-1.5 rounded-[4px] border border-hairline bg-canvas px-3 py-1 text-[11.5px] font-medium text-ink hover:border-butter disabled:opacity-40"
            >
              {isPlaying ? <Pause size={12} /> : <Play size={12} />}
              <span>{isPlaying ? "Stop Preview" : "Play Preview"}</span>
            </button>
          </div>

          <div className="flex flex-1 items-center justify-center py-2">
            <canvas
              ref={canvasRef}
              className={`rounded-[6px] border border-hairline-strong shadow-lg ${
                aspect === "9:16"
                  ? "max-h-[470px] w-auto"
                  : "max-h-[420px] w-full max-w-[520px]"
              }`}
            />
          </div>

          {!audioBuffer && (
            <p className="mt-3 text-center text-[11.5px] text-ink-muted">
              Upload an MP3/WAV file or click <span className="text-ink">Record Voice</span>{" "}
              above to preview live audio sync and export a WebM clip.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
