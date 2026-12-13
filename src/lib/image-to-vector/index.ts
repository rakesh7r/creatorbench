export type VectorPath = { d: string; fill: string };

// VTracer optimize=1 emits a flat path list. Keep only geometry and solid fills.
export function readPaths(svg: string): VectorPath[] {
  return Array.from(svg.matchAll(/<path d="([MmLlCcZz0-9., -]+)" fill="(#[\da-fA-F]{6})"\/>/g),
    ([, d, fill]) => ({ d, fill: fill.toLowerCase() }));
}

export function paintPaths(paths: VectorPath[], palette: Record<string, string>, overrides: Record<number, string>) {
  return paths.map(({ d, fill }, index) => ({ d, fill: overrides[index] ?? palette[fill] ?? fill }));
}

export function vectorSvg(width: number, height: number, paths: VectorPath[]) {
  if (![width, height].every(n => Number.isSafeInteger(n) && n > 0) || !paths.length) {
    throw new Error("No artwork to export.");
  }
  const body = paths.map(({ d, fill }) => {
    if (!/^[Mm][MmLlCcZz0-9., -]+$/.test(d) || !/^#[\da-f]{6}$/i.test(fill)) {
      throw new Error("Invalid path or color. Reset the trace and try again.");
    }
    return `<path d="${d}" fill="${fill}"/>`;
  }).join("\n");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">\n${body}\n</svg>`;
}

export function traceSize(width: number, height: number) {
  if (width * height > 32_000_000) throw new Error("Choose an image under 32 megapixels or crop it first.");
  const scale = Math.min(1, 1536 / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export const defaultTrace = { monochrome: false, colors: 12, threshold: 128, smoothing: 40, noise: 4 };

export async function traceRaster(pixels: ImageData, settings: typeof defaultTrace, signal: AbortSignal) {
  const { trace } = await import("@pixagram/vtracer/inline");
  signal.throwIfAborted();
  const { monochrome, colors, threshold, smoothing, noise } = settings;
  const svg = await trace(pixels, {
    clustering: monochrome ? "binary" : "color",
    binaryThreshold: threshold,
    maxColors: colors,
    filterSpeckle: noise,
    mode: smoothing === 0 ? "polygon" : "spline",
    cornerThreshold: smoothing * 1.5,
    simplify: smoothing / 50,
    alphaThreshold: 127,
    optimize: 1,
  }, { signal });
  const message = "Too much detail. Increase noise removal or try a smaller image.";
  if (svg.length > 8_000_000) throw new Error(message);
  const paths = readPaths(svg);
  if (paths.length > 5000) throw new Error(message);
  if (!paths.length) throw new Error(monochrome
    ? "No dark shapes found. Raise the threshold or switch to color."
    : "No shapes found. Reduce noise removal or choose an image with visible artwork.");
  return paths;
}
