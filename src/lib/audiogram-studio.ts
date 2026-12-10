export type AudiogramAspect = "1:1" | "9:16" | "16:9";
export type WaveStyle = "bars" | "mirrored" | "line" | "pulse";

export interface AudiogramTheme {
  id: string;
  name: string;
  bgStart: string;
  bgEnd: string;
  ink: string;
  muted: string;
  accent: string;
}

export interface AudioAnalysisSummary {
  durationSec: number;
  sampleRate: number;
  channels: number;
  peakDb: number;
  rmsDb: number;
  peaks: number[];
}

export const AUDIOGRAM_THEMES: AudiogramTheme[] = [
  {
    id: "obsidian-copper",
    name: "Copper Studio",
    bgStart: "#14110F",
    bgEnd: "#241913",
    ink: "#F4EFEA",
    muted: "#A69B91",
    accent: "#DF8457",
  },
  {
    id: "sage-night",
    name: "Sage Night",
    bgStart: "#0F1713",
    bgEnd: "#192A21",
    ink: "#EFF4F0",
    muted: "#95A89C",
    accent: "#A9BA8A",
  },
  {
    id: "midnight-blue",
    name: "Midnight Blue",
    bgStart: "#0D131F",
    bgEnd: "#17253B",
    ink: "#F0F4FA",
    muted: "#94A6BF",
    accent: "#7BB6E8",
  },
  {
    id: "warm-editorial",
    name: "Warm Paper",
    bgStart: "#F4EFE8",
    bgEnd: "#E7DDD0",
    ink: "#181412",
    muted: "#6B6056",
    accent: "#C9683B",
  },
];

export function getAudiogramDimensions(aspect: AudiogramAspect): {
  width: number;
  height: number;
} {
  if (aspect === "9:16") return { width: 720, height: 1280 };
  if (aspect === "16:9") return { width: 1280, height: 720 };
  return { width: 720, height: 720 };
}

export function analyzeAudioBuffer(
  buffer: AudioBuffer,
  bucketCount = 96
): AudioAnalysisSummary {
  const channel = buffer.getChannelData(0);
  const length = channel.length;
  let peak = 0;
  let sumSq = 0;

  for (let i = 0; i < length; i++) {
    const abs = Math.abs(channel[i]);
    if (abs > peak) peak = abs;
    sumSq += channel[i] * channel[i];
  }

  const rms = Math.sqrt(sumSq / Math.max(1, length));
  const peakDb = peak > 0 ? 20 * Math.log10(peak) : -96;
  const rmsDb = rms > 0 ? 20 * Math.log10(rms) : -96;

  const blockSize = Math.max(1, Math.floor(length / bucketCount));
  const peaks: number[] = [];
  for (let b = 0; b < bucketCount; b++) {
    const start = b * blockSize;
    const end = Math.min(length, start + blockSize);
    let maxVal = 0;
    for (let i = start; i < end; i += 4) {
      const v = Math.abs(channel[i]);
      if (v > maxVal) maxVal = v;
    }
    peaks.push(maxVal);
  }

  return {
    durationSec: buffer.duration,
    sampleRate: buffer.sampleRate,
    channels: buffer.numberOfChannels,
    peakDb: Math.max(-96, Math.round(peakDb * 10) / 10),
    rmsDb: Math.max(-96, Math.round(rmsDb * 10) / 10),
    peaks,
  };
}

export function formatShortTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export interface DrawAudiogramParams {
  width: number;
  height: number;
  theme: AudiogramTheme;
  accentOverride?: string;
  backgroundImage?: HTMLImageElement | null;
  bgBlur?: number;
  bgDim?: number;
  barCount?: number;
  sensitivity?: number;
  waveStyle: WaveStyle;
  title: string;
  subtitle: string;
  handle: string;
  coverImage: HTMLImageElement | null;
  frequencyData: Uint8Array;
  progress: number;
  elapsedSec: number;
  totalSec: number;
}

function wrapTitle(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ["Untitled Audio Clip"];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const next = `${current} ${words[i]}`;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines.slice(0, 3);
}

export function drawAudiogramFrame(
  ctx: CanvasRenderingContext2D,
  params: DrawAudiogramParams
) {
  const {
    width,
    height,
    theme,
    accentOverride,
    backgroundImage,
    bgBlur = 6,
    bgDim = 0.55,
    barCount = 48,
    sensitivity = 1,
    waveStyle,
    title,
    subtitle,
    handle,
    coverImage,
    frequencyData,
    progress,
    elapsedSec,
    totalSec,
  } = params;

  const isVertical = height > width;
  const isWide = width > height;
  const pad = isWide ? 72 : 56;
  const accentColor = accentOverride || theme.accent;

  // Background gradient or uploaded image
  if (backgroundImage) {
    const bleed = bgBlur * 2;
    const scale = Math.max(
      (width + bleed * 2) / Math.max(1, backgroundImage.naturalWidth),
      (height + bleed * 2) / Math.max(1, backgroundImage.naturalHeight)
    );
    const dw = backgroundImage.naturalWidth * scale;
    const dh = backgroundImage.naturalHeight * scale;
    ctx.save();
    if (bgBlur > 0) ctx.filter = `blur(${bgBlur}px)`;
    ctx.drawImage(backgroundImage, (width - dw) / 2, (height - dh) / 2, dw, dh);
    ctx.restore();
    ctx.fillStyle = `rgba(12, 10, 9, ${bgDim})`;
    ctx.fillRect(0, 0, width, height);
  } else {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, theme.bgStart);
    grad.addColorStop(1, theme.bgEnd);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  // Subtle top accent bar
  ctx.fillStyle = accentColor;
  ctx.fillRect(pad, 0, 96, 7);

  // Header metadata + cover art
  const headerY = isVertical ? 96 : 64;
  let textStartX = pad;

  if (coverImage) {
    const imgSize = isVertical ? 112 : 92;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(pad, headerY, imgSize, imgSize, 12);
    ctx.clip();
    ctx.drawImage(coverImage, pad, headerY, imgSize, imgSize);
    ctx.restore();
    textStartX = pad + imgSize + 24;
  }

  ctx.fillStyle = accentColor;
  ctx.font =
    "600 18px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
  ctx.textBaseline = "top";
  ctx.fillText((subtitle || "AUDIO CLIP").toUpperCase(), textStartX, headerY + 4);

  const titleMaxW = width - textStartX - pad;
  const titleSize = isVertical ? 40 : isWide ? 42 : 34;
  ctx.fillStyle = theme.ink;
  ctx.font = `700 ${titleSize}px -apple-system, BlinkMacSystemFont, 'Inter', sans-serif`;
  const titleLines = wrapTitle(ctx, title, titleMaxW);
  titleLines.forEach((line, i) => {
    ctx.fillText(line, textStartX, headerY + 34 + i * (titleSize * 1.18));
  });

  // Waveform stage center
  const waveTop = isVertical ? height * 0.43 : height * 0.46;
  const waveHeight = isVertical ? 260 : isWide ? 190 : 180;
  const waveWidth = width - pad * 2;
  const centerY = waveTop + waveHeight / 2;

  const safeBars = Math.max(16, Math.min(84, barCount));
  const step = Math.max(1, Math.floor(frequencyData.length / safeBars));

  if (waveStyle === "bars" || waveStyle === "mirrored") {
    const gap = safeBars > 56 ? 4 : 6;
    const barW = Math.max(3, (waveWidth - gap * (safeBars - 1)) / safeBars);

    for (let i = 0; i < safeBars; i++) {
      const raw = (frequencyData[i * step] ?? 24) * sensitivity;
      const norm = Math.min(1, Math.max(0.08, raw / 255));
      const h = norm * waveHeight;
      const x = pad + i * (barW + gap);

      ctx.fillStyle =
        i / safeBars <= progress ? accentColor : `${theme.ink}44`;

      if (waveStyle === "mirrored") {
        ctx.beginPath();
        ctx.roundRect(x, centerY - h / 2, barW, h, barW / 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.roundRect(x, waveTop + waveHeight - h, barW, h, 4);
        ctx.fill();
      }
    }
  } else if (waveStyle === "line") {
    ctx.beginPath();
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 5;
    ctx.lineJoin = "round";
    for (let i = 0; i < safeBars; i++) {
      const raw = Math.min(255, (frequencyData[i * step] ?? 20) * sensitivity);
      const norm = (raw / 255 - 0.5) * 2;
      const x = pad + (i / (safeBars - 1)) * waveWidth;
      const y = centerY + norm * (waveHeight * 0.45);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  } else if (waveStyle === "pulse") {
    let avg = 0;
    for (let i = 0; i < safeBars; i++) {
      avg += Math.min(255, (frequencyData[i * step] ?? 20) * sensitivity);
    }
    avg = avg / safeBars / 255;
    const baseR = Math.min(waveWidth, waveHeight) * 0.34;
    const cx = width / 2;

    for (let ring = 3; ring >= 1; ring--) {
      ctx.beginPath();
      ctx.arc(cx, centerY, baseR + ring * 26 * (0.5 + avg), 0, Math.PI * 2);
      ctx.strokeStyle = `${accentColor}${ring === 1 ? "AA" : ring === 2 ? "55" : "25"}`;
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(cx, centerY, baseR * (0.85 + avg * 0.3), 0, Math.PI * 2);
    ctx.fillStyle = accentColor;
    ctx.fill();
  }

  // Progress track + footer
  const trackY = height - (isVertical ? 140 : 98);
  ctx.fillStyle = `${theme.ink}22`;
  ctx.beginPath();
  ctx.roundRect(pad, trackY, waveWidth, 6, 3);
  ctx.fill();

  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.roundRect(pad, trackY, Math.max(6, waveWidth * progress), 6, 3);
  ctx.fill();

  const footerY = trackY + 26;
  ctx.fillStyle = theme.muted;
  ctx.font =
    "500 18px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
  ctx.textBaseline = "top";
  ctx.fillText(handle || "@creator", pad, footerY);

  const timeLabel = `${formatShortTime(elapsedSec)} / ${formatShortTime(
    totalSec
  )}`;
  const timeW = ctx.measureText(timeLabel).width;
  ctx.fillText(timeLabel, width - pad - timeW, footerY);
}
