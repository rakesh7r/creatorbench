"use client";

import { ClipTimeField } from "./ClipTimeField";

import { useEffect, useId, useRef, useState } from "react";
import type { FFmpeg } from "@ffmpeg/ffmpeg";
import { AudioWaveform, Download, Upload } from "lucide-react";
import {
  buildExtractAudioArgs,
  buildMuteVideoArgs,
  buildSwapAudioArgs,
  clampTrim,
  mediaExtension,
  type Operation,
  type TrimRange,
} from "@/lib/video-audio-extractor";
import { formatVideoTime } from "@/lib/video-trimmer";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

const MODES: { id: Operation; label: string; action: string }[] = [
  { id: "extract-audio", label: "Extract Audio (WAV/MP3)", action: "Extract audio" },
  { id: "mute-video", label: "Mute / Strip Audio", action: "Mute video" },
  { id: "swap-audio", label: "Swap / Mix Voiceover", action: "Export MP4" },
];
const MIME = {
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  wav: "audio/wav",
  mp3: "audio/mpeg",
};
const panel = "min-w-0 space-y-4 rounded-lg border border-hairline bg-surface p-4";
const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-hairline-strong bg-surface px-3 text-xs font-semibold text-ink hover:bg-canvas disabled:opacity-40";
const primary = "inline-flex min-h-9 items-center justify-center gap-2 rounded-md bg-butter px-3 text-xs font-semibold text-butter-ink hover:bg-butter-hover disabled:opacity-40";
const field = "w-full rounded-md border border-hairline-strong bg-canvas px-2.5 py-2 text-sm text-ink";

type VideoSource = { file: File; extension: "mp4" | "mov" | "webm"; url: string };
type Voiceover = { file: File; extension: "mp3" | "wav" | "m4a" };
type ExportResult = { filename: string; url: string; audio: boolean };
type Progress = { label: string; percent?: number };

function mediaDuration(...values: (string | undefined)[]) {
  return values.map(Number).find((value) => Number.isFinite(value) && value > 0) ?? 0;
}

async function probeMedia(instance: FFmpeg, input: string) {
  const report = `${input}.json`;
  try {
    const code = await instance.ffprobe([
      "-v", "error", "-show_entries", "format=duration:stream=codec_type,duration:stream_disposition=attached_pic",
      "-of", "json", "-o", report, input,
    ]);
    // Core 0.12.10 can leave the exit code unset after writing a valid report.
    if (code !== 0 && code !== -1) throw new Error();
    const data = await instance.readFile(report, "utf8");
    if (typeof data !== "string") throw new Error();
    const { format, streams } = JSON.parse(data) as {
      format?: { duration?: string };
      streams?: { codec_type: string; duration?: string; disposition?: { attached_pic?: number } }[];
    };
    if (!streams?.length) throw new Error();
    const audio = streams.find((stream) => stream.codec_type === "audio");
    const video = streams.find((stream) => stream.codec_type === "video" && !stream.disposition?.attached_pic);
    return {
      audioSeconds: mediaDuration(audio?.duration, format?.duration),
      videoSeconds: mediaDuration(video?.duration, format?.duration),
      hasAudio: Boolean(audio),
    };
  } catch {
    throw new Error("FFmpeg could not read the selected media.");
  } finally {
    await instance.deleteFile(report).catch(() => {});
  }
}

function RangeField({ label, value, max, step, display, onChange }: {
  label: string;
  value: number;
  max: number;
  step: number | "any";
  display: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="grid gap-1.5 text-xs text-ink">
      <span className="flex justify-between gap-2">
        {label}
        <span className="font-mono text-ink-muted">{display}</span>
      </span>
      <input
        type="range"
        min={0}
        max={max}
        step={step}
        value={value}
        aria-valuetext={display}
        className="w-full accent-sage"
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
      />
    </label>
  );
}

export function VideoAudioExtractorToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}) {
  const id = useId();
  const [modeIndex, setModeIndex] = useState(0);
  const [video, setVideo] = useState<VideoSource | null>(null);
  const [voiceover, setVoiceover] = useState<Voiceover | null>(null);
  const [duration, setDuration] = useState(0);
  const [trim, setTrim] = useState<TrimRange>({ start: 0, end: 0 });
  const [format, setFormat] = useState<"wav" | "mp3">("wav");
  const [bitrate, setBitrate] = useState<192 | 320>(192);
  const [keepVideo, setKeepVideo] = useState(true);
  const [delaySec, setDelaySec] = useState(0);
  const [mix, setMix] = useState(false);
  const [voiceoverVolume, setVoiceoverVolume] = useState(100);
  const [originalVolume, setOriginalVolume] = useState(25);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState("");

  const videoPicker = useRef<HTMLInputElement>(null);
  const videoPlayer = useRef<HTMLVideoElement>(null);
  const videoUrl = useRef("");
  const resultUrl = useRef("");
  const activeRun = useRef<AbortController | null>(null);
  const mode = MODES[modeIndex];
  const busy = progress !== null;

  useEffect(() => () => {
    activeRun.current?.abort();
    URL.revokeObjectURL(videoUrl.current);
    URL.revokeObjectURL(resultUrl.current);
  }, []);

  function clearResult() {
    URL.revokeObjectURL(resultUrl.current);
    resultUrl.current = "";
    setResult(null);
    setError("");
  }

  function loadVideo(file: File) {
    if (activeRun.current) return;
    const extension = mediaExtension(file, "video");
    if (!extension) {
      setError("Choose a non-empty MP4, MOV, or WebM video.");
      return;
    }
    clearResult();
    URL.revokeObjectURL(videoUrl.current);
    videoUrl.current = URL.createObjectURL(file);
    setVideo({ file, extension, url: videoUrl.current });
    setDuration(0);
    setDelaySec(0);
    setTrim({ start: 0, end: 0 });
    setPreviewFailed(false);
  }

  function loadVoiceover(file: File) {
    const extension = mediaExtension(file, "audio");
    if (!extension) {
      setError("Choose a non-empty MP3, WAV, or M4A audio file.");
      return;
    }
    clearResult();
    setVoiceover({ file, extension });
  }

  useIncomingPayload(incomingPayload, ({ kind, file }) => {
    if (!file) return;
    if (kind === "video") loadVideo(file);
    if (kind === "audio") {
      selectMode(MODES.findIndex(({ id }) => id === "swap-audio"));
      loadVoiceover(file);
    }
  });

  function changeTrim(edge: keyof TrimRange, value: number) {
    const next = clampTrim({ ...trim, [edge]: value }, duration, edge);
    clearResult();
    setTrim(next);
    if (videoPlayer.current && !previewFailed) {
      videoPlayer.current.pause();
      videoPlayer.current.currentTime = next[edge];
    }
  }

  function selectMode(index: number) {
    if (index === modeIndex) return;
    clearResult();
    setModeIndex(index);
  }

  async function run() {
    if (activeRun.current || !video || (mode.id === "swap-audio" && !voiceover)) return;
    const controller = new AbortController();
    activeRun.current = controller;
    const { signal } = controller;
    clearResult();
    videoPlayer.current?.pause();
    setProgress({ label: "Loading FFmpeg…" });

    const prefix = `video-audio-${crypto.getRandomValues(new Uint32Array(4)).join("-")}`;
    const input = `${prefix}-input.${video.extension}`;
    const audio = mode.id === "extract-audio";
    const extension = audio ? format : mode.id === "mute-video" ? video.extension : "mp4";
    const output = `${prefix}-output.${extension}`;
    const paths = [input, output];
    let instance: FFmpeg | undefined;

    try {
      const { loadFfmpegSingleThread, resetFfmpegSingleThread } = await import("@/lib/video-editor/ffmpeg-export");
      signal.throwIfAborted();
      instance = await loadFfmpegSingleThread();
      signal.throwIfAborted();
      signal.addEventListener("abort", resetFfmpegSingleThread, { once: true });
      setProgress({ label: "Reading local media…" });
      await instance.writeFile(input, new Uint8Array(await video.file.arrayBuffer()));
      signal.throwIfAborted();

      const soundbite = duration > 0 && (trim.start > 0 || trim.end < duration) ? trim : undefined;
      let expectedSeconds = duration;
      let args: string[];

      if (mode.id === "mute-video") {
        args = buildMuteVideoArgs(input, output);
      } else {
        const source = await probeMedia(instance, input);
        if ((audio || mix) && !source.hasAudio) {
          throw new Error(audio
            ? "This video has no audio track to extract."
            : "This video has no original audio. Choose Replace Original to add your voiceover.");
        }
        expectedSeconds = (audio ? source.audioSeconds : source.videoSeconds) || duration;
        signal.throwIfAborted();

        if (audio) {
          args = buildExtractAudioArgs(input, output, format === "wav" ? { format } : { format, bitrate }, soundbite);
          if (soundbite) expectedSeconds = soundbite.end - soundbite.start;
        } else if (voiceover) {
          const track = `${prefix}-voiceover.${voiceover.extension}`;
          paths.push(track);
          await instance.writeFile(track, new Uint8Array(await voiceover.file.arrayBuffer()));
          signal.throwIfAborted();
          const voice = await probeMedia(instance, track);
          if (!voice.hasAudio) throw new Error("The voiceover file has no audio track.");
          if (!keepVideo && voice.audioSeconds) {
            expectedSeconds = Math.min(expectedSeconds || Infinity, delaySec + voice.audioSeconds);
          }
          const settings = mix ? { mode: "mix", originalVolume } as const : { mode: "replace" } as const;
          args = buildSwapAudioArgs(input, track, output, { ...settings, voiceoverVolume, delaySec, keepVideo, duration: expectedSeconds });
        } else {
          throw new Error("Choose a voiceover or music file.");
        }
      }

      signal.throwIfAborted();
      const label = audio ? `Exporting ${format.toUpperCase()}…` : "Exporting video…";
      setProgress({ label, percent: expectedSeconds ? 0 : undefined });
      const onProgress = ({ time }: { time: number }) => {
        if (signal.aborted || !expectedSeconds || !Number.isFinite(time)) return;
        const percent = Math.min(99, Math.max(0, Math.floor(time / 10_000 / expectedSeconds)));
        setProgress((previous) => ({ label, percent: Math.max(previous?.percent ?? 0, percent) }));
      };

      instance.on("progress", onProgress);
      try {
        const code = await instance.exec(args);
        if (code !== 0) throw new Error(audio && soundbite
          ? "Could not extract this soundbite. Try a range that contains audio."
          : "FFmpeg could not export this file. Check that the selected media is playable.");
      } finally {
        instance.off("progress", onProgress);
      }

      signal.throwIfAborted();
      const data = await instance.readFile(output);
      if (typeof data === "string" || !data.byteLength) throw new Error("FFmpeg produced an empty file.");
      signal.throwIfAborted();
      resultUrl.current = URL.createObjectURL(new Blob([new Uint8Array(data)], { type: MIME[extension] }));
      const suffix = audio ? "audio" : mode.id === "mute-video" ? "muted" : mix ? "mixed" : "voiceover";
      const filename = `${video.file.name.replace(/\.[^.]+$/, "")}-${suffix}.${extension}`;
      setResult({ filename, url: resultUrl.current, audio });
      onRunComplete?.();
    } catch (cause) {
      if (!signal.aborted) setError(cause instanceof Error ? cause.message : "The export failed.");
    } finally {
      if (instance) {
        const worker = instance;
        await Promise.allSettled(paths.map((path) => worker.deleteFile(path)));
      }
      if (activeRun.current === controller) {
        activeRun.current = null;
        setProgress(null);
      }
    }
  }

  return (
    <div className="mx-auto max-w-[1240px] space-y-4 p-4 sm:p-6">
      <header className="flex items-start gap-3">
        <span className="rounded-lg bg-sage-bg p-2.5 text-sage"><AudioWaveform size={20} /></span>
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">Video-to-Audio Extractor &amp; Voiceover Track Swapper</h1>
          <p className="mt-1 text-sm text-ink-muted">Extract soundbites, mute footage, or add a voiceover. Your media stays on this device.</p>
        </div>
      </header>

      <div
        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-hairline-strong bg-surface p-4"
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = busy ? "none" : "copy";
        }}
        onDrop={(event) => {
          event.preventDefault();
          const file = event.dataTransfer.files[0];
          if (file) loadVideo(file);
        }}
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-ink">{video?.file.name ?? "Drop a video here"}</p>
          <p className="text-xs text-ink-muted">{duration ? formatVideoTime(duration) : "MP4, MOV, or WebM"}</p>
        </div>
        <input
          ref={videoPicker}
          type="file"
          accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm"
          hidden
          disabled={busy}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) loadVideo(file);
          }}
        />
        <button type="button" className={button} disabled={busy} onClick={() => videoPicker.current?.click()}>
          <Upload size={15} /> {video ? "Replace video" : "Choose video"}
        </button>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Audio operation">
        {MODES.map(({ id: operation, label }, index) => (
          <button
            key={operation}
            id={`${id}-tab-${index}`}
            type="button"
            role="tab"
            tabIndex={index === modeIndex ? 0 : -1}
            aria-controls={`${id}-settings`}
            aria-selected={index === modeIndex}
            disabled={busy}
            className={index === modeIndex ? primary : button}
            onClick={() => selectMode(index)}
            onKeyDown={(event) => {
              const count = MODES.length;
              const destinations: Record<string, number> = {
                ArrowRight: (index + 1) % count,
                ArrowLeft: (index + count - 1) % count,
                Home: 0,
                End: count - 1,
              };
              const next = destinations[event.key];
              if (typeof next !== "number") return;
              event.preventDefault();
              selectMode(next);
              document.getElementById(`${id}-tab-${next}`)?.focus();
            }}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className={panel} aria-label="Source video">
          <h2 className="text-sm font-semibold text-ink">Source video</h2>
          {video ? (
            <video
              key={video.url}
              ref={videoPlayer}
              src={video.url}
              controls
              playsInline
              preload="metadata"
              className="max-h-[420px] w-full rounded-md bg-black"
              onDurationChange={(event) => {
                const seconds = event.currentTarget.duration;
                if (!Number.isFinite(seconds) || seconds <= 0 || seconds === duration) return;
                setDuration(seconds);
                setTrim((previous) => clampTrim({
                  start: previous.start,
                  end: previous.end === duration ? seconds : previous.end,
                }, seconds));
              }}
              onError={() => setPreviewFailed(true)}
            />
          ) : (
            <p className="text-sm text-ink-muted">Choose a video to preview it here.</p>
          )}
          {previewFailed && <p className="text-sm text-ink-muted">Your browser can’t preview this video codec. You can still try a local export.</p>}
        </section>

        <section
          id={`${id}-settings`}
          className={panel}
          role="tabpanel"
          aria-labelledby={`${id}-tab-${modeIndex}`}
        >
          <fieldset disabled={busy} onChange={clearResult} className="space-y-4 disabled:opacity-65">
            <legend className="sr-only">Export settings</legend>
            {mode.id === "extract-audio" && (
              <>
                <label className="grid gap-1.5 text-xs text-ink">
                  Audio format
                  <select className={field} value={format} onChange={(event) => setFormat(event.currentTarget.value === "mp3" ? "mp3" : "wav")}>
                    <option value="wav">WAV · PCM 16-bit / 48 kHz</option>
                    <option value="mp3">MP3</option>
                  </select>
                </label>
                {format === "mp3" && (
                  <label className="grid gap-1.5 text-xs text-ink">
                    MP3 bitrate
                    <select className={field} value={bitrate} onChange={(event) => setBitrate(event.currentTarget.value === "320" ? 320 : 192)}>
                      <option value={192}>192 kbps</option>
                      <option value={320}>320 kbps</option>
                    </select>
                  </label>
                )}
                {duration > 0 && (
                  <div className="space-y-3 border-t border-hairline pt-3">
                    <h2 className="text-sm font-semibold text-ink">Soundbite range</h2>
                    <RangeField label="In point" value={trim.start} max={duration} step="any" display={formatVideoTime(trim.start)} onChange={(value) => changeTrim("start", value)} />
                    <RangeField label="Out point" value={trim.end} max={duration} step="any" display={formatVideoTime(trim.end)} onChange={(value) => changeTrim("end", value)} />
                    <div className="flex flex-wrap gap-2">
                      <ClipTimeField label="In" seconds={trim.start} onCommit={(time) => changeTrim("start", time)} />
                      <ClipTimeField label="Out" seconds={trim.end} onCommit={(time) => changeTrim("end", time)} />
                    </div>
                    <p className="text-xs text-ink-muted">Selected length {formatVideoTime(trim.end - trim.start)}</p>
                  </div>
                )}
              </>
            )}
            {mode.id === "mute-video" && (
              <p className="text-sm text-ink-muted">Remove all audio and keep the first video stream at its original quality and format.</p>
            )}
            {mode.id === "swap-audio" && (
              <>
                <label className="grid gap-1.5 text-xs text-ink">
                  Voiceover or music file
                  <input
                    type="file"
                    className={field}
                    accept=".mp3,.wav,.m4a,audio/mpeg,audio/wav,audio/mp4"
                    onChange={(event) => {
                      const file = event.currentTarget.files?.[0];
                      event.currentTarget.value = "";
                      if (!file) return;
                      event.stopPropagation();
                      loadVoiceover(file);
                    }}
                  />
                  <span className="break-all text-ink-muted">{voiceover?.file.name ?? "MP3, WAV, or M4A"}</span>
                </label>
                <label className="grid gap-1.5 text-xs text-ink">
                  Audio treatment
                  <select className={field} value={mix ? "mix" : "replace"} onChange={(event) => setMix(event.currentTarget.value === "mix")}>
                    <option value="replace">Replace Original</option>
                    <option value="mix">Mix with Original</option>
                  </select>
                </label>
                <RangeField label="Voiceover volume" value={voiceoverVolume} max={100} step={1} display={`${voiceoverVolume}%`} onChange={setVoiceoverVolume} />
                {mix && <RangeField label="Original volume" value={originalVolume} max={100} step={1} display={`${originalVolume}%`} onChange={setOriginalVolume} />}
                <div className="flex flex-wrap items-center gap-2">
                  <ClipTimeField label="Voiceover start" seconds={delaySec} onCommit={setDelaySec} />
                  {duration > 0 && <button type="button" className={button} onClick={() => {
                    clearResult();
                    setDelaySec(videoPlayer.current?.currentTime ?? 0);
                  }}>Use playhead</button>}
                </div>
                <label className="flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={keepVideo} onChange={(event) => setKeepVideo(event.target.checked)} />
                  Keep full video length
                </label>
                <p className="text-xs text-ink-muted">{keepVideo
                  ? mix ? "Original audio continues outside the voiceover." : "Silence fills any time before and after the voiceover."
                  : "The MP4 ends when the video or added audio ends, whichever comes first."}</p>
              </>
            )}
          </fieldset>
          <button
            type="button"
            className={`${primary} w-full`}
            disabled={busy || !video || (mode.id === "swap-audio" && !voiceover)}
            onClick={() => void run()}
          >
            {mode.action}
          </button>
          {progress && (
            <div className="space-y-1.5">
              <p role="status" className="text-xs text-ink-muted">{progress.label} {progress.percent === undefined ? "" : `${progress.percent}%`}</p>
              <progress aria-label="Export progress" max={100} value={progress.percent} className="w-full accent-sage" />
              <button type="button" className={button} onClick={() => {
                activeRun.current?.abort();
                activeRun.current = null;
                setProgress(null);
              }}>Cancel export</button>
            </div>
          )}
          {error && <p role="alert" className="text-sm text-ink">{error}</p>}
        </section>
      </div>

      {result && (
        <section className={panel} aria-label="Export result">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-ink" role="status">Export ready</h2>
              <p className="break-all text-xs text-ink-muted">{result.filename}</p>
            </div>
            <a href={result.url} download={result.filename} className={primary}><Download size={15} /> Download</a>
          </div>
          {result.audio
            ? <audio src={result.url} controls className="w-full" aria-label="Exported audio" />
            : <video src={result.url} controls playsInline className="max-h-[420px] w-full rounded-md bg-black" aria-label="Exported video" />}
        </section>
      )}
    </div>
  );
}
