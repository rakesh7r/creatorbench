export const SLIDE_WIDTH = 1080;
export const SLIDE_HEIGHT = 1920;
export const MIN_SLIDES = 3;
export const MAX_SLIDES = 15;
export const CAPTION_LIMIT = 160;

export const CAPTION_STYLES = {
  classic: "TikTok Classic Pill",
  minimal: "Minimal Subtitle",
  hook: "Bold Hook",
} as const;

export type CaptionStyle = keyof typeof CAPTION_STYLES;
type SlideImage = ImageBitmap | HTMLImageElement | HTMLCanvasElement;

export interface SlideshowSlide {
  image: SlideImage;
  caption: string;
}

export function isValidSlideCount(count: number) {
  return Number.isInteger(count) && count >= MIN_SLIDES && count <= MAX_SLIDES;
}

export function bpmToSlideDuration(bpm: number, beatsPerSlide = 4) {
  if (!Number.isFinite(bpm) || bpm <= 0 || !Number.isInteger(beatsPerSlide) || beatsPerSlide <= 0) {
    throw new RangeError("Enter a positive BPM and a whole number of beats per slide.");
  }
  return 60 * beatsPerSlide / bpm;
}

export function totalVideoDuration(slideCount: number, secondsPerSlide: number) {
  return slideCount * secondsPerSlide;
}

export function reorderSlides<T>(slides: readonly T[], from: number, to: number): readonly T[] {
  const inBounds = (index: number) => Number.isInteger(index) && index >= 0 && index < slides.length;
  if (!inBounds(from) || !inBounds(to) || from === to) return slides;

  const reordered = [...slides];
  const [slide] = reordered.splice(from, 1);
  reordered.splice(to, 0, slide);
  return reordered;
}

export function getSlideFrame(elapsed: number, secondsPerSlide: number, slideCount: number) {
  const position = Math.min(slideCount, Math.max(0, elapsed / secondsPerSlide));
  const index = Math.min(slideCount - 1, Math.floor(position));
  return { index, progress: position - index };
}

export function kenBurnsTransform(progress: number, index: number) {
  const clamped = Math.max(0, Math.min(1, progress));
  const eased = clamped * clamped * (3 - 2 * clamped);
  const direction = index % 2 === 0 ? 1 : -1;
  return {
    zoom: 1.02 + 0.08 * (direction === 1 ? eased : 1 - eased),
    focalX: 0.5 + direction * (eased - 0.5) * 0.24,
    focalY: 0.5 + direction * (eased - 0.5) * 0.16,
  };
}

const centered = { zoom: 1, focalX: 0.5, focalY: 0.5 };
const captionLooks = {
  classic: { size: 48, weight: 700, background: "#fff", color: "#171717", radius: 38 },
  minimal: { size: 38, weight: 600, background: "#161616cc", color: "#fff", radius: 12 },
  hook: { size: 64, weight: 900, background: "#f9e6a7", color: "#19150f", radius: 16 },
};

// Reserve extra space on the right and bottom for engagement controls and post text.
const captionArea = { left: 96, right: 216, bottom: 460 };
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

function wrapCaption(ctx: CanvasRenderingContext2D, caption: string, maxWidth: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of caption.split(/\s+/u)) {
    const joined = line ? line + " " + word : word;
    if (ctx.measureText(joined).width <= maxWidth) {
      line = joined;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    for (const { segment } of graphemes.segment(word)) {
      if (line && ctx.measureText(line + segment).width > maxWidth) {
        lines.push(line);
        line = "";
      }
      line += segment;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function drawSlideshowImage(
  ctx: CanvasRenderingContext2D,
  image: SlideImage,
  { zoom, focalX, focalY } = centered,
) {
  const { width, height } = ctx.canvas;
  const sourceWidth = "naturalWidth" in image ? image.naturalWidth : image.width;
  const sourceHeight = "naturalHeight" in image ? image.naturalHeight : image.height;
  const scale = Math.max(width / sourceWidth, height / sourceHeight) * zoom;
  const drawWidth = sourceWidth * scale;
  const drawHeight = sourceHeight * scale;
  ctx.fillStyle = "#161616";
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, (width - drawWidth) * focalX, (height - drawHeight) * focalY, drawWidth, drawHeight);
}

export function drawSlideshowSlide(
  ctx: CanvasRenderingContext2D,
  { image, caption }: SlideshowSlide,
  style: CaptionStyle,
  motion?: ReturnType<typeof kenBurnsTransform>,
) {
  drawSlideshowImage(ctx, image, motion);
  const text = caption.trim();
  if (!text) return;

  const { size, weight, background, color, radius } = captionLooks[style];
  const paddingX = 26;
  const paddingY = 17;
  const safeWidth = SLIDE_WIDTH - captionArea.left - captionArea.right;
  const maxTextWidth = safeWidth - 2 * paddingX;
  const centerX = captionArea.left + safeWidth / 2;
  const scale = ctx.canvas.width / SLIDE_WIDTH;

  ctx.save();
  ctx.scale(scale, scale);
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lines = wrapCaption(ctx, text, maxTextWidth);
  const lineHeight = Math.ceil(size * 1.2);
  const width = Math.min(maxTextWidth, Math.max(...lines.map((line) => ctx.measureText(line).width))) + 2 * paddingX;
  const height = lines.length * lineHeight + 2 * paddingY;
  const top = SLIDE_HEIGHT - captionArea.bottom - height;

  ctx.fillStyle = background;
  ctx.beginPath();
  ctx.roundRect(centerX - width / 2, top, width, height, radius);
  ctx.fill();
  ctx.fillStyle = color;
  lines.forEach((line, index) => {
    ctx.fillText(line, centerX, top + paddingY + (index + 0.5) * lineHeight, maxTextWidth);
  });
  ctx.restore();
}

export async function buildPhotoModeZip(
  slides: readonly SlideshowSlide[],
  style: CaptionStyle,
  signal?: AbortSignal,
) {
  if (!isValidSlideCount(slides.length)) throw new RangeError("Use 3–15 photos for a carousel.");
  const { createStoredZip } = await import("./batch-image");
  const canvas = document.createElement("canvas");
  canvas.width = SLIDE_WIDTH;
  canvas.height = SLIDE_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable.");

  const entries: { filename: string; blob: Blob }[] = [];
  for (const [index, slide] of slides.entries()) {
    signal?.throwIfAborted();
    drawSlideshowSlide(ctx, slide, style);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob?.size) throw new Error(`Could not encode slide ${index + 1}.`);
    entries.push({ filename: `slide-${String(index + 1).padStart(2, "0")}.png`, blob });
  }
  return createStoredZip(entries, signal);
}
