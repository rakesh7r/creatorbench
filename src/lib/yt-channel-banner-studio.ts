export const BANNER_WIDTH = 2560;
export const BANNER_HEIGHT = 1440;
export const YOUTUBE_BANNER_BYTE_LIMIT = 6_000_000;

export function centeredBannerCrop(width: number, height: number) {
  return {
    x: (BANNER_WIDTH - width) / 2,
    y: (BANNER_HEIGHT - height) / 2,
    width,
    height,
  };
}

export const BANNER_SAFE_ZONES = {
  tv: centeredBannerCrop(BANNER_WIDTH, BANNER_HEIGHT),
  desktop: centeredBannerCrop(BANNER_WIDTH, 423),
  tablet: centeredBannerCrop(1855, 423),
  mobile: centeredBannerCrop(1546, 423),
};

export const BANNER_GRADIENTS = [
  { name: "Blue Hour", stops: ["#0f172a", "#23378b", "#0b6671"] },
  { name: "Afterglow", stops: ["#2b1237", "#852852", "#ad4e26"] },
  { name: "Evergreen", stops: ["#10241d", "#215747", "#42682e"] },
  { name: "Graphite", stops: ["#111114", "#33343d", "#56535b"] },
] as const;

export const BANNER_FONTS = {
  Sans: "system-ui, sans-serif",
  Serif: "Georgia, serif",
  Mono: "monospace",
};

export type BannerZone = keyof typeof BANNER_SAFE_ZONES;
export type BannerFormat = "image/png" | "image/jpeg";

export type BannerScene = {
  name: string;
  tagline: string;
  schedule: string;
  handle: string;
  font: keyof typeof BANNER_FONTS;
  titleSize: number;
  alignment: "left" | "center" | "right";
  verticalPosition: number;
  textColor: string;
  accentColor: string;
  background: "solid" | "gradient" | "photo";
  backgroundColor: string;
  gradient: (typeof BANNER_GRADIENTS)[number];
  photo?: HTMLImageElement;
  logo?: HTMLImageElement;
  zoom: number;
  panX: number;
  panY: number;
  dim: number;
};

export const INITIAL_BANNER: BannerScene = {
  name: "Your Channel",
  tagline: "Make something worth watching.",
  schedule: "New videos every Friday",
  handle: "@yourchannel",
  font: "Sans",
  titleSize: 112,
  alignment: "center",
  verticalPosition: 50,
  textColor: "#ffffff",
  accentColor: "#ffe39c",
  background: "gradient",
  backgroundColor: "#18243b",
  gradient: BANNER_GRADIENTS[0],
  zoom: 100,
  panX: 50,
  panY: 50,
  dim: 25,
};

function fraction(percent: number) {
  return Math.max(0, Math.min(100, percent)) / 100;
}

export function bannerPhotoRect(width: number, height: number, zoom: number, panX: number, panY: number) {
  const scale = Math.max(BANNER_WIDTH / width, BANNER_HEIGHT / height) * Math.max(1, zoom / 100);
  const scaledWidth = width * scale;
  const scaledHeight = height * scale;
  return {
    x: (BANNER_WIDTH - scaledWidth) * fraction(panX),
    y: (BANNER_HEIGHT - scaledHeight) * fraction(panY),
    width: scaledWidth,
    height: scaledHeight,
  };
}

export function renderBanner(ctx: CanvasRenderingContext2D, scene: BannerScene) {
  ctx.save();
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = scene.backgroundColor;
  if (scene.background === "gradient") {
    const gradient = ctx.createLinearGradient(0, 0, BANNER_WIDTH, BANNER_HEIGHT);
    scene.gradient.stops.forEach((color, index, stops) => gradient.addColorStop(index / (stops.length - 1), color));
    ctx.fillStyle = gradient;
  }
  ctx.fillRect(0, 0, BANNER_WIDTH, BANNER_HEIGHT);

  if (scene.background === "photo" && scene.photo) {
    const { photo, zoom, panX, panY, dim } = scene;
    const rect = bannerPhotoRect(photo.naturalWidth, photo.naturalHeight, zoom, panX, panY);
    ctx.drawImage(photo, rect.x, rect.y, rect.width, rect.height);
    ctx.fillStyle = `rgba(0, 0, 0, ${fraction(dim)})`;
    ctx.fillRect(0, 0, BANNER_WIDTH, BANNER_HEIGHT);
  }

  const safe = BANNER_SAFE_ZONES.mobile;
  const inset = 48;
  const width = safe.width - 2 * inset;
  const name = scene.name.trim();
  const tagline = scene.tagline.trim();
  const labels = [scene.schedule.trim(), scene.handle.trim()]
    .map((text, index) => ({ text, filled: index === 0 }))
    .filter(({ text }) => text);
  const titleSize = Math.max(64, Math.min(144, scene.titleSize));
  const titleHeight = name ? Math.ceil(titleSize * 1.25) : 0;
  const taglineHeight = tagline ? 52 : 0;
  const labelHeight = labels.length ? 52 : 0;
  const gap = 14;
  const textHeight = [titleHeight, taglineHeight, labelHeight].filter(Boolean)
    .reduce((height, line) => height + line + (height ? gap : 0), 0);
  const logoSize = scene.logo ? 168 : 0;
  const logoGap = logoSize && textHeight ? 34 : 0;
  const font = BANNER_FONTS[scene.font];
  const titleFont = `800 ${titleSize}px ${font}`;
  const taglineFont = `500 42px ${font}`;
  const labelFont = `700 27px ${font}`;
  const padding = 22;
  const availableTextWidth = width - logoSize - logoGap;
  ctx.font = labelFont;
  const labelGaps = gap * Math.max(0, labels.length - 1);
  const maxLabelWidth = (availableTextWidth - labelGaps) / Math.max(1, labels.length);
  const pills = labels.map((label) => ({
    ...label,
    width: Math.min(maxLabelWidth, ctx.measureText(label.text).width + 2 * padding),
  }));
  const rowWidth = pills.reduce((sum, pill) => sum + pill.width, labelGaps);
  ctx.font = titleFont;
  const nameWidth = ctx.measureText(name).width;
  ctx.font = taglineFont;
  const taglineWidth = ctx.measureText(tagline).width;
  const textWidth = Math.min(availableTextWidth, Math.max(nameWidth, taglineWidth, rowWidth));
  const contentWidth = logoSize + logoGap + textWidth;
  const contentHeight = Math.max(textHeight, logoSize);
  const left = safe.x + inset;
  const top = safe.y + inset + (safe.height - 2 * inset - contentHeight) * fraction(scene.verticalPosition);

  ctx.beginPath();
  ctx.rect(left, safe.y + inset, width, safe.height - 2 * inset);
  ctx.clip();

  const alignment = scene.alignment === "left" ? 0 : scene.alignment === "center" ? 0.5 : 1;
  const contentLeft = left + (width - contentWidth) * alignment;
  const textLeft = contentLeft + (scene.alignment === "right" ? 0 : logoSize + logoGap);

  if (scene.logo) {
    const { naturalWidth, naturalHeight } = scene.logo;
    const scale = logoSize / Math.max(naturalWidth, naturalHeight);
    const logoWidth = naturalWidth * scale;
    const logoHeight = naturalHeight * scale;
    const logoLeft = scene.alignment === "right" ? contentLeft + contentWidth - logoSize : contentLeft;
    ctx.drawImage(scene.logo, logoLeft + (logoSize - logoWidth) / 2,
      top + (contentHeight - logoHeight) / 2, logoWidth, logoHeight);
  }

  ctx.textAlign = scene.alignment;
  ctx.textBaseline = "middle";
  ctx.fillStyle = scene.textColor;
  const textX = textLeft + textWidth * alignment;
  let y = top + (contentHeight - textHeight) / 2;
  if (name) {
    ctx.font = titleFont;
    ctx.fillText(name, textX, y + titleHeight / 2, textWidth);
    y += titleHeight + gap;
  }
  if (tagline) {
    ctx.font = taglineFont;
    ctx.fillText(tagline, textX, y + taglineHeight / 2, textWidth);
    y += taglineHeight + gap;
  }
  if (labels.length) {
    ctx.font = labelFont;
    let x = textLeft + (textWidth - rowWidth) * alignment;
    ctx.textAlign = "center";
    for (const pill of pills) {
      ctx.beginPath();
      ctx.roundRect(x, y, pill.width, labelHeight, labelHeight / 2);
      ctx.fillStyle = pill.filled ? scene.accentColor : "#161616";
      ctx.fill();
      ctx.fillStyle = pill.filled ? "#161616" : "#ffffff";
      ctx.fillText(pill.text, x + pill.width / 2, y + labelHeight / 2, pill.width - 2 * padding);
      x += pill.width + gap;
    }
  }
  ctx.restore();
}

export function isBannerWithinLimit(bytes: number) {
  return Number.isSafeInteger(bytes) && bytes > 0 && bytes < YOUTUBE_BANNER_BYTE_LIMIT;
}

export async function encodeBanner(canvas: HTMLCanvasElement, format: BannerFormat) {
  const encode = (quality?: number) => new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob?.type === format && blob.size > 0) resolve(blob);
      else reject(new Error("This browser could not encode the banner."));
    }, format, quality);
  });

  const full = await encode(format === "image/jpeg" ? 0.95 : undefined);
  if (isBannerWithinLimit(full.size)) return full;
  if (format === "image/png") {
    throw new Error(`PNG is ${full.size.toLocaleString()} bytes and exceeds the upload limit. Select JPG to fit under 6 MB.`);
  }

  let low = 0;
  let high = 0.95;
  let best = await encode(low);
  if (!isBannerWithinLimit(best.size)) {
    throw new Error("This browser could not compress the banner below 6 MB.");
  }
  for (let attempt = 0; attempt < 7; attempt++) {
    const quality = (low + high) / 2;
    const blob = await encode(quality);
    if (isBannerWithinLimit(blob.size)) {
      best = blob;
      low = quality;
    } else {
      high = quality;
    }
  }
  return best;
}
