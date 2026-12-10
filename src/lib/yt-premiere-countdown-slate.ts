export const PREMIERE_WIDTH = 1920;
export const PREMIERE_HEIGHT = 1080;
export const PREMIERE_DURATIONS = [10, 30, 60, 120] as const;
export const DEFAULT_PREMIERE_DURATION = 30;
export const DEFAULT_CHAT_PROMPT = "Drop where you're watching from in chat!";

export const PREMIERE_THEMES = {
  "studio-noir": {
    name: "Studio Noir",
    background: "#101117",
    backdrop: "#25283b",
    panel: "#1c1e2a",
    ink: "#f7f4ed",
    muted: "#c5c1ce",
    accent: "#f3c976",
    track: "#3e4050",
    titleFont: "700 108px system-ui, sans-serif",
  },
  "butter-warmth": {
    name: "Butter Warmth",
    background: "#fdf0c4",
    backdrop: "#efbe72",
    panel: "#fff3d4",
    ink: "#342111",
    muted: "#694725",
    accent: "#9b411e",
    track: "#d7ac75",
    titleFont: "700 108px Georgia, serif",
  },
  "neon-broadcast": {
    name: "Neon Broadcast",
    background: "#0d0924",
    backdrop: "#211d55",
    panel: "#201642",
    ink: "#f6f3ff",
    muted: "#d2c3f8",
    accent: "#79ffd7",
    track: "#474278",
    titleFont: "800 108px system-ui, sans-serif",
  },
  "minimal-editorial": {
    name: "Minimal Editorial",
    background: "#f5f2eb",
    backdrop: "#e5e1d8",
    panel: "#faf7f0",
    ink: "#201f1e",
    muted: "#5e5a52",
    accent: "#ac3027",
    track: "#c9c4ba",
    titleFont: "400 108px Georgia, serif",
  },
} as const;

export type PremiereTheme = keyof typeof PREMIERE_THEMES;

export type PremiereSlate = {
  title: string;
  subtitle: string;
  hostHandle: string;
  chatPrompt: string;
  duration: number;
  theme: PremiereTheme;
  backgroundImage?: HTMLImageElement;
  logo?: HTMLImageElement;
};

export function clampPremiereDuration(seconds: number) {
  if (!Number.isFinite(seconds)) return DEFAULT_PREMIERE_DURATION;
  return Math.min(PREMIERE_DURATIONS[3], Math.max(PREMIERE_DURATIONS[0], Math.round(seconds)));
}

export function formatCountdown(secondsRemaining: number) {
  const seconds = Number.isFinite(secondsRemaining) ? Math.max(0, Math.ceil(secondsRemaining)) : 0;
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

export function countdownProgress(elapsedSeconds: number, duration: number) {
  const elapsed = Number.isNaN(elapsedSeconds) ? 0 : elapsedSeconds;
  return Math.min(1, Math.max(0, elapsed / clampPremiereDuration(duration)));
}

function drawTitle(ctx: CanvasRenderingContext2D, title: string) {
  const width = 930;
  const words = title.split(/\s+/);
  let first = words[0];
  let split = 1;
  for (; split < words.length; split++) {
    const line = `${first} ${words[split]}`;
    if (ctx.measureText(line).width > width) break;
    first = line;
  }
  const second = words.slice(split).join(" ");
  ctx.fillText(first, 104, second ? 400 : 448, width);
  if (second) ctx.fillText(second, 104, 516, width);
}

export function drawPremiereSlate(ctx: CanvasRenderingContext2D, slate: PremiereSlate, elapsedSeconds = 0) {
  const theme = PREMIERE_THEMES[slate.theme];
  const duration = clampPremiereDuration(slate.duration);
  const progress = countdownProgress(elapsedSeconds, duration);
  const elapsed = Number.isNaN(elapsedSeconds) ? 0 : elapsedSeconds;
  const remaining = Math.min(duration, Math.max(0, duration - elapsed));
  const ringX = 1456;
  const ringY = 499;
  const ringRadius = 258;
  const ringStart = -Math.PI / 2;

  ctx.save();
  const background = ctx.createLinearGradient(0, 0, PREMIERE_WIDTH, PREMIERE_HEIGHT);
  background.addColorStop(0, theme.background);
  background.addColorStop(1, theme.backdrop);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, PREMIERE_WIDTH, PREMIERE_HEIGHT);

  const photo = slate.backgroundImage;
  if (photo?.naturalWidth && photo.naturalHeight) {
    const scale = Math.max(PREMIERE_WIDTH / photo.naturalWidth, PREMIERE_HEIGHT / photo.naturalHeight);
    const width = photo.naturalWidth * scale;
    const height = photo.naturalHeight * scale;
    ctx.globalAlpha = 0.18;
    ctx.drawImage(photo, (PREMIERE_WIDTH - width) / 2, (PREMIERE_HEIGHT - height) / 2, width, height);
    ctx.globalAlpha = 1;
  }

  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = theme.accent;
  ctx.beginPath();
  ctx.arc(116, 132, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = "700 27px system-ui, sans-serif";
  ctx.fillText("YOUTUBE PREMIERE", 144, 132);
  ctx.fillStyle = theme.track;
  ctx.fillRect(104, 202, 1712, 2);

  const logo = slate.logo;
  if (logo?.naturalWidth && logo.naturalHeight) {
    const scale = Math.min(210 / logo.naturalWidth, 86 / logo.naturalHeight);
    const width = logo.naturalWidth * scale;
    const height = logo.naturalHeight * scale;
    ctx.drawImage(logo, 1816 - width, 132 - height / 2, width, height);
  }

  ctx.fillStyle = theme.ink;
  ctx.font = theme.titleFont;
  drawTitle(ctx, slate.title.trim() || "Premiere");
  ctx.fillStyle = theme.muted;
  ctx.font = "500 43px system-ui, sans-serif";
  ctx.fillText(slate.subtitle.trim(), 104, 622, 930);
  ctx.fillStyle = theme.accent;
  ctx.font = "650 32px system-ui, sans-serif";
  ctx.fillText(slate.hostHandle.trim(), 104, 687, 930);

  ctx.lineWidth = 12;
  ctx.strokeStyle = theme.track;
  ctx.beginPath();
  ctx.arc(ringX, ringY, ringRadius, 0, Math.PI * 2);
  ctx.stroke();
  if (progress > 0) {
    ctx.strokeStyle = theme.accent;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(ringX, ringY, ringRadius, ringStart, ringStart + progress * Math.PI * 2);
    ctx.stroke();
  }
  ctx.textAlign = "center";
  ctx.font = "700 138px ui-monospace, monospace";
  ctx.fillStyle = theme.ink;
  ctx.fillText(formatCountdown(remaining), ringX, ringY - 20, 440);
  ctx.font = "700 28px system-ui, sans-serif";
  ctx.fillStyle = theme.accent;
  ctx.fillText(progress === 1 ? "STARTING NOW" : "STARTING IN", ringX, ringY + 88);

  ctx.textAlign = "left";
  if (slate.chatPrompt.trim()) {
    ctx.fillStyle = theme.panel;
    ctx.beginPath();
    ctx.roundRect(104, 810, 1712, 116, 18);
    ctx.fill();
    ctx.fillStyle = theme.accent;
    ctx.font = "750 25px system-ui, sans-serif";
    ctx.fillText("LIVE CHAT", 144, 868);
    ctx.fillStyle = theme.ink;
    ctx.font = "550 37px system-ui, sans-serif";
    ctx.fillText(slate.chatPrompt.trim(), 329, 868, 1447);
  }

  ctx.fillStyle = theme.track;
  ctx.fillRect(104, 974, 1712, 8);
  ctx.fillStyle = theme.accent;
  ctx.fillRect(104, 974, 1712 * progress, 8);
  ctx.restore();
}
