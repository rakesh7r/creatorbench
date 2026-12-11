import { loadImage } from "./marks";

export type Signature = { id: string; label: string; image: string; aspect: number };
export const signatureFonts = {
  Cursive: '"Snell Roundhand", "Brush Script MT", "Segoe Script", cursive',
  Serif: 'Georgia, "Times New Roman", serif',
};
const storageKey = "localkit.pdf-editor-studio.signatures";

export function readSignatures(): Signature[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    if (!Array.isArray(saved)) return [];
    return saved.filter((item): item is Signature => item && typeof item.id === "string" &&
      typeof item.label === "string" && typeof item.aspect === "number" && Number.isFinite(item.aspect) &&
      item.aspect > 0 && typeof item.image === "string" && item.image.startsWith("data:image/png;base64,"));
  } catch {
    return [];
  }
}

export function writeSignatures(signatures: Signature[]) {
  localStorage.setItem(storageKey, JSON.stringify(signatures));
}

export function captureSignature(canvas: HTMLCanvasElement, label: string): Signature {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas drawing is unavailable.");
  const { width, height } = canvas;
  const { data } = ctx.getImageData(0, 0, width, height);
  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!data[(y * width + x) * 4 + 3]) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < left) throw new Error("Add a signature or initials first.");
  const trimmed = document.createElement("canvas");
  trimmed.width = right - left + 5;
  trimmed.height = bottom - top + 5;
  trimmed.getContext("2d")?.drawImage(canvas, left, top, right - left + 1, bottom - top + 1,
    2, 2, right - left + 1, bottom - top + 1);
  return {
    id: crypto.randomUUID(), label, image: trimmed.toDataURL("image/png"),
    aspect: trimmed.width / trimmed.height,
  };
}

export function typeSignature(text: string, style: keyof typeof signatureFonts) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas drawing is unavailable.");
  const font = `${style === "Serif" ? "italic " : ""}100px ${signatureFonts[style]}`;
  ctx.font = font;
  canvas.width = Math.ceil(ctx.measureText(text).width) + 50;
  canvas.height = 160;
  ctx.font = font;
  ctx.fillStyle = "#172842";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 25, 80);
  return captureSignature(canvas, text);
}

export async function uploadSignature(file: File) {
  const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (header.join(",") !== "137,80,78,71,13,10,26,10") throw new Error("Choose a transparent PNG.");
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
    return captureSignature(canvas, file.name.replace(/\.png$/i, ""));
  } finally {
    URL.revokeObjectURL(url);
  }
}
