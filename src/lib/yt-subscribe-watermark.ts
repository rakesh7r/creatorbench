export const WATERMARK_WIDTH = 150;
export const WATERMARK_HEIGHT = 150;
export const WATERMARK_MAX_BYTES = 1_000_000;
export const WATERMARK_MIME = "image/png";
export const WATERMARK_MAX_PADDING = 50;
export const WATERMARK_CORNERS = [
  { name: "Dark scene", color: "#141923" },
  { name: "Bright scene", color: "#f4e8d4" },
] as const;

export type WatermarkPreset = "subscribe" | "minimal" | "monogram" | "logo";
export type WatermarkDesign = {
  preset: WatermarkPreset;
  label: string;
  accent: string;
  opacity: number;
  padding: number;
  radius: number;
  border: boolean;
  shadow: boolean;
};

export const WATERMARK_PRESETS: readonly { id: WatermarkPreset; name: string; design: WatermarkDesign }[] = [
  {
    id: "subscribe",
    name: "YouTube Red Subscribe Pill",
    design: { preset: "subscribe", label: "SUBSCRIBE", accent: "#ff0000", opacity: 1, padding: 8, radius: 24, border: false, shadow: false },
  },
  {
    id: "minimal",
    name: "Minimal Play + Sub",
    design: { preset: "minimal", label: "SUB", accent: "#ffffff", opacity: 1, padding: 12, radius: 12, border: false, shadow: false },
  },
  {
    id: "monogram",
    name: "Channel Monogram Badge",
    design: { preset: "monogram", label: "LK", accent: "#854931", opacity: 1, padding: 12, radius: 63, border: true, shadow: false },
  },
  {
    id: "logo",
    name: "Uploaded Logo with Ring/Shadow",
    design: { preset: "logo", label: "", accent: "#ffffff", opacity: 1, padding: 14, radius: 61, border: true, shadow: true },
  },
];

function clamp(value: number, min: number, max: number, fallback: number) {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

export function clampWatermarkPadding(value: number) {
  return Math.round(clamp(value, 0, WATERMARK_MAX_PADDING, 8));
}

function rgb(hex: string) {
  if (!/^#[\da-f]{6}$/i.test(hex)) throw new Error("Use a six-digit hex color.");
  return [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16));
}

function luminance(channels: number[]) {
  const linear = channels.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

function contrastOnBackground(foreground: number[], background: number[], backgroundLuminance: number, opacity: number) {
  const composited = foreground.map((value, index) => value * opacity + background[index] * (1 - opacity));
  const visible = luminance(composited);
  return (Math.max(visible, backgroundLuminance) + 0.05) / (Math.min(visible, backgroundLuminance) + 0.05);
}

/** Contrast of a foreground composited at the selected opacity over a solid corner. */
export function watermarkContrastRatio(foreground: string, background: string, opacity = 1) {
  const back = rgb(background);
  return contrastOnBackground(rgb(foreground), back, luminance(back), clamp(opacity, 0, 1, 1));
}

export function renderWatermark(canvas: HTMLCanvasElement, design: WatermarkDesign, logo?: HTMLImageElement | null) {
  canvas.width = WATERMARK_WIDTH;
  canvas.height = WATERMARK_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable in this browser.");
  rgb(design.accent);
  if (design.preset === "logo" && (!logo || !logo.naturalWidth || !logo.naturalHeight)) {
    throw new Error("Open a channel logo before exporting this preset.");
  }
  const padding = clampWatermarkPadding(design.padding);
  // Reserve room for the ring and shadow so neither gets cut off at the PNG edge.
  const inset = Math.max(padding, design.shadow ? 10 : 2);
  const size = WATERMARK_WIDTH - inset * 2;
  const center = WATERMARK_WIDTH / 2;
  const pill = design.preset === "subscribe";
  const height = pill ? Math.min(size, 48) : size;
  const y = (WATERMARK_HEIGHT - height) / 2;
  const radius = clamp(design.radius, 0, Math.min(size, height) / 2, 12);
  ctx.save();
  ctx.fillStyle = design.accent;
  ctx.strokeStyle = design.preset === "logo" ? design.accent : "#ffffff";
  ctx.lineWidth = 3;
  if (design.shadow) {
    ctx.shadowColor = "rgba(0,0,0,0.5)";
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;
  }
  ctx.beginPath();
  ctx.roundRect(inset, y, size, height, radius);
  if (design.preset === "logo" && logo) {
    const guard = design.border ? radius * (1 - Math.SQRT1_2) + 4 : 0;
    const innerSize = size - 2 * guard;
    const scale = Math.min(innerSize / logo.naturalWidth, innerSize / logo.naturalHeight);
    const width = logo.naturalWidth * scale;
    const logoHeight = logo.naturalHeight * scale;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(logo, center - width / 2, center - logoHeight / 2, width, logoHeight);
  } else if (design.preset !== "minimal") {
    ctx.fill();
  }
  ctx.shadowColor = "transparent";
  if (design.border) ctx.stroke();
  const labelColor = watermarkContrastRatio("#ffffff", design.accent) >= 4.5 ? "#ffffff" : "#000000";
  ctx.fillStyle = design.preset === "minimal" ? design.accent : labelColor;
  if (design.preset === "minimal") {
    ctx.beginPath();
    ctx.moveTo(center - size * 0.18, center - size * 0.32);
    ctx.lineTo(center + size * 0.23, center - size * 0.1);
    ctx.lineTo(center - size * 0.18, center + size * 0.12);
    ctx.closePath();
    ctx.fill();
  }
  if (design.preset !== "logo") {
    const label = Array.from(design.label.trim()).slice(0, design.preset === "monogram" ? 3 : 24).join("");
    let fontSize = design.preset === "monogram" ? size * 0.42 : pill ? 17 : size * 0.2;
    ctx.font = `800 ${fontSize}px Arial, sans-serif`;
    const maxWidth = Math.max(1, size - 12);
    const labelWidth = ctx.measureText(label).width;
    if (labelWidth > maxWidth) {
      fontSize *= maxWidth / labelWidth;
      ctx.font = `800 ${fontSize}px Arial, sans-serif`;
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, center, design.preset === "minimal" ? center + size * 0.32 : center + 1);
  }

  const opacity = clamp(design.opacity, 0, 1, 1);
  if (opacity < 1) {
    ctx.globalCompositeOperation = "destination-in";
    ctx.globalAlpha = opacity;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, WATERMARK_WIDTH, WATERMARK_HEIGHT);
  }
  ctx.restore();
  return ctx;
}

export function measureWatermarkContrast({ data }: ImageData, background: string) {
  const back = rgb(background);
  const backgroundLuminance = luminance(back);
  const ratios: number[] = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    ratios.push(contrastOnBackground([data[i], data[i + 1], data[i + 2]], back, backgroundLuminance, data[i + 3] / 255));
  }
  ratios.sort((a, b) => a - b);
  if (ratios.length === 0) return null;
  const middle = Math.floor(ratios.length / 2);
  return ratios.length % 2 === 0 ? (ratios[middle - 1] + ratios[middle]) / 2 : ratios[middle];
}

export async function encodeWatermarkPng(canvas: HTMLCanvasElement): Promise<Blob> {
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
    (result) => result ? resolve(result) : reject(new Error("PNG encoding failed. Try another logo.")), WATERMARK_MIME,
  ));
  if (blob.size >= WATERMARK_MAX_BYTES) throw new Error("The PNG must be smaller than 1 MB. Try a simpler logo.");
  return blob;
}

export async function loadWatermarkLogo(file: File): Promise<HTMLImageElement> {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) && !/\.(png|jpe?g|webp)$/i.test(file.name)) {
    throw new Error("Choose a PNG, JPG, or WebP logo.");
  }
  if (file.size > 20_000_000) throw new Error("Choose a logo smaller than 20 MB.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } catch {
    throw new Error("The logo could not be opened. Try another image.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
