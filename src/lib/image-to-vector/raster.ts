import { traceSize } from "./index";

function drawSample(ctx: CanvasRenderingContext2D) {
  const ink = "#152842", cream = "#fff1c9", gold = "#ffbf48", coral = "#fa674c";
  const ocean = "#126579", mint = "#64d9c7";
  function shape(fill: string, d: string) {
    ctx.fillStyle = fill;
    ctx.fill(new Path2D(d));
  }
  function disk(fill: string, x: number, y: number, r: number) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.scale(2, 2);
  disk(ink, 180, 180, 168);
  disk(cream, 180, 180, 160);
  disk(ink, 180, 180, 154);
  ctx.clip();
  disk(coral, 180, 183, 126);
  disk(gold, 215, 145, 66);
  disk(cream, 215, 145, 48);
  shape(ink, "M28 209L132 94L184 156L212 132L326 222V350H28Z");
  shape(ocean, "M132 94L120 143L134 137L111 180L153 156L185 182L241 184L212 132L326 222H30Z");
  shape(cream, "M87 144L132 94L167 136L144 124L140 139L125 121L114 136L113 127Z M183 157L212 132L246 159L217 148L211 155L205 144Z");
  shape(mint, "M22 203Q68 172 123 194Q151 205 183 193Q237 173 339 201V335H22Z");
  shape(ocean, "M20 192Q99 172 163 213Q212 244 320 195L349 334H20Z");
  shape(ink, "M10 190Q67 189 129 222Q213 267 353 183L349 349H10Z");
  shape(mint, "M191 196C276 202 107 212 180 224C306 244 86 252 245 324H141C53 245 262 246 164 229C88 216 252 204 191 196Z");
  shape(cream, "M165 257Q117 281 213 328H149Q94 282 165 257Z");
  for (const [x, y, size] of [[65, 140, 1], [95, 176, 0.7], [283, 158, 1.15], [249, 190, 0.58]]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    shape(ink, "M0 0L-15 34L-8 31L-22 57L-13 54L-29 82H29L13 54L22 57L8 31L15 34Z");
    ctx.restore();
  }
  shape(ink, "M154 85Q169 83 178 91Q187 78 206 78Q187 85 179 103Q167 90 154 85Z M131 66Q141 65 148 70Q154 61 166 61Q154 67 149 79Z");
  for (const [x, y] of [[83, 107], [124, 55], [244, 71], [290, 122]]) {
    ctx.save();
    ctx.translate(x, y);
    shape(cream, "M0 -12Q1 -2 9 0Q1 2 0 12Q-1 2 -9 0Q-1 -2 0 -12Z");
    ctx.restore();
  }
}

export async function loadRaster(file: File | null) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable. Try a different browser.");
  if (!file) {
    canvas.width = canvas.height = 720;
    drawSample(ctx);
    return { pixels: ctx.getImageData(0, 0, 720, 720), scaled: false };
  }

  if (file.size > 20 * 1024 * 1024) throw new Error("Choose a PNG, JPEG or WebP under 20 MB.");
  const header = String.fromCharCode(...new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  if (!/^([\x89]PNG\r\n\x1a\n|\xff\xd8\xff|RIFF[\s\S]{4}WEBP)/.test(header)) {
    throw new Error("Unsupported image. Choose a PNG, JPEG or WebP.");
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.src = url;
      image.onerror = () => reject(new Error("Couldn’t read this image. Re-save it as PNG or choose another file."));
    });
    const { width, height } = traceSize(image.naturalWidth, image.naturalHeight);
    canvas.width = width;
    canvas.height = height;
    ctx.drawImage(image, 0, 0, width, height);
    return { pixels: ctx.getImageData(0, 0, width, height), scaled: width !== image.naturalWidth || height !== image.naturalHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}
