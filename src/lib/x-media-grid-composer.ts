import { buildFaviconZip } from "./favicon-studio";

interface Size {
  width: number;
  height: number;
}

export interface MediaFocus {
  x: number;
  y: number;
  zoom: number;
}

export type MediaExportFormat = "png" | "jpg";
export const DEFAULT_MEDIA_FOCUS: MediaFocus = { x: 0.5, y: 0.5, zoom: 1 };
export const MAX_MEDIA_ZOOM = 4;

const landscape = 16 / 9;
const tall = 7 / 8;

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export function getMediaGrid(count: number, naturalRatio = landscape) {
  switch (count) {
    case 1:
      return { columns: [1], rows: 1, ratios: [clamp(naturalRatio, 3 / 4, 2)] };
    case 2:
      return { columns: [1, 1], rows: 1, ratios: [tall, tall] };
    case 3:
      // The left image spans both rows, so its width is 7/8 of the full height.
      return { columns: [tall, landscape / 2], rows: 2, ratios: [tall, landscape, landscape] };
    case 4:
      return { columns: [1, 1], rows: 2, ratios: [landscape, landscape, landscape, landscape] };
    default:
      throw new RangeError("An X media grid needs one to four images.");
  }
}

export function getMediaCrop(source: Size, ratio: number, { x, y, zoom }: MediaFocus) {
  const scale = Math.min(source.width / ratio, source.height) / clamp(zoom, 1, MAX_MEDIA_ZOOM);
  const width = Math.min(source.width, scale * ratio);
  const height = Math.min(source.height, scale);

  return {
    x: clamp(source.width * x - width / 2, 0, source.width - width),
    y: clamp(source.height * y - height / 2, 0, source.height - height),
    width,
    height,
  };
}

export function mediaSlotFilename(index: number, format: MediaExportFormat) {
  return `x-slot-${index + 1}.${format}`;
}

export function buildMediaGridZip(images: readonly Blob[], format: MediaExportFormat) {
  return buildFaviconZip(images.map((blob, index) => ({ blob, name: mediaSlotFilename(index, format) })));
}
