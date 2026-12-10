export type CarouselAspect = "4:5" | "1:1";

export type SlideLayout = "cover" | "content" | "stat" | "cta";

export interface CarouselSlide {
  id: string;
  layout: SlideLayout;
  eyebrow: string;
  title: string;
  body: string;
  highlight: string;
}

export interface CarouselTheme {
  id: string;
  name: string;
  bg: string;
  bgEnd: string;
  surface: string;
  ink: string;
  muted: string;
  accent: string;
  border: string;
}

export type CarouselFontFamily = "sans" | "serif" | "mono";

export interface CarouselBrand {
  authorName: string;
  handle: string;
  showCounter: boolean;
  showSwipeHint: boolean;
  accentOverride?: string;
  fontFamily?: CarouselFontFamily;
  avatarImage?: HTMLImageElement | null;
  backgroundImage?: HTMLImageElement | null;
  bgBlur?: number;
  bgDim?: number;
}

export const CAROUSEL_THEMES: CarouselTheme[] = [
  {
    id: "editorial-dark",
    name: "Editorial Dark",
    bg: "#14110F",
    bgEnd: "#1F1916",
    surface: "rgba(255, 244, 232, 0.05)",
    ink: "#F4EFEA",
    muted: "#A69B91",
    accent: "#DF8457",
    border: "rgba(255, 244, 232, 0.12)",
  },
  {
    id: "warm-paper",
    name: "Warm Paper",
    bg: "#F6F1EA",
    bgEnd: "#ECE3D7",
    surface: "rgba(21, 18, 16, 0.04)",
    ink: "#171311",
    muted: "#655B52",
    accent: "#C9683B",
    border: "rgba(21, 18, 16, 0.12)",
  },
  {
    id: "copper-studio",
    name: "Copper Studio",
    bg: "#26150E",
    bgEnd: "#130C09",
    surface: "rgba(232, 183, 158, 0.08)",
    ink: "#FAF2EB",
    muted: "#C4A99A",
    accent: "#EE9B6F",
    border: "rgba(232, 183, 158, 0.18)",
  },
  {
    id: "forest-ink",
    name: "Forest Ink",
    bg: "#101B16",
    bgEnd: "#182921",
    surface: "rgba(169, 186, 138, 0.08)",
    ink: "#EEF2EC",
    muted: "#9EB0A4",
    accent: "#A9BA8A",
    border: "rgba(169, 186, 138, 0.18)",
  },
  {
    id: "slate-print",
    name: "Slate Print",
    bg: "#0F151D",
    bgEnd: "#182230",
    surface: "rgba(199, 210, 222, 0.07)",
    ink: "#F0F4F8",
    muted: "#95A4B5",
    accent: "#7FB3D5",
    border: "rgba(199, 210, 222, 0.16)",
  },
];

export const DEFAULT_CAROUSEL_SLIDES: CarouselSlide[] = [
  {
    id: "slide-1",
    layout: "cover",
    eyebrow: "CREATOR PLAYBOOK · 2026",
    title: "Stop paying $49/mo for tools your browser can run locally.",
    body: "5 workflows you can move to local-first web tools in under 10 minutes — with zero uploads and zero watermarks.",
    highlight: "100% Local",
  },
  {
    id: "slide-2",
    layout: "content",
    eyebrow: "01 · VISUAL FRAMING",
    title: "Turn raw screenshots into studio-grade launch visuals",
    body: "Consistent padding, rounded corners, and a cohesive warm backdrop make product updates look 3× more credible in social feeds.",
    highlight: "Export 16:9 & 4:5",
  },
  {
    id: "slide-3",
    layout: "stat",
    eyebrow: "02 · WHY CAROUSELS WIN",
    title: "Dwell time beats clickbait every single week.",
    body: "Native PDF carousels on LinkedIn and 4:5 swipe decks on Instagram keep readers engaged 2.8× longer than single-image posts.",
    highlight: "2.8×",
  },
  {
    id: "slide-4",
    layout: "content",
    eyebrow: "03 · ONE MASTER ASSET",
    title: "Write once, ship across four formats in 5 minutes",
    body: "Start with a crisp 200-word script. Split it into an X thread, record a 60s talking-head with a teleprompter, and export a 5-slide PDF deck.",
    highlight: "4× Output",
  },
  {
    id: "slide-5",
    layout: "cta",
    eyebrow: "SAVE THIS WORKFLOW",
    title: "Bookmark this deck & try building your next carousel locally.",
    body: "Export directly as a LinkedIn-ready multi-page PDF or crisp high-DPI PNGs right from this tab.",
    highlight: "Follow for more",
  },
];

export function getCarouselDimensions(aspect: CarouselAspect): {
  width: number;
  height: number;
} {
  return aspect === "4:5"
    ? { width: 1080, height: 1350 }
    : { width: 1080, height: 1080 };
}

export function parseOutlineToSlides(rawText: string): CarouselSlide[] {
  const blocks = rawText
    .split(/\n\s*(?:---+\s*\n|\n)/)
    .map((b) => b.trim())
    .filter(Boolean);

  if (blocks.length === 0) return DEFAULT_CAROUSEL_SLIDES;

  return blocks.map((block, index) => {
    const lines = block
      .split("\n")
      .map((l) => l.replace(/^[-*•#]+\s*/, "").trim())
      .filter(Boolean);
    const title = lines[0] ?? `Slide ${index + 1}`;
    const body = lines.slice(1).join(" ");
    const isFirst = index === 0;
    const isLast = index === blocks.length - 1 && blocks.length > 2;

    return {
      id: `slide-${Date.now()}-${index}`,
      layout: isFirst ? "cover" : isLast ? "cta" : "content",
      eyebrow: isFirst
        ? "COVER"
        : isLast
        ? "TAKEAWAY"
        : `POINT ${String(index).padStart(2, "0")}`,
      title,
      body:
        body ||
        "Add supporting context, a crisp example, or a takeaway for your audience.",
      highlight: isFirst ? "Swipe to read" : isLast ? "Save & Share" : "",
    };
  });
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split("\n");
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }

    let current = words[0];
    for (let i = 1; i < words.length; i++) {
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
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function renderCarouselSlideToCanvas(
  slide: CarouselSlide,
  index: number,
  total: number,
  theme: CarouselTheme,
  brand: CarouselBrand,
  aspect: CarouselAspect
): HTMLCanvasElement {
  const { width, height } = getCarouselDimensions(aspect);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable.");

  const pad = 92;
  const contentWidth = width - pad * 2;
  const accentColor = brand.accentOverride || theme.accent;
  const displayFont =
    brand.fontFamily === "serif"
      ? "Georgia, 'Times New Roman', serif"
      : brand.fontFamily === "mono"
        ? "ui-monospace, SFMono-Regular, Menlo, monospace"
        : "-apple-system, BlinkMacSystemFont, 'Inter', sans-serif";

  // Gradient or uploaded background image
  if (brand.backgroundImage) {
    const img = brand.backgroundImage;
    const blurPx = brand.bgBlur ?? 6;
    const bleed = blurPx * 2;
    const scale = Math.max(
      (width + bleed * 2) / Math.max(1, img.naturalWidth),
      (height + bleed * 2) / Math.max(1, img.naturalHeight)
    );
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.save();
    if (blurPx > 0) ctx.filter = `blur(${blurPx}px)`;
    ctx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh);
    ctx.restore();
    ctx.fillStyle = `rgba(12, 10, 9, ${brand.bgDim ?? 0.55})`;
    ctx.fillRect(0, 0, width, height);
  } else {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, theme.bg);
    grad.addColorStop(1, theme.bgEnd);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  // Subtle decorative architectural grid lines
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad, 152);
  ctx.lineTo(width - pad, 152);
  ctx.moveTo(pad, height - 156);
  ctx.lineTo(width - pad, height - 156);
  ctx.stroke();

  // Top accent bar
  ctx.fillStyle = accentColor;
  ctx.fillRect(pad, 0, 120, 10);

  // Top header row: Eyebrow + Counter
  ctx.fillStyle = accentColor;
  ctx.font =
    "600 22px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
  ctx.textBaseline = "middle";
  ctx.fillText(slide.eyebrow.toUpperCase() || "CAROUSEL", pad, 102);

  if (brand.showCounter) {
    const counterText = `${String(index + 1).padStart(2, "0")} / ${String(
      total
    ).padStart(2, "0")}`;
    ctx.fillStyle = theme.muted;
    ctx.font =
      "600 22px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
    const metrics = ctx.measureText(counterText);
    ctx.fillText(counterText, width - pad - metrics.width, 102);
  }

  // Body content area
  let cursorY = aspect === "4:5" ? 260 : 225;

  if (slide.layout === "stat" && slide.highlight.trim()) {
    // Big stat callout
    ctx.fillStyle = accentColor;
    ctx.font = `800 132px ${displayFont}`;
    ctx.textBaseline = "top";
    ctx.fillText(slide.highlight.trim(), pad, cursorY);
    cursorY += 168;
  } else if (slide.highlight.trim() && slide.layout !== "cta") {
    // Pill highlight
    ctx.font =
      "600 22px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
    const pillText = slide.highlight.trim();
    const pillW = ctx.measureText(pillText).width + 44;
    const pillH = 48;
    drawRoundedRect(ctx, pad, cursorY, pillW, pillH, 8);
    ctx.fillStyle = theme.surface;
    ctx.fill();
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = accentColor;
    ctx.textBaseline = "middle";
    ctx.fillText(pillText, pad + 22, cursorY + pillH / 2 + 1);
    cursorY += 86;
  }

  // Main headline
  const titleFontSize =
    slide.layout === "cover"
      ? 72
      : slide.layout === "stat"
      ? 54
      : slide.layout === "cta"
      ? 60
      : 58;
  const titleLineHeight = Math.round(titleFontSize * 1.16);

  ctx.fillStyle = theme.ink;
  ctx.font = `700 ${titleFontSize}px ${displayFont}`;
  ctx.textBaseline = "top";

  const titleLines = wrapText(ctx, slide.title.trim() || "Untitled slide", contentWidth);
  for (const line of titleLines.slice(0, 5)) {
    ctx.fillText(line, pad, cursorY);
    cursorY += titleLineHeight;
  }

  cursorY += 32;

  // Body copy
  if (slide.body.trim()) {
    const bodyFontSize = slide.layout === "cover" ? 34 : 33;
    const bodyLineHeight = Math.round(bodyFontSize * 1.5);
    ctx.fillStyle = theme.muted;
    ctx.font = `400 ${bodyFontSize}px ${displayFont}`;
    const bodyLines = wrapText(ctx, slide.body.trim(), contentWidth);
    for (const line of bodyLines.slice(0, 7)) {
      ctx.fillText(line, pad, cursorY);
      cursorY += bodyLineHeight;
    }
  }

  // CTA button pill for CTA layout
  if (slide.layout === "cta" && slide.highlight.trim()) {
    cursorY += 36;
    ctx.font = `700 28px ${displayFont}`;
    const ctaText = `${slide.highlight.trim()} →`;
    const ctaW = ctx.measureText(ctaText).width + 64;
    const ctaH = 72;
    drawRoundedRect(ctx, pad, cursorY, ctaW, ctaH, 10);
    ctx.fillStyle = accentColor;
    ctx.fill();

    ctx.fillStyle = theme.bg;
    ctx.textBaseline = "middle";
    ctx.fillText(ctaText, pad + 32, cursorY + ctaH / 2 + 1);
  }

  // Footer: Author badge + Swipe hint
  const footerCenterY = height - 88;
  const initials = (brand.authorName.trim() || "CK")
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  // Avatar circle (uploaded photo or initials)
  if (brand.avatarImage) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(pad + 26, footerCenterY, 26, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(brand.avatarImage, pad, footerCenterY - 26, 52, 52);
    ctx.restore();
  } else {
    ctx.beginPath();
    ctx.arc(pad + 26, footerCenterY, 26, 0, Math.PI * 2);
    ctx.fillStyle = accentColor;
    ctx.fill();

    ctx.fillStyle = theme.bg;
    ctx.font = `700 20px ${displayFont}`;
    ctx.textBaseline = "middle";
    const initW = ctx.measureText(initials).width;
    ctx.fillText(initials, pad + 26 - initW / 2, footerCenterY + 1);
  }

  ctx.fillStyle = theme.ink;
  ctx.font = `600 24px ${displayFont}`;
  ctx.textBaseline = "middle";
  ctx.fillText(brand.authorName || "Creator", pad + 68, footerCenterY - 11);

  ctx.fillStyle = theme.muted;
  ctx.font =
    "500 20px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
  ctx.fillText(brand.handle || "@creator", pad + 68, footerCenterY + 16);

  if (brand.showSwipeHint && index < total - 1) {
    const hint = "SWIPE →";
    ctx.fillStyle = accentColor;
    ctx.font =
      "600 21px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
    const hintW = ctx.measureText(hint).width;
    ctx.fillText(hint, width - pad - hintW, footerCenterY + 1);
  }

  return canvas;
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(",")[1] ?? "";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Pure browser-side PDF 1.4 writer that embeds each carousel slide as a crisp
 * JPEG XObject page — ready to upload directly as a LinkedIn PDF carousel.
 */
export function buildCarouselPdfBlob(
  slides: CarouselSlide[],
  theme: CarouselTheme,
  brand: CarouselBrand,
  aspect: CarouselAspect
): Blob {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let byteOffset = 0;

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    byteOffset += bytes.length;
  };

  const pushStr = (str: string) => {
    pushBytes(encoder.encode(str));
  };

  const { width, height } = getCarouselDimensions(aspect);
  // 2x retina scale in PDF points (540pt wide)
  const pageW = Math.round(width / 2);
  const pageH = Math.round(height / 2);

  pushStr("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");

  const pageObjIds: number[] = [];
  const totalPages = slides.length;

  // Object 1: Catalog
  offsets[1] = byteOffset;
  pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // Reserve Object 2 index (we write it after generating page IDs)
  for (let i = 0; i < totalPages; i++) {
    pageObjIds.push(3 + i * 3 + 2);
  }

  // Object 2: Pages
  offsets[2] = byteOffset;
  pushStr(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds
      .map((id) => `${id} 0 R`)
      .join(" ")}] /Count ${totalPages} >>\nendobj\n`
  );

  // Per-slide objects: Image XObject, Content Stream, Page
  slides.forEach((slide, idx) => {
    const canvas = renderCarouselSlideToCanvas(
      slide,
      idx,
      totalPages,
      theme,
      brand,
      aspect
    );
    const jpegBytes = dataUrlToBytes(canvas.toDataURL("image/jpeg", 0.92));

    const imgId = 3 + idx * 3;
    const contentId = imgId + 1;
    const pageId = imgId + 2;

    // Image XObject
    offsets[imgId] = byteOffset;
    pushStr(
      `${imgId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
    );
    pushBytes(jpegBytes);
    pushStr("\nendstream\nendobj\n");

    // Content stream
    const streamData = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
    const streamBytes = encoder.encode(streamData);
    offsets[contentId] = byteOffset;
    pushStr(
      `${contentId} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`
    );
    pushBytes(streamBytes);
    pushStr("endstream\nendobj\n");

    // Page object
    offsets[pageId] = byteOffset;
    pushStr(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );
  });

  const xrefOffset = byteOffset;
  const totalObjects = 2 + totalPages * 3;
  pushStr(`xref\n0 ${totalObjects + 1}\n`);
  pushStr("0000000000 65535 f \n");
  for (let id = 1; id <= totalObjects; id++) {
    const off = String(offsets[id] ?? 0).padStart(10, "0");
    pushStr(`${off} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  );

  return new Blob(chunks as BlobPart[], { type: "application/pdf" });
}
