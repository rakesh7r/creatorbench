import type { Fields } from "./index";

export const templates = {
  Certificate: {
    title: "Certificate of Excellence", caption: "Presented to", font: "serif",
    paper: "#fffaf0", ink: "#123f3d", accent: "#b08540",
  },
  Spotlight: {
    title: "Artist Spotlight", caption: "Featuring", font: "sans",
    paper: "#ffe4d6", ink: "#351538", accent: "#ff6646",
  },
};

export type Design = (typeof templates)["Certificate"] & {
  template: keyof typeof templates;
  issuer: string;
  size: number;
  offset: number;
  logo?: ImageBitmap;
};

type Context = CanvasRenderingContext2D;

function frame(ctx: Context, { ink, accent, paper }: Design) {
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.strokeRect(32, 32, 1136, 776);
  ctx.lineWidth = 1;
  ctx.strokeRect(40, 40, 1120, 760);
  for (let i = 0; i < 2; i++) {
    ctx.save();
    if (i) ctx.transform(-1, 0, 0, -1, 1200, 840);
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(415, 0);
    ctx.bezierCurveTo(120, 48, 205, 231, 0, 315);
    ctx.fill();
    ctx.strokeStyle = accent;
    for (let n = 0; n < 23; n++) {
      ctx.beginPath();
      ctx.moveTo(40 + n * 20, 0);
      ctx.bezierCurveTo(108, 22 + n * 4, 167 - n * 2, 215 + n * 4, 0, 134 + n * 11);
      ctx.stroke();
    }
    ctx.strokeStyle = paper;
    ctx.strokeRect(32, 32, 42, 42);
    ctx.restore();
  }
}

// A radial engraving doubles as a placeholder for the issuer's mark.
function seal(ctx: Context, x: number, y: number, design: Design) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = design.accent;
  ctx.lineWidth = 1.5;
  for (let n = 0; n < 24; n++) {
    ctx.rotate(Math.PI / 12);
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 48, 0, 0, 2 * Math.PI);
    ctx.stroke();
  }
  ctx.fillStyle = design.ink;
  ctx.beginPath();
  ctx.arc(0, 0, 25, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = design.paper;
  ctx.beginPath();
  for (let n = 0; n < 16; n++) {
    ctx.rotate(Math.PI / 8);
    ctx.lineTo(0, n % 2 ? 7 : 19);
  }
  ctx.fill();
  ctx.restore();
}

function spotlight(ctx: Context, design: Design) {
  ctx.save();
  ctx.translate(908, 42);
  ctx.fillStyle = design.accent;
  for (let i = 0; i < 24; i++) {
    ctx.rotate(Math.PI / 12);
    ctx.fillRect(-17, 0, 34, 290);
  }
  ctx.restore();
  ctx.strokeStyle = design.ink;
  ctx.lineWidth = 5;
  for (let i = 0; i < 18; i++) {
    ctx.beginPath();
    ctx.arc(1120, 1270, 220 + i * 16, Math.PI, 2 * Math.PI);
    ctx.stroke();
  }
}

export function drawDesign(canvas: HTMLCanvasElement, record: Fields, design: Design) {
  const certificate = design.template === "Certificate";
  canvas.width = 2400;
  canvas.height = certificate ? 1680 : 2400;
  // Keep preview and batch canvases on the same software rasterizer across readbacks.
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Your browser could not create the design canvas.");
  ctx.scale(2, 2);
  ctx.fillStyle = design.paper;
  ctx.fillRect(0, 0, 1200, canvas.height / 2);
  ctx.fillStyle = design.ink;
  ctx.textAlign = certificate ? "center" : "left";
  const x = certificate ? 600 : 84;
  const text = (value: string, y: number, font: string, width = 960, spacing = 0) => {
    ctx.font = font;
    ctx.letterSpacing = spacing + "px";
    ctx.fillText(value.replace(/\s+/g, " "), x, y, width);
  };
  const face = design.font === "serif" ? "italic 104px Georgia, serif"
    : design.font === "mono" ? "bold 88px monospace" : "bold 104px Arial, sans-serif";
  const { logo, offset } = design;
  if (certificate) frame(ctx, design);
  else spotlight(ctx, design);
  if (logo) {
    const scale = Math.min(280 / logo.width, 104 / logo.height);
    const width = logo.width * scale;
    const height = logo.height * scale;
    ctx.drawImage(logo, certificate ? x - width / 2 : x, 121 - height / 2, width, height);
  } else seal(ctx, certificate ? x : x + 48, 121, design);

  ctx.fillStyle = design.ink;
  text(design.issuer.toUpperCase(), 216, "bold 21px Arial", certificate ? 740 : 480, 5);
  if (certificate) {
    text(design.title, 318, "62px Georgia, serif", 875);
    text(design.caption.toUpperCase(), 391 + offset, "bold 19px Arial", 820, 4);
    ctx.strokeStyle = design.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(302, 556 + offset);
    ctx.lineTo(898, 556 + offset);
    ctx.stroke();
    text(record.detail, 618 + offset, "36px Georgia, serif", 850);
    text(record.date.toUpperCase(), 709, "bold 21px Arial", 680, 3);
  } else {
    text(design.title, 432, "bold 80px Arial", 925);
    text(design.caption.toUpperCase(), 528 + offset, "bold 24px Arial", 910, 5);
    text(record.detail, 824 + offset, "42px Arial", 755);
    text(record.date.toUpperCase(), 1094, "bold 27px Arial", 510, 3);
  }
  ctx.translate(x, (certificate ? 510 : 713) + offset);
  ctx.scale(design.size / 100, design.size / 100);
  ctx.font = face;
  ctx.letterSpacing = "0px";
  ctx.fillText(record.name.replace(/\s+/g, " "), 0, 0, (certificate ? 960 : 1030) * 100 / design.size);
}

export function encodeCanvas(canvas: HTMLCanvasElement, type = "image/png") {
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(
    blob => blob ? resolve(blob) : reject(new Error("Could not encode the design. Try a smaller logo.")), type, 0.96,
  ));
}
