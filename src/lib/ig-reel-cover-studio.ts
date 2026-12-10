export const REEL_WIDTH = 1080;
export const REEL_HEIGHT = 1920;

export type GridRatio = "3:4" | "1:1";

interface CoverRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function gridCrop(ratio: GridRatio): CoverRect {
  const height = ratio === "3:4" ? 1440 : REEL_WIDTH;
  return { x: 0, y: (REEL_HEIGHT - height) / 2, width: REEL_WIDTH, height };
}

export function gridTextSafeBounds(ratio: GridRatio): CoverRect {
  const crop = gridCrop(ratio);
  return { x: 64, y: crop.y + 48, width: crop.width - 128, height: crop.height - 96 };
}

export function isTextGridSafe(bounds: CoverRect, ratio: GridRatio): boolean {
  const safe = gridTextSafeBounds(ratio);
  return bounds.x >= safe.x && bounds.y >= safe.y &&
    bounds.x + bounds.width <= safe.x + safe.width &&
    bounds.y + bounds.height <= safe.y + safe.height;
}

export function clampTextOffset(offset: number, bounds: CoverRect, ratio: GridRatio): number {
  const safe = gridTextSafeBounds(ratio);
  const min = offset + safe.y - bounds.y;
  const max = offset + safe.y + safe.height - bounds.y - bounds.height;
  return min <= max ? Math.min(max, Math.max(min, offset)) : (min + max) / 2;
}

type PillStyle = "none" | "light" | "dark";

interface Typography {
  alignment: "center" | "left";
  anchor: number;
  family: "sans-serif" | "Georgia, serif";
  fontSize: number;
  weight: number;
  pill: PillStyle;
  scrim: number;
}

export const COVER_PRESETS = {
  "Bold Center Pill": { alignment: "center", anchor: 960, family: "sans-serif", fontSize: 104, weight: 900, pill: "light", scrim: 25 },
  "Editorial Minimal": { alignment: "left", anchor: 960, family: "Georgia, serif", fontSize: 94, weight: 400, pill: "none", scrim: 30 },
  "Top-Subhead + Hook": { alignment: "left", anchor: 700, family: "sans-serif", fontSize: 96, weight: 800, pill: "dark", scrim: 50 },
  "Gradient Scrim": { alignment: "left", anchor: 1260, family: "sans-serif", fontSize: 104, weight: 800, pill: "none", scrim: 75 },
} as const satisfies Record<string, Typography>;

export type CoverPreset = keyof typeof COVER_PRESETS;

export interface CoverDesign extends Typography {
  headline: string;
  kicker: string;
  offset: number;
}

export interface CoverBackdrop {
  image: CanvasImageSource;
  width: number;
  height: number;
}

function wrapHeadline(text: string, maxWidth: number, measure: (text: string) => number) {
  return text.trim().split(/\n/).flatMap((paragraph) => {
    const lines: string[] = [];
    let line = "";
    for (const word of paragraph.trim().split(/\s+/)) {
      const next = line ? line + " " + word : word;
      if (line && measure(next) > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    return [...lines, line];
  });
}

export function renderReelCover(
  ctx: CanvasRenderingContext2D,
  design: CoverDesign,
  backdrop: CoverBackdrop | null,
): CoverRect | null {
  ctx.save();
  const gradient = ctx.createLinearGradient(0, 0, REEL_WIDTH, REEL_HEIGHT);
  gradient.addColorStop(0, "#24203e");
  gradient.addColorStop(0.53, "#723957");
  gradient.addColorStop(1, "#da8053");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, REEL_WIDTH, REEL_HEIGHT);

  if (backdrop) {
    const scale = Math.max(REEL_WIDTH / backdrop.width, REEL_HEIGHT / backdrop.height);
    const width = backdrop.width * scale;
    const height = backdrop.height * scale;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(backdrop.image, (REEL_WIDTH - width) / 2, (REEL_HEIGHT - height) / 2, width, height);
  }

  const scrim = ctx.createLinearGradient(0, 0, 0, REEL_HEIGHT);
  const strength = design.scrim / 100;
  scrim.addColorStop(0, "transparent");
  scrim.addColorStop(design.anchor < REEL_HEIGHT / 2 ? 0.35 : 0.65, `rgba(0, 0, 0, ${strength * 0.85})`);
  scrim.addColorStop(1, `rgba(0, 0, 0, ${strength})`);
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, REEL_WIDTH, REEL_HEIGHT);

  const safe = gridTextSafeBounds("3:4");
  const paddingX = design.pill === "none" ? 8 : 32;
  const paddingY = design.pill === "none" ? 6 : 12;
  const maxWidth = safe.width - paddingX * 2;
  const headlineFont = `${design.weight} ${design.fontSize}px ${design.family}`;
  const kickerFont = "700 38px sans-serif";

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = headlineFont;
  const lines = design.headline.trim()
    ? wrapHeadline(design.headline, maxWidth, (line) => ctx.measureText(line).width)
    : [];
  const kicker = design.kicker.trim().replace(/\s+/g, " ");
  const rows = [
    ...(kicker ? [{ text: kicker, font: kickerFont, size: 38, kicker: true }] : []),
    ...lines.map((text) => ({ text, font: headlineFont, size: design.fontSize, kicker: false })),
  ].map((row) => {
    ctx.font = row.font;
    const metrics = ctx.measureText(row.text);
    const ascent = Math.max(row.size * 0.8, metrics.actualBoundingBoxAscent);
    const descent = Math.max(row.size * 0.2, metrics.actualBoundingBoxDescent);
    return { ...row, width: Math.min(maxWidth, metrics.width) + paddingX * 2, height: ascent + descent + paddingY * 2, ascent };
  });

  if (!rows.length) {
    ctx.restore();
    return null;
  }

  const rowGap = 8;
  const height = rows.reduce((sum, row) => sum + row.height, 0) + rowGap * (rows.length - 1);
  const width = Math.max(...rows.map((row) => row.width));
  const left = design.alignment === "center" ? (REEL_WIDTH - width) / 2 : safe.x;
  const top = design.anchor + design.offset - height / 2;
  let y = top;
  ctx.lineJoin = "round";
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#19121e";

  for (const row of rows) {
    const x = design.alignment === "center" ? (REEL_WIDTH - row.width) / 2 : safe.x;
    const baseline = y + paddingY + row.ascent;
    ctx.font = row.font;
    if (design.pill !== "none" && row.text) {
      ctx.fillStyle = design.pill === "light" ? "#fff0bf" : "#19121e";
      ctx.beginPath();
      ctx.roundRect(x, y, row.width, row.height, row.height / 2);
      ctx.fill();
    } else {
      ctx.strokeText(row.text, x + paddingX, baseline, maxWidth);
    }
    ctx.fillStyle = design.pill === "light" ? "#19121e" : row.kicker ? "#ffe19a" : "#ffffff";
    ctx.fillText(row.text, x + paddingX, baseline, maxWidth);
    y += row.height + rowGap;
  }

  ctx.restore();
  return { x: left, y: top, width, height };
}

export function drawGridCrop(ctx: CanvasRenderingContext2D, cover: CanvasImageSource, ratio: GridRatio) {
  const { x, y, width, height } = gridCrop(ratio);
  ctx.drawImage(cover, x, y, width, height, 0, 0, width, height);
}
