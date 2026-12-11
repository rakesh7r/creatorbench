import { drawCoverImage } from "@/lib/creator-canvas";

export type DeviceType =
  | "iphone-16-pro"
  | "macbook-pro"
  | "ipad-pro"
  | "browser";

export type DeviceFinish =
  | "titanium-black"
  | "natural-silver"
  | "warm-gold";

export type MockupAspect = "16:9" | "4:5" | "1:1" | "9:16";

export type MockupBgMode =
  | "transparent"
  | "preset"
  | "custom-gradient"
  | "image";

export type MockupTextTone = "auto" | "light" | "dark";
export type ScreenFitMode = "cover" | "contain";

export interface MockupPreset {
  id: string;
  label: string;
  stops: [string, string];
  angleDeg: number;
  glow: string;
}

export const MOCKUP_PRESETS: MockupPreset[] = [
  {
    id: "copper-dusk",
    label: "Copper Dusk",
    stops: ["#1D1512", "#D97A4E"],
    angleDeg: 135,
    glow: "rgba(255, 198, 152, 0.2)",
  },
  {
    id: "obsidian-studio",
    label: "Obsidian",
    stops: ["#121110", "#2A2522"],
    angleDeg: 140,
    glow: "rgba(223, 132, 87, 0.14)",
  },
  {
    id: "sandstone-soft",
    label: "Sandstone",
    stops: ["#EFE6DA", "#CEB79E"],
    angleDeg: 135,
    glow: "rgba(255, 250, 242, 0.45)",
  },
  {
    id: "olive-studio",
    label: "Olive Mist",
    stops: ["#1B2219", "#5B6D4D"],
    angleDeg: 135,
    glow: "rgba(196, 224, 172, 0.16)",
  },
  {
    id: "twilight-slate",
    label: "Twilight",
    stops: ["#111722", "#3A4D6B"],
    angleDeg: 130,
    glow: "rgba(155, 192, 245, 0.18)",
  },
  {
    id: "terracotta-glow",
    label: "Clay Glow",
    stops: ["#A84E30", "#E7BC91"],
    angleDeg: 125,
    glow: "rgba(255, 232, 206, 0.25)",
  },
];

export interface DeviceFinishPalette {
  id: DeviceFinish;
  label: string;
  swatch: string;
  frameStops: [string, string, string];
  edgeHighlight: string;
  edgeDark: string;
  deckStops: [string, string, string];
  browserChromeBg: string;
  browserPillBg: string;
  browserText: string;
  browserDivider: string;
}

export const DEVICE_FINISHES: Record<DeviceFinish, DeviceFinishPalette> = {
  "titanium-black": {
    id: "titanium-black",
    label: "Titanium Black",
    swatch: "#262524",
    frameStops: ["#3B3937", "#1B1A19", "#343230"],
    edgeHighlight: "rgba(255, 248, 240, 0.24)",
    edgeDark: "rgba(0, 0, 0, 0.72)",
    deckStops: ["#272524", "#3E3C39", "#22201F"],
    browserChromeBg: "#1A1816",
    browserPillBg: "#272421",
    browserText: "rgba(244, 239, 234, 0.72)",
    browserDivider: "rgba(255, 244, 232, 0.1)",
  },
  "natural-silver": {
    id: "natural-silver",
    label: "Natural Silver",
    swatch: "#D3D4D6",
    frameStops: ["#E8E9EB", "#BDBFC2", "#E2E3E6"],
    edgeHighlight: "rgba(255, 255, 255, 0.75)",
    edgeDark: "rgba(30, 32, 36, 0.35)",
    deckStops: ["#C4C6CA", "#ECEDEF", "#B8BABE"],
    browserChromeBg: "#F1EFEA",
    browserPillBg: "#FFFFFF",
    browserText: "rgba(28, 25, 23, 0.68)",
    browserDivider: "rgba(28, 25, 23, 0.1)",
  },
  "warm-gold": {
    id: "warm-gold",
    label: "Warm Gold",
    swatch: "#D8BE9B",
    frameStops: ["#E9D5B8", "#BFA27B", "#E3CCA9"],
    edgeHighlight: "rgba(255, 249, 238, 0.7)",
    edgeDark: "rgba(62, 46, 28, 0.38)",
    deckStops: ["#C2A680", "#EEDBC0", "#B59770"],
    browserChromeBg: "#EBE2D4",
    browserPillBg: "#F8F3EB",
    browserText: "rgba(44, 34, 24, 0.72)",
    browserDivider: "rgba(44, 34, 24, 0.12)",
  },
};

export interface DeviceMockupOptions {
  device: DeviceType;
  finish: DeviceFinish;
  aspect: MockupAspect;
  backgroundMode: MockupBgMode;
  preset: MockupPreset;
  customGradient: { start: string; end: string; angleDeg: number };
  customBackgroundImage: File | null;
  bgBlur: number;
  bgDim: number;
  deviceScale: number; // 0.55 .. 1.15
  verticalOffset: number; // -180 .. 180
  shadowDepth: number; // 0 .. 60
  headline: string;
  subtitle: string;
  textTone: MockupTextTone;
  screenFit: ScreenFitMode;
  browserUrl: string;
}

export interface RenderedMockup {
  blob: Blob;
  url: string;
  width: number;
  height: number;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const ASPECT_DIMENSIONS: Record<MockupAspect, { w: number; h: number }> = {
  "16:9": { w: 1920, h: 1080 },
  "4:5": { w: 1440, h: 1800 },
  "1:1": { w: 1600, h: 1600 },
  "9:16": { w: 1080, h: 1920 },
};

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | [number, number, number, number]
) {
  const [tl, tr, br, bl] = Array.isArray(r) ? r : [r, r, r, r];
  const maxR = Math.min(w / 2, h / 2);
  const rTL = Math.min(tl, maxR);
  const rTR = Math.min(tr, maxR);
  const rBR = Math.min(br, maxR);
  const rBL = Math.min(bl, maxR);

  ctx.beginPath();
  ctx.moveTo(x + rTL, y);
  ctx.lineTo(x + w - rTR, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rTR);
  ctx.lineTo(x + w, y + h - rBR);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rBR, y + h);
  ctx.lineTo(x + rBL, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rBL);
  ctx.lineTo(x, y + rTL);
  ctx.quadraticCurveTo(x, y, x + rTL, y);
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

function hexLuminance(hex: string): number {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return 0.2;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function resolveTextTone(options: DeviceMockupOptions): "light" | "dark" {
  if (options.textTone === "light" || options.textTone === "dark") {
    return options.textTone;
  }
  if (options.backgroundMode === "preset") {
    const avg =
      (hexLuminance(options.preset.stops[0]) +
        hexLuminance(options.preset.stops[1])) /
      2;
    return avg > 0.56 ? "dark" : "light";
  }
  if (options.backgroundMode === "custom-gradient") {
    const avg =
      (hexLuminance(options.customGradient.start) +
        hexLuminance(options.customGradient.end)) /
      2;
    return avg > 0.56 ? "dark" : "light";
  }
  return "light";
}

async function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DeviceMockupOptions
): Promise<void> {
  if (options.backgroundMode === "transparent") {
    return;
  }

  if (options.backgroundMode === "image" && options.customBackgroundImage) {
    const bgBitmap = await createImageBitmap(options.customBackgroundImage);
    try {
      ctx.save();
      const blurPx = options.bgBlur ?? 0;
      if (blurPx > 0) {
        ctx.filter = `blur(${blurPx}px)`;
      }
      drawCoverImage(ctx, bgBitmap, width, height, 0.5, 0.5, blurPx * 2);
      ctx.restore();
    } finally {
      bgBitmap.close();
    }

    if (options.bgDim > 0) {
      ctx.fillStyle = `rgba(10, 9, 8, ${options.bgDim})`;
      ctx.fillRect(0, 0, width, height);
    }
    return;
  }

  if (options.backgroundMode === "custom-gradient") {
    ctx.fillStyle = createAngledGradient(
      ctx,
      width,
      height,
      options.customGradient.angleDeg,
      options.customGradient.start,
      options.customGradient.end
    );
    ctx.fillRect(0, 0, width, height);
    return;
  }

  // Default studio preset gradient + subtle radial glow
  ctx.fillStyle = createAngledGradient(
    ctx,
    width,
    height,
    options.preset.angleDeg,
    options.preset.stops[0],
    options.preset.stops[1]
  );
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(
    width * 0.5,
    height * 0.25,
    width * 0.05,
    width * 0.5,
    height * 0.35,
    Math.max(width, height) * 0.7
  );
  glow.addColorStop(0, options.preset.glow);
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

function drawHeaderCopy(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DeviceMockupOptions
): number {
  const headline = options.headline.trim();
  const subtitle = options.subtitle.trim();
  if (!headline && !subtitle) return 0;

  const tone = resolveTextTone(options);
  const primaryColor = tone === "light" ? "#FAF6F1" : "#181513";
  const secondaryColor =
    tone === "light" ? "rgba(250, 246, 241, 0.72)" : "rgba(24, 21, 19, 0.68)";

  const minSide = Math.min(width, height);
  const titleSize = Math.round(minSide * 0.052);
  const subSize = Math.round(minSide * 0.025);
  const maxTextW = width * 0.82;
  let cursorY = Math.round(height * 0.075);

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "top";

  if (headline) {
    ctx.font = `700 ${titleSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    ctx.fillStyle = primaryColor;
    const lines = wrapTextLines(ctx, headline, maxTextW, 2);
    const lineHeight = Math.round(titleSize * 1.14);
    for (const line of lines) {
      ctx.fillText(line, width / 2, cursorY);
      cursorY += lineHeight;
    }
  }

  if (subtitle) {
    cursorY += headline ? Math.round(minSide * 0.014) : 0;
    ctx.font = `500 ${subSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    ctx.fillStyle = secondaryColor;
    const subLines = wrapTextLines(ctx, subtitle, maxTextW * 0.9, 2);
    const subLineHeight = Math.round(subSize * 1.38);
    for (const line of subLines) {
      ctx.fillText(line, width / 2, cursorY);
      cursorY += subLineHeight;
    }
  }

  ctx.restore();
  return cursorY + Math.round(height * 0.032);
}

function drawScreenBitmap(
  ctx: CanvasRenderingContext2D,
  bitmap: ImageBitmap,
  rect: Rect,
  fit: ScreenFitMode
) {
  ctx.fillStyle = "#0F0E0D";
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

  const scale =
    fit === "cover"
      ? Math.max(rect.w / bitmap.width, rect.h / bitmap.height)
      : Math.min(rect.w / bitmap.width, rect.h / bitmap.height);
  const drawW = bitmap.width * scale;
  const drawH = bitmap.height * scale;
  const dx = rect.x + (rect.w - drawW) / 2;
  const dy = rect.y + (rect.h - drawH) / 2;
  ctx.drawImage(bitmap, dx, dy, drawW, drawH);
}

function drawDemoMobileUI(ctx: CanvasRenderingContext2D, rect: Rect) {
  const { x, y, w, h } = rect;
  const pad = w * 0.075;

  // Warm obsidian background
  const bg = ctx.createLinearGradient(x, y, x, y + h);
  bg.addColorStop(0, "#171412");
  bg.addColorStop(1, "#0E0C0B");
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);

  // Subtle top warm glow
  const glow = ctx.createRadialGradient(
    x + w * 0.5,
    y + h * 0.14,
    w * 0.04,
    x + w * 0.5,
    y + h * 0.18,
    w * 0.8
  );
  glow.addColorStop(0, "rgba(223, 132, 87, 0.22)");
  glow.addColorStop(1, "rgba(223, 132, 87, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(x, y, w, h);

  // Status bar time & signal
  ctx.fillStyle = "rgba(244, 239, 234, 0.85)";
  ctx.font = `600 ${Math.round(w * 0.038)}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("9:41", x + pad, y + h * 0.039);

  // Battery icon
  const batW = w * 0.072;
  const batH = w * 0.034;
  const batX = x + w - pad - batW;
  const batY = y + h * 0.039 - batH / 2;
  drawRoundedRectPath(ctx, batX, batY, batW, batH, batH * 0.25);
  ctx.strokeStyle = "rgba(244, 239, 234, 0.55)";
  ctx.lineWidth = Math.max(1.2, w * 0.004);
  ctx.stroke();
  drawRoundedRectPath(
    ctx,
    batX + batH * 0.18,
    batY + batH * 0.18,
    batW * 0.72,
    batH * 0.64,
    batH * 0.14
  );
  ctx.fillStyle = "#8BB27B";
  ctx.fill();

  // Header pill
  const pillY = y + h * 0.105;
  const pillW = w * 0.42;
  const pillH = h * 0.032;
  drawRoundedRectPath(ctx, x + pad, pillY, pillW, pillH, pillH / 2);
  ctx.fillStyle = "rgba(223, 132, 87, 0.16)";
  ctx.fill();
  ctx.strokeStyle = "rgba(223, 132, 87, 0.4)";
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = "#E8A27C";
  ctx.font = `600 ${Math.round(w * 0.03)}px ui-monospace, SFMono-Regular, monospace`;
  ctx.fillText("CREATOR STUDIO", x + pad + w * 0.04, pillY + pillH / 2);

  // App Title
  ctx.fillStyle = "#FAF6F1";
  ctx.font = `700 ${Math.round(w * 0.078)}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.textBaseline = "top";
  ctx.fillText("Launch Metrics", x + pad, y + h * 0.155);

  ctx.fillStyle = "rgba(244, 239, 234, 0.55)";
  ctx.font = `400 ${Math.round(w * 0.036)}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillText("100% local · Zero uploads", x + pad, y + h * 0.205);

  // Main metric card
  const cardX = x + pad;
  const cardY = y + h * 0.265;
  const cardW = w - pad * 2;
  const cardH = h * 0.26;
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, w * 0.05);
  ctx.fillStyle = "#211D1A";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 244, 232, 0.09)";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = "rgba(244, 239, 234, 0.55)";
  ctx.font = `500 ${Math.round(w * 0.033)}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillText("Monthly Reach", cardX + pad * 0.8, cardY + pad * 0.75);

  ctx.fillStyle = "#FAF6F1";
  ctx.font = `700 ${Math.round(w * 0.098)}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillText("148.4K", cardX + pad * 0.8, cardY + pad * 1.45);

  ctx.fillStyle = "#8BB27B";
  ctx.font = `600 ${Math.round(w * 0.034)}px ui-monospace, SFMono-Regular, monospace`;
  ctx.fillText("+34.2% vs last wk", cardX + pad * 0.8, cardY + pad * 2.85);

  // Mini bar chart inside card
  const barCount = 9;
  const barHeights = [0.35, 0.52, 0.44, 0.68, 0.58, 0.82, 0.75, 0.92, 1.0];
  const chartX = cardX + pad * 0.8;
  const chartW = cardW - pad * 1.6;
  const chartBottom = cardY + cardH - pad * 0.75;
  const chartMaxH = cardH * 0.34;
  const gap = chartW * 0.035;
  const barW = (chartW - gap * (barCount - 1)) / barCount;

  barHeights.forEach((ratio, i) => {
    const bh = chartMaxH * ratio;
    const bx = chartX + i * (barW + gap);
    const by = chartBottom - bh;
    drawRoundedRectPath(ctx, bx, by, barW, bh, barW * 0.35);
    ctx.fillStyle = i >= barCount - 2 ? "#DF8457" : "rgba(244, 239, 234, 0.16)";
    ctx.fill();
  });

  // Two mini feature cards
  const miniY = cardY + cardH + h * 0.024;
  const miniGap = w * 0.035;
  const miniW = (cardW - miniGap) / 2;
  const miniH = h * 0.145;

  const miniCards = [
    { label: "Exports", value: "42 PNG", accent: "#DF8457" },
    { label: "Privacy", value: "0 Bytes", accent: "#8BB27B" },
  ];

  miniCards.forEach((mc, idx) => {
    const mx = cardX + idx * (miniW + miniGap);
    drawRoundedRectPath(ctx, mx, miniY, miniW, miniH, w * 0.045);
    ctx.fillStyle = "#1D1917";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 244, 232, 0.08)";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(mx + pad * 0.75, miniY + pad * 0.8, w * 0.016, 0, Math.PI * 2);
    ctx.fillStyle = mc.accent;
    ctx.fill();

    ctx.fillStyle = "rgba(244, 239, 234, 0.55)";
    ctx.font = `500 ${Math.round(w * 0.032)}px -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.fillText(mc.label, mx + pad * 0.65, miniY + miniH * 0.38);

    ctx.fillStyle = "#FAF6F1";
    ctx.font = `700 ${Math.round(w * 0.056)}px -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.fillText(mc.value, mx + pad * 0.65, miniY + miniH * 0.6);
  });

  // Action list card
  const listY = miniY + miniH + h * 0.024;
  const listH = h * 0.16;
  drawRoundedRectPath(ctx, cardX, listY, cardW, listH, w * 0.045);
  ctx.fillStyle = "#1D1917";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 244, 232, 0.08)";
  ctx.stroke();

  const rows = [
    { title: "App Store Hero Shot", tag: "4:5 PNG" },
    { title: "Product Hunt Gallery", tag: "16:9 PNG" },
  ];
  rows.forEach((row, idx) => {
    const ry = listY + listH * (0.28 + idx * 0.44);
    ctx.fillStyle = "#FAF6F1";
    ctx.font = `600 ${Math.round(w * 0.037)}px -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.textBaseline = "middle";
    ctx.fillText(row.title, cardX + pad * 0.75, ry);

    ctx.fillStyle = "#E8A27C";
    ctx.font = `500 ${Math.round(w * 0.03)}px ui-monospace, SFMono-Regular, monospace`;
    ctx.textAlign = "right";
    ctx.fillText(row.tag, cardX + cardW - pad * 0.75, ry);
    ctx.textAlign = "left";
  });

  // Home indicator bar
  const indW = w * 0.36;
  const indH = Math.max(4, h * 0.006);
  drawRoundedRectPath(
    ctx,
    x + (w - indW) / 2,
    y + h - h * 0.024,
    indW,
    indH,
    indH / 2
  );
  ctx.fillStyle = "rgba(250, 246, 241, 0.42)";
  ctx.fill();
}

function drawDemoDesktopUI(ctx: CanvasRenderingContext2D, rect: Rect) {
  const { x, y, w, h } = rect;
  const sideW = w * 0.21;
  const pad = w * 0.028;

  // Base warm charcoal surface
  ctx.fillStyle = "#141210";
  ctx.fillRect(x, y, w, h);

  // Sidebar
  ctx.fillStyle = "#1B1816";
  ctx.fillRect(x, y, sideW, h);
  ctx.strokeStyle = "rgba(255, 244, 232, 0.08)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + sideW, y);
  ctx.lineTo(x + sideW, y + h);
  ctx.stroke();

  // Brand mark in sidebar
  const brandY = y + pad * 1.1;
  drawRoundedRectPath(ctx, x + pad * 0.85, brandY, w * 0.024, w * 0.024, 5);
  ctx.fillStyle = "#DF8457";
  ctx.fill();

  ctx.fillStyle = "#FAF6F1";
  ctx.font = `700 ${Math.round(w * 0.017)}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("CreatorBench", x + pad * 0.85 + w * 0.032, brandY + w * 0.012);

  // Sidebar nav rows
  const navItems = [
    { label: "Overview", color: "#E8B79E", active: true },
    { label: "Mockup Studio", color: "#BFD7D9", active: false },
    { label: "Thumbnails", color: "#E7CFA4", active: false },
    { label: "Carousels", color: "#D7C9E6", active: false },
    { label: "Audio Waves", color: "#C9D4E8", active: false },
  ];

  navItems.forEach((item, idx) => {
    const ny = y + pad * 2.9 + idx * h * 0.075;
    if (item.active) {
      drawRoundedRectPath(
        ctx,
        x + pad * 0.55,
        ny - h * 0.022,
        sideW - pad * 1.1,
        h * 0.056,
        6
      );
      ctx.fillStyle = "rgba(255, 244, 232, 0.08)";
      ctx.fill();
    }
    drawRoundedRectPath(
      ctx,
      x + pad * 0.85,
      ny - w * 0.004,
      w * 0.015,
      w * 0.015,
      3
    );
    ctx.fillStyle = item.color;
    ctx.fill();

    ctx.fillStyle = item.active ? "#FAF6F1" : "rgba(244, 239, 234, 0.55)";
    ctx.font = `${item.active ? 600 : 500} ${Math.round(w * 0.014)}px -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.fillText(item.label, x + pad * 0.85 + w * 0.024, ny + w * 0.004);
  });

  // Main workspace area
  const mainX = x + sideW + pad;
  const mainW = w - sideW - pad * 2;
  const topY = y + pad * 1.1;

  ctx.fillStyle = "#FAF6F1";
  ctx.font = `700 ${Math.round(w * 0.025)}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.textBaseline = "top";
  ctx.fillText("Launch Studio Dashboard", mainX, topY);

  ctx.fillStyle = "rgba(244, 239, 234, 0.52)";
  ctx.font = `400 ${Math.round(w * 0.013)}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillText(
    "Drop or paste any screenshot to replace this live preview",
    mainX,
    topY + w * 0.032
  );

  // 3 KPI cards
  const kpiY = topY + h * 0.13;
  const kpiGap = pad * 0.65;
  const kpiW = (mainW - kpiGap * 2) / 3;
  const kpiH = h * 0.19;
  const kpis = [
    { label: "Total Exports", value: "1,284", delta: "+24%", color: "#DF8457" },
    { label: "Render Speed", value: "18 ms", delta: "Local GPU", color: "#8BB27B" },
    { label: "Cloud Uploads", value: "0 KB", delta: "100% Private", color: "#C9D4E8" },
  ];

  kpis.forEach((k, idx) => {
    const kx = mainX + idx * (kpiW + kpiGap);
    drawRoundedRectPath(ctx, kx, kpiY, kpiW, kpiH, 8);
    ctx.fillStyle = "#1E1A18";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 244, 232, 0.08)";
    ctx.stroke();

    ctx.fillStyle = "rgba(244, 239, 234, 0.55)";
    ctx.font = `500 ${Math.round(w * 0.012)}px -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.fillText(k.label, kx + pad * 0.65, kpiY + pad * 0.6);

    ctx.fillStyle = "#FAF6F1";
    ctx.font = `700 ${Math.round(w * 0.026)}px -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.fillText(k.value, kx + pad * 0.65, kpiY + kpiH * 0.38);

    ctx.fillStyle = k.color;
    ctx.font = `600 ${Math.round(w * 0.0115)}px ui-monospace, SFMono-Regular, monospace`;
    ctx.fillText(k.delta, kx + pad * 0.65, kpiY + kpiH * 0.72);
  });

  // Main chart panel
  const chartY = kpiY + kpiH + pad * 0.7;
  const chartH = y + h - chartY - pad;
  drawRoundedRectPath(ctx, mainX, chartY, mainW, chartH, 8);
  ctx.fillStyle = "#1C1917";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 244, 232, 0.08)";
  ctx.stroke();

  // Horizontal grid lines
  ctx.strokeStyle = "rgba(255, 244, 232, 0.05)";
  for (let i = 1; i <= 4; i++) {
    const gy = chartY + (chartH / 5) * i;
    ctx.beginPath();
    ctx.moveTo(mainX + pad * 0.7, gy);
    ctx.lineTo(mainX + mainW - pad * 0.7, gy);
    ctx.stroke();
  }

  // Smooth curve area chart
  const pts = [0.72, 0.64, 0.68, 0.5, 0.54, 0.38, 0.42, 0.25, 0.18];
  const plotX = mainX + pad * 0.8;
  const plotW = mainW - pad * 1.6;
  const plotTop = chartY + pad * 1.1;
  const plotH = chartH - pad * 1.8;

  ctx.beginPath();
  pts.forEach((p, idx) => {
    const px = plotX + (plotW / (pts.length - 1)) * idx;
    const py = plotTop + plotH * p;
    if (idx === 0) ctx.moveTo(px, py);
    else {
      const prevX = plotX + (plotW / (pts.length - 1)) * (idx - 1);
      const prevY = plotTop + plotH * pts[idx - 1];
      const midX = (prevX + px) / 2;
      ctx.bezierCurveTo(midX, prevY, midX, py, px, py);
    }
  });
  ctx.strokeStyle = "#DF8457";
  ctx.lineWidth = Math.max(2.5, w * 0.003);
  ctx.stroke();

  // Gradient fill under curve
  ctx.lineTo(plotX + plotW, plotTop + plotH);
  ctx.lineTo(plotX, plotTop + plotH);
  ctx.closePath();
  const areaGrad = ctx.createLinearGradient(0, plotTop, 0, plotTop + plotH);
  areaGrad.addColorStop(0, "rgba(223, 132, 87, 0.34)");
  areaGrad.addColorStop(1, "rgba(223, 132, 87, 0)");
  ctx.fillStyle = areaGrad;
  ctx.fill();
}

function drawScreenContent(
  ctx: CanvasRenderingContext2D,
  screenRect: Rect,
  screenRadius: number | [number, number, number, number],
  bitmap: ImageBitmap | null,
  device: DeviceType,
  fit: ScreenFitMode
) {
  ctx.save();
  drawRoundedRectPath(
    ctx,
    screenRect.x,
    screenRect.y,
    screenRect.w,
    screenRect.h,
    screenRadius
  );
  ctx.clip();

  if (bitmap) {
    drawScreenBitmap(ctx, bitmap, screenRect, fit);
  } else if (device === "iphone-16-pro") {
    drawDemoMobileUI(ctx, screenRect);
  } else {
    drawDemoDesktopUI(ctx, screenRect);
  }

  ctx.restore();
}

function drawShadowShape(
  ctx: CanvasRenderingContext2D,
  rect: Rect,
  radius: number | [number, number, number, number],
  shadowDepth: number
) {
  if (shadowDepth <= 0) return;
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.48)";
  ctx.shadowBlur = shadowDepth * 1.9;
  ctx.shadowOffsetY = Math.round(shadowDepth * 0.55);
  drawRoundedRectPath(ctx, rect.x, rect.y, rect.w, rect.h, radius);
  ctx.fillStyle = "rgba(0, 0, 0, 1)";
  ctx.fill();
  ctx.restore();
}

function drawIPhone16Pro(
  ctx: CanvasRenderingContext2D,
  rect: Rect,
  finish: DeviceFinishPalette,
  bitmap: ImageBitmap | null,
  options: DeviceMockupOptions
) {
  const { x, y, w, h } = rect;
  const outerR = w * 0.15;
  const frameThickness = w * 0.022;
  const bezel = w * 0.044;
  const screenR = Math.max(8, outerR - bezel * 0.82);

  // Side hardware buttons (left: action + vol up + vol down; right: power)
  const btnW = Math.max(3, w * 0.011);
  ctx.fillStyle = finish.frameStops[0];
  // Action button
  drawRoundedRectPath(ctx, x - btnW + 1, y + h * 0.16, btnW, h * 0.042, 2);
  ctx.fill();
  // Volume Up
  drawRoundedRectPath(ctx, x - btnW + 1, y + h * 0.23, btnW, h * 0.078, 2);
  ctx.fill();
  // Volume Down
  drawRoundedRectPath(ctx, x - btnW + 1, y + h * 0.325, btnW, h * 0.078, 2);
  ctx.fill();
  // Power button
  drawRoundedRectPath(ctx, x + w - 1, y + h * 0.26, btnW, h * 0.115, 2);
  ctx.fill();

  // Drop shadow
  drawShadowShape(ctx, rect, outerR, options.shadowDepth);

  // Outer titanium body
  const frameGrad = ctx.createLinearGradient(x, y, x + w, y + h);
  frameGrad.addColorStop(0, finish.frameStops[0]);
  frameGrad.addColorStop(0.5, finish.frameStops[1]);
  frameGrad.addColorStop(1, finish.frameStops[2]);
  drawRoundedRectPath(ctx, x, y, w, h, outerR);
  ctx.fillStyle = frameGrad;
  ctx.fill();

  // Rim specular highlight
  ctx.strokeStyle = finish.edgeHighlight;
  ctx.lineWidth = Math.max(1.5, w * 0.005);
  ctx.stroke();

  // Matte black inner glass bezel
  const innerX = x + frameThickness;
  const innerY = y + frameThickness;
  const innerW = w - frameThickness * 2;
  const innerH = h - frameThickness * 2;
  drawRoundedRectPath(
    ctx,
    innerX,
    innerY,
    innerW,
    innerH,
    outerR - frameThickness * 0.8
  );
  ctx.fillStyle = "#09090A";
  ctx.fill();

  // Screen content
  const screenRect: Rect = {
    x: x + bezel,
    y: y + bezel,
    w: w - bezel * 2,
    h: h - bezel * 2,
  };
  drawScreenContent(
    ctx,
    screenRect,
    screenR,
    bitmap,
    "iphone-16-pro",
    options.screenFit
  );

  // Subtle screen inner border
  drawRoundedRectPath(
    ctx,
    screenRect.x,
    screenRect.y,
    screenRect.w,
    screenRect.h,
    screenR
  );
  ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Dynamic Island pill
  const islandW = screenRect.w * 0.305;
  const islandH = screenRect.h * 0.032;
  const islandX = screenRect.x + (screenRect.w - islandW) / 2;
  const islandY = screenRect.y + screenRect.h * 0.018;
  drawRoundedRectPath(ctx, islandX, islandY, islandW, islandH, islandH / 2);
  ctx.fillStyle = "#050506";
  ctx.fill();

  // Subtle camera lens inside Dynamic Island
  const lensR = islandH * 0.28;
  const lensX = islandX + islandW - islandH * 0.62;
  const lensY = islandY + islandH / 2;
  ctx.beginPath();
  ctx.arc(lensX, lensY, lensR, 0, Math.PI * 2);
  ctx.fillStyle = "#161B26";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(lensX - lensR * 0.25, lensY - lensR * 0.25, lensR * 0.32, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(120, 165, 230, 0.45)";
  ctx.fill();
}

function drawMacBookPro(
  ctx: CanvasRenderingContext2D,
  rect: Rect,
  finish: DeviceFinishPalette,
  bitmap: ImageBitmap | null,
  options: DeviceMockupOptions
) {
  const { x, y, w, h } = rect;
  const baseH = h * 0.068;
  const lidW = w * 0.84;
  const lidH = h - baseH;
  const lidX = x + (w - lidW) / 2;
  const lidY = y;
  const lidTopR = lidW * 0.028;
  const lidBotR = lidW * 0.008;

  // Drop shadow under whole assembly
  if (options.shadowDepth > 0) {
    drawShadowShape(
      ctx,
      { x: lidX, y: lidY, w: lidW, h: lidH },
      [lidTopR, lidTopR, lidBotR, lidBotR],
      options.shadowDepth * 0.85
    );
    drawShadowShape(
      ctx,
      { x, y: y + lidH - 2, w, h: baseH },
      [4, 4, baseH * 0.55, baseH * 0.55],
      options.shadowDepth
    );
  }

  // Upper lid metallic outer frame
  const lidGrad = ctx.createLinearGradient(lidX, lidY, lidX + lidW, lidY + lidH);
  lidGrad.addColorStop(0, finish.frameStops[0]);
  lidGrad.addColorStop(0.5, finish.frameStops[1]);
  lidGrad.addColorStop(1, finish.frameStops[2]);
  drawRoundedRectPath(ctx, lidX, lidY, lidW, lidH, [
    lidTopR,
    lidTopR,
    lidBotR,
    lidBotR,
  ]);
  ctx.fillStyle = lidGrad;
  ctx.fill();
  ctx.strokeStyle = finish.edgeHighlight;
  ctx.lineWidth = Math.max(1.4, w * 0.0018);
  ctx.stroke();

  // Inner black glass bezel
  const rim = lidW * 0.008;
  drawRoundedRectPath(
    ctx,
    lidX + rim,
    lidY + rim,
    lidW - rim * 2,
    lidH - rim * 1.5,
    [lidTopR - rim, lidTopR - rim, 3, 3]
  );
  ctx.fillStyle = "#080809";
  ctx.fill();

  // Display viewport
  const bezelSide = lidW * 0.022;
  const bezelTop = lidW * 0.022;
  const bezelBottom = lidW * 0.036;
  const screenRect: Rect = {
    x: lidX + bezelSide,
    y: lidY + bezelTop,
    w: lidW - bezelSide * 2,
    h: lidH - bezelTop - bezelBottom,
  };
  const screenR = Math.max(4, lidW * 0.008);
  drawScreenContent(
    ctx,
    screenRect,
    [screenR, screenR, 2, 2],
    bitmap,
    "macbook-pro",
    options.screenFit
  );

  // Camera notch at top center of screen
  const notchW = screenRect.w * 0.135;
  const notchH = screenRect.h * 0.036;
  const notchX = screenRect.x + (screenRect.w - notchW) / 2;
  const notchY = screenRect.y;
  drawRoundedRectPath(ctx, notchX, notchY, notchW, notchH, [
    0,
    0,
    notchH * 0.36,
    notchH * 0.36,
  ]);
  ctx.fillStyle = "#080809";
  ctx.fill();

  // Tiny webcam dot inside notch
  ctx.beginPath();
  ctx.arc(
    notchX + notchW / 2,
    notchY + notchH * 0.48,
    Math.max(2, notchH * 0.16),
    0,
    Math.PI * 2
  );
  ctx.fillStyle = "#1E2A3A";
  ctx.fill();

  // Aluminum base deck
  const baseY = y + lidH - 1;
  const deckGrad = ctx.createLinearGradient(x, baseY, x + w, baseY);
  deckGrad.addColorStop(0, finish.deckStops[0]);
  deckGrad.addColorStop(0.14, finish.deckStops[1]);
  deckGrad.addColorStop(0.5, finish.deckStops[1]);
  deckGrad.addColorStop(0.86, finish.deckStops[1]);
  deckGrad.addColorStop(1, finish.deckStops[2]);

  drawRoundedRectPath(ctx, x, baseY, w, baseH, [
    3,
    3,
    baseH * 0.62,
    baseH * 0.62,
  ]);
  ctx.fillStyle = deckGrad;
  ctx.fill();

  // Top metallic highlight line on deck
  ctx.fillStyle = finish.edgeHighlight;
  ctx.fillRect(x + 3, baseY, w - 6, Math.max(1.2, baseH * 0.06));

  // Bottom chamfer shadow on deck
  ctx.fillStyle = finish.edgeDark;
  drawRoundedRectPath(
    ctx,
    x + w * 0.015,
    baseY + baseH * 0.72,
    w * 0.97,
    baseH * 0.28,
    [0, 0, baseH * 0.5, baseH * 0.5]
  );
  ctx.fill();

  // Centered thumb-opening notch
  const thumbW = w * 0.135;
  const thumbH = baseH * 0.34;
  drawRoundedRectPath(
    ctx,
    x + (w - thumbW) / 2,
    baseY,
    thumbW,
    thumbH,
    [0, 0, thumbH * 0.85, thumbH * 0.85]
  );
  ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
  ctx.fill();
}

function drawIPadPro(
  ctx: CanvasRenderingContext2D,
  rect: Rect,
  finish: DeviceFinishPalette,
  bitmap: ImageBitmap | null,
  options: DeviceMockupOptions
) {
  const { x, y, w, h } = rect;
  const outerR = h * 0.068;
  const rim = h * 0.012;
  const bezel = h * 0.044;
  const screenR = Math.max(8, outerR - bezel * 0.75);

  // Subtle top buttons
  ctx.fillStyle = finish.frameStops[0];
  drawRoundedRectPath(ctx, x + w * 0.08, y - 3, w * 0.045, 4, 2);
  ctx.fill();
  drawRoundedRectPath(ctx, x + w * 0.14, y - 3, w * 0.045, 4, 2);
  ctx.fill();

  drawShadowShape(ctx, rect, outerR, options.shadowDepth);

  // Outer metallic shell
  const grad = ctx.createLinearGradient(x, y, x + w, y + h);
  grad.addColorStop(0, finish.frameStops[0]);
  grad.addColorStop(0.5, finish.frameStops[1]);
  grad.addColorStop(1, finish.frameStops[2]);
  drawRoundedRectPath(ctx, x, y, w, h, outerR);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = finish.edgeHighlight;
  ctx.lineWidth = Math.max(1.5, w * 0.0022);
  ctx.stroke();

  // Matte black uniform bezel
  drawRoundedRectPath(
    ctx,
    x + rim,
    y + rim,
    w - rim * 2,
    h - rim * 2,
    outerR - rim * 0.8
  );
  ctx.fillStyle = "#09090A";
  ctx.fill();

  // Landscape front camera dot in top bezel
  ctx.beginPath();
  ctx.arc(x + w / 2, y + bezel * 0.56, Math.max(2.5, bezel * 0.14), 0, Math.PI * 2);
  ctx.fillStyle = "#1E2634";
  ctx.fill();

  // Screen content
  const screenRect: Rect = {
    x: x + bezel,
    y: y + bezel,
    w: w - bezel * 2,
    h: h - bezel * 2,
  };
  drawScreenContent(
    ctx,
    screenRect,
    screenR,
    bitmap,
    "ipad-pro",
    options.screenFit
  );
}

function drawCleanBrowser(
  ctx: CanvasRenderingContext2D,
  rect: Rect,
  finish: DeviceFinishPalette,
  bitmap: ImageBitmap | null,
  options: DeviceMockupOptions
) {
  const { x, y, w, h } = rect;
  const outerR = Math.max(12, w * 0.018);
  const chromeH = Math.max(44, Math.round(h * 0.072));

  drawShadowShape(ctx, rect, outerR, options.shadowDepth);

  ctx.save();
  drawRoundedRectPath(ctx, x, y, w, h, outerR);
  ctx.clip();

  // Top browser chrome
  ctx.fillStyle = finish.browserChromeBg;
  ctx.fillRect(x, y, w, chromeH);

  // Traffic light dots
  const dotR = Math.max(5.5, chromeH * 0.135);
  const dotGap = dotR * 3.2;
  const dotColors = ["#E06C5A", "#E2B25C", "#78A86C"];
  dotColors.forEach((col, i) => {
    ctx.beginPath();
    ctx.arc(
      x + chromeH * 0.58 + i * dotGap,
      y + chromeH / 2,
      dotR,
      0,
      Math.PI * 2
    );
    ctx.fillStyle = col;
    ctx.fill();
  });

  // Address bar pill
  const pillW = Math.min(w * 0.46, 520);
  const pillH = chromeH * 0.56;
  const pillX = x + (w - pillW) / 2;
  const pillY = y + (chromeH - pillH) / 2;
  drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, pillH * 0.35);
  ctx.fillStyle = finish.browserPillBg;
  ctx.fill();

  ctx.fillStyle = finish.browserText;
  ctx.font = `500 ${Math.round(chromeH * 0.28)}px ui-monospace, SFMono-Regular, monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const urlLabel = options.browserUrl.trim() || "app.creatorbench.local";
  ctx.fillText(urlLabel, x + w / 2, y + chromeH / 2 + 0.5);

  // Divider line
  ctx.fillStyle = finish.browserDivider;
  ctx.fillRect(x, y + chromeH - 1, w, 1);

  // Viewport content
  const viewportRect: Rect = {
    x,
    y: y + chromeH,
    w,
    h: h - chromeH,
  };
  drawScreenContent(ctx, viewportRect, 0, bitmap, "browser", options.screenFit);

  ctx.restore();

  // Crisp outer hairline stroke
  ctx.save();
  drawRoundedRectPath(ctx, x, y, w, h, outerR);
  ctx.strokeStyle = finish.edgeHighlight;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

function computeDeviceRect(
  canvasW: number,
  canvasH: number,
  reservedTop: number,
  device: DeviceType,
  deviceScale: number,
  verticalOffset: number
): Rect {
  const aspectMap: Record<DeviceType, number> = {
    "iphone-16-pro": 0.488,
    "macbook-pro": 1.58,
    "ipad-pro": 1.38,
    browser: 1.52,
  };

  const ratio = aspectMap[device];
  const padX = canvasW * 0.085;
  const padTop = reservedTop > 0 ? reservedTop : canvasH * 0.085;
  const padBottom = canvasH * 0.085;

  const availW = Math.max(200, canvasW - padX * 2);
  const availH = Math.max(200, canvasH - padTop - padBottom);

  let baseW = availW;
  let baseH = baseW / ratio;
  if (baseH > availH) {
    baseH = availH;
    baseW = baseH * ratio;
  }

  const w = Math.round(baseW * deviceScale);
  const h = Math.round(baseH * deviceScale);
  const x = Math.round((canvasW - w) / 2);
  const centerY = padTop + (availH - h) / 2;
  const y = Math.round(centerY + verticalOffset);

  return { x, y, w, h };
}

export async function renderDeviceMockup(
  sourceFile: File | null,
  options: DeviceMockupOptions
): Promise<RenderedMockup> {
  const { w: canvasW, h: canvasH } = ASPECT_DIMENSIONS[options.aspect];
  const canvas = document.createElement("canvas");
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context unavailable.");
  }

  let screenBitmap: ImageBitmap | null = null;
  if (sourceFile) {
    screenBitmap = await createImageBitmap(sourceFile);
  }

  try {
    await drawBackdrop(ctx, canvasW, canvasH, options);
    const reservedTop = drawHeaderCopy(ctx, canvasW, canvasH, options);
    const deviceRect = computeDeviceRect(
      canvasW,
      canvasH,
      reservedTop,
      options.device,
      options.deviceScale,
      options.verticalOffset
    );
    const finish = DEVICE_FINISHES[options.finish];

    switch (options.device) {
      case "iphone-16-pro":
        drawIPhone16Pro(ctx, deviceRect, finish, screenBitmap, options);
        break;
      case "macbook-pro":
        drawMacBookPro(ctx, deviceRect, finish, screenBitmap, options);
        break;
      case "ipad-pro":
        drawIPadPro(ctx, deviceRect, finish, screenBitmap, options);
        break;
      case "browser":
        drawCleanBrowser(ctx, deviceRect, finish, screenBitmap, options);
        break;
    }

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => {
        if (b) resolve(b);
        else reject(new Error("Failed to export device mockup PNG."));
      }, "image/png");
    });

    const url = URL.createObjectURL(blob);
    return { blob, url, width: canvasW, height: canvasH };
  } finally {
    if (screenBitmap) {
      screenBitmap.close();
    }
  }
}
