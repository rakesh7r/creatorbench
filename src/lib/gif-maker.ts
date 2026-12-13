import { applyPalette, GIFEncoder, quantize } from "gifenc";

export const GIF_WIDTHS = [360, 480, 640, 800] as const;
export const GIF_FRAME_RATES = [8, 12, 15, 20] as const;
export const GIF_PALETTES = [64, 128, 256] as const;
export const MIN_TRIM_SECONDS = 0.5;
export const MAX_TRIM_SECONDS = 15;

export interface GifOptions {
  start: number;
  end: number;
  speed: number;
  boomerang: boolean;
  reverse: boolean;
  repeat: number;
  width: (typeof GIF_WIDTHS)[number];
  fps: (typeof GIF_FRAME_RATES)[number];
  colors: (typeof GIF_PALETTES)[number];
  topCaption: string;
  bottomCaption: string;
}

export function getGifFrames({ start, end, speed, fps, reverse, boomerang }: GifOptions) {
  const duration = end - start;
  if (duration <= 0) return [];

  const count = Math.max(1, Math.round((duration / speed) * fps));
  const frames = Array.from({ length: count }, (_, index) => start + (index * duration) / count);
  if (reverse) frames.reverse();
  // The turning frame and the first frame each play once per cycle.
  return boomerang ? frames.concat(frames.slice(1, -1).reverse()) : frames;
}

export function getGifDimensions(sourceWidth: number, sourceHeight: number, width: number) {
  const scale = Math.min(width / sourceWidth, 1600 / sourceHeight);
  return {
    width: Math.max(1, Math.round(sourceWidth * scale)),
    height: Math.max(1, Math.round(sourceHeight * scale)),
  };
}

function waitForVideo(
  video: HTMLVideoElement,
  event: "loadeddata" | "seeked",
  signal: AbortSignal,
  update: () => void
) {
  signal.throwIfAborted();
  return new Promise<void>((resolve, reject) => {
    const listeners = new AbortController();
    const fail = () => complete(new Error("Could not decode a frame. Try a video with a browser-supported codec."));
    const timeout = setTimeout(fail, 15_000);

    function complete(error?: unknown) {
      clearTimeout(timeout);
      listeners.abort();
      if (error) reject(error);
      else resolve();
    }

    const options = { signal: listeners.signal };
    video.addEventListener(event, () => complete(), options);
    video.addEventListener("error", fail, options);
    signal.addEventListener("abort", () => complete(signal.reason), options);
    try {
      update();
    } catch (error) {
      complete(error);
    }
  });
}

export function drawGifFrame(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, options: GifOptions) {
  const { width, height } = ctx.canvas;
  ctx.drawImage(video, 0, 0, width, height);
  const fontSize = Math.min(width * 0.063, height * 0.26);
  ctx.font = `bold ${fontSize}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(1, fontSize * 0.18);
  ctx.strokeStyle = "#110f0e";
  ctx.fillStyle = "#fff";

  function drawCaption(text: string, y: number, baseline: CanvasTextBaseline) {
    if (!text || !ctx) return;
    ctx.textBaseline = baseline;
    ctx.strokeText(text, width / 2, y, width * 0.9);
    ctx.fillText(text, width / 2, y, width * 0.9);
  }

  drawCaption(options.topCaption.trim(), height * 0.05, "top");
  drawCaption(options.bottomCaption.trim(), height * 0.95, "bottom");
}

export async function encodeGif(
  sourceUrl: string,
  options: GifOptions,
  signal: AbortSignal,
  onProgress: (completed: number) => void
) {
  const frames = getGifFrames(options);
  if (!frames.length) throw new Error("Select a trim range before generating a GIF.");

  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;

  try {
    await waitForVideo(video, "loadeddata", signal, () => { video.src = sourceUrl; });
    const { width, height } = getGifDimensions(video.videoWidth, video.videoHeight, options.width);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
    if (!ctx) throw new Error("This browser could not create the GIF canvas.");

    const encoder = GIFEncoder();
    let lastYield = performance.now();
    for (const [index, time] of frames.entries()) {
      signal.throwIfAborted();
      if (Math.abs(video.currentTime - time) > 0.0001) {
        await waitForVideo(video, "seeked", signal, () => { video.currentTime = time; });
      }
      if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
        throw new Error("The video frame could not be read.");
      }

      drawGifFrame(ctx, video, options);

      const { data } = ctx.getImageData(0, 0, width, height);
      const palette = quantize(data, options.colors);
      const pixels = applyPalette(data, palette);
      // Distribute rounding across frames because GIF delays use centiseconds.
      const delay = 10 * (Math.round(((index + 1) * 100) / options.fps) - Math.round((index * 100) / options.fps));
      encoder.writeFrame(pixels, width, height, {
        palette,
        colorDepth: Math.max(2, Math.ceil(Math.log2(palette.length))),
        delay,
        repeat: options.repeat,
      });
      onProgress(index + 1);

      if (performance.now() - lastYield >= 32) {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        lastYield = performance.now();
      }
    }

    signal.throwIfAborted();
    encoder.finish();
    return new Blob([encoder.bytesView()], { type: "image/gif" });
  } finally {
    video.removeAttribute("src");
    video.load();
  }
}
