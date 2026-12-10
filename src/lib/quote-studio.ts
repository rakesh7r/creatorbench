import { drawCoverImage } from "@/lib/creator-canvas";

export type QuoteTemplate = "social" | "testimonial" | "pull-quote";
export type QuoteSurface = "dark" | "light";
export type QuoteFontStyle = "sans" | "serif" | "mono";
export type QuoteAspect = "16:9" | "4:5" | "1:1";
export type QuoteBackdropMode = "preset" | "custom-gradient" | "image";

export interface QuoteGradientPreset {
  id: string;
  label: string;
  stops: [string, string];
  angleDeg: number;
}

export const QUOTE_GRADIENT_PRESETS: QuoteGradientPreset[] = [
  { id: "copper-dusk", label: "Copper Dusk", stops: ["#2B1B15", "#DF8457"], angleDeg: 135 },
  { id: "espresso-noir", label: "Espresso", stops: ["#181412", "#342923"], angleDeg: 140 },
  { id: "sandstone", label: "Sandstone", stops: ["#EBE1D5", "#CDB49A"], angleDeg: 135 },
  { id: "olive-mist", label: "Olive Mist", stops: ["#1C241A", "#5C6E4D"], angleDeg: 135 },
  { id: "slate-cobalt", label: "Slate Ink", stops: ["#121824", "#3B5278"], angleDeg: 135 },
  { id: "terracotta-glow", label: "Clay Glow", stops: ["#A94F30", "#E8B78C"], angleDeg: 125 },
];

export const QUOTE_ACCENT_SWATCHES = [
  "#DF8457",
  "#3B82F6",
  "#EAB308",
  "#22C55E",
  "#EC4899",
  "#A855F7",
];

export interface QuoteCardConfig {
  template: QuoteTemplate;
  surface: QuoteSurface;
  aspect: QuoteAspect;
  fontStyle: QuoteFontStyle;
  accentColor: string;
  // Content
  quote: string;
  authorName: string;
  handle: string;
  role: string;
  verified: boolean;
  timestamp: string;
  showMetrics: boolean;
  likes: string;
  reposts: string;
  replies: string;
  rating: number; // 1..5 for testimonial
  // Backdrop
  backdropMode: QuoteBackdropMode;
  presetId: string;
  customGradientStart: string;
  customGradientEnd: string;
  customGradientAngle: number;
  bgBlur: number; // 0..24
  bgDim: number; // 0..0.75
  // Card polish
  cardRadius: number; // 8..32
  shadowDepth: number; // 0..48
}

export interface QuoteRenderAssets {
  avatarImage?: HTMLImageElement | null;
  backdropImage?: HTMLImageElement | null;
}

export const DEFAULT_QUOTE_CONFIG: QuoteCardConfig = {
  template: "social",
  surface: "dark",
  aspect: "16:9",
  fontStyle: "sans",
  accentColor: "#DF8457",
  quote:
    "The best creator tools feel invisible. Drop your thought, tweak the lighting, and ship a studio-grade visual in ten seconds flat — right inside your browser.",
  authorName: "Maya Lin",
  handle: "@mayalin_builds",
  role: "Design Engineer, Studio North",
  verified: true,
  timestamp: "10:42 AM · Apr 14, 2026",
  showMetrics: true,
  likes: "1.4K",
  reposts: "286",
  replies: "64",
  rating: 5,
  backdropMode: "preset",
  presetId: QUOTE_GRADIENT_PRESETS[0].id,
  customGradientStart: "#1F1714",
  customGradientEnd: "#DF8457",
  customGradientAngle: 135,
  bgBlur: 6,
  bgDim: 0.25,
  cardRadius: 20,
  shadowDepth: 28,
};

export function getQuoteDimensions(aspect: QuoteAspect): {
  width: number;
  height: number;
} {
  if (aspect === "16:9") return { width: 1200, height: 675 };
  if (aspect === "4:5") return { width: 1080, height: 1350 };
  return { width: 1080, height: 1080 };
}

function getFontStack(style: QuoteFontStyle): string {
  if (style === "serif") {
    return "Georgia, 'Iowan Old Style', 'Times New Roman', serif";
  }
  if (style === "mono") {
    return "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
  }
  return "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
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

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split("\n");
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trimEnd();
    if (!trimmed) {
      lines.push("");
      continue;
    }

    const words = trimmed.split(/\s+/);
    let current = "";

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) {
          lines.push(current);
          current = word;
        } else {
          // Break a single overly long word character by character
          let chunk = "";
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) lines.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        }
      }
    }

    if (current) lines.push(current);
  }

  return lines.length > 0 ? lines : [""];
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CK";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function drawAvatar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  name: string,
  accentColor: string,
  isDark: boolean,
  avatarImage?: HTMLImageElement | null
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  if (avatarImage && avatarImage.naturalWidth > 0) {
    const size = radius * 2;
    const scale = Math.max(
      size / avatarImage.naturalWidth,
      size / avatarImage.naturalHeight
    );
    const drawW = avatarImage.naturalWidth * scale;
    const drawH = avatarImage.naturalHeight * scale;
    ctx.drawImage(avatarImage, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
  } else {
    const grad = ctx.createLinearGradient(
      cx - radius,
      cy - radius,
      cx + radius,
      cy + radius
    );
    grad.addColorStop(0, accentColor);
    grad.addColorStop(1, isDark ? "#2D2522" : "#3A312C");
    ctx.fillStyle = grad;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

    ctx.fillStyle = "#FAF6F0";
    ctx.font = `700 ${Math.round(radius * 0.78)}px Inter, -apple-system, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(getInitials(name), cx, cy + 1);
  }
  ctx.restore();

  // Subtle hairline ring around avatar
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = isDark
    ? "rgba(255, 248, 240, 0.16)"
    : "rgba(20, 16, 14, 0.12)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

function drawVerifiedBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = Math.max(1.8, radius * 0.22);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(cx - radius * 0.42, cy + radius * 0.02);
  ctx.lineTo(cx - radius * 0.1, cy + radius * 0.34);
  ctx.lineTo(cx + radius * 0.44, cy - radius * 0.3);
  ctx.stroke();
  ctx.restore();
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  filled: boolean,
  fillColor: string,
  emptyColor: string
) {
  const innerR = outerR * 0.45;
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = filled ? fillColor : emptyColor;
  ctx.fill();
  ctx.restore();
}

function drawHeartIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.8;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const s = size * 0.5;
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.65);
  ctx.bezierCurveTo(x - s * 1.2, y - s * 0.1, x - s * 0.85, y - s * 1.05, x, y - s * 0.35);
  ctx.bezierCurveTo(x + s * 0.85, y - s * 1.05, x + s * 1.2, y - s * 0.1, x, y + s * 0.65);
  ctx.stroke();
  ctx.restore();
}

function drawRepostIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.8;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const w = size * 0.52;
  const h = size * 0.36;
  ctx.beginPath();
  ctx.moveTo(x - w, y - h * 0.4);
  ctx.lineTo(x - w, y - h);
  ctx.lineTo(x + w * 0.8, y - h);
  ctx.moveTo(x + w * 0.4, y - h - 3.5);
  ctx.lineTo(x + w * 0.85, y - h);
  ctx.lineTo(x + w * 0.4, y - h + 3.5);

  ctx.moveTo(x + w, y + h * 0.4);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x - w * 0.8, y + h);
  ctx.moveTo(x - w * 0.4, y + h - 3.5);
  ctx.lineTo(x - w * 0.85, y + h);
  ctx.lineTo(x - w * 0.4, y + h + 3.5);
  ctx.stroke();
  ctx.restore();
}

function drawReplyIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.8;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const r = size * 0.46;
  ctx.beginPath();
  ctx.arc(x, y - 1, r, Math.PI * 0.8, Math.PI * 2.45);
  ctx.lineTo(x - r * 0.95, y + r * 0.85);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: QuoteCardConfig,
  assets: QuoteRenderAssets
) {
  if (config.backdropMode === "image" && assets.backdropImage) {
    ctx.save();
    if (config.bgBlur > 0) {
      ctx.filter = `blur(${config.bgBlur}px)`;
    }
    drawCoverImage(
      ctx,
      assets.backdropImage,
      width,
      height,
      0.5,
      0.5,
      config.bgBlur * 2
    );
    ctx.restore();

    if (config.bgDim > 0) {
      ctx.fillStyle = `rgba(10, 9, 8, ${config.bgDim})`;
      ctx.fillRect(0, 0, width, height);
    }
    return;
  }

  if (config.backdropMode === "custom-gradient") {
    ctx.fillStyle = createAngledGradient(
      ctx,
      width,
      height,
      config.customGradientAngle,
      config.customGradientStart,
      config.customGradientEnd
    );
    ctx.fillRect(0, 0, width, height);
    return;
  }

  const preset =
    QUOTE_GRADIENT_PRESETS.find((p) => p.id === config.presetId) ??
    QUOTE_GRADIENT_PRESETS[0];
  ctx.fillStyle = createAngledGradient(
    ctx,
    width,
    height,
    preset.angleDeg,
    preset.stops[0],
    preset.stops[1]
  );
  ctx.fillRect(0, 0, width, height);

  // Subtle ambient vignette / radial glow for studio depth
  const glow = ctx.createRadialGradient(
    width * 0.25,
    height * 0.2,
    0,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.8
  );
  glow.addColorStop(0, "rgba(255, 255, 255, 0.08)");
  glow.addColorStop(1, "rgba(0, 0, 0, 0.14)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
}

interface PaletteTokens {
  cardBg: string;
  cardBorder: string;
  ink: string;
  muted: string;
  subtle: string;
  divider: string;
}

function getCardPalette(surface: QuoteSurface): PaletteTokens {
  if (surface === "light") {
    return {
      cardBg: "rgba(253, 251, 247, 0.96)",
      cardBorder: "rgba(20, 16, 14, 0.10)",
      ink: "#161311",
      muted: "#5E544C",
      subtle: "#8C8178",
      divider: "rgba(20, 16, 14, 0.09)",
    };
  }
  return {
    cardBg: "rgba(21, 18, 16, 0.94)",
    cardBorder: "rgba(255, 245, 235, 0.14)",
    ink: "#F6F1EB",
    muted: "#ADA39A",
    subtle: "#7D746D",
    divider: "rgba(255, 245, 235, 0.10)",
  };
}

function drawCardShell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  shadowDepth: number,
  palette: PaletteTokens
) {
  if (shadowDepth > 0) {
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.42)";
    ctx.shadowBlur = shadowDepth * 1.9;
    ctx.shadowOffsetY = Math.round(shadowDepth * 0.5);
    drawRoundedRect(ctx, x, y, w, h, radius);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.fillStyle = palette.cardBg;
  ctx.fill();
  ctx.strokeStyle = palette.cardBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

export function drawQuoteCard(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: QuoteCardConfig,
  assets: QuoteRenderAssets = {}
): void {
  drawBackdrop(ctx, width, height, config, assets);

  const isDark = config.surface === "dark";
  const palette = getCardPalette(config.surface);
  const fontStack = getFontStack(config.fontStyle);
  const uiFont = "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  const isTall = config.aspect === "4:5";
  const isSquare = config.aspect === "1:1";

  const marginX = isTall ? 88 : isSquare ? 96 : 120;
  const cardW = width - marginX * 2;
  const innerPadX = isTall ? 60 : 58;
  const innerPadY = isTall ? 60 : 52;
  const contentW = cardW - innerPadX * 2;

  const quoteText = config.quote.trim() || "Write a quote, customer review, or insight...";

  if (config.template === "social") {
    const bodyFontSize = isTall ? 34 : isSquare ? 31 : 28;
    const bodyLineHeight = Math.round(bodyFontSize * 1.48);

    ctx.font = `400 ${bodyFontSize}px ${fontStack}`;
    const lines = wrapTextLines(ctx, quoteText, contentW);

    const headerH = 68;
    const bodyTopGap = 28;
    const bodyH = lines.length * bodyLineHeight;
    const timestampGap = config.timestamp.trim() ? 28 : 0;
    const timestampH = config.timestamp.trim() ? 24 : 0;
    const metricsGap = config.showMetrics ? 24 : 0;
    const metricsH = config.showMetrics ? 34 : 0;

    const cardH = Math.min(
      height - 96,
      innerPadY * 2 +
        headerH +
        bodyTopGap +
        bodyH +
        timestampGap +
        timestampH +
        metricsGap +
        metricsH
    );

    const cardX = Math.round((width - cardW) / 2);
    const cardY = Math.round((height - cardH) / 2);

    drawCardShell(
      ctx,
      cardX,
      cardY,
      cardW,
      cardH,
      config.cardRadius,
      config.shadowDepth,
      palette
    );

    // Clip inner content so long quotes never overflow the card
    ctx.save();
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, config.cardRadius);
    ctx.clip();

    const contentX = cardX + innerPadX;
    let cursorY = cardY + innerPadY;

    // Header: Avatar + Name + Verified + Handle
    const avatarR = 30;
    drawAvatar(
      ctx,
      contentX + avatarR,
      cursorY + avatarR,
      avatarR,
      config.authorName,
      config.accentColor,
      isDark,
      assets.avatarImage
    );

    const textStartX = contentX + avatarR * 2 + 18;
    const displayName = config.authorName.trim() || "Creator Name";
    ctx.font = `700 23px ${uiFont}`;
    ctx.fillStyle = palette.ink;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(displayName, textStartX, cursorY + 7);

    if (config.verified) {
      const nameW = ctx.measureText(displayName).width;
      drawVerifiedBadge(
        ctx,
        textStartX + nameW + 16,
        cursorY + 19,
        10,
        config.accentColor
      );
    }

    const handleText = config.handle.trim() || "@handle";
    ctx.font = `400 17px ${uiFont}`;
    ctx.fillStyle = palette.muted;
    ctx.fillText(handleText, textStartX, cursorY + 37);

    // Subtle accent dot / badge top-right
    ctx.save();
    ctx.fillStyle = config.accentColor;
    ctx.globalAlpha = 0.22;
    ctx.beginPath();
    ctx.arc(cardX + cardW - innerPadX - 6, cursorY + 20, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(cardX + cardW - innerPadX - 6, cursorY + 20, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    cursorY += headerH + bodyTopGap;

    // Quote Body
    ctx.font = `400 ${bodyFontSize}px ${fontStack}`;
    ctx.fillStyle = palette.ink;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    for (const line of lines) {
      ctx.fillText(line, contentX, cursorY);
      cursorY += bodyLineHeight;
    }

    // Timestamp
    if (config.timestamp.trim()) {
      cursorY += timestampGap - 6;
      ctx.font = `500 16px ${uiFont}`;
      ctx.fillStyle = palette.subtle;
      ctx.fillText(config.timestamp.trim(), contentX, cursorY);
      cursorY += timestampH;
    }

    // Engagement Metrics
    if (config.showMetrics) {
      cursorY += 12;
      ctx.strokeStyle = palette.divider;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(contentX, cursorY);
      ctx.lineTo(cardX + cardW - innerPadX, cursorY);
      ctx.stroke();

      cursorY += 22;
      const metricY = cursorY + 4;
      let mx = contentX;

      ctx.font = `600 16px ${uiFont}`;
      ctx.fillStyle = palette.muted;
      ctx.textBaseline = "middle";

      // Likes
      drawHeartIcon(ctx, mx + 9, metricY, 17, palette.muted);
      mx += 26;
      ctx.fillText(config.likes || "0", mx, metricY);
      mx += ctx.measureText(config.likes || "0").width + 36;

      // Reposts
      drawRepostIcon(ctx, mx + 9, metricY, 17, palette.muted);
      mx += 28;
      ctx.fillText(config.reposts || "0", mx, metricY);
      mx += ctx.measureText(config.reposts || "0").width + 36;

      // Replies
      drawReplyIcon(ctx, mx + 9, metricY, 17, palette.muted);
      mx += 26;
      ctx.fillText(config.replies || "0", mx, metricY);
    }

    ctx.restore();
    return;
  }

  if (config.template === "testimonial") {
    const bodyFontSize = isTall ? 34 : isSquare ? 31 : 27;
    const bodyLineHeight = Math.round(bodyFontSize * 1.5);

    ctx.font = `400 ${bodyFontSize}px ${fontStack}`;
    const lines = wrapTextLines(ctx, quoteText, contentW);

    const topRowH = 44;
    const bodyTopGap = 28;
    const bodyH = lines.length * bodyLineHeight;
    const dividerGap = 32;
    const footerH = 60;

    const cardH = Math.min(
      height - 96,
      innerPadY * 2 + topRowH + bodyTopGap + bodyH + dividerGap + footerH
    );

    const cardX = Math.round((width - cardW) / 2);
    const cardY = Math.round((height - cardH) / 2);

    drawCardShell(
      ctx,
      cardX,
      cardY,
      cardW,
      cardH,
      config.cardRadius,
      config.shadowDepth,
      palette
    );

    ctx.save();
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, config.cardRadius);
    ctx.clip();

    // Decorative oversized quote glyph in top-right corner
    ctx.save();
    ctx.font = "700 156px Georgia, 'Times New Roman', serif";
    ctx.fillStyle = config.accentColor;
    ctx.globalAlpha = isDark ? 0.2 : 0.16;
    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    ctx.fillText("“", cardX + cardW - innerPadX + 12, cardY + innerPadY - 34);
    ctx.restore();

    const contentX = cardX + innerPadX;
    let cursorY = cardY + innerPadY;

    // 5-Star Rating
    const rating = Math.max(1, Math.min(5, Math.round(config.rating)));
    const starR = 13;
    const starGap = 32;
    const emptyStarColor = isDark
      ? "rgba(255, 245, 235, 0.16)"
      : "rgba(20, 16, 14, 0.14)";
    for (let i = 0; i < 5; i++) {
      drawStar(
        ctx,
        contentX + starR + i * starGap,
        cursorY + 20,
        starR,
        i < rating,
        config.accentColor,
        emptyStarColor
      );
    }

    cursorY += topRowH + bodyTopGap;

    // Testimonial Quote Body
    ctx.font = `400 ${bodyFontSize}px ${fontStack}`;
    ctx.fillStyle = palette.ink;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    for (const line of lines) {
      ctx.fillText(line, contentX, cursorY);
      cursorY += bodyLineHeight;
    }

    // Divider
    cursorY += 16;
    ctx.strokeStyle = palette.divider;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(contentX, cursorY);
    ctx.lineTo(cardX + cardW - innerPadX, cursorY);
    ctx.stroke();

    // Customer Footer
    cursorY += 22;
    const avatarR = 26;
    drawAvatar(
      ctx,
      contentX + avatarR,
      cursorY + avatarR,
      avatarR,
      config.authorName,
      config.accentColor,
      isDark,
      assets.avatarImage
    );

    const metaX = contentX + avatarR * 2 + 16;
    ctx.font = `700 21px ${uiFont}`;
    ctx.fillStyle = palette.ink;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(config.authorName.trim() || "Customer Name", metaX, cursorY + 4);

    ctx.font = `500 16px ${uiFont}`;
    ctx.fillStyle = palette.muted;
    ctx.fillText(
      config.role.trim() || config.handle.trim() || "Verified Customer",
      metaX,
      cursorY + 31
    );

    ctx.restore();
    return;
  }

  // Minimal Pull-Quote template
  const bodyFontSize = isTall ? 42 : isSquare ? 38 : 34;
  const bodyLineHeight = Math.round(bodyFontSize * 1.42);
  const pullContentW = contentW - 36;

  ctx.font = `600 ${bodyFontSize}px ${fontStack}`;
  const lines = wrapTextLines(ctx, quoteText, pullContentW);

  const accentBarH = 6;
  const bodyTopGap = 32;
  const bodyH = lines.length * bodyLineHeight;
  const footerGap = 34;
  const footerH = 44;

  const cardH = Math.min(
    height - 96,
    innerPadY * 2 + accentBarH + bodyTopGap + bodyH + footerGap + footerH
  );
  const cardX = Math.round((width - cardW) / 2);
  const cardY = Math.round((height - cardH) / 2);

  drawCardShell(
    ctx,
    cardX,
    cardY,
    cardW,
    cardH,
    config.cardRadius,
    config.shadowDepth,
    palette
  );

  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, config.cardRadius);
  ctx.clip();

  const contentX = cardX + innerPadX + 12;
  let cursorY = cardY + innerPadY;

  // Accent bar
  drawRoundedRect(ctx, contentX, cursorY, 56, accentBarH, 3);
  ctx.fillStyle = config.accentColor;
  ctx.fill();

  cursorY += accentBarH + bodyTopGap;

  // Pull-Quote Text
  ctx.font = `600 ${bodyFontSize}px ${fontStack}`;
  ctx.fillStyle = palette.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  for (const line of lines) {
    ctx.fillText(line, contentX, cursorY);
    cursorY += bodyLineHeight;
  }

  cursorY += footerGap;

  // Attribution Footer with mini avatar
  const miniR = 18;
  drawAvatar(
    ctx,
    contentX + miniR,
    cursorY + miniR,
    miniR,
    config.authorName,
    config.accentColor,
    isDark,
    assets.avatarImage
  );

  const attrX = contentX + miniR * 2 + 14;
  const namePart = config.authorName.trim() || "Author";
  const subPart = config.role.trim() || config.handle.trim();

  ctx.font = `700 18px ${uiFont}`;
  ctx.fillStyle = palette.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(namePart, attrX, cursorY + miniR);

  if (subPart) {
    const nameW = ctx.measureText(namePart).width;
    ctx.font = `400 17px ${uiFont}`;
    ctx.fillStyle = palette.muted;
    ctx.fillText(` · ${subPart}`, attrX + nameW, cursorY + miniR);
  }

  ctx.restore();
}

export async function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  const objectUrl = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Failed to decode image file."));
    };
    img.src = objectUrl;
  });
}

export async function exportQuoteCardPng(
  config: QuoteCardConfig,
  assets: QuoteRenderAssets = {},
  scale = 2
): Promise<{ blob: Blob; url: string; width: number; height: number }> {
  const dims = getQuoteDimensions(config.aspect);
  const outW = Math.round(dims.width * scale);
  const outH = Math.round(dims.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context unavailable.");
  }

  ctx.scale(scale, scale);
  drawQuoteCard(ctx, dims.width, dims.height, config, assets);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("PNG export failed."))),
      "image/png"
    );
  });

  return {
    blob,
    url: URL.createObjectURL(blob),
    width: outW,
    height: outH,
  };
}

export async function copyQuoteCardToClipboard(
  config: QuoteCardConfig,
  assets: QuoteRenderAssets = {},
  scale = 2
): Promise<void> {
  if (
    typeof navigator === "undefined" ||
    !navigator.clipboard ||
    typeof ClipboardItem === "undefined"
  ) {
    throw new Error("Clipboard image copy is not supported in this browser.");
  }

  const { blob, url } = await exportQuoteCardPng(config, assets, scale);
  URL.revokeObjectURL(url);
  await navigator.clipboard.write([
    new ClipboardItem({
      "image/png": blob,
    }),
  ]);
}
