import { drawCoverImage } from "@/lib/creator-canvas";

export const COMPARISON_RATIOS = {
  "16:9": [16, 9],
  "4:5": [4, 5],
  "1:1": [1, 1],
  "9:16": [9, 16],
} as const;

export type ComparisonAspect = keyof typeof COMPARISON_RATIOS;
export type ComparisonLayout = "horizontal" | "vertical" | "diagonal" | "cards";
export type ImageSide = "before" | "after";
export type Corner = "top-left" | "top-right" | "bottom-left" | "bottom-right";

export interface ComparisonBadge {
  text: string;
  color: string;
  corner: Corner;
  visible: boolean;
}

export interface ComparisonSettings {
  layout: ComparisonLayout;
  aspect: ComparisonAspect;
  split: number;
  padding: number;
  gap: number;
  radius: number;
  title: string;
  backdrop: "solid" | "gradient";
  startColor: string;
  endColor: string;
  dividerWidth: number;
  dividerColor: string;
  handle: "arrows" | "dot" | "none";
  badges: Record<ImageSide, ComparisonBadge>;
}

export type ComparisonImages = Record<ImageSide, HTMLImageElement>;

export function comparisonSize(aspect: ComparisonAspect, longEdge: number) {
  const [w, h] = COMPARISON_RATIOS[aspect];
  const scale = longEdge / Math.max(w, h);
  return { width: Math.round(w * scale), height: Math.round(h * scale) };
}

export function comparisonFrame(width: number, height: number, settings: ComparisonSettings) {
  const unit = Math.min(width, height) / 600;
  const padding = settings.padding * unit;
  const header = settings.title.trim() ? 66 * unit : 0;
  return {
    unit,
    x: padding,
    y: padding + header,
    w: width - 2 * padding,
    h: height - 2 * padding - header,
  };
}

function contrastingInk(hex: string) {
  const channels = [1, 3, 5].map((offset) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const luminance = channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  return luminance > 0.179 ? "#100d0b" : "#ffffff";
}

function drawBadge(
  ctx: CanvasRenderingContext2D,
  badge: ComparisonBadge,
  x: number,
  y: number,
  w: number,
  h: number,
  unit: number,
) {
  const margin = 16 * unit;
  const inset = 14 * unit;
  const height = 36 * unit;
  const textLimit = w - 2 * (margin + inset);
  const text = badge.text.trim();
  if (!badge.visible || !text || textLimit < 20 * unit || h < height + 2 * margin) return;

  ctx.font = `700 ${20 * unit}px system-ui, sans-serif`;
  const width = Math.min(ctx.measureText(text).width, textLimit) + 2 * inset;
  const left = x + (badge.corner.endsWith("right") ? w - width - margin : margin);
  const top = y + (badge.corner.startsWith("bottom") ? h - height - margin : margin);

  ctx.beginPath();
  ctx.roundRect(left, top, width, height, height / 2);
  ctx.fillStyle = badge.color;
  ctx.fill();
  ctx.fillStyle = contrastingInk(badge.color);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, left + width / 2, top + height / 2, textLimit);
}

export function drawComparison(
  canvas: HTMLCanvasElement,
  images: ComparisonImages,
  settings: ComparisonSettings,
  split = settings.split,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas rendering is unavailable.");
  const { width, height } = canvas;
  const { unit, x, y, w, h } = comparisonFrame(width, height, settings);
  const backdrop = ctx.createLinearGradient(0, 0, width, height);
  backdrop.addColorStop(0, settings.startColor);
  backdrop.addColorStop(1, settings.endColor);
  ctx.fillStyle = settings.backdrop === "gradient" ? backdrop : settings.startColor;
  ctx.fillRect(0, 0, width, height);

  const title = settings.title.trim();
  if (title) {
    ctx.save();
    ctx.font = `700 ${34 * unit}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = contrastingInk(settings.startColor);
    ctx.fillText(title, width / 2, y - 33 * unit, w - 32 * unit);
    ctx.restore();
  }

  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();

  if (settings.layout === "cards") {
    const gap = settings.gap * unit;
    const cardWidth = (w - gap) / 2;
    for (const side of ["before", "after"] as const) {
      ctx.save();
      if (side === "after") ctx.translate(cardWidth + gap, 0);
      ctx.beginPath();
      ctx.roundRect(0, 0, cardWidth, h, settings.radius * unit);
      ctx.clip();
      drawCoverImage(ctx, images[side], cardWidth, h);
      drawBadge(ctx, settings.badges[side], 0, 0, cardWidth, h, unit);
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  const vertical = settings.layout === "vertical";
  const slant = settings.layout === "diagonal" ? w * 0.19 : 0;
  const center = split * (w + 2 * slant) - slant;
  const lineStart = vertical ? [0, h * split] : [center + slant, 0];
  const lineEnd = vertical ? [w, h * split] : [center - slant, h];

  for (const side of ["before", "after"] as const) {
    if ((side === "before" && split === 0) || (side === "after" && split === 1)) continue;

    ctx.save();
    if (split > 0 && split < 1) {
      ctx.beginPath();
      ctx.moveTo(lineStart[0], lineStart[1]);
      ctx.lineTo(lineEnd[0], lineEnd[1]);
      if (vertical) {
        const edge = side === "before" ? 0 : h;
        ctx.lineTo(w, edge);
        ctx.lineTo(0, edge);
      } else {
        const edge = side === "before" ? 0 : w;
        ctx.lineTo(edge, h);
        ctx.lineTo(edge, 0);
      }
      ctx.closePath();
      ctx.clip();
    }
    drawCoverImage(ctx, images[side], w, h);
    const badge = settings.badges[side];
    if (split === 0 || split === 1) {
      drawBadge(ctx, badge, 0, 0, w, h, unit);
    } else if (vertical) {
      const edge = h * split;
      if (side === "before") drawBadge(ctx, badge, 0, 0, w, edge, unit);
      else drawBadge(ctx, badge, 0, edge, w, h - edge, unit);
    } else {
      // Use the narrow edge of the slant across the badge's corner.
      const badgeTop = badge.corner.startsWith("bottom") ? h - 52 * unit : 16 * unit;
      const badgeY = side === "before" ? badgeTop + 36 * unit : badgeTop;
      const edge = Math.max(0, Math.min(w, center + slant * (1 - 2 * badgeY / h)));
      if (side === "before") drawBadge(ctx, badge, 0, 0, edge, h, unit);
      else drawBadge(ctx, badge, edge, 0, w - edge, h, unit);
    }
    ctx.restore();
  }

  if (split > 0 && split < 1) {
    if (settings.dividerWidth > 0) {
      ctx.beginPath();
      ctx.moveTo(lineStart[0], lineStart[1]);
      ctx.lineTo(lineEnd[0], lineEnd[1]);
      ctx.strokeStyle = settings.dividerColor;
      ctx.lineWidth = settings.dividerWidth * unit;
      ctx.stroke();
    }

    if (settings.handle !== "none") {
      ctx.translate((lineStart[0] + lineEnd[0]) / 2, (lineStart[1] + lineEnd[1]) / 2);
      if (vertical) ctx.rotate(Math.PI / 2);
      const arrows = settings.handle === "arrows";
      ctx.beginPath();
      ctx.arc(0, 0, (arrows ? 19 : 7) * unit, 0, Math.PI * 2);
      ctx.fillStyle = settings.dividerColor;
      ctx.fill();
      if (arrows) {
        ctx.scale(unit, unit);
        ctx.beginPath();
        ctx.moveTo(-6, -5);
        ctx.lineTo(-11, 0);
        ctx.lineTo(-6, 5);
        ctx.moveTo(6, -5);
        ctx.lineTo(11, 0);
        ctx.lineTo(6, 5);
        ctx.strokeStyle = contrastingInk(settings.dividerColor);
        ctx.lineWidth = 2;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

export function comparisonCanvas(aspect: ComparisonAspect, longEdge: number) {
  const canvas = document.createElement("canvas");
  Object.assign(canvas, comparisonSize(aspect, longEdge));
  return canvas;
}

export function revealMimeType() {
  if (typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream) return;
  return ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"]
    .find((type) => MediaRecorder.isTypeSupported(type));
}

export async function recordReveal(
  images: ComparisonImages,
  settings: ComparisonSettings,
  seconds: number,
  signal: AbortSignal,
) {
  const mimeType = revealMimeType();
  if (!mimeType) throw new Error("This browser cannot record WebM video.");
  if (document.hidden) throw new Error("Keep this tab visible while recording.");
  signal.throwIfAborted();

  const canvas = comparisonCanvas(settings.aspect, 1920);
  const videoSettings = settings.layout === "cards" ? { ...settings, layout: "horizontal" as const } : settings;
  drawComparison(canvas, images, videoSettings, 1);
  const stream = canvas.captureStream(30);

  let animation = 0;
  let removeListeners = () => {};

  try {
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 8_000_000 });
    return await new Promise<Blob>((resolve, reject) => {
      const chunks: Blob[] = [];
      const cancel = () => reject(signal.reason);
      const checkVisibility = () => {
        if (document.hidden) reject(new Error("Recording paused because this tab was hidden. Try exporting again."));
      };
      signal.addEventListener("abort", cancel, { once: true });
      document.addEventListener("visibilitychange", checkVisibility);
      removeListeners = () => {
        signal.removeEventListener("abort", cancel);
        document.removeEventListener("visibilitychange", checkVisibility);
        if (recorder.state !== "inactive") recorder.stop();
      };

      recorder.ondataavailable = ({ data }) => {
        if (data.size) chunks.push(data);
      };
      recorder.onerror = () => reject(new Error("The browser could not record the reveal."));
      recorder.onstop = () => {
        if (chunks.length) resolve(new Blob(chunks, { type: "video/webm" }));
        else reject(new Error("The browser returned an empty recording."));
      };

      recorder.start();
      const start = performance.now();
      const duration = seconds * 1000;
      const render = (now: number) => {
        const elapsed = now - start;
        const progress = Math.max(0, Math.min(elapsed / (duration - 50), 1));
        const split = (1 + Math.cos(progress * 2 * Math.PI)) / 2;
        try {
          drawComparison(canvas, images, videoSettings, split);
          if (elapsed >= duration) recorder.stop();
          else animation = requestAnimationFrame(render);
        } catch (error) {
          reject(error);
        }
      };
      animation = requestAnimationFrame(render);
    });
  } finally {
    cancelAnimationFrame(animation);
    try {
      removeListeners();
    } finally {
      stream.getTracks().forEach((track) => track.stop());
    }
  }
}
