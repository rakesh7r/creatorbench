"use client";

import { AudioLines, Download, FileText, Loader2, Mic, Pause, Play, Plus, Split, Square, Trash2, Upload } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatCompactTimestamp } from "@/lib/auto-caption-studio";
import { encodeMp3, encodeWav, type WavSampleRate } from "@/lib/ai-voiceover-studio/encoders";
import { KokoroClient, type Device, type ModelStatus, type Precision } from "@/lib/ai-voiceover-studio/kokoro-client";
import { encodeSubtitles } from "@/lib/ai-voiceover-studio/subtitles";
import { SAMPLE_RATE, stitchScenes, type Normalization, type Timeline } from "@/lib/ai-voiceover-studio/timeline";
import { VOICE_GROUPS, type VoiceId } from "@/lib/ai-voiceover-studio/voices";
import { getIncomingFiles } from "@/lib/universal-drop";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

export interface AiVoiceoverStudioToolViewProps {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}

interface Scene {
  id: string;
  text: string;
  voice: VoiceId;
  speed: number;
  pauseMs: number;
  pcm?: Float32Array<ArrayBuffer>;
  status: "idle" | "queued" | "generating" | "ready" | "error";
  error?: string;
}

const EMPTY_SCENE: Scene = { id: "first-scene", text: "", voice: "af_heart", speed: 1, pauseMs: 400, status: "idle" };
const SAMPLE_SCRIPT: ReadonlyArray<{ text: string; voice: VoiceId }> = [
  { text: "Every good story starts with a question. What would you do if the lights went out across an entire city?", voice: "af_heart" },
  { text: "Down by the river, one window was still glowing. Inside, a radio had just picked up a voice no one recognized.", voice: "bm_fable" },
  { text: "By morning, the lights were back. But the voice on the radio had left them one final instruction.", voice: "am_michael" },
];

const panel = "rounded-[8px] border border-hairline bg-surface";
const button = "inline-flex items-center justify-center gap-1.5 rounded-[6px] border border-hairline-strong bg-canvas px-3 py-2 text-xs font-semibold text-ink hover:bg-surface-hover disabled:opacity-40";
const primary = "inline-flex items-center justify-center gap-1.5 rounded-[6px] bg-butter px-3.5 py-2 text-xs font-semibold text-butter-ink hover:bg-butter-hover disabled:opacity-40";
const field = "min-w-0 rounded-[6px] border border-hairline-strong bg-canvas px-2.5 py-2 text-xs text-ink focus:border-butter focus:outline-none disabled:opacity-60";
const label = "grid gap-1.5 text-[11px] font-medium text-ink-muted";

function createScene(text = "", voice: VoiceId = "af_heart"): Scene {
  return { ...EMPTY_SCENE, id: crypto.randomUUID(), text, voice };
}

function paragraphs(text: string) {
  return text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim().split(/\n[^\S\n]*\n+/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function showError(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function ProgressBar({ detail, percent, amount }: { detail: string; percent?: number; amount?: string }) {
  return (
    <div role="status" className="space-y-2 rounded-[6px] border border-hairline bg-canvas px-3 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs text-ink">
        <span className="inline-flex items-center gap-2"><Loader2 aria-hidden="true" size={13} className="animate-spin" />{detail}</span>
        <span className="font-mono text-[11px] tabular-nums text-ink-muted">
          {amount}{amount && percent !== undefined ? " · " : ""}{percent === undefined ? "" : `${percent}%`}
        </span>
      </div>
      {percent !== undefined && (
        <progress aria-label={detail} className="block h-1.5 w-full accent-butter" value={percent} max={100} />
      )}
    </div>
  );
}

function MasterPreview({ timeline, onPlayer, onPlay, onError }: {
  timeline: Timeline;
  onPlayer: (player: HTMLAudioElement | null) => void;
  onPlay: () => void;
  onError: (message: string) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const player = useRef<HTMLAudioElement>(null);
  const attachPlayer = useCallback((audio: HTMLAudioElement | null) => {
    player.current = audio;
    onPlayer(audio);
  }, [onPlayer]);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const duration = timeline.pcm.length / SAMPLE_RATE;

  useEffect(() => {
    const audio = player.current;
    if (!audio || !timeline.pcm.length) return;
    const url = URL.createObjectURL(encodeWav(timeline.pcm));
    audio.src = url;
    return () => {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      URL.revokeObjectURL(url);
    };
  }, [timeline.pcm]);

  useEffect(() => {
    const surface = canvas.current;
    const ctx = surface?.getContext("2d");
    if (!surface || !ctx) return;
    const { width, height } = surface;
    const { pcm, scenes } = timeline;
    const colors = getComputedStyle(surface);
    const mid = height / 2;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = colors.getPropertyValue("--text-tertiary");
    ctx.fillRect(0, mid, width, 1);
    if (pcm.length === 0) return;

    ctx.fillStyle = colors.getPropertyValue("--status-sage");
    const bars = width / 3;
    for (let i = 0; i < bars; i++) {
      const start = Math.floor(i * pcm.length / bars);
      const end = Math.max(start + 1, Math.floor((i + 1) * pcm.length / bars));
      let min = 0;
      let max = 0;
      for (let j = start; j < end; j++) {
        min = Math.min(min, pcm[j]);
        max = Math.max(max, pcm[j]);
      }
      if (min !== max) ctx.fillRect(i * 3, mid * (1 - max), 2, Math.max(1, mid * (max - min)));
    }

    ctx.fillStyle = colors.getPropertyValue("--text-primary");
    ctx.font = "14px monospace";
    scenes.forEach(({ startSample }, index) => {
      const x = width * startSample / pcm.length;
      ctx.fillRect(x, 5, 1, height - 10);
      ctx.fillText(String(index + 1), x + 5, 18);
    });
  }, [timeline]);

  function seek(next: number) {
    if (!player.current || !duration) return;
    const position = Math.max(0, Math.min(next, duration));
    player.current.currentTime = position;
    setTime(position);
  }

  function togglePlayback() {
    const audio = player.current;
    if (!audio || !duration) return;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    onPlay();
    void audio.play().catch((error: DOMException) => {
      if (error.name !== "AbortError") onError(showError(error));
    });
  }

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-[6px] border border-hairline bg-canvas">
        <canvas
          ref={canvas}
          aria-hidden="true"
          width={720}
          height={132}
          className={`block h-36 w-full ${duration ? "cursor-crosshair" : ""}`}
          onClick={(event) => {
            const bounds = event.currentTarget.getBoundingClientRect();
            seek((event.clientX - bounds.left) / bounds.width * duration);
          }}
        />
        {duration ? (
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-px bg-butter" style={{ left: `${Math.min(100, time / duration * 100)}%` }} />
        ) : (
          <span className="pointer-events-none absolute inset-0 grid place-items-center bg-canvas px-4 text-center text-xs text-ink-muted">
            Generate a scene to preview audio here.
          </span>
        )}
      </div>
      <input aria-label="Master playback position" type="range" min={0} max={duration || 1} step="any"
        value={Math.min(time, duration)} onChange={(event) => seek(event.target.valueAsNumber)}
        disabled={!duration} className="block w-full accent-butter disabled:opacity-40" />
      <div className="flex items-center justify-between gap-3">
        <button type="button" className={button} disabled={!duration} onClick={togglePlayback}>
          {playing ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
          {playing ? "Pause master" : "Play master"}
        </button>
        <span aria-label="Playback time and total duration" className="font-mono text-[11px] tabular-nums text-ink-muted">
          {formatCompactTimestamp(Math.min(time, duration))} / {formatCompactTimestamp(duration)}
        </span>
      </div>
      <audio ref={attachPlayer} preload="auto" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)} onEmptied={() => { setPlaying(false); setTime(0); }}
        onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)} />
    </div>
  );
}

export function AiVoiceoverStudioToolView({ incomingPayload, onRunComplete }: AiVoiceoverStudioToolViewProps) {
  const [scenes, setScenes] = useState<Scene[]>([EMPTY_SCENE]);
  const [device, setDevice] = useState<Device>("auto");
  const [precision, setPrecision] = useState<Precision>("q8");
  const [normalization, setNormalization] = useState<Normalization>("none");
  const [wavRate, setWavRate] = useState<WavSampleRate>(24_000);
  const [model, setModel] = useState<ModelStatus>();
  const [generating, setGenerating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const [mp3Progress, setMp3Progress] = useState<{ detail: string; percent?: number }>();
  const [playingScene, setPlayingScene] = useState<string>();
  const engine = useRef<KokoroClient | null>(null);
  const generation = useRef<AbortController | null>(null);
  const mp3Export = useRef<AbortController | null>(null);
  const fileImport = useRef<AbortController | null>(null);
  const masterPlayer = useRef<HTMLAudioElement>(null);
  const scenePlayer = useRef<HTMLAudioElement>(null);
  const sceneUrl = useRef<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const setMasterPlayer = useCallback((player: HTMLAudioElement | null) => { masterPlayer.current = player; }, []);

  useEffect(() => () => {
    generation.current?.abort();
    engine.current?.stop();
    mp3Export.current?.abort();
    fileImport.current?.abort();
    if (sceneUrl.current) URL.revokeObjectURL(sceneUrl.current);
  }, []);

  const timeline = useMemo(() => stitchScenes(
    scenes.flatMap((scene) => scene.pcm ? [{ ...scene, pcm: scene.pcm }] : []),
    normalization,
  ), [scenes, normalization]);
  const sceneCount = scenes.filter((scene) => scene.text.trim()).length;
  const readyCount = timeline.scenes.length;
  const locked = generating || importing;
  const canExport = !locked && !mp3Progress && readyCount > 0 && readyCount === sceneCount;

  function stopScene() {
    const audio = scenePlayer.current;
    audio?.pause();
    if (sceneUrl.current) {
      audio?.removeAttribute("src");
      audio?.load();
      URL.revokeObjectURL(sceneUrl.current);
      sceneUrl.current = null;
    }
    setPlayingScene(undefined);
  }

  function changeScene(id: string, patch: Partial<Scene>, invalidateAudio = false) {
    if (invalidateAudio && playingScene === id) stopScene();
    setScenes((current) => current.map((scene) => scene.id === id
      ? { ...scene, ...patch, ...(invalidateAudio ? { pcm: undefined, status: "idle", error: undefined } : {}) }
      : scene));
  }

  function loadScript(text: string) {
    const blocks = paragraphs(text);
    if (!blocks.length) throw new Error("The script is empty.");
    stopScene();
    setScenes(blocks.map((block) => createScene(block)));
    setError("");
  }

  async function importScript(files: File[]) {
    if (generation.current) return;
    fileImport.current?.abort();
    const controller = new AbortController();
    fileImport.current = controller;
    setImporting(true);
    setError("");
    try {
      if (!files.length || files.some((file) => !/\.(txt|md|markdown)$/i.test(file.name))) {
        throw new Error("Choose a .txt or .md script.");
      }
      const contents = await Promise.all(files.map((file) => file.text()));
      if (!controller.signal.aborted) loadScript(contents.join("\n\n"));
    } catch (issue) {
      if (!controller.signal.aborted) setError(showError(issue));
    } finally {
      if (!controller.signal.aborted) {
        fileImport.current = null;
        setImporting(false);
      }
    }
  }

  useIncomingPayload(incomingPayload, (payload) => {
    if (payload.kind !== "text") return;
    const files = getIncomingFiles(payload);
    if (files.length) return importScript(files);
    if (payload.text?.trim()) loadScript(payload.text);
  });

  function splitScenes() {
    stopScene();
    setScenes(scenes.flatMap((scene) => {
      const blocks = paragraphs(scene.text);
      return blocks.length < 2 ? [scene] : blocks.map((text) => ({
        ...createScene(text, scene.voice),
        speed: scene.speed,
        pauseMs: scene.pauseMs,
      }));
    }));
  }

  async function generate(targets: Scene[]) {
    if (generation.current || fileImport.current || !targets.length) return;
    const controller = new AbortController();
    generation.current = controller;
    const client = (engine.current ??= new KokoroClient());
    const ids = new Set(targets.map(({ id }) => id));
    setGenerating(true);
    setError("");
    setScenes((current) => current.map((scene) => ids.has(scene.id)
      ? { ...scene, status: "queued", error: undefined }
      : scene));

    try {
      for (const scene of targets) {
        if (controller.signal.aborted) break;
        changeScene(scene.id, { status: "generating" });
        try {
          const pcm = await client.generate({
            text: scene.text.trim(),
            voice: scene.voice,
            speed: scene.speed,
            device,
            precision: device === "webgpu" ? precision : "q8",
          }, setModel);
          if (!controller.signal.aborted) changeScene(scene.id, { pcm, status: "ready" });
        } catch (issue) {
          if (controller.signal.aborted) break;
          setModel(undefined);
          changeScene(scene.id, { status: "error", error: showError(issue) });
        }
      }
    } finally {
      if (!controller.signal.aborted) {
        generation.current = null;
        setGenerating(false);
      }
    }
  }

  function cancelGeneration() {
    generation.current?.abort();
    generation.current = null;
    engine.current?.stop();
    setGenerating(false);
    setModel(undefined);
    setScenes((current) => current.map((scene) => scene.status === "queued" || scene.status === "generating"
      ? { ...scene, status: scene.pcm ? "ready" : "idle" }
      : scene));
  }

  async function playScene(scene: Scene) {
    const audio = scenePlayer.current;
    if (!audio || !scene.pcm) return;
    stopScene();
    if (playingScene === scene.id) return;

    masterPlayer.current?.pause();
    const url = URL.createObjectURL(encodeWav(scene.pcm));
    sceneUrl.current = url;
    audio.src = url;
    setPlayingScene(scene.id);
    try {
      await audio.play();
    } catch (issue) {
      if (sceneUrl.current === url) {
        stopScene();
        setError(showError(issue));
      }
    }
  }

  async function exportFile(format: "wav" | "mp3" | "srt" | "vtt") {
    if (!canExport || mp3Export.current) return;
    setError("");
    const controller = new AbortController();
    if (format === "mp3") mp3Export.current = controller;
    try {
      let blob: Blob;
      if (format === "wav") blob = encodeWav(timeline.pcm, wavRate);
      else if (format === "mp3") {
        blob = await encodeMp3(timeline.pcm, (detail, percent) => {
          if (!controller.signal.aborted) setMp3Progress({ detail, percent });
        }, controller.signal);
      } else blob = encodeSubtitles(timeline.scenes, format);
      if (!controller.signal.aborted) {
        download(blob, `localkit-voiceover.${format}`);
        onRunComplete?.();
      }
    } catch (issue) {
      if (!controller.signal.aborted) setError(showError(issue));
    } finally {
      if (mp3Export.current === controller) {
        mp3Export.current = null;
        if (!controller.signal.aborted) setMp3Progress(undefined);
      }
    }
  }

  const totalBytes = model?.phase === "loading" ? model.total : undefined;
  const loadedBytes = model?.phase === "loading" ? model.loaded : undefined;
  const modelPercent = totalBytes && loadedBytes !== undefined
    ? Math.max(0, Math.min(100, Math.round(loadedBytes / totalBytes * 100)))
    : undefined;
  const modelAmount = loadedBytes === undefined ? undefined
    : `${(loadedBytes / 1e6).toFixed(1)}${totalBytes ? ` / ${(totalBytes / 1e6).toFixed(1)}` : ""} MB`;

  return (
    <div className="space-y-5 px-4 py-6 sm:px-7 lg:px-9"
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes("Files")) event.preventDefault();
      }}
      onDrop={(event) => {
        if (!event.dataTransfer.files.length) return;
        event.preventDefault();
        event.stopPropagation();
        if (!locked) void importScript(Array.from(event.dataTransfer.files));
      }}>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-[8px] border border-hairline bg-surface text-ink">
            <Mic size={19} aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-ink">AI Voiceover &amp; Local TTS Studio</h1>
            <p className="mt-1 text-xs text-ink-muted">Create English voiceovers on this device. Your script stays in the browser.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className={label}>Device
            <select className={field} value={device} disabled={locked} onChange={(event) => {
              engine.current?.stop();
              engine.current = null;
              setDevice(event.target.value as Device);
              setModel(undefined);
            }}>
              <option value="auto">Auto</option>
              <option value="webgpu">WebGPU</option>
              <option value="wasm">WASM</option>
            </select>
          </label>
          {device === "webgpu" && (
            <label className={label}>Precision
              <select className={field} value={precision} disabled={locked} onChange={(event) => {
                setPrecision(event.target.value as Precision);
                setModel(undefined);
              }}>
                <option value="q8">Q8</option>
                <option value="fp32">FP32</option>
              </select>
            </label>
          )}
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted" role="status">
        {model?.phase === "ready" ? (
          <>
            <span className="rounded-full border border-sage-border bg-sage-bg px-2.5 py-1 font-medium text-sage">
              {model.cached ? "Model cached" : "Model ready"}
            </span>
            <span>{model.detail}</span>
          </>
        ) : !model && <span>Kokoro 82M loads on first generation.</span>}
      </div>
      {model?.phase === "loading" && <ProgressBar detail={model.detail} percent={modelPercent} amount={modelAmount} />}
      {error && <p role="alert" className="rounded-[6px] border border-hairline-strong bg-surface px-3 py-2 text-sm text-ink">{error}</p>}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section className={`${panel} min-w-0`} aria-labelledby="voiceover-script">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-4 py-3">
            <h2 id="voiceover-script" className="flex items-center gap-2 text-sm font-semibold text-ink"><FileText size={15} aria-hidden="true" /> Script</h2>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={button} disabled={locked} onClick={() => {
                stopScene();
                setScenes(SAMPLE_SCRIPT.map(({ text, voice }) => createScene(text, voice)));
                setError("");
              }}>Load Sample Script</button>
              <button type="button" className={button} disabled={locked} onClick={() => fileInput.current?.click()}>
                <Upload size={13} aria-hidden="true" /> {importing ? "Reading script…" : "Import script"}
              </button>
              <input ref={fileInput} aria-label="Import text or Markdown script" type="file" multiple hidden accept=".txt,.md,.markdown"
                onChange={(event) => {
                  const files = Array.from(event.currentTarget.files ?? []);
                  event.currentTarget.value = "";
                  if (files.length) void importScript(files);
                }} />
            </div>
          </div>
          <div className="space-y-3 p-4">
            <div className="flex flex-wrap gap-2">
              <button type="button" className={button} disabled={locked}
                onClick={() => setScenes([...scenes, createScene()])}><Plus size={14} aria-hidden="true" /> Add scene</button>
              <button type="button" className={button} disabled={locked || !scenes.some((scene) => paragraphs(scene.text).length > 1)}
                onClick={splitScenes}><Split size={14} aria-hidden="true" /> Auto-Split Paragraphs</button>
            </div>
            {scenes.map((scene, index) => (
              <fieldset key={scene.id} className="min-w-0 space-y-3 rounded-[7px] border border-hairline bg-canvas/70 p-3">
                <legend className="px-1.5 text-xs font-semibold text-ink">Scene {index + 1}</legend>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span role="status" className={`rounded-full border px-2 py-0.5 font-mono text-[10px] capitalize ${scene.status === "ready" ? "border-sage-border bg-sage-bg text-sage" : "border-hairline bg-surface text-ink-muted"}`}>
                    {scene.status}
                  </span>
                  <button type="button" className={button} disabled={locked || scenes.length === 1} aria-label={`Remove scene ${index + 1}`}
                    onClick={() => {
                      if (playingScene === scene.id) stopScene();
                      setScenes(scenes.filter(({ id }) => id !== scene.id));
                    }}><Trash2 size={13} aria-hidden="true" /></button>
                </div>
                <textarea aria-label={`Scene ${index + 1} script`} rows={3} placeholder="Type or paste a script, or drop a .txt or .md file."
                  className={`${field} block w-full resize-y text-[13px] leading-relaxed`} value={scene.text} disabled={locked}
                  onChange={(event) => changeScene(scene.id, { text: event.target.value }, true)}
                  onPaste={(event) => {
                    const text = event.clipboardData.getData("text/plain");
                    if (scenes.length === 1 && !scene.text.trim() && paragraphs(text).length > 1) {
                      event.preventDefault();
                      event.stopPropagation();
                      loadScript(text);
                    }
                  }} />
                <div className="grid gap-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
                  <label className={label}>Voice
                    <select className={field} value={scene.voice} disabled={locked}
                      onChange={(event) => changeScene(scene.id, { voice: event.target.value as VoiceId }, true)}>
                      {VOICE_GROUPS.map((group) => (
                        <optgroup key={group.label} label={group.label}>
                          {group.voices.map(({ id, name, tone }) => <option key={id} value={id}>{name} · {tone}</option>)}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                  <label className={label}>Speed · {scene.speed.toFixed(2)}×
                    <input type="range" min={0.7} max={1.5} step={0.05} className="w-full accent-butter" value={scene.speed} disabled={locked}
                      onChange={(event) => changeScene(scene.id, { speed: event.target.valueAsNumber }, true)} />
                  </label>
                  <label className={label}>Pause after · {scene.pauseMs} ms
                    <input type="range" min={0} max={2000} step={50} className="w-full accent-butter" value={scene.pauseMs} disabled={locked}
                      onChange={(event) => changeScene(scene.id, { pauseMs: event.target.valueAsNumber })} />
                  </label>
                </div>
                {scene.error && <p role="alert" className="text-xs text-ink">{scene.error}</p>}
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={button} disabled={locked || !scene.text.trim()}
                    onClick={() => void generate([scene])}>{scene.pcm ? "Regenerate" : "Generate"}</button>
                  <button type="button" className={button} disabled={!scene.pcm} onClick={() => void playScene(scene)}>
                    {playingScene === scene.id ? <Square size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
                    {playingScene === scene.id ? "Stop" : "Play"}
                  </button>
                </div>
              </fieldset>
            ))}
            <audio ref={scenePlayer} onEnded={stopScene} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline px-4 py-3">
            <span className="text-xs text-ink-muted">{readyCount} of {sceneCount} scenes ready</span>
            {generating ? (
              <button type="button" className={button} onClick={cancelGeneration}><Square size={13} aria-hidden="true" /> Cancel generation</button>
            ) : (
              <button type="button" className={primary} disabled={locked || !sceneCount}
                onClick={() => void generate(scenes.filter((scene) => scene.text.trim()))}>
                <AudioLines size={14} aria-hidden="true" /> Generate All
              </button>
            )}
          </div>
        </section>

        <section className={`${panel} min-w-0 xl:sticky xl:top-4`} aria-labelledby="voiceover-master">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-4 py-3">
            <h2 id="voiceover-master" className="flex items-center gap-2 text-sm font-semibold text-ink"><AudioLines size={15} aria-hidden="true" /> Master timeline</h2>
            <label className={label}>Normalization
              <select className={field} value={normalization} onChange={(event) => setNormalization(event.target.value as Normalization)}>
                <option value="none">Off</option>
                <option value="peak">Peak · −1 dBFS</option>
                <option value="lufs">Loudness · −16 LUFS target</option>
              </select>
            </label>
          </div>
          <div className="p-4">
            <MasterPreview timeline={timeline} onPlayer={setMasterPlayer} onPlay={stopScene} onError={setError} />
          </div>
          <div className="space-y-3 border-t border-hairline p-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <h3 className="text-sm font-semibold text-ink">Export</h3>
              <label className={label}>WAV sample rate
                <select className={field} value={wavRate} onChange={(event) => setWavRate(Number(event.target.value) as WavSampleRate)}>
                  <option value={24_000}>24 kHz</option>
                  <option value={44_100}>44.1 kHz</option>
                </select>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(["wav", "mp3", "srt", "vtt"] as const).map((format) => (
                <button key={format} type="button" className={format === "wav" ? primary : button}
                  disabled={!canExport} onClick={() => void exportFile(format)}>
                  <Download size={13} aria-hidden="true" /> {format.toUpperCase()}
                </button>
              ))}
            </div>
            {readyCount !== sceneCount && <p className="text-xs text-ink-muted">Generate every scene with script text to enable exports.</p>}
            {mp3Progress && <ProgressBar {...mp3Progress} />}
          </div>
        </section>
      </div>
    </div>
  );
}

export default AiVoiceoverStudioToolView;
