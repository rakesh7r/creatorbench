import { createStep } from "./model";

export function mediaKind(file: File) {
  if (file.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|avif|svg|bmp|ico|heic|heif)$/i.test(file.name)) {
    return "image";
  }
  if (file.type.startsWith("video/") || /\.(mp4|webm)$/i.test(file.name)) return "video";
  return null;
}

export function decodeImage(src: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = src;
  return image.decode().then(() => image);
}

export async function readScreenshot(file: File) {
  const result = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("The file could not be read."));
    reader.readAsDataURL(file);
  });
  const image = await decodeImage(result);
  return stepFromSource(image, file.name, image.naturalWidth, image.naturalHeight);
}

export function stepFromSource(source: CanvasImageSource, name: string, width: number, height: number) {
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 3840 / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx || !width || !height) throw new Error("The frame could not be read.");
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return createStep(name, canvas.toDataURL("image/png"), canvas.width, canvas.height);
}
