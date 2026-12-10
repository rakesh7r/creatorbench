"use client";

import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import type { ExportSettings } from "@/types/video-editor";
import {
  exportFilename,
  exportWithFfmpeg,
  isAbortError,
  mimeType,
  outputPixelSize,
  throwIfAborted,
  type FfmpegExportParams,
  type FfmpegExportProgress,
  type FfmpegExportResult,
} from "./ffmpeg-export";

/* -------------------------------------------------------------------------- */
/*                                  Constants                                 */
/* -------------------------------------------------------------------------- */

const MAX_FRAMES = 100_000;
const KEYFRAME_INTERVAL_SEC = 2;
/** Pending encodes allowed before the render loop waits for the encoder. */
const MAX_VIDEO_QUEUE = 6;
const MAX_AUDIO_QUEUE = 16;
const AUDIO_CODEC = "mp4a.40.2";
const AUDIO_SAMPLE_RATE = 48_000;
const AUDIO_CHUNK_FRAMES = 4096;
const MAX_AUDIO_CHANNELS = 2;

/** Video bitrate in bits per second at 30 fps. 60 fps scales by `HIGH_FPS_BITRATE_FACTOR`. */
const VIDEO_BITRATE: Record<
  ExportSettings["resolution"],
  Record<ExportSettings["quality"], number>
> = {
  "4k": { high: 35_000_000, balanced: 20_000_000, compact: 12_000_000 },
  "2k": { high: 20_000_000, balanced: 12_000_000, compact: 7_000_000 },
  "1080p": { high: 10_000_000, balanced: 6_000_000, compact: 3_500_000 },
  "720p": { high: 6_000_000, balanced: 3_500_000, compact: 2_000_000 },
};
const HIGH_FPS_BITRATE_FACTOR = 1.5;

const AUDIO_BITRATE: Record<ExportSettings["quality"], number> = {
  high: 192_000,
  balanced: 160_000,
  compact: 128_000,
};

/** H.264 profiles in preference order: High, Main, Baseline. */
const AVC_PROFILES = ["64", "4d", "42"] as const;

/** H.264 levels with their max frame size (macroblocks) and max macroblock rate. */
const AVC_LEVELS: { hex: string; maxFrameMbs: number; maxMbsPerSec: number }[] =
  [
    { hex: "1f", maxFrameMbs: 3_600, maxMbsPerSec: 108_000 }, // 3.1
    { hex: "20", maxFrameMbs: 5_120, maxMbsPerSec: 216_000 }, // 3.2
    { hex: "28", maxFrameMbs: 8_192, maxMbsPerSec: 245_760 }, // 4.0
    { hex: "2a", maxFrameMbs: 8_704, maxMbsPerSec: 522_240 }, // 4.2
    { hex: "32", maxFrameMbs: 22_080, maxMbsPerSec: 589_824 }, // 5.0
    { hex: "33", maxFrameMbs: 36_864, maxMbsPerSec: 983_040 }, // 5.1
    { hex: "34", maxFrameMbs: 36_864, maxMbsPerSec: 2_073_600 }, // 5.2
  ];

const HARDWARE_PREFERENCES: HardwareAcceleration[] = [
  "prefer-hardware",
  "no-preference",
];

/* -------------------------------------------------------------------------- */
/*                                    Errors                                  */
/* -------------------------------------------------------------------------- */

/** Thrown when this browser can't encode the requested MP4 with WebCodecs. */
export class WebCodecsUnsupportedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WebCodecsUnsupportedError";
  }
}

/** Thrown when another WebCodecs export is still running. */
export class ExportBusyError extends Error {
  constructor() {
    super("An export is already running");
    this.name = "ExportBusyError";
  }
}

function abortError(): DOMException {
  return new DOMException("Export cancelled", "AbortError");
}

/**
 * Collects the first async error from an encoder callback.
 * `failed` rejects with it, so waits can race against encoder failure.
 */
interface EncoderErrorTrap {
  readonly error: Error | null;
  readonly failed: Promise<never>;
  fail: (error: unknown) => void;
  throwIfFailed: () => void;
}

function createErrorTrap(): EncoderErrorTrap {
  let captured: Error | null = null;
  let reject: (error: Error) => void = () => {};
  const failed = new Promise<never>((_, rejectFn) => {
    reject = rejectFn;
  });
  // Nobody may be awaiting `failed` when it rejects.
  failed.catch(() => {});
  return {
    get error() {
      return captured;
    },
    failed,
    fail(error) {
      if (captured) return;
      captured = error instanceof Error ? error : new Error(String(error));
      reject(captured);
    },
    throwIfFailed() {
      if (captured) throw captured;
    },
  };
}

/* -------------------------------------------------------------------------- */
/*                             Capability detection                           */
/* -------------------------------------------------------------------------- */

function hasWebCodecsVideo(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof VideoEncoder !== "undefined" &&
    typeof VideoFrame !== "undefined"
  );
}

function hasWebCodecsAudio(): boolean {
  return (
    typeof AudioEncoder !== "undefined" &&
    typeof AudioData !== "undefined" &&
    typeof OfflineAudioContext !== "undefined"
  );
}

/** Lowest H.264 level index that fits the frame size and macroblock rate. */
function minimumLevelIndex(width: number, height: number, fps: number): number {
  const frameMbs = Math.ceil(width / 16) * Math.ceil(height / 16);
  const mbsPerSec = frameMbs * fps;
  const index = AVC_LEVELS.findIndex(
    (level) =>
      frameMbs <= level.maxFrameMbs && mbsPerSec <= level.maxMbsPerSec,
  );
  return index === -1 ? AVC_LEVELS.length - 1 : index;
}

/**
 * Prioritized AVC codec strings for a target size and frame rate,
 * e.g. `avc1.640033` → `avc1.640034` → `avc1.4d0033` → … → `avc1.420034`.
 */
export function avcCodecCandidates(
  width: number,
  height: number,
  fps: number,
): string[] {
  const levels = AVC_LEVELS.slice(minimumLevelIndex(width, height, fps));
  return AVC_PROFILES.flatMap((profile) =>
    levels.map((level) => `avc1.${profile}00${level.hex}`),
  );
}

export function videoBitrateFor(
  resolution: ExportSettings["resolution"],
  quality: ExportSettings["quality"],
  fps: number,
): number {
  const base = (VIDEO_BITRATE[resolution] ?? VIDEO_BITRATE["1080p"])[quality];
  return Math.round(fps > 30 ? base * HIGH_FPS_BITRATE_FACTOR : base);
}

/** First supported H.264 encoder config, preferring hardware encoders. */
async function selectVideoConfig(
  width: number,
  height: number,
  fps: number,
  bitrate: number,
): Promise<VideoEncoderConfig | null> {
  if (!hasWebCodecsVideo()) return null;
  const codecs = avcCodecCandidates(width, height, fps);
  for (const hardwareAcceleration of HARDWARE_PREFERENCES) {
    for (const codec of codecs) {
      const config: VideoEncoderConfig = {
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
        hardwareAcceleration,
        bitrateMode: "variable",
        latencyMode: "quality",
        avc: { format: "avc" },
      };
      try {
        const support = await VideoEncoder.isConfigSupported(config);
        if (support.supported) return support.config ?? config;
      } catch {
        // Malformed or rejected config; try the next candidate.
      }
    }
  }
  return null;
}

async function selectAudioConfig(
  sampleRate: number,
  numberOfChannels: number,
  bitrate: number,
): Promise<AudioEncoderConfig | null> {
  if (!hasWebCodecsAudio()) return null;
  const config: AudioEncoderConfig = {
    codec: AUDIO_CODEC,
    sampleRate,
    numberOfChannels,
    bitrate,
  };
  try {
    const support = await AudioEncoder.isConfigSupported(config);
    return support.supported ? (support.config ?? config) : null;
  } catch {
    return null;
  }
}

/**
 * Whether this browser can encode an H.264 MP4 of this size and frame rate,
 * plus AAC audio when `hasAudio` is set.
 */
export async function canExportMp4WithWebCodecs(
  width: number,
  height: number,
  fps: number,
  hasAudio: boolean,
): Promise<boolean> {
  try {
    const video = await selectVideoConfig(
      width,
      height,
      fps,
      videoBitrateFor("1080p", "balanced", fps),
    );
    if (!video) return false;
    if (!hasAudio) return true;
    const audio = await selectAudioConfig(
      AUDIO_SAMPLE_RATE,
      MAX_AUDIO_CHANNELS,
      AUDIO_BITRATE.balanced,
    );
    return audio !== null;
  } catch {
    return false;
  }
}

/* -------------------------------------------------------------------------- */
/*                                 Encoder helpers                            */
/* -------------------------------------------------------------------------- */

/** Older WebCodecs builds lack the `dequeue` event; those fall back to `flush()`. */
function supportsDequeueEvent(encoder: object): boolean {
  return "ondequeue" in encoder;
}

/** Wait until the encoder queue drains below `maxQueue`, or the encoder fails. */
async function relieveBackpressure(
  encoder: VideoEncoder | AudioEncoder,
  maxQueue: number,
  trap: EncoderErrorTrap,
): Promise<void> {
  while (encoder.encodeQueueSize > maxQueue) {
    trap.throwIfFailed();
    if (supportsDequeueEvent(encoder)) {
      const dequeued = new Promise<void>((resolve) => {
        (encoder as EventTarget).addEventListener("dequeue", () => resolve(), {
          once: true,
        });
      });
      await Promise.race([dequeued, trap.failed]);
    } else {
      await Promise.race([encoder.flush(), trap.failed]);
    }
  }
  trap.throwIfFailed();
}

function closeEncoder(encoder: VideoEncoder | AudioEncoder | null): void {
  if (!encoder || encoder.state === "closed") return;
  try {
    encoder.close();
  } catch {
    // Already closed after an error.
  }
}

/* -------------------------------------------------------------------------- */
/*                                     Audio                                  */
/* -------------------------------------------------------------------------- */

/** Decode a WAV blob to PCM, resampled to `AUDIO_SAMPLE_RATE`. */
async function decodeAudio(blob: Blob): Promise<AudioBuffer> {
  const bytes = await blob.arrayBuffer();
  const context = new OfflineAudioContext({
    numberOfChannels: MAX_AUDIO_CHANNELS,
    length: 1,
    sampleRate: AUDIO_SAMPLE_RATE,
  });
  return context.decodeAudioData(bytes);
}

interface DecodedAudio {
  buffer: AudioBuffer;
  config: AudioEncoderConfig;
  numberOfChannels: number;
}

async function prepareAudio(
  blob: Blob,
  quality: ExportSettings["quality"],
): Promise<DecodedAudio> {
  if (!hasWebCodecsAudio()) {
    throw new WebCodecsUnsupportedError("AudioEncoder is unavailable");
  }
  let buffer: AudioBuffer;
  try {
    buffer = await decodeAudio(blob);
  } catch {
    throw new WebCodecsUnsupportedError("Couldn't decode the mixed audio");
  }
  const numberOfChannels = Math.min(
    MAX_AUDIO_CHANNELS,
    Math.max(1, buffer.numberOfChannels),
  );
  const config = await selectAudioConfig(
    buffer.sampleRate,
    numberOfChannels,
    AUDIO_BITRATE[quality],
  );
  if (!config) {
    throw new WebCodecsUnsupportedError("AAC AudioEncoder is unsupported");
  }
  return { buffer, config, numberOfChannels };
}

/** Planar f32 samples for one chunk, laid out channel after channel. */
function planarChunk(
  buffer: AudioBuffer,
  numberOfChannels: number,
  start: number,
  frames: number,
): Float32Array<ArrayBuffer> {
  const data = new Float32Array(frames * numberOfChannels);
  for (let channel = 0; channel < numberOfChannels; channel += 1) {
    const source = buffer.getChannelData(
      Math.min(channel, buffer.numberOfChannels - 1),
    );
    data.set(source.subarray(start, start + frames), channel * frames);
  }
  return data;
}

async function encodeAudio(
  audio: DecodedAudio,
  encoder: AudioEncoder,
  maxDurationSec: number,
  trap: EncoderErrorTrap,
  signal: AbortSignal | undefined,
  onChunk: (ratio: number) => void,
): Promise<void> {
  const { buffer, numberOfChannels } = audio;
  const sampleRate = buffer.sampleRate;
  const totalFrames = Math.min(
    buffer.length,
    Math.ceil(Math.max(0, maxDurationSec) * sampleRate),
  );
  for (let start = 0; start < totalFrames; start += AUDIO_CHUNK_FRAMES) {
    throwIfAborted(signal);
    trap.throwIfFailed();
    const frames = Math.min(AUDIO_CHUNK_FRAMES, totalFrames - start);
    const data = new AudioData({
      format: "f32-planar",
      sampleRate,
      numberOfFrames: frames,
      numberOfChannels,
      timestamp: Math.round((start / sampleRate) * 1_000_000),
      data: planarChunk(buffer, numberOfChannels, start, frames),
    });
    try {
      encoder.encode(data);
    } finally {
      data.close();
    }
    await relieveBackpressure(encoder, MAX_AUDIO_QUEUE, trap);
    onChunk((start + frames) / totalFrames);
  }
  await Promise.race([encoder.flush(), trap.failed]);
}

/* -------------------------------------------------------------------------- */
/*                                     Video                                  */
/* -------------------------------------------------------------------------- */

function createExportCanvas(
  width: number,
  height: number,
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Couldn't create an export canvas");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  return { canvas, ctx };
}

interface VideoEncodeJob {
  encoder: VideoEncoder;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  fps: number;
  frameCount: number;
  totalDurationSec: number;
  renderFrameAtTime: FfmpegExportParams["renderFrameAtTime"];
  trap: EncoderErrorTrap;
  signal: AbortSignal | undefined;
  onFrame: (index: number) => void;
}

async function encodeVideoFrames(job: VideoEncodeJob): Promise<void> {
  const { encoder, canvas, ctx, width, height, fps, frameCount, trap, signal } =
    job;
  const frameDurationUs = Math.round(1_000_000 / fps);
  const keyframeEvery = Math.max(1, Math.round(fps * KEYFRAME_INTERVAL_SEC));

  for (let index = 0; index < frameCount; index += 1) {
    throwIfAborted(signal);
    trap.throwIfFailed();
    const outputTimeSec = Math.min(job.totalDurationSec, index / fps);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, width, height);
    await job.renderFrameAtTime(ctx, width, height, outputTimeSec);
    throwIfAborted(signal);

    const frame = new VideoFrame(canvas, {
      timestamp: Math.round((index * 1_000_000) / fps),
      duration: frameDurationUs,
    });
    try {
      encoder.encode(frame, { keyFrame: index % keyframeEvery === 0 });
    } finally {
      // Release the GPU-backed frame immediately; the encoder holds its own reference.
      frame.close();
    }
    await relieveBackpressure(encoder, MAX_VIDEO_QUEUE, trap);
    job.onFrame(index);
  }
  await Promise.race([encoder.flush(), trap.failed]);
}

/* -------------------------------------------------------------------------- */
/*                                  MP4 export                                */
/* -------------------------------------------------------------------------- */

let webCodecsExportInFlight = false;

function createProgressReporter(
  onProgress: FfmpegExportParams["onProgress"],
): (info: FfmpegExportProgress) => void {
  let lastPercent = 0;
  return (info) => {
    const percent = Math.max(lastPercent, Math.min(100, info.percent));
    lastPercent = percent;
    onProgress({ ...info, percent });
  };
}

function hasUsableAudio(blob: Blob | null): blob is Blob {
  return blob !== null && blob.size > 0;
}

/**
 * Encode an H.264 (+ AAC) MP4 with WebCodecs and mux it with `mp4-muxer`.
 * Throws `WebCodecsUnsupportedError` when the browser can't encode the config,
 * so callers can fall back to FFmpeg.wasm.
 */
export async function exportMp4WithWebCodecs(
  params: FfmpegExportParams,
): Promise<FfmpegExportResult> {
  if (webCodecsExportInFlight) {
    throw new ExportBusyError();
  }
  webCodecsExportInFlight = true;
  try {
    return await runWebCodecsExport(params);
  } finally {
    webCodecsExportInFlight = false;
  }
}

async function runWebCodecsExport(
  params: FfmpegExportParams,
): Promise<FfmpegExportResult> {
  const { settings, aspect, totalDurationSec, mixedAudioWavBlob, signal } =
    params;

  if (settings.format !== "mp4") {
    throw new WebCodecsUnsupportedError("WebCodecs export only writes MP4");
  }
  if (!Number.isFinite(totalDurationSec) || totalDurationSec < 0) {
    throw new Error("Export duration must be a non-negative finite number");
  }
  if (typeof document === "undefined" || !hasWebCodecsVideo()) {
    throw new WebCodecsUnsupportedError("WebCodecs is unavailable");
  }
  throwIfAborted(signal);

  const report = createProgressReporter(params.onProgress);
  const trap = createErrorTrap();
  let videoEncoder: VideoEncoder | null = null;
  let audioEncoder: AudioEncoder | null = null;

  try {
    report({ phase: "initializing", percent: 1, detail: "Preparing encoder" });

    const { width, height, captureFps: fps } = outputPixelSize(aspect, settings);
    const frameCount = Math.max(1, Math.round(totalDurationSec * fps));
    if (frameCount > MAX_FRAMES) {
      throw new Error("This recording is too long to export in the browser");
    }

    const videoConfig = await selectVideoConfig(
      width,
      height,
      fps,
      videoBitrateFor(settings.resolution, settings.quality, fps),
    );
    if (!videoConfig) {
      throw new WebCodecsUnsupportedError(
        `H.264 encoding at ${width}×${height} ${fps}fps is unsupported`,
      );
    }
    throwIfAborted(signal);

    const audio = hasUsableAudio(mixedAudioWavBlob)
      ? await prepareAudio(mixedAudioWavBlob, settings.quality)
      : null;
    throwIfAborted(signal);

    const muxer = new Muxer({
      target: new ArrayBufferTarget(),
      video: { codec: "avc", width, height, frameRate: fps },
      audio: audio
        ? {
            codec: "aac",
            numberOfChannels: audio.numberOfChannels,
            sampleRate: audio.buffer.sampleRate,
          }
        : undefined,
      fastStart: "in-memory",
      firstTimestampBehavior: "offset",
    });

    videoEncoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (error) => trap.fail(error),
    });
    videoEncoder.configure(videoConfig);

    const audioShare = audio ? 6 : 0;
    if (audio) {
      audioEncoder = new AudioEncoder({
        output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
        error: (error) => trap.fail(error),
      });
      audioEncoder.configure(audio.config);
      report({ phase: "encoding-audio", percent: 2, detail: "Encoding audio" });
      await encodeAudio(
        audio,
        audioEncoder,
        totalDurationSec,
        trap,
        signal,
        (ratio) =>
          report({
            phase: "encoding-audio",
            percent: 2 + ratio * audioShare,
            detail: "Encoding audio",
          }),
      );
      closeEncoder(audioEncoder);
      audioEncoder = null;
    }

    const videoFrom = 2 + audioShare;
    const videoTo = 96;
    const { canvas, ctx } = createExportCanvas(width, height);
    await encodeVideoFrames({
      encoder: videoEncoder,
      canvas,
      ctx,
      width,
      height,
      fps,
      frameCount,
      totalDurationSec,
      renderFrameAtTime: params.renderFrameAtTime,
      trap,
      signal,
      onFrame: (index) =>
        report({
          phase: "rendering-frames",
          percent: videoFrom + ((index + 1) / frameCount) * (videoTo - videoFrom),
          detail: `Frame ${index + 1} of ${frameCount}`,
        }),
    });
    throwIfAborted(signal);
    trap.throwIfFailed();

    report({ phase: "finalizing", percent: 97, detail: "Finalizing MP4" });
    muxer.finalize();
    const { buffer } = muxer.target;
    if (buffer.byteLength === 0) {
      throw new Error("WebCodecs produced an empty file");
    }

    const blob = new Blob([buffer], { type: mimeType("mp4") });
    const result: FfmpegExportResult = {
      blob,
      url: URL.createObjectURL(blob),
      filename: exportFilename("mp4"),
      bytes: buffer.byteLength,
    };
    report({ phase: "done", percent: 100, detail: "Export ready" });
    return result;
  } catch (error) {
    if (signal?.aborted || isAbortError(error)) throw abortError();
    throw error;
  } finally {
    closeEncoder(videoEncoder);
    closeEncoder(audioEncoder);
  }
}

/* -------------------------------------------------------------------------- */
/*                              Unified entry point                           */
/* -------------------------------------------------------------------------- */

/**
 * Export with hardware-accelerated WebCodecs when the browser supports the MP4
 * config, otherwise with FFmpeg.wasm (also used for WebM and GIF).
 */
export async function exportVideo(
  params: FfmpegExportParams,
): Promise<FfmpegExportResult> {
  if (params.settings.format !== "mp4") return exportWithFfmpeg(params);

  const { width, height, captureFps } = outputPixelSize(
    params.aspect,
    params.settings,
  );
  const supported = await canExportMp4WithWebCodecs(
    width,
    height,
    captureFps,
    hasUsableAudio(params.mixedAudioWavBlob),
  );
  throwIfAborted(params.signal);
  if (!supported) return exportWithFfmpeg(params);

  try {
    return await exportMp4WithWebCodecs(params);
  } catch (error) {
    if (params.signal?.aborted || isAbortError(error)) throw abortError();
    if (error instanceof ExportBusyError) throw error;
    console.warn("WebCodecs export failed; falling back to FFmpeg.wasm", error);
    return exportWithFfmpeg(params);
  }
}
