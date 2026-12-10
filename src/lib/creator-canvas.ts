export interface BeautifierBackground {
  id: string;
  label: string;
  stops: [string, string];
  angleDeg?: number;
}

export const BEAUTIFIER_BACKGROUNDS: BeautifierBackground[] = [
  { id: "copper-dusk", label: "Copper Dusk", stops: ["#2B1B15", "#DF8457"], angleDeg: 135 },
  { id: "espresso-matte", label: "Espresso", stops: ["#1A1614", "#2E2622"], angleDeg: 135 },
  { id: "sandstone", label: "Sandstone", stops: ["#E8DDD0", "#D1B9A2"], angleDeg: 140 },
  { id: "olive-studio", label: "Olive Mist", stops: ["#1F261C", "#5E6E4E"], angleDeg: 135 },
  { id: "terracotta-warm", label: "Clay Warm", stops: ["#B85B38", "#E6B68A"], angleDeg: 125 },
  { id: "slate-noir", label: "Noir Slate", stops: ["#14181F", "#384354"], angleDeg: 135 },
];

export type BeautifierAspect = "auto" | "16:9" | "4:5" | "1:1";
export type BeautifierWindowFrame = "none" | "macos" | "macos-light" | "minimal";
export type BeautifierBgMode = "preset" | "custom-gradient" | "image";

export interface BeautifierOptions {
  background: BeautifierBackground;
  backgroundMode?: BeautifierBgMode;
  customGradient?: { start: string; end: string; angleDeg: number };
  customBackgroundImage?: File | null;
  bgBlur?: number; // 0..24
  bgDim?: number; // 0..0.7
  shadowDepth?: number; // 0..60
  padding: number; // 24..140
  borderRadius: number; // 0..24
  windowFrame: BeautifierWindowFrame;
  aspect: BeautifierAspect;
  caption?: string;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function createAngledGradient(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  angleDeg: number,
  startColor: string,
  endColor: string
): CanvasGradient {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  const cx = width / 2;
  const cy = height / 2;
  const halfLen = Math.hypot(width, height) / 2;
  const x0 = cx - Math.cos(rad) * halfLen;
  const y0 = cy - Math.sin(rad) * halfLen;
  const x1 = cx + Math.cos(rad) * halfLen;
  const y1 = cy + Math.sin(rad) * halfLen;
  const grad = ctx.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, startColor);
  grad.addColorStop(1, endColor);
  return grad;
}

export function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  source: ImageBitmap | HTMLImageElement,
  targetW: number,
  targetH: number,
  focalX = 0.5,
  focalY = 0.5,
  bleed = 0,
  zoom = 1
) {
  const srcW = "naturalWidth" in source ? source.naturalWidth : source.width;
  const srcH = "naturalHeight" in source ? source.naturalHeight : source.height;
  const outW = targetW + bleed * 2;
  const outH = targetH + bleed * 2;
  const scale = Math.max(outW / srcW, outH / srcH) * Math.max(1, zoom);
  const drawW = srcW * scale;
  const drawH = srcH * scale;
  const dx = -bleed + (outW - drawW) * focalX;
  const dy = -bleed + (outH - drawH) * focalY;
  ctx.drawImage(source, dx, dy, drawW, drawH);
}

export async function renderBeautifiedCanvas(
  source: File | HTMLImageElement | ImageBitmap,
  options: BeautifierOptions
): Promise<{ blob: Blob; url: string; width: number; height: number }> {
  const bitmap =
    source instanceof File
      ? await createImageBitmap(source)
      : source instanceof ImageBitmap
        ? source
        : await createImageBitmap(source);

  const isMacFrame =
    options.windowFrame === "macos" || options.windowFrame === "macos-light";
  const chromeHeight = isMacFrame ? 36 : 0;
  const maxInnerW = 1400;
  const scale = bitmap.width > maxInnerW ? maxInnerW / bitmap.width : 1;
  const imgW = Math.round(bitmap.width * scale);
  const imgH = Math.round(bitmap.height * scale);

  const cardW = imgW;
  const cardH = imgH + chromeHeight;
  const pad = options.padding;

  let canvasW = cardW + pad * 2;
  let canvasH = cardH + pad * 2;

  if (options.aspect !== "auto") {
    const targetRatio =
      options.aspect === "16:9"
        ? 16 / 9
        : options.aspect === "4:5"
          ? 4 / 5
          : 1;
    const currentRatio = canvasW / canvasH;
    if (currentRatio < targetRatio) {
      canvasW = Math.round(canvasH * targetRatio);
    } else {
      canvasH = Math.round(canvasW / targetRatio);
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    if (source instanceof File) bitmap.close();
    throw new Error("Canvas 2D context unavailable.");
  }

  const bgMode = options.backgroundMode ?? "preset";

  // 1. Background layer (preset gradient, custom gradient, or uploaded image)
  if (bgMode === "image" && options.customBackgroundImage) {
    const bgBitmap = await createImageBitmap(options.customBackgroundImage);
    ctx.save();
    const blurPx = options.bgBlur ?? 0;
    if (blurPx > 0) {
      ctx.filter = `blur(${blurPx}px)`;
    }
    drawCoverImage(ctx, bgBitmap, canvasW, canvasH, 0.5, 0.5, blurPx * 2);
    ctx.restore();
    bgBitmap.close();

    const dim = options.bgDim ?? 0;
    if (dim > 0) {
      ctx.fillStyle = `rgba(10, 9, 8, ${dim})`;
      ctx.fillRect(0, 0, canvasW, canvasH);
    }
  } else if (bgMode === "custom-gradient" && options.customGradient) {
    ctx.fillStyle = createAngledGradient(
      ctx,
      canvasW,
      canvasH,
      options.customGradient.angleDeg,
      options.customGradient.start,
      options.customGradient.end
    );
    ctx.fillRect(0, 0, canvasW, canvasH);
  } else {
    ctx.fillStyle = createAngledGradient(
      ctx,
      canvasW,
      canvasH,
      options.background.angleDeg ?? 135,
      options.background.stops[0],
      options.background.stops[1]
    );
    ctx.fillRect(0, 0, canvasW, canvasH);
  }

  const cardX = Math.round((canvasW - cardW) / 2);
  const cardY = Math.round((canvasH - cardH) / 2);

  // 2. Soft drop shadow beneath screenshot card
  const shadowDepth = options.shadowDepth ?? 28;
  if (shadowDepth > 0) {
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
    ctx.shadowBlur = shadowDepth * 1.6;
    ctx.shadowOffsetY = Math.round(shadowDepth * 0.45);
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, options.borderRadius);
    ctx.fillStyle = "rgba(0, 0, 0, 1)";
    ctx.fill();
    ctx.restore();
  }

  // 3. Clipped screenshot card + optional macOS chrome
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, options.borderRadius);
  ctx.clip();

  if (isMacFrame) {
    const isLight = options.windowFrame === "macos-light";
    ctx.fillStyle = isLight ? "#EFECE8" : "#1B1816";
    ctx.fillRect(cardX, cardY, cardW, chromeHeight);
    const dotColors = ["#E06C5A", "#E2B25C", "#78A86C"];
    dotColors.forEach((col, i) => {
      ctx.beginPath();
      ctx.fillStyle = col;
      ctx.arc(cardX + 18 + i * 18, cardY + chromeHeight / 2, 5.5, 0, Math.PI * 2);
      ctx.fill();
    });
    if (options.caption) {
      ctx.fillStyle = isLight
        ? "rgba(21, 18, 16, 0.65)"
        : "rgba(244, 239, 234, 0.55)";
      ctx.font = "500 12px ui-monospace, SFMono-Regular, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(
        options.caption,
        cardX + cardW / 2,
        cardY + chromeHeight / 2
      );
    }
  }

  ctx.drawImage(bitmap, cardX, cardY + chromeHeight, imgW, imgH);
  ctx.restore();

  // 4. Crisp 1px hairline border around frame
  if (options.windowFrame !== "none") {
    ctx.save();
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, options.borderRadius);
    ctx.strokeStyle =
      options.windowFrame === "macos-light"
        ? "rgba(17, 15, 14, 0.16)"
        : "rgba(255, 244, 232, 0.22)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  if (source instanceof File) {
    bitmap.close();
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Export failed"))),
      "image/png"
    );
  });

  return {
    blob,
    url: URL.createObjectURL(blob),
    width: canvasW,
    height: canvasH,
  };
}

export interface SocialPreset {
  id: string;
  platform: string;
  label: string;
  width: number;
  height: number;
  ratio: string;
}

export const SOCIAL_PRESETS: SocialPreset[] = [
  { id: "yt-thumb", platform: "YouTube", label: "Thumbnail", width: 1280, height: 720, ratio: "16:9" },
  { id: "ig-portrait", platform: "Instagram", label: "Feed Post", width: 1080, height: 1350, ratio: "4:5" },
  { id: "reels-shorts", platform: "Reels / Shorts", label: "Vertical", width: 1080, height: 1920, ratio: "9:16" },
  { id: "x-og", platform: "X / OG Card", label: "Link Preview", width: 1200, height: 630, ratio: "1.91:1" },
  { id: "square", platform: "Square", label: "Carousel / Avatar", width: 1080, height: 1080, ratio: "1:1" },
  { id: "li-banner", platform: "LinkedIn", label: "Cover Banner", width: 1584, height: 396, ratio: "4:1" },
];

export type SocialBackdropMode = "solid" | "blur-self" | "image";
export type SocialOutputFormat = "image/png" | "image/jpeg" | "image/webp";

export interface SocialResizeOptions {
  width: number;
  height: number;
  mode: "cover" | "contain";
  focalX?: number; // 0..1
  focalY?: number; // 0..1
  zoom?: number; // 1..3
  backdropMode?: SocialBackdropMode;
  bgFill?: string;
  customBackdropFile?: File | null;
  backdropBlur?: number; // 0..32
  outputFormat?: SocialOutputFormat;
}

export async function renderSocialResize(
  file: File,
  options: SocialResizeOptions
): Promise<{ blob: Blob; url: string; width: number; height: number }> {
  const bitmap = await createImageBitmap(file);
  const targetW = Math.max(64, Math.round(options.width));
  const targetH = Math.max(64, Math.round(options.height));

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw new Error("Canvas 2D context unavailable.");
  }

  const backdropMode = options.backdropMode ?? "solid";
  const blurPx = options.backdropBlur ?? 18;

  // Backdrop fill (especially visible in contain mode)
  if (options.mode === "contain" && backdropMode === "blur-self") {
    ctx.save();
    ctx.filter = `blur(${blurPx}px)`;
    drawCoverImage(ctx, bitmap, targetW, targetH, 0.5, 0.5, blurPx * 2);
    ctx.restore();
    ctx.fillStyle = "rgba(10, 9, 8, 0.25)";
    ctx.fillRect(0, 0, targetW, targetH);
  } else if (
    options.mode === "contain" &&
    backdropMode === "image" &&
    options.customBackdropFile
  ) {
    const bgBitmap = await createImageBitmap(options.customBackdropFile);
    ctx.save();
    if (blurPx > 0) ctx.filter = `blur(${blurPx}px)`;
    drawCoverImage(ctx, bgBitmap, targetW, targetH, 0.5, 0.5, blurPx * 2);
    ctx.restore();
    bgBitmap.close();
  } else {
    ctx.fillStyle = options.bgFill ?? "#110F0E";
    ctx.fillRect(0, 0, targetW, targetH);
  }

  if (options.mode === "cover") {
    drawCoverImage(
      ctx,
      bitmap,
      targetW,
      targetH,
      options.focalX ?? 0.5,
      options.focalY ?? 0.5,
      0,
      options.zoom ?? 1
    );
  } else {
    const scale = Math.min(targetW / bitmap.width, targetH / bitmap.height);
    const drawW = bitmap.width * scale;
    const drawH = bitmap.height * scale;
    const dx = (targetW - drawW) / 2;
    const dy = (targetH - drawH) / 2;
    ctx.drawImage(bitmap, dx, dy, drawW, drawH);
  }

  bitmap.close();

  const mime = options.outputFormat ?? "image/png";
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Failed to export resized image."))),
      mime,
      mime === "image/png" ? undefined : 0.92
    );
  });

  return {
    blob,
    url: URL.createObjectURL(blob),
    width: targetW,
    height: targetH,
  };
}

export type WatermarkPosition =
  | "bottom-right"
  | "bottom-left"
  | "top-right"
  | "top-left"
  | "center"
  | "tile";

export type WatermarkFontStyle = "sans" | "mono" | "serif";

export interface WatermarkOptions {
  mode?: "text" | "logo";
  text: string;
  logoFile?: File | null;
  logoScale?: number; // 0.08..0.5
  opacity: number; // 0.1..0.95
  fontSize: number; // 14..72
  fontStyle?: WatermarkFontStyle;
  color: string;
  position: WatermarkPosition;
  rotationDeg?: number; // -45..45
  margin?: number; // 12..96
}

export async function renderWatermarkedImage(
  file: File,
  options: WatermarkOptions
): Promise<{ blob: Blob; url: string; width: number; height: number }> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw new Error("Canvas 2D context unavailable.");
  }

  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();

  const mode = options.mode ?? "text";
  const margin = options.margin ?? 28;
  const rotRad = ((options.rotationDeg ?? 0) * Math.PI) / 180;

  if (mode === "logo" && options.logoFile) {
    const logo = await createImageBitmap(options.logoFile);
    const scaleFactor = options.logoScale ?? 0.2;
    const drawW = Math.max(32, Math.round(canvas.width * scaleFactor));
    const drawH = Math.round((logo.height / Math.max(1, logo.width)) * drawW);

    ctx.save();
    ctx.globalAlpha = options.opacity;

    if (options.position === "tile") {
      const stepX = Math.max(drawW * 1.8, 180);
      const stepY = Math.max(drawH * 2.2, 140);
      for (let y = -canvas.height * 0.2; y < canvas.height * 1.2; y += stepY) {
        for (let x = -canvas.width * 0.2; x < canvas.width * 1.2; x += stepX) {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(rotRad || -Math.PI / 7);
          ctx.drawImage(logo, -drawW / 2, -drawH / 2, drawW, drawH);
          ctx.restore();
        }
      }
    } else {
      let cx = canvas.width - margin - drawW / 2;
      let cy = canvas.height - margin - drawH / 2;
      if (options.position === "bottom-left") {
        cx = margin + drawW / 2;
        cy = canvas.height - margin - drawH / 2;
      } else if (options.position === "top-left") {
        cx = margin + drawW / 2;
        cy = margin + drawH / 2;
      } else if (options.position === "top-right") {
        cx = canvas.width - margin - drawW / 2;
        cy = margin + drawH / 2;
      } else if (options.position === "center") {
        cx = canvas.width / 2;
        cy = canvas.height / 2;
      }
      ctx.translate(cx, cy);
      ctx.rotate(rotRad);
      ctx.drawImage(logo, -drawW / 2, -drawH / 2, drawW, drawH);
    }

    ctx.restore();
    logo.close();
  } else {
    const text = options.text.trim();
    if (text) {
      const fontFamily =
        options.fontStyle === "mono"
          ? "ui-monospace, SFMono-Regular, Menlo, monospace"
          : options.fontStyle === "serif"
            ? "Georgia, 'Times New Roman', serif"
            : "Inter, -apple-system, BlinkMacSystemFont, sans-serif";

      ctx.save();
      ctx.globalAlpha = options.opacity;
      ctx.fillStyle = options.color;
      ctx.font = `600 ${options.fontSize}px ${fontFamily}`;

      if (options.position === "tile") {
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const stepX = Math.max(220, options.fontSize * text.length * 0.85);
        const stepY = Math.max(140, options.fontSize * 3.8);
        const tileAngle = rotRad !== 0 ? rotRad : -Math.PI / 7;
        for (let y = -canvas.height; y < canvas.height * 2; y += stepY) {
          for (let x = -canvas.width; x < canvas.width * 2; x += stepX) {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(tileAngle);
            ctx.fillText(text, 0, 0);
            ctx.restore();
          }
        }
      } else {
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const textW = ctx.measureText(text).width;
        let cx = canvas.width - margin - textW / 2;
        let cy = canvas.height - margin - options.fontSize / 2;

        if (options.position === "bottom-left") {
          cx = margin + textW / 2;
          cy = canvas.height - margin - options.fontSize / 2;
        } else if (options.position === "top-left") {
          cx = margin + textW / 2;
          cy = margin + options.fontSize / 2;
        } else if (options.position === "top-right") {
          cx = canvas.width - margin - textW / 2;
          cy = margin + options.fontSize / 2;
        } else if (options.position === "center") {
          cx = canvas.width / 2;
          cy = canvas.height / 2;
        }

        ctx.translate(cx, cy);
        ctx.rotate(rotRad);
        ctx.fillText(text, 0, 0);
      }
      ctx.restore();
    }
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Watermark export failed."))),
      "image/png"
    );
  });

  return {
    blob,
    url: URL.createObjectURL(blob),
    width: canvas.width,
    height: canvas.height,
  };
}
