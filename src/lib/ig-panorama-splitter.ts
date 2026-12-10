export const PANORAMA_SLIDE_WIDTH = 1080;
export const PANORAMA_SLIDE_HEIGHTS = { "4:5": 1350, "1:1": 1080 } as const;
export const PANORAMA_COUNT = { min: 2, max: 10 };
export const PANORAMA_ZOOM = { min: 100, max: 300 };

export type PanoramaAspect = keyof typeof PANORAMA_SLIDE_HEIGHTS;
export type PanoramaFit = "cover" | "letterbox";
export type PanoramaFormat = "png" | "jpg";

interface Rectangle {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface PanoramaOptions {
  count: number;
  aspect: PanoramaAspect;
  fit: PanoramaFit;
  zoom: number;
  verticalOffset: number;
}

interface Slide {
  index: number;
  output: Rectangle;
  sourceCrop: Rectangle | null;
}

interface SlideStyle {
  background: string;
  counter: boolean;
  swipeCue: boolean;
}

function clamp(value: number, min: number, max: number, fallback: number) {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

export function panoramaLayout(sourceWidth: number, sourceHeight: number, options: PanoramaOptions) {
  if (!Number.isFinite(sourceWidth) || !Number.isFinite(sourceHeight) || sourceWidth < 1 || sourceHeight < 1) {
    throw new RangeError("The panorama must have positive image dimensions.");
  }

  const count = Math.round(clamp(options.count, PANORAMA_COUNT.min, PANORAMA_COUNT.max, PANORAMA_COUNT.min));
  const zoom = clamp(options.zoom, PANORAMA_ZOOM.min, PANORAMA_ZOOM.max, PANORAMA_ZOOM.min) / 100;
  const verticalOffset = clamp(options.verticalOffset, -100, 100, 0);
  const width = count * PANORAMA_SLIDE_WIDTH;
  const height = PANORAMA_SLIDE_HEIGHTS[options.aspect];
  const scale = (options.fit === "cover" ? Math.max : Math.min)(width / sourceWidth, height / sourceHeight) * zoom;
  const photoWidth = Math.max(1, Math.round(sourceWidth * scale));
  const photoHeight = Math.max(1, Math.round(sourceHeight * scale));
  const photo = {
    x: Math.floor((width - photoWidth) / 2),
    y: Math.round((height - photoHeight) * (100 + verticalOffset) / 200),
    width: photoWidth,
    height: photoHeight,
  };

  // Map the same integer output edge to the same source coordinate on both sides of a cut.
  const sourceX = (x: number) => clamp(x - photo.x, 0, photo.width, 0) * sourceWidth / photo.width;
  const top = Math.max(0, -photo.y) * sourceHeight / photo.height;
  const bottom = Math.min(photo.height, height - photo.y) * sourceHeight / photo.height;
  const slides = Array.from({ length: count }, (_, index): Slide => {
    const x = index * PANORAMA_SLIDE_WIDTH;
    const left = sourceX(x);
    const right = sourceX(x + PANORAMA_SLIDE_WIDTH);
    return {
      index,
      output: { x, y: 0, width: PANORAMA_SLIDE_WIDTH, height },
      sourceCrop: right > left ? { x: left, y: top, width: right - left, height: bottom - top } : null,
    };
  });
  return { width, height, photo, slides };
}

export type PanoramaLayout = ReturnType<typeof panoramaLayout>;

export function panoramaSlideFilename(index: number, format: PanoramaFormat) {
  return `slide-${String(index + 1).padStart(2, "0")}.${format}`;
}

export function drawPanorama(
  canvas: HTMLCanvasElement,
  image: CanvasImageSource,
  layout: PanoramaLayout,
  style: SlideStyle,
  slide?: Slide,
) {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas rendering is unavailable.");

  context.save();
  context.scale(canvas.width / (slide?.output.width ?? layout.width), canvas.height / layout.height);
  const width = slide?.output.width ?? layout.width;
  context.fillStyle = style.background;
  context.fillRect(0, 0, width, layout.height);
  context.imageSmoothingQuality = "high";
  const { x, y, width: photoWidth, height: photoHeight } = layout.photo;
  // Canvas clips the shared transform at the slide edges without resampling individual crop windows.
  context.drawImage(image, x - (slide?.output.x ?? 0), y, photoWidth, photoHeight);
  if (slide && slide.index < layout.slides.length - 1) {
    drawSlideOverlay(context, slide, layout.slides.length, style);
  }
  context.restore();
}

function drawSlideOverlay(context: CanvasRenderingContext2D, slide: Slide, count: number, style: SlideStyle) {
  const { width, height } = slide.output;
  if (style.counter) {
    context.fillStyle = "#0009";
    context.beginPath();
    context.roundRect(36, 36, 122, 52, 26);
    context.fill();
    context.fillStyle = "#fff";
    context.font = "500 26px system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(`${slide.index + 1} / ${count}`, 97, 62);
  }
  if (style.swipeCue) {
    const x = width - 64;
    const y = height - 64;
    context.fillStyle = "#0009";
    context.beginPath();
    context.arc(x, y, 28, 0, 2 * Math.PI);
    context.fill();
    context.strokeStyle = "#fff";
    context.lineWidth = 3;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();
    context.moveTo(x - 11, y);
    context.lineTo(x + 10, y);
    context.moveTo(x + 2, y - 8);
    context.lineTo(x + 10, y);
    context.lineTo(x + 2, y + 8);
    context.stroke();
  }
}

export async function encodePanoramaSlide(
  canvas: HTMLCanvasElement,
  image: CanvasImageSource,
  layout: PanoramaLayout,
  slide: Slide,
  style: SlideStyle,
  format: PanoramaFormat,
) {
  canvas.width = slide.output.width;
  canvas.height = slide.output.height;
  drawPanorama(canvas, image, layout, style, slide);
  const mime = format === "png" ? "image/png" : "image/jpeg";
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result?.type === mime) resolve(result);
      else reject(new Error(`Could not encode slide ${slide.index + 1} as ${format.toUpperCase()}.`));
    }, mime, format === "jpg" ? 0.95 : undefined);
  });
  return { filename: panoramaSlideFilename(slide.index, format), blob };
}

export async function exportPanoramaZip(
  canvas: HTMLCanvasElement,
  image: CanvasImageSource,
  layout: PanoramaLayout,
  style: SlideStyle,
  format: PanoramaFormat,
  signal: AbortSignal,
) {
  const { createStoredZip } = await import("./batch-image");
  const entries = [];
  for (const slide of layout.slides) {
    signal.throwIfAborted();
    entries.push(await encodePanoramaSlide(canvas, image, layout, slide, style, format));
  }
  return createStoredZip(entries, signal);
}
