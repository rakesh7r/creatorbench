"use client";

import { Download, Film, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatVideoTime } from "@/lib/video-trimmer";
import {
  buildCompressionArgs,
  estimateOutputBytes,
  formatSizeSavings,
  getCompressionPlan,
  MIN_VIDEO_KBPS,
  SOCIAL_COMPRESSION_PRESETS,
  type CompressionAudioKbps,
  type CompressionResolution,
  type FrameRateLimit,
  type SocialCompressionPreset,
} from "@/lib/video-compressor-social";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

const PRESETS = Object.keys(SOCIAL_COMPRESSION_PRESETS) as SocialCompressionPreset[];
const PANEL = "min-w-0 space-y-3 rounded-lg border border-hairline bg-surface p-4";
const BUTTON = "inline-flex items-center justify-center gap-2 rounded-md border border-hairline bg-surface px-3 py-2 font-medium text-ink hover:bg-surface-hover disabled:opacity-50";
const PRIMARY = "inline-flex items-center justify-center gap-2 rounded-md bg-butter px-3.5 py-2 font-semibold text-butter-ink hover:bg-butter-hover disabled:opacity-50";
const FIELD = "w-full rounded-md border border-hairline bg-canvas px-2.5 py-2 text-ink";
const VIDEO = "max-h-80 w-full rounded-md bg-[#12100f]";

type VideoMetadata = { duration: number; width: number; height: number };
type Progress = { label: string; percent?: number };

function formatSize(bytes: number) {
  return bytes < 1_000_000
    ? `${(bytes / 1_000).toFixed(1)} KB`
    : `${(bytes / 1_000_000).toFixed(2)} MB`;
}

async function probeVideo(file: File): Promise<VideoMetadata> {
  const { loadFfmpegSingleThread } = await import("@/lib/video-editor/ffmpeg-export");
  const ffmpeg = await loadFfmpegSingleThread();
  const path = `compressor-probe-${crypto.randomUUID()}`;
  const report = `${path}.json`;
  try {
    await ffmpeg.writeFile(path, new Uint8Array(await file.arrayBuffer()));
    // The bundled core can return -1 on a successful probe. Validate the report itself.
    await ffmpeg.ffprobe([
      "-v", "error", "-select_streams", "V:0",
      "-show_entries", "format=duration:stream=width,height,duration:stream_side_data=rotation",
      "-of", "json", "-o", report, path,
    ]);
    const data = JSON.parse(String(await ffmpeg.readFile(report, "utf8"))) as {
      format?: { duration?: string };
      streams?: { width: number; height: number; duration?: string; side_data_list?: { rotation?: number }[] }[];
    };
    const stream = data.streams?.[0];
    if (!stream?.width || !stream.height) throw new Error("Video dimensions are missing");

    let duration = Number(data.format?.duration ?? stream.duration);
    if (!Number.isFinite(duration) || duration <= 0) {
      // WebM recordings can omit duration from the container header.
      await ffmpeg.deleteFile(report);
      await ffmpeg.ffprobe([
        "-v", "error", "-select_streams", "V:0",
        "-show_entries", "packet=pts_time,duration_time", "-of", "json", "-o", report, path,
      ]);
      const { packets = [] } = JSON.parse(String(await ffmpeg.readFile(report, "utf8"))) as {
        packets?: { pts_time?: string; duration_time?: string }[];
      };
      let start = Infinity;
      let end = -Infinity;
      for (const packet of packets) {
        const timestamp = Number(packet.pts_time);
        if (!Number.isFinite(timestamp)) continue;
        start = Math.min(start, timestamp);
        end = Math.max(end, timestamp + (Number(packet.duration_time) || 0));
      }
      duration = end - start;
    }
    if (!Number.isFinite(duration) || duration <= 0) throw new Error("Video duration is missing");
    const rotation = stream.side_data_list?.find((item) => item.rotation)?.rotation ?? 0;
    const sideways = Math.abs(rotation) % 180 === 90;
    return { duration, width: sideways ? stream.height : stream.width, height: sideways ? stream.width : stream.height };
  } finally {
    await Promise.allSettled([ffmpeg.deleteFile(path), ffmpeg.deleteFile(report)]);
  }
}

export function VideoCompressorSocialToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}) {
  const [source, setSource] = useState<{ file: File; url: string } | null>(null);
  const [metadata, setMetadata] = useState<VideoMetadata | null>(null);
  const [previewUnavailable, setPreviewUnavailable] = useState(false);
  const [presetId, setPresetId] = useState<SocialCompressionPreset>("discord");
  const [customMB, setCustomMB] = useState(String(SOCIAL_COMPRESSION_PRESETS.custom.targetMB));
  const [resolution, setResolution] = useState<CompressionResolution>(SOCIAL_COMPRESSION_PRESETS.discord.resolution);
  const [reducePercent, setReducePercent] = useState(25);
  const [frameRate, setFrameRate] = useState<FrameRateLimit>("preset");
  const [audioKbps, setAudioKbps] = useState<CompressionAudioKbps>(SOCIAL_COMPRESSION_PRESETS.discord.audioKbps);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [result, setResult] = useState<{ url: string; bytes: number } | null>(null);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const urls = useRef({ source: "", result: "" });
  const inspecting = useRef("");
  const running = useRef<AbortController | null>(null);

  useEffect(() => {
    const ownedUrls = urls.current;
    return () => {
      running.current?.abort();
      URL.revokeObjectURL(ownedUrls.source);
      URL.revokeObjectURL(ownedUrls.result);
      ownedUrls.source = "";
      ownedUrls.result = "";
    };
  }, []);

  const plan = source && metadata
    ? getCompressionPlan(presetId, Number(customMB), metadata.duration, source.file.size, audioKbps, reducePercent)
    : null;
  const targetTooSmall = metadata && plan?.maxBytes !== undefined &&
    estimateOutputBytes(metadata.duration, MIN_VIDEO_KBPS, audioKbps) > plan.maxBytes;

  function selectFile(file: File) {
    if (running.current) return;
    if (!file.size || !/\.(mp4|mov|webm)$/i.test(file.name)) {
      setError("Choose a non-empty MP4, MOV, or WebM video.");
      return;
    }
    URL.revokeObjectURL(urls.current.source);
    URL.revokeObjectURL(urls.current.result);
    const url = URL.createObjectURL(file);
    urls.current.source = url;
    urls.current.result = "";
    setSource({ file, url });
    setMetadata(null);
    setPreviewUnavailable(false);
    setResult(null);
    setError("");
  }

  useIncomingPayload(incomingPayload, ({ kind, file }) => {
    if (kind === "video" && file) selectFile(file);
  });

  function clearResult() {
    URL.revokeObjectURL(urls.current.result);
    urls.current.result = "";
    setResult(null);
    if (metadata) setError("");
  }

  function selectPreset(id: SocialCompressionPreset) {
    const preset = SOCIAL_COMPRESSION_PRESETS[id];
    clearResult();
    setFrameRate("preset");
    setReducePercent(id === "discord" ? 25 : 0);
    setPresetId(id);
    setResolution(preset.resolution);
    setAudioKbps(preset.audioKbps);
  }

  async function inspectFallback(file: File, url: string) {
    if (urls.current.source !== url || inspecting.current === url) return;
    inspecting.current = url;
    try {
      const info = await probeVideo(file);
      if (urls.current.source === url) setMetadata((current) => current ?? info);
    } catch {
      if (urls.current.source === url) {
        setError("Could not read the video's duration or dimensions. Try another MP4, MOV, or WebM file.");
      }
    }
  }

  async function compress() {
    if (!source || !metadata || !plan || targetTooSmall || running.current) return;
    const job = new AbortController();
    running.current = job;
    const isCurrent = () => !job.signal.aborted && urls.current.source === source.url;
    setError("");
    setProgress({ label: "Preparing FFmpeg" });

    const input = `compressor-${crypto.randomUUID()}`;
    const output = `${input}.mp4`;
    try {
      const { loadFfmpegSingleThread, resetFfmpegSingleThread } = await import("@/lib/video-editor/ffmpeg-export");
      if (!isCurrent()) return;
      const ffmpeg = await loadFfmpegSingleThread();
      if (!isCurrent()) return;
      job.signal.addEventListener("abort", resetFfmpegSingleThread, { once: true });

      const onProgress = ({ time }: { time: number }) => {
        if (!isCurrent() || !Number.isFinite(time)) return;
        const percent = Math.max(0, Math.min(99, Math.floor(time / (metadata.duration * 10_000))));
        setProgress((current) => current && { ...current, percent: Math.max(current.percent ?? 0, percent) });
      };
      try {
        const bytes = await source.file.arrayBuffer();
        if (!isCurrent()) return;
        await ffmpeg.writeFile(input, new Uint8Array(bytes));
        if (!isCurrent()) return;

        async function encode(videoKbps: number, label: string) {
          setProgress({ label, percent: 0 });
          const code = await ffmpeg.exec(buildCompressionArgs({ input, output, presetId, resolution, audioKbps, videoKbps, frameRate }));
          if (code !== 0) throw new Error("FFmpeg could not encode this video.");
          const data = await ffmpeg.readFile(output);
          if (typeof data === "string" || !data.byteLength) throw new Error("FFmpeg produced an empty file.");
          return data;
        }

        ffmpeg.on("progress", onProgress);
        let data = await encode(plan.videoKbps, "Compressing");
        if (!isCurrent()) return;
        if (plan.maxBytes !== undefined && data.byteLength > plan.maxBytes) {
          const scaled = Math.floor((plan.videoKbps + audioKbps) * plan.maxBytes / data.byteLength * 0.9 - audioKbps);
          const retryKbps = Math.max(MIN_VIDEO_KBPS, Math.min(plan.videoKbps - 1, scaled));
          if (retryKbps < plan.videoKbps) data = await encode(retryKbps, "Compressing again to fit the size limit");
          if (data.byteLength > plan.maxBytes) {
            throw new Error("The MP4 exceeded the size limit. Try 480p, lower the requested savings, or increase the size limit.");
          }
        }
        if (!isCurrent()) return;

        const url = URL.createObjectURL(new Blob([new Uint8Array(data).buffer], { type: "video/mp4" }));
        URL.revokeObjectURL(urls.current.result);
        urls.current.result = url;
        setResult({ url, bytes: data.byteLength });
        onRunComplete?.();
      } finally {
        job.signal.removeEventListener("abort", resetFfmpegSingleThread);
        ffmpeg.off("progress", onProgress);
        await Promise.allSettled([ffmpeg.deleteFile(input), ffmpeg.deleteFile(output)]);
      }
    } catch (cause) {
      if (isCurrent()) setError(cause instanceof Error ? cause.message : "The video could not be compressed.");
    } finally {
      if (running.current === job) {
        running.current = null;
        setProgress(null);
      }
    }
  }

  return (
    <div
      className="mx-auto w-full max-w-[1320px] space-y-5 px-5 py-7 text-sm lg:px-9"
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = progress ? "none" : "copy";
        if (!progress) setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        const file = event.dataTransfer.files[0];
        if (file) selectFile(file);
      }}
    >
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">Platform-Exact Video Compressor</h1>
          <p className="mt-1 text-ink-muted">Compress for X, Instagram, TikTok, or Discord. Your video stays on this device.</p>
        </div>
        <input
          ref={picker}
          type="file"
          accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm"
          hidden
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (file) selectFile(file);
            event.currentTarget.value = "";
          }}
        />
        {source && (
          <button type="button" className={BUTTON} disabled={!!progress} onClick={() => picker.current?.click()}>
            <Upload size={15} aria-hidden="true" /> Replace video
          </button>
        )}
      </header>

      {error && <p role="alert" className={PANEL}>{error}</p>}

      <div className={dragging ? "rounded-lg ring-2 ring-butter ring-offset-4 ring-offset-canvas" : ""}>
        {!source ? (
          <button
            type="button"
            className="flex min-h-72 w-full flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-hairline-strong bg-surface p-6 text-ink hover:bg-surface-hover"
            onClick={() => picker.current?.click()}
          >
            <Film size={28} className="text-sage" aria-hidden="true" />
            <span className="text-lg font-semibold">Choose or drop a video</span>
            <span className="text-ink-muted">MP4, MOV, or WebM</span>
          </button>
        ) : (
          <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_21rem]">
            <div className={`grid min-w-0 items-start gap-4 ${result ? "md:grid-cols-2" : ""}`}>
              <section aria-label="Original video" className={PANEL}>
                <h2 className="font-semibold text-ink">Original <span className="ml-1 font-mono text-sm font-normal text-ink-muted">{formatSize(source.file.size)}</span></h2>
                <p className="truncate text-ink-muted" title={source.file.name}>{source.file.name}</p>
                <video
                  key={source.url}
                  src={source.url}
                  className={VIDEO}
                  hidden={previewUnavailable}
                  controls
                  playsInline
                  preload="metadata"
                  aria-label="Original video"
                  onLoadedMetadata={({ currentTarget: video }) => {
                    if (urls.current.source !== source.url) return;
                    if (Number.isFinite(video.duration) && video.duration > 0 && video.videoWidth && video.videoHeight) {
                      setMetadata({ duration: video.duration, width: video.videoWidth, height: video.videoHeight });
                    } else {
                      void inspectFallback(source.file, source.url);
                    }
                  }}
                  onError={() => {
                    if (urls.current.source !== source.url) return;
                    setPreviewUnavailable(true);
                    if (!metadata) void inspectFallback(source.file, source.url);
                  }}
                />
                {previewUnavailable && <p className="text-ink-muted">Original playback is unavailable in this browser.</p>}
                {metadata ? (
                  <p className="font-mono text-xs tabular-nums text-ink-muted">
                    {metadata.width} × {metadata.height} · {formatVideoTime(metadata.duration)}
                  </p>
                ) : !error && <p role="status" className="text-ink-muted">Reading video metadata…</p>}
              </section>

              {result && (
                <section aria-label="Compressed video" className={PANEL}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-semibold text-ink">Compressed <span className="ml-1 font-mono text-sm font-normal text-ink-muted">{formatSize(result.bytes)}</span></h2>
                    <span className="rounded-full bg-canvas px-2 py-1 text-xs font-medium text-sage">
                      {formatSizeSavings(source.file.size, result.bytes)}
                    </span>
                  </div>
                  <video src={result.url} controls playsInline preload="metadata" aria-label="Compressed video" className={VIDEO} />
                  <a className={PRIMARY} href={result.url} download={`${source.file.name.replace(/\.[^.]+$/, "") || "video"}-compressed.mp4`}>
                    <Download size={15} aria-hidden="true" /> Download MP4
                  </a>
                </section>
              )}
            </div>

            <div className={PANEL}>
              <fieldset disabled={!!progress} onChange={clearResult} className="min-w-0 space-y-3" aria-label="Compression settings">
                <h2 className="font-semibold text-ink">Platform preset</h2>
                <div className="flex flex-wrap gap-2">
                  {PRESETS.map((id) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={id === presetId}
                      className={id === presetId ? PRIMARY : BUTTON}
                      onClick={() => selectPreset(id)}
                    >
                      {SOCIAL_COMPRESSION_PRESETS[id].label}
                    </button>
                  ))}
                </div>
                {presetId === "custom" && (
                  <label className="block space-y-1.5 text-ink-muted">
                    <span>Target size (MB)</span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={customMB}
                      className={FIELD}
                      onChange={(event) => setCustomMB(event.currentTarget.value)}
                    />
                  </label>
                )}
                <label className="block space-y-1.5 text-ink-muted">
                  <span>Reduce file size by</span>
                  <select className={FIELD} value={reducePercent} onChange={(event) => setReducePercent(Number(event.target.value))}>
                    <option value={0}>Use preset or custom limit only</option>
                    {[10, 25, 50, 75, 90].map((n) => <option key={n} value={n}>At least {n}%</option>)}
                  </select>
                  {reducePercent > 0 && plan?.maxBytes !== undefined && (
                    <span className="block text-xs">Limit {formatSize(plan.maxBytes)} · The smaller target applies.</span>
                  )}
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block space-y-1.5 text-ink-muted">
                    <span>Resolution</span>
                    <select className={FIELD} value={resolution} onChange={(event) => setResolution(event.currentTarget.value as CompressionResolution)}>
                      <option value="original">Original</option>
                      <option value="1080p">1080p</option>
                      <option value="720p">720p</option>
                      <option value="480p">480p</option>
                    </select>
                  </label>
                  <label className="block space-y-1.5 text-ink-muted">
                    <span>Audio bitrate</span>
                    <select className={FIELD} value={audioKbps} onChange={(event) => setAudioKbps(Number(event.currentTarget.value) as CompressionAudioKbps)}>
                      <option value="128">128 kbps</option>
                      <option value="96">96 kbps</option>
                      <option value="0">Mute</option>
                    </select>
                  </label>
                </div>

                <label className="block space-y-1.5 text-ink-muted">
                  <span>Frame rate</span>
                  <select className={FIELD} value={frameRate} onChange={(event) => {
                    const value = event.target.value;
                    setFrameRate(value === "preset" || value === "source" ? value : Number(value) as FrameRateLimit);
                  }}>
                    <option value="preset">Platform default</option>
                    <option value="source">Match source</option>
                    {[24, 30, 60].map((fps) => <option key={fps} value={fps}>Up to {fps} fps</option>)}
                  </select>
                </label>
                {plan && (
                  <dl className="space-y-1 border-t border-hairline pt-3 text-ink-muted" aria-live="polite">
                    <div className="flex justify-between gap-2">
                      <dt>Estimated output</dt><dd className="font-mono text-ink">{formatSize(plan.estimatedBytes)}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt>Video bitrate</dt><dd className="font-mono text-ink">{plan.videoKbps.toLocaleString()} kbps</dd>
                    </div>
                  </dl>
                )}
                {targetTooSmall && <p role="status" className="text-ink-muted">This size limit is too low for the clip. Reduce the requested savings, lower the audio bitrate, or choose a larger target.</p>}
                {presetId === "custom" && metadata && !plan && <p role="status" className="text-ink-muted">Enter a positive target size in MB.</p>}

              </fieldset>
              {progress ? (
                <>
                  <label className="block space-y-2 text-ink">
                    <span className="flex justify-between gap-2" role="status">
                      {progress.label} {progress.percent !== undefined && <span>{progress.percent}%</span>}
                    </span>
                    <progress className="block h-2 w-full accent-butter" max={100} value={progress.percent} />
                  </label>
                  <button type="button" className={BUTTON} onClick={() => {
                    running.current?.abort();
                    running.current = null;
                    setProgress(null);
                  }}>Cancel compression</button>
                </>
              ) : (
                <button type="button" className={`w-full ${PRIMARY}`} disabled={!plan || !!targetTooSmall} onClick={() => void compress()}>
                  Compress to MP4
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
