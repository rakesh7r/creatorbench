"use client";

import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import {
  buildPresetKeyframes,
  evaluateCameraAtTime,
  getAspectExportDimensions,
  getStillExportDimensions,
  type CameraPose,
  type ExportFps,
  type ExportQuality,
  type StillResolutionTier,
  type StudioPresetState,
} from "@/lib/device-mockup-3d-video";
import type { ScreenMediaSource } from "@/lib/device-mockup-3d-video/demo-screen";
import { Studio3DRenderer } from "@/lib/device-mockup-3d-video/webgl-renderer";

export type StudioExportPhase =
  | "preparing"
  | "rendering"
  | "finalizing"
  | "done";

export interface StudioExportProgress {
  phase: StudioExportPhase;
  frame: number;
  totalFrames: number;
  percent: number;
  detail: string;
}

export interface StudioVideoExportResult {
  blob: Blob;
  url: string;
  filename: string;
  format: "mp4" | "webm";
  encoder: "webcodecs" | "mediarecorder";
  width: number;
  height: number;
  bytes: number;
}

export interface StudioStillExportResult {
  blob: Blob;
  url: string;
  filename: string;
  width: number;
  height: number;
  bytes: number;
}

export interface StudioExportMediaInputs {
  /** Uploaded image bitmap/element if user loaded a screenshot. */
  imageElement: HTMLImageElement | ImageBitmap | null;
  /** Object URL of uploaded screen-recording video (cloned for deterministic seeking). */
  videoObjectUrl: string | null;
  /** Custom uploaded backdrop image if backdropMode === "image". */
  backdropImage: HTMLImageElement | ImageBitmap | null;
}

export interface StudioVideoExportParams {
  state: StudioPresetState;
  media: StudioExportMediaInputs;
  onProgress: (progress: StudioExportProgress) => void;
  signal?: AbortSignal;
}

export interface StudioStillExportParams {
  state: StudioPresetState;
  pose: CameraPose;
  timeSec: number;
  tier: StillResolutionTier;
  media: StudioExportMediaInputs;
}

const AVC_PROFILES = ["64", "4d", "42"] as const;
const AVC_LEVELS = [
  { hex: "28", maxFrameMbs: 8_192, maxMbsPerSec: 245_760 }, // 4.0
  { hex: "2a", maxFrameMbs: 8_704, maxMbsPerSec: 522_240 }, // 4.2
  { hex: "32", maxFrameMbs: 22_080, maxMbsPerSec: 589_824 }, // 5.0
  { hex: "33", maxFrameMbs: 36_864, maxMbsPerSec: 983_040 }, // 5.1
  { hex: "34", maxFrameMbs: 36_864, maxMbsPerSec: 2_073_600 }, // 5.2
] as const;

const MAX_VIDEO_QUEUE = 6;

export function isExportAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === "AbortError") ||
    (error instanceof Error && error.name === "AbortError")
  );
}

function createAbortError(): DOMException {
  return new DOMException("Export cancelled", "AbortError");
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw createAbortError();
}

function buildFilename(
  device: string,
  aspect: string,
  ext: string,
): string {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  return `creatorbench-3d-${device}-${aspect.replace(":", "x")}-${stamp}.${ext}`;
}

function bitrateForExport(
  width: number,
  height: number,
  fps: ExportFps,
  quality: ExportQuality,
): number {
  const pixels = width * height;
  const base1080 = quality === "studio" ? 14_000_000 : 8_000_000;
  const pixelRatio = pixels / (1920 * 1080);
  const fpsFactor = fps > 30 ? 1.45 : 1;
  return Math.round(base1080 * Math.max(0.75, pixelRatio) * fpsFactor);
}

function avcCandidates(width: number, height: number, fps: number): string[] {
  const frameMbs = Math.ceil(width / 16) * Math.ceil(height / 16);
  const mbsPerSec = frameMbs * fps;
  const startIdx = AVC_LEVELS.findIndex(
    (l) => frameMbs <= l.maxFrameMbs && mbsPerSec <= l.maxMbsPerSec,
  );
  const levels = AVC_LEVELS.slice(startIdx === -1 ? AVC_LEVELS.length - 1 : startIdx);
  return AVC_PROFILES.flatMap((profile) =>
    levels.map((level) => `avc1.${profile}00${level.hex}`),
  );
}

async function selectH264Config(
  width: number,
  height: number,
  fps: ExportFps,
  quality: ExportQuality,
): Promise<VideoEncoderConfig | null> {
  if (
    typeof window === "undefined" ||
    typeof VideoEncoder === "undefined" ||
    typeof VideoFrame === "undefined"
  ) {
    return null;
  }

  const bitrate = bitrateForExport(width, height, fps, quality);
  const codecs = avcCandidates(width, height, fps);
  const hwModes: HardwareAcceleration[] = ["prefer-hardware", "no-preference"];

  for (const hardwareAcceleration of hwModes) {
    for (const codec of codecs) {
      const cfg: VideoEncoderConfig = {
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
        const res = await VideoEncoder.isConfigSupported(cfg);
        if (res.supported) return res.config ?? cfg;
      } catch {
        // Try next codec candidate
      }
    }
  }
  return null;
}

async function loadExportVideo(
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
      window.clearTimeout(timeout);
      signal?.removeEventListener("abort", onAbort);
      video.onloadeddata = null;
      video.onerror = null;
    };
    const onAbort = () => {
      cleanup();
      reject(createAbortError());
    };
    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error("Timed out loading screen video for export."));
    }, 15_000);
    video.onloadeddata = () => {
      cleanup();
      resolve();
    };
    video.onerror = () => {
      cleanup();
      reject(new Error("Could not decode the uploaded screen video."));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    video.src = url;
    video.load();
  });

  return video;
}

async function seekVideoFrame(
  video: HTMLVideoElement,
  targetTimeSec: number,
  signal?: AbortSignal,
): Promise<void> {
  throwIfAborted(signal);
  const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
  // Loop smoothly if clip duration exceeds source video duration
  const wrapped = targetTimeSec >= dur ? targetTimeSec % dur : Math.max(0, targetTimeSec);
  const clamped = Math.min(Math.max(0, wrapped), Math.max(0, dur - 0.004));

  if (
    Math.abs(video.currentTime - clamped) < 0.002 &&
    !video.seeking &&
    video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA
  ) {
    return;
  }

  await new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      window.clearTimeout(timeout);
      signal?.removeEventListener("abort", onAbort);
      video.onseeked = null;
      video.onerror = null;
    };
    const onAbort = () => {
      cleanup();
      reject(createAbortError());
    };
    const timeout = window.setTimeout(() => {
      cleanup();
      resolve(); // Don't hard-hang export if a browser skips seeked on near-identical timestamp
    }, 2_500);
    video.onseeked = () => {
      cleanup();
      resolve();
    };
    video.onerror = () => {
      cleanup();
      reject(new Error("Failed seeking screen video frame during export."));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    video.currentTime = clamped;
  });
}

function disposeVideo(video: HTMLVideoElement | null): void {
  if (!video) return;
  video.pause();
  video.removeAttribute("src");
  video.load();
}

function buildScreenMediaSource(
  videoEl: HTMLVideoElement | null,
  imageEl: HTMLImageElement | ImageBitmap | null,
): ScreenMediaSource | null {
  if (videoEl && videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
    return {
      kind: "video",
      element: videoEl,
      width: videoEl.videoWidth,
      height: videoEl.videoHeight,
    };
  }
  if (imageEl) {
    const w = "naturalWidth" in imageEl ? imageEl.naturalWidth : imageEl.width;
    const h = "naturalHeight" in imageEl ? imageEl.naturalHeight : imageEl.height;
    if (w > 0 && h > 0) {
      return { kind: "image", element: imageEl, width: w, height: h };
    }
  }
  return null;
}

function supportsDequeueEvent(target: object): boolean {
  return "ondequeue" in target;
}

async function relieveBackpressure(
  encoder: VideoEncoder,
  getError: () => Error | null,
): Promise<void> {
  while (encoder.encodeQueueSize > MAX_VIDEO_QUEUE) {
    const err = getError();
    if (err) throw err;
    if (supportsDequeueEvent(encoder)) {
      await new Promise<void>((resolve) => {
        encoder.addEventListener("dequeue", () => resolve(), { once: true });
      });
    } else {
      await encoder.flush();
    }
  }
  const err = getError();
  if (err) throw err;
}

function pickWebmMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "video/webm";
  const candidates = [
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return "video/webm";
}

/**
 * Deterministic 30/60fps video export:
 * Primary: WebCodecs VideoEncoder (H.264) + mp4-muxer → silky zero-drop MP4.
 * Fallback: Canvas captureStream + MediaRecorder → WebM.
 */
export async function exportStudioVideo(
  params: StudioVideoExportParams,
): Promise<StudioVideoExportResult> {
  const { state, media, onProgress, signal } = params;
  throwIfAborted(signal);

  const { width, height } = getAspectExportDimensions(state.aspect);
  const fps = state.fps;
  const totalFrames = Math.max(1, Math.round(state.durationSec * fps));
  const keyframes = buildPresetKeyframes(
    state.presetId,
    state.durationSec,
    state.customPoses,
    state.customEasing,
  );

  onProgress({
    phase: "preparing",
    frame: 0,
    totalFrames,
    percent: 1,
    detail: "Preparing 3D studio encoder…",
  });

  const renderer = new Studio3DRenderer();
  let exportVideoEl: HTMLVideoElement | null = null;
  let encoder: VideoEncoder | null = null;

  try {
    if (media.videoObjectUrl) {
      exportVideoEl = await loadExportVideo(media.videoObjectUrl, signal);
    }
    throwIfAborted(signal);

    const exportCanvas = document.createElement("canvas");
    exportCanvas.width = width;
    exportCanvas.height = height;

    const h264Config = await selectH264Config(width, height, fps, state.quality);
    throwIfAborted(signal);

    if (h264Config) {
      // Primary: Deterministic WebCodecs H.264 + mp4-muxer
      let encoderError: Error | null = null;
      const muxer = new Muxer({
        target: new ArrayBufferTarget(),
        video: {
          codec: "avc",
          width,
          height,
          frameRate: fps,
        },
        fastStart: "in-memory",
        firstTimestampBehavior: "offset",
      });

      encoder = new VideoEncoder({
        output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
        error: (err) => {
          encoderError =
            err instanceof Error ? err : new Error(String(err));
        },
      });
      encoder.configure(h264Config);

      const frameDurationUs = Math.round(1_000_000 / fps);
      const keyframeEvery = Math.max(1, fps * 2);

      // H.264 doesn't support alpha transparency; composite over studio obsidian if transparent
      const effectiveBackdropMode =
        state.backdropMode === "transparent" ? "solid" : state.backdropMode;
      const effectiveSolidColor =
        state.backdropMode === "transparent" ? "#0B0A09" : state.solidColor;

      for (let i = 0; i < totalFrames; i += 1) {
        throwIfAborted(signal);
        if (encoderError) throw encoderError;

        const tSec = Math.min(state.durationSec, i / fps);
        if (exportVideoEl) {
          await seekVideoFrame(exportVideoEl, tSec, signal);
        }
        throwIfAborted(signal);

        const pose = evaluateCameraAtTime(keyframes, tSec);
        const screenMedia = buildScreenMediaSource(exportVideoEl, media.imageElement);

        renderer.renderFrame(exportCanvas, {
          device: state.device,
          finish: state.finish,
          pose,
          timeSec: tSec,
          durationSec: state.durationSec,
          backdropMode: effectiveBackdropMode,
          meshBackdropId: state.meshBackdropId,
          solidColor: effectiveSolidColor,
          backdropImage: media.backdropImage,
          bgBlur: state.bgBlur,
          bgDim: state.bgDim,
          shadowSoftness: state.shadowSoftness,
          sheenIntensity: state.sheenIntensity,
          filmGrain: state.filmGrain,
          screenFit: state.screenFit,
          browserUrl: state.browserUrl,
          screenMedia,
          overlay: state.overlay,
        });

        const frame = new VideoFrame(exportCanvas, {
          timestamp: Math.round((i * 1_000_000) / fps),
          duration: frameDurationUs,
        });
        try {
          encoder.encode(frame, { keyFrame: i % keyframeEvery === 0 });
        } finally {
          frame.close();
        }

        await relieveBackpressure(encoder, () => encoderError);

        const frameNum = i + 1;
        onProgress({
          phase: "rendering",
          frame: frameNum,
          totalFrames,
          percent: Math.min(95, 2 + (frameNum / totalFrames) * 93),
          detail: `Rendering frame ${frameNum} / ${totalFrames}…`,
        });

        // Yield briefly every 12 frames so the browser UI & Cancel button stay responsive
        if (i % 12 === 11) {
          await new Promise<void>((r) => window.setTimeout(r, 0));
        }
      }

      throwIfAborted(signal);
      if (encoderError) throw encoderError;

      onProgress({
        phase: "finalizing",
        frame: totalFrames,
        totalFrames,
        percent: 97,
        detail: "Finalizing MP4 container…",
      });

      await encoder.flush();
      if (encoderError) throw encoderError;
      muxer.finalize();

      const { buffer } = muxer.target;
      if (!buffer || buffer.byteLength === 0) {
        throw new Error("MP4 encoder produced an empty file.");
      }

      const blob = new Blob([buffer], { type: "video/mp4" });
      const url = URL.createObjectURL(blob);
      const filename = buildFilename(state.device, state.aspect, "mp4");

      onProgress({
        phase: "done",
        frame: totalFrames,
        totalFrames,
        percent: 100,
        detail: "MP4 export ready",
      });

      return {
        blob,
        url,
        filename,
        format: "mp4",
        encoder: "webcodecs",
        width,
        height,
        bytes: buffer.byteLength,
      };
    }

    // Fallback: Canvas captureStream + MediaRecorder WebM
    if (
      typeof MediaRecorder === "undefined" ||
      typeof exportCanvas.captureStream !== "function"
    ) {
      throw new Error(
        "Neither WebCodecs nor MediaRecorder is supported in this browser.",
      );
    }

    const mimeType = pickWebmMimeType();
    const stream = exportCanvas.captureStream(fps);
    const chunks: BlobPart[] = [];
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: bitrateForExport(width, height, fps, state.quality),
    });
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const stopped = new Promise<void>((resolve, reject) => {
      recorder.onstop = () => resolve();
      recorder.onerror = () =>
        reject(new Error("MediaRecorder failed while recording WebM."));
    });

    recorder.start();
    const frameIntervalMs = 1000 / fps;

    try {
      for (let i = 0; i < totalFrames; i += 1) {
        throwIfAborted(signal);
        const startMark = performance.now();
        const tSec = Math.min(state.durationSec, i / fps);
        if (exportVideoEl) {
          await seekVideoFrame(exportVideoEl, tSec, signal);
        }
        throwIfAborted(signal);

        const pose = evaluateCameraAtTime(keyframes, tSec);
        const screenMedia = buildScreenMediaSource(exportVideoEl, media.imageElement);

        renderer.renderFrame(exportCanvas, {
          device: state.device,
          finish: state.finish,
          pose,
          timeSec: tSec,
          durationSec: state.durationSec,
          backdropMode: state.backdropMode,
          meshBackdropId: state.meshBackdropId,
          solidColor: state.solidColor,
          backdropImage: media.backdropImage,
          bgBlur: state.bgBlur,
          bgDim: state.bgDim,
          shadowSoftness: state.shadowSoftness,
          sheenIntensity: state.sheenIntensity,
          filmGrain: state.filmGrain,
          screenFit: state.screenFit,
          browserUrl: state.browserUrl,
          screenMedia,
          overlay: state.overlay,
        });

        const frameNum = i + 1;
        onProgress({
          phase: "rendering",
          frame: frameNum,
          totalFrames,
          percent: Math.min(95, 2 + (frameNum / totalFrames) * 93),
          detail: `Rendering frame ${frameNum} / ${totalFrames}…`,
        });

        const elapsed = performance.now() - startMark;
        const waitMs = Math.max(4, frameIntervalMs - elapsed);
        await new Promise<void>((r) => window.setTimeout(r, waitMs));
      }
    } finally {
      if (recorder.state !== "inactive") {
        recorder.stop();
      }
      stream.getTracks().forEach((track) => track.stop());
    }

    await stopped;
    throwIfAborted(signal);

    onProgress({
      phase: "finalizing",
      frame: totalFrames,
      totalFrames,
      percent: 98,
      detail: "Finalizing WebM video…",
    });

    const blob = new Blob(chunks, { type: "video/webm" });
    if (blob.size === 0) {
      throw new Error("WebM recorder produced an empty file.");
    }
    const url = URL.createObjectURL(blob);
    const filename = buildFilename(state.device, state.aspect, "webm");

    onProgress({
      phase: "done",
      frame: totalFrames,
      totalFrames,
      percent: 100,
      detail: "WebM export ready",
    });

    return {
      blob,
      url,
      filename,
      format: "webm",
      encoder: "mediarecorder",
      width,
      height,
      bytes: blob.size,
    };
  } finally {
    if (encoder && encoder.state !== "closed") {
      try {
        encoder.close();
      } catch {
        // Already closed
      }
    }
    disposeVideo(exportVideoEl);
    renderer.dispose();
  }
}

/**
 * Exports a crisp 2K or 4K PNG still of the current 3D studio frame
 * (preserving full transparent alpha when backdropMode === "transparent").
 */
export async function exportStudioStillPng(
  params: StudioStillExportParams,
): Promise<StudioStillExportResult> {
  const { state, pose, timeSec, tier, media } = params;
  const { width, height } = getStillExportDimensions(state.aspect, tier);

  const renderer = new Studio3DRenderer();
  let videoEl: HTMLVideoElement | null = null;

  try {
    if (media.videoObjectUrl) {
      videoEl = await loadExportVideo(media.videoObjectUrl);
      await seekVideoFrame(videoEl, timeSec);
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const screenMedia = buildScreenMediaSource(videoEl, media.imageElement);
    renderer.renderFrame(canvas, {
      device: state.device,
      finish: state.finish,
      pose,
      timeSec,
      durationSec: state.durationSec,
      backdropMode: state.backdropMode,
      meshBackdropId: state.meshBackdropId,
      solidColor: state.solidColor,
      backdropImage: media.backdropImage,
      bgBlur: state.bgBlur,
      bgDim: state.bgDim,
      shadowSoftness: state.shadowSoftness,
      sheenIntensity: state.sheenIntensity,
      filmGrain: state.filmGrain,
      screenFit: state.screenFit,
      browserUrl: state.browserUrl,
      screenMedia,
      overlay: state.overlay,
    });

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/png");
    });
    if (!blob) {
      throw new Error("Could not encode PNG still.");
    }

    const url = URL.createObjectURL(blob);
    const filename = buildFilename(state.device, state.aspect, `${tier}.png`);
    return {
      blob,
      url,
      filename,
      width,
      height,
      bytes: blob.size,
    };
  } finally {
    disposeVideo(videoEl);
    renderer.dispose();
  }
}
