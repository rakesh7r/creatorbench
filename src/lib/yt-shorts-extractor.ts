export const SHORTS_SIZES = {
  full: { width: 1080, height: 1920 },
  fast: { width: 720, height: 1280 },
} as const;

export const SHORTS_GUIDE_SECONDS = 60;
export const SPLIT_LIMITS = { min: 0.25, max: 0.75 };
export const MAX_CROP_ZOOM = 12;

export interface Size {
  width: number;
  height: number;
}

export interface Rect extends Size {
  x: number;
  y: number;
}

export interface Focus {
  x: number;
  y: number;
  zoom: number;
}

export type ShortsFraming =
  | { mode: "focal-crop"; focus: Focus }
  | { mode: "blur-backdrop"; caption: string; captionPosition: "top" | "bottom" }
  | { mode: "split-screen"; split: number; top: Focus; bottom: Focus };

export interface Trim {
  start: number;
  end: number;
}

export function clamp(value: number, min: number, max: number) {
  return Number.isNaN(value) ? min : Math.max(min, Math.min(max, value));
}

// X and Y describe travel from one legal crop edge to the opposite one.
export function cropRect(source: Size, output: Size, focus: Focus): Rect {
  const scale = Math.min(source.width / output.width, source.height / output.height)
    / clamp(focus.zoom, 1, MAX_CROP_ZOOM);
  const width = Math.min(source.width, output.width * scale);
  const height = Math.min(source.height, output.height * scale);
  return {
    x: (source.width - width) * clamp(focus.x, 0, 1),
    y: (source.height - height) * clamp(focus.y, 0, 1),
    width,
    height,
  };
}

export function splitRegions(source: Size, output: Size, split: number, top: Focus, bottom: Focus) {
  const topHeight = Math.round(output.height * clamp(split, SPLIT_LIMITS.min, SPLIT_LIMITS.max));
  const topPanel = { x: 0, y: 0, width: output.width, height: topHeight };
  const bottomPanel = { ...topPanel, y: topHeight, height: output.height - topHeight };
  return {
    top: { crop: cropRect(source, topPanel, top), panel: topPanel },
    bottom: { crop: cropRect(source, bottomPanel, bottom), panel: bottomPanel },
  };
}

export function letterboxRect(source: Size, output: Size): Rect {
  const scale = Math.min(output.width / source.width, output.height / source.height);
  const width = source.width * scale;
  const height = source.height * scale;
  return { x: (output.width - width) / 2, y: (output.height - height) / 2, width, height };
}

export function clampTrim(trim: Trim, duration: number, edge: keyof Trim = "end"): Trim {
  if (!Number.isFinite(duration) || duration <= 0) return { start: 0, end: 0 };
  const gap = Math.min(0.1, duration);
  if (edge === "start") {
    const end = clamp(trim.end, gap, duration);
    return { start: clamp(trim.start, 0, end - gap), end };
  }
  const start = clamp(trim.start, 0, duration - gap);
  return { start, end: clamp(trim.end, start + gap, duration) };
}

export function validateTrim({ start, end }: Trim, duration: number) {
  if (!Number.isFinite(duration) || !Number.isFinite(start) || !Number.isFinite(end)
    || start < 0 || end <= start || end > duration) {
    return { valid: false, seconds: 0, overGuide: false };
  }
  const seconds = end - start;
  return { valid: true, seconds, overGuide: end > start + SHORTS_GUIDE_SECONDS };
}

function drawCrop(ctx: CanvasRenderingContext2D, frame: CanvasImageSource, crop: Rect, panel: Rect) {
  ctx.drawImage(frame, crop.x, crop.y, crop.width, crop.height, panel.x, panel.y, panel.width, panel.height);
}

function drawBar(ctx: CanvasRenderingContext2D, text: string, y: number, color: string) {
  if (!text.trim()) return;
  const width = ctx.canvas.width;
  const left = width * 0.06;
  const barWidth = width * 0.76;
  const height = width * 0.095;
  ctx.fillStyle = color;
  ctx.fillRect(left, y, barWidth, height);
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `600 ${Math.round(width * 0.046)}px system-ui, sans-serif`;
  ctx.fillText(text.trim(), left + barWidth / 2, y + height / 2, barWidth * 0.92);
}

export function drawShortsFrame(
  ctx: CanvasRenderingContext2D,
  frame: CanvasImageSource,
  source: Size,
  framing: ShortsFraming,
  hook: string,
  backdrop: CanvasRenderingContext2D | null,
) {
  const { width, height } = ctx.canvas;
  const output = { x: 0, y: 0, width, height };
  ctx.save();
  if (framing.mode === "split-screen") {
    const { top, bottom } = splitRegions(source, output, framing.split, framing.top, framing.bottom);
    drawCrop(ctx, frame, top.crop, top.panel);
    drawCrop(ctx, frame, bottom.crop, bottom.panel);
  } else if (framing.mode === "focal-crop") {
    drawCrop(ctx, frame, cropRect(source, output, framing.focus), output);
  } else {
    const crop = cropRect(source, output, { x: 0.5, y: 0.5, zoom: 1 });
    if (backdrop) {
      // Upscale a tiny cover crop for a soft background even without Canvas filters.
      const panel = { x: 0, y: 0, width: backdrop.canvas.width, height: backdrop.canvas.height };
      drawCrop(backdrop, frame, crop, panel);
      ctx.drawImage(backdrop.canvas, 0, 0, width, height);
    } else {
      drawCrop(ctx, frame, crop, output);
    }
    ctx.fillStyle = "rgba(0, 0, 0, 0.48)";
    ctx.fillRect(0, 0, width, height);
    const box = letterboxRect(source, output);
    ctx.drawImage(frame, box.x, box.y, box.width, box.height);
    drawBar(ctx, framing.caption, height * (framing.captionPosition === "top" ? 0.17 : 0.72), "#171412");
  }
  drawBar(ctx, hook, height * 0.10, "#171412");
  ctx.restore();
}
