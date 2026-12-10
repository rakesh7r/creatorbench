// @ts-expect-error Native Node tests import TypeScript with explicit extensions.
import { parseChapterList, parseChapterTime, sortChapters } from "./chapter-builder.ts";

export const OVERLAY_WIDTH = 1920;
export const OVERLAY_HEIGHT = 1080;
export const FAST_PREVIEW_SECONDS = 5;
export const MIN_BAR_HEIGHT = 4;
export const MAX_BAR_HEIGHT = 64;

export interface OverlayStyle {
  placement: "top" | "bottom";
  height: number;
  accent: string;
  track: string;
  pill: boolean;
  labels: boolean;
}

export const DEFAULT_OVERLAY_STYLE: OverlayStyle = {
  placement: "bottom",
  height: 22,
  accent: "#f6d477",
  track: "#65778f",
  pill: true,
  labels: true,
};

export interface OverlaySegment {
  start: number;
  end: number;
  title: string;
  offset: number;
  fraction: number;
}

interface OverlayTimeline {
  duration: number;
  segments: OverlaySegment[];
}

export function parseOverlayTimeline(chapterText: string, durationText: string): OverlayTimeline | null {
  const duration = parseChapterTime(durationText);
  if (duration === null || duration <= 0) return null;

  const chapters = sortChapters(parseChapterList(chapterText)).filter(({ start }, index, sorted) =>
    start < duration && start !== sorted[index - 1]?.start,
  );
  if (!chapters.length && chapterText.trim()) return null;
  if (chapters[0]?.start !== 0) {
    chapters.unshift({ start: 0, title: chapters.length ? "Intro" : "Reading timer" });
  }

  const segments = chapters.map(({ start, title }, index) => {
    const end = chapters[index + 1]?.start ?? duration;
    return { start, end, title, offset: start / duration, fraction: (end - start) / duration };
  });
  return { duration, segments };
}

export function clampOverlayTime(seconds: number, duration: number): number {
  if (!Number.isFinite(duration) || duration <= 0 || Number.isNaN(seconds)) return 0;
  return Math.min(duration, Math.max(0, seconds));
}

export function getActiveChapter(timeline: OverlayTimeline, seconds: number): OverlaySegment | undefined {
  const time = clampOverlayTime(seconds, timeline.duration);
  return timeline.segments.findLast(({ start }) => start <= time);
}

export function drawProgressBarOverlay(
  ctx: CanvasRenderingContext2D,
  timeline: OverlayTimeline | null,
  style: OverlayStyle,
  seconds: number,
) {
  ctx.clearRect(0, 0, OVERLAY_WIDTH, OVERLAY_HEIGHT);
  if (!timeline) return;

  const margin = 40;
  const barWidth = OVERLAY_WIDTH - margin * 2;
  const barHeight = Math.min(MAX_BAR_HEIGHT, Math.max(MIN_BAR_HEIGHT, style.height));
  const top = style.placement === "top";
  const y = top ? margin : OVERLAY_HEIGHT - margin - barHeight;
  const textY = top ? y + barHeight + 16 : y - 16;
  const time = clampOverlayTime(seconds, timeline.duration);
  const active = getActiveChapter(timeline, time);

  ctx.save();
  ctx.font = "600 27px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = top ? "top" : "bottom";
  ctx.lineWidth = 4;
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#141521";

  for (const segment of timeline.segments) {
    const slotWidth = barWidth * segment.fraction;
    const halfGap = timeline.segments.length > 1 ? Math.min(4, slotWidth / 4) : 0;
    const x = margin + barWidth * segment.offset + halfGap;
    const width = slotWidth - 2 * halfGap;
    const progress = clampOverlayTime(time - segment.start, segment.end - segment.start) / (segment.end - segment.start);

    ctx.beginPath();
    ctx.roundRect(x, y, width, barHeight, style.pill ? Math.min(width, barHeight) / 2 : 0);
    ctx.fillStyle = style.track;
    ctx.fill();

    if (progress > 0) {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = style.accent;
      ctx.fillRect(x, y, width * progress, barHeight);
      ctx.restore();
    }

    if (style.labels && segment.title && width >= 40) {
      ctx.fillStyle = segment === active ? style.accent : "#ffffff";
      ctx.strokeText(segment.title, x + 2, textY, width - 4);
      ctx.fillText(segment.title, x + 2, textY, width - 4);
    }
  }
  ctx.restore();
}

function createOverlayContext() {
  const canvas = document.createElement("canvas");
  canvas.width = OVERLAY_WIDTH;
  canvas.height = OVERLAY_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("The browser could not create a 2D canvas.");
  return ctx;
}

export async function exportOverlayPng(timeline: OverlayTimeline, style: OverlayStyle, seconds: number) {
  const ctx = createOverlayContext();
  drawProgressBarOverlay(ctx, timeline, style, seconds);
  return new Promise<Blob>((resolve, reject) => {
    ctx.canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("The browser could not encode the PNG."));
    }, "image/png");
  });
}

export async function exportOverlayWebm(
  timeline: OverlayTimeline,
  style: OverlayStyle,
  fastPreview: boolean,
  signal: AbortSignal,
) {
  const ctx = createOverlayContext();
  const mimeType = typeof MediaRecorder !== "undefined" && typeof ctx.canvas.captureStream === "function"
    ? ["video/webm;codecs=vp9", "video/webm;codecs=vp8"].find((type) => MediaRecorder.isTypeSupported(type))
    : undefined;
  if (!mimeType) throw new Error("WebM recording is unavailable in this browser.");
  if (document.hidden) throw new Error("Keep this tab visible while recording.");
  signal.throwIfAborted();

  const duration = fastPreview ? Math.min(FAST_PREVIEW_SECONDS, timeline.duration) : timeline.duration;
  drawProgressBarOverlay(ctx, timeline, style, 0);
  const stream = ctx.canvas.captureStream(30);
  let frame = 0;
  let cleanup = () => {};

  try {
    const recorder = new MediaRecorder(stream, { mimeType });
    return await new Promise<Blob>((resolve, reject) => {
      const chunks: Blob[] = [];
      const abort = () => reject(signal.reason);
      const checkVisibility = () => {
        if (document.hidden) reject(new Error("The tab was hidden during recording. Keep it visible and try again."));
      };
      signal.addEventListener("abort", abort, { once: true });
      document.addEventListener("visibilitychange", checkVisibility);
      cleanup = () => {
        signal.removeEventListener("abort", abort);
        document.removeEventListener("visibilitychange", checkVisibility);
        if (recorder.state !== "inactive") recorder.stop();
      };
      recorder.ondataavailable = ({ data }) => {
        if (data.size) chunks.push(data);
      };
      recorder.onerror = () => reject(new Error("The browser could not record the WebM."));
      recorder.onstop = () => {
        if (chunks.length) resolve(new Blob(chunks, { type: "video/webm" }));
        else reject(new Error("The recording contained no video frames."));
      };

      recorder.start(1000);
      const start = performance.now();
      let endFrameAt: number | undefined;
      function tick(now: number) {
        try {
          if (endFrameAt !== undefined && now - endFrameAt >= 1000 / 30) {
            recorder.stop();
            return;
          }

          const elapsed = (now - start) / 1000;
          drawProgressBarOverlay(ctx, timeline, style, elapsed / duration * timeline.duration);
          if (elapsed >= duration) endFrameAt ??= now;
          frame = requestAnimationFrame(tick);
        } catch (error) {
          reject(error);
        }
      }
      frame = requestAnimationFrame(tick);
    });
  } finally {
    cancelAnimationFrame(frame);
    try {
      cleanup();
    } finally {
      stream.getTracks().forEach((track) => track.stop());
    }
  }
}
