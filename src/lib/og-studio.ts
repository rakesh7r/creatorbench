import { drawCoverImage } from "./creator-canvas";

export const OG_WIDTH = 1200;
export const OG_EXPORT_SCALE = 2;

export const OG_ASPECTS = {
  og: { label: "Open Graph", height: 630 },
  x: { label: "X Large", height: 675 },
  square: { label: "Square", height: 1200 },
} as const;

export const OG_TEMPLATES = {
  editorial: "Editorial Blog",
  launch: "Product Launch",
  newsletter: "Newsletter Issue",
  release: "Changelog / Release",
  split: "Split Photo + Copy",
} as const;

export const OG_THEMES = {
  espresso: { label: "Espresso", start: "#201712", end: "#482A20", accent: "#F5AC82" },
  olive: { label: "Olive Grove", start: "#19251D", end: "#374C30", accent: "#CDDEAB" },
  plum: { label: "Black Plum", start: "#231728", end: "#503052", accent: "#F3BCDD" },
  midnight: { label: "Midnight", start: "#141C30", end: "#294768", accent: "#AADBFA" },
  parchment: { label: "Parchment", start: "#FFF4E1", end: "#E3C4A2", accent: "#9B4226" },
  mint: { label: "Sea Glass", start: "#ECF8EE", end: "#ABD0CA", accent: "#1E6658" },
} as const;

const sans = "system-ui, sans-serif";
const mono = "ui-monospace, Menlo, monospace";
export const OG_FONTS = {
  Sans: { title: sans, detail: sans, weight: 750 },
  Serif: { title: "Georgia, serif", detail: sans, weight: 600 },
  Mono: { title: mono, detail: sans, weight: 700 },
};

export interface OgCard {
  template: keyof typeof OG_TEMPLATES;
  aspect: keyof typeof OG_ASPECTS;
  font: keyof typeof OG_FONTS;
  title: string;
  subtitle: string;
  eyebrow: string;
  domain: string;
  author: string;
  role: string;
  start: string;
  end: string;
  angle: number;
  accent: string;
  texture: "none" | "dots" | "grid" | "noise";
  blur: number;
  dim: number;
}

export type OgImages = Partial<Record<"avatar" | "hero" | "wallpaper", ImageBitmap>>;

function contrastText(hex: string) {
  const [r, g, b] = [1, 3, 5].map((index) => {
    const channel = parseInt(hex.slice(index, index + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return r * 0.2126 + g * 0.7152 + b * 0.0722 > 0.179 ? "#171310" : "#FFF8EF";
}

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const words = new Intl.Segmenter(undefined, { granularity: "word" });

function ellipsize(ctx: CanvasRenderingContext2D, value: string, width: number, force = false) {
  if (!force && ctx.measureText(value).width <= width) return value;
  let text = "";
  for (const { segment } of graphemes.segment(value)) {
    if (ctx.measureText(text + segment + "…").width > width) break;
    text += segment;
  }
  return text.trimEnd() + "…";
}

function wrap(ctx: CanvasRenderingContext2D, value: string, width: number, limit: number) {
  const lines: string[] = [];
  let line = "";
  const pushLine = () => {
    if (line) lines.push(line.trimEnd());
    line = "";
    return lines.length >= limit;
  };

  for (const { segment } of words.segment(value.trim())) {
    if (segment.includes("\n")) {
      if (pushLine()) return { lines, overflow: true };
    } else if (!line && !segment.trim()) {
      continue;
    } else if (ctx.measureText(line + segment).width <= width) {
      line += segment;
    } else {
      if (pushLine()) return { lines, overflow: true };
      for (const { segment: char } of graphemes.segment(segment.trimStart())) {
        if (ctx.measureText(line + char).width > width && pushLine()) {
          return { lines, overflow: true };
        }
        line += char;
      }
    }
  }
  pushLine();
  return { lines, overflow: false };
}

function cover(
  ctx: CanvasRenderingContext2D, image: ImageBitmap, x: number, y: number, w: number, h: number, radius: number,
) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.clip();
  ctx.translate(x, y);
  drawCoverImage(ctx, image, w, h);
  ctx.restore();
}

const backgrounds = new WeakMap<HTMLCanvasElement, {
  layer: HTMLCanvasElement;
  key: string;
  wallpaper?: ImageBitmap;
}>();

function getBackground(canvas: HTMLCanvasElement, card: OgCard, wallpaper?: ImageBitmap) {
  const { width, height } = canvas;
  const scale = width / OG_WIDTH;
  const h = height / scale;
  const key = [width, height, card.start, card.end, card.angle, card.blur, card.dim, card.texture].join(",");
  const cached = backgrounds.get(canvas);
  if (cached?.key === key && cached.wallpaper === wallpaper) return cached.layer;
  const layer = cached?.layer ?? document.createElement("canvas");
  layer.width = width;
  layer.height = height;
  const ctx = layer.getContext("2d")!;
  ctx.scale(scale, scale);

  if (wallpaper) {
    ctx.save();
    if (card.blur && "filter" in ctx) {
      ctx.filter = `blur(${card.blur * scale}px)`;
      drawCoverImage(ctx, wallpaper, OG_WIDTH, h, 0.5, 0.5, card.blur * 3);
    } else if (card.blur) {
      const reduced = document.createElement("canvas");
      const step = 1 + card.blur / 2;
      reduced.width = Math.ceil(OG_WIDTH / step);
      reduced.height = Math.ceil(h / step);
      drawCoverImage(reduced.getContext("2d")!, wallpaper, reduced.width, reduced.height);
      ctx.drawImage(reduced, 0, 0, OG_WIDTH, h);
    } else {
      drawCoverImage(ctx, wallpaper, OG_WIDTH, h);
    }
    ctx.restore();
    ctx.fillStyle = `rgba(12, 9, 8, ${card.dim / 100})`;
    ctx.fillRect(0, 0, OG_WIDTH, h);
  } else {
    const radians = (card.angle - 90) * Math.PI / 180;
    const dx = Math.cos(radians);
    const dy = Math.sin(radians);
    const span = (Math.abs(dx) * OG_WIDTH + Math.abs(dy) * h) / 2;
    const gradient = ctx.createLinearGradient(
      OG_WIDTH / 2 - dx * span, h / 2 - dy * span,
      OG_WIDTH / 2 + dx * span, h / 2 + dy * span,
    );
    gradient.addColorStop(0, card.start);
    gradient.addColorStop(1, card.end);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, OG_WIDTH, h);
  }

  if (card.texture !== "none") {
    const tile = document.createElement("canvas");
    tile.width = tile.height = card.texture === "noise" ? 128 : 24;
    const pen = tile.getContext("2d")!;
    pen.fillStyle = "#FFFFFF22";
    if (card.texture === "dots") {
      pen.beginPath();
      pen.arc(12, 12, 1.6, 0, 2 * Math.PI);
      pen.fill();
    } else if (card.texture === "grid") {
      pen.fillRect(0, 0, 1, 24);
      pen.fillRect(0, 0, 24, 1);
    } else {
      const pixels = pen.createImageData(128, 128);
      let seed = 83;
      for (let i = 0; i < pixels.data.length; i += 4) {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
        pixels.data.fill(seed & 0x80000000 ? 255 : 0, i, i + 3);
        pixels.data[i + 3] = (seed >>> 24) % 31;
      }
      pen.putImageData(pixels, 0, 0);
    }
    ctx.fillStyle = ctx.createPattern(tile, "repeat")!;
    ctx.fillRect(0, 0, OG_WIDTH, h);
  }

  backgrounds.set(canvas, { layer, key, wallpaper });
  return layer;
}

export function renderOgCard(canvas: HTMLCanvasElement, card: OgCard, images: OgImages, scale: number) {
  const w = OG_WIDTH;
  const h = OG_ASPECTS[card.aspect].height;
  if (canvas.width !== w * scale || canvas.height !== h * scale) {
    canvas.width = w * scale;
    canvas.height = h * scale;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is unavailable.");

  const background = getBackground(canvas, card, images.wallpaper);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(background, 0, 0);
  ctx.scale(scale, scale);
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.imageSmoothingQuality = "high";

  const { template, accent } = card;
  const { hero, avatar, wallpaper } = images;
  const centered = template === "newsletter";
  const split = template === "split";
  const release = template === "release";
  const launch = template === "launch";
  const beside = split || (!!hero && !centered);
  const pad = 68;
  const textWidth = beside ? (split ? 518 : 586) : (centered ? 918 : w - pad * 2);
  const x = centered ? w / 2 : pad;
  const ink = wallpaper || (contrastText(card.start) === "#FFF8EF" && contrastText(card.end) === "#FFF8EF")
    ? "#FFF8EF"
    : "#171310";
  if (wallpaper || contrastText(card.start) !== contrastText(card.end)) {
    const dark = ink === "#FFF8EF";
    const scrim = ctx.createLinearGradient(0, 0, w, 0);
    scrim.addColorStop(0, dark ? "#120D09AD" : "#FFF7EAB8");
    scrim.addColorStop(0.6, dark ? "#120D0977" : "#FFF7EA99");
    scrim.addColorStop(1, dark ? "#120D0955" : "#FFF7EA77");
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, w, h);
  }

  if (split) {
    if (hero) {
      cover(ctx, hero, 636, 0, 564, h, 0);
    } else {
      ctx.save();
      ctx.beginPath();
      ctx.rect(636, 0, 564, h);
      ctx.clip();
      ctx.fillStyle = accent + "30";
      ctx.fillRect(636, 0, 564, h);
      ctx.strokeStyle = accent + "90";
      ctx.lineWidth = 2;
      for (const radius of [120, 176, 232, 288, 344]) {
        ctx.beginPath();
        ctx.arc(1000, h / 2, radius, 0, 2 * Math.PI);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.fillStyle = accent;
    ctx.fillRect(632, 0, 4, h);
  } else if (hero) {
    if (centered) {
      cover(ctx, hero, 170, h * 0.61, 860, h * 0.39 - 112, 20);
    } else {
      const top = launch ? 66 : 116;
      const height = h - top - 108;
      ctx.fillStyle = accent + "55";
      ctx.beginPath();
      ctx.roundRect(710, top + 10, 428, height, release ? 8 : 24);
      ctx.fill();
      cover(ctx, hero, 700, top, 428, height, release ? 8 : 24);
    }
  }

  if (release || launch || template === "editorial") {
    ctx.fillStyle = accent;
    if (release) {
      ctx.fillRect(pad, 44, (beside ? textWidth : w - pad * 2), 3);
      for (let tick = 0; tick < 3; tick++) ctx.fillRect(pad + tick * 19, 58, 11, 4);
    } else {
      ctx.fillRect(pad, 52, launch ? 68 : 30, launch ? 8 : 3);
    }
  }

  const fonts = OG_FONTS[card.font];
  ctx.textAlign = centered ? "center" : "left";
  ctx.font = `400 28px ${fonts.detail}`;
  const subtitle = wrap(ctx, card.subtitle, textWidth, centered && hero ? 2 : 3);
  if (subtitle.overflow && subtitle.lines.length) {
    const last = subtitle.lines.length - 1;
    subtitle.lines[last] = ellipsize(ctx, subtitle.lines[last], textWidth, true);
  }

  const hasPill = !!card.eyebrow.trim();
  const detailsHeight = (hasPill ? 61 : 0) + (subtitle.lines.length ? 15 + subtitle.lines.length * 36 : 0);
  const bottom = centered && hero ? h * 0.61 - 14 : h - 124;
  const titleLimit = centered && hero ? 2 : h === 1200 ? 5 : 3;
  const firstSize = beside ? (launch ? 76 : 68) : (launch ? 110 : 88);
  let size = firstSize;
  let title;
  do {
    ctx.font = `${fonts.weight} ${size}px ${fonts.title}`;
    title = wrap(ctx, card.title, textWidth, titleLimit);
    const fits = !title.overflow && detailsHeight + title.lines.length * size * 1.12 <= bottom - 78;
    if (fits || size <= 44) break;
    size -= 4;
  } while (true);
  if (title.overflow && title.lines.length) {
    const last = title.lines.length - 1;
    title.lines[last] = ellipsize(ctx, title.lines[last], textWidth, true);
  }

  const leading = size * 1.12;
  const blockHeight = detailsHeight + title.lines.length * leading;
  let y = 78 + Math.max(0, (bottom - 78 - blockHeight) / 2);

  if (hasPill) {
    ctx.font = `700 19px ${mono}`;
    const tag = ellipsize(ctx, card.eyebrow.trim().toUpperCase(), textWidth - 32);
    const pillWidth = ctx.measureText(tag).width + 32;
    const pillX = centered ? x - pillWidth / 2 : x;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.roundRect(pillX, y, pillWidth, 39, release ? 7 : 20);
    ctx.fill();
    ctx.fillStyle = contrastText(accent);
    ctx.fillText(tag, centered ? x : x + 16, y + 20);
    y += 61;
  }

  ctx.fillStyle = ink;
  ctx.font = `${fonts.weight} ${size}px ${fonts.title}`;
  for (const line of title.lines) {
    ctx.fillText(line, x, y + leading / 2);
    y += leading;
  }
  ctx.globalAlpha = 0.83;
  ctx.font = `400 28px ${fonts.detail}`;
  y += 15;
  for (const line of subtitle.lines) {
    ctx.fillText(line, x, y + 18);
    y += 36;
  }
  ctx.globalAlpha = 1;

  const author = card.author.trim();
  const role = card.role.trim();
  const domain = card.domain.trim();
  const footerY = h - 62;
  const footerRight = split ? 586 : w - pad;
  const bylineX = avatar ? pad + 68 : pad;
  const bylineWidth = domain ? Math.min(488, (footerRight - bylineX) * 0.55) : footerRight - bylineX;
  if (avatar) cover(ctx, avatar, pad, footerY - 27, 54, 54, 27);
  ctx.textAlign = "left";
  ctx.fillStyle = ink;
  if (author) {
    ctx.font = `700 22px ${sans}`;
    ctx.fillText(ellipsize(ctx, author, bylineWidth), bylineX, footerY - (role ? 12 : 0));
  }
  ctx.globalAlpha = 0.82;
  if (role) {
    ctx.font = `400 18px ${sans}`;
    ctx.fillText(ellipsize(ctx, role, bylineWidth), bylineX, footerY + (author ? 14 : 0));
  }
  if (domain) {
    ctx.textAlign = "right";
    ctx.font = `600 18px ${mono}`;
    const max = avatar || author || role ? footerRight - bylineX - bylineWidth - 24 : footerRight - pad;
    ctx.fillText(ellipsize(ctx, domain, max), footerRight, footerY);
  }
  ctx.globalAlpha = 1;
}

export function exportOgPng(card: OgCard, images: OgImages) {
  const canvas = document.createElement("canvas");
  renderOgCard(canvas, card, images, OG_EXPORT_SCALE);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not encode the PNG."));
    }, "image/png");
  });
}

function publicUrl(value: string, label: string) {
  try {
    const url = new URL(value);
    if (["https:", "http:"].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch {
    // The user can correct an incomplete URL before copying.
  }
  throw new Error(`Enter a public HTTP or HTTPS ${label} URL.`);
}

export function buildOgMetaTags(card: OgCard, page: string, image: string, alt: string) {
  const title = card.title.trim();
  if (!title) throw new Error("Enter a title in the Content tab.");
  const pageUrl = publicUrl(page, "page");
  const imageUrl = publicUrl(image, "image");
  const description = card.subtitle.trim();
  const imageAlt = alt.trim() || title;
  const escape = (value: string) => value.replaceAll("&", "&amp;").replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;").replaceAll(">", "&gt;");

  return [
    ["og:type", "website"],
    ["og:title", title],
    ["og:description", description],
    ["og:url", pageUrl],
    ["og:image", imageUrl],
    ["og:image:type", "image/png"],
    ["og:image:width", String(OG_WIDTH * OG_EXPORT_SCALE)],
    ["og:image:height", String(OG_ASPECTS[card.aspect].height * OG_EXPORT_SCALE)],
    ["og:image:alt", imageAlt],
    ["twitter:card", "summary_large_image"],
    ["twitter:title", title],
    ["twitter:description", description],
    ["twitter:image", imageUrl],
    ["twitter:image:alt", imageAlt],
  ].filter(([, value]) => value)
    .map(([name, value]) => `<meta ${name.startsWith("og:") ? "property" : "name"}="${name}" content="${escape(value)}">`)
    .join("\n");
}
