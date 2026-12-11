"use client";

import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import { fetchFile } from "@ffmpeg/util";
import {
  isAbortError,
  loadFfmpegSingleThread,
  throwIfAborted,
} from "@/lib/video-editor/ffmpeg-export";
import { avcCodecCandidates } from "@/lib/video-editor/webcodecs-export";
import {
  computeExportDimensions,
  renderAnimatedCaptionFrame,
  type CaptionSegment,
  type CaptionStyle,
  type ExportContainerFormat,
  type ExportQualityMode,
} from "@/lib/auto-caption-studio";

export { isAbortError };

export type CaptionExportPhase =
  | "preparing"
  | "encoding-audio"
  | "rendering-video"
  | "transcoding"
  | "finalizing"
  | "done";

export interface CaptionExportProgress {
  phase: CaptionExportPhase;
  percent: number;
  detail: string;
}

export interface CaptionExportResult {
  blob: Blob;
  url: string;
  filename: string;
  format: ExportContainerFormat;
  width: number;
  height: number;
  bytes: number;
}

export interface BurnedVideoExportParams {
  sourceBlob: Blob;
  sourceName: string;
  segments: CaptionSegment[];
  style: CaptionStyle;
  quality: ExportQualityMode;
  format: ExportContainerFormat;
  onProgress: (progress: CaptionExportProgress) => void;
  signal?: AbortSignal;
}

const AUDIO_SAMPLE_RATE = 48_000;
const AUDIO_CHUNK_FRAMES = 4096;
const MAX_VIDEO_QUEUE = 6;
const MAX_AUDIO_QUEUE = 16;

function baseFileName(name: string): string {
  const cleaned = name.replace(/\.[^.]+$/, "").trim();
  return cleaned || "auto-captioned";
}

function createAbortError(): DOMException {
  return new DOMException("Export cancelled", "AbortError");
}

async function loadDetachedVideo(
  url: string,
  signal?: AbortSignal,
): Promise<HTMLVideoElement> {
  throwIfAborted(signal);
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;
  video.crossOrigin = "anonymous";

  await new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      signal?.removeEventListener("abort", onAbort);
      video.onloadeddata = null;
      video.onerror = null;
    };
    const onAbort = () => {
      cleanup();
      reject(createAbortError());
    };
    video.onloadeddata = () => {
      cleanup();
      resolve();
    };
    video.onerror = () => {
      cleanup();
      reject(new Error("Could not decode the source video for export."));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    video.src = url;
    video.load();
  });

  return video;
}

function disposeVideoElement(video: HTMLVideoElement | null): void {
  if (!video) return;
  video.pause();
  video.removeAttribute("src");
  video.load();
}

async function seekVideoExact(
  video: HTMLVideoElement,
  timeSec: number,
  signal?: AbortSignal,
): Promise<void> {
  throwIfAborted(signal);
  const target = Math.max(0, Math.min(Math.max(0, video.duration - 0.002), timeSec));
  if (Math.abs(video.currentTime - target) < 0.004 && video.readyState >= 2) {
    return;
  }

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const timeoutId = window.setTimeout(() => {
      finish();
    }, 3000);

    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      signal?.removeEventListener("abort", onAbort);
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
      if (error) reject(error);
      else resolve();
    };
    const onSeeked = () => finish();
    const onError = () => finish(new Error("Video frame seek failed during export."));
    const onAbort = () => finish(createAbortError());

    video.addEventListener("seeked", onSeeked, { once: true });
    video.addEventListener("error", onError, { once: true });
    signal?.addEventListener("abort", onAbort, { once: true });
    video.currentTime = target;
  });
}

async function decodeSourceAudio(
  blob: Blob,
  signal?: AbortSignal,
): Promise<AudioBuffer | null> {
  throwIfAborted(signal);
  if (typeof OfflineAudioContext === "undefined") return null;
  try {
    const bytes = await blob.arrayBuffer();
    throwIfAborted(signal);
    const ctx = new OfflineAudioContext({
      numberOfChannels: 2,
      length: 1,
      sampleRate: AUDIO_SAMPLE_RATE,
    });
    const decoded = await ctx.decodeAudioData(bytes.slice(0));
    throwIfAborted(signal);
    if (!Number.isFinite(decoded.duration) || decoded.length === 0) return null;

    // Resample cleanly to 48kHz stereo/mono if sampleRate differs
    if (decoded.sampleRate === AUDIO_SAMPLE_RATE && decoded.numberOfChannels <= 2) {
      return decoded;
    }
    const channels = Math.min(2, Math.max(1, decoded.numberOfChannels));
    const frameCount = Math.max(1, Math.ceil(decoded.duration * AUDIO_SAMPLE_RATE));
    const resample = new OfflineAudioContext(channels, frameCount, AUDIO_SAMPLE_RATE);
    const src = resample.createBufferSource();
    src.buffer = decoded;
    src.connect(resample.destination);
    src.start(0);
    return await resample.startRendering();
  } catch (err) {
    if (signal?.aborted || isAbortError(err)) throw createAbortError();
    // Source clip has no decodable audio track; export video-only cleanly
    return null;
  }
}

async function selectWebCodecsVideoConfig(
  width: number,
  height: number,
  fps: number,
  bitrate: number,
): Promise<VideoEncoderConfig | null> {
  if (
    typeof VideoEncoder === "undefined" ||
    typeof VideoFrame === "undefined"
  ) {
    return null;
  }
  const codecs = avcCodecCandidates(width, height, fps);
  for (const hardwareAcceleration of ["prefer-hardware", "no-preference"] as const) {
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
        // Try next candidate
      }
    }
  }
  return null;
}

async function selectWebCodecsAudioConfig(
  sampleRate: number,
  numberOfChannels: number,
): Promise<AudioEncoderConfig | null> {
  if (
    typeof AudioEncoder === "undefined" ||
    typeof AudioData === "undefined"
  ) {
    return null;
  }
  const config: AudioEncoderConfig = {
    codec: "mp4a.40.2",
    sampleRate,
    numberOfChannels,
    bitrate: 160_000,
  };
  try {
    const support = await AudioEncoder.isConfigSupported(config);
    return support.supported ? (support.config ?? config) : null;
  } catch {
    return null;
  }
}

function createErrorTrap() {
  let captured: Error | null = null;
  let rejectFn: (err: Error) => void = () => {};
  const failed = new Promise<never>((_, reject) => {
    rejectFn = reject;
  });
  failed.catch(() => {});
  return {
    failed,
    fail(err: unknown) {
      if (captured) return;
      captured = err instanceof Error ? err : new Error(String(err));
      rejectFn(captured);
    },
    throwIfFailed() {
      if (captured) throw captured;
    },
  };
}

function supportsDequeueEvent(encoder: object): boolean {
  return "ondequeue" in encoder;
}

async function drainEncoderQueue(
  encoder: VideoEncoder | AudioEncoder,
  maxQueue: number,
  trap: ReturnType<typeof createErrorTrap>,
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

async function exportMp4ViaWebCodecs(
  params: BurnedVideoExportParams,
): Promise<CaptionExportResult | null> {
  const { sourceBlob, sourceName, segments, style, quality, onProgress, signal } =
    params;

  const fps = quality === "720p" ? 24 : 30;
  const bitrate = quality === "720p" ? 4_000_000 : 7_500_000;

  const tempUrl = URL.createObjectURL(sourceBlob);
  let video: HTMLVideoElement | null = null;
  let videoEncoder: VideoEncoder | null = null;
  let audioEncoder: AudioEncoder | null = null;

  try {
    onProgress({
      phase: "preparing",
      percent: 2,
      detail: "Checking hardware MP4 encoder…",
    });

    video = await loadDetachedVideo(tempUrl, signal);
    const durationSec = video.duration;
    if (!Number.isFinite(durationSec) || durationSec <= 0) {
      throw new Error("Could not determine video duration.");
    }

    const { width, height } = computeExportDimensions(
      video.videoWidth || 1080,
      video.videoHeight || 1920,
      quality,
    );

    const videoConfig = await selectWebCodecsVideoConfig(width, height, fps, bitrate);
    if (!videoConfig) return null;

    const audioBuffer = await decodeSourceAudio(sourceBlob, signal);
    const audioChannels = audioBuffer
      ? Math.min(2, Math.max(1, audioBuffer.numberOfChannels))
      : 0;
    const audioConfig =
      audioBuffer && audioChannels > 0
        ? await selectWebCodecsAudioConfig(audioBuffer.sampleRate, audioChannels)
        : null;

    // If source has audio but browser lacks WebCodecs AAC encoder, fall back so we never silently drop audio
    if (audioBuffer && !audioConfig) {
      return null;
    }

    throwIfAborted(signal);
    const trap = createErrorTrap();

    const muxer = new Muxer({
      target: new ArrayBufferTarget(),
      video: { codec: "avc", width, height, frameRate: fps },
      audio:
        audioBuffer && audioConfig
          ? {
              codec: "aac",
              numberOfChannels: audioChannels,
              sampleRate: audioBuffer.sampleRate,
            }
          : undefined,
      fastStart: "in-memory",
      firstTimestampBehavior: "offset",
    });

    if (audioBuffer && audioConfig) {
      onProgress({
        phase: "encoding-audio",
        percent: 5,
        detail: "Encoding original audio track…",
      });
      audioEncoder = new AudioEncoder({
        output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
        error: (err) => trap.fail(err),
      });
      audioEncoder.configure(audioConfig);

      const sampleRate = audioBuffer.sampleRate;
      const totalSamples = Math.min(
        audioBuffer.length,
        Math.ceil(durationSec * sampleRate),
      );
      for (let start = 0; start < totalSamples; start += AUDIO_CHUNK_FRAMES) {
        throwIfAborted(signal);
        trap.throwIfFailed();
        const frames = Math.min(AUDIO_CHUNK_FRAMES, totalSamples - start);
        const planar = new Float32Array(frames * audioChannels);
        for (let ch = 0; ch < audioChannels; ch += 1) {
          const channelData = audioBuffer.getChannelData(
            Math.min(ch, audioBuffer.numberOfChannels - 1),
          );
          planar.set(channelData.subarray(start, start + frames), ch * frames);
        }
        const audioData = new AudioData({
          format: "f32-planar",
          sampleRate,
          numberOfFrames: frames,
          numberOfChannels: audioChannels,
          timestamp: Math.round((start / sampleRate) * 1_000_000),
          data: planar,
        });
        try {
          audioEncoder.encode(audioData);
        } finally {
          audioData.close();
        }
        await drainEncoderQueue(audioEncoder, MAX_AUDIO_QUEUE, trap);
        onProgress({
          phase: "encoding-audio",
          percent: 5 + Math.round(((start + frames) / totalSamples) * 10),
          detail: "Encoding original audio track…",
        });
      }
      await Promise.race([audioEncoder.flush(), trap.failed]);
      audioEncoder.close();
      audioEncoder = null;
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Could not initialize export canvas.");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    videoEncoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (err) => trap.fail(err),
    });
    videoEncoder.configure(videoConfig);

    const frameCount = Math.max(1, Math.round(durationSec * fps));
    const frameDurUs = Math.round(1_000_000 / fps);
    const keyframeEvery = fps * 2;
    const videoStartPct = audioBuffer ? 16 : 6;
    const videoSpanPct = 95 - videoStartPct;

    for (let i = 0; i < frameCount; i += 1) {
      throwIfAborted(signal);
      trap.throwIfFailed();
      const t = Math.min(durationSec, i / fps);
      await seekVideoExact(video, t, signal);
      throwIfAborted(signal);

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(video, 0, 0, width, height);
      renderAnimatedCaptionFrame(ctx, width, height, t, segments, style);

      const frame = new VideoFrame(canvas, {
        timestamp: Math.round((i * 1_000_000) / fps),
        duration: frameDurUs,
      });
      try {
        videoEncoder.encode(frame, { keyFrame: i % keyframeEvery === 0 });
      } finally {
        frame.close();
      }
      await drainEncoderQueue(videoEncoder, MAX_VIDEO_QUEUE, trap);

      if (i % 2 === 0 || i === frameCount - 1) {
        onProgress({
          phase: "rendering-video",
          percent: Math.min(
            95,
            Math.round(videoStartPct + ((i + 1) / frameCount) * videoSpanPct),
          ),
          detail: `Rendering frame ${i + 1} / ${frameCount} (${width}×${height})`,
        });
      }
    }

    await Promise.race([videoEncoder.flush(), trap.failed]);
    throwIfAborted(signal);
    trap.throwIfFailed();

    onProgress({
      phase: "finalizing",
      percent: 97,
      detail: "Finalizing MP4 container…",
    });

    muxer.finalize();
    const { buffer } = muxer.target;
    if (buffer.byteLength === 0) {
      throw new Error("MP4 encoder produced an empty file.");
    }

    const blob = new Blob([buffer], { type: "video/mp4" });
    const filename = `${baseFileName(sourceName)}-captioned-${quality}.mp4`;
    onProgress({ phase: "done", percent: 100, detail: "MP4 export ready" });

    return {
      blob,
      url: URL.createObjectURL(blob),
      filename,
      format: "mp4",
      width,
      height,
      bytes: buffer.byteLength,
    };
  } finally {
    if (videoEncoder && videoEncoder.state !== "closed") {
      try {
        videoEncoder.close();
      } catch {
        // ignore
      }
    }
    if (audioEncoder && audioEncoder.state !== "closed") {
      try {
        audioEncoder.close();
      } catch {
        // ignore
      }
    }
    disposeVideoElement(video);
    URL.revokeObjectURL(tempUrl);
  }
}

function pickWebmMimeType(): string {
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9",
    "video/webm",
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return "video/webm";
}

async function captureWebmWithMediaRecorder(
  params: BurnedVideoExportParams,
  progressCeiling: number,
): Promise<{ blob: Blob; width: number; height: number }> {
  const { sourceBlob, segments, style, quality, onProgress, signal } = params;
  if (typeof MediaRecorder === "undefined") {
    throw new Error("MediaRecorder is not available in this browser.");
  }

  const fps = quality === "720p" ? 24 : 30;
  const tempUrl = URL.createObjectURL(sourceBlob);
  let video: HTMLVideoElement | null = null;
  let audioCtx: AudioContext | null = null;

  try {
    onProgress({
      phase: "preparing",
      percent: 3,
      detail: "Preparing real-time canvas recorder…",
    });

    video = await loadDetachedVideo(tempUrl, signal);
    const loadedVideo = video;
    const durationSec = loadedVideo.duration;
    if (!Number.isFinite(durationSec) || durationSec <= 0) {
      throw new Error("Could not determine video duration.");
    }

    const { width, height } = computeExportDimensions(
      loadedVideo.videoWidth || 1080,
      loadedVideo.videoHeight || 1920,
      quality,
    );

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Could not initialize export canvas.");

    loadedVideo.muted = false;
    await seekVideoExact(loadedVideo, 0, signal);

    const canvasStream = canvas.captureStream(fps);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    try {
      audioCtx = new AudioContext();
      if (audioCtx.state === "suspended") await audioCtx.resume();
      const sourceNode = audioCtx.createMediaElementSource(loadedVideo);
      const destNode = audioCtx.createMediaStreamDestination();
      const silentGain = audioCtx.createGain();
      silentGain.gain.value = 0;
      sourceNode.connect(destNode);
      sourceNode.connect(silentGain).connect(audioCtx.destination);
      tracks.push(...destNode.stream.getAudioTracks());
    } catch {
      // Fallback gracefully if clip has no audio track
    }

    const recorder = new MediaRecorder(new MediaStream(tracks), {
      mimeType: pickWebmMimeType(),
      videoBitsPerSecond: quality === "720p" ? 4_000_000 : 7_000_000,
    });

    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const recordedBlob = await new Promise<Blob>((resolve, reject) => {
      let rafId = 0;
      let cancelled = false;

      const stopAll = () => {
        cancelAnimationFrame(rafId);
        loadedVideo.pause();
        canvasStream.getTracks().forEach((t) => t.stop());
      };

      const onAbort = () => {
        cancelled = true;
        stopAll();
        if (recorder.state !== "inactive") {
          try {
            recorder.stop();
          } catch {
            // ignore
          }
        }
        reject(createAbortError());
      };
      signal?.addEventListener("abort", onAbort, { once: true });

      recorder.onerror = () => {
        signal?.removeEventListener("abort", onAbort);
        stopAll();
        reject(new Error("WebM recording failed."));
      };

      recorder.onstop = () => {
        signal?.removeEventListener("abort", onAbort);
        stopAll();
        if (cancelled) return;
        resolve(new Blob(chunks, { type: "video/webm" }));
      };

      const draw = () => {
        if (cancelled) return;
        const t = loadedVideo.currentTime;
        ctx.drawImage(loadedVideo, 0, 0, width, height);
        renderAnimatedCaptionFrame(ctx, width, height, t, segments, style);
        const pct = Math.min(
          progressCeiling - 1,
          Math.round(5 + (t / durationSec) * (progressCeiling - 6)),
        );
        onProgress({
          phase: "rendering-video",
          percent: pct,
          detail: `Capturing ${t.toFixed(1)}s / ${durationSec.toFixed(1)}s (${width}×${height})`,
        });
        if (!loadedVideo.ended && !loadedVideo.paused) {
          rafId = requestAnimationFrame(draw);
        }
      };

      loadedVideo.addEventListener(
        "ended",
        () => {
          ctx.drawImage(loadedVideo, 0, 0, width, height);
          renderAnimatedCaptionFrame(
            ctx,
            width,
            height,
            durationSec,
            segments,
            style,
          );
          if (recorder.state !== "inactive") recorder.stop();
        },
        { once: true },
      );

      // Paint initial frame before starting
      ctx.drawImage(loadedVideo, 0, 0, width, height);
      renderAnimatedCaptionFrame(ctx, width, height, 0, segments, style);
      recorder.start(250);
      loadedVideo
        .play()
        .then(() => {
          rafId = requestAnimationFrame(draw);
        })
        .catch((err) => {
          signal?.removeEventListener("abort", onAbort);
          stopAll();
          if (recorder.state !== "inactive") {
            try {
              recorder.stop();
            } catch {
              // ignore
            }
          }
          reject(
            err instanceof Error
              ? err
              : new Error("Could not start video playback for recording."),
          );
        });
    });

    return { blob: recordedBlob, width, height };
  } finally {
    if (audioCtx) {
      await audioCtx.close().catch(() => undefined);
    }
    disposeVideoElement(video);
    URL.revokeObjectURL(tempUrl);
  }
}

async function transcodeWebmToMp4WithFfmpeg(
  webmBlob: Blob,
  onProgress: BurnedVideoExportParams["onProgress"],
  signal?: AbortSignal,
): Promise<Blob> {
  throwIfAborted(signal);
  onProgress({
    phase: "transcoding",
    percent: 62,
    detail: "Loading FFmpeg.wasm for universal MP4…",
  });
  const ffmpeg = await loadFfmpegSingleThread();
  throwIfAborted(signal);

  const onFfmpegProgress = ({ progress }: { progress: number }) => {
    if (signal?.aborted) return;
    if (typeof progress === "number" && Number.isFinite(progress)) {
      const clamped = Math.min(1, Math.max(0, progress));
      onProgress({
        phase: "transcoding",
        percent: Math.round(65 + clamped * 32),
        detail: "Converting to universal H.264 MP4…",
      });
    }
  };
  ffmpeg.on("progress", onFfmpegProgress);

  const inputName = `caption_in_${Date.now()}.webm`;
  const outputName = `caption_out_${Date.now()}.mp4`;

  try {
    await ffmpeg.writeFile(inputName, await fetchFile(webmBlob));
    throwIfAborted(signal);

    const code = await ffmpeg.exec([
      "-i",
      inputName,
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-preset",
      "ultrafast",
      "-crf",
      "22",
      "-c:a",
      "aac",
      "-b:a",
      "160k",
      "-movflags",
      "+faststart",
      outputName,
    ]);
    throwIfAborted(signal);

    if (code !== 0) {
      throw new Error(`FFmpeg MP4 conversion failed (exit code ${code}).`);
    }

    const data = await ffmpeg.readFile(outputName);
    if (typeof data === "string" || data.byteLength === 0) {
      throw new Error("FFmpeg produced an empty MP4 file.");
    }
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    return new Blob([copy.buffer], { type: "video/mp4" });
  } finally {
    ffmpeg.off("progress", onFfmpegProgress);
    await ffmpeg.deleteFile(inputName).catch(() => undefined);
    await ffmpeg.deleteFile(outputName).catch(() => undefined);
  }
}

/**
 * Exports a real downloadable video with burned-in animated captions and synced
 * original audio:
 * - For `mp4`: prefers hardware-accelerated WebCodecs + `mp4-muxer` (fast,
 *   offscreen, frame-accurate), falling back to MediaRecorder WebM + FFmpeg.wasm MP4.
 * - For `webm`: captures via detached Canvas + WebAudio MediaRecorder.
 */
export async function exportBurnedCaptionVideo(
  params: BurnedVideoExportParams,
): Promise<CaptionExportResult> {
  const { format, quality, sourceName, onProgress, signal } = params;
  throwIfAborted(signal);

  if (format === "mp4") {
    try {
      const mp4Result = await exportMp4ViaWebCodecs(params);
      if (mp4Result) return mp4Result;
    } catch (error) {
      if (signal?.aborted || isAbortError(error)) {
        throw createAbortError();
      }
      // Fall through cleanly to MediaRecorder + FFmpeg.wasm MP4 fallback
      console.warn(
        "WebCodecs MP4 export unavailable; falling back to MediaRecorder + FFmpeg.wasm",
        error,
      );
    }

    const { blob: webmBlob, width, height } = await captureWebmWithMediaRecorder(
      params,
      60,
    );
    throwIfAborted(signal);
    const mp4Blob = await transcodeWebmToMp4WithFfmpeg(webmBlob, onProgress, signal);
    onProgress({ phase: "done", percent: 100, detail: "MP4 export ready" });

    return {
      blob: mp4Blob,
      url: URL.createObjectURL(mp4Blob),
      filename: `${baseFileName(sourceName)}-captioned-${quality}.mp4`,
      format: "mp4",
      width,
      height,
      bytes: mp4Blob.size,
    };
  }

  const { blob: webmBlob, width, height } = await captureWebmWithMediaRecorder(
    params,
    98,
  );
  throwIfAborted(signal);
  onProgress({ phase: "done", percent: 100, detail: "WebM export ready" });

  return {
    blob: webmBlob,
    url: URL.createObjectURL(webmBlob),
    filename: `${baseFileName(sourceName)}-captioned-${quality}.webm`,
    format: "webm",
    width,
    height,
    bytes: webmBlob.size,
  };
}
