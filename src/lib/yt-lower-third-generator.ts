export const LOWER_THIRD_WIDTH = 1920;
export const LOWER_THIRD_HEIGHT = 1080;
export const LOWER_THIRD_SAFE_MARGIN = 72;
export const MIN_LOWER_THIRD_DURATION = 3;
export const MAX_LOWER_THIRD_DURATION = 8;
export const DEFAULT_LOWER_THIRD_DURATION = 5;

const slideDistance = 48;

export const LOWER_THIRD_PRESETS = {
  speaker: {
    name: "Speaker Name + Role",
    primary: "Morgan Lee",
    secondary: "Creative Director",
    width: 580,
    height: 128,
    radius: 12,
  },
  social: {
    name: "Social Handle Pill",
    primary: "@morgancreates",
    secondary: "Follow for more",
    width: 530,
    height: 112,
    radius: 56,
  },
  chapter: {
    name: "Chapter Title Banner",
    primary: "Lighting the scene",
    secondary: "Chapter 01",
    width: 760,
    height: 140,
    radius: 8,
  },
  subscribe: {
    name: "Subscribe Reminder Callout",
    primary: "Subscribe",
    secondary: "New videos every week",
    width: 560,
    height: 128,
    radius: 24,
  },
} as const;

export const LOWER_THIRD_POSITIONS = {
  "bottom-left": "Bottom-Left",
  "bottom-center": "Bottom-Center",
  "bottom-right": "Bottom-Right",
  "top-left": "Top-Left",
} as const;

export type LowerThirdPreset = keyof typeof LOWER_THIRD_PRESETS;
export type LowerThirdPosition = keyof typeof LOWER_THIRD_POSITIONS;

export type LowerThirdScene = {
  preset: LowerThirdPreset;
  position: LowerThirdPosition;
  primary: string;
  secondary: string;
  accent: string;
  duration: number;
};

export function clampLowerThirdDuration(seconds: number) {
  if (!Number.isFinite(seconds)) return DEFAULT_LOWER_THIRD_DURATION;
  return Math.min(MAX_LOWER_THIRD_DURATION, Math.max(MIN_LOWER_THIRD_DURATION, seconds));
}

export function getLowerThirdMotion(elapsed: number, seconds: number) {
  const duration = clampLowerThirdDuration(seconds);
  const transition = Math.min(0.65, duration / 5);
  const time = Math.max(0, Math.min(elapsed, duration));
  const phase = time < transition ? "intro" : time >= duration - transition ? "outro" : "hold";
  const progress = phase === "intro" ? time / transition :
    phase === "outro" ? (duration - time) / transition : 1;
  const opacity = progress * progress * (3 - 2 * progress);
  return { phase, opacity, offset: slideDistance * (1 - opacity) };
}

export function getLowerThirdBounds(preset: LowerThirdPreset, position: LowerThirdPosition, offset = 0) {
  const { width, height } = LOWER_THIRD_PRESETS[preset];
  const inset = LOWER_THIRD_SAFE_MARGIN + slideDistance;
  const bottom = LOWER_THIRD_HEIGHT - inset - height;

  switch (position) {
    case "top-left":
      return { x: inset - offset, y: inset, width, height };
    case "bottom-left":
      return { x: inset - offset, y: bottom, width, height };
    case "bottom-center":
      return { x: (LOWER_THIRD_WIDTH - width) / 2, y: bottom + offset, width, height };
    case "bottom-right":
      return { x: LOWER_THIRD_WIDTH - inset - width + offset, y: bottom, width, height };
  }
}

export function drawLowerThirdFrame(ctx: CanvasRenderingContext2D, scene: LowerThirdScene, elapsed?: number) {
  ctx.clearRect(0, 0, LOWER_THIRD_WIDTH, LOWER_THIRD_HEIGHT);
  const motion = elapsed === undefined ? { opacity: 1, offset: 0 } : getLowerThirdMotion(elapsed, scene.duration);
  if (!motion.opacity) return;

  const { preset, position, accent } = scene;
  const { x, y, width, height } = getLowerThirdBounds(preset, position, motion.offset);
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = motion.opacity;
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, LOWER_THIRD_PRESETS[preset].radius);
  ctx.fillStyle = preset === "chapter" ? "#222138" : "#151821";
  ctx.fill();

  let textX = 34;
  ctx.fillStyle = accent;
  if (preset === "speaker") {
    ctx.fillRect(0, 20, 7, height - 40);
  } else if (preset === "chapter") {
    ctx.fillRect(26, height - 8, width - 52, 4);
  } else {
    textX = 102;
    ctx.beginPath();
    ctx.arc(56, height / 2, 31, 0, 2 * Math.PI);
    ctx.fill();
    ctx.strokeStyle = "#151821";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#151821";
    if (preset === "subscribe") {
      ctx.beginPath();
      ctx.moveTo(49, height / 2 - 12);
      ctx.lineTo(68, height / 2);
      ctx.lineTo(49, height / 2 + 12);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "700 36px system-ui, sans-serif";
      ctx.fillText("@", 56, height / 2);
    }
  }

  const primary = scene.primary.trim();
  const secondary = scene.secondary.trim();
  const textWidth = width - textX - 30;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffffff";
  ctx.font = `750 ${preset === "chapter" ? 46 : 42}px system-ui, sans-serif`;
  ctx.fillText(primary, textX, secondary ? height / 2 - 17 : height / 2, textWidth);
  ctx.fillStyle = "#d5d8e2";
  ctx.font = "500 26px system-ui, sans-serif";
  ctx.fillText(secondary, textX, primary ? height / 2 + 26 : height / 2, textWidth);
  ctx.restore();
}

function createLowerThirdContext() {
  const canvas = document.createElement("canvas");
  canvas.width = LOWER_THIRD_WIDTH;
  canvas.height = LOWER_THIRD_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("The browser could not create a 2D canvas.");
  return ctx;
}

export async function exportLowerThirdPng(scene: LowerThirdScene) {
  const ctx = createLowerThirdContext();
  drawLowerThirdFrame(ctx, scene);
  return new Promise<Blob>((resolve, reject) => {
    ctx.canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("The browser could not encode the PNG."));
    }, "image/png");
  });
}

export async function exportLowerThirdWebm(scene: LowerThirdScene, signal: AbortSignal) {
  const mimeType = typeof MediaRecorder !== "undefined" &&
    typeof HTMLCanvasElement !== "undefined" && typeof HTMLCanvasElement.prototype.captureStream === "function" &&
    ["video/webm;codecs=vp8", "video/webm;codecs=vp9"].find((type) => MediaRecorder.isTypeSupported(type));
  if (!mimeType) throw new Error("WebM recording is unavailable in this browser.");
  if (document.hidden) throw new Error("Keep this tab visible while recording.");
  signal.throwIfAborted();

  const ctx = createLowerThirdContext();
  const duration = clampLowerThirdDuration(scene.duration);
  const stream = ctx.canvas.captureStream(30);
  let frame = 0;
  let stopTimer: number | undefined;
  let cleanup = () => {};

  try {
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 8_000_000 });
    return await new Promise<Blob>((resolve, reject) => {
      const chunks: Blob[] = [];
      const abort = () => reject(signal.reason);
      const checkVisibility = () => {
        if (document.hidden) reject(new Error("The tab was hidden during recording. Export again with this tab visible."));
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

      recorder.start();
      const start = performance.now();
      drawLowerThirdFrame(ctx, scene, 0);
      function tick(now: number) {
        try {
          const elapsed = Math.max(0, (now - start) / 1000);
          drawLowerThirdFrame(ctx, scene, elapsed);
          if (elapsed >= duration) {
            // Give the 30 fps capture stream time to receive the fully transparent last frame.
            const stop = () => {
              if (recorder.state !== "inactive") recorder.stop();
            };
            stopTimer = window.setTimeout(stop, 1000 / 30);
          } else {
            frame = requestAnimationFrame(tick);
          }
        } catch (error) {
          reject(error);
        }
      }
      frame = requestAnimationFrame(tick);
    });
  } finally {
    cancelAnimationFrame(frame);
    window.clearTimeout(stopTimer);
    try {
      cleanup();
    } finally {
      stream.getTracks().forEach((track) => track.stop());
    }
  }
}
