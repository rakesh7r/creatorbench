"use client";

import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";
import type {
  EditorAspectRatio,
  ExportFormat,
  ExportSettings,
} from "@/types/video-editor";

/** Single-thread UMD core. No cross-origin isolation headers required. */
const CORE_BASE_URL =
  "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd";

/** GIF frames are captured at 15fps, then palette-filtered down to 12fps. */
const GIF_CAPTURE_FPS = 15;
const GIF_OUTPUT_FPS = 12;
const GIF_WIDTH = 640;

const MP4_CRF: Record<ExportSettings["quality"], number> = {
  high: 18,
  balanced: 23,
  compact: 28,
};

const JPEG_QUALITY: Record<ExportSettings["quality"], number> = {
  high: 0.92,
  balanced: 0.85,
  compact: 0.72,
};

const WEBM_BITRATE: Record<
  ExportSettings["resolution"],
  Record<ExportSettings["quality"], string>
> = {
  "4k": { high: "24M", balanced: "14M", compact: "8M" },
  "2k": { high: "14M", balanced: "8M", compact: "4M" },
  "1080p": { high: "8M", balanced: "4M", compact: "2M" },
  "720p": { high: "4M", balanced: "2M", compact: "1M" },
};

const FRAME_PATTERN = "frame_%05d.jpg";
const MAX_FRAMES = 100_000;

export type FfmpegExportPhase =
  | "initializing"
  | "loading-ffmpeg"
  | "rendering-frames"
  | "encoding"
  | "encoding-audio"
  | "finalizing"
  | "done";

export interface FfmpegExportProgress {
  phase: FfmpegExportPhase;
  percent: number;
  detail: string;
}

export interface FfmpegExportResult {
  blob: Blob;
  url: string;
  filename: string;
  bytes: number;
}

export interface FfmpegExportParams {
  settings: ExportSettings;
  aspect: EditorAspectRatio;
  totalDurationSec: number;
  renderFrameAtTime: (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    outputTimeSec: number,
  ) => Promise<void> | void;
  mixedAudioWavBlob: Blob | null;
  onProgress: (info: FfmpegExportProgress) => void;
  signal?: AbortSignal;
}

let ffmpeg: FFmpeg | null = null;
let loadPromise: Promise<FFmpeg> | null = null;
let loadGeneration = 0;
let ownedBlobUrls: string[] = [];
let logSink: ((message: string) => void) | undefined;
let progressSink: ((ratio: number) => void) | undefined;
let exportInFlight = false;

function revokeOwnedBlobUrls(): void {
  for (const url of ownedBlobUrls) URL.revokeObjectURL(url);
  ownedBlobUrls = [];
}

function resetFfmpegSingleton(): void {
  loadGeneration += 1;
  const current = ffmpeg;
  ffmpeg = null;
  loadPromise = null;
  progressSink = undefined;
  if (current) {
    try {
      current.terminate();
    } catch {
      // The instance is already stopped.
    }
  }
  revokeOwnedBlobUrls();
}

/** Terminates the shared FFmpeg worker so the next export loads a fresh core. */
export function resetFfmpegSingleThread(): void {
  resetFfmpegSingleton();
}

function attachListeners(instance: FFmpeg): void {
  instance.on("log", ({ message }) => {
    if (message) logSink?.(message);
  });
  instance.on("progress", ({ progress }) => {
    if (typeof progress === "number" && Number.isFinite(progress)) {
      progressSink?.(progress);
    }
  });
}

/**
 * Blob-URL the single-thread UMD core.
 * The class worker dynamic-imports `coreURL`, and the UMD build has no ESM
 * export, so the script blob gets `export default createFFmpegCore`.
 * No SharedArrayBuffer, so the page does not need COOP/COEP.
 */
async function blobUrlsForSingleThreadCore(): Promise<{
  coreURL: string;
  wasmURL: string;
}> {
  const rawCoreURL = await toBlobURL(
    `${CORE_BASE_URL}/ffmpeg-core.js`,
    "text/javascript",
  );
  let wasmURL: string | null = null;
  try {
    wasmURL = await toBlobURL(
      `${CORE_BASE_URL}/ffmpeg-core.wasm`,
      "application/wasm",
    );
    const source = await (await fetch(rawCoreURL)).text();
    if (!source.includes("createFFmpegCore")) {
      throw new Error("FFmpeg core download was empty");
    }
    const moduleSource = /\bexport\s+default\b/.test(source)
      ? source
      : `${source}\nexport default createFFmpegCore;\n`;
    const coreURL = URL.createObjectURL(
      new Blob([moduleSource], { type: "text/javascript" }),
    );
    return { coreURL, wasmURL };
  } catch (error) {
    if (wasmURL) URL.revokeObjectURL(wasmURL);
    throw error;
  } finally {
    URL.revokeObjectURL(rawCoreURL);
  }
}

async function instantiate(generation: number): Promise<FFmpeg> {
  const instance = new FFmpeg();
  attachListeners(instance);
  const { coreURL, wasmURL } = await blobUrlsForSingleThreadCore();
  if (generation !== loadGeneration) {
    URL.revokeObjectURL(coreURL);
    URL.revokeObjectURL(wasmURL);
    try {
      instance.terminate();
    } catch {
      // Cancelled before the core finished loading.
    }
    throw new DOMException("Export cancelled", "AbortError");
  }
  ownedBlobUrls.push(coreURL, wasmURL);
  try {
    await instance.load({ coreURL, wasmURL });
  } catch (error) {
    try {
      instance.terminate();
    } catch {
      // The worker never became usable.
    }
    ownedBlobUrls = ownedBlobUrls.filter(
      (url) => url !== coreURL && url !== wasmURL,
    );
    URL.revokeObjectURL(coreURL);
    URL.revokeObjectURL(wasmURL);
    throw error;
  }
  if (generation !== loadGeneration) {
    try {
      instance.terminate();
    } catch {
      // Superseded by a newer load.
    }
    throw new DOMException("Export cancelled", "AbortError");
  }
  ffmpeg = instance;
  return instance;
}

/**
 * Lazily load one shared single-thread FFmpeg core.
 * Safe to call again: the loaded instance is reused, and a failed load can be retried.
 */
export async function loadFfmpegSingleThread(
  onLog?: (message: string) => void,
): Promise<FFmpeg> {
  if (onLog) logSink = onLog;
  if (ffmpeg?.loaded) return ffmpeg;
  if (ffmpeg && !ffmpeg.loaded) {
    ffmpeg = null;
    loadPromise = null;
  }
  if (!loadPromise) {
    const generation = loadGeneration;
    loadPromise = instantiate(generation).catch((error: unknown) => {
      if (generation === loadGeneration) {
        ffmpeg = null;
        loadPromise = null;
      }
      throw error;
    });
  }
  return loadPromise;
}

export function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException("Export cancelled", "AbortError");
  }
}

export function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === "AbortError") ||
    (error instanceof Error && error.name === "AbortError")
  );
}

function evenDimension(value: number): number {
  const rounded = Math.max(2, Math.round(value));
  return rounded - (rounded % 2);
}

/** Long × short edge in pixels for each landscape export resolution. */
const RESOLUTION_EDGES: Record<
  ExportSettings["resolution"],
  { longEdge: number; shortEdge: number }
> = {
  "720p": { longEdge: 1280, shortEdge: 720 },
  "1080p": { longEdge: 1920, shortEdge: 1080 },
  "2k": { longEdge: 2560, shortEdge: 1440 },
  "4k": { longEdge: 3840, shortEdge: 2160 },
};

export interface OutputPixelSize {
  width: number;
  height: number;
  captureFps: number;
}

/**
 * Output canvas size and capture frame rate for an export.
 * Shared by the FFmpeg.wasm and WebCodecs pipelines so both produce identical dimensions.
 */
export function outputPixelSize(
  aspect: EditorAspectRatio,
  settings: ExportSettings,
): OutputPixelSize {
  if (settings.format === "gif") {
    const heightRatio =
      aspect === "16:9" ? 9 / 16 : aspect === "9:16" ? 16 / 9 : 1;
    return {
      width: GIF_WIDTH,
      height: evenDimension(GIF_WIDTH * heightRatio),
      captureFps: GIF_CAPTURE_FPS,
    };
  }
  const { longEdge, shortEdge } =
    RESOLUTION_EDGES[settings.resolution] ?? RESOLUTION_EDGES["1080p"];
  const captureFps = settings.fps;
  if (aspect === "16:9") {
    return { width: longEdge, height: shortEdge, captureFps };
  }
  if (aspect === "9:16") {
    return { width: shortEdge, height: longEdge, captureFps };
  }
  return { width: shortEdge, height: shortEdge, captureFps };
}

export function exportFilename(format: ExportFormat): string {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  return `creatorbench-${stamp}.${format}`;
}

export function mimeType(format: ExportFormat): string {
  if (format === "mp4") return "video/mp4";
  if (format === "webm") return "video/webm";
  return "image/gif";
}

async function canvasToJpeg(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, "image/jpeg", quality);
  });
  if (!blob) throw new Error("Failed to encode a JPEG frame");
  return blob;
}

async function deleteVirtualFiles(
  instance: FFmpeg,
  files: Iterable<string>,
): Promise<void> {
  for (const file of files) {
    try {
      await instance.deleteFile(file);
    } catch {
      // A missing file, or a core that was terminated on cancel, is fine.
    }
  }
}

function buildMp4Args(fps: number, crf: number, hasAudio: boolean): string[] {
  const args = ["-framerate", String(fps), "-i", FRAME_PATTERN];
  if (hasAudio) args.push("-i", "audio.wav");
  args.push(
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-preset",
    "ultrafast",
    "-crf",
    String(crf),
  );
  if (hasAudio) args.push("-c:a", "aac", "-b:a", "192k", "-shortest");
  args.push("-movflags", "+faststart", "out.mp4");
  return args;
}

function buildWebmArgs(
  fps: number,
  bitrate: string,
  hasAudio: boolean,
): string[] {
  const args = ["-framerate", String(fps), "-i", FRAME_PATTERN];
  if (hasAudio) args.push("-i", "audio.wav");
  // VP8 in wasm needs auto-alt-ref off, and a realtime deadline so encodes finish.
  args.push(
    "-c:v",
    "libvpx",
    "-b:v",
    bitrate,
    "-pix_fmt",
    "yuv420p",
    "-auto-alt-ref",
    "0",
    "-deadline",
    "realtime",
    "-cpu-used",
    "8",
  );
  if (hasAudio) args.push("-c:a", "libopus", "-b:a", "128k", "-shortest");
  args.push("out.webm");
  return args;
}

function buildGifArgs(): { palette: string[]; encode: string[] } {
  const resample = `fps=${GIF_OUTPUT_FPS},scale=${GIF_WIDTH}:-2:flags=lanczos`;
  return {
    palette: [
      "-framerate",
      String(GIF_CAPTURE_FPS),
      "-i",
      FRAME_PATTERN,
      "-vf",
      `${resample},palettegen=stats_mode=diff`,
      "palette.png",
    ],
    encode: [
      "-framerate",
      String(GIF_CAPTURE_FPS),
      "-i",
      FRAME_PATTERN,
      "-i",
      "palette.png",
      "-filter_complex",
      `${resample}[x];[x][1:v]paletteuse=dither=sierra2_4a:diff_mode=rectangle`,
      "out.gif",
    ],
  };
}

async function readOutputFile(
  instance: FFmpeg,
  path: string,
  format: ExportFormat,
): Promise<FfmpegExportResult> {
  const data = await instance.readFile(path);
  if (typeof data === "string" || data.byteLength === 0) {
    throw new Error("FFmpeg produced an empty file");
  }
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  const blob = new Blob([copy.buffer], { type: mimeType(format) });
  return {
    blob,
    url: URL.createObjectURL(blob),
    filename: exportFilename(format),
    bytes: copy.byteLength,
  };
}

export async function exportWithFfmpeg(
  params: FfmpegExportParams,
): Promise<FfmpegExportResult> {
  if (exportInFlight) {
    throw new Error("An export is already running");
  }
  exportInFlight = true;
  try {
    return await runExport(params);
  } finally {
    exportInFlight = false;
  }
}

async function runExport(
  params: FfmpegExportParams,
): Promise<FfmpegExportResult> {
  const {
    settings,
    aspect,
    totalDurationSec,
    renderFrameAtTime,
    mixedAudioWavBlob,
    onProgress,
    signal,
  } = params;

  if (!Number.isFinite(totalDurationSec) || totalDurationSec < 0) {
    throw new Error("Export duration must be a non-negative finite number");
  }
  if (typeof document === "undefined") {
    throw new Error("FFmpeg export is only available in the browser");
  }
  throwIfAborted(signal);

  let lastPercent = 0;
  const report = (info: FfmpegExportProgress) => {
    const percent = Math.max(lastPercent, Math.min(100, info.percent));
    lastPercent = percent;
    onProgress({ ...info, percent });
  };

  const previousLog = logSink;
  let lastLog = "";
  logSink = (message) => {
    lastLog = message;
    previousLog?.(message);
  };

  let encodeDetail = "Encoding";
  let encodeFrom = 72;
  let encodeTo = 99;
  progressSink = (ratio) => {
    const clamped = Math.min(1, Math.max(0, ratio));
    report({
      phase: "encoding",
      percent: encodeFrom + clamped * (encodeTo - encodeFrom),
      detail: encodeDetail,
    });
  };

  const written = new Set<string>();
  let result: FfmpegExportResult | null = null;
  let interruptEncode = false;
  const onAbort = () => {
    if (interruptEncode) resetFfmpegSingleton();
  };
  signal?.addEventListener("abort", onAbort, { once: true });

  try {
    report({
      phase: "loading-ffmpeg",
      percent: 1,
      detail: "Loading FFmpeg",
    });
    const instance = await loadFfmpegSingleThread();
    throwIfAborted(signal);
    report({
      phase: "loading-ffmpeg",
      percent: 6,
      detail: "FFmpeg ready",
    });

    const { width, height, captureFps } = outputPixelSize(aspect, settings);
    const frameCount = Math.max(
      1,
      Math.round(Math.max(0, totalDurationSec) * captureFps),
    );
    if (frameCount > MAX_FRAMES) {
      throw new Error("This recording is too long to export in the browser");
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Couldn't create an export canvas");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    const jpegQuality = JPEG_QUALITY[settings.quality];
    for (let index = 0; index < frameCount; index += 1) {
      throwIfAborted(signal);
      const outputTimeSec = Math.min(totalDurationSec, index / captureFps);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, width, height);
      await renderFrameAtTime(ctx, width, height, outputTimeSec);
      throwIfAborted(signal);
      const jpeg = await canvasToJpeg(canvas, jpegQuality);
      const name = `frame_${index.toString().padStart(5, "0")}.jpg`;
      await instance.writeFile(name, await fetchFile(jpeg));
      written.add(name);
      report({
        phase: "rendering-frames",
        percent: 6 + ((index + 1) / frameCount) * 66,
        detail: `Frame ${index + 1} of ${frameCount}`,
      });
    }

    const includeAudio =
      settings.format !== "gif" &&
      mixedAudioWavBlob !== null &&
      mixedAudioWavBlob.size > 0;
    if (includeAudio && mixedAudioWavBlob) {
      throwIfAborted(signal);
      await instance.writeFile("audio.wav", await fetchFile(mixedAudioWavBlob));
      written.add("audio.wav");
    }

    const runEncode = async (args: string[], outputName: string) => {
      throwIfAborted(signal);
      written.add(outputName);
      interruptEncode = true;
      try {
        const code = await instance.exec(args);
        if (signal?.aborted) {
          throw new DOMException("Export cancelled", "AbortError");
        }
        if (code !== 0) {
          const suffix = lastLog ? `: ${lastLog}` : "";
          throw new Error(
            `FFmpeg failed while ${encodeDetail.toLowerCase()} (code ${code})${suffix}`,
          );
        }
      } finally {
        interruptEncode = false;
      }
    };

    report({
      phase: "encoding",
      percent: 72,
      detail:
        settings.format === "gif"
          ? "Generating GIF palette"
          : `Encoding ${settings.format.toUpperCase()}`,
    });

    if (settings.format === "mp4") {
      encodeDetail = "Encoding MP4";
      encodeFrom = 72;
      encodeTo = 99;
      await runEncode(
        buildMp4Args(captureFps, MP4_CRF[settings.quality], includeAudio),
        "out.mp4",
      );
      result = await readOutputFile(instance, "out.mp4", "mp4");
    } else if (settings.format === "webm") {
      encodeDetail = "Encoding WebM";
      encodeFrom = 72;
      encodeTo = 99;
      await runEncode(
        buildWebmArgs(
          captureFps,
          WEBM_BITRATE[settings.resolution][settings.quality],
          includeAudio,
        ),
        "out.webm",
      );
      result = await readOutputFile(instance, "out.webm", "webm");
    } else {
      const gif = buildGifArgs();
      encodeDetail = "Generating GIF palette";
      encodeFrom = 72;
      encodeTo = 84;
      written.add("palette.png");
      await runEncode(gif.palette, "palette.png");
      encodeDetail = "Encoding GIF";
      encodeFrom = 84;
      encodeTo = 99;
      report({
        phase: "encoding",
        percent: 84,
        detail: "Encoding GIF",
      });
      await runEncode(gif.encode, "out.gif");
      result = await readOutputFile(instance, "out.gif", "gif");
    }

    throwIfAborted(signal);
    report({ phase: "done", percent: 100, detail: "Export ready" });
    const finished = result;
    result = null;
    return finished;
  } catch (error) {
    if (signal?.aborted || isAbortError(error)) {
      throw new DOMException("Export cancelled", "AbortError");
    }
    throw error;
  } finally {
    signal?.removeEventListener("abort", onAbort);
    progressSink = undefined;
    logSink = previousLog;
    if (result) URL.revokeObjectURL(result.url);
    // Encode cancel terminates the core, which drops the virtual FS with it.
    if (ffmpeg) await deleteVirtualFiles(ffmpeg, written);
  }
}
