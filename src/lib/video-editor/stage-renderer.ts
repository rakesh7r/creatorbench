import type {
  BackdropConfig,
  EditorAspectRatio,
  SubtitleStyleConfig,
  WebcamOverlayConfig,
  WebcamShape,
} from "@/types/video-editor";

export interface StageBackdropPreset {
  id: string;
  label: string;
  start: string;
  end: string;
}

export const STAGE_BACKDROP_PRESETS: StageBackdropPreset[] = [
  { id: "copper-studio", label: "Copper", start: "#24150F", end: "#C96D42" },
  { id: "obsidian", label: "Obsidian", start: "#12100F", end: "#292320" },
  { id: "sage-mist", label: "Sage", start: "#16201A", end: "#506449" },
  { id: "slate-dusk", label: "Slate", start: "#121926", end: "#364A66" },
  { id: "warm-sand", label: "Sand", start: "#E8DDD0", end: "#C7A78A" },
  { id: "plum-night", label: "Plum", start: "#1D1321", end: "#59385E" },
];

export interface StageRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RenderEditorStageParams {
  width: number;
  height: number;
  aspect?: EditorAspectRatio;
  screenVideo: HTMLVideoElement | null;
  webcamVideo: HTMLVideoElement | null;
  bgImage: HTMLImageElement | null;
  backdrop: BackdropConfig;
  webcam: WebcamOverlayConfig;
  zoomScale?: number;
  zoomTargetX?: number;
  zoomTargetY?: number;
  activeSubtitleText?: string;
  subtitleStyle: SubtitleStyleConfig;
  /** Optional interactive editor overlays (omitted during export) */
  highlightWebcam?: boolean;
  isDraggingWebcam?: boolean;
  zoomCrosshair?: { x: number; y: number } | null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function getScaleRatio(width: number, height: number): number {
  return Math.max(0.45, Math.min(2.5, Math.min(width, height) / 720));
}

export function isVideoFrameReady(
  video: HTMLVideoElement | null | undefined
): video is HTMLVideoElement {
  return Boolean(
    video &&
      video.readyState >= 2 &&
      video.videoWidth > 0 &&
      video.videoHeight > 0
  );
}

export function getBackdropPreset(presetId: string): StageBackdropPreset {
  return (
    STAGE_BACKDROP_PRESETS.find((preset) => preset.id === presetId) ??
    STAGE_BACKDROP_PRESETS[0]
  );
}

export function getStageDimensions(
  aspect: EditorAspectRatio,
  resolution: "720p" | "1080p" = "720p"
): { width: number; height: number } {
  const is1080 = resolution === "1080p";
  switch (aspect) {
    case "9:16":
      return is1080 ? { width: 1080, height: 1920 } : { width: 720, height: 1280 };
    case "1:1":
      return is1080 ? { width: 1080, height: 1080 } : { width: 900, height: 900 };
    case "16:9":
    default:
      return is1080 ? { width: 1920, height: 1080 } : { width: 1280, height: 720 };
  }
}

export function formatStageTimecode(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe * 10) % 10);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${tenths}`;
}

export function isPointInRect(px: number, py: number, rect: StageRect): boolean {
  return (
    px >= rect.x &&
    px <= rect.x + rect.w &&
    py >= rect.y &&
    py <= rect.y + rect.h
  );
}

function getWebcamShapeAspect(shape: WebcamShape): number {
  switch (shape) {
    case "rect-16-9":
      return 16 / 9;
    case "rect-4-3":
      return 4 / 3;
    case "circle":
    case "square":
    default:
      return 1;
  }
}

/**
 * Computes the exact stage-space bounding rectangle for the webcam overlay.
 * Used for both rendering and pointer hit-testing during drag interactions.
 */
export function getWebcamStageRect(
  width: number,
  height: number,
  webcam: WebcamOverlayConfig
): StageRect {
  const sizePct = clamp(webcam.sizePct, 8, 60);
  const shapeAspect = getWebcamShapeAspect(webcam.shape);

  let h = Math.round(height * (sizePct / 100));
  let w = Math.round(h * shapeAspect);

  const maxW = Math.round(width * 0.85);
  if (w > maxW && w > 0) {
    const downscale = maxW / w;
    w = maxW;
    h = Math.max(24, Math.round(h * downscale));
  }

  const maxH = Math.round(height * 0.85);
  if (h > maxH && h > 0) {
    const downscale = maxH / h;
    h = maxH;
    w = Math.max(24, Math.round(w * downscale));
  }

  const cx = clamp(webcam.x, 0, 1) * width;
  const cy = clamp(webcam.y, 0, 1) * height;

  const x = Math.round(clamp(cx - w / 2, 0, Math.max(0, width - w)));
  const y = Math.round(clamp(cy - h / 2, 0, Math.max(0, height - h)));

  return { x, y, w, h };
}

/**
 * Computes the centered, aspect-preserving rectangle for the screen video card.
 */
export function getScreenCardRect(
  width: number,
  height: number,
  backdrop: BackdropConfig,
  screenVideo: HTMLVideoElement | null
): StageRect {
  const scaleRatio = getScaleRatio(width, height);
  const pad = Math.max(0, Math.round(backdrop.padding * scaleRatio));
  const availW = Math.max(80, width - pad * 2);
  const availH = Math.max(80, height - pad * 2);

  let drawW = availW;
  let drawH = availH;

  if (isVideoFrameReady(screenVideo)) {
    const vidScale = Math.min(
      availW / screenVideo.videoWidth,
      availH / screenVideo.videoHeight
    );
    drawW = Math.max(40, Math.round(screenVideo.videoWidth * vidScale));
    drawH = Math.max(40, Math.round(screenVideo.videoHeight * vidScale));
  } else {
    // Keep a balanced 16:9 studio placeholder card inside portrait/square stages
    const placeholderAspect = 16 / 9;
    const fitScale = Math.min(availW / placeholderAspect, availH);
    drawW = Math.max(40, Math.round(fitScale * placeholderAspect));
    drawH = Math.max(40, Math.round(fitScale));
  }

  const x = Math.round((width - drawW) / 2);
  const y = Math.round((height - drawH) / 2);

  return { x, y, w: drawW, h: drawH };
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
): void {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function renderBackdropLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  backdrop: BackdropConfig,
  bgImage: HTMLImageElement | null
): void {
  if (backdrop.mode === "image" && bgImage && bgImage.naturalWidth > 0) {
    const scaleRatio = getScaleRatio(width, height);
    const blurPx = Math.max(0, backdrop.blurPx * scaleRatio);
    const bleed = blurPx * 2.2;
    const scale = Math.max(
      (width + bleed * 2) / bgImage.naturalWidth,
      (height + bleed * 2) / bgImage.naturalHeight
    );
    const dw = bgImage.naturalWidth * scale;
    const dh = bgImage.naturalHeight * scale;

    ctx.save();
    if (blurPx > 0) {
      ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
    }
    ctx.drawImage(bgImage, (width - dw) / 2, (height - dh) / 2, dw, dh);
    ctx.restore();

    const dim = clamp(backdrop.dimOpacity, 0, 0.92);
    if (dim > 0) {
      ctx.fillStyle = `rgba(10, 9, 8, ${dim})`;
      ctx.fillRect(0, 0, width, height);
    }
    return;
  }

  const preset = getBackdropPreset(backdrop.presetId);
  const start =
    backdrop.mode === "custom-gradient" ? backdrop.customStart : preset.start;
  const end =
    backdrop.mode === "custom-gradient" ? backdrop.customEnd : preset.end;

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, start);
  grad.addColorStop(1, end);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
}

function renderScreenCardLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  backdrop: BackdropConfig,
  screenVideo: HTMLVideoElement | null,
  zoomScale: number,
  zoomTargetX: number,
  zoomTargetY: number
): StageRect {
  const scaleRatio = getScaleRatio(width, height);
  const pad = Math.max(0, Math.round(backdrop.padding * scaleRatio));
  const radius = Math.max(0, Math.round(backdrop.borderRadius * scaleRatio));
  const card = getScreenCardRect(width, height, backdrop, screenVideo);

  // Soft studio drop shadow behind the screen card
  if (backdrop.shadowDepth > 0 && pad > 0) {
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.52)";
    ctx.shadowBlur = backdrop.shadowDepth * 1.55 * scaleRatio;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.round(backdrop.shadowDepth * 0.45 * scaleRatio);
    drawRoundedRectPath(ctx, card.x, card.y, card.w, card.h, radius);
    ctx.fillStyle = "#0F0E0D";
    ctx.fill();
    ctx.restore();
  }

  // Clipped screen card with pan-clamped smooth zoom transform
  ctx.save();
  drawRoundedRectPath(ctx, card.x, card.y, card.w, card.h, radius);
  ctx.clip();

  if (isVideoFrameReady(screenVideo)) {
    const safeZoom = clamp(Number.isFinite(zoomScale) ? zoomScale : 1, 1, 5);
    const tx = clamp(Number.isFinite(zoomTargetX) ? zoomTargetX : 0.5, 0, 1);
    const ty = clamp(Number.isFinite(zoomTargetY) ? zoomTargetY : 0.5, 0, 1);

    const scaledW = card.w * safeZoom;
    const scaledH = card.h * safeZoom;
    const offsetX = clamp(card.w / 2 - tx * scaledW, card.w - scaledW, 0);
    const offsetY = clamp(card.h / 2 - ty * scaledH, card.h - scaledH, 0);

    ctx.drawImage(
      screenVideo,
      card.x + offsetX,
      card.y + offsetY,
      scaledW,
      scaledH
    );
  } else {
    // Crisp studio placeholder when no screen source is loaded yet
    ctx.fillStyle = "#161311";
    ctx.fillRect(card.x, card.y, card.w, card.h);

    const barH = Math.round(32 * scaleRatio);
    ctx.fillStyle = "#201C19";
    ctx.fillRect(card.x, card.y, card.w, barH);

    const dots = ["#E06C5A", "#E2B25C", "#78A86C"];
    dots.forEach((col, index) => {
      ctx.beginPath();
      ctx.fillStyle = col;
      ctx.arc(
        card.x + Math.round((18 + index * 16) * scaleRatio),
        card.y + barH / 2,
        Math.round(4.5 * scaleRatio),
        0,
        Math.PI * 2
      );
      ctx.fill();
    });

    ctx.fillStyle = "rgba(244, 239, 234, 0.82)";
    ctx.font = `600 ${Math.round(20 * scaleRatio)}px "Inter", -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      "Record or import a video to begin editing",
      card.x + card.w / 2,
      card.y + card.h / 2 - Math.round(8 * scaleRatio)
    );

    ctx.fillStyle = "rgba(158, 149, 140, 0.78)";
    ctx.font = `500 ${Math.round(13 * scaleRatio)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText(
      "100% Local · Drag Webcam · Click-to-Zoom · Burned Subtitles",
      card.x + card.w / 2,
      card.y + card.h / 2 + Math.round(18 * scaleRatio)
    );
  }

  ctx.restore();

  // Subtle hairline card border
  if (pad > 0) {
    ctx.save();
    drawRoundedRectPath(ctx, card.x, card.y, card.w, card.h, radius);
    ctx.strokeStyle = "rgba(255, 244, 232, 0.16)";
    ctx.lineWidth = Math.max(1, 1.5 * scaleRatio);
    ctx.stroke();
    ctx.restore();
  }

  return card;
}

function renderWebcamOverlayLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  webcam: WebcamOverlayConfig,
  webcamVideo: HTMLVideoElement | null,
  highlightWebcam: boolean,
  isDraggingWebcam: boolean
): void {
  if (!webcam.enabled || !isVideoFrameReady(webcamVideo)) {
    return;
  }

  const scaleRatio = getScaleRatio(width, height);
  const rect = getWebcamStageRect(width, height, webcam);
  const radius =
    webcam.shape === "circle"
      ? Math.min(rect.w, rect.h) / 2
      : Math.min(
          Math.min(rect.w, rect.h) / 2,
          Math.max(0, Math.round(webcam.borderRadius * scaleRatio))
        );

  // Drop shadow
  if (webcam.shadow) {
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.56)";
    ctx.shadowBlur = Math.round(22 * scaleRatio);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.round(8 * scaleRatio);
    drawRoundedRectPath(ctx, rect.x, rect.y, rect.w, rect.h, radius);
    ctx.fillStyle = "#110F0E";
    ctx.fill();
    ctx.restore();
  }

  // Clipped cover-fit webcam feed with optional horizontal mirror
  ctx.save();
  drawRoundedRectPath(ctx, rect.x, rect.y, rect.w, rect.h, radius);
  ctx.clip();

  const coverScale = Math.max(
    rect.w / webcamVideo.videoWidth,
    rect.h / webcamVideo.videoHeight
  );
  const camW = webcamVideo.videoWidth * coverScale;
  const camH = webcamVideo.videoHeight * coverScale;

  if (webcam.mirror) {
    ctx.translate(rect.x + rect.w, rect.y);
    ctx.scale(-1, 1);
    ctx.drawImage(
      webcamVideo,
      (rect.w - camW) / 2,
      (rect.h - camH) / 2,
      camW,
      camH
    );
  } else {
    ctx.drawImage(
      webcamVideo,
      rect.x + (rect.w - camW) / 2,
      rect.y + (rect.h - camH) / 2,
      camW,
      camH
    );
  }
  ctx.restore();

  // Accent ring
  if (webcam.ringWidth > 0) {
    ctx.save();
    drawRoundedRectPath(ctx, rect.x, rect.y, rect.w, rect.h, radius);
    ctx.strokeStyle = webcam.ringColor;
    ctx.lineWidth = Math.max(1.5, webcam.ringWidth * scaleRatio);
    ctx.stroke();
    ctx.restore();
  }

  // Interactive editor selection highlight while hovering or dragging
  if (highlightWebcam || isDraggingWebcam) {
    const inset = Math.round(5 * scaleRatio);
    ctx.save();
    drawRoundedRectPath(
      ctx,
      rect.x - inset,
      rect.y - inset,
      rect.w + inset * 2,
      rect.h + inset * 2,
      radius + inset
    );
    ctx.strokeStyle = isDraggingWebcam
      ? "#DF8457"
      : "rgba(244, 239, 234, 0.85)";
    ctx.lineWidth = Math.max(2, 2.2 * scaleRatio);
    ctx.setLineDash(isDraggingWebcam ? [] : [Math.round(6 * scaleRatio), Math.round(4 * scaleRatio)]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
}

function wrapSubtitleLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidthPx: number,
  maxCharsPerLine: number
): string[] {
  const safeMaxChars = Math.max(10, maxCharsPerLine);
  const paragraphs = text.replace(/\r\n?/g, "\n").split("\n");
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;

    let currentLine = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${currentLine} ${words[i]}`;
      const fitsChars = candidate.length <= safeMaxChars;
      const fitsWidth = ctx.measureText(candidate).width <= maxWidthPx;

      if (fitsChars && fitsWidth) {
        currentLine = candidate;
      } else {
        lines.push(currentLine);
        currentLine = words[i];
      }
    }
    lines.push(currentLine);
  }

  return lines;
}

function renderBurnedSubtitleLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  rawText: string,
  style: SubtitleStyleConfig
): void {
  const trimmed = rawText.trim();
  if (!style.enabled || !trimmed) {
    return;
  }

  const scale = getScaleRatio(width, height);
  const scaledFontSize = Math.max(14, Math.round(style.fontSize * scale));
  const displayText = style.uppercase ? trimmed.toUpperCase() : trimmed;
  const maxWidthPx = Math.max(140, width * 0.86);

  ctx.save();

  switch (style.preset) {
    case "bold-pop":
      ctx.font = `900 ${scaledFontSize}px "Inter", "Arial Black", system-ui, sans-serif`;
      break;
    case "pill":
      ctx.font = `700 ${scaledFontSize}px "Inter", -apple-system, BlinkMacSystemFont, sans-serif`;
      break;
    case "minimal":
      ctx.font = `600 ${scaledFontSize}px "Inter", -apple-system, BlinkMacSystemFont, sans-serif`;
      break;
    case "cinema":
      ctx.font = `500 ${scaledFontSize}px Georgia, "Times New Roman", serif`;
      break;
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const lines = wrapSubtitleLines(
    ctx,
    displayText,
    maxWidthPx,
    style.maxCharsPerLine
  );
  if (lines.length === 0) {
    ctx.restore();
    return;
  }

  const lineHeight = scaledFontSize * 1.28;
  const totalHeight = lines.length * lineHeight;
  const anchorY = height * clamp(style.positionY, 0.1, 0.95);
  const safeMargin = Math.round(20 * scale);
  const clampedCenterY = clamp(
    anchorY,
    totalHeight / 2 + safeMargin,
    Math.max(totalHeight / 2 + safeMargin, height - totalHeight / 2 - safeMargin)
  );
  const firstLineY = clampedCenterY - totalHeight / 2 + lineHeight / 2;
  const centerX = width / 2;

  if (style.preset === "bold-pop") {
    ctx.lineJoin = "round";
    ctx.miterLimit = 2;
    const strokeWidth = Math.max(4, scaledFontSize * 0.18);

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const y = firstLineY + i * lineHeight;

      ctx.shadowColor = "rgba(0, 0, 0, 0.86)";
      ctx.shadowBlur = Math.round(10 * scale);
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = Math.round(4 * scale);

      ctx.strokeStyle = style.outlineColor;
      ctx.lineWidth = strokeWidth;
      ctx.strokeText(line, centerX, y);

      ctx.shadowColor = "transparent";
      ctx.fillStyle = style.textColor;
      ctx.fillText(line, centerX, y);
    }
  } else if (style.preset === "pill") {
    const padX = Math.round(scaledFontSize * 0.52);
    const padY = Math.round(scaledFontSize * 0.24);
    const radius = Math.round(scaledFontSize * 0.36);

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const y = firstLineY + i * lineHeight;
      const textWidth = ctx.measureText(line).width;
      const boxW = textWidth + padX * 2;
      const boxH = scaledFontSize + padY * 2;

      ctx.shadowColor = "rgba(0, 0, 0, 0.36)";
      ctx.shadowBlur = Math.round(14 * scale);
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = Math.round(4 * scale);
      ctx.fillStyle = style.backgroundColor;
      drawRoundedRectPath(
        ctx,
        centerX - boxW / 2,
        y - boxH / 2,
        boxW,
        boxH,
        radius
      );
      ctx.fill();

      ctx.shadowColor = "transparent";
      ctx.fillStyle = style.textColor;
      ctx.fillText(line, centerX, y);
    }
  } else if (style.preset === "minimal") {
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const y = firstLineY + i * lineHeight;

      ctx.shadowColor = "rgba(0, 0, 0, 0.74)";
      ctx.shadowBlur = Math.round(12 * scale);
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = Math.round(2 * scale);
      ctx.fillStyle = style.textColor;
      ctx.fillText(line, centerX, y);
    }
  } else if (style.preset === "cinema") {
    const bandPadY = Math.round(scaledFontSize * 0.45);
    const bandTop = firstLineY - lineHeight / 2 - bandPadY;
    const bandHeight = totalHeight + bandPadY * 2;
    const grad = ctx.createLinearGradient(0, bandTop, 0, bandTop + bandHeight);
    grad.addColorStop(0, "rgba(0, 0, 0, 0)");
    grad.addColorStop(0.25, style.backgroundColor);
    grad.addColorStop(0.75, style.backgroundColor);
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, bandTop, width, bandHeight);

    ctx.lineJoin = "round";
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const y = firstLineY + i * lineHeight;

      ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
      ctx.shadowBlur = Math.round(6 * scale);
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = Math.round(2 * scale);

      ctx.strokeStyle = style.outlineColor;
      ctx.lineWidth = Math.max(2, scaledFontSize * 0.09);
      ctx.strokeText(line, centerX, y);

      ctx.fillStyle = style.textColor;
      ctx.fillText(line, centerX, y);
    }
  }

  ctx.restore();
}

function renderZoomCrosshairOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cardRect: StageRect,
  crosshair: { x: number; y: number } | null | undefined
): void {
  if (!crosshair) return;

  const scale = getScaleRatio(width, height);
  const cx = clamp(crosshair.x, cardRect.x, cardRect.x + cardRect.w);
  const cy = clamp(crosshair.y, cardRect.y, cardRect.y + cardRect.h);
  const arm = Math.round(18 * scale);
  const ringR = Math.round(12 * scale);

  ctx.save();

  // Subtle guide lines across the screen card
  ctx.strokeStyle = "rgba(223, 132, 87, 0.35)";
  ctx.lineWidth = Math.max(1, 1.25 * scale);
  ctx.setLineDash([Math.round(5 * scale), Math.round(5 * scale)]);
  ctx.beginPath();
  ctx.moveTo(cardRect.x, cy);
  ctx.lineTo(cardRect.x + cardRect.w, cy);
  ctx.moveTo(cx, cardRect.y);
  ctx.lineTo(cx, cardRect.y + cardRect.h);
  ctx.stroke();
  ctx.setLineDash([]);

  // Crisp target reticle
  ctx.strokeStyle = "#DF8457";
  ctx.lineWidth = Math.max(2, 2.2 * scale);
  ctx.beginPath();
  ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - arm, cy);
  ctx.lineTo(cx - ringR * 0.45, cy);
  ctx.moveTo(cx + ringR * 0.45, cy);
  ctx.lineTo(cx + arm, cy);
  ctx.moveTo(cx, cy - arm);
  ctx.lineTo(cx, cy - ringR * 0.45);
  ctx.moveTo(cx, cy + ringR * 0.45);
  ctx.lineTo(cx, cy + arm);
  ctx.stroke();

  ctx.fillStyle = "#F4EFEA";
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(2, 2.5 * scale), 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Pure Canvas compositor that renders a single frame of the Video Editor stage:
 * Studio Backdrop -> Screen Card (with Zoom) -> Webcam Overlay -> Burned Subtitles.
 */
export function renderEditorStageFrame(
  ctx: CanvasRenderingContext2D,
  params: RenderEditorStageParams
): void {
  const {
    width,
    height,
    screenVideo,
    webcamVideo,
    bgImage,
    backdrop,
    webcam,
    zoomScale = 1,
    zoomTargetX = 0.5,
    zoomTargetY = 0.5,
    activeSubtitleText = "",
    subtitleStyle,
    highlightWebcam = false,
    isDraggingWebcam = false,
    zoomCrosshair = null,
  } = params;

  if (width <= 0 || height <= 0) return;

  // 1. Studio Backdrop
  renderBackdropLayer(ctx, width, height, backdrop, bgImage);

  // 2. Screen Video Card with smooth pan-clamped Zoom Transform
  const cardRect = renderScreenCardLayer(
    ctx,
    width,
    height,
    backdrop,
    screenVideo,
    zoomScale,
    zoomTargetX,
    zoomTargetY
  );

  // 3. Draggable Webcam Overlay
  renderWebcamOverlayLayer(
    ctx,
    width,
    height,
    webcam,
    webcamVideo,
    highlightWebcam,
    isDraggingWebcam
  );

  // 4. Burned-In Subtitles
  renderBurnedSubtitleLayer(
    ctx,
    width,
    height,
    activeSubtitleText,
    subtitleStyle
  );

  // 5. Optional Live Crosshair (Click-to-Zoom mode in editor only)
  if (zoomCrosshair) {
    renderZoomCrosshairOverlay(ctx, width, height, cardRect, zoomCrosshair);
  }
}
