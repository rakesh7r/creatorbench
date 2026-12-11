import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import { applyPalette, GIFEncoder, quantize } from "gifenc";
import { avcCodecCandidates } from "@/lib/video-editor/webcodecs-export";
import { decodeImage } from "./media";
import { makeTimeline, type DemoStep, type DemoStyle } from "./model";
import { renderDemoFrame } from "./renderer";

const WIDTH = 1920;
const HEIGHT = 1080;
const VIDEO_FPS = 30;
const GIF_FPS = 10;

type Draw = (time: number) => void;
type Progress = (fraction: number) => void;

const yieldToBrowser = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

async function mp4Config() {
  if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") return null;
  for (const codec of avcCodecCandidates(WIDTH, HEIGHT, VIDEO_FPS)) {
    const config: VideoEncoderConfig = {
      codec,
      width: WIDTH,
      height: HEIGHT,
      bitrate: 8_000_000,
      framerate: VIDEO_FPS,
      avc: { format: "avc" },
    };
    try {
      if ((await VideoEncoder.isConfigSupported(config)).supported) return config;
    } catch {
      // Continue through the browser's supported AVC profiles.
    }
  }
  return null;
}

async function encodeMp4(
  canvas: HTMLCanvasElement, config: VideoEncoderConfig, draw: Draw,
  duration: number, progress: Progress, signal: AbortSignal,
) {
  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: "avc", width: WIDTH, height: HEIGHT, frameRate: VIDEO_FPS },
    fastStart: "in-memory",
  });
  let failure: unknown = null;
  const encoder = new VideoEncoder({
    output(chunk, metadata) {
      try {
        muxer.addVideoChunk(chunk, metadata);
      } catch (error) {
        failure = error;
      }
    },
    error(error) { failure = error; },
  });
  try {
    encoder.configure(config);
    const count = Math.round(duration * VIDEO_FPS);
    for (let i = 0; i < count; i++) {
      signal.throwIfAborted();
      if (failure) throw failure;
      draw(i / VIDEO_FPS);
      const timestamp = Math.round(i / VIDEO_FPS * 1e6);
      const next = Math.round((i + 1) / VIDEO_FPS * 1e6);
      const frame = new VideoFrame(canvas, { timestamp, duration: next - timestamp });
      try {
        encoder.encode(frame, { keyFrame: i % (VIDEO_FPS * 2) === 0 });
      } finally {
        frame.close();
      }
      if (encoder.encodeQueueSize >= 8) await encoder.flush();
      if (i % 8 === 0) {
        progress((i + 1) / count);
        await yieldToBrowser();
      }
    }
    await encoder.flush();
    signal.throwIfAborted();
    if (failure) throw failure;
    muxer.finalize();
    return new Blob([muxer.target.buffer], { type: "video/mp4" });
  } finally {
    if (encoder.state !== "closed") encoder.close();
  }
}

async function encodeGif(
  ctx: CanvasRenderingContext2D, draw: Draw, duration: number,
  progress: Progress, signal: AbortSignal,
) {
  const gif = GIFEncoder();
  const count = Math.round(duration * GIF_FPS);
  for (let i = 0; i < count; i++) {
    signal.throwIfAborted();
    draw(i / GIF_FPS);
    const { data } = ctx.getImageData(0, 0, WIDTH, HEIGHT);
    const palette = quantize(data, 256);
    gif.writeFrame(applyPalette(data, palette), WIDTH, HEIGHT, {
      palette, colorDepth: 8, delay: 1000 / GIF_FPS, repeat: 0,
    });
    progress((i + 1) / count);
    await yieldToBrowser();
  }
  signal.throwIfAborted();
  gif.finish();
  return new Blob([gif.bytesView()], { type: "image/gif" });
}

async function recordWebm(
  canvas: HTMLCanvasElement, draw: Draw, duration: number, progress: Progress, signal: AbortSignal,
) {
  const type = typeof MediaRecorder !== "undefined" && ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"]
    .find((mime) => MediaRecorder.isTypeSupported(mime));
  if (!type || !canvas.captureStream) {
    throw new Error("This browser cannot encode MP4 or WebM. You can still export HTML or GIF.");
  }

  draw(0);
  const stream = canvas.captureStream(VIDEO_FPS);
  try {
    const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8_000_000 });
    return await new Promise<Blob>((resolve, reject) => {
      const chunks: Blob[] = [];
      let timer = 0;
      const start = performance.now();
      const clean = () => {
        window.clearTimeout(timer);
        signal.removeEventListener("abort", abort);
      };
      const abort = () => {
        clean();
        if (recorder.state !== "inactive") recorder.stop();
        reject(signal.reason);
      };
      recorder.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
      recorder.onerror = () => {
        clean();
        reject(new Error("WebM recording failed."));
      };
      recorder.onstop = () => {
        clean();
        resolve(new Blob(chunks, { type: "video/webm" }));
      };

      function tick() {
        try {
          const time = (performance.now() - start) / 1000;
          if (time >= duration) {
            recorder.stop();
            return;
          }
          draw(Math.floor(time * VIDEO_FPS) / VIDEO_FPS);
          progress(time / duration);
          timer = window.setTimeout(tick, 1000 / VIDEO_FPS);
        } catch (error) {
          clean();
          if (recorder.state !== "inactive") recorder.stop();
          reject(error);
        }
      }
      signal.throwIfAborted();
      recorder.start();
      signal.addEventListener("abort", abort, { once: true });
      timer = window.setTimeout(tick, 1000 / VIDEO_FPS);
    });
  } finally {
    stream.getTracks().forEach((track) => track.stop());
  }
}

export async function exportWalkthrough(
  steps: DemoStep[], style: DemoStyle, format: "mp4" | "gif", progress: Progress, signal: AbortSignal,
) {
  if (!steps.length) throw new Error("Add a step before exporting.");
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d", { alpha: false, willReadFrequently: format === "gif" });
  if (!ctx) throw new Error("The export canvas could not be initialized.");

  const decoded = new Map<string, Promise<HTMLImageElement>>();
  const scenes = await Promise.all(steps.map(async (step) => {
    let image = decoded.get(step.src);
    if (!image) {
      image = decodeImage(step.src);
      decoded.set(step.src, image);
    }
    return { step, image: await image };
  }));
  const { duration, at } = makeTimeline(steps);
  const draw: Draw = (time) => {
    const { index, elapsed } = at(time);
    renderDemoFrame(ctx, scenes[index], scenes[index - 1] ?? null, style, elapsed);
  };

  signal.throwIfAborted();
  if (format === "gif") return { blob: await encodeGif(ctx, draw, duration, progress, signal), extension: "gif" };
  const config = await mp4Config();
  signal.throwIfAborted();
  if (config) {
    try {
      const blob = await encodeMp4(canvas, config, draw, duration, progress, signal);
      if (blob.size) return { blob, extension: "mp4" };
    } catch {
      signal.throwIfAborted();
    }
  }
  progress(0);
  return { blob: await recordWebm(canvas, draw, duration, progress, signal), extension: "webm" };
}
