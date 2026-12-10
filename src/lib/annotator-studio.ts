export type AnnotatorToolMode =
  | "pixelate"
  | "blur"
  | "redact"
  | "arrow"
  | "rect"
  | "step"
  | "callout";

export interface NormalizedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface BaseAnnotation {
  id: string;
  color: string;
  strokeWidth: number;
}

export interface PixelateAnnotation extends BaseAnnotation {
  type: "pixelate";
  x: number;
  y: number;
  width: number;
  height: number;
  blockSize: number;
}

export interface BlurAnnotation extends BaseAnnotation {
  type: "blur";
  x: number;
  y: number;
  width: number;
  height: number;
  blurRadius: number;
}

export interface RedactAnnotation extends BaseAnnotation {
  type: "redact";
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ArrowAnnotation extends BaseAnnotation {
  type: "arrow";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface RectAnnotation extends BaseAnnotation {
  type: "rect";
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface StepAnnotation extends BaseAnnotation {
  type: "step";
  x: number;
  y: number;
  stepNumber: number;
}

export interface CalloutAnnotation extends BaseAnnotation {
  type: "callout";
  x: number;
  y: number;
  text: string;
}

export type AnnotationObject =
  | PixelateAnnotation
  | BlurAnnotation
  | RedactAnnotation
  | ArrowAnnotation
  | RectAnnotation
  | StepAnnotation
  | CalloutAnnotation;

export interface AnnotatorToolMeta {
  id: AnnotatorToolMode;
  label: string;
  shortLabel: string;
  group: "privacy" | "callout";
  hotkey: string;
  hint: string;
}

export const ANNOTATOR_TOOLS: AnnotatorToolMeta[] = [
  {
    id: "pixelate",
    label: "Pixelate Box",
    shortLabel: "Pixelate",
    group: "privacy",
    hotkey: "P",
    hint: "Drag over API keys, emails, or tokens for true block pixelation",
  },
  {
    id: "blur",
    label: "Blur Box",
    shortLabel: "Blur",
    group: "privacy",
    hotkey: "B",
    hint: "Drag to softly blur sensitive regions or faces",
  },
  {
    id: "redact",
    label: "Solid Redact Bar",
    shortLabel: "Redact",
    group: "privacy",
    hotkey: "S",
    hint: "Drag to cover private text with an opaque bar",
  },
  {
    id: "arrow",
    label: "Arrow",
    shortLabel: "Arrow",
    group: "callout",
    hotkey: "A",
    hint: "Drag from start to target to draw a crisp vector arrow",
  },
  {
    id: "rect",
    label: "Highlight Box",
    shortLabel: "Box",
    group: "callout",
    hotkey: "R",
    hint: "Drag to outline a UI element or region",
  },
  {
    id: "step",
    label: "Step Badge",
    shortLabel: "Step",
    group: "callout",
    hotkey: "N",
    hint: "Click to place auto-incrementing numbered badges (1, 2, 3...)",
  },
  {
    id: "callout",
    label: "Text Callout Pill",
    shortLabel: "Text Pill",
    group: "callout",
    hotkey: "T",
    hint: "Click anywhere to place a crisp caption pill",
  },
];

export const ANNOTATOR_COLORS = [
  { label: "Terracotta", hex: "#DF8457" },
  { label: "Crimson", hex: "#EF4444" },
  { label: "Amber", hex: "#F59E0B" },
  { label: "Sage", hex: "#84CC16" },
  { label: "Cobalt", hex: "#3B82F6" },
  { label: "Obsidian", hex: "#110F0E" },
  { label: "Chalk", hex: "#F4EFEA" },
] as const;

export function createAnnotationId(): string {
  return `ann-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function normalizeRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number
): NormalizedRect {
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    width: Math.abs(x2 - x1),
    height: Math.abs(y2 - y1),
  };
}

export function clampRectToBounds(
  rect: NormalizedRect,
  maxWidth: number,
  maxHeight: number
): NormalizedRect {
  const x = Math.max(0, Math.min(maxWidth, Math.round(rect.x)));
  const y = Math.max(0, Math.min(maxHeight, Math.round(rect.y)));
  const x2 = Math.max(0, Math.min(maxWidth, Math.round(rect.x + rect.width)));
  const y2 = Math.max(0, Math.min(maxHeight, Math.round(rect.y + rect.height)));
  return {
    x,
    y,
    width: Math.max(0, x2 - x),
    height: Math.max(0, y2 - y),
  };
}

export function getNextStepNumber(annotations: AnnotationObject[]): number {
  let max = 0;
  for (const ann of annotations) {
    if (ann.type === "step" && ann.stepNumber > max) {
      max = ann.stepNumber;
    }
  }
  return max + 1;
}

export function getResolutionScale(width: number, height: number): number {
  const minDim = Math.min(width, height);
  return Math.max(1, Math.min(2.6, minDim / 900));
}

function getContrastingTextColor(hex: string): string {
  const clean = hex.replace("#", "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  if (full.length !== 6) return "#FFFFFF";
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? "#110F0E" : "#FAF7F4";
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  if (full.length !== 6) return `rgba(223, 132, 87, ${alpha})`;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function renderPixelateBox(
  ctx: CanvasRenderingContext2D,
  ann: PixelateAnnotation,
  canvasWidth: number,
  canvasHeight: number
): void {
  const bounds = clampRectToBounds(ann, canvasWidth, canvasHeight);
  if (bounds.width < 2 || bounds.height < 2) return;

  const block = Math.max(4, Math.round(ann.blockSize));
  const imageData = ctx.getImageData(
    bounds.x,
    bounds.y,
    bounds.width,
    bounds.height
  );
  const { data, width, height } = imageData;

  for (let by = 0; by < height; by += block) {
    const maxY = Math.min(by + block, height);
    for (let bx = 0; bx < width; bx += block) {
      const maxX = Math.min(bx + block, width);
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let aSum = 0;
      let count = 0;

      for (let py = by; py < maxY; py++) {
        const rowOffset = py * width * 4;
        for (let px = bx; px < maxX; px++) {
          const idx = rowOffset + px * 4;
          rSum += data[idx];
          gSum += data[idx + 1];
          bSum += data[idx + 2];
          aSum += data[idx + 3];
          count++;
        }
      }

      if (count === 0) continue;
      const rAvg = Math.round(rSum / count);
      const gAvg = Math.round(gSum / count);
      const bAvg = Math.round(bSum / count);
      const aAvg = Math.round(aSum / count);

      for (let py = by; py < maxY; py++) {
        const rowOffset = py * width * 4;
        for (let px = bx; px < maxX; px++) {
          const idx = rowOffset + px * 4;
          data[idx] = rAvg;
          data[idx + 1] = gAvg;
          data[idx + 2] = bAvg;
          data[idx + 3] = aAvg;
        }
      }
    }
  }

  ctx.putImageData(imageData, bounds.x, bounds.y);
}

function renderBlurBox(
  ctx: CanvasRenderingContext2D,
  sourceImage: HTMLImageElement,
  ann: BlurAnnotation,
  canvasWidth: number,
  canvasHeight: number
): void {
  const bounds = clampRectToBounds(ann, canvasWidth, canvasHeight);
  if (bounds.width < 2 || bounds.height < 2) return;

  ctx.save();
  drawRoundedRectPath(ctx, bounds.x, bounds.y, bounds.width, bounds.height, 4);
  ctx.clip();
  ctx.filter = `blur(${Math.max(4, Math.round(ann.blurRadius))}px)`;
  ctx.drawImage(sourceImage, 0, 0, canvasWidth, canvasHeight);
  ctx.filter = "none";
  ctx.restore();
}

function renderRedactBar(
  ctx: CanvasRenderingContext2D,
  ann: RedactAnnotation,
  canvasWidth: number,
  canvasHeight: number
): void {
  const bounds = clampRectToBounds(ann, canvasWidth, canvasHeight);
  if (bounds.width < 2 || bounds.height < 2) return;

  ctx.save();
  ctx.fillStyle = ann.color;
  drawRoundedRectPath(ctx, bounds.x, bounds.y, bounds.width, bounds.height, 3);
  ctx.fill();
  ctx.restore();
}

function renderArrow(
  ctx: CanvasRenderingContext2D,
  ann: ArrowAnnotation,
  scale: number
): void {
  const dx = ann.x2 - ann.x1;
  const dy = ann.y2 - ann.y1;
  const len = Math.hypot(dx, dy);
  if (len < 4) return;

  const angle = Math.atan2(dy, dx);
  const stroke = Math.max(2, ann.strokeWidth * scale);
  const headLength = Math.min(len * 0.65, Math.max(16 * scale, stroke * 4.2));
  const headWidth = headLength * 0.68;

  const shaftEndX = ann.x2 - Math.cos(angle) * (headLength * 0.72);
  const shaftEndY = ann.y2 - Math.sin(angle) * (headLength * 0.72);

  const leftX =
    ann.x2 -
    Math.cos(angle) * headLength +
    Math.cos(angle + Math.PI / 2) * (headWidth / 2);
  const leftY =
    ann.y2 -
    Math.sin(angle) * headLength +
    Math.sin(angle + Math.PI / 2) * (headWidth / 2);

  const rightX =
    ann.x2 -
    Math.cos(angle) * headLength +
    Math.cos(angle - Math.PI / 2) * (headWidth / 2);
  const rightY =
    ann.y2 -
    Math.sin(angle) * headLength +
    Math.sin(angle - Math.PI / 2) * (headWidth / 2);

  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
  ctx.shadowBlur = 8 * scale;
  ctx.shadowOffsetY = 2 * scale;

  ctx.strokeStyle = ann.color;
  ctx.lineWidth = stroke;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  ctx.beginPath();
  ctx.moveTo(ann.x1, ann.y1);
  ctx.lineTo(shaftEndX, shaftEndY);
  ctx.stroke();

  ctx.fillStyle = ann.color;
  ctx.beginPath();
  ctx.moveTo(ann.x2, ann.y2);
  ctx.lineTo(leftX, leftY);
  ctx.lineTo(shaftEndX, shaftEndY);
  ctx.lineTo(rightX, rightY);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function renderHighlightRect(
  ctx: CanvasRenderingContext2D,
  ann: RectAnnotation,
  scale: number
): void {
  if (ann.width < 2 || ann.height < 2) return;

  const stroke = Math.max(2, ann.strokeWidth * scale);
  const radius = Math.min(10 * scale, stroke * 1.6);

  ctx.save();
  drawRoundedRectPath(ctx, ann.x, ann.y, ann.width, ann.height, radius);
  ctx.fillStyle = hexToRgba(ann.color, 0.1);
  ctx.fill();

  ctx.shadowColor = "rgba(0, 0, 0, 0.28)";
  ctx.shadowBlur = 6 * scale;
  ctx.shadowOffsetY = 1.5 * scale;
  ctx.strokeStyle = ann.color;
  ctx.lineWidth = stroke;
  ctx.stroke();
  ctx.restore();
}

function renderStepBadge(
  ctx: CanvasRenderingContext2D,
  ann: StepAnnotation,
  scale: number
): void {
  const radius = Math.max(15 * scale, ann.strokeWidth * 3.2 * scale);
  const textColor = getContrastingTextColor(ann.color);
  const ringColor = textColor === "#110F0E" ? "rgba(17, 15, 14, 0.25)" : "rgba(255, 255, 255, 0.9)";

  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
  ctx.shadowBlur = 10 * scale;
  ctx.shadowOffsetY = 3 * scale;

  ctx.beginPath();
  ctx.arc(ann.x, ann.y, radius, 0, Math.PI * 2);
  ctx.fillStyle = ann.color;
  ctx.fill();

  ctx.shadowColor = "transparent";
  ctx.lineWidth = Math.max(2, 2.2 * scale);
  ctx.strokeStyle = ringColor;
  ctx.stroke();

  const fontSize = Math.round(radius * 1.08);
  ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
  ctx.fillStyle = textColor;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(ann.stepNumber), ann.x, ann.y + 0.5 * scale);
  ctx.restore();
}

function renderCalloutPill(
  ctx: CanvasRenderingContext2D,
  ann: CalloutAnnotation,
  scale: number,
  canvasWidth: number,
  canvasHeight: number
): void {
  const label = ann.text.trim();
  if (!label) return;

  const fontSize = Math.round(Math.max(14 * scale, (11 + ann.strokeWidth * 0.9) * scale));
  const padX = Math.round(14 * scale);
  const padY = Math.round(8 * scale);

  ctx.save();
  ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
  const textMetrics = ctx.measureText(label);
  const pillW = Math.ceil(textMetrics.width + padX * 2);
  const pillH = Math.ceil(fontSize + padY * 2);

  const clampedX = Math.max(
    8,
    Math.min(canvasWidth - pillW - 8, Math.round(ann.x - pillW / 2))
  );
  const clampedY = Math.max(
    8,
    Math.min(canvasHeight - pillH - 8, Math.round(ann.y - pillH / 2))
  );

  const textColor = getContrastingTextColor(ann.color);
  const borderColor =
    textColor === "#110F0E" ? "rgba(17, 15, 14, 0.22)" : "rgba(255, 255, 255, 0.25)";

  ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
  ctx.shadowBlur = 12 * scale;
  ctx.shadowOffsetY = 3 * scale;

  drawRoundedRectPath(ctx, clampedX, clampedY, pillW, pillH, pillH / 2);
  ctx.fillStyle = ann.color;
  ctx.fill();

  ctx.shadowColor = "transparent";
  ctx.lineWidth = Math.max(1.5, 1.5 * scale);
  ctx.strokeStyle = borderColor;
  ctx.stroke();

  ctx.fillStyle = textColor;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, clampedX + pillW / 2, clampedY + pillH / 2 + 0.5 * scale);
  ctx.restore();
}

function renderAnnotationObject(
  ctx: CanvasRenderingContext2D,
  sourceImage: HTMLImageElement,
  ann: AnnotationObject,
  canvasWidth: number,
  canvasHeight: number,
  scale: number
): void {
  switch (ann.type) {
    case "pixelate":
      renderPixelateBox(ctx, ann, canvasWidth, canvasHeight);
      break;
    case "blur":
      renderBlurBox(ctx, sourceImage, ann, canvasWidth, canvasHeight);
      break;
    case "redact":
      renderRedactBar(ctx, ann, canvasWidth, canvasHeight);
      break;
    case "arrow":
      renderArrow(ctx, ann, scale);
      break;
    case "rect":
      renderHighlightRect(ctx, ann, scale);
      break;
    case "step":
      renderStepBadge(ctx, ann, scale);
      break;
    case "callout":
      renderCalloutPill(ctx, ann, scale, canvasWidth, canvasHeight);
      break;
  }
}

function renderDraftOutline(
  ctx: CanvasRenderingContext2D,
  draft: AnnotationObject,
  scale: number
): void {
  if (draft.type !== "pixelate" && draft.type !== "blur") return;
  if (draft.width < 2 || draft.height < 2) return;

  ctx.save();
  ctx.strokeStyle = "rgba(244, 239, 234, 0.9)";
  ctx.lineWidth = Math.max(1.5, 1.5 * scale);
  ctx.setLineDash([6 * scale, 4 * scale]);
  ctx.strokeRect(draft.x, draft.y, draft.width, draft.height);
  ctx.restore();
}

export function renderAnnotatedCanvas(
  ctx: CanvasRenderingContext2D,
  sourceImage: HTMLImageElement,
  annotations: AnnotationObject[],
  draftAnnotation?: AnnotationObject | null
): void {
  const width = sourceImage.naturalWidth || sourceImage.width;
  const height = sourceImage.naturalHeight || sourceImage.height;
  if (width === 0 || height === 0) return;

  if (ctx.canvas.width !== width || ctx.canvas.height !== height) {
    ctx.canvas.width = width;
    ctx.canvas.height = height;
  }

  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(sourceImage, 0, 0, width, height);

  const scale = getResolutionScale(width, height);

  for (const ann of annotations) {
    renderAnnotationObject(ctx, sourceImage, ann, width, height, scale);
  }

  if (draftAnnotation) {
    renderAnnotationObject(ctx, sourceImage, draftAnnotation, width, height, scale);
    renderDraftOutline(ctx, draftAnnotation, scale);
  }
}

export function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not decode image file."));
    };
    img.src = url;
  });
}

export async function exportAnnotatedPng(
  sourceImage: HTMLImageElement,
  annotations: AnnotationObject[]
): Promise<{ blob: Blob; url: string; width: number; height: number }> {
  const width = sourceImage.naturalWidth || sourceImage.width;
  const height = sourceImage.naturalHeight || sourceImage.height;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("2D canvas context unavailable.");
  }

  renderAnnotatedCanvas(ctx, sourceImage, annotations);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) resolve(result);
      else reject(new Error("Failed to encode PNG."));
    }, "image/png");
  });

  return {
    blob,
    url: URL.createObjectURL(blob),
    width,
    height,
  };
}

export async function copyPngBlobToClipboard(blob: Blob): Promise<boolean> {
  if (
    typeof navigator === "undefined" ||
    !navigator.clipboard ||
    typeof ClipboardItem === "undefined"
  ) {
    return false;
  }

  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    return true;
  } catch {
    return false;
  }
}

export async function createSampleScreenshotFile(): Promise<File> {
  const width = 1280;
  const height = 760;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("2D canvas context unavailable.");
  }

  // Dark product dashboard mockup with synthetic credentials to redact
  ctx.fillStyle = "#141211";
  ctx.fillRect(0, 0, width, height);

  // Top browser chrome
  ctx.fillStyle = "#1D1A18";
  ctx.fillRect(0, 0, width, 54);
  ctx.fillStyle = "rgba(255,244,232,0.08)";
  ctx.fillRect(0, 53, width, 1);

  const dots = ["#FF5F56", "#FFBD2E", "#27C93F"];
  dots.forEach((c, idx) => {
    ctx.beginPath();
    ctx.arc(28 + idx * 20, 27, 6, 0, Math.PI * 2);
    ctx.fillStyle = c;
    ctx.fill();
  });

  ctx.fillStyle = "#2A2522";
  drawRoundedRectPath(ctx, 120, 14, 420, 26, 6);
  ctx.fill();
  ctx.fillStyle = "#9E958C";
  ctx.font = '500 13px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText("app.acme-cloud.dev/settings/api-keys", 136, 31);

  // Sidebar
  ctx.fillStyle = "#181513";
  ctx.fillRect(0, 54, 240, height - 54);
  ctx.fillStyle = "rgba(255,244,232,0.08)";
  ctx.fillRect(240, 54, 1, height - 54);

  const navItems = ["Overview", "Deployments", "API Keys & Secrets", "Webhooks", "Billing"];
  navItems.forEach((item, idx) => {
    const y = 96 + idx * 44;
    if (idx === 2) {
      ctx.fillStyle = "rgba(223, 132, 87, 0.16)";
      drawRoundedRectPath(ctx, 18, y - 22, 204, 34, 6);
      ctx.fill();
      ctx.fillStyle = "#DF8457";
    } else {
      ctx.fillStyle = "#9E958C";
    }
    ctx.font = '600 14px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillText(item, 32, y);
  });

  // Main heading
  ctx.fillStyle = "#F4EFEA";
  ctx.font = '700 28px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText("Production API Keys", 292, 122);

  ctx.fillStyle = "#9E958C";
  ctx.font = '400 15px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText(
    "Keep these secrets private before sharing screenshots in docs or bug reports.",
    292,
    152
  );

  // Action button
  ctx.fillStyle = "#DF8457";
  drawRoundedRectPath(ctx, 1030, 96, 196, 42, 7);
  ctx.fill();
  ctx.fillStyle = "#110F0E";
  ctx.font = '700 14px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.fillText("+ Rotate Secret Key", 1058, 122);

  // Secret cards
  const rows = [
    {
      label: "LIVE SECRET KEY",
      value: "lk_demo_key_94f8a2c1d7e04b698a1c3f5e",
      meta: "Created 2 days ago · Owner: alex.morgan@acme-cloud.dev",
    },
    {
      label: "WEBHOOK SIGNING SECRET",
      value: "wh_demo_secret_7e2b91c4f0a83d56e1b2",
      meta: "Endpoint: https://hooks.acme-cloud.dev/v2/stripe-events",
    },
    {
      label: "DATABASE CONNECTION URI",
      value: "postgres://admin:S3cr3tP@ss99@db-prod-01.internal:5432/app",
      meta: "Region: us-east-1 · SSL Required · Read/Write",
    },
  ];

  rows.forEach((row, idx) => {
    const cardY = 196 + idx * 164;
    ctx.fillStyle = "#1C1816";
    drawRoundedRectPath(ctx, 292, cardY, 934, 140, 10);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,244,232,0.09)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = "#9E958C";
    ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(row.label, 320, cardY + 34);

    // Value pill
    ctx.fillStyle = "#110F0E";
    drawRoundedRectPath(ctx, 320, cardY + 50, 740, 42, 6);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,244,232,0.08)";
    ctx.stroke();

    ctx.fillStyle = "#F4EFEA";
    ctx.font = '500 15px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(row.value, 336, cardY + 76);

    // Copy button
    ctx.fillStyle = "#26211E";
    drawRoundedRectPath(ctx, 1078, cardY + 50, 118, 42, 6);
    ctx.fill();
    ctx.fillStyle = "#F4EFEA";
    ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillText("Copy Key", 1108, cardY + 76);

    ctx.fillStyle = "#8B8178";
    ctx.font = '400 13px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillText(row.meta, 320, cardY + 118);
  });

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) resolve(result);
      else reject(new Error("Could not generate sample screenshot."));
    }, "image/png");
  });

  return new File([blob], "sample-api-settings.png", { type: "image/png" });
}
