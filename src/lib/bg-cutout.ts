type RGB = readonly [number, number, number];

export interface Point {
  x: number;
  y: number;
}

export interface MaskEdit {
  mask: Uint8Array;
  spill?: { key: RGB; amount: number; tolerance: number };
}

export type Backdrop =
  | { kind: "transparent" }
  | { kind: "solid"; color: string }
  | { kind: "gradient"; start: string; end: string }
  | { kind: "image"; image: HTMLImageElement };

export interface Finish {
  feather: number;
  outline: number;
  outlineColor: string;
}

export function canvasContext(canvas: HTMLCanvasElement, width: number, height: number) {
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser could not open a 2D canvas.");
  return context;
}

export function readPhoto(image: HTMLImageElement) {
  const { naturalWidth, naturalHeight } = image;
  const scale = Math.min(1, 4096 / Math.max(naturalWidth, naturalHeight), Math.sqrt(12_000_000 / (naturalWidth * naturalHeight)));
  const width = Math.max(1, Math.floor(naturalWidth * scale));
  const height = Math.max(1, Math.floor(naturalHeight * scale));
  const context = canvasContext(document.createElement("canvas"), width, height);
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, width, height);
  return { pixels: context.getImageData(0, 0, width, height), canvas: context.canvas, resized: scale < 1 };
}

export function parseColor(color: string): RGB {
  const rgb = Number.parseInt(color.slice(1), 16);
  return [rgb >> 16, (rgb >> 8) & 255, rgb & 255];
}

function pixelIndex({ width, height }: ImageData, { x, y }: Point) {
  return Math.max(0, Math.min(height - 1, Math.floor(y))) * width +
    Math.max(0, Math.min(width - 1, Math.floor(x)));
}

export function sampleColor(source: ImageData, point: Point) {
  const offset = pixelIndex(source, point) * 4;
  if (!source.data[offset + 3]) return null;
  const rgb = source.data.subarray(offset, offset + 3);
  return "#" + Array.from(rgb, (value) => value.toString(16).padStart(2, "0")).join("");
}

function colorDistance(data: Uint8ClampedArray, offset: number, key: RGB) {
  return (data[offset] - key[0]) ** 2 +
    (data[offset + 1] - key[1]) ** 2 +
    (data[offset + 2] - key[2]) ** 2;
}

export function wandMask(source: ImageData, mask: Uint8Array, point: Point, tolerance: number) {
  const color = sampleColor(source, point);
  if (!color) return mask;

  const key = parseColor(color);
  const limit = 3 * (255 * tolerance / 100) ** 2;
  const { width, height, data } = source;
  const next = mask.slice();
  const seen = new Uint8Array(mask.length);
  const queue = new Uint32Array(mask.length);
  let head = 0;
  let tail = 0;
  let changed = false;

  function visit(index: number) {
    if (seen[index]) return;
    seen[index] = 1;
    const offset = index * 4;
    if (data[offset + 3] && colorDistance(data, offset, key) <= limit) {
      queue[tail++] = index;
      changed ||= next[index] > 0;
      next[index] = 0;
    }
  }

  visit(pixelIndex(source, point));
  while (head < tail) {
    const index = queue[head++];
    const x = index % width;
    if (x > 0) visit(index - 1);
    if (x < width - 1) visit(index + 1);
    if (index >= width) visit(index - width);
    if (index < width * (height - 1)) visit(index + width);
  }
  return changed ? next : mask;
}

export function keyMask(source: ImageData, edit: MaskEdit, color: string, tolerance: number, amount: number): MaskEdit {
  const key = parseColor(color);
  const next = edit.mask.slice();
  const cutoff = 255 * tolerance / 100;
  const transition = Math.max(4, cutoff * 0.2);
  let changed = false;

  for (let i = 0; i < next.length; i++) {
    const offset = i * 4;
    if (!source.data[offset + 3] || !next[i]) continue;
    const distance = Math.sqrt(colorDistance(source.data, offset, key) / 3);
    const alpha = Math.round(255 * Math.max(0, Math.min(1, (distance - cutoff) / transition)));
    if (alpha < next[i]) {
      next[i] = alpha;
      changed = true;
    }
  }

  const previous = edit.spill;
  let spill = previous;
  if (key[0] !== key[1] || key[1] !== key[2]) {
    spill = amount ? { key, amount, tolerance } : undefined;
  }
  const sameSpill = previous === spill || (previous && spill && previous.amount === spill.amount &&
    previous.tolerance === spill.tolerance && previous.key.every((channel, index) => channel === spill.key[index]));
  if (!changed && sameSpill) return edit;
  return {
    mask: changed ? next : edit.mask,
    spill,
  };
}

export function paintMask(
  target: Uint8Array,
  base: Uint8Array,
  width: number,
  from: Point,
  to: Point,
  radius: number,
  softness: number,
  restore: boolean,
) {
  const left = Math.max(0, Math.floor(Math.min(from.x, to.x) - radius));
  const right = Math.min(width - 1, Math.ceil(Math.max(from.x, to.x) + radius));
  const top = Math.max(0, Math.floor(Math.min(from.y, to.y) - radius));
  const bottom = Math.min(target.length / width - 1, Math.ceil(Math.max(from.y, to.y) + radius));
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthSquared = dx * dx + dy * dy;
  const falloff = Math.max(1, radius * softness / 100);
  let changed = false;

  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const offsetX = x + 0.5 - from.x;
      const offsetY = y + 0.5 - from.y;
      const along = lengthSquared ? Math.max(0, Math.min(1, (offsetX * dx + offsetY * dy) / lengthSquared)) : 0;
      const distance = Math.hypot(offsetX - dx * along, offsetY - dy * along);
      if (distance >= radius) continue;

      const index = y * width + x;
      const weight = Math.min(1, (radius - distance) / falloff);
      const value = Math.round(base[index] + ((restore ? 255 : 0) - base[index]) * weight);
      const next = restore ? Math.max(target[index], value) : Math.min(target[index], value);
      changed ||= next !== target[index];
      target[index] = next;
    }
  }
  return changed;
}

function blurMask(source: Uint8Array, width: number, height: number, radius: number) {
  const horizontal = new Uint8Array(source.length);
  const blurred = new Uint8Array(source.length);
  const box = radius * 2 + 1;

  function pass(input: Uint8Array, output: Uint8Array, lines: number, size: number, stride: number, lineStride: number) {
    for (let line = 0; line < lines; line++) {
      const start = line * lineStride;
      const at = (index: number) => input[start + Math.max(0, Math.min(size - 1, index)) * stride];
      let sum = 0;
      for (let offset = -radius; offset <= radius; offset++) sum += at(offset);
      for (let index = 0; index < size; index++) {
        output[start + index * stride] = Math.round(sum / box);
        sum += at(index + radius + 1) - at(index - radius);
      }
    }
  }

  pass(source, horizontal, height, width, 1, width);
  pass(horizontal, blurred, width, height, width, 1);
  return blurred;
}

// Two directional passes approximate Euclidean distance in thirds of a pixel.
function subjectDistance(alpha: Uint8Array, width: number, height: number) {
  const distance = new Uint16Array(alpha.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      let value = alpha[i] >= 96 ? 0 : 65535;
      if (x > 0) value = Math.min(value, distance[i - 1] + 3);
      if (y > 0) {
        value = Math.min(value, distance[i - width] + 3);
        if (x > 0) value = Math.min(value, distance[i - width - 1] + 4);
        if (x + 1 < width) value = Math.min(value, distance[i - width + 1] + 4);
      }
      distance[i] = value;
    }
  }
  for (let y = height - 1; y >= 0; y--) {
    for (let x = width - 1; x >= 0; x--) {
      const i = y * width + x;
      let value = distance[i];
      if (x + 1 < width) value = Math.min(value, distance[i + 1] + 3);
      if (y + 1 < height) {
        value = Math.min(value, distance[i + width] + 3);
        if (x > 0) value = Math.min(value, distance[i + width - 1] + 4);
        if (x + 1 < width) value = Math.min(value, distance[i + width + 1] + 4);
      }
      distance[i] = value;
    }
  }
  return distance;
}

function projectMask(mask: Uint8Array, sourceWidth: number, width: number, height: number) {
  if (width * height === mask.length && width === sourceWidth) return mask;

  const projected = new Uint8Array(width * height);
  const scaleX = sourceWidth / width;
  const sourceHeight = mask.length / sourceWidth;
  const scaleY = sourceHeight / height;
  for (let y = 0; y < height; y++) {
    const sy = Math.max(0, (y + 0.5) * scaleY - 0.5);
    const row = Math.floor(sy);
    const rowAfter = Math.min(row + 1, sourceHeight - 1);
    const fy = sy - row;
    for (let x = 0; x < width; x++) {
      const sx = Math.max(0, (x + 0.5) * scaleX - 0.5);
      const col = Math.floor(sx);
      const colAfter = Math.min(col + 1, sourceWidth - 1);
      const fx = sx - col;
      const top = mask[row * sourceWidth + col] * (1 - fx) + mask[row * sourceWidth + colAfter] * fx;
      const bottom = mask[rowAfter * sourceWidth + col] * (1 - fx) + mask[rowAfter * sourceWidth + colAfter] * fx;
      projected[y * width + x] = Math.round(top * (1 - fy) + bottom * fy);
    }
  }
  return projected;
}

function drawBackdrop(ctx: CanvasRenderingContext2D, backdrop: Backdrop, width: number, height: number) {
  if (backdrop.kind === "transparent") return;
  ctx.save();
  ctx.globalCompositeOperation = "destination-over";
  if (backdrop.kind === "image") {
    const { naturalWidth, naturalHeight } = backdrop.image;
    const scale = Math.max(width / naturalWidth, height / naturalHeight);
    const w = naturalWidth * scale;
    const h = naturalHeight * scale;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(backdrop.image, (width - w) / 2, (height - h) / 2, w, h);
  } else {
    if (backdrop.kind === "gradient") {
      const gradient = ctx.createLinearGradient(0, 0, width, height);
      gradient.addColorStop(0, backdrop.start);
      gradient.addColorStop(1, backdrop.end);
      ctx.fillStyle = gradient;
    } else {
      ctx.fillStyle = backdrop.color;
    }
    ctx.fillRect(0, 0, width, height);
  }
  ctx.restore();
}

export function renderCutout(
  canvas: HTMLCanvasElement,
  source: ImageData,
  sourceWidth: number,
  edit: MaskEdit,
  finish: Finish,
  backdrop: Backdrop,
) {
  const { width, height, data } = source;
  const ctx = canvasContext(canvas, width, height);
  const scale = Math.max(width, height) / Math.max(sourceWidth, edit.mask.length / sourceWidth);
  const mask = projectMask(edit.mask, sourceWidth, width, height);
  const radius = Math.round(finish.feather * scale);
  const feathered = radius ? blurMask(mask, width, height, radius) : mask;
  const alpha = new Uint8Array(mask.length);
  for (let i = 0; i < alpha.length; i++) {
    // Feather inward to avoid bringing keyed background colors back into the subject.
    alpha[i] = Math.round(Math.min(mask[i], feathered[i]) * data[i * 4 + 3] / 255);
  }

  const outline = finish.outline * scale;
  const distance = outline ? subjectDistance(alpha, width, height) : null;
  const border = parseColor(finish.outlineColor);
  const { spill } = edit;
  const key = spill?.key ?? [0, 0, 0];
  const keyMean = (key[0] + key[1] + key[2]) / 3;
  const red = key[0] - keyMean;
  const green = key[1] - keyMean;
  const blue = key[2] - keyMean;
  const chroma = red * red + green * green + blue * blue;
  const spillRadius = Math.max(24, (spill?.tolerance ?? 0) * 4.5);
  const output = ctx.createImageData(width, height);

  for (let i = 0; i < alpha.length; i++) {
    const offset = i * 4;
    const coverage = alpha[i] / 255;
    const stroke = distance ? Math.max(0, Math.min(1, outline + 0.5 - distance[i] / 3)) * (1 - coverage) : 0;
    const opacity = coverage + stroke;
    if (!opacity) continue;

    let spillStrength = 0;
    if (spill && chroma && coverage) {
      const proximity = Math.max(0, 1 - Math.sqrt(colorDistance(data, offset, key) / 3) / spillRadius);
      const projection = (data[offset] * red + data[offset + 1] * green + data[offset + 2] * blue) / chroma;
      spillStrength = Math.max(0, projection) * proximity * spill.amount / 100;
    }

    output.data[offset] = (Math.max(0, Math.min(255, data[offset] - red * spillStrength)) * coverage + border[0] * stroke) / opacity;
    output.data[offset + 1] = (Math.max(0, Math.min(255, data[offset + 1] - green * spillStrength)) * coverage + border[1] * stroke) / opacity;
    output.data[offset + 2] = (Math.max(0, Math.min(255, data[offset + 2] - blue * spillStrength)) * coverage + border[2] * stroke) / opacity;
    output.data[offset + 3] = opacity * 255;
  }

  ctx.putImageData(output, 0, 0);
  drawBackdrop(ctx, backdrop, width, height);
}

export function encodeCutout(canvas: HTMLCanvasElement, type: "image/png" | "image/webp") {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob?.type === type) resolve(blob);
      else reject(new Error(type === "image/webp" ? "This browser cannot export WebP. Choose PNG." : "Could not create the PNG."));
    }, type, 0.95);
  });
}
