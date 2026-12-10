import { drawCoverImage } from "./creator-canvas";
import { extensionForFormat, type OutputImageFormat } from "./image-processor";

export const BATCH_IMAGE_LIMIT = 100;
export const BATCH_IMAGE_ACCEPT =
  "image/png,image/jpeg,image/webp,image/avif,image/gif,.png,.jpg,.jpeg,.webp,.avif,.gif";
export const DEFAULT_FILENAME_PATTERN = "{name}-opt";

export type BatchResizeRule =
  | { mode: "original" }
  | { mode: "max-width"; width: number }
  | { mode: "cover"; width: number; height: number }
  | { mode: "scale"; percent: number };

export interface BatchImageRules {
  format: OutputImageFormat;
  quality: number;
  resize: BatchResizeRule;
  watermark: string;
}

interface ImageDimensions {
  width: number;
  height: number;
}

interface BatchImageJob {
  file: File;
  filename: string;
}

interface ZipEntry {
  filename: string;
  blob: Blob;
}

export type BatchImageOutcome =
  | (ZipEntry & ImageDimensions & { status: "done" })
  | { status: "error"; message: string };

export function isBatchImage(file: File) {
  return /\.(png|jpe?g|webp|avif|gif)$/i.test(file.name) ||
    /^image\/(png|jpeg|webp|avif|gif)$/i.test(file.type);
}

export function batchImageFilenames(
  files: readonly Pick<File, "name">[],
  pattern: string,
  format: OutputImageFormat,
): string[] {
  const used = new Set<string>();
  const extension = extensionForFormat(format);
  return files.map((file, index) => {
    const original = file.name.replace(/\.[^.]+$/, "") || "image";
    const number = String(index + 1);
    const expanded = (pattern.trim() || DEFAULT_FILENAME_PATTERN).replace(
      /\{(name|0*n)\}/g,
      (_, token: string) => token === "name" ? original : number.padStart(token.length, "0"),
    );
    const clean = expanded.normalize("NFC")
      .replace(/[<>:"/\\|?*\p{Cc}]/gu, "_")
      .replace(/^[.\s]+|[.\s]+$/g, "");
    // Sixty code points leave room for the extension and a collision suffix within 255 UTF-8 bytes.
    let stem = Array.from(clean).slice(0, 60).join("").replace(/[.\s]+$/g, "") || "image";
    if (/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(stem)) stem = `_${stem}`;
    let filename = `${stem}.${extension}`;
    for (let suffix = 2; used.has(filename.toLowerCase()); suffix++) {
      filename = `${stem}-${suffix}.${extension}`;
    }
    used.add(filename.toLowerCase());
    return filename;
  });
}

export function batchImageDimensions(
  { width, height }: ImageDimensions,
  rule: BatchResizeRule,
): ImageDimensions {
  if (rule.mode === "cover") return { width: rule.width, height: rule.height };
  const scale = rule.mode === "max-width" ? Math.min(1, rule.width / width)
    : rule.mode === "scale" ? rule.percent / 100 : 1;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

async function openImage(file: File) {
  try {
    return await createImageBitmap(file);
  } catch {
    throw new Error("This image is damaged or its format is unsupported by this browser.");
  }
}

async function encodeImage(
  dimensions: ImageDimensions,
  draw: (ctx: CanvasRenderingContext2D) => void,
  format: OutputImageFormat,
  quality?: number,
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = dimensions.width;
  canvas.height = dimensions.height;
  try {
    if (canvas.width !== dimensions.width || canvas.height !== dimensions.height) {
      throw new Error("These output dimensions are too large for Canvas.");
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is unavailable for this image size.");
    ctx.imageSmoothingQuality = "high";
    draw(ctx);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, format, quality));
    if (!blob || !blob.size) throw new Error("Could not encode this image. Try a smaller output size.");
    if (blob.type !== format) throw new Error("This browser cannot encode the selected format.");
    return blob;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export async function inspectBatchImage(file: File) {
  const bitmap = await openImage(file);
  try {
    const { width, height } = bitmap;
    const scale = Math.min(1, 160 / Math.max(width, height));
    const size = { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
    const thumbnail = await encodeImage(size, (ctx) => {
      ctx.drawImage(bitmap, 0, 0, size.width, size.height);
    }, "image/png");
    return { width, height, thumbnail };
  } finally {
    bitmap.close();
  }
}

async function processBatchImage(file: File, rules: BatchImageRules) {
  const bitmap = await openImage(file);
  try {
    const dimensions = batchImageDimensions(bitmap, rules.resize);
    const { width, height } = dimensions;
    const blob = await encodeImage(dimensions, (ctx) => {
      if (rules.format === "image/jpeg") {
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, width, height);
      }
      if (rules.resize.mode === "cover") drawCoverImage(ctx, bitmap, width, height);
      else ctx.drawImage(bitmap, 0, 0, width, height);

      const watermark = rules.watermark.trim();
      if (watermark) {
        const edge = Math.min(width, height);
        const margin = edge * 0.035;
        const fontSize = edge * 0.045;
        ctx.font = `600 ${fontSize}px sans-serif`;
        ctx.textAlign = "right";
        ctx.textBaseline = "bottom";
        ctx.fillStyle = "rgba(255, 255, 255, 0.68)";
        ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
        ctx.shadowBlur = fontSize * 0.14;
        ctx.fillText(watermark, width - margin, height - margin, width - margin * 2);
      }
    }, rules.format, rules.format === "image/png" ? undefined : rules.quality);
    return { ...dimensions, blob };
  } finally {
    bitmap.close();
  }
}

export async function processImageBatch(
  jobs: readonly BatchImageJob[],
  rules: BatchImageRules,
  onProgress: (outcome: BatchImageOutcome, index: number) => void,
  signal: AbortSignal,
) {
  for (const [index, { file, filename }] of jobs.entries()) {
    if (signal.aborted) return;
    let outcome: BatchImageOutcome;
    try {
      const result = await processBatchImage(file, rules);
      outcome = { status: "done", filename, ...result };
    } catch (error) {
      outcome = {
        status: "error",
        message: error instanceof Error ? error.message : "Could not process this image.",
      };
    }
    if (signal.aborted) return;
    onProgress(outcome, index);
  }
}

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) {
    value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  }
  return value;
});

async function blobCrc32(blob: Blob, signal?: AbortSignal) {
  let crc = 0xffffffff;
  for (let offset = 0; offset < blob.size; offset += 1024 * 1024) {
    signal?.throwIfAborted();
    const bytes = new Uint8Array(await blob.slice(offset, offset + 1024 * 1024).arrayBuffer());
    for (let index = 0; index < bytes.length; index++) {
      crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ bytes[index]) & 0xff];
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

// shortcut: classic single-volume ZIP limits, add ZIP64 if batches larger than 4 GB are needed.
export async function createStoredZip(entries: readonly ZipEntry[], signal?: AbortSignal): Promise<Blob> {
  const encoder = new TextEncoder();
  const files = entries.map((entry) => ({ ...entry, name: encoder.encode(entry.filename) }));
  const directorySize = files.reduce((size, { name }) => size + 46 + name.length, 0);
  const directoryOffset = files.reduce((size, { name, blob }) => size + 30 + name.length + blob.size, 0);
  if (files.length >= 0xffff || directoryOffset + directorySize + 22 >= 0xffffffff) {
    throw new Error("This ZIP would exceed 4 GB. Export a smaller batch.");
  }

  const contents: BlobPart[] = [];
  const directory = new Uint8Array(directorySize);
  let fileOffset = 0;
  let headerOffset = 0;

  for (const { filename, name, blob } of files) {
    if (!name.length || name.length > 0xffff || /[/:\\\p{Cc}]/u.test(filename) || /^\.{1,2}$/.test(filename)) {
      throw new Error("Invalid ZIP filename.");
    }
    signal?.throwIfAborted();
    const crc = await blobCrc32(blob, signal);

    const local = new Uint8Array(30 + name.length);
    const view = new DataView(local.buffer);
    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, 10, true); // ZIP 1.0 supports stored files.
    view.setUint16(6, 0x0800, true); // UTF-8 filenames.
    view.setUint16(12, 0x0021, true); // January 1, 1980 in DOS date format.
    view.setUint32(14, crc, true);
    view.setUint32(18, blob.size, true);
    view.setUint32(22, blob.size, true);
    view.setUint16(26, name.length, true);
    local.set(name, 30);
    contents.push(local, blob);

    const central = new DataView(directory.buffer, headerOffset, 46);
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 20, true);
    directory.set(local.subarray(4, 28), headerOffset + 6);
    central.setUint32(42, fileOffset, true);
    directory.set(name, headerOffset + 46);
    fileOffset += local.length + blob.size;
    headerOffset += 46 + name.length;
  }

  signal?.throwIfAborted();
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, directoryOffset, true);
  return new Blob([...contents, directory, end.buffer], { type: "application/zip" });
}
