export interface SwatchColor {
  hex: string;
  rgb: string;
  sharePercent: number;
}

function toHex(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, "0")
    .toUpperCase();
}

export async function extractPaletteFromImage(
  file: File,
  maxColors = 6
): Promise<SwatchColor[]> {
  const bitmap = await createImageBitmap(file);
  const sampleSize = 64;
  const canvas = document.createElement("canvas");
  canvas.width = sampleSize;
  canvas.height = sampleSize;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw new Error("Canvas context unavailable.");
  }

  ctx.drawImage(bitmap, 0, 0, sampleSize, sampleSize);
  bitmap.close();

  const { data } = ctx.getImageData(0, 0, sampleSize, sampleSize);
  const buckets = new Map<
    string,
    { rSum: number; gSum: number; bSum: number; count: number }
  >();

  let totalPixels = 0;
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 128) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    // Quantize to 24-step buckets for clean dominant clusters
    const qr = Math.round(r / 28) * 28;
    const qg = Math.round(g / 28) * 28;
    const qb = Math.round(b / 28) * 28;
    const key = `${qr},${qg},${qb}`;
    const bucket = buckets.get(key) ?? { rSum: 0, gSum: 0, bSum: 0, count: 0 };
    bucket.rSum += r;
    bucket.gSum += g;
    bucket.bSum += b;
    bucket.count += 1;
    buckets.set(key, bucket);
    totalPixels += 1;
  }

  const sorted = Array.from(buckets.values()).sort((a, b) => b.count - a.count);
  const selected: Array<{ r: number; g: number; b: number; count: number }> = [];

  for (const item of sorted) {
    const r = Math.round(item.rSum / item.count);
    const g = Math.round(item.gSum / item.count);
    const b = Math.round(item.bSum / item.count);

    // Ensure visual separation between picked swatches
    const tooClose = selected.some(
      (s) => Math.hypot(s.r - r, s.g - g, s.b - b) < 42
    );
    if (!tooClose) {
      selected.push({ r, g, b, count: item.count });
    }
    if (selected.length >= maxColors) break;
  }

  return selected.map((c) => ({
    hex: `#${toHex(c.r)}${toHex(c.g)}${toHex(c.b)}`,
    rgb: `rgb(${c.r}, ${c.g}, ${c.b})`,
    sharePercent: totalPixels > 0 ? Math.max(1, Math.round((c.count / totalPixels) * 100)) : 0,
  }));
}

function parseHexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const srgb = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
}

export interface ContrastReport {
  ratio: number;
  aaNormal: boolean;
  aaLarge: boolean;
  aaaNormal: boolean;
}

export function calculateWcagContrast(
  fgHex: string,
  bgHex: string
): ContrastReport | null {
  const fg = parseHexToRgb(fgHex);
  const bg = parseHexToRgb(bgHex);
  if (!fg || !bg) return null;

  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  const ratio = (lighter + 0.05) / (darker + 0.05);

  return {
    ratio: Number(ratio.toFixed(2)),
    aaNormal: ratio >= 4.5,
    aaLarge: ratio >= 3.0,
    aaaNormal: ratio >= 7.0,
  };
}
