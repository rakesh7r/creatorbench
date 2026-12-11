"use client";

import { useEffect, useRef, useState } from "react";
import { AudioWaveform, Download, Mic, Pause, Play, SlidersHorizontal, Square, Upload } from "lucide-react";
import {
  decodeMasterAudio,
  DEFAULT_MASTER,
  exportMasterWav,
  masterAudio,
  startMasterPlayback,
  VOCAL_PRESETS,
  type AudioMaster,
  type AudioMetrics,
  type MasterSettings,
} from "@/lib/audio-master";
import { formatShortTime } from "@/lib/audiogram-studio";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

const action = "inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-hairline-strong bg-surface px-3 text-xs font-semibold text-ink hover:bg-canvas disabled:opacity-40";
const primary = "inline-flex min-h-9 items-center justify-center gap-2 rounded-md bg-butter px-3 text-xs font-semibold text-butter-ink hover:bg-butter-hover disabled:opacity-40";
const panel = "rounded-lg border border-hairline bg-surface p-4";
const select = "w-full rounded-md border border-hairline-strong bg-canvas px-2.5 py-2 text-xs text-ink";

type Preset = keyof typeof VOCAL_PRESETS;
type Playback = ReturnType<typeof startMasterPlayback>;
type AudioInput = { name: string; buffer: AudioBuffer };

function formatLevel(value: number | null) {
  if (value === null) return "—";
  if (value === -Infinity) return "−∞";
  return value.toFixed(1).replace("-", "−");
}

function Slider({ label, value, min, max, step = 1, unit, disabled, onChange }: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <label className="grid gap-1.5 text-xs text-ink">
      <span className="flex justify-between gap-3">
        {label}
        <span className="shrink-0 font-mono text-ink-muted">{value} {unit}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={`${value} ${unit}`}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
        className="w-full accent-sage disabled:opacity-40"
      />
    </label>
  );
}

function Waveform({ label, metrics, progress, selected }: {
  label: string;
  metrics?: AudioMetrics;
  progress: number;
  selected: boolean;
}) {
  const path = metrics?.waveform.map(({ min, max }, i, bins) => {
    const x = (i + 0.5) * 600 / bins.length;
    return `M${x.toFixed(2)} ${50 - Math.min(1, max) * 46}V${50 - Math.max(-1, min) * 46}`;
  }).join("");
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between text-xs font-semibold text-ink">
        <span>{label}</span>
        {selected && <span className="text-sage">Selected</span>}
      </div>
      <div className={`relative overflow-hidden rounded-md border bg-canvas ${selected ? "border-sage" : "border-hairline"}`}>
        <svg aria-hidden="true" className={`h-22 w-full ${selected ? "text-sage" : "text-ink-muted"}`} viewBox="0 0 600 100" preserveAspectRatio="none">
          <path d="M0 50H600" stroke="currentColor" opacity=".3" vectorEffect="non-scaling-stroke" />
          {path && <path d={path} stroke="currentColor" strokeWidth="1.15" vectorEffect="non-scaling-stroke" />}
        </svg>
        {metrics && <span aria-hidden="true" className="absolute inset-y-0 w-px bg-ink" style={{ left: `${progress * 100}%` }} />}
      </div>
    </div>
  );
}

export function AudioMasterToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete: () => void;
}) {
  const [input, setInput] = useState<AudioInput | null>(null);
  const [settings, setSettings] = useState(DEFAULT_MASTER);
  const [preset, setPreset] = useState<Preset | "Custom">("Podcast Voice");
  const [render, setRender] = useState<{
    input: AudioInput;
    settings: MasterSettings;
    master?: AudioMaster;
    error?: string;
  } | null>(null);
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [bypass, setBypass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [recording, setRecording] = useState<"requesting" | "recording" | "finishing" | null>(null);
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const fileInput = useRef<HTMLInputElement>(null);
  const context = useRef<AudioContext | null>(null);
  const playback = useRef<Playback | null>(null);
  const animation = useRef(0);
  const stream = useRef<MediaStream | null>(null);
  const recordingTimer = useRef(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const mounted = useRef(false);
  const original = useRef<{ input: AudioInput; metrics: AudioMetrics } | null>(null);
  const renderQueue = useRef<Promise<void>>(Promise.resolve());
  const playRequest = useRef(0);

  const current = render?.input === input && render.settings === settings ? render : null;
  const master = current?.master;
  const before = render?.input === input ? render?.master?.before : undefined;
  const processing = Boolean(input && !current);
  const duration = input?.buffer.duration ?? 0;
  const busy = loading || Boolean(recording) || exporting;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      cancelAnimationFrame(animation.current);
      playback.current?.stop();
      if (context.current) void context.current.close().catch(() => {});
      clearTimeout(recordingTimer.current);
      stream.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    if (!input) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      renderQueue.current = renderQueue.current.then(async () => {
        if (controller.signal.aborted) return;
        try {
          const previous = original.current?.input === input ? original.current.metrics : undefined;
          const master = await masterAudio(input.buffer, settings, controller.signal, previous);
          if (controller.signal.aborted) return;
          original.current = { input, metrics: master.before };
          setRender({ input, settings, master });
        } catch {
          if (!controller.signal.aborted) {
            setRender({ input, settings, error: "Could not master this audio. Try another file or a shorter clip." });
          }
        }
      });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [input, settings]);

  function stopPlayback() {
    playRequest.current++;
    cancelAnimationFrame(animation.current);
    if (playback.current) {
      setPosition(playback.current.position());
      playback.current.stop();
      playback.current = null;
    }
    setPlaying(false);
  }

  async function loadAudio(blob: Blob, name: string) {
    stopPlayback();
    setLoading(true);
    setNotice("");
    setError("");
    try {
      const buffer = await decodeMasterAudio(blob);
      if (!mounted.current) return;
      original.current = null;
      setRender(null);
      setInput({ name, buffer });
      setPosition(0);
      setBypass(false);
    } catch {
      if (mounted.current) setError("Could not decode this audio. Try a WAV or MP3 file if your browser cannot open this codec.");
    } finally {
      if (mounted.current) setLoading(false);
    }
  }

  useIncomingPayload(incomingPayload, ({ kind, file }) => {
    if (kind === "audio" && file) void loadAudio(file, file.name);
  });

  async function playFrom(offset: number) {
    if (!input || !master || busy) return;
    stopPlayback();
    setError("");
    const request = ++playRequest.current;
    try {
      const audioContext = context.current ??= new AudioContext();
      if (audioContext.state !== "running") await audioContext.resume();
      if (!mounted.current || request !== playRequest.current) return;
      const session = startMasterPlayback(audioContext, input.buffer, master, offset, bypass, () => {
        if (playback.current !== session) return;
        stopPlayback();
        setPosition(duration);
      });
      playback.current = session;
      setPosition(offset);
      setPlaying(true);

      const tick = () => {
        if (playback.current !== session) return;
        setPosition(session.position());
        animation.current = requestAnimationFrame(tick);
      };
      animation.current = requestAnimationFrame(tick);
    } catch {
      if (mounted.current && request === playRequest.current) setError("Playback could not start. Try playing again.");
    }
  }

  function chooseSide(next: boolean) {
    setBypass(next);
    playback.current?.setBypass(next);
  }

  function updateSettings<K extends keyof MasterSettings>(key: K, value: MasterSettings[K]) {
    stopPlayback();
    setNotice("");
    setSettings((previous) => ({ ...previous, [key]: value }));
    if (key !== "target") setPreset("Custom");
  }

  function stopRecording(activeRecorder: MediaRecorder) {
    if (activeRecorder.state === "inactive") return;
    clearTimeout(recordingTimer.current);
    setRecording("finishing");
    activeRecorder.stop();
  }

  async function startRecording() {
    stopPlayback();
    setError("");
    setNotice("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Microphone recording needs a supported browser and a secure page.");
      return;
    }
    setRecording("requesting");
    try {
      const capture = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      if (!mounted.current) {
        capture.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = capture;
      const activeRecorder = new MediaRecorder(capture);
      const chunks: Blob[] = [];
      let failed = false;
      const releaseMic = () => {
        clearTimeout(recordingTimer.current);
        capture.getTracks().forEach((track) => track.stop());
        if (stream.current === capture) stream.current = null;
        if (recorder.current === activeRecorder) recorder.current = null;
      };
      activeRecorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      activeRecorder.onerror = () => {
        failed = true;
        releaseMic();
        if (mounted.current) {
          setError("Microphone recording stopped unexpectedly.");
          setRecording(null);
        }
      };
      activeRecorder.onstop = () => {
        releaseMic();
        if (!mounted.current || failed) return;
        setRecording(null);
        void loadAudio(new Blob(chunks, { type: activeRecorder.mimeType }), "Microphone test");
      };
      activeRecorder.start();
      recorder.current = activeRecorder;
      setRecording("recording");
      recordingTimer.current = window.setTimeout(() => stopRecording(activeRecorder), 60_000);
    } catch {
      stream.current?.getTracks().forEach((track) => track.stop());
      stream.current = null;
      if (mounted.current) {
        setError("Could not start the microphone. Check your browser permissions and input device.");
        setRecording(null);
      }
    }
  }

  async function download() {
    if (!master || !input || busy) return;
    setExporting(true);
    setError("");
    setNotice("");
    try {
      const wav = await exportMasterWav(master);
      if (!mounted.current) return;
      const url = URL.createObjectURL(wav);
      const link = document.createElement("a");
      const filename = input.name.replace(/\.[^.]+$/, "") + "-mastered.wav";
      link.href = url;
      link.download = filename;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setNotice(`Download started for ${filename}`);
      onRunComplete();
    } catch (error) {
      if (mounted.current) setError(error instanceof Error ? error.message : "Could not create the WAV file.");
    } finally {
      if (mounted.current) setExporting(false);
    }
  }

  const metrics = [
    { label: "Peak", unit: "dBFS", key: "peak" },
    { label: "RMS", unit: "dBFS", key: "rms" },
    { label: "Dynamic range", unit: "dB", key: "range", title: "Peak-to-RMS difference (crest factor)" },
    { label: "Integrated loudness", unit: "LUFS", key: "loudness" },
  ] as const;

  return (
    <div className="mx-auto max-w-[1240px] space-y-4 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="rounded-lg bg-sage-bg p-2.5 text-sage"><SlidersHorizontal size={20} /></span>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">Podcast Audio Enhancer &amp; Loudness Master</h1>
            <p className="mt-1 text-sm text-ink-muted">Shape and level dialogue in your browser, then export a 16-bit PCM WAV.</p>
          </div>
        </div>
        <button type="button" className={primary} disabled={!master || busy} onClick={() => void download()}>
          <Download size={15} /> {exporting ? "Preparing WAV…" : "Export WAV"}
        </button>
      </header>

      <div
        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-hairline-strong bg-surface p-4"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          event.stopPropagation();
          const file = event.dataTransfer.files[0];
          if (file && !busy) void loadAudio(file, file.name);
        }}
      >
        <div className="flex min-w-0 items-center gap-3">
          <AudioWaveform className="shrink-0 text-sage" size={20} />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-ink">{input?.name ?? "Drop an audio file here"}</p>
            <p className="text-xs text-ink-muted">
              {input
                ? `${formatShortTime(duration)} · ${input.buffer.sampleRate / 1000} kHz · ${input.buffer.numberOfChannels === 1 ? "Mono" : "Stereo"}`
                : "MP3, WAV, M4A or OGG"}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={fileInput}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.ogg"
            hidden
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void loadAudio(file, file.name);
            }}
          />
          <button type="button" className={action} disabled={busy} onClick={() => fileInput.current?.click()}>
            <Upload size={14} /> {input ? "Replace audio" : "Upload audio"}
          </button>
          <button
            type="button"
            className={action}
            disabled={loading || exporting || recording === "requesting" || recording === "finishing"}
            onClick={() => recorder.current ? stopRecording(recorder.current) : void startRecording()}
          >
            {recording === "recording" ? <Square size={13} /> : <Mic size={14} />}
            {recording === "requesting" ? "Opening microphone…" : recording === "finishing" ? "Finishing recording…" : recording ? "Stop recording" : "Record mic test"}
          </button>
        </div>
      </div>

      {error || current?.error ? <p role="alert" className="rounded-md border border-hairline bg-surface p-3 text-sm text-ink">{error || current?.error}</p> : null}
      <p role="status" className={loading || recording === "recording" || processing || notice ? "text-xs text-sage" : "sr-only"}>
        {loading ? "Decoding audio…" : recording === "recording" ? "Recording microphone · up to 60 seconds" : processing ? "Rendering the master…" : notice}
      </p>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_310px]">
        <section className={`${panel} space-y-4`} aria-labelledby="audio-master-comparison">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="audio-master-comparison" className="text-sm font-semibold text-ink">Before / after</h2>
            <div role="group" aria-label="A/B playback source" className="flex rounded-md border border-hairline bg-canvas p-0.5">
              {[true, false].map((dry) => (
                <button
                  key={String(dry)}
                  type="button"
                  aria-pressed={bypass === dry}
                  disabled={!master}
                  className={`rounded px-2.5 py-1.5 text-xs font-medium disabled:opacity-50 ${bypass === dry ? "bg-sage-bg text-sage" : "text-ink-muted hover:text-ink"}`}
                  onClick={() => chooseSide(dry)}
                >
                  {dry ? "A · Original" : "B · Mastered"}
                </button>
              ))}
            </div>
          </div>
          <Waveform label="Original" metrics={before} progress={duration ? position / duration : 0} selected={Boolean(master) && bypass} />
          <Waveform label="Mastered" metrics={master?.after} progress={duration ? position / duration : 0} selected={Boolean(master) && !bypass} />
          <div className="flex items-center gap-3">
            <button
              type="button"
              className={action}
              aria-label={playing ? "Pause audio" : "Play audio"}
              disabled={!playing && (!master || busy)}
              onClick={() => playing ? stopPlayback() : void playFrom(position >= duration ? 0 : position)}
            >
              {playing ? <Pause size={15} /> : <Play size={15} />}
            </button>
            <input
              type="range"
              aria-label="Playback position"
              aria-valuetext={formatShortTime(position)}
              min={0}
              max={duration || 1}
              step="any"
              value={position}
              disabled={!master || busy}
              onChange={(event) => {
                const time = event.currentTarget.valueAsNumber;
                setPosition(time);
                if (playing && time < duration) void playFrom(time);
                else if (playing) {
                  stopPlayback();
                  setPosition(time);
                }
              }}
              className="min-w-0 flex-1 accent-sage disabled:opacity-40"
            />
            <span className="shrink-0 font-mono text-xs text-ink-muted">{formatShortTime(position)} / {formatShortTime(duration)}</span>
          </div>
          <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
            {metrics.map((metric) => (
              <div key={metric.key} className="rounded-md border border-hairline bg-canvas p-2.5" title={metric.key === "range" ? metric.title : undefined}>
                <h3 className="text-xs font-medium text-ink">{metric.label} <span className="text-ink-muted">({metric.unit})</span></h3>
                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-2 gap-y-1 text-xs">
                  <dt className="text-ink-muted">Before</dt>
                  <dd className="text-right font-mono text-ink">{formatLevel(before?.[metric.key] ?? null)}</dd>
                  <dt className="text-ink-muted">After</dt>
                  <dd className="text-right font-mono text-sage">{formatLevel(master?.after[metric.key] ?? null)}</dd>
                </dl>
              </div>
            ))}
          </div>
        </section>

        <section className={`${panel} space-y-4`} aria-labelledby="audio-master-controls">
          <h2 id="audio-master-controls" className="text-sm font-semibold text-ink">Mastering controls</h2>
          <label className="grid gap-1.5 text-xs text-ink">
            Vocal preset
            <select
              className={select}
              value={preset}
              onChange={(event) => {
                const selected = event.currentTarget.value as Preset;
                setPreset(selected);
                stopPlayback();
                setNotice("");
                setSettings((previous) => ({ ...previous, ...VOCAL_PRESETS[selected] }));
              }}
            >
              {preset === "Custom" && <option disabled>Custom</option>}
              {Object.keys(VOCAL_PRESETS).map((name) => <option key={name}>{name}</option>)}
            </select>
          </label>
          <fieldset className="space-y-3 border-t border-hairline pt-2">
            <legend className="pr-2 text-xs font-semibold text-ink">Filters and vocal EQ</legend>
            <label className="flex items-center gap-2 text-xs text-ink">
              <input type="checkbox" className="accent-sage" checked={settings.highPass} onChange={(event) => updateSettings("highPass", event.currentTarget.checked)} />
              High-pass rumble filter
            </label>
            <Slider label="Cutoff" unit="Hz" min={60} max={140} value={settings.cutoff} disabled={!settings.highPass} onChange={(value) => updateSettings("cutoff", value)} />
            <Slider label="Warmth" unit="dB" min={-9} max={9} step={0.5} value={settings.warmth} onChange={(value) => updateSettings("warmth", value)} />
            <Slider label="Presence" unit="dB" min={-9} max={9} step={0.5} value={settings.presence} onChange={(value) => updateSettings("presence", value)} />
            <Slider label="Presence frequency" unit="Hz" min={2500} max={4000} step={50} value={settings.presenceHz} onChange={(value) => updateSettings("presenceHz", value)} />
            <Slider label="Air" unit="dB" min={-9} max={9} step={0.5} value={settings.air} onChange={(value) => updateSettings("air", value)} />
          </fieldset>
          <fieldset className="space-y-3 border-t border-hairline pt-2">
            <legend className="pr-2 text-xs font-semibold text-ink">Dynamics</legend>
            <Slider label="Compressor threshold" unit="dBFS" min={-48} max={0} value={settings.threshold} onChange={(value) => updateSettings("threshold", value)} />
            <Slider label="Compression ratio" unit=":1" min={1} max={12} step={0.5} value={settings.ratio} onChange={(value) => updateSettings("ratio", value)} />
            <Slider label="Makeup gain" unit="dB" min={-12} max={18} step={0.5} value={settings.makeup} disabled={settings.target !== "off"} onChange={(value) => updateSettings("makeup", value)} />
            <label className="grid gap-1.5 text-xs text-ink">
              Normalization target
              <select className={select} value={settings.target} onChange={(event) => updateSettings("target", event.currentTarget.value as MasterSettings["target"])}>
                <option value="streaming">−14 LUFS · YouTube / Spotify</option>
                <option value="podcast">−16 LUFS · Apple Podcasts</option>
                <option value="peak">−1 dBFS · Peak</option>
                <option value="off">Off · manual makeup gain</option>
              </select>
            </label>
            <p className="text-xs text-ink-muted">The limiter caps sample peaks at −1 dBFS.</p>
            {master && (settings.target === "streaming" || settings.target === "podcast") &&
              Math.abs(master.after.loudness - (settings.target === "streaming" ? -14 : -16)) > 0.3 && (
                <p className="text-xs text-ink-muted">See the comparison for the measured loudness, which differs from the target.</p>
              )}
          </fieldset>
        </section>
      </div>
    </div>
  );
}
