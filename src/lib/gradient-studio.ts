export interface GradientOrb {
  x: number;
  y: number;
  color: string;
  radius: number;
  softness: number;
}

export const GRADIENT_OVERLAYS = [
  { id: "none", label: "None" },
  { id: "dots", label: "Architectural Dot Grid" },
  { id: "graph", label: "Subtle Graph Lines" },
  { id: "glass", label: "Glass Blur" },
] as const;

export type GradientOverlay = (typeof GRADIENT_OVERLAYS)[number]["id"];

export interface GradientDesign {
  base: string;
  orbs: GradientOrb[];
  grain: number;
  overlay: GradientOverlay;
}

interface Dimensions {
  width: number;
  height: number;
}

export const GRADIENT_SIZES = [
  { label: "4K Wallpaper", width: 3840, height: 2160 },
  { label: "1080p YouTube", width: 1920, height: 1080 },
  { label: "Phone Wallpaper", width: 1290, height: 2796 },
  { label: "Square", width: 1080, height: 1080 },
  { label: "OG Card", width: 1200, height: 630 },
] as const;

export const MAX_GRADIENT_ORBS = 7;
const LAYOUT = [
  { x: 0.14, y: 0.24, radius: 104, softness: 76 },
  { x: 0.82, y: 0.2, radius: 93, softness: 95 },
  { x: 0.80, y: 0.87, radius: 110, softness: 88 },
  { x: 0.37, y: 0.92, radius: 74, softness: 84 },
];

export const GRADIENT_PRESETS = [
  ["Copper Ember", "#230f26", "#bd3d51", "#b67462", "#ff965e", "#772f71"],
  ["Tokyo Dusk", "#10102f", "#584cd3", "#e255bc", "#ff825e", "#0e7aaf"],
  ["Sage Paper", "#e9e8d8", "#85a88b", "#c1cc9b", "#f9eed1", "#638772"],
  ["Obsidian Gold", "#0d1015", "#393d53", "#554134", "#f7b951", "#7d4920"],
  ["Aurora Slate", "#141d36", "#5578c1", "#2b8b98", "#81e4ab", "#544584"],
  ["Peach Velvet", "#7d3859", "#e887a0", "#f2afb4", "#ffc599", "#b84e79"],
  ["Glacier Ink", "#111d31", "#2e50a1", "#9cacf1", "#9ae6ee", "#266585"],
  ["Fig & Honey", "#321c34", "#783d70", "#ad5580", "#ffcc74", "#be543a"],
  ["Olive Grove", "#202c20", "#576d34", "#a3a878", "#dfbf7a", "#2d6450"],
].map(([name, base, ...colors]) => ({
  name,
  base,
  orbs: LAYOUT.map((orb, index) => ({ ...orb, color: colors[index] })),
}));

export function shuffleGradient(): Pick<GradientDesign, "base" | "orbs"> {
  const hue = Math.random() * 360;
  const split = Math.random() < 0.5 ? 34 : 146;
  const direction = Math.random() < 0.5 ? -1 : 1;
  const offsets = [0, direction * 24, direction * split, -direction * 24];
  const warm = Math.random() < 0.5;
  return {
    base: hexFromHsl(hue - 18, 35, warm ? 15 : 9),
    orbs: LAYOUT.map((orb, index) => ({
      x: orb.x + (Math.random() - 0.5) * 0.22,
      y: orb.y + (Math.random() - 0.5) * 0.14,
      radius: Math.round(orb.radius + (Math.random() - 0.5) * 24),
      softness: 72 + Math.round(Math.random() * 28),
      color: hexFromHsl(
        hue + offsets[index],
        50 + Math.random() * 28,
        42 + index * 7 + Math.random() * 8,
      ),
    })),
  };
}

function hexFromHsl(hue: number, saturation: number, lightness: number) {
  const h = ((hue % 360) + 360) % 360 / 30;
  const l = lightness / 100;
  const a = saturation / 100 * Math.min(l, 1 - l);
  const channel = (offset: number) => {
    const k = (offset + h) % 12;
    const value = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255).toString(16).padStart(2, "0");
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

const PATTERN_SIZE = 30;
const DOT_RADIUS = 1.4;
const DOT_OPACITY = 0.26;
const LINE_OPACITY = 0.14;
const GLASS_OPACITY = 0.16;
const GRAIN_TILE = 128;
const GRAIN_SCALE = 1.8;
let grainTile: HTMLCanvasElement | undefined;

function getGrainTile() {
  if (grainTile) return grainTile;

  const tile = document.createElement("canvas");
  tile.width = tile.height = GRAIN_TILE;
  const ctx = tile.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is unavailable.");

  const pixels = ctx.createImageData(tile.width, tile.height);
  let seed = 12731;
  for (let i = 0; i < pixels.data.length; i += 4) {
    seed = Math.imul(1664525, seed) + 1013904223;
    const tone = seed >>> 31 ? 255 : 0;
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = tone;
    pixels.data[i + 3] = (seed >>> 22) & 255;
  }
  ctx.putImageData(pixels, 0, 0);
  grainTile = tile;
  return tile;
}

function meshLayout({ width, height }: Dimensions, orbs: GradientOrb[], glass: boolean) {
  const scale = Math.min(width, height) / 1000;
  const w = width / scale;
  const h = height / scale;

  return {
    scale,
    w,
    h,
    layers: orbs.map(({ x, y, color, radius, softness }) => {
      // Glass broadens each color's falloff before the shared frost layer is applied.
      const spread = Math.hypot(radius * 10, glass ? 420 : 0);
      const core = 0.02 + (1 - softness / 100) * (glass ? 0.28 : 0.55);
      return {
        x: x * w,
        y: y * h,
        rx: spread * 1.18,
        ry: spread * 0.92,
        color,
        stops: [
          { offset: 0, alpha: 1 },
          { offset: core, alpha: 0.96 },
          { offset: core + (1 - core) * 0.36, alpha: 0.67 },
          { offset: core + (1 - core) * 0.7, alpha: 0.2 },
          { offset: 1, alpha: 0 },
        ],
      };
    }),
  };
}

function alphaColor(color: string, alpha: number) {
  return `${color}${Math.round(alpha * 255).toString(16).padStart(2, "0")}`;
}

export function renderGradient(canvas: HTMLCanvasElement, design: GradientDesign) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is unavailable.");

  const { base, orbs, grain, overlay } = design;
  const { w, h, scale, layers } = meshLayout(canvas, orbs, overlay === "glass");
  ctx.save();
  ctx.scale(scale, scale);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  for (const { x, y, rx, ry, color, stops } of layers) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (const { offset, alpha } of stops) {
      gradient.addColorStop(offset, alphaColor(color, alpha));
    }
    ctx.fillStyle = gradient;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  if (overlay === "glass") {
    const sheen = ctx.createLinearGradient(0, 0, 0, h);
    sheen.addColorStop(0, alphaColor("#ffffff", GLASS_OPACITY));
    sheen.addColorStop(0.64, "#ffffff00");
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);
  }

  if (overlay === "dots" || overlay === "graph") {
    ctx.save();
    ctx.beginPath();
    if (overlay === "dots") {
      for (let x = PATTERN_SIZE / 2; x < w + DOT_RADIUS; x += PATTERN_SIZE) {
        for (let y = PATTERN_SIZE / 2; y < h + DOT_RADIUS; y += PATTERN_SIZE) {
          ctx.moveTo(x + DOT_RADIUS, y);
          ctx.arc(x, y, DOT_RADIUS, 0, 2 * Math.PI);
        }
      }
      ctx.fillStyle = alphaColor("#ffffff", DOT_OPACITY);
      ctx.fill();
    } else {
      for (let x = PATTERN_SIZE / 2; x < w + 1; x += PATTERN_SIZE) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let y = PATTERN_SIZE / 2; y < h + 1; y += PATTERN_SIZE) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.strokeStyle = alphaColor("#ffffff", LINE_OPACITY);
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();
  }

  if (grain > 0) {
    const pattern = ctx.createPattern(getGrainTile(), "repeat");
    if (pattern) {
      ctx.scale(GRAIN_SCALE, GRAIN_SCALE);
      ctx.fillStyle = pattern;
      ctx.globalAlpha = grain / 100;
      ctx.fillRect(0, 0, w / GRAIN_SCALE, h / GRAIN_SCALE);
    }
  }

  ctx.restore();
}

function svgTextures({ grain, overlay }: GradientDesign, w: number, h: number) {
  const bounds = `width="${w}" height="${h}"`;
  let defs = "";
  let fills = "";

  if (overlay === "dots" || overlay === "graph") {
    const middle = PATTERN_SIZE / 2;
    const tile = overlay === "dots"
      ? `<circle cx="${middle}" cy="${middle}" r="${DOT_RADIUS}" fill="white" opacity="${DOT_OPACITY}"/>`
      : `<path d="M0 ${middle}H${PATTERN_SIZE} M${middle} 0V${PATTERN_SIZE}" stroke="white" opacity="${LINE_OPACITY}"/>`;
    defs += `<pattern id="mesh-grid" width="${PATTERN_SIZE}" height="${PATTERN_SIZE}" patternUnits="userSpaceOnUse">${tile}</pattern>`;
    fills += `<rect ${bounds} fill="url(#mesh-grid)"/>`;
  }

  if (grain > 0) {
    const size = GRAIN_TILE * GRAIN_SCALE;
    const imageUrl = getGrainTile().toDataURL();
    defs += `<pattern id="mesh-grain" width="${size}" height="${size}" patternUnits="userSpaceOnUse"><image width="${size}" height="${size}" href="${imageUrl}"/></pattern>`;
    fills += `<rect ${bounds} fill="url(#mesh-grain)" opacity="${grain / 100}"/>`;
  }

  return { defs, fills };
}

export function gradientSvg(design: GradientDesign, size: Dimensions) {
  const { w, h, layers } = meshLayout(size, design.orbs, design.overlay === "glass");
  const bounds = `width="${w}" height="${h}"`;
  const texture = svgTextures(design, w, h);
  const orbs = layers.map(({ x, y, rx, ry, color, stops }, index) => {
    const colors = stops.map(({ offset, alpha }) =>
      `<stop offset="${offset}" stop-color="${color}" stop-opacity="${alpha}"/>`,
    ).join("");
    return `<radialGradient id="orb-${index}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(${x} ${y}) scale(${rx} ${ry})">${colors}</radialGradient>`;
  }).join("");
  const glass = design.overlay === "glass";
  const frost = glass
    ? `<linearGradient id="mesh-glass" x2="0" y2="1"><stop offset="0" stop-color="white" stop-opacity="${GLASS_OPACITY}"/><stop offset="0.64" stop-color="white" stop-opacity="0"/></linearGradient>`
    : "";
  const mesh = layers.map((_, index) => `<rect ${bounds} fill="url(#orb-${index})"/>`).join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size.width}" height="${size.height}" viewBox="0 0 ${w} ${h}"><defs>${orbs}${frost}${texture.defs}</defs><rect ${bounds} fill="${design.base}"/>${mesh}${glass ? `<rect ${bounds} fill="url(#mesh-glass)"/>` : ""}${texture.fills}</svg>`;
}

export function gradientBackground(design: GradientDesign, size: Dimensions) {
  const { w, h, layers } = meshLayout(size, design.orbs, design.overlay === "glass");
  const { defs, fills } = svgTextures(design, w, h);
  const percent = (fraction: number) => `${(fraction * 100).toFixed(3)}%`;
  const gradients = layers.reverse().map(({ x, y, rx, ry, color, stops }) => {
    const colors = stops.map(({ offset, alpha }) =>
      `${alphaColor(color, alpha)} ${percent(offset)}`,
    ).join(", ");
    return `radial-gradient(ellipse ${percent(rx / w)} ${percent(ry / h)} at ${percent(x / w)} ${percent(y / h)}, ${colors})`;
  });

  if (design.overlay === "glass") {
    gradients.unshift(`linear-gradient(to bottom, ${alphaColor("#ffffff", GLASS_OPACITY)}, #ffffff00 64%)`);
  }
  if (fills) {
    const texture = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><defs>${defs}</defs>${fills}</svg>`;
    gradients.unshift(`url("data:image/svg+xml,${encodeURIComponent(texture)}")`);
  }
  gradients.push(`linear-gradient(${design.base}, ${design.base})`);

  return gradients.join(",\n  ");
}

export async function gradientPng(design: GradientDesign, size: Dimensions) {
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  renderGradient(canvas, design);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("PNG encoding failed."));
    }, "image/png");
  });
}
