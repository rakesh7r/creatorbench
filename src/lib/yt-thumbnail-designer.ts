import { drawCoverImage } from "./creator-canvas";

export const DESIGN_WIDTH = 1280;
export const DESIGN_HEIGHT = 720;
export const YOUTUBE_LIMIT = 2_000_000;

export const STUDIO_GRADIENTS = [
  { name: "Ember", start: "#231328", end: "#ce552f" },
  { name: "Midnight", start: "#07152e", end: "#4656d4" },
  { name: "Electric", start: "#103e35", end: "#8ba83b" },
  { name: "Punch", start: "#48184b", end: "#db3863" },
];

export const STICKER_LABELS = {
  arrow: "Curved arrow",
  circle: "Red circle",
  NEW: "NEW",
  FREE: "FREE",
  "$0": "$0",
  pill: "Emoji pill",
};

export const THUMBNAIL_FONTS = {
  Impact: 'Impact, "Arial Black", sans-serif',
  Sans: '"Arial Black", Arial, sans-serif',
  Serif: 'Georgia, "Times New Roman", serif',
};

export type StickerKind = keyof typeof STICKER_LABELS;
export type ThumbnailFormat = "image/png" | "image/jpeg";
export type ThumbnailWidth = 1280 | 1920;
export type Point = { x: number; y: number };

type PositionedLayer = Point & { id: string };

export type TextLayer = PositionedLayer & {
  kind: "text";
  text: string;
  font: keyof typeof THUMBNAIL_FONTS;
  size: number;
  rotation: number;
  uppercase: boolean;
  color: string;
  stroke: string;
  strokeWidth: number;
  shadow: boolean;
  pill: boolean;
  pillColor: string;
};

export type SubjectLayer = PositionedLayer & {
  kind: "subject";
  image: HTMLImageElement;
  scale: number;
  flip: boolean;
  outline: string;
  outlineWidth: number;
};

export type StickerLayer = PositionedLayer & {
  kind: "sticker";
  sticker: StickerKind;
  text: string;
  scale: number;
};

export type ThumbnailLayer = TextLayer | SubjectLayer | StickerLayer;

export type ThumbnailBackground = {
  mode: "gradient" | "photo";
  image: HTMLImageElement | null;
  start: string;
  end: string;
  zoom: number;
  panX: number;
  panY: number;
  brightness: number;
  contrast: number;
  saturation: number;
  vignette: number;
  blur: number;
};

export type ThumbnailScene = {
  background: ThumbnailBackground;
  layers: ThumbnailLayer[];
};

type LayerBounds = Point & {
  id: string;
  width: number;
  height: number;
  angle: number;
};

export function createTextLayer(id: string, text = "Your text"): TextLayer {
  return {
    kind: "text", id, text, x: 640, y: 355, font: "Impact", size: 116,
    rotation: 0, uppercase: true, color: "#fff9ee", stroke: "#1f1427",
    strokeWidth: 12, shadow: true, pill: false, pillColor: "#ffd374",
  };
}

export const INITIAL_THUMBNAIL: ThumbnailScene = {
  background: {
    mode: "gradient", image: null,
    start: STUDIO_GRADIENTS[0].start, end: STUDIO_GRADIENTS[0].end,
    zoom: 1, panX: 0.5, panY: 0.5, brightness: 100, contrast: 100,
    saturation: 100, vignette: 26, blur: 0,
  },
  layers: [
    { ...createTextLayer("headline", "MAKE IT\nCLICK."), y: 388, size: 184, rotation: -5, strokeWidth: 18 },
    {
      ...createTextLayer("eyebrow", "THUMBNAIL STUDIO"), y: 116, size: 44,
      font: "Sans", color: "#25172a", pill: true, strokeWidth: 0, shadow: false,
    },
  ],
};

function drawBackground(ctx: CanvasRenderingContext2D, bg: ThumbnailBackground, ratio: number) {
  const gradient = ctx.createLinearGradient(0, 0, DESIGN_WIDTH, DESIGN_HEIGHT);
  gradient.addColorStop(0, bg.start);
  gradient.addColorStop(1, bg.end);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, DESIGN_WIDTH, DESIGN_HEIGHT);

  if (bg.mode === "photo" && bg.image) {
    ctx.save();
    ctx.filter = `brightness(${bg.brightness}%) contrast(${bg.contrast}%) saturate(${bg.saturation}%) blur(${bg.blur * ratio}px)`;
    drawCoverImage(ctx, bg.image, DESIGN_WIDTH, DESIGN_HEIGHT, bg.panX, bg.panY, bg.blur * 2, bg.zoom);
    ctx.restore();
  }

  if (bg.vignette) {
    const vignette = ctx.createRadialGradient(640, 360, 220, 640, 360, 735);
    vignette.addColorStop(0, "transparent");
    vignette.addColorStop(1, `rgba(0, 0, 0, ${bg.vignette / 100})`);
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, DESIGN_WIDTH, DESIGN_HEIGHT);
  }
}

function drawText(ctx: CanvasRenderingContext2D, layer: TextLayer, ratio: number) {
  const content = layer.uppercase ? layer.text.toUpperCase() : layer.text;
  const lines = content.split(/\r?\n/);
  const lineHeight = layer.size * 0.98;
  ctx.font = `900 ${layer.size}px ${THUMBNAIL_FONTS[layer.font]}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  const width = Math.max(24, ...lines.map((line) => ctx.measureText(line).width));
  const height = lines.length * lineHeight;
  const padding = layer.pill ? layer.size * 0.27 : layer.strokeWidth / 2;

  if (layer.shadow) {
    ctx.shadowColor = "#100712c9";
    ctx.shadowBlur = 12 * ratio;
    ctx.shadowOffsetY = 8 * ratio;
  }
  if (layer.pill && content.trim()) {
    ctx.fillStyle = layer.pillColor;
    ctx.beginPath();
    ctx.roundRect(-width / 2 - padding, -height / 2 - padding / 2,
      width + padding * 2, height + padding, layer.size * 0.35);
    ctx.fill();
    ctx.shadowColor = "transparent";
  }

  ctx.strokeStyle = layer.stroke;
  ctx.lineWidth = layer.strokeWidth || 1;
  if (layer.strokeWidth) {
    lines.forEach((line, index) => ctx.strokeText(line, 0, (index + 0.5) * lineHeight - height / 2));
    ctx.shadowColor = "transparent";
  }
  ctx.fillStyle = layer.color;
  lines.forEach((line, index) => ctx.fillText(line, 0, (index + 0.5) * lineHeight - height / 2));
  return { width: width + padding * 2, height: height + padding * 2 };
}

function drawSubject(ctx: CanvasRenderingContext2D, layer: SubjectLayer, ratio: number) {
  const { image, outlineWidth } = layer;
  const scale = Math.min(480 / image.naturalWidth, 540 / image.naturalHeight) * layer.scale;
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  if (layer.flip) ctx.scale(-1, 1);

  if (outlineWidth) {
    // Stamp shadows from off canvas so the outline follows the image alpha.
    const offset = DESIGN_WIDTH * 3;
    const sourceX = -width / 2 + (layer.flip ? offset : -offset);
    ctx.shadowColor = layer.outline;
    ctx.shadowOffsetX = offset * ratio;
    ctx.shadowBlur = outlineWidth * ratio * 1.8;
    ctx.drawImage(image, sourceX, -height / 2, width, height);
    ctx.shadowBlur = 0;
    for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6;
      ctx.shadowOffsetX = (offset + Math.cos(angle) * outlineWidth) * ratio;
      ctx.shadowOffsetY = Math.sin(angle) * outlineWidth * ratio;
      ctx.drawImage(image, sourceX, -height / 2, width, height);
    }
    ctx.shadowColor = "transparent";
  }

  ctx.drawImage(image, -width / 2, -height / 2, width, height);
  return { width: width + outlineWidth * 2, height: height + outlineWidth * 2 };
}

function drawSticker(ctx: CanvasRenderingContext2D, layer: StickerLayer) {
  ctx.scale(layer.scale, layer.scale);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  if (layer.sticker === "arrow") {
    ctx.strokeStyle = "#ffdb57";
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.moveTo(-88, 36);
    ctx.bezierCurveTo(-66, -38, 8, -59, 83, 4);
    ctx.moveTo(42, 3);
    ctx.lineTo(83, 4);
    ctx.lineTo(72, -35);
    ctx.stroke();
    return { width: 192, height: 88 };
  }

  if (layer.sticker === "circle") {
    ctx.strokeStyle = "#ff374b";
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.ellipse(0, 0, 83, 55, -0.12, 0, Math.PI * 2);
    ctx.stroke();
    return { width: 181, height: 128 };
  }

  ctx.font = "900 36px Arial, sans-serif";
  if (layer.sticker === "pill") {
    const width = Math.max(92, ctx.measureText(layer.text).width + 48);
    ctx.fillStyle = "#fff0c5";
    ctx.beginPath();
    ctx.roundRect(-width / 2, -35, width, 70, 35);
    ctx.fill();
    ctx.fillStyle = "#231328";
    ctx.fillText(layer.text, 0, 0);
    return { width, height: 70 };
  }

  ctx.fillStyle = "#e92f48";
  ctx.beginPath();
  ctx.moveTo(-88, -31);
  ctx.lineTo(88, -31);
  ctx.lineTo(70, 0);
  ctx.lineTo(88, 31);
  ctx.lineTo(-88, 31);
  ctx.lineTo(-70, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.fillText(layer.sticker, 0, 0);
  return { width: 176, height: 62 };
}

export function drawThumbnail(
  ctx: CanvasRenderingContext2D,
  scene: ThumbnailScene,
): LayerBounds[] {
  const ratio = ctx.canvas.width / DESIGN_WIDTH;
  ctx.save();
  ctx.scale(ratio, ratio);
  drawBackground(ctx, scene.background, ratio);

  const bounds = scene.layers.map((layer) => {
    const ribbon = layer.kind === "sticker" && ["NEW", "FREE", "$0"].includes(layer.sticker);
    const angle = layer.kind === "text" ? layer.rotation * Math.PI / 180 : ribbon ? Math.PI / 5 : 0;
    ctx.save();
    ctx.translate(layer.x, layer.y);
    ctx.rotate(angle);
    const size = layer.kind === "text" ? drawText(ctx, layer, ratio)
      : layer.kind === "subject" ? drawSubject(ctx, layer, ratio) : drawSticker(ctx, layer);
    ctx.restore();
    const scale = layer.kind === "sticker" ? layer.scale : 1;
    return { id: layer.id, x: layer.x, y: layer.y, angle, width: size.width * scale, height: size.height * scale };
  });

  ctx.restore();
  return bounds;
}

export function pickThumbnailLayer(bounds: LayerBounds[], point: Point): string | undefined {
  return bounds.findLast(({ x, y, angle, width, height }) => {
    const dx = point.x - x;
    const dy = point.y - y;
    const localX = dx * Math.cos(angle) + dy * Math.sin(angle);
    const localY = dy * Math.cos(angle) - dx * Math.sin(angle);
    return Math.abs(localX) <= width / 2 && Math.abs(localY) <= height / 2;
  })?.id;
}

export function drawThumbnailSelection(
  ctx: CanvasRenderingContext2D,
  bounds: LayerBounds[],
  id: string,
) {
  const layer = bounds.find((item) => item.id === id);
  if (!layer) return;

  const ratio = ctx.canvas.width / DESIGN_WIDTH;
  ctx.save();
  ctx.scale(ratio, ratio);
  ctx.translate(layer.x, layer.y);
  ctx.rotate(layer.angle);
  const box = [-layer.width / 2 - 5, -layer.height / 2 - 5, layer.width + 10, layer.height + 10] as const;
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#231328";
  ctx.strokeRect(...box);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#ffd374";
  ctx.setLineDash([10, 6]);
  ctx.strokeRect(...box);
  ctx.restore();
}

export async function encodeThumbnail(
  scene: ThumbnailScene,
  width: ThumbnailWidth,
  format: ThumbnailFormat,
  quality: number,
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = width * DESIGN_HEIGHT / DESIGN_WIDTH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable in this browser.");
  drawThumbnail(ctx, scene);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob?.type === format) resolve(blob);
      else reject(new Error("Could not export this thumbnail."));
    }, format, format === "image/jpeg" ? quality : undefined);
  });
}
