"use client";

import { ClipTimeField } from "./ClipTimeField";

import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import { Download, Film, Pause, Play, Scissors, Upload } from "lucide-react";
import {
  clipMimeType,
  type ClipFormat,
  createVideoAudio,
  createVideoRenderer,
  exportVideoClip,
  formatVideoTime,
  getVideoDimensions,
  VIDEO_ASPECTS,
  type VideoAspect,
  type VideoFraming,
} from "@/lib/video-trimmer";
import type { IncomingPayload } from "@/types/workbench";

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const DEFAULT_FRAMING: VideoFraming = {
  mode: "crop",
  focalX: 50,
  focalY: 50,
  backdrop: "#191613",
  brightness: 100,
  contrast: 100,
  saturation: 100,
  flip: false,
};
const BUTTON = "inline-flex items-center justify-center gap-2 rounded-md border border-hairline bg-surface px-3 py-2 font-medium text-ink hover:bg-surface-hover disabled:opacity-50";
const PRIMARY = "inline-flex items-center justify-center gap-2 rounded-md bg-butter px-3.5 py-2 font-semibold text-butter-ink hover:bg-butter-hover disabled:opacity-50";
const PANEL = "min-w-0 space-y-3 rounded-lg border border-hairline bg-surface p-4";
const RANGE = "block w-full accent-butter";
const SELECT = "w-full rounded-md border border-hairline bg-canvas px-2.5 py-2 text-ink";

interface VideoTrimmerToolViewProps {
  incomingPayload: IncomingPayload | null;
  onRunComplete: () => void;
}

export function VideoTrimmerToolView({ incomingPayload, onRunComplete }: VideoTrimmerToolViewProps) {
  const [source, setSource] = useState(() => ({
    file: incomingPayload?.kind === "video" ? incomingPayload.file : undefined,
    revision: 0,
  }));
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fileError, setFileError] = useState("");
  const picker = useRef<HTMLInputElement>(null);

  function load(file: File) {
    if (busy) return;
    if (!file.size || (!file.type.startsWith("video/") && !/\.(mp4|webm|mov)$/i.test(file.name))) {
      setFileError("Choose a non-empty MP4, WebM, or MOV video.");
      return;
    }
    setFileError("");
    setSource((previous) => ({ file, revision: previous.revision + 1 }));
  }

  function drop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) load(file);
  }

  return (
    <div
      className="mx-auto w-full max-w-[1320px] space-y-5 px-5 py-7 text-sm lg:px-9"
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = busy ? "none" : "copy";
        if (!busy) setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
          setDragging(false);
        }
      }}
      onDrop={drop}
    >
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <p className="mb-1.5 text-xs font-medium text-sage">Video &amp; Audio · On-device editing</p>
          <h1 className="text-[24px] font-bold tracking-display text-ink">Video Trimmer, Speed &amp; Aspect Converter</h1>
          <p className="mt-1 text-ink-muted">Cut a clip, adjust its speed, and frame it for your platform.</p>
        </div>
        <input
          ref={picker}
          type="file"
          accept=".mp4,.webm,.mov,video/mp4,video/webm,video/quicktime"
          hidden
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (file) load(file);
            event.currentTarget.value = "";
          }}
        />
        {source.file && (
          <button type="button" className={BUTTON} disabled={busy} onClick={() => picker.current?.click()}>
            <Upload size={15} /> Replace video
          </button>
        )}
      </header>

      {fileError && <p role="alert" className={PANEL}>{fileError}</p>}

      <div className={dragging ? "rounded-lg ring-2 ring-butter ring-offset-4 ring-offset-canvas" : ""}>
        {source.file ? (
          <VideoEditor
            key={source.revision}
            file={source.file}
            onBusyChange={setBusy}
            onRunComplete={onRunComplete}
          />
        ) : (
          <button
            type="button"
            className="flex min-h-72 w-full flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-hairline-strong bg-surface p-6 text-ink hover:bg-surface-hover"
            onClick={() => picker.current?.click()}
          >
            <Film size={28} className="text-sage" />
            <span className="text-lg font-semibold">Choose or drop a video</span>
            <span className="text-ink-muted">MP4, WebM, or MOV · Files stay on this device</span>
          </button>
        )}
      </div>
    </div>
  );
}

function VideoEditor({ file, onBusyChange, onRunComplete }: {
  file: File;
  onBusyChange: (busy: boolean) => void;
  onRunComplete: () => void;
}) {
  const [source, setSource] = useState<{ duration: number; width: number; height: number } | null>(null);
  const [trim, setTrim] = useState({ start: 0, end: 0 });
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(100);
  const [aspect, setAspect] = useState<VideoAspect>("original");
  const [framing, setFraming] = useState(DEFAULT_FRAMING);
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<{ url: string; format: ClipFormat; width: number; height: number } | null>(null);
  const [error, setError] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const resultRef = useRef<HTMLVideoElement>(null);
  const renderer = useRef<ReturnType<typeof createVideoRenderer>>(null);
  const audioRef = useRef<ReturnType<typeof createVideoAudio> | null>(null);
  const exportRef = useRef<AbortController | null>(null);

  const [width, height] = source ? getVideoDimensions(source.width, source.height, aspect) : [2, 2];
  const busy = progress !== null;
  const clipDuration = (trim.end - trim.start) / speed;
  const filename = (file.name.replace(/\.[^.]+$/, "") || "video") + `-trimmed.${result?.format}`;

  useEffect(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const url = URL.createObjectURL(file);
    const listeners = new AbortController();
    let probeTimeout = 0;

    function initialize() {
      if (!video) return;
      if (!renderer.current) {
        setError("This browser could not initialize the canvas preview.");
        return;
      }
      const { duration, videoWidth, videoHeight } = video;
      if (!Number.isFinite(duration) || duration <= 0 || !videoWidth || !videoHeight) {
        setError("This file needs a video track and a duration the browser can determine.");
        return;
      }
      setSource({ duration, width: videoWidth, height: videoHeight });
      setTrim({ start: 0, end: duration });
    }

    video.addEventListener("loadedmetadata", () => {
      if (video.duration !== Infinity || !video.videoWidth) {
        initialize();
        return;
      }
      // Live-format WebM files can omit duration. Seek past the last frame to let the browser find it.
      probeTimeout = window.setTimeout(initialize, 10000);
      video.addEventListener("seeked", () => {
        clearTimeout(probeTimeout);
        video.currentTime = 0;
        initialize();
      }, { once: true, signal: listeners.signal });
      video.currentTime = 1e10;
    }, { signal: listeners.signal });

    renderer.current = createVideoRenderer(canvas);
    video.src = url;
    return () => {
      listeners.abort();
      clearTimeout(probeTimeout);
      exportRef.current?.abort();
      video.pause();
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
      void audioRef.current?.context.close().catch(() => {});
      audioRef.current = null;
    };
  }, [file]);

  useEffect(() => () => {
    if (result) URL.revokeObjectURL(result.url);
  }, [result]);

  const draw = useCallback(() => {
    const video = videoRef.current;
    if (video) renderer.current?.(video, framing);
  }, [framing]);

  useEffect(() => {
    if (!source || busy) return;
    draw();
    if (!playing) return;

    let frame = 0;
    function update() {
      const video = videoRef.current;
      if (!video || video.paused) return;
      if (video.currentTime >= trim.end) {
        video.pause();
        video.currentTime = trim.end;
        return;
      }
      draw();
      frame = requestAnimationFrame(update);
    }

    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [busy, draw, height, playing, source, trim.end, width]);

  function seek(time: number) {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = time;
    setPlayhead(video.currentTime);
  }

  const setTrimPoint = useCallback((edge: "start" | "end", time: number, scrub: boolean) => {
    const video = videoRef.current;
    if (!source || !video || exportRef.current) return;
    const gap = Math.min(0.1, source.duration);
    const point = edge === "start"
      ? Math.max(0, Math.min(time, trim.end - gap))
      : Math.min(source.duration, Math.max(time, trim.start + gap));

    setTrim((current) => ({ ...current, [edge]: point }));
    if (scrub) {
      video.pause();
      video.currentTime = point;
      setPlayhead(video.currentTime);
    }
  }, [source, trim.end, trim.start]);

  useEffect(() => {
    if (!source || busy) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable ||
        target.closest("select, textarea, input:not([type=range]), [role=dialog], video[controls]"))) return;

      const key = event.key.toLowerCase();
      const video = videoRef.current;
      if (!video || (key !== "i" && key !== "o")) return;
      event.preventDefault();
      setTrimPoint(key === "i" ? "start" : "end", video.currentTime, false);
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [busy, setTrimPoint, source]);

  function changeSound(nextMuted: boolean, nextVolume: number) {
    setMuted(nextMuted);
    setVolume(nextVolume);
    if (audioRef.current) audioRef.current.gain.gain.value = nextMuted ? 0 : nextVolume / 100;
  }

  function getAudio(video: HTMLVideoElement) {
    const audio = audioRef.current ??= createVideoAudio(video);
    audio.gain.gain.value = muted ? 0 : volume / 100;
    return audio;
  }

  async function togglePlayback() {
    const video = videoRef.current;
    if (!source || !video || exportRef.current) return;
    if (!video.paused) {
      video.pause();
      return;
    }

    try {
      setError("");
      if (video.currentTime < trim.start || video.currentTime >= trim.end) seek(trim.start);
      video.playbackRate = speed;
      const audio = getAudio(video);
      await Promise.all([audio.context.resume(), video.play()]);
    } catch {
      video.pause();
      setError("Preview playback could not start.");
    }
  }

  async function exportClip(format: ClipFormat) {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!source || !video || !canvas || !renderer.current || exportRef.current) return;

    const controller = new AbortController();
    exportRef.current = controller;
    onBusyChange(true);
    setProgress(0);
    setError("");
    resultRef.current?.pause();
    try {
      const audio = muted || volume === 0 ? null : getAudio(video);
      if (!audio) {
        // A muted export can start before a preview has created the audio graph.
        video.muted = true;
      }
      const blob = await exportVideoClip({
        video,
        canvas,
        format,
        renderFrame: draw,
        audio,
        start: trim.start,
        end: trim.end,
        speed,
        signal: controller.signal,
        onProgress: setProgress,
      });
      controller.signal.throwIfAborted();
      setResult({ url: URL.createObjectURL(blob), format, width, height });
      onRunComplete();
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(cause instanceof Error ? cause.message : "The clip could not be exported.");
      }
    } finally {
      video.muted = false;
      exportRef.current = null;
      onBusyChange(false);
      setProgress(null);
    }
  }

  function updateFraming<K extends keyof VideoFraming>(key: K, value: VideoFraming[K]) {
    setFraming((current) => ({ ...current, [key]: value }));
  }

  return (
    <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="min-w-0 space-y-4">
        <video
          ref={videoRef}
          hidden
          playsInline
          preload="auto"
          onLoadedData={draw}
          onSeeked={draw}
          onTimeUpdate={({ currentTarget }) => setPlayhead(currentTarget.currentTime)}
          onPlaying={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onError={() => {
            setSource(null);
            setError("This browser could not open the video. Try an MP4 encoded with H.264 or a WebM file.");
          }}
        />

        <section aria-label="Clip preview" className="overflow-hidden rounded-lg border border-hairline bg-surface">
          <div className="flex items-center gap-3 border-b border-hairline px-4 py-2.5">
            <Film size={15} className="shrink-0 text-sage" />
            <span className="min-w-0 grow truncate text-ink" title={file.name}>{file.name}</span>
            {source && <span className="shrink-0 font-mono text-xs text-ink-muted">{width} × {height}</span>}
          </div>
          <div className="flex min-h-48 items-center justify-center bg-[#12100f] sm:min-h-64">
            {!source && <p className="px-4 py-10 text-center text-sm text-white">{error ? "Preview unavailable" : "Opening local video…"}</p>}
            <canvas
              ref={canvasRef}
              width={width}
              height={height}
              aria-label="Edited video preview"
              hidden={!source}
              className="max-h-[min(58vh,34rem)] max-w-full object-contain"
            />
          </div>

          {source && (
            <fieldset disabled={busy} className="flex min-w-0 flex-wrap items-center gap-3 px-4 py-3">
              <button type="button" className={BUTTON} onClick={() => void togglePlayback()}>
                {playing ? <Pause size={15} /> : <Play size={15} />}
                {playing ? "Pause" : "Play clip"}
              </button>
              <input
                aria-label="Playhead"
                aria-valuetext={formatVideoTime(playhead)}
                className={`min-w-28 flex-1 ${RANGE}`}
                type="range"
                min={0}
                max={source.duration}
                step="any"
                value={playhead}
                onChange={(event) => {
                  videoRef.current?.pause();
                  seek(event.currentTarget.valueAsNumber);
                }}
              />
              <span className="font-mono text-xs tabular-nums text-ink-muted">
                {formatVideoTime(playhead)} / {formatVideoTime(source.duration)}
              </span>
            </fieldset>
          )}
        </section>

        {source && (
          <fieldset aria-label="Trim" className={PANEL} disabled={busy}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-semibold text-ink">Trim</h2>
              <p className="font-mono text-xs tabular-nums text-sage">Output duration {formatVideoTime(clipDuration)}</p>
            </div>
            <div aria-hidden="true" className="relative h-2 overflow-hidden rounded-full bg-canvas">
              <div
                className="absolute h-full rounded-full bg-butter"
                style={{ left: `${trim.start / source.duration * 100}%`, width: `${(trim.end - trim.start) / source.duration * 100}%` }}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {(["start", "end"] as const).map((edge) => {
                const isStart = edge === "start";
                const label = isStart ? "In" : "Out";
                return (
                  <div key={edge} className="space-y-2">
                    <label className="block space-y-2">
                      <span className="flex justify-between gap-2 text-ink-muted">
                        {label} point <span className="font-mono text-xs tabular-nums text-ink">{formatVideoTime(trim[edge])}</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={source.duration}
                        step="any"
                        value={trim[edge]}
                        aria-valuetext={formatVideoTime(trim[edge])}
                        onChange={(event) => setTrimPoint(edge, event.currentTarget.valueAsNumber, true)}
                        onKeyDown={(event) => {
                          if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
                          event.preventDefault();
                          const direction = event.key === "ArrowLeft" || event.key === "ArrowDown" ? -1 : 1;
                          setTrimPoint(edge, trim[edge] + direction * (event.shiftKey ? 0.1 : 0.01), true);
                        }}
                        className={RANGE}
                      />
                    </label>
                    <ClipTimeField label={label} seconds={trim[edge]} onCommit={(time) => setTrimPoint(edge, time, true)} />{" "}
                    <button
                      type="button"
                      className={BUTTON}
                      aria-keyshortcuts={isStart ? "I" : "O"}
                      onClick={() => setTrimPoint(edge, videoRef.current?.currentTime ?? playhead, false)}
                    >
                      Set {label} <kbd className="rounded border border-hairline px-1 text-xs text-ink-muted">{isStart ? "I" : "O"}</kbd>
                    </button>
                  </div>
                );
              })}
            </div>
          </fieldset>
        )}

        {error && <p role="alert" className={PANEL}>{error}</p>}

        {result && (
          <section className={PANEL}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold text-ink">Last export <span className="font-mono text-xs font-normal text-ink-muted">{result.width} × {result.height}</span></h2>
              <a href={result.url} download={filename} className={PRIMARY}><Download size={15} /> Download {result.format.toUpperCase()}</a>
            </div>
            <video ref={resultRef} src={result.url} controls playsInline aria-label="Exported clip" className="mx-auto max-h-80 w-full rounded bg-black" />
          </section>
        )}
      </div>

      {source && (
        <div className="min-w-0 space-y-4">
          <fieldset aria-label="Speed and audio" className={PANEL} disabled={busy}>
            <h2 className="font-semibold text-ink">Speed &amp; audio</h2>
            <label className="block space-y-1.5 text-ink-muted">
              <span>Playback speed</span>
              <select className={SELECT} value={speed} onChange={(event) => {
                const nextSpeed = Number(event.currentTarget.value);
                if (videoRef.current) videoRef.current.playbackRate = nextSpeed;
                setSpeed(nextSpeed);
              }}>
                {SPEEDS.map((rate) => <option key={rate} value={rate}>{rate}×</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" className="accent-butter" checked={muted} onChange={(event) => changeSound(event.currentTarget.checked, volume)} />
              Mute audio
            </label>
            <PercentRange label="Volume gain" value={volume} max={150} disabled={muted} onChange={(value) => changeSound(muted, value)} />
          </fieldset>

          <fieldset aria-label="Framing" className={PANEL} disabled={busy}>
            <h2 className="font-semibold text-ink">Framing</h2>
            <label className="block space-y-1.5 text-ink-muted">
              <span>Aspect ratio</span>
              <select className={SELECT} value={aspect} onChange={(event) => setAspect(event.currentTarget.value as VideoAspect)}>
                {Object.entries(VIDEO_ASPECTS).map(([id, preset]) => <option key={id} value={id}>{preset.label}</option>)}
              </select>
            </label>
            <label className="block space-y-1.5 text-ink-muted">
              <span>Frame fill</span>
              <select className={SELECT} value={framing.mode} onChange={(event) => updateFraming("mode", event.currentTarget.value as VideoFraming["mode"])}>
                <option value="crop">Crop</option>
                <option value="blur">Fit · Blurred video</option>
                <option value="solid">Fit · Solid backdrop</option>
              </select>
            </label>
            {framing.mode === "crop" && (
              <>
                <PercentRange label="Focal X" value={framing.focalX} onChange={(value) => updateFraming("focalX", value)} />
                <PercentRange label="Focal Y" value={framing.focalY} onChange={(value) => updateFraming("focalY", value)} />
              </>
            )}
            {framing.mode === "solid" && (
              <label className="flex items-center justify-between gap-2 text-ink-muted">
                Backdrop color
                <input type="color" className="h-8 w-12 rounded border border-hairline bg-canvas" value={framing.backdrop} onChange={(event) => updateFraming("backdrop", event.currentTarget.value)} />
              </label>
            )}
          </fieldset>

          <fieldset aria-label="Image adjustments" className={PANEL} disabled={busy}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold text-ink">Image adjustments</h2>
              <button type="button" className="text-xs text-sage hover:underline" onClick={() => setFraming((current) => ({
                ...current, brightness: 100, contrast: 100, saturation: 100, flip: false,
              }))}>Reset</button>
            </div>
            <PercentRange label="Brightness" value={framing.brightness} max={200} onChange={(value) => updateFraming("brightness", value)} />
            <PercentRange label="Contrast" value={framing.contrast} max={200} onChange={(value) => updateFraming("contrast", value)} />
            <PercentRange label="Saturation" value={framing.saturation} max={200} onChange={(value) => updateFraming("saturation", value)} />
            <label className="flex items-center gap-2">
              <input type="checkbox" className="accent-butter" checked={framing.flip} onChange={(event) => updateFraming("flip", event.currentTarget.checked)} />
              Horizontal flip
            </label>
          </fieldset>

          <section aria-label="Export" className={PANEL}>
            {progress === null ? (
              <>
                <div className="flex flex-wrap gap-2">
                  {(["mp4", "webm"] as const).map((format) => (
                    <button key={format} type="button" disabled={!clipMimeType(format, !muted && volume > 0)}
                      className={`flex-1 whitespace-nowrap ${format === "mp4" ? PRIMARY : BUTTON}`}
                      onClick={() => void exportClip(format)}>
                      <Scissors size={15} /> Export {format === "mp4" ? "MP4" : "WebM"}
                    </button>
                  ))}
                </div>
                {!clipMimeType("mp4", !muted && volume > 0) && <p className="text-xs text-ink-muted">MP4 recording is unavailable in this browser. Use WebM or try Chrome.</p>}
                <p className="text-xs text-ink-muted">Records in real time at up to 30 fps and 1920 px on the long edge. Keep this tab visible.</p>
              </>
            ) : (
              <>
                <label className="block space-y-2">
                  <span className="flex justify-between gap-2 font-medium">Exporting clip <span>{progress}%</span></span>
                  <progress className="block h-2 w-full accent-butter" max={100} value={progress} />
                </label>
                <button type="button" className={BUTTON} onClick={() => exportRef.current?.abort()}>Cancel export</button>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function PercentRange({ label, value, max = 100, disabled, onChange }: {
  label: string;
  value: number;
  max?: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block space-y-1.5 text-ink-muted">
      <span className="flex justify-between gap-2">
        {label} <span className="font-mono text-xs tabular-nums text-ink">{value}%</span>
      </span>
      <input type="range" className={RANGE} min={0} max={max} value={value} disabled={disabled} onChange={(event) => onChange(event.currentTarget.valueAsNumber)} />
    </label>
  );
}
