export type CaptionStyleId =
  | "bold-pop"
  | "pill-backdrop"
  | "clean-minimal"
  | "cinema-subtitle";

export interface CaptionCue {
  id: string;
  start: number;
  end: number;
  text: string;
}

export interface CaptionStyleConfig {
  style: CaptionStyleId;
  fontSize: number;
  verticalPosition: number; // 10..95 (% from top)
  textColor: string;
  accentColor: string; // Highlight word color (bold-pop) or pill/backdrop color
  maxWidthPercent: number; // 40..95 (% of canvas width)
}

export interface CaptionStylePreset {
  id: CaptionStyleId;
  label: string;
  desc: string;
  defaults: Omit<CaptionStyleConfig, "style">;
}

export const CAPTION_STYLE_PRESETS: CaptionStylePreset[] = [
  {
    id: "bold-pop",
    label: "Bold Pop",
    desc: "Hormozi-style uppercase, heavy stroke, drop shadow & word pop",
    defaults: {
      fontSize: 44,
      verticalPosition: 78,
      textColor: "#FFFFFF",
      accentColor: "#FACC15",
      maxWidthPercent: 84,
    },
  },
  {
    id: "pill-backdrop",
    label: "Pill Backdrop",
    desc: "High-contrast rounded pill container for Reels & Shorts",
    defaults: {
      fontSize: 34,
      verticalPosition: 82,
      textColor: "#FFFFFF",
      accentColor: "#110F0E",
      maxWidthPercent: 82,
    },
  },
  {
    id: "clean-minimal",
    label: "Clean Minimal",
    desc: "Crisp modern sans-serif with subtle legibility shadow",
    defaults: {
      fontSize: 32,
      verticalPosition: 85,
      textColor: "#F8F6F2",
      accentColor: "#DF8457",
      maxWidthPercent: 80,
    },
  },
  {
    id: "cinema-subtitle",
    label: "Cinema Subtitle",
    desc: "Classic lower-third film typography with soft vignette",
    defaults: {
      fontSize: 30,
      verticalPosition: 88,
      textColor: "#FFF3B0",
      accentColor: "#0A0908",
      maxWidthPercent: 76,
    },
  },
];

export const DEFAULT_CAPTION_STYLE: CaptionStyleConfig = {
  style: "bold-pop",
  ...CAPTION_STYLE_PRESETS[0].defaults,
};

export const SAMPLE_CAPTION_CUES: CaptionCue[] = [
  {
    id: "sample-1",
    start: 0.2,
    end: 2.8,
    text: "Stop paying $49 a month just to burn captions",
  },
  {
    id: "sample-2",
    start: 2.9,
    end: 5.8,
    text: "Everything runs 100% locally inside your browser tab",
  },
  {
    id: "sample-3",
    start: 5.9,
    end: 9.0,
    text: "Edit SRT or VTT timing and export crisp WebM video",
  },
  {
    id: "sample-4",
    start: 9.1,
    end: 12.0,
    text: "Zero uploads. Zero watermarks. Instant privacy.",
  },
];

let cueCounter = 1;

export function generateCueId(): string {
  cueCounter += 1;
  return `cue-${Date.now().toString(36)}-${cueCounter}`;
}

export function clampTime(seconds: number): number {
  if (!Number.isFinite(seconds) || seconds < 0) return 0;
  return Math.round(seconds * 1000) / 1000;
}

export function formatSrtTime(seconds: number): string {
  const totalMs = Math.max(0, Math.round(seconds * 1000));
  const ms = totalMs % 1000;
  const totalSec = Math.floor(totalMs / 1000);
  const sec = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const min = totalMin % 60;
  const hrs = Math.floor(totalMin / 60);
  return `${String(hrs).padStart(2, "0")}:${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

export function formatVttTime(seconds: number): string {
  return formatSrtTime(seconds).replace(",", ".");
}

export function formatCompactTime(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe * 10) % 10);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${tenths}`;
}

export function parseTimestamp(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Allow plain seconds e.g. "12.5"
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    return clampTime(Number(trimmed));
  }

  // Match HH:MM:SS,mmm | HH:MM:SS.mmm | MM:SS.mmm | MM:SS,mmm
  const match = trimmed.match(
    /^(?:(\d{1,2}):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/
  );
  if (!match) return null;

  const hours = match[1] ? Number(match[1]) : 0;
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const msRaw = match[4] ?? "0";
  const ms = Number(msRaw.padEnd(3, "0"));

  if (
    !Number.isFinite(hours) ||
    !Number.isFinite(minutes) ||
    !Number.isFinite(seconds) ||
    !Number.isFinite(ms)
  ) {
    return null;
  }

  return clampTime(hours * 3600 + minutes * 60 + seconds + ms / 1000);
}

function stripInlineTags(text: string): string {
  return text.replace(/<\/?[^>]+>/g, "").trim();
}

export function parseSrt(input: string): CaptionCue[] {
  const normalized = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const blocks = normalized.split(/\n{2,}/);
  const cues: CaptionCue[] = [];

  for (const block of blocks) {
    const lines = block
      .split("\n")
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0);
    if (lines.length === 0) continue;

    const timingIdx = lines.findIndex((l) => l.includes("-->"));
    if (timingIdx === -1) continue;

    const [startRaw, endRawWithSettings] = lines[timingIdx].split("-->");
    if (!startRaw || !endRawWithSettings) continue;

    const endRaw = endRawWithSettings.trim().split(/\s+/)[0] ?? "";
    const start = parseTimestamp(startRaw);
    const end = parseTimestamp(endRaw);
    if (start === null || end === null) continue;

    const textLines = lines.slice(timingIdx + 1).map(stripInlineTags);
    const text = textLines.join("\n").trim();
    if (!text) continue;

    cues.push({
      id: generateCueId(),
      start,
      end: Math.max(start + 0.1, end),
      text,
    });
  }

  return sortCues(cues);
}

export function parseVtt(input: string): CaptionCue[] {
  const normalized = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const blocks = normalized.split(/\n{2,}/);
  const cues: CaptionCue[] = [];

  for (const block of blocks) {
    const trimmedBlock = block.trim();
    if (!trimmedBlock) continue;
    if (
      trimmedBlock.startsWith("WEBVTT") ||
      trimmedBlock.startsWith("NOTE") ||
      trimmedBlock.startsWith("STYLE") ||
      trimmedBlock.startsWith("REGION")
    ) {
      continue;
    }

    const lines = trimmedBlock.split("\n").map((l) => l.trimEnd());
    const timingIdx = lines.findIndex((l) => l.includes("-->"));
    if (timingIdx === -1) continue;

    const [startRaw, endRawWithSettings] = lines[timingIdx].split("-->");
    if (!startRaw || !endRawWithSettings) continue;

    const endRaw = endRawWithSettings.trim().split(/\s+/)[0] ?? "";
    const start = parseTimestamp(startRaw);
    const end = parseTimestamp(endRaw);
    if (start === null || end === null) continue;

    const textLines = lines.slice(timingIdx + 1).map(stripInlineTags);
    const text = textLines.join("\n").trim();
    if (!text) continue;

    cues.push({
      id: generateCueId(),
      start,
      end: Math.max(start + 0.1, end),
      text,
    });
  }

  return sortCues(cues);
}

export function parseSubtitleFile(
  content: string,
  fileName?: string
): CaptionCue[] {
  const trimmed = content.replace(/^\uFEFF/, "").trimStart();
  const isVtt =
    trimmed.startsWith("WEBVTT") ||
    Boolean(fileName && fileName.toLowerCase().endsWith(".vtt"));
  return isVtt ? parseVtt(content) : parseSrt(content);
}

export function serializeSrt(cues: CaptionCue[]): string {
  const sorted = sortCues(cues);
  return sorted
    .map((cue, index) => {
      const start = formatSrtTime(cue.start);
      const end = formatSrtTime(Math.max(cue.start + 0.1, cue.end));
      return `${index + 1}\n${start} --> ${end}\n${cue.text.trim()}`;
    })
    .join("\n\n")
    .concat(sorted.length > 0 ? "\n" : "");
}

export function serializeVtt(cues: CaptionCue[]): string {
  const sorted = sortCues(cues);
  const body = sorted
    .map((cue) => {
      const start = formatVttTime(cue.start);
      const end = formatVttTime(Math.max(cue.start + 0.1, cue.end));
      return `${start} --> ${end}\n${cue.text.trim()}`;
    })
    .join("\n\n");

  return body ? `WEBVTT\n\n${body}\n` : "WEBVTT\n";
}

export function sortCues(cues: CaptionCue[]): CaptionCue[] {
  return [...cues].sort((a, b) => a.start - b.start || a.end - b.end);
}

export function createCue(
  start: number,
  duration = 2.5,
  text = "New caption line"
): CaptionCue {
  const safeStart = clampTime(start);
  const safeEnd = clampTime(safeStart + Math.max(0.3, duration));
  return {
    id: generateCueId(),
    start: safeStart,
    end: safeEnd,
    text,
  };
}

export function addCueAtTime(
  cues: CaptionCue[],
  currentTime: number,
  duration = 2.5,
  text = "New caption line"
): { cues: CaptionCue[]; created: CaptionCue } {
  const created = createCue(currentTime, duration, text);
  return {
    cues: sortCues([...cues, created]),
    created,
  };
}

export function updateCue(
  cues: CaptionCue[],
  id: string,
  patch: Partial<Pick<CaptionCue, "start" | "end" | "text">>
): CaptionCue[] {
  const next = cues.map((cue) => {
    if (cue.id !== id) return cue;
    const start =
      patch.start !== undefined ? clampTime(patch.start) : cue.start;
    let end = patch.end !== undefined ? clampTime(patch.end) : cue.end;
    if (end < start + 0.1) {
      end = clampTime(start + 0.1);
    }
    return {
      ...cue,
      start,
      end,
      text: patch.text !== undefined ? patch.text : cue.text,
    };
  });
  return sortCues(next);
}

export function deleteCue(cues: CaptionCue[], id: string): CaptionCue[] {
  return cues.filter((cue) => cue.id !== id);
}

export function getActiveCue(
  cues: CaptionCue[],
  currentTime: number
): CaptionCue | null {
  for (let i = cues.length - 1; i >= 0; i -= 1) {
    const cue = cues[i];
    if (currentTime >= cue.start && currentTime <= cue.end) {
      return cue;
    }
  }
  return null;
}

export function wrapCaptionLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split("\n");
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;

    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }

  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function hexToRgba(hex: string, alpha: number): string {
  const cleaned = hex.replace("#", "").trim();
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  if (cleaned.length === 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return `rgba(17, 15, 14, ${alpha})`;
}

export function drawCaptionOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cue: CaptionCue | null,
  config: CaptionStyleConfig,
  currentTime?: number
): void {
  if (!cue || !cue.text.trim()) return;

  ctx.save();

  const scale = Math.max(0.55, Math.min(2.2, height / 720));
  const scaledFontSize = Math.round(config.fontSize * scale);
  const maxWidth = Math.max(120, (width * config.maxWidthPercent) / 100);
  const displayText =
    config.style === "bold-pop" ? cue.text.toUpperCase() : cue.text;

  // Set typography per style
  switch (config.style) {
    case "bold-pop":
      ctx.font = `900 ${scaledFontSize}px "Inter", "Arial Black", system-ui, sans-serif`;
      break;
    case "pill-backdrop":
      ctx.font = `700 ${scaledFontSize}px "Inter", -apple-system, BlinkMacSystemFont, sans-serif`;
      break;
    case "clean-minimal":
      ctx.font = `600 ${scaledFontSize}px "Inter", -apple-system, BlinkMacSystemFont, sans-serif`;
      break;
    case "cinema-subtitle":
      ctx.font = `500 ${scaledFontSize}px Georgia, "Times New Roman", serif`;
      break;
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const lines = wrapCaptionLines(ctx, displayText, maxWidth);
  if (lines.length === 0) {
    ctx.restore();
    return;
  }

  const lineHeight = scaledFontSize * 1.28;
  const totalHeight = lines.length * lineHeight;
  const anchorY = (height * config.verticalPosition) / 100;
  const clampedCenterY = Math.max(
    totalHeight / 2 + 16 * scale,
    Math.min(height - totalHeight / 2 - 16 * scale, anchorY)
  );
  const firstLineY = clampedCenterY - totalHeight / 2 + lineHeight / 2;
  const centerX = width / 2;

  if (config.style === "bold-pop") {
    // Compute active word index for Hormozi-style pop highlight
    const allWords = lines.flatMap((l) => l.split(" "));
    let activeWordIndex = -1;
    if (
      currentTime !== undefined &&
      allWords.length > 0 &&
      cue.end > cue.start
    ) {
      const progress = Math.max(
        0,
        Math.min(0.999, (currentTime - cue.start) / (cue.end - cue.start))
      );
      activeWordIndex = Math.floor(progress * allWords.length);
    }

    ctx.lineJoin = "round";
    ctx.miterLimit = 2;
    const strokeWidth = Math.max(4, scaledFontSize * 0.18);

    let wordCursor = 0;
    for (let li = 0; li < lines.length; li += 1) {
      const line = lines[li];
      const y = firstLineY + li * lineHeight;
      const words = line.split(" ");
      const spaceWidth = ctx.measureText(" ").width;
      const wordWidths = words.map((w) => ctx.measureText(w).width);
      const totalLineWidth =
        wordWidths.reduce((sum, w) => sum + w, 0) +
        spaceWidth * Math.max(0, words.length - 1);

      let cursorX = centerX - totalLineWidth / 2;
      ctx.textAlign = "left";

      for (let wi = 0; wi < words.length; wi += 1) {
        const word = words[wi];
        const isHighlighted = wordCursor === activeWordIndex;

        // Drop shadow + thick black stroke
        ctx.shadowColor = "rgba(0, 0, 0, 0.88)";
        ctx.shadowBlur = Math.round(10 * scale);
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = Math.round(4 * scale);

        ctx.strokeStyle = "#090807";
        ctx.lineWidth = strokeWidth;
        ctx.strokeText(word, cursorX, y);

        // Crisp fill without double-blurred shadow
        ctx.shadowColor = "transparent";
        ctx.fillStyle = isHighlighted ? config.accentColor : config.textColor;
        ctx.fillText(word, cursorX, y);

        cursorX += wordWidths[wi] + spaceWidth;
        wordCursor += 1;
      }
    }
  } else if (config.style === "pill-backdrop") {
    const padX = Math.round(scaledFontSize * 0.52);
    const padY = Math.round(scaledFontSize * 0.24);
    const radius = Math.round(scaledFontSize * 0.34);

    for (let li = 0; li < lines.length; li += 1) {
      const line = lines[li];
      const y = firstLineY + li * lineHeight;
      const textWidth = ctx.measureText(line).width;
      const boxW = textWidth + padX * 2;
      const boxH = scaledFontSize + padY * 2;

      ctx.shadowColor = "rgba(0, 0, 0, 0.38)";
      ctx.shadowBlur = Math.round(14 * scale);
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = Math.round(4 * scale);
      ctx.fillStyle = hexToRgba(config.accentColor, 0.84);
      drawRoundedRect(ctx, centerX - boxW / 2, y - boxH / 2, boxW, boxH, radius);
      ctx.fill();

      ctx.shadowColor = "transparent";
      ctx.fillStyle = config.textColor;
      ctx.fillText(line, centerX, y);
    }
  } else if (config.style === "clean-minimal") {
    for (let li = 0; li < lines.length; li += 1) {
      const line = lines[li];
      const y = firstLineY + li * lineHeight;

      ctx.shadowColor = "rgba(0, 0, 0, 0.72)";
      ctx.shadowBlur = Math.round(12 * scale);
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = Math.round(2 * scale);
      ctx.fillStyle = config.textColor;
      ctx.fillText(line, centerX, y);
    }
  } else if (config.style === "cinema-subtitle") {
    // Subtle lower-third dark gradient behind subtitle block
    const bandPadY = Math.round(scaledFontSize * 0.45);
    const bandTop = firstLineY - lineHeight / 2 - bandPadY;
    const bandHeight = totalHeight + bandPadY * 2;
    const grad = ctx.createLinearGradient(0, bandTop, 0, bandTop + bandHeight);
    grad.addColorStop(0, "rgba(0, 0, 0, 0)");
    grad.addColorStop(0.25, hexToRgba(config.accentColor, 0.52));
    grad.addColorStop(0.75, hexToRgba(config.accentColor, 0.52));
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, bandTop, width, bandHeight);

    ctx.lineJoin = "round";
    for (let li = 0; li < lines.length; li += 1) {
      const line = lines[li];
      const y = firstLineY + li * lineHeight;

      ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
      ctx.shadowBlur = Math.round(6 * scale);
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = Math.round(2 * scale);

      ctx.strokeStyle = "rgba(0, 0, 0, 0.82)";
      ctx.lineWidth = Math.max(2, scaledFontSize * 0.09);
      ctx.strokeText(line, centerX, y);

      ctx.fillStyle = config.textColor;
      ctx.fillText(line, centerX, y);
    }
  }

  ctx.restore();
}

export function drawStudioPreviewBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  currentTime: number,
  duration: number
): void {
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, "#1C1714");
  grad.addColorStop(0.55, "#14110F");
  grad.addColorStop(1, "#241B15");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle architectural grid
  ctx.save();
  ctx.strokeStyle = "rgba(255, 244, 232, 0.04)";
  ctx.lineWidth = 1;
  const step = Math.round(width / 16);
  for (let x = step; x < width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = step; y < height; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Subtle safe-area framing guide
  const marginX = Math.round(width * 0.06);
  const marginY = Math.round(height * 0.08);
  ctx.strokeStyle = "rgba(223, 132, 87, 0.16)";
  ctx.setLineDash([6, 6]);
  ctx.strokeRect(marginX, marginY, width - marginX * 2, height - marginY * 2);
  ctx.setLineDash([]);

  // Center studio label
  ctx.fillStyle = "rgba(244, 239, 234, 0.55)";
  ctx.font = `600 ${Math.round(height * 0.032)}px "Inter", system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("LIVE CAPTION STAGE · LOAD A LOCAL VIDEO", width / 2, height * 0.38);

  ctx.fillStyle = "rgba(158, 149, 140, 0.7)";
  ctx.font = `500 ${Math.round(height * 0.022)}px ui-monospace, SFMono-Regular, monospace`;
  ctx.fillText(
    `${formatCompactTime(currentTime)} / ${formatCompactTime(duration)} · 100% IN-BROWSER`,
    width / 2,
    height * 0.44
  );
  ctx.restore();
}

export function pickSupportedWebmMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "video/webm";
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return "video/webm";
}
