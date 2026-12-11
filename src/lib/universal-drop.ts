import type { ToolId } from "@/types/workbench";

export type UniversalDropKind =
  | "image"
  | "video"
  | "audio"
  | "pdf"
  | "subtitle"
  | "text";

export interface UniversalDropMatch {
  kind: UniversalDropKind;
  kindLabel: string;
  extension: string;
  totalBytes: number;
  formattedSize: string;
  fileCount: number;
  primaryName: string;
  toolIds: ToolId[];
}

export interface FileLike {
  name: string;
  type: string;
  size: number;
}

const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|avif|svg|bmp|ico|heic|heif)$/i;
const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v|mkv|ogv|avi)$/i;
const AUDIO_EXT_RE = /\.(mp3|wav|m4a|ogg|flac|aac|opus)$/i;
const SUBTITLE_EXT_RE = /\.(srt|vtt)$/i;
const PDF_EXT_RE = /\.pdf$/i;

const KIND_LABELS: Record<UniversalDropKind, string> = {
  image: "Image",
  video: "Video",
  audio: "Audio",
  pdf: "PDF Document",
  subtitle: "Subtitles",
  text: "Text & Script",
};

// Ordered by recommendation; every tool listed accepts the dropped payload directly.
const TOOLS_BY_KIND: Record<UniversalDropKind, ToolId[]> = {
  image: [
    "beautifier",
    "image-compress",
    "watermark-guard",
    "annotator-studio",
    "palette-lab",
    "carousel-studio",
    "quote-studio",
    "media-kit",
  ],
  video: [
    "video-trimmer",
    "gif-maker",
    "caption-burner",
    "thumbnail-studio",
  ],
  audio: ["audiogram-studio", "silence-trimmer"],
  pdf: ["pdf-studio"],
  subtitle: ["caption-burner", "teleprompter"],
  text: [
    "teleprompter",
    "carousel-studio",
    "quote-studio",
    "code-snapshot",
    "thread-splitter",
    "headline-scorer",
  ],
};

export function detectUniversalDropKind(file: FileLike): UniversalDropKind {
  const mime = (file.type || "").toLowerCase();
  const name = file.name || "";

  if (mime === "application/pdf" || PDF_EXT_RE.test(name)) return "pdf";
  if (SUBTITLE_EXT_RE.test(name)) return "subtitle";
  if (mime.startsWith("image/") || IMAGE_EXT_RE.test(name)) return "image";
  if (mime.startsWith("video/") || VIDEO_EXT_RE.test(name)) return "video";
  if (mime.startsWith("audio/") || AUDIO_EXT_RE.test(name)) return "audio";
  return "text";
}

export function extractFileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) return "FILE";
  return name.slice(dot + 1).toUpperCase().slice(0, 8);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return unitIndex === 0
    ? `${Math.round(value)} ${units[unitIndex]}`
    : `${value.toFixed(value >= 10 ? 1 : 2)} ${units[unitIndex]}`;
}

export function matchUniversalDropFiles(
  files: FileLike[]
): UniversalDropMatch | null {
  const [first] = files;
  if (!first) return null;

  const kind = detectUniversalDropKind(first);
  const totalBytes = files.reduce(
    (sum, item) => sum + (Number.isFinite(item.size) ? item.size : 0),
    0
  );

  return {
    kind,
    kindLabel: KIND_LABELS[kind],
    extension: extractFileExtension(first.name),
    totalBytes,
    formattedSize: formatFileSize(totalBytes),
    fileCount: files.length,
    primaryName: first.name,
    toolIds: [...TOOLS_BY_KIND[kind]],
  };
}
