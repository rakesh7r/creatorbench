import { drawCoverImage } from "./creator-canvas";
import { buildFaviconZip } from "./favicon-studio";

type Rect = { x: number; y: number; width: number; height: number };

export const PODCAST_LAYOUTS = {
  cover: {
    width: 3000,
    height: 3000,
    label: { x: 192, y: 180, width: 2616, height: 140 },
    portrait: { x: 192, y: 380, width: 2616, height: 1550 },
    title: { x: 192, y: 2030, width: 2616, height: 770 },
  },
  episode: {
    width: 1280,
    height: 720,
    label: { x: 56, y: 60, width: 610, height: 64 },
    portrait: { x: 720, y: 56, width: 504, height: 532 },
    title: { x: 56, y: 166, width: 610, height: 380 },
    number: { x: 56, y: 610, width: 610, height: 56 },
    durationSafeZone: { x: 1056, y: 610, width: 224, height: 110 },
  },
} as const;

export type PodcastFormat = keyof typeof PODCAST_LAYOUTS;

export const YOUTUBE_EPISODE_TITLE_LIMIT = 100;

export const PODCAST_PNG_NAMES = {
  cover: "podcast-cover.png",
  episode: "episode-thumbnail.png",
} as const;

export const PODCAST_THEMES = [
  { name: "Night Session", background: "#14132B", shade: "#353065", accent: "#D0BFFF" },
  { name: "Warm Tape", background: "#2D1817", shade: "#74362C", accent: "#FFD28E" },
  { name: "Evergreen", background: "#0E231F", shade: "#215149", accent: "#B5F1C8" },
  { name: "Blue Note", background: "#111D35", shade: "#244A70", accent: "#AADFFF" },
] as const;

export type PodcastDesign = {
  showName: string;
  hook: string;
  episodeNumber: string;
  theme: (typeof PODCAST_THEMES)[number];
  hostPhoto?: HTMLImageElement;
  guestPhoto?: HTMLImageElement;
};

function singleLine(text: string) {
  return text.trim().replace(/\s+/g, " ");
}

function cleanEpisodeNumber(value: string) {
  const number = Number(value);
  return /^\d+$/.test(value.trim()) && Number.isSafeInteger(number) && number > 0 ? String(number) : "";
}

export function formatPodcastEpisodeTitle(hook: string, showName: string, episodeNumber: string) {
  const guestHook = singleLine(hook);
  const show = singleLine(showName);
  const episode = cleanEpisodeNumber(episodeNumber);
  return guestHook && show && episode ? `${guestHook} | ${show} Ep. ${episode}` : "";
}

function fillRect(ctx: CanvasRenderingContext2D, rect: Rect, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
}

function drawText(ctx: CanvasRenderingContext2D, rect: Rect, text: string, maxSize: number, color: string) {
  // Text stays in its assigned rectangle even with unusual glyph metrics.
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.width, rect.height);
  ctx.clip();
  ctx.fillStyle = color;
  ctx.textBaseline = "middle";

  const words = text.split(" ");
  for (let size = maxSize; size >= 1; size = Math.floor(size * 0.9)) {
    ctx.font = `800 ${size}px system-ui, sans-serif`;
    const lines: string[] = [];
    let line = "";
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > rect.width) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    lines.push(line);

    const lineHeight = size * 1.12;
    if (lines.length * lineHeight > rect.height || lines.some((line) => ctx.measureText(line).width > rect.width)) continue;
    const top = rect.y + (rect.height - lines.length * lineHeight) / 2;
    lines.forEach((line, index) => ctx.fillText(line, rect.x, top + (index + 0.5) * lineHeight));
    break;
  }
  ctx.restore();
}

function drawPortrait(ctx: CanvasRenderingContext2D, rect: Rect, theme: PodcastDesign["theme"], photo?: HTMLImageElement) {
  fillRect(ctx, rect, theme.shade);
  if (photo) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(rect.x, rect.y, rect.width, rect.height);
    ctx.clip();
    ctx.translate(rect.x, rect.y);
    drawCoverImage(ctx, photo, rect.width, rect.height, 0.5, 0.35);
    ctx.restore();
    return;
  }

  const unit = Math.min(rect.width, rect.height) / 15;
  const bars = [1.5, 3, 5, 7, 4, 2.5, 1];
  bars.forEach((height, index) => {
    fillRect(ctx, {
      x: rect.x + rect.width / 2 + (index - 3.5) * unit * 1.45,
      y: rect.y + (rect.height - height * unit) / 2,
      width: unit,
      height: height * unit,
    }, theme.accent);
  });
}

export function renderPodcastArtwork(
  canvas: HTMLCanvasElement,
  format: PodcastFormat,
  design: PodcastDesign,
  scale = 1,
) {
  const layout = PODCAST_LAYOUTS[format];
  canvas.width = Math.round(layout.width * scale);
  canvas.height = Math.round(layout.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("The browser could not open a canvas for the artwork.");

  ctx.scale(canvas.width / layout.width, canvas.height / layout.height);
  ctx.imageSmoothingQuality = "high";
  const { theme } = design;
  const background = ctx.createLinearGradient(0, 0, layout.width, layout.height);
  background.addColorStop(0, theme.shade);
  background.addColorStop(0.8, theme.background);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, layout.width, layout.height);

  const show = singleLine(design.showName) || "Your Podcast";
  if (format === "cover") {
    drawText(ctx, layout.label, "THE PODCAST", 100, theme.accent);
    drawPortrait(ctx, layout.portrait, theme, design.hostPhoto ?? design.guestPhoto);
    drawText(ctx, layout.title, show, 410, "#ffffff");
  } else {
    const { label, portrait, title, number } = PODCAST_LAYOUTS.episode;
    fillRect(ctx, label, theme.accent);
    drawText(ctx, { ...label, x: label.x + 16, width: label.width - 32 }, show, 36, theme.background);
    drawPortrait(ctx, portrait, theme, design.guestPhoto ?? design.hostPhoto);
    drawText(ctx, title, singleLine(design.hook) || "Your episode hook", 120, "#ffffff");
    drawText(ctx, number, `EP. ${cleanEpisodeNumber(design.episodeNumber) || "—"}`, 38, theme.accent);
  }
}

export function encodePodcastPng(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error("The artwork could not be encoded as PNG.")),
      "image/png",
    );
  });
}

export function buildPodcastZip(cover: Blob, episode: Blob) {
  return buildFaviconZip([
    { name: PODCAST_PNG_NAMES.cover, blob: cover },
    { name: PODCAST_PNG_NAMES.episode, blob: episode },
  ]);
}
