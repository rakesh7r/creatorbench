export interface FaviconDesign {
  fill: "solid" | "gradient" | "transparent";
  background: string;
  gradientEnd: string;
  shape: "square" | "squircle" | "circle";
  foreground: string;
  ring: boolean;
  ringColor: string;
  themeColor: string;
}

export type FaviconSource =
  | { kind: "monogram"; text: string; weight: number }
  | { kind: "logo"; image: HTMLImageElement | null; padding: number; scale: number };

type IconVariant = "standard" | "apple" | "maskable";

interface PngAsset {
  name: string;
  size: number;
  variant?: IconVariant;
  purpose?: "any" | "maskable";
}

export const FAVICON_PNGS: readonly PngAsset[] = [
  { name: "favicon-16x16.png", size: 16 },
  { name: "favicon-32x32.png", size: 32 },
  { name: "favicon-64x64.png", size: 64 },
  { name: "apple-touch-icon.png", size: 180, variant: "apple" },
  { name: "android-chrome-192x192.png", size: 192, purpose: "any" },
  { name: "android-chrome-512x512.png", size: 512, purpose: "any" },
  { name: "android-maskable-512x512.png", size: 512, variant: "maskable", purpose: "maskable" },
];

export const MANIFEST_NAME = "site.webmanifest";
export const ICO_NAME = "favicon.ico";

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

export function validIconText(value: string) {
  const text = value.trim().normalize();
  const count = Array.from(graphemes.segment(text)).length;
  const letters = /^(?:\p{L}\p{M}*)+$/u.test(text);
  const emoji = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}{2}$|[#*0-9]\uFE0F?\u20E3$)/u.test(text);
  return (letters && count <= 3) || (emoji && count === 1) ? text : "";
}

function shapePath(shape: FaviconDesign["shape"], inset = 0) {
  const path = new Path2D();
  const side = 1 - 2 * inset;
  if (shape === "circle") {
    path.arc(0.5, 0.5, side / 2, 0, 2 * Math.PI);
  } else if (shape === "square") {
    path.rect(inset, inset, side, side);
  } else {
    const low = inset;
    const high = 1 - inset;
    const inner = inset + side * 0.08;
    const outer = 1 - inner;
    path.moveTo(0.5, low);
    path.bezierCurveTo(outer, low, high, inner, high, 0.5);
    path.bezierCurveTo(high, outer, outer, high, 0.5, high);
    path.bezierCurveTo(inner, high, low, outer, low, 0.5);
    path.bezierCurveTo(low, inner, inner, low, 0.5, low);
  }
  path.closePath();
  return path;
}

export function renderFavicon(
  canvas: HTMLCanvasElement,
  size: number,
  design: FaviconDesign,
  source: FaviconSource,
  variant: IconVariant = "standard",
) {
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("The browser could not render the icon.");

  ctx.scale(size, size);
  ctx.imageSmoothingQuality = "high";
  if (variant === "standard") ctx.clip(shapePath(design.shape));
  if (design.fill !== "transparent" || variant !== "standard") {
    ctx.fillStyle = design.fill === "transparent" ? design.themeColor : design.background;
    if (design.fill === "gradient") {
      const gradient = ctx.createLinearGradient(0, 0, 1, 1);
      gradient.addColorStop(0, design.background);
      gradient.addColorStop(1, design.gradientEnd);
      ctx.fillStyle = gradient;
    }
    ctx.fillRect(0, 0, 1, 1);
  }

  // A 56% square fits inside Android's circular safe zone with a 40% radius.
  const safeSide = variant === "maskable" ? 0.56 : variant === "apple" ? 0.84 : 1;
  const safeInset = (1 - safeSide) / 2;
  ctx.save();
  ctx.clip(shapePath("square", safeInset));
  if (source.kind === "logo" && source.image) {
    const { naturalWidth, naturalHeight } = source.image;
    const fit = safeSide * (1 - 2 * source.padding / 100) * source.scale / 100;
    const ratio = fit / Math.max(naturalWidth, naturalHeight);
    const w = naturalWidth * ratio;
    const h = naturalHeight * ratio;
    ctx.drawImage(source.image, (1 - w) / 2, (1 - h) / 2, w, h);
  } else if (source.kind === "monogram" && source.text) {
    const setFont = (pixels: number) => {
      ctx.font = `${source.weight} ${pixels}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
    };
    ctx.textBaseline = "alphabetic";
    setFont(100);
    const metrics = ctx.measureText(source.text);
    const width = metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight;
    const height = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
    const target = safeSide * (design.shape === "circle" ? 0.67 : 0.74);
    // Measure at a usable font size across emoji fonts, then scale the drawing.
    const scale = target / Math.max(width, height, 1);
    ctx.translate(0.5, 0.5);
    ctx.scale(scale, scale);
    ctx.fillStyle = design.foreground;
    ctx.fillText(
      source.text,
      (metrics.actualBoundingBoxLeft - metrics.actualBoundingBoxRight) / 2,
      (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2,
    );
  }
  ctx.restore();

  if (design.ring) {
    const shape = variant === "apple" ? "squircle" : design.shape;
    ctx.strokeStyle = design.ringColor;
    ctx.lineWidth = 0.037;
    ctx.stroke(shapePath(shape, safeInset + 0.035));
  }
}

export async function loadFaviconLogo(file: File) {
  const extension = file.name.split(".").pop()?.toLowerCase();
  const supported = {
    png: "image/png", svg: "image/svg+xml", jpg: "image/jpeg",
    jpeg: "image/jpeg", webp: "image/webp",
  };
  const fallback = extension && Object.hasOwn(supported, extension)
    ? supported[extension as keyof typeof supported]
    : "";
  const mime = Object.values(supported).find((value) => value === file.type) || fallback;
  if (!mime) throw new Error("Choose a PNG, SVG, JPG, or WebP image.");
  const image = new Image();
  const url = URL.createObjectURL(file.slice(0, file.size, mime));
  try {
    image.src = url;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw new Error("Empty image");
    return image;
  } catch {
    throw new Error("This logo could not be opened. Try another image.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function faviconPng(asset: PngAsset, design: FaviconDesign, source: FaviconSource) {
  const canvas = document.createElement("canvas");
  renderFavicon(canvas, asset.size, design, source, asset.variant);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error("The icon could not be encoded.")),
      "image/png",
    );
  });
}

export function encodeIco(images: readonly { size: number; png: Blob }[]) {
  const directory = new DataView(new ArrayBuffer(6 + images.length * 16));
  directory.setUint16(2, 1, true);
  directory.setUint16(4, images.length, true);
  let offset = directory.byteLength;

  images.forEach(({ size, png }, index) => {
    const entry = 6 + index * 16;
    directory.setUint8(entry, size);
    directory.setUint8(entry + 1, size);
    directory.setUint16(entry + 4, 1, true);
    directory.setUint16(entry + 6, 32, true);
    directory.setUint32(entry + 8, png.size, true);
    directory.setUint32(entry + 12, offset, true);
    offset += png.size;
  });

  return new Blob([directory.buffer, ...images.map(({ png }) => png)], {
    type: "image/vnd.microsoft.icon",
  });
}

const encoder = new TextEncoder();

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export async function buildFaviconZip(files: readonly { name: string; blob: Blob }[]) {
  const localRecords: BlobPart[] = [];
  const centralRecords: BlobPart[] = [];
  let offset = 0;
  let centralSize = 0;

  for (const { name, blob } of files) {
    const filename = encoder.encode(name);
    const crc = crc32(new Uint8Array(await blob.arrayBuffer()));
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);
    local.setUint16(12, 0x0021, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, blob.size, true);
    local.setUint32(22, blob.size, true);
    local.setUint16(26, filename.length, true);
    localRecords.push(local.buffer, filename, blob);

    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 20, true);
    // Version, flags, method, timestamp, CRC, sizes and name length match the local header.
    new Uint8Array(central.buffer, 6, 26).set(new Uint8Array(local.buffer, 4, 26));
    central.setUint32(42, offset, true);
    centralRecords.push(central.buffer, filename);
    offset += local.byteLength + filename.length + blob.size;
    centralSize += central.byteLength + filename.length;
  }

  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...localRecords, ...centralRecords, end.buffer], { type: "application/zip" });
}

export function faviconAppName(value: string) {
  return value.trim() || "My App";
}

export function faviconIntegration(appName: string, themeColor: string) {
  const name = faviconAppName(appName);
  const nameHtml = name.replace(/[&<>"']/g, (char) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char] ?? char
  ));
  const webIcons = FAVICON_PNGS.filter(({ variant, purpose }) => !variant && !purpose);
  const manifest = JSON.stringify({
    name,
    short_name: name,
    start_url: "/",
    display: "standalone",
    background_color: themeColor,
    theme_color: themeColor,
    icons: FAVICON_PNGS.filter(({ purpose }) => purpose).map(({ name, size, purpose }) => ({
      src: `/${name}`, sizes: `${size}x${size}`, type: "image/png", purpose,
    })),
  }, null, 2) + "\n";

  const html = [
    `<link rel="icon" href="/${ICO_NAME}" sizes="16x16 32x32">`,
    ...webIcons.map(({ name, size }) => (
      `<link rel="icon" type="image/png" sizes="${size}x${size}" href="/${name}">`
    )),
    '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">',
    `<link rel="manifest" href="/${MANIFEST_NAME}">`,
    `<meta name="application-name" content="${nameHtml}">`,
    '<meta name="apple-mobile-web-app-capable" content="yes">',
    `<meta name="apple-mobile-web-app-title" content="${nameHtml}">`,
    `<meta name="theme-color" content="${themeColor}">`,
  ].join("\n");

  const next = [
    'import type { Metadata, Viewport } from "next";',
    "",
    "export const metadata: Metadata = {",
    `  applicationName: ${JSON.stringify(name)},`,
    `  appleWebApp: { title: ${JSON.stringify(name)} },`,
    `  manifest: "/${MANIFEST_NAME}",`,
    "  icons: {",
    "    icon: [",
    `      { url: "/${ICO_NAME}", sizes: "16x16 32x32" },`,
    ...webIcons.map(({ name, size }) => (
      `      { url: "/${name}", sizes: "${size}x${size}", type: "image/png" },`
    )),
    "    ],",
    '    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],',
    "  },",
    "};",
    "",
    "export const viewport: Viewport = {",
    `  themeColor: ${JSON.stringify(themeColor)},`,
    "};",
  ].join("\n");

  return { manifest, html, next };
}

export async function exportFavicon(
  filename: string,
  design: FaviconDesign,
  source: FaviconSource,
  appName: string,
) {
  const snippets = faviconIntegration(appName, design.themeColor);
  const manifest = new Blob([snippets.manifest], { type: "application/manifest+json" });
  if (filename === MANIFEST_NAME) return manifest;

  const asset = FAVICON_PNGS.find(({ name }) => name === filename);
  if (asset) return faviconPng(asset, design, source);

  const onlyIco = filename === ICO_NAME;
  const pngs = await Promise.all(
    (onlyIco ? FAVICON_PNGS.slice(0, 2) : FAVICON_PNGS).map(async (asset) => ({
      ...asset, png: await faviconPng(asset, design, source),
    })),
  );
  const ico = encodeIco(pngs.slice(0, 2));
  if (onlyIco) return ico;

  return buildFaviconZip([
    { name: ICO_NAME, blob: ico },
    ...pngs.map(({ name, png }) => ({ name, blob: png })),
    { name: MANIFEST_NAME, blob: manifest },
    { name: "head-tags.html", blob: new Blob([snippets.html + "\n"]) },
    { name: "next-metadata.ts", blob: new Blob([snippets.next + "\n"]) },
  ]);
}
