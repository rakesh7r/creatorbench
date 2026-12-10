export const ENDSCREEN_WIDTH = 1920;
export const ENDSCREEN_HEIGHT = 1080;
export const MIN_ENDSCREEN_DURATION = 5;
export const MAX_ENDSCREEN_DURATION = 20;
export const DEFAULT_ENDSCREEN_DURATION = 10;

// Bounds and element sizes measured from public 16:9 end screens.
// https://www.markstudios.com/tools/youtube-end-screen-checker
export const ENDSCREEN_SAFE_ZONE = { x: 44, y: 141, width: 1832, height: 775 };

type ElementKind = "video" | "playlist" | "subscribe" | "channel" | "link";
type Slot = { kind: ElementKind; x: number; y: number; width: number; height: number; label: string };

const elementSizes = {
  video: { width: 620, height: 349 },
  largeVideo: { width: 862, height: 485 },
  playlist: { width: 862, height: 485 },
  profile: { width: 296, height: 296 },
};

export const ENDSCREEN_PRESETS = {
  "two-videos": {
    name: "2 Videos + Subscribe",
    slots: [
      { kind: "video", x: 120, y: 422, ...elementSizes.video, label: "Latest video" },
      { kind: "subscribe", x: 812, y: 448, ...elementSizes.profile, label: "Subscribe" },
      { kind: "video", x: 1180, y: 422, ...elementSizes.video, label: "Recommended" },
    ],
  },
  "video-playlist": {
    name: "1 Video + 1 Playlist + Subscribe",
    slots: [
      { kind: "video", x: 56, y: 422, ...elementSizes.video, label: "Watch next" },
      { kind: "subscribe", x: 694, y: 448, ...elementSizes.profile, label: "Subscribe" },
      { kind: "playlist", x: 1008, y: 354, ...elementSizes.playlist, label: "View playlist" },
    ],
  },
  "clean-split": {
    name: "Clean Split Next-Watch",
    slots: [
      { kind: "subscribe", x: 150, y: 449, ...elementSizes.profile, label: "Subscribe" },
      { kind: "channel", x: 510, y: 449, ...elementSizes.profile, label: "Visit channel" },
      { kind: "video", x: 905, y: 354, ...elementSizes.largeVideo, label: "Watch next" },
    ],
  },
} satisfies Record<string, { name: string; slots: Slot[] }>;

export type EndscreenPreset = keyof typeof ENDSCREEN_PRESETS;

export const ENDSCREEN_ELEMENT_NAMES: Record<ElementKind, string> = {
  video: "Video",
  playlist: "Playlist",
  subscribe: "Subscribe",
  channel: "Channel",
  link: "Link",
};

export function getEndscreenSlots(preset: EndscreenPreset, secondary: "channel" | "link"): Slot[] {
  return ENDSCREEN_PRESETS[preset].slots.map((slot) =>
    slot.kind === "channel" && secondary === "link"
      ? { ...slot, kind: "link", label: "Visit website" }
      : slot,
  );
}

export function clampEndscreenDuration(seconds: number) {
  if (Number.isNaN(seconds)) return DEFAULT_ENDSCREEN_DURATION;
  return Math.min(MAX_ENDSCREEN_DURATION, Math.max(MIN_ENDSCREEN_DURATION, seconds));
}

export type EndscreenScene = {
  slots: Slot[];
  labels: readonly string[];
  headline: string;
  backgroundStart: string;
  backgroundEnd: string;
  accent: string;
  backgroundImage?: HTMLImageElement;
  logo?: HTMLImageElement;
  duration: number;
};

function traceSlot(ctx: CanvasRenderingContext2D, slot: Slot, padding = 0) {
  const { kind, x, y, width, height } = slot;
  ctx.beginPath();
  if (kind === "subscribe" || kind === "channel") {
    ctx.arc(x + width / 2, y + height / 2, width / 2 + padding, 0, Math.PI * 2);
  } else {
    ctx.rect(x - padding, y - padding, width + padding * 2, height + padding * 2);
  }
}

export function drawEndscreenFrame(
  ctx: CanvasRenderingContext2D,
  scene: EndscreenScene,
  seconds: number,
  { guides = false, transparent = false } = {},
) {
  const width = ENDSCREEN_WIDTH;
  const height = ENDSCREEN_HEIGHT;
  const progress = Math.min(1, Math.max(0, seconds / clampEndscreenDuration(scene.duration)));
  const phase = progress * Math.PI * 2;
  const drift = Math.sin(phase);
  ctx.save();
  ctx.clearRect(0, 0, width, height);

  if (!transparent) {
    const gradient = ctx.createLinearGradient(0, 0, width, height * (0.7 + 0.25 * drift));
    gradient.addColorStop(0, scene.backgroundStart);
    gradient.addColorStop(1, scene.backgroundEnd);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    if (scene.backgroundImage) {
      const image = scene.backgroundImage;
      const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
      const w = image.naturalWidth * scale;
      const h = image.naturalHeight * scale;
      ctx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
      ctx.fillStyle = "rgba(12, 12, 18, 0.58)";
      ctx.fillRect(0, 0, width, height);
    }

    const glow = ctx.createRadialGradient(480 + 140 * drift, 240, 0, 480 + 140 * drift, 240, 780);
    glow.addColorStop(0, scene.accent);
    glow.addColorStop(1, "transparent");
    ctx.globalAlpha = 0.17;
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;

    ctx.fillStyle = scene.accent;
    for (let i = 0; i < 24; i += 1) {
      ctx.globalAlpha = 0.13 + 0.09 * Math.sin(phase + i);
      ctx.beginPath();
      ctx.arc((i * 173 + 48) % width + 12 * drift, (i * 109 + 22) % height, 2 + i % 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  if (scene.logo) {
    const logo = scene.logo;
    const scale = Math.min(150 / logo.naturalWidth, 84 / logo.naturalHeight);
    ctx.drawImage(logo, 64, 60, logo.naturalWidth * scale, logo.naturalHeight * scale);
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff";
  ctx.shadowColor = "rgba(0, 0, 0, 0.8)";
  ctx.shadowBlur = 16;
  ctx.font = "800 92px system-ui, sans-serif";
  ctx.fillText(scene.headline, width / 2, 177, 1450);
  ctx.shadowBlur = 0;

  scene.slots.forEach((slot, index) => {
    const middle = slot.x + slot.width / 2;
    const label = scene.labels[index] ?? slot.label;

    ctx.strokeStyle = scene.accent;
    ctx.lineWidth = 4;
    traceSlot(ctx, slot, 6);
    ctx.stroke();

    if (label) {
      ctx.font = "700 36px system-ui, sans-serif";
      ctx.fillStyle = "#fff";
      ctx.shadowBlur = 12;
      ctx.fillText(label, middle, slot.y - 64, slot.width - 16);
      ctx.shadowBlur = 0;

      const tip = slot.y - 19 + 4 * Math.sin(phase * 3 + index);
      ctx.beginPath();
      ctx.moveTo(middle - 10, tip - 9);
      ctx.lineTo(middle, tip);
      ctx.lineTo(middle + 10, tip - 9);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke();
    }
  });

  ctx.fillStyle = "rgba(160, 165, 185, 0.45)";
  ctx.fillRect(150, 964, 1620, 8);
  ctx.fillStyle = scene.accent;
  ctx.fillRect(150, 964, 1620 * (1 - progress), 8);

  if (guides) {
    const { x, y, width, height } = ENDSCREEN_SAFE_ZONE;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 10]);
    ctx.strokeRect(x, y, width, height);
    for (const slot of scene.slots) {
      traceSlot(ctx, slot);
      ctx.fillStyle = "rgba(12, 12, 18, 0.72)";
      ctx.fill();
      ctx.strokeStyle = "#fff";
      ctx.stroke();

      ctx.fillStyle = "#fff";
      ctx.font = "600 33px system-ui, sans-serif";
      ctx.fillText(ENDSCREEN_ELEMENT_NAMES[slot.kind], slot.x + slot.width / 2, slot.y + slot.height / 2);
    }
  }
  ctx.restore();
}

function createEndscreenContext() {
  const canvas = document.createElement("canvas");
  canvas.width = ENDSCREEN_WIDTH;
  canvas.height = ENDSCREEN_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("The browser could not create a 2D canvas.");
  return ctx;
}

export async function exportEndscreenPng(scene: EndscreenScene, transparent: boolean) {
  const ctx = createEndscreenContext();
  drawEndscreenFrame(ctx, scene, 0, { transparent });
  return new Promise<Blob>((resolve, reject) => {
    ctx.canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("The browser could not encode the PNG."));
    }, "image/png");
  });
}

export function endscreenWebmMimeType() {
  if (typeof MediaRecorder === "undefined" || typeof HTMLCanvasElement === "undefined" ||
      !HTMLCanvasElement.prototype.captureStream) return;
  return ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"]
    .find((type) => MediaRecorder.isTypeSupported(type));
}

export async function exportEndscreenWebm(scene: EndscreenScene, signal: AbortSignal) {
  const mimeType = endscreenWebmMimeType();
  if (!mimeType) throw new Error("WebM recording is unavailable in this browser.");
  if (document.hidden) throw new Error("Keep this tab visible while recording.");
  signal.throwIfAborted();

  const ctx = createEndscreenContext();
  drawEndscreenFrame(ctx, scene, 0);
  const stream = ctx.canvas.captureStream(30);
  let animation = 0;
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
      const duration = clampEndscreenDuration(scene.duration);
      function tick(now: number) {
        const elapsed = (now - start) / 1000;
        try {
          drawEndscreenFrame(ctx, scene, elapsed);
          if (elapsed >= duration) recorder.stop();
          else animation = requestAnimationFrame(tick);
        } catch (error) {
          reject(error);
        }
      }
      animation = requestAnimationFrame(tick);
    });
  } finally {
    cancelAnimationFrame(animation);
    try {
      cleanup();
    } finally {
      stream.getTracks().forEach((track) => track.stop());
    }
  }
}
