export type OutputImageFormat = "image/webp" | "image/jpeg" | "image/png";

export interface ProcessedImageResult {
  blob: Blob;
  url: string;
  width: number;
  height: number;
  originalBytes: number;
  outputBytes: number;
  savingsPercent: number;
  format: OutputImageFormat;
  filename: string;
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  );
  const value = bytes / Math.pow(1024, idx);
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}

export function extensionForFormat(format: OutputImageFormat): string {
  switch (format) {
    case "image/webp":
      return "webp";
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
  }
}

export async function processImageLocally(
  file: File,
  options: {
    format: OutputImageFormat;
    quality: number; // 0.1 to 1.0
    maxWidth?: number;
    grayscale?: boolean;
    brightness?: number; // 50..150, default 100
    contrast?: number; // 50..150, default 100
    customFilename?: string;
  }
): Promise<ProcessedImageResult> {
  const bitmap = await createImageBitmap(file);
  const scale =
    options.maxWidth && bitmap.width > options.maxWidth
      ? options.maxWidth / bitmap.width
      : 1;

  const targetWidth = Math.max(1, Math.round(bitmap.width * scale));
  const targetHeight = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw new Error("Canvas 2D context unavailable in this browser.");
  }

  if (options.format === "image/jpeg") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, targetWidth, targetHeight);
  }

  const filters: string[] = [];
  if (options.grayscale) filters.push("grayscale(100%)");
  if (options.brightness && options.brightness !== 100) {
    filters.push(`brightness(${options.brightness}%)`);
  }
  if (options.contrast && options.contrast !== 100) {
    filters.push(`contrast(${options.contrast}%)`);
  }
  if (filters.length > 0) {
    ctx.filter = filters.join(" ");
  }

  ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
  bitmap.close();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result);
        else reject(new Error("Failed to encode image locally."));
      },
      options.format,
      options.format === "image/png" ? undefined : options.quality
    );
  });

  const baseName =
    options.customFilename?.trim().replace(/\.[^.]+$/, "") ||
    file.name.replace(/\.[^.]+$/, "") ||
    "image";
  const ext = extensionForFormat(options.format);
  const savings =
    file.size > 0 ? Math.round(((file.size - blob.size) / file.size) * 100) : 0;

  return {
    blob,
    url: URL.createObjectURL(blob),
    width: targetWidth,
    height: targetHeight,
    originalBytes: file.size,
    outputBytes: blob.size,
    savingsPercent: savings,
    format: options.format,
    filename: options.customFilename?.trim()
      ? `${baseName}.${ext}`
      : `${baseName}-local.${ext}`,
  };
}

export interface BasicMetadataReport {
  name: string;
  mimeType: string;
  sizeBytes: number;
  lastModified: string;
  width: number;
  height: number;
  hasExifMarker: boolean;
}

export async function inspectImageMetadata(
  file: File
): Promise<BasicMetadataReport> {
  const [bitmap, buffer] = await Promise.all([
    createImageBitmap(file),
    file.slice(0, 65536).arrayBuffer(),
  ]);

  const bytes = new Uint8Array(buffer);
  // Check for JPEG APP1 (0xFF 0xE1 "Exif") or PNG tEXt/eXIf chunk markers
  let hasExifMarker = false;
  const ascii = new TextDecoder("latin1").decode(bytes);
  if (
    ascii.includes("Exif") ||
    ascii.includes("eXIf") ||
    ascii.includes("http://ns.adobe.com/xap")
  ) {
    hasExifMarker = true;
  }

  const report: BasicMetadataReport = {
    name: file.name,
    mimeType: file.type || "unknown",
    sizeBytes: file.size,
    lastModified: new Date(file.lastModified).toISOString().split("T")[0],
    width: bitmap.width,
    height: bitmap.height,
    hasExifMarker,
  };

  bitmap.close();
  return report;
}
