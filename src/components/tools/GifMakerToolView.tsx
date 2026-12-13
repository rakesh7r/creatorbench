"use client";

import { ClipTimeField } from "./ClipTimeField";

import { useCallback, useEffect, useRef, useState } from "react";
import { Clapperboard, Download, Repeat, Upload } from "lucide-react";
import {
  drawGifFrame,
  encodeGif,
  getGifDimensions,
  getGifFrames,
  GIF_FRAME_RATES,
  GIF_PALETTES,
  GIF_WIDTHS,
  MAX_TRIM_SECONDS,
  MIN_TRIM_SECONDS,
  type GifOptions,
} from "@/lib/gif-maker";
import type { IncomingPayload } from "@/types/workbench";

const DEFAULT_OPTIONS: GifOptions = {
  start: 0,
  end: 0,
  speed: 1,
  boomerang: false,
  reverse: false,
  repeat: 0,
  width: 480,
  fps: 12,
  colors: 128,
  topCaption: "",
  bottomCaption: "",
};

const UPLOAD_LIMITS = [
  { name: "X mobile", mb: 5, url: "https://help.x.com/en/using-x/posting-gifs-and-pictures" },
  { name: "X web", mb: 15, url: "https://help.x.com/en/using-x/posting-gifs-and-pictures" },
  { name: "Discord free", mb: 20, url: "https://support.discord.com/hc/en-us/articles/25444343291031-File-Attachments-FAQ" },
  { name: "GitHub attachments", mb: 10, url: "https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/attaching-files" },
];

const PANEL = "min-w-0 rounded-xl border border-hairline bg-surface p-4 sm:p-5";
const FIELD = "w-full min-w-0 rounded-md border border-hairline bg-canvas px-3 py-2 text-sm text-ink";
const BUTTON = "inline-flex items-center justify-center gap-2 rounded-md border border-hairline px-3 py-2 text-sm font-medium text-ink hover:bg-surface-hover disabled:opacity-50";
const PRIMARY = "inline-flex items-center justify-center gap-2 rounded-md bg-butter px-4 py-2 text-sm font-semibold text-butter-ink hover:bg-butter-hover disabled:opacity-50";

interface GifMakerToolViewProps {
  incomingPayload?: IncomingPayload | null;
  onRunComplete: () => void;
}

export function GifMakerToolView({ incomingPayload, onRunComplete }: GifMakerToolViewProps) {
  const [file, setFile] = useState(incomingPayload?.kind === "video" ? incomingPayload.file : undefined);
  const [source, setSource] = useState<{ duration: number; width: number; height: number }>();
  const [options, setOptions] = useState(DEFAULT_OPTIONS);
  const [progress, setProgress] = useState<number | null>(null);
  const [output, setOutput] = useState<{ url: string; bytes: number }>();
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const jobRef = useRef<AbortController | null>(null);
  const durationProbe = useRef(false);

  const attachVideo = useCallback((video: HTMLVideoElement | null) => {
    videoRef.current = video;
    if (!video || !file) return;
    const url = URL.createObjectURL(file);
    video.src = url;
    return () => {
      videoRef.current = null;
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
    };
  }, [file]);

  const outputUrl = output?.url;
  useEffect(() => {
    if (outputUrl) return () => URL.revokeObjectURL(outputUrl);
  }, [outputUrl]);

  useEffect(() => () => jobRef.current?.abort(), []);

  const encoding = progress !== null;
  const frameCount = getGifFrames(options).length;
  const dimensions = source && getGifDimensions(source.width, source.height, options.width);

  useEffect(() => {
    const video = videoRef.current;
    const ctx = previewRef.current?.getContext("2d");
    if (!ctx || !video || !source || outputUrl) return;
    const paint = () => {
      if (!video.seeking && video.readyState >= 2) drawGifFrame(ctx, video, options);
    };
    paint();
    const listeners = new AbortController();
    for (const event of ["loadeddata", "seeked", "timeupdate", "pause"]) {
      video.addEventListener(event, paint, { signal: listeners.signal });
    }
    return () => listeners.abort();
  }, [source, options, outputUrl]);

  function loadFile(next?: File) {
    if (!next || jobRef.current) return;
    if (!next.type.startsWith("video/") && !/\.(mp4|webm|mov)$/i.test(next.name)) {
      setError("Choose an MP4, WebM, or MOV video.");
      return;
    }
    if (next === file) return;
    durationProbe.current = false;
    setFile(next);
    setSource(undefined);
    setOutput(undefined);
    setOptions((previous) => ({ ...previous, start: 0, end: 0 }));
    setError("");
  }

  function readMetadata(video: HTMLVideoElement) {
    if (!video.videoWidth || !video.videoHeight) {
      setError("This file has no video track.");
      return;
    }
    if (video.duration === Infinity) {
      // Live-style WebM files may only report duration after seeking to the end.
      durationProbe.current = true;
      video.currentTime = 1e10;
      return;
    }
    if (!Number.isFinite(video.duration) || video.duration < MIN_TRIM_SECONDS) {
      setError("Choose a video that is at least 0.5 seconds long.");
      return;
    }
    setSource({ duration: video.duration, width: video.videoWidth, height: video.videoHeight });
    setOptions((previous) => ({ ...previous, start: 0, end: Math.min(video.duration, MAX_TRIM_SECONDS) }));
  }

  function changeOptions(changes: Partial<GifOptions>) {
    setOptions((previous) => ({ ...previous, ...changes }));
    setOutput(undefined);
    setError("");
  }

  function changeTrim(boundary: "start" | "end", value: number, scrub: boolean) {
    if (!source) return;
    value = Math.min(source.duration, Math.max(boundary === "end" ? MIN_TRIM_SECONDS : 0, value));
    const start = boundary === "start"
      ? Math.min(source.duration - MIN_TRIM_SECONDS, Math.max(0, value))
      : Math.min(value - MIN_TRIM_SECONDS, Math.max(options.start, value - MAX_TRIM_SECONDS));
    const end = boundary === "end"
      ? Math.min(source.duration, Math.max(MIN_TRIM_SECONDS, value))
      : Math.min(start + MAX_TRIM_SECONDS, Math.max(options.end, start + MIN_TRIM_SECONDS));
    changeOptions({ start: Math.max(0, start), end });
    const video = videoRef.current;
    if (video && scrub) {
      video.pause();
      video.currentTime = boundary === "start" ? start : end;
    }
  }

  async function generate() {
    const video = videoRef.current;
    if (!source || !video?.src || jobRef.current) return;

    video.pause();
    const job = new AbortController();
    jobRef.current = job;
    setOutput(undefined);
    setError("");
    setProgress(0);
    try {
      const blob = await encodeGif(video.src, options, job.signal, setProgress);
      job.signal.throwIfAborted();
      setOutput({ url: URL.createObjectURL(blob), bytes: blob.size });
      onRunComplete();
    } catch (cause) {
      if (!job.signal.aborted) {
        setError(cause instanceof Error ? cause.message : "Could not generate the GIF.");
      }
    } finally {
      jobRef.current = null;
      if (!job.signal.aborted || videoRef.current) setProgress(null);
    }
  }

  const fileName = file?.name.replace(/\.[^.]+$/, "") || "loop";
  const percent = frameCount ? Math.floor(((progress ?? 0) / frameCount) * 100) : 0;

  return (
    <section className="flex h-full min-h-0 flex-col overflow-y-auto bg-canvas text-ink">
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-7">
        <header className="mb-5 flex items-start gap-3">
          <span className="rounded-lg bg-butter p-2.5 text-butter-ink"><Clapperboard size={22} /></span>
          <div>
            <h1 className="text-xl font-semibold tracking-display sm:text-2xl">Video-to-GIF &amp; Loop Clip Maker</h1>
            <p className="mt-1 text-sm text-ink-muted">Trim a video and export a looping GIF in your browser.</p>
          </div>
        </header>

        <input
          ref={inputRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
          className="hidden"
          onChange={(event) => {
            loadFile(event.currentTarget.files?.[0]);
            event.currentTarget.value = "";
          }}
        />

        <div className="grid content-start gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <div className="grid content-start gap-4">
            <section
              className={`${PANEL} ${dragging ? "border-butter" : ""}`}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = encoding ? "none" : "copy";
                if (!encoding) setDragging(true);
              }}
              onDragLeave={(event) => {
                if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
                  setDragging(false);
                }
              }}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                loadFile(event.dataTransfer.files[0]);
              }}
            >
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold">Source video</h2>
                {file && (
                  <button type="button" disabled={encoding} className={BUTTON} onClick={() => inputRef.current?.click()}>
                    <Upload size={14} /> Replace video
                  </button>
                )}
              </div>
              {file ? (
                <>
                  <video
                    ref={attachVideo}
                    controls
                    muted
                    playsInline
                    preload="auto"
                    aria-label="Source video"
                    className="mx-auto max-h-80 w-full rounded-lg bg-black object-contain"
                    onLoadedMetadata={(event) => readMetadata(event.currentTarget)}
                    onSeeked={(event) => {
                      if (!durationProbe.current) return;
                      durationProbe.current = false;
                      const video = event.currentTarget;
                      video.currentTime = 0;
                      if (Number.isFinite(video.duration)) readMetadata(video);
                      else setError("Could not determine the video duration.");
                    }}
                    onError={() => {
                      setSource(undefined);
                      setError("This browser could not open the video. Try a file with a supported codec, such as H.264 MP4.");
                    }}
                  />
                  <p className="mt-2 truncate text-xs text-ink-muted" title={file.name}>{file.name}</p>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="grid min-h-44 w-full place-content-center justify-items-center gap-2 rounded-lg border border-dashed border-hairline-strong bg-canvas px-4 text-center hover:border-butter"
                >
                  <Upload size={22} className="text-butter" />
                  <span className="text-sm font-semibold">Drop a video or choose a file</span>
                  <span className="text-xs text-ink-muted">MP4, WebM, or MOV</span>
                </button>
              )}
            </section>

            <section className={PANEL}>
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold">GIF preview</h2>
                {output && (
                  <span className="rounded-md bg-sage-bg px-2 py-1 font-mono text-xs text-sage">
                    {output.bytes.toLocaleString()} bytes
                  </span>
                )}
              </div>
              {output ? (
                <>
                  {/* The local blob is already encoded and needs no image optimization. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={output.url} alt="Generated looping GIF" className="mx-auto max-h-96 max-w-full rounded-lg object-contain" />
                  <div className="mt-4 flex flex-wrap gap-2" aria-label="Attachment size limits">
                    {UPLOAD_LIMITS.map(({ name, mb, url }) => {
                      const fits = output.bytes <= mb * 1_000_000;
                      return (
                        <a key={name} href={url} target="_blank" rel="noreferrer" className={`rounded-md px-2 py-1 text-xs hover:underline ${fits ? "bg-sage-bg text-sage" : "bg-butter/15 text-butter"}`}>
                          {name} · {fits ? "Fits" : "Over"} {mb} MB
                        </a>
                      );
                    })}
                  </div>
                  <a href={output.url} download={`${fileName}.gif`} className={`${PRIMARY} mt-4`}>
                    <Download size={16} /> Download GIF
                  </a>
                </>
              ) : dimensions ? (
                <>
                  <canvas ref={previewRef} width={dimensions.width} height={dimensions.height}
                    aria-label="Caption preview" className="mx-auto max-h-80 max-w-full rounded-lg" />
                  <p className="mt-2 text-xs text-ink-muted">{encoding ? "Encoding…" : "Current frame · Generate to see loop timing and palette."}</p>
                </>
              ) : (
                <div className="grid min-h-32 place-content-center justify-items-center gap-2 rounded-lg bg-canvas px-4 text-center text-sm text-ink-muted">
                  <Repeat size={20} />
                  <p>{encoding ? "Encoding your loop…" : "Your animated GIF will appear here."}</p>
                </div>
              )}
            </section>
          </div>

          <section className={PANEL}>
            <fieldset disabled={!source || encoding} className="space-y-5 disabled:opacity-60">
              <legend className="mb-4 text-sm font-semibold">Loop and export settings</legend>
              <div className="space-y-3">
                {(["start", "end"] as const).map((boundary) => (
                  <div key={boundary}>
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <label htmlFor={`gif-${boundary}`} className="capitalize">{boundary} time</label>
                      <ClipTimeField label={boundary === "start" ? "Start" : "End"} seconds={options[boundary]}
                        onCommit={(value) => changeTrim(boundary, value, true)} />
                      <button
                        type="button"
                        className={`${BUTTON} px-2 py-1 text-xs`}
                        aria-label={`Set ${boundary} to playhead`}
                        onClick={() => changeTrim(boundary, videoRef.current?.currentTime ?? 0, false)}
                      >
                        Use playhead
                      </button>
                    </div>
                    <input
                      id={`gif-${boundary}`}
                      type="range"
                      min={boundary === "start" ? 0 : MIN_TRIM_SECONDS}
                      max={boundary === "start" ? Math.max(0, (source?.duration ?? 0) - MIN_TRIM_SECONDS) : source?.duration ?? MIN_TRIM_SECONDS}
                      step="any"
                      value={options[boundary]}
                      aria-valuetext={`${options[boundary].toFixed(2)} seconds`}
                      className="mt-2 w-full"
                      onChange={(event) => changeTrim(boundary, event.currentTarget.valueAsNumber, true)}
                    />
                  </div>
                ))}
                <p className="text-xs text-ink-muted">
                  {source ? `${(options.end - options.start).toFixed(2)} s selected · ` : ""}Trim length 0.5–15 s
                </p>
              </div>

              <label className="block text-sm">
                <span className="flex justify-between gap-2">
                  Speed <span className="font-mono text-xs text-ink-muted">{options.speed.toFixed(1)}×</span>
                </span>
                <input
                  type="range" min={0.5} max={2} step={0.1} value={options.speed}
                  aria-valuetext={`${options.speed.toFixed(1)} times`}
                  className="mt-2 w-full"
                  onChange={(event) => changeOptions({ speed: event.currentTarget.valueAsNumber })}
                />
              </label>

              <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={options.boomerang} onChange={(event) => changeOptions({ boomerang: event.currentTarget.checked })} />
                  Boomerang (ping-pong)
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={options.reverse} onChange={(event) => changeOptions({ reverse: event.currentTarget.checked })} />
                  Reverse
                </label>
              </div>

              <label className="block space-y-1 text-xs">
                <span>Loop count</span>
                <select className={FIELD} value={options.repeat} onChange={(event) => changeOptions({ repeat: Number(event.target.value) })}>
                  <option value={0}>Loop forever</option>
                  <option value={-1}>Play once</option>
                  <option value={2}>Play 3 times</option>
                  <option value={4}>Play 5 times</option>
                </select>
              </label>
              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1 text-xs">
                  <span>Width</span>
                  <select value={options.width} className={FIELD} onChange={(event) => changeOptions({ width: GIF_WIDTHS[event.currentTarget.selectedIndex] })}>
                    {GIF_WIDTHS.map((width) => <option key={width} value={width}>{width} px</option>)}
                  </select>
                </label>
                <label className="space-y-1 text-xs">
                  <span>FPS</span>
                  <select value={options.fps} className={FIELD} onChange={(event) => changeOptions({ fps: GIF_FRAME_RATES[event.currentTarget.selectedIndex] })}>
                    {GIF_FRAME_RATES.map((fps) => <option key={fps} value={fps}>{fps}</option>)}
                  </select>
                </label>
                <label className="space-y-1 text-xs">
                  <span>Colors</span>
                  <select value={options.colors} className={FIELD} onChange={(event) => changeOptions({ colors: GIF_PALETTES[event.currentTarget.selectedIndex] })}>
                    {GIF_PALETTES.map((colors) => <option key={colors} value={colors}>{colors}</option>)}
                  </select>
                </label>
              </div>

              <div className="grid gap-3">
                <label className="space-y-1 text-xs">
                  <span>Top caption</span>
                  <input type="text" value={options.topCaption} maxLength={120} placeholder="Optional" className={FIELD} onChange={(event) => changeOptions({ topCaption: event.currentTarget.value })} />
                </label>
                <label className="space-y-1 text-xs">
                  <span>Bottom caption</span>
                  <input type="text" value={options.bottomCaption} maxLength={120} placeholder="Optional" className={FIELD} onChange={(event) => changeOptions({ bottomCaption: event.currentTarget.value })} />
                </label>
              </div>
            </fieldset>

            <div className="mt-5 border-t border-hairline pt-4">
              {dimensions && (
                <p className="mb-3 font-mono text-xs text-ink-muted">
                  ~{frameCount} frames · {(frameCount / options.fps).toFixed(2)} s · {dimensions.width} × {dimensions.height} px
                </p>
              )}
              {encoding ? (
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <label htmlFor="gif-progress" className="text-xs text-ink-muted">
                      {percent}% · {progress} of {frameCount} frames
                    </label>
                    <progress id="gif-progress" aria-label="GIF encoding progress" value={progress} max={frameCount} className="block h-2 w-full overflow-hidden rounded bg-canvas [&::-webkit-progress-bar]:bg-canvas [&::-webkit-progress-value]:bg-butter [&::-moz-progress-bar]:bg-butter" />
                  </div>
                  <button type="button" className={BUTTON} onClick={() => jobRef.current?.abort()}>Cancel</button>
                </div>
              ) : (
                <button type="button" disabled={!source} className={PRIMARY} onClick={() => void generate()}>
                  <Clapperboard size={16} /> Generate GIF
                </button>
              )}
              {error && <p role="alert" className="mt-3 text-sm text-butter">{error}</p>}
            </div>
          </section>
        </div>
      </div>
    </section>
  );
}
