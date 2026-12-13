import type { IncomingPayload, ToolId, UniversalDropKind } from "@/types/workbench";

export type { UniversalDropKind } from "@/types/workbench";

export const UNIVERSAL_DROP_ACCEPT =
  "image/*,video/*,audio/*,.txt,.md,.csv,text/csv,.srt,.vtt,.json,application/json,.pdf,application/pdf";

export function getIncomingFiles({ files, file }: IncomingPayload): File[] {
  if (files?.length) return files;
  return file ? [file] : [];
}

export interface UniversalDropMatch {
  kind: UniversalDropKind;
  kindLabel: string;
  extension: string;
  totalBytes: number;
  formattedSize: string;
  fileCount: number;
  primaryName: string;
  toolIds: ToolId[];
  legacyToolIds: ToolId[];
  multiFileToolIds: ToolId[];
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
  json: "JSON",
  text: "Text & Script",
};

// Ordered by recommendation; every tool listed accepts the dropped payload directly.
const TOOLS_BY_KIND: Record<UniversalDropKind, ToolId[]> = {
  image: [
    "beautifier",
    "interactive-demo-builder",
    "bg-cutout",
    "image-compress",
    "batch-image",
    "watermark-guard",
    "annotator-studio",
    "yt-thumbnail-designer",
    "before-after",
    "device-mockup-3d-video",
    "palette-lab",
    "tiktok-slideshow-maker",
    "ig-grid-planner",
    "shortform-safezone-checker",
    "carousel-studio",
    "quote-studio",
    "media-kit",
    "ig-story-highlight-studio",
    "yt-channel-banner-studio",
    "yt-endscreen-template",
    "yt-subscribe-watermark",
    "yt-playlist-cover-factory",
    "yt-podcast-cover-kit",
    "yt-community-post-studio",
    "yt-premiere-countdown-slate",
    "x-profile-banner-simulator",
    "screen-studio",
    "sponsor-invoice",
  ],
  video: [
    "text-video-editor",
    "auto-caption-studio",
    "interactive-demo-builder",
    "screen-studio",
    "video-trimmer",
    "yt-shorts-extractor",
    "video-compressor-social",
    "device-mockup-3d-video",
    "video-audio-extractor",
    "gif-maker",
    "shortform-safezone-checker",
    "hook-retention-timer",
    "chapter-builder",
  ],
  audio: [
    "audio-master",
    "text-video-editor",
    "audiogram-studio",
    "silence-trimmer",
    "video-audio-extractor",
    "tiktok-slideshow-maker",
  ],
  pdf: ["pdf-editor-studio", "pdf-studio"],
  subtitle: ["auto-caption-studio", "teleprompter"],
  json: ["ig-grid-planner", "device-mockup-3d-video", "interactive-demo-builder"],
  text: ["teleprompter", "carousel-studio", "quote-studio", "code-snapshot"],
};

const LEGACY_TOOLS_BY_KIND: Record<UniversalDropKind, ToolId[]> = {
  image: [
    "social-resize",
    "device-mockup",
    "thumbnail-studio",
    "ig-panorama-splitter",
    "ig-reel-cover-studio",
    "x-media-grid-composer",
    "og-studio",
    "favicon-studio",
  ],
  video: ["caption-burner", "thumbnail-studio", "ig-reel-cover-studio", "yt-midroll-ad-planner"],
  audio: ["yt-midroll-ad-planner"],
  pdf: [],
  subtitle: ["caption-burner", "yt-transcript-cleaner"],
  json: ["launch-planner"],
  text: ["thread-splitter", "headline-scorer", "yt-transcript-cleaner", "qr-studio"],
};

const MULTI_IMAGE_TOOLS: ToolId[] = [
  "interactive-demo-builder",
  "batch-image",
  "tiktok-slideshow-maker",
  "ig-grid-planner",
  "before-after",
];

export function detectUniversalDropKind(file: FileLike): UniversalDropKind {
  const mime = file.type.split(";", 1)[0].trim().toLowerCase();
  const name = file.name || "";

  if (mime === "application/pdf" || PDF_EXT_RE.test(name)) return "pdf";
  if (mime === "text/vtt" || mime === "application/x-subrip" || SUBTITLE_EXT_RE.test(name)) return "subtitle";
  if (mime === "application/json" || /\.json$/i.test(name)) return "json";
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
  const csv = kind === "text" && (/\.csv$/i.test(first.name) || /^text\/csv(?:;|$)/i.test(first.type));
  const tools = TOOLS_BY_KIND[kind];
  const toolIds = kind === "image" && files.length > 1
    ? [...MULTI_IMAGE_TOOLS, ...tools.filter((id) => !MULTI_IMAGE_TOOLS.includes(id))]
    : [...tools];
  if (files.length === 1) {
    if (csv) toolIds.unshift("bulk-design-studio");
    if (kind === "pdf") toolIds.splice(1, 0, "ocr-studio");
    if (kind === "image" && (/\.(png|jpe?g|webp)$/i.test(first.name) || /^image\/(png|jpeg|webp)(;|$)/i.test(first.type))) {
      toolIds.splice(1, 0, "image-to-vector", "ocr-studio");
    }
  }
  const multiFileToolIds: ToolId[] = kind === "image"
    ? [...MULTI_IMAGE_TOOLS, "x-media-grid-composer"]
    : kind === "pdf" ? ["pdf-editor-studio", "pdf-studio"] : [];
  const totalBytes = files.reduce(
    (sum, item) => sum + (Number.isFinite(item.size) ? item.size : 0),
    0
  );

  return {
    kind,
    kindLabel: csv ? "CSV table" : KIND_LABELS[kind],
    extension: extractFileExtension(first.name),
    totalBytes,
    formattedSize: formatFileSize(totalBytes),
    fileCount: files.length,
    primaryName: first.name,
    toolIds,
    legacyToolIds: [...LEGACY_TOOLS_BY_KIND[kind]],
    multiFileToolIds,
  };
}
