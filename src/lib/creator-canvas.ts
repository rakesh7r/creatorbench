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

export interface BeautifierOptions {
  background: BeautifierBackground;
  padding: number; // 24..140
  borderRadius: number; // 0..24
  windowFrame: "none" | "macos" | "minimal";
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

  const chromeHeight = options.windowFrame === "macos" ? 36 : 0;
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

  // Gradient background
  const grad = ctx.createLinearGradient(0, 0, canvasW, canvasH);
  grad.addColorStop(0, options.background.stops[0]);
  grad.addColorStop(1, options.background.stops[1]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvasW, canvasH);

  const cardX = Math.round((canvasW - cardW) / 2);
  const cardY = Math.round((canvasH - cardH) / 2);

  // Subtle architectural border behind card
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, options.borderRadius);
  ctx.clip();

  if (options.windowFrame === "macos") {
    ctx.fillStyle = "#1B1816";
    ctx.fillRect(cardX, cardY, cardW, chromeHeight);
    const dotColors = ["#E06C5A", "#E2B25C", "#78A86C"];
    dotColors.forEach((col, i) => {
      ctx.beginPath();
      ctx.fillStyle = col;
      ctx.arc(cardX + 18 + i * 18, cardY + chromeHeight / 2, 5.5, 0, Math.PI * 2);
      ctx.fill();
    });
    if (options.caption) {
      ctx.fillStyle = "rgba(244, 239, 234, 0.55)";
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

  // Crisp 1px hairline border around frame
  if (options.windowFrame !== "none") {
    ctx.save();
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, options.borderRadius);
    ctx.strokeStyle = "rgba(255, 244, 232, 0.22)";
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

export async function renderSocialResize(
  file: File,
  preset: SocialPreset,
  mode: "cover" | "contain",
  bgFill: string
): Promise<{ blob: Blob; url: string; width: number; height: number }> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = preset.width;
  canvas.height = preset.height;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw new Error("Canvas 2D context unavailable.");
  }

  ctx.fillStyle = bgFill;
  ctx.fillRect(0, 0, preset.width, preset.height);

  const scale =
    mode === "cover"
      ? Math.max(preset.width / bitmap.width, preset.height / bitmap.height)
      : Math.min(preset.width / bitmap.width, preset.height / bitmap.height);

  const drawW = bitmap.width * scale;
  const drawH = bitmap.height * scale;
  const dx = (preset.width - drawW) / 2;
  const dy = (preset.height - drawH) / 2;

  ctx.drawImage(bitmap, dx, dy, drawW, drawH);
  bitmap.close();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Failed to export resized image."))),
      "image/png"
    );
  });

  return {
    blob,
    url: URL.createObjectURL(blob),
    width: preset.width,
    height: preset.height,
  };
}

export type WatermarkPosition = "bottom-right" | "bottom-left" | "center" | "tile";

export interface WatermarkOptions {
  text: string;
  opacity: number; // 0.1..0.9
  fontSize: number; // 14..72
  color: string;
  position: WatermarkPosition;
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

  const text = options.text.trim();
  if (text) {
    ctx.save();
    ctx.globalAlpha = options.opacity;
    ctx.fillStyle = options.color;
    ctx.font = `600 ${options.fontSize}px Inter, -apple-system, sans-serif`;

    if (options.position === "tile") {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const stepX = Math.max(220, options.fontSize * text.length * 0.85);
      const stepY = Math.max(140, options.fontSize * 3.8);
      for (let y = -canvas.height; y < canvas.height * 2; y += stepY) {
        for (let x = -canvas.width; x < canvas.width * 2; x += stepX) {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(-Math.PI / 7);
          ctx.fillText(text, 0, 0);
          ctx.restore();
        }
      }
    } else if (options.position === "center") {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, canvas.width / 2, canvas.height / 2);
    } else if (options.position === "bottom-left") {
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      ctx.fillText(text, 28, canvas.height - 24);
    } else {
      ctx.textAlign = "right";
      ctx.textBaseline = "bottom";
      ctx.fillText(text, canvas.width - 28, canvas.height - 24);
    }
    ctx.restore();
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
