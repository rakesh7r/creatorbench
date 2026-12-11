export type Rect = { x: number; y: number; w: number; h: number };
export type MarkKind = "redaction" | "signature" | "text" | "highlight" | "check" | "date" | "callout";
export type RedactionStyle = "black" | "white" | "blur";

export type Mark = Rect & {
  id: string;
  kind: MarkKind;
  turns: number;
  text: string;
  color: string;
  size: number;
  style: RedactionStyle;
  image?: string;
};

export const markLabels: Record<MarkKind, string> = {
  redaction: "Redact", signature: "Signature", text: "Text", highlight: "Highlight",
  check: "Checkmark", date: "Date", callout: "Callout",
};

export function rotateMark(mark: Mark): Mark {
  const { x, y, w, h, turns } = mark;
  return { ...mark, x: 1 - y - h, y: x, w: h, h: w, turns: (turns + 1) % 4 };
}

export function loadImage(url: string) {
  const image = new Image();
  image.src = url;
  return image.decode().then(() => image);
}

function paintText(ctx: CanvasRenderingContext2D, text: string, width: number, height: number, size: number) {
  const padding = size * 0.25;
  const lineWidth = Math.max(1, width - padding * 2);
  const lineHeight = size * 1.22;
  let y = padding;
  ctx.font = `${size}px sans-serif`;
  ctx.textBaseline = "top";
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > lineWidth) {
        ctx.fillText(line, padding, y, lineWidth);
        y += lineHeight;
        line = "";
      }
      line = line ? next : word;
    }
    if (y >= height) break;
    ctx.fillText(line, padding, y, lineWidth);
    y += lineHeight;
  }
}

export async function paintMarks(
  canvas: HTMLCanvasElement,
  marks: readonly Mark[],
  pointsWidth: number,
  preview: boolean,
  signal: AbortSignal,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas drawing is unavailable.");
  const { width, height } = canvas;
  for (const mark of marks) {
    signal.throwIfAborted();
    if (mark.kind === "redaction") continue;
    const image = mark.image ? await loadImage(mark.image) : undefined;
    signal.throwIfAborted();
    const x = mark.x * width;
    const y = mark.y * height;
    const w = mark.w * width;
    const h = mark.h * height;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate(mark.turns * Math.PI / 2);
    const sideways = mark.turns % 2 === 1;
    const [boxWidth, boxHeight] = sideways ? [h, w] : [w, h];
    ctx.translate(-boxWidth / 2, -boxHeight / 2);
    ctx.fillStyle = mark.color;
    if (image) {
      const fit = Math.min(boxWidth / image.width, boxHeight / image.height);
      const imageWidth = image.width * fit;
      const imageHeight = image.height * fit;
      ctx.drawImage(image, (boxWidth - imageWidth) / 2, (boxHeight - imageHeight) / 2, imageWidth, imageHeight);
    } else if (mark.kind === "highlight") {
      ctx.globalAlpha = 0.35;
      ctx.fillRect(0, 0, boxWidth, boxHeight);
    } else {
      const size = mark.size * width / pointsWidth;
      if (mark.kind === "callout") {
        ctx.fillStyle = "#fff9d9";
        ctx.fillRect(0, 0, boxWidth, boxHeight);
        ctx.strokeStyle = mark.color;
        ctx.lineWidth = Math.max(2, size / 5);
        ctx.strokeRect(0, 0, boxWidth, boxHeight);
        ctx.fillStyle = mark.color;
      }
      paintText(ctx, mark.text, boxWidth, boxHeight, size);
    }
    ctx.restore();
  }
  for (const mark of marks) {
    if (mark.kind !== "redaction" || (preview && mark.style === "blur")) continue;
    ctx.fillStyle = mark.style === "white" ? "#fff" : "#000";
    // Cover every pixel touched by the mask, including subpixel edges.
    const left = Math.floor(mark.x * width);
    const top = Math.floor(mark.y * height);
    ctx.fillRect(left, top, Math.ceil((mark.x + mark.w) * width) - left, Math.ceil((mark.y + mark.h) * height) - top);
  }
}
