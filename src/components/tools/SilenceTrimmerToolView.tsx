"use client";

import { Download, Mic, Play, Square, Upload, VolumeX } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  analyzeAudio,
  decodeSilenceAudio,
  DEFAULT_SILENCE_SETTINGS,
  detectSilence,
  encodePcmWave,
  formatCutCsv,
  formatEdl,
  makeCutList,
  planSplices,
  spliceAudio,
  type SampleRange,
  type SilenceSettings,
} from "@/lib/silence-trimmer";
import type { IncomingPayload } from "@/types/workbench";

const button = "inline-flex items-center justify-center gap-2 rounded-md border border-hairline px-3 py-2 text-xs font-medium hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-45";
const primary = "inline-flex items-center justify-center gap-2 rounded-md bg-butter px-3 py-2 text-xs font-semibold text-butter-ink hover:bg-butter-hover disabled:cursor-not-allowed disabled:opacity-45";
const settingsControls = [
  { key: "thresholdDb", label: "Silence threshold", min: -50, max: -18, step: 1, unit: "dB" },
  { key: "minSilenceSeconds", label: "Minimum silence", min: 0.2, max: 2, step: 0.1, unit: "s" },
  { key: "paddingMs", label: "Speech padding", min: 50, max: 300, step: 10, unit: "ms" },
] as const;

type AudioInput = {
  file: File;
  microphone?: boolean;
};

type LoadedAudio = AudioInput & {
  buffer: AudioBuffer;
  analysis: ReturnType<typeof analyzeAudio>;
};

function formatTime(seconds: number) {
  const tenths = Math.round(seconds * 10);
  const minutes = Math.floor(tenths / 600);
  return `${minutes}:${String(Math.floor(tenths / 10) % 60).padStart(2, "0")}.${tenths % 10}`;
}

function saveFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Waveform({ analysis, cuts, restored, onToggle }: {
  analysis: LoadedAudio["analysis"];
  cuts: SampleRange[];
  restored: ReadonlySet<number>;
  onToggle: (start: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { peaks, length, sampleRate } = analysis;

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    function draw(ctx: CanvasRenderingContext2D, element: HTMLCanvasElement) {
      const { width, height } = element;
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = getComputedStyle(element).getPropertyValue("--accent-butter").trim();
      const stride = width / peaks.length;
      for (let i = 0; i < peaks.length; i++) {
        const amplitude = Math.max(1, Math.min(1, peaks[i]) * height * 0.43);
        ctx.fillRect(i * stride, height / 2 - amplitude, Math.max(1, stride * 0.72), amplitude * 2);
      }
    }

    draw(context, canvas);
    const observer = new MutationObserver(() => draw(context, canvas));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, [peaks]);

  return (
    <>
      <div className="relative h-36 overflow-hidden rounded-md border border-hairline bg-canvas sm:h-44">
        <canvas ref={canvasRef} width={2400} height={240} className="size-full" aria-hidden="true" />
        {cuts.map(({ start, end }) => {
          const keep = restored.has(start);
          return (
            <button
              key={start}
              type="button"
              tabIndex={-1}
              aria-pressed={!keep}
              aria-label={`Cut silence from ${formatTime(start / sampleRate)} to ${formatTime(end / sampleRate)}`}
              title={keep ? "Cut this region" : "Restore this region"}
              onClick={() => onToggle(start)}
              className={`absolute inset-y-0 border-x hover:border-butter ${keep
                ? "border-sage-border bg-sage-bg"
                : "border-hairline-strong bg-[repeating-linear-gradient(135deg,transparent,transparent_5px,var(--border-hairline)_5px,var(--border-hairline)_6px)] bg-canvas/75"}`}
              style={{ left: `${start * 100 / length}%`, width: `${(end - start) * 100 / length}%` }}
            />
          );
        })}
      </div>
      <div className="mt-2 flex justify-between font-mono text-[10px] text-ink-muted">
        {[0, 0.25, 0.5, 0.75, 1].map((point) => (
          <span key={point}>{formatTime(point * length / sampleRate)}</span>
        ))}
      </div>
    </>
  );
}

export function SilenceTrimmerToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete: () => void;
}) {
  const [pendingFile, setPendingFile] = useState<AudioInput | undefined>(() =>
    incomingPayload?.kind === "audio" && incomingPayload.file ? { file: incomingPayload.file } : undefined
  );
  const [audio, setAudio] = useState<LoadedAudio>();
  const [settings, setSettings] = useState(DEFAULT_SILENCE_SETTINGS);
  const [restored, setRestored] = useState<ReadonlySet<number>>(new Set());
  const [playing, setPlaying] = useState<"original" | "trimmed">();
  const [mic, setMic] = useState<"requesting" | "recording" | "finishing">();
  const [fps, setFps] = useState(30);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const playbackRef = useRef<AudioContext | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const mountedRef = useRef(false);

  const cuts = useMemo(() => audio ? detectSilence(audio.analysis, settings) : [], [audio, settings]);
  const activeCuts = useMemo(() => cuts.filter(({ start }) => !restored.has(start)), [cuts, restored]);
  const plan = useMemo(
    () => audio ? planSplices(audio.buffer.length, audio.buffer.sampleRate, activeCuts) : undefined,
    [audio, activeCuts],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (playbackRef.current) void playbackRef.current.close().catch(() => {});
      const recorder = recorderRef.current;
      if (recorder) {
        recorder.onstop = null;
        recorder.onerror = null;
        if (recorder.state !== "inactive") recorder.stop();
        recorder.stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  useEffect(() => {
    if (!pendingFile) return;
    let cancelled = false;
    decodeSilenceAudio(pendingFile.file)
      .then((buffer) => {
        if (cancelled) return;
        setAudio({ ...pendingFile, buffer, analysis: analyzeAudio(buffer) });
        setRestored(new Set());
      })
      .catch(() => {
        if (!cancelled) setError("This audio couldn’t be decoded. Check the file or try converting it to WAV.");
      })
      .finally(() => {
        if (!cancelled) setPendingFile(undefined);
      });
    return () => { cancelled = true; };
  }, [pendingFile]);

  function stopPlayback() {
    const context = playbackRef.current;
    playbackRef.current = null;
    if (context) void context.close().catch(() => {});
    setPlaying(undefined);
  }

  function loadFile(file?: File) {
    if (!file || mic || pendingFile) return;
    stopPlayback();
    setError("");
    setPendingFile({ file });
  }

  function changeSetting(key: keyof SilenceSettings, value: number) {
    if (playing === "trimmed") stopPlayback();
    setRestored(new Set());
    setSettings((current) => ({ ...current, [key]: value }));
  }

  function toggleCut(start: number) {
    if (playing === "trimmed") stopPlayback();
    setRestored((current) => {
      const next = new Set(current);
      if (next.has(start)) next.delete(start);
      else next.add(start);
      return next;
    });
  }

  async function play(which: "original" | "trimmed") {
    if (!audio || !plan) return;
    stopPlayback();
    if (playing === which) return;
    setError("");

    let context: AudioContext | undefined;
    try {
      context = new AudioContext();
      playbackRef.current = context;
      setPlaying(which);
      await context.resume();
      if (playbackRef.current !== context) return;

      const source = context.createBufferSource();
      source.buffer = which === "original" ? audio.buffer : spliceAudio(audio.buffer, plan);
      source.connect(context.destination);
      source.onended = () => {
        if (playbackRef.current === context) stopPlayback();
      };
      source.start();
    } catch {
      if (context && playbackRef.current !== context) return;
      stopPlayback();
      setError("Playback failed. Try playing the clip again.");
    }
  }

  async function record() {
    if (mic === "recording") {
      setMic("finishing");
      recorderRef.current?.stop();
      return;
    }
    stopPlayback();
    setError("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Microphone recording requires a supported browser on HTTPS or localhost.");
      return;
    }

    setMic("requesting");
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const mimeType = ["audio/mp4", "audio/webm;codecs=opus", "audio/ogg;codecs=opus"]
        .find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: Blob[] = [];
      recorderRef.current = recorder;

      function release() {
        recorder.stream.getTracks().forEach((track) => track.stop());
        recorderRef.current = null;
        setMic(undefined);
      }

      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      recorder.onerror = () => {
        recorder.onstop = null;
        release();
        setError("Microphone recording stopped unexpectedly.");
      };
      recorder.onstop = () => {
        release();
        if (!chunks.length) {
          setError("The microphone clip is empty. Try recording again.");
          return;
        }
        const type = recorder.mimeType || chunks[0].type;
        const extension = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
        setPendingFile({ file: new File(chunks, `Microphone recording.${extension}`, { type }), microphone: true });
      };
      recorder.start();
      setMic("recording");
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      recorderRef.current = null;
      if (!mountedRef.current) return;
      setMic(undefined);
      setError("Couldn’t start recording. Check your microphone and browser permissions.");
    }
  }

  function download(format: "wav" | "edl" | "json" | "csv") {
    if (!audio || !plan) return;
    setError("");
    try {
      const { buffer, file } = audio;
      let blob: Blob;
      switch (format) {
        case "wav":
          blob = encodePcmWave(spliceAudio(buffer, plan));
          break;
        case "edl":
          blob = new Blob([formatEdl(file.name, buffer, plan, fps)], { type: "text/plain" });
          break;
        case "json":
          blob = new Blob([JSON.stringify(makeCutList(file.name, buffer, activeCuts, plan), null, 2)], { type: "application/json" });
          break;
        case "csv":
          blob = new Blob([formatCutCsv(makeCutList(file.name, buffer, activeCuts, plan))], { type: "text/csv" });
          break;
      }
      saveFile(blob, `${file.name.replace(/\.[^.]+$/, "")}-trimmed.${format}`);
      onRunComplete();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The download couldn’t be created.");
    }
  }

  const busy = Boolean(pendingFile || mic);
  const original = audio?.buffer.duration ?? 0;
  const trimmed = audio && plan ? plan.outputLength / audio.buffer.sampleRate : 0;
  const saved = audio && plan ? (audio.buffer.length - plan.outputLength) * 100 / audio.buffer.length : 0;

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-6 sm:px-6 sm:py-8">
      <header className="flex items-start gap-3">
        <span className="rounded-lg bg-butter/15 p-2.5 text-butter"><VolumeX size={22} /></span>
        <div>
          <h1 className="tracking-display text-xl font-semibold text-ink sm:text-2xl">Silence &amp; Dead-Air Remover</h1>
          <p className="mt-1 text-sm text-ink-muted">Trim long pauses from voiceovers, interviews, and podcasts locally.</p>
        </div>
      </header>

      <section
        aria-label="Audio source"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          loadFile(event.dataTransfer.files[0]);
        }}
        className={`rounded-lg border border-hairline bg-surface p-4 ${audio ? "" : "border-dashed py-9 text-center"}`}
      >
        <p className="truncate text-sm font-medium text-ink">{audio ? audio.file.name : "Drop an audio file here"}</p>
        <p className="mt-1 text-xs text-ink-muted">
          {audio
            ? `${audio.buffer.numberOfChannels} ${audio.buffer.numberOfChannels === 1 ? "channel" : "channels"} · ${audio.buffer.sampleRate.toLocaleString()} Hz`
            : "MP3, WAV, M4A, OGG, or a microphone recording"}
        </p>
        <div className={`mt-3 flex flex-wrap items-center gap-2 ${audio ? "" : "justify-center"}`}>
          <button type="button" className={audio ? button : primary} onClick={() => inputRef.current?.click()} disabled={busy}>
            <Upload size={14} /> {audio ? "Replace audio" : "Choose audio"}
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.ogg,.oga"
            hidden
            aria-label="Choose audio file"
            onChange={(event) => {
              loadFile(event.currentTarget.files?.[0]);
              event.currentTarget.value = "";
            }}
          />
          <button type="button" className={button} onClick={() => void record()} disabled={busy && mic !== "recording"}>
            {mic === "recording" ? <Square size={14} className="fill-current text-butter" /> : <Mic size={14} />}
            {mic === "recording" ? "Stop recording" : "Record microphone"}
          </button>
          <span role="status" className="text-xs text-ink-muted">
            {pendingFile && `Analyzing ${pendingFile.file.name}…`}
            {mic === "requesting" && "Waiting for microphone permission…"}
            {mic === "recording" && "Recording…"}
            {mic === "finishing" && "Finishing recording…"}
          </span>
        </div>
      </section>

      {error && <p role="alert" className="rounded-md border border-butter/50 bg-surface px-4 py-3 text-sm text-ink">{error}</p>}

      {audio && plan && (
        <>
          <section aria-label="Silence detection settings" className="grid gap-4 rounded-lg border border-hairline bg-surface p-4 sm:grid-cols-3">
            {settingsControls.map(({ key, label, min, max, step, unit }) => (
              <label key={key} className="block min-w-0 text-xs text-ink">
                <span className="flex justify-between gap-2">
                  <span>{label}</span>
                  <span className="font-mono text-ink-muted">{settings[key]} {unit}</span>
                </span>
                <input
                  type="range"
                  className="mt-2 block w-full"
                  min={min}
                  max={max}
                  step={step}
                  value={settings[key]}
                  aria-valuetext={`${settings[key]} ${unit}`}
                  onChange={(event) => changeSetting(key, event.currentTarget.valueAsNumber)}
                />
              </label>
            ))}
          </section>

          <section aria-labelledby="silence-waveform" className="space-y-4 rounded-lg border border-hairline bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="silence-waveform" className="text-sm font-semibold">Waveform</h2>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-butter" /> Kept audio</span>
                <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm border border-sage-border bg-sage-bg" /> Restored silence</span>
                <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm border border-hairline-strong bg-canvas" /> Cut silence</span>
              </div>
            </div>
            <Waveform analysis={audio.analysis} cuts={cuts} restored={restored} onToggle={toggleCut} />
            <div className="grid grid-cols-3 divide-x divide-hairline rounded-md border border-hairline bg-canvas py-3 text-center">
              {[["Original", formatTime(original)], ["Trimmed", formatTime(trimmed)], ["Time saved", `${saved.toFixed(1)}%`]].map(([label, value]) => (
                <div key={label}>
                  <p className="text-xs text-ink-muted">{label}</p>
                  <p className={`mt-1 font-mono text-sm font-semibold sm:text-base ${label === "Time saved" ? "text-sage" : "text-ink"}`}>{value}</p>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={button} disabled={busy} onClick={() => void play("original")}>
                {playing === "original" ? <Square size={14} /> : <Play size={14} />}
                {playing === "original" ? "Stop original" : "Play original"}
              </button>
              <button type="button" className={primary} disabled={busy || !plan.outputLength} onClick={() => void play("trimmed")}>
                {playing === "trimmed" ? <Square size={14} /> : <Play size={14} />}
                {playing === "trimmed" ? "Stop trimmed" : "Play trimmed"}
              </button>
              <span className="ml-1 text-xs text-ink-muted">15 ms crossfade at splices</span>
            </div>
            {cuts.length > 0 ? (
              <div className="border-t border-hairline pt-3">
                <h3 className="text-xs font-semibold">{activeCuts.length} of {cuts.length} silent regions marked for removal</h3>
                <ul aria-label="Detected silent regions" className="mt-2 flex max-h-32 flex-wrap gap-2 overflow-y-auto p-0.5">
                  {cuts.map(({ start, end }) => (
                    <li key={start}>
                      <button
                        type="button"
                        className={`${button} font-mono ${restored.has(start) ? "text-sage" : "text-ink-muted"}`}
                        aria-label={`Cut silence from ${formatTime(start / audio.buffer.sampleRate)} to ${formatTime(end / audio.buffer.sampleRate)}`}
                        aria-pressed={!restored.has(start)}
                        onClick={() => toggleCut(start)}
                      >
                        {formatTime(start / audio.buffer.sampleRate)}–{formatTime(end / audio.buffer.sampleRate)}
                        <span className="font-sans">{restored.has(start) ? "Kept" : "Cut"}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                {!plan.outputLength && <p role="status" className="mt-2 text-xs text-ink-muted">Restore a region or adjust detection to keep audio for playback and WAV export.</p>}
              </div>
            ) : (
              <p className="text-xs text-ink-muted">No silence matches the current settings.</p>
            )}
          </section>

          <section aria-labelledby="silence-export" className="rounded-lg border border-hairline bg-surface p-4">
            <h2 id="silence-export" className="text-sm font-semibold">Export</h2>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button type="button" className={primary} onClick={() => download("wav")} disabled={busy || !plan.outputLength}>
                <Download size={14} /> 16-bit WAV
              </button>
              {audio.microphone && (
                <button type="button" className={button} onClick={() => saveFile(audio.file, audio.file.name)} disabled={busy}>
                  Original recording
                </button>
              )}
              <button type="button" className={button} onClick={() => download("json")} disabled={busy}>Cut list JSON</button>
              <button type="button" className={button} onClick={() => download("csv")} disabled={busy}>Cut list CSV</button>
              <button type="button" className={button} onClick={() => download("edl")} disabled={busy || !plan.outputLength}>CMX 3600 EDL</button>
              <label className="flex items-center gap-2 text-xs text-ink-muted">
                EDL rate
                <select value={fps} onChange={(event) => setFps(Number(event.target.value))} className="rounded-md border border-hairline bg-canvas px-2 py-2 text-ink">
                  {[24, 25, 30].map((rate) => <option key={rate} value={rate}>{rate} fps</option>)}
                </select>
              </label>
            </div>
            <p className="mt-3 text-xs text-ink-muted">The EDL uses frame-aligned audio cuts. Match your editor’s frame rate and relink to the original file. The WAV includes the crossfades.</p>
          </section>
        </>
      )}
    </div>
  );
}
