export type MediaKitPageFormat = "a4" | "letter";

export type PlatformKey =
  | "youtube"
  | "x"
  | "instagram"
  | "newsletter"
  | "podcast"
  | "tiktok";

export interface PlatformPreset {
  key: PlatformKey;
  label: string;
  defaultFollowersLabel: string;
  color: string;
}

export const PLATFORM_PRESETS: PlatformPreset[] = [
  {
    key: "youtube",
    label: "YouTube",
    defaultFollowersLabel: "Subscribers",
    color: "#E05A47",
  },
  {
    key: "x",
    label: "X / Twitter",
    defaultFollowersLabel: "Followers",
    color: "#6B8CAE",
  },
  {
    key: "instagram",
    label: "Instagram",
    defaultFollowersLabel: "Followers",
    color: "#D96B94",
  },
  {
    key: "newsletter",
    label: "Newsletter",
    defaultFollowersLabel: "Readers",
    color: "#C98A4B",
  },
  {
    key: "podcast",
    label: "Podcast",
    defaultFollowersLabel: "Monthly Listeners",
    color: "#8E7CC3",
  },
  {
    key: "tiktok",
    label: "TikTok",
    defaultFollowersLabel: "Followers",
    color: "#52A89C",
  },
];

export interface PlatformMetric {
  id: string;
  platform: PlatformKey;
  followers: string;
  followersLabel: string;
  engagement: string;
  handle: string;
}

export interface RateCardPackage {
  id: string;
  name: string;
  price: string;
  deliverable: string;
  description: string;
  featured: boolean;
}

export interface MediaKitProfile {
  name: string;
  tagline: string;
  bio: string;
  location: string;
  email: string;
  website: string;
  availability: string;
  demographics: string;
}

export interface MediaKitTheme {
  id: string;
  name: string;
  bg: string;
  bgEnd: string;
  surface: string;
  surfaceHighlight: string;
  ink: string;
  muted: string;
  subtle: string;
  accent: string;
  accentInk: string;
  border: string;
  bannerStart: string;
  bannerEnd: string;
  bannerInk: string;
  bannerMuted: string;
}

export interface MediaKitData {
  profile: MediaKitProfile;
  metrics: PlatformMetric[];
  packages: RateCardPackage[];
  partners: string[];
  pageFormat: MediaKitPageFormat;
  themeId: string;
  accentOverride?: string;
  showRateCard: boolean;
  showPartners: boolean;
}

export interface MediaKitAssets {
  avatarImage?: HTMLImageElement | null;
  coverImage?: HTMLImageElement | null;
}

export const MEDIA_KIT_THEMES: MediaKitTheme[] = [
  {
    id: "warm-paper",
    name: "Warm Paper Print",
    bg: "#F7F3EC",
    bgEnd: "#EFE9DE",
    surface: "#FFFFFF",
    surfaceHighlight: "#FBF7F0",
    ink: "#181411",
    muted: "#5A5149",
    subtle: "#8B8075",
    accent: "#C9683B",
    accentInk: "#FFFFFF",
    border: "rgba(24, 20, 17, 0.12)",
    bannerStart: "#221A15",
    bannerEnd: "#36271F",
    bannerInk: "#F7F2EC",
    bannerMuted: "rgba(247, 242, 236, 0.72)",
  },
  {
    id: "editorial-dark",
    name: "Editorial Dark",
    bg: "#14110F",
    bgEnd: "#1D1714",
    surface: "rgba(255, 244, 232, 0.045)",
    surfaceHighlight: "rgba(223, 132, 87, 0.09)",
    ink: "#F4EFEA",
    muted: "#B3A89E",
    subtle: "#7F756C",
    accent: "#DF8457",
    accentInk: "#16100C",
    border: "rgba(255, 244, 232, 0.12)",
    bannerStart: "#281D17",
    bannerEnd: "#18120F",
    bannerInk: "#F4EFEA",
    bannerMuted: "rgba(244, 239, 234, 0.68)",
  },
  {
    id: "copper-studio",
    name: "Copper Studio",
    bg: "#23140E",
    bgEnd: "#140B08",
    surface: "rgba(238, 155, 111, 0.07)",
    surfaceHighlight: "rgba(238, 155, 111, 0.14)",
    ink: "#FAF2EB",
    muted: "#C8AEA0",
    subtle: "#927A6C",
    accent: "#EE9B6F",
    accentInk: "#1F110A",
    border: "rgba(238, 155, 111, 0.2)",
    bannerStart: "#3C2115",
    bannerEnd: "#1F110B",
    bannerInk: "#FAF2EB",
    bannerMuted: "rgba(250, 242, 235, 0.72)",
  },
  {
    id: "slate-executive",
    name: "Slate Executive",
    bg: "#0F1620",
    bgEnd: "#162130",
    surface: "rgba(199, 214, 230, 0.06)",
    surfaceHighlight: "rgba(124, 180, 216, 0.12)",
    ink: "#F0F4F8",
    muted: "#9FB0C3",
    subtle: "#6D8094",
    accent: "#7CB4D8",
    accentInk: "#0C141E",
    border: "rgba(199, 214, 230, 0.15)",
    bannerStart: "#1B2A3D",
    bannerEnd: "#0E1621",
    bannerInk: "#F0F4F8",
    bannerMuted: "rgba(240, 244, 248, 0.72)",
  },
];

export const DEFAULT_MEDIA_KIT_DATA: MediaKitData = {
  profile: {
    name: "Maya Lin",
    tagline: "Design Systems, Indie Software & Creative Workflows",
    bio: "Independent creator & product designer breaking down modern creative tools, local-first software, and studio workflows for a highly technical audience of builders, founders, and designers.",
    location: "San Francisco, CA",
    email: "partnerships@mayalin.studio",
    website: "mayalin.studio",
    availability: "Booking Q2–Q3 Campaigns",
    demographics: "74% US / UK / EU  ·  Founders, Designers & Engineers  ·  Ages 24–42",
  },
  metrics: [
    {
      id: "m-yt",
      platform: "youtube",
      followers: "148K",
      followersLabel: "Subscribers",
      engagement: "92K avg views / video",
      handle: "@mayalinstudio",
    },
    {
      id: "m-nl",
      platform: "newsletter",
      followers: "42K",
      followersLabel: "Readers",
      engagement: "48% open · 6.2% CTR",
      handle: "Weekly Studio Notes",
    },
    {
      id: "m-x",
      platform: "x",
      followers: "64K",
      followersLabel: "Followers",
      engagement: "1.8M monthly impressions",
      handle: "@mayalin",
    },
    {
      id: "m-ig",
      platform: "instagram",
      followers: "51K",
      followersLabel: "Followers",
      engagement: "7.8% avg reel engagement",
      handle: "@mayalin.studio",
    },
  ],
  packages: [
    {
      id: "pkg-1",
      name: "Dedicated YouTube Deep-Dive",
      price: "$4,800",
      deliverable: "8–12 min video + pinned link",
      description:
        "Full hands-on workflow walkthrough showcasing your product in a real creative project, plus top description link & pinned comment.",
      featured: false,
    },
    {
      id: "pkg-2",
      name: "Mid-Roll Video Integration",
      price: "$2,400",
      deliverable: "60–90s custom read + CTA",
      description:
        "Native, scripted integration inside a scheduled upload with live screen-capture demo and tracked UTM link.",
      featured: false,
    },
    {
      id: "pkg-3",
      name: "Newsletter Primary Feature",
      price: "$1,450",
      deliverable: "Top slot + logo + 150 words",
      description:
        "Exclusive above-the-fold sponsorship in Weekly Studio Notes reaching 42K verified designers & founders.",
      featured: false,
    },
    {
      id: "pkg-4",
      name: "Full Launch Bundle",
      price: "$6,900",
      deliverable: "Video + Newsletter + X Thread",
      description:
        "Coordinated launch week campaign across YouTube, Newsletter, and a 6-post X visual breakdown (save 18%).",
      featured: true,
    },
  ],
  partners: ["Linear", "Raycast", "Framer", "Figma", "Loom", "Arc"],
  pageFormat: "a4",
  themeId: "warm-paper",
  showRateCard: true,
  showPartners: true,
};

export function getMediaKitDimensions(format: MediaKitPageFormat): {
  width: number;
  height: number;
  pdfWidthPt: number;
  pdfHeightPt: number;
  label: string;
} {
  if (format === "letter") {
    return {
      width: 1275,
      height: 1650,
      pdfWidthPt: 612,
      pdfHeightPt: 792,
      label: "US Letter",
    };
  }
  return {
    width: 1240,
    height: 1754,
    pdfWidthPt: 595,
    pdfHeightPt: 842,
    label: "A4 Print",
  };
}

export function getPlatformPreset(key: PlatformKey): PlatformPreset {
  return (
    PLATFORM_PRESETS.find((p) => p.key === key) ?? PLATFORM_PRESETS[0]
  );
}

export function getMediaKitTheme(themeId: string): MediaKitTheme {
  return (
    MEDIA_KIT_THEMES.find((t) => t.id === themeId) ?? MEDIA_KIT_THEMES[0]
  );
}

const SANS_FONT =
  "-apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', sans-serif";
const MONO_FONT =
  "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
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
    if (words.length === 0) continue;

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

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

function drawCoverFitImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const imgW = Math.max(1, img.naturalWidth || img.width);
  const imgH = Math.max(1, img.naturalHeight || img.height);
  const scale = Math.max(w / imgW, h / imgH);
  const dw = imgW * scale;
  const dh = imgH * scale;
  const dx = x + (w - dw) / 2;
  const dy = y + (h - dh) / 2;
  ctx.drawImage(img, dx, dy, dw, dh);
}

/**
 * Renders a high-DPI 1-page Creator Media Kit & Rate Card onto an offscreen canvas.
 */
export function renderMediaKitCanvas(
  data: MediaKitData,
  assets: MediaKitAssets = {}
): HTMLCanvasElement {
  const dims = getMediaKitDimensions(data.pageFormat);
  const { width, height } = dims;
  const theme = getMediaKitTheme(data.themeId);
  const accent = data.accentOverride || theme.accent;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable.");

  const pad = 72;
  const contentWidth = width - pad * 2;
  const isCompact = data.pageFormat === "letter";

  // 1. Page background gradient
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, theme.bg);
  bgGrad.addColorStop(1, theme.bgEnd);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. Header Cover Banner
  const bannerH = isCompact ? 196 : 212;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, bannerH);
  ctx.clip();

  if (assets.coverImage) {
    drawCoverFitImage(ctx, assets.coverImage, 0, 0, width, bannerH);
    const scrim = ctx.createLinearGradient(0, 0, 0, bannerH);
    scrim.addColorStop(0, "rgba(12, 10, 9, 0.42)");
    scrim.addColorStop(1, "rgba(12, 10, 9, 0.72)");
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, width, bannerH);
  } else {
    const bannerGrad = ctx.createLinearGradient(0, 0, width, bannerH);
    bannerGrad.addColorStop(0, theme.bannerStart);
    bannerGrad.addColorStop(1, theme.bannerEnd);
    ctx.fillStyle = bannerGrad;
    ctx.fillRect(0, 0, width, bannerH);

    // Subtle Swiss architectural grid lines on default banner
    ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
    ctx.lineWidth = 1;
    for (let gx = pad; gx < width; gx += 76) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, bannerH);
      ctx.stroke();
    }
    for (let gy = 54; gy < bannerH; gy += 54) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(width, gy);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Top accent bar
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, width, 8);

  // Banner Eyebrow Pill (left)
  ctx.font = `600 16px ${MONO_FONT}`;
  const kitBadgeText = "CREATOR MEDIA KIT  ·  RATE CARD";
  const kitBadgeW = ctx.measureText(kitBadgeText).width + 32;
  drawRoundedRect(ctx, pad, 42, kitBadgeW, 36, 6);
  ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = theme.bannerInk;
  ctx.textBaseline = "middle";
  ctx.fillText(kitBadgeText, pad + 16, 60);

  // Availability Pill (right)
  if (data.profile.availability.trim()) {
    const availText = data.profile.availability.trim();
    ctx.font = `600 15px ${MONO_FONT}`;
    const availW = ctx.measureText(availText).width + 40;
    const availX = width - pad - availW;
    drawRoundedRect(ctx, availX, 42, availW, 36, 18);
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.fillStyle = theme.accentInk;
    ctx.beginPath();
    ctx.arc(availX + 16, 60, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.textBaseline = "middle";
    ctx.fillText(availText, availX + 27, 60);
  }

  // 3. Profile Header Block (Avatar overlapping banner + Identity)
  const avatarRadius = 58;
  const avatarCenterX = pad + avatarRadius;
  const avatarCenterY = bannerH - 12;

  // Outer ring behind avatar
  ctx.beginPath();
  ctx.arc(avatarCenterX, avatarCenterY, avatarRadius + 6, 0, Math.PI * 2);
  ctx.fillStyle = theme.bg;
  ctx.fill();

  if (assets.avatarImage) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(avatarCenterX, avatarCenterY, avatarRadius, 0, Math.PI * 2);
    ctx.clip();
    drawCoverFitImage(
      ctx,
      assets.avatarImage,
      avatarCenterX - avatarRadius,
      avatarCenterY - avatarRadius,
      avatarRadius * 2,
      avatarRadius * 2
    );
    ctx.restore();
  } else {
    ctx.beginPath();
    ctx.arc(avatarCenterX, avatarCenterY, avatarRadius, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();

    const initials = (data.profile.name.trim() || "CR")
      .split(/\s+/)
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();
    ctx.fillStyle = theme.accentInk;
    ctx.font = `700 40px ${SANS_FONT}`;
    ctx.textBaseline = "middle";
    const initW = ctx.measureText(initials).width;
    ctx.fillText(initials, avatarCenterX - initW / 2, avatarCenterY + 2);
  }

  // Subtle avatar border
  ctx.beginPath();
  ctx.arc(avatarCenterX, avatarCenterY, avatarRadius, 0, Math.PI * 2);
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Name, Tagline, Meta to the right of avatar
  const infoX = pad + avatarRadius * 2 + 28;
  const infoMaxW = width - pad - infoX;

  ctx.fillStyle = theme.ink;
  ctx.font = `800 40px ${SANS_FONT}`;
  ctx.textBaseline = "top";
  ctx.fillText(
    truncateText(ctx, data.profile.name.trim() || "Creator Name", infoMaxW),
    infoX,
    bannerH + 14
  );

  ctx.fillStyle = accent;
  ctx.font = `600 19px ${SANS_FONT}`;
  ctx.fillText(
    truncateText(
      ctx,
      data.profile.tagline.trim() || "Creator & Educator",
      infoMaxW
    ),
    infoX,
    bannerH + 62
  );

  const metaParts = [
    data.profile.location.trim(),
    data.profile.website.trim(),
    data.profile.email.trim(),
  ].filter(Boolean);

  if (metaParts.length > 0) {
    ctx.fillStyle = theme.muted;
    ctx.font = `500 15px ${MONO_FONT}`;
    ctx.fillText(
      truncateText(ctx, metaParts.join("   ·   "), infoMaxW),
      infoX,
      bannerH + 92
    );
  }

  let cursorY = bannerH + 136;

  // Bio copy
  if (data.profile.bio.trim()) {
    ctx.fillStyle = theme.muted;
    ctx.font = `400 18.5px ${SANS_FONT}`;
    ctx.textBaseline = "top";
    const bioLines = wrapText(ctx, data.profile.bio.trim(), contentWidth).slice(
      0,
      3
    );
    for (const line of bioLines) {
      ctx.fillText(line, pad, cursorY);
      cursorY += 27;
    }
    cursorY += 10;
  }

  // Demographics bar
  if (data.profile.demographics.trim()) {
    const demoH = 40;
    drawRoundedRect(ctx, pad, cursorY, contentWidth, demoH, 6);
    ctx.fillStyle = theme.surface;
    ctx.fill();
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.font = `700 13px ${MONO_FONT}`;
    ctx.textBaseline = "middle";
    const demoLabel = "AUDIENCE PROFILE";
    ctx.fillText(demoLabel, pad + 16, cursorY + demoH / 2);
    const labelW = ctx.measureText(demoLabel).width;

    ctx.fillStyle = theme.ink;
    ctx.font = `500 15px ${SANS_FONT}`;
    ctx.fillText(
      truncateText(
        ctx,
        data.profile.demographics.trim(),
        contentWidth - labelW - 48
      ),
      pad + 32 + labelW,
      cursorY + demoH / 2
    );

    cursorY += demoH + (isCompact ? 24 : 28);
  } else {
    cursorY += 18;
  }

  // 4. Audience & Platform Metrics Grid
  const visibleMetrics = data.metrics.slice(0, 6);
  if (visibleMetrics.length > 0) {
    // Section header
    ctx.fillStyle = theme.subtle;
    ctx.font = `700 14px ${MONO_FONT}`;
    ctx.textBaseline = "top";
    ctx.fillText("AUDIENCE & PLATFORM REACH", pad, cursorY);

    ctx.fillStyle = theme.muted;
    ctx.font = `500 13.5px ${MONO_FONT}`;
    const channelCountText = `${visibleMetrics.length} ACTIVE CHANNEL${
      visibleMetrics.length === 1 ? "" : "S"
    }`;
    const ccW = ctx.measureText(channelCountText).width;
    ctx.fillText(channelCountText, width - pad - ccW, cursorY);

    cursorY += 28;

    const cols = visibleMetrics.length <= 2 ? visibleMetrics.length : visibleMetrics.length === 4 ? 2 : 3;
    const gap = 16;
    const cardW = (contentWidth - gap * (cols - 1)) / cols;
    const cardH = isCompact ? 108 : 116;

    visibleMetrics.forEach((metric, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = pad + col * (cardW + gap);
      const y = cursorY + row * (cardH + gap);
      const preset = getPlatformPreset(metric.platform);

      drawRoundedRect(ctx, x, y, cardW, cardH, 8);
      ctx.fillStyle = theme.surface;
      ctx.fill();
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // Platform dot + label
      ctx.beginPath();
      ctx.arc(x + 22, y + 24, 5, 0, Math.PI * 2);
      ctx.fillStyle = preset.color;
      ctx.fill();

      ctx.fillStyle = theme.muted;
      ctx.font = `600 14px ${MONO_FONT}`;
      ctx.textBaseline = "middle";
      ctx.fillText(preset.label.toUpperCase(), x + 34, y + 24);

      if (metric.handle.trim()) {
        ctx.fillStyle = theme.subtle;
        ctx.font = `500 13px ${MONO_FONT}`;
        const hText = truncateText(ctx, metric.handle.trim(), cardW * 0.45);
        const hW = ctx.measureText(hText).width;
        ctx.fillText(hText, x + cardW - 18 - hW, y + 24);
      }

      // Main figure + unit label
      ctx.fillStyle = theme.ink;
      ctx.font = `800 34px ${SANS_FONT}`;
      ctx.textBaseline = "alphabetic";
      const valText = metric.followers.trim() || "0";
      ctx.fillText(valText, x + 18, y + 68);
      const valW = ctx.measureText(valText).width;

      ctx.fillStyle = theme.subtle;
      ctx.font = `500 14px ${SANS_FONT}`;
      ctx.fillText(
        truncateText(
          ctx,
          metric.followersLabel.trim() || preset.defaultFollowersLabel,
          cardW - valW - 44
        ),
        x + 26 + valW,
        y + 66
      );

      // Engagement / views line
      if (metric.engagement.trim()) {
        ctx.fillStyle = accent;
        ctx.font = `600 14.5px ${SANS_FONT}`;
        ctx.textBaseline = "alphabetic";
        ctx.fillText(
          truncateText(ctx, metric.engagement.trim(), cardW - 36),
          x + 18,
          y + cardH - 16
        );
      }
    });

    const rows = Math.ceil(visibleMetrics.length / cols);
    cursorY += rows * cardH + (rows - 1) * gap + (isCompact ? 26 : 32);
  }

  // Reserve bottom space for Footer and Partners Strip
  const footerH = 78;
  const visiblePartners = data.showPartners
    ? data.partners.map((p) => p.trim()).filter(Boolean)
    : [];
  const partnersH = visiblePartners.length > 0 ? 96 : 0;

  // 5. Deliverable Packages & Rate Card
  const visiblePackages = data.showRateCard ? data.packages.slice(0, 6) : [];
  if (visiblePackages.length > 0) {
    ctx.fillStyle = theme.subtle;
    ctx.font = `700 14px ${MONO_FONT}`;
    ctx.textBaseline = "top";
    ctx.fillText("SPONSORSHIP PACKAGES & RATE CARD", pad, cursorY);

    ctx.fillStyle = theme.muted;
    ctx.font = `500 13.5px ${MONO_FONT}`;
    const rateNote = "USD  ·  CUSTOM BUNDLES AVAILABLE";
    const rnW = ctx.measureText(rateNote).width;
    ctx.fillText(rateNote, width - pad - rnW, cursorY);

    cursorY += 28;

    const cols = visiblePackages.length === 1 ? 1 : 2;
    const rows = Math.ceil(visiblePackages.length / cols);
    const gap = 16;
    const cardW = (contentWidth - gap * (cols - 1)) / cols;
    const maxAvailH = height - footerH - partnersH - cursorY - 22;
    const rawCardH = Math.floor((maxAvailH - gap * (rows - 1)) / rows);
    const cardH = Math.max(124, Math.min(isCompact ? 176 : 194, rawCardH));

    visiblePackages.forEach((pkg, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = pad + col * (cardW + gap);
      const y = cursorY + row * (cardH + gap);

      drawRoundedRect(ctx, x, y, cardW, cardH, 8);
      ctx.fillStyle = pkg.featured ? theme.surfaceHighlight : theme.surface;
      ctx.fill();
      ctx.strokeStyle = pkg.featured ? accent : theme.border;
      ctx.lineWidth = pkg.featured ? 2 : 1.25;
      ctx.stroke();

      // Price (right aligned)
      ctx.fillStyle = accent;
      ctx.font = `800 26px ${SANS_FONT}`;
      ctx.textBaseline = "top";
      const priceText = pkg.price.trim() || "Custom";
      const priceW = ctx.measureText(priceText).width;
      ctx.fillText(priceText, x + cardW - 20 - priceW, y + 18);

      // Package title (left aligned)
      const titleMaxW = cardW - priceW - 52;
      ctx.fillStyle = theme.ink;
      ctx.font = `700 20px ${SANS_FONT}`;
      ctx.fillText(
        truncateText(ctx, pkg.name.trim() || "Sponsorship Package", titleMaxW),
        x + 20,
        y + 20
      );

      // Deliverable line + Featured tag
      let innerY = y + 52;
      if (pkg.featured) {
        const badgeLabel = "BEST VALUE";
        ctx.font = `700 11.5px ${MONO_FONT}`;
        const bw = ctx.measureText(badgeLabel).width + 16;
        drawRoundedRect(ctx, x + 20, innerY, bw, 22, 4);
        ctx.fillStyle = accent;
        ctx.fill();
        ctx.fillStyle = theme.accentInk;
        ctx.textBaseline = "middle";
        ctx.fillText(badgeLabel, x + 28, innerY + 11.5);

        if (pkg.deliverable.trim()) {
          ctx.fillStyle = theme.muted;
          ctx.font = `600 13.5px ${MONO_FONT}`;
          ctx.fillText(
            truncateText(ctx, pkg.deliverable.trim(), cardW - bw - 52),
            x + 28 + bw,
            innerY + 11.5
          );
        }
        innerY += 32;
      } else if (pkg.deliverable.trim()) {
        ctx.fillStyle = theme.subtle;
        ctx.font = `600 13.5px ${MONO_FONT}`;
        ctx.textBaseline = "top";
        ctx.fillText(
          truncateText(ctx, pkg.deliverable.trim(), cardW - 40),
          x + 20,
          innerY
        );
        innerY += 26;
      }

      // Description
      if (pkg.description.trim()) {
        ctx.fillStyle = theme.muted;
        ctx.font = `400 15.5px ${SANS_FONT}`;
        ctx.textBaseline = "top";
        const maxDescLines = Math.max(
          1,
          Math.floor((y + cardH - 14 - innerY) / 22)
        );
        const descLines = wrapText(
          ctx,
          pkg.description.trim(),
          cardW - 40
        ).slice(0, maxDescLines);
        for (const line of descLines) {
          ctx.fillText(line, x + 20, innerY);
          innerY += 22;
        }
      }
    });
  }

  // 6. Past Brand Partners Strip
  if (visiblePartners.length > 0) {
    const partnersY = height - footerH - partnersH;

    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad, partnersY);
    ctx.lineTo(width - pad, partnersY);
    ctx.stroke();

    ctx.fillStyle = theme.subtle;
    ctx.font = `700 13px ${MONO_FONT}`;
    ctx.textBaseline = "top";
    ctx.fillText("TRUSTED BY & PAST BRAND PARTNERS", pad, partnersY + 16);

    let px = pad;
    const pillY = partnersY + 42;
    const pillH = 38;
    const pillGap = 12;

    ctx.font = `700 16px ${SANS_FONT}`;
    for (const partner of visiblePartners) {
      const tw = ctx.measureText(partner).width;
      const pw = tw + 34;
      if (px + pw > width - pad) break;

      drawRoundedRect(ctx, px, pillY, pw, pillH, 6);
      ctx.fillStyle = theme.surface;
      ctx.fill();
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = theme.ink;
      ctx.textBaseline = "middle";
      ctx.fillText(partner, px + 17, pillY + pillH / 2 + 0.5);

      px += pw + pillGap;
    }
  }

  // 7. Footer Bar
  const footerY = height - footerH;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad, footerY);
  ctx.lineTo(width - pad, footerY);
  ctx.stroke();

  const footerCenterY = footerY + footerH / 2;

  ctx.beginPath();
  ctx.arc(pad + 5, footerCenterY, 5, 0, Math.PI * 2);
  ctx.fillStyle = accent;
  ctx.fill();

  ctx.fillStyle = theme.muted;
  ctx.font = `500 16px ${SANS_FONT}`;
  ctx.textBaseline = "middle";
  const ctaPrefix = "Book a campaign:";
  ctx.fillText(ctaPrefix, pad + 18, footerCenterY);
  const prefixW = ctx.measureText(ctaPrefix).width;

  ctx.fillStyle = theme.ink;
  ctx.font = `700 16.5px ${SANS_FONT}`;
  ctx.fillText(
    data.profile.email.trim() || "hello@creator.studio",
    pad + 26 + prefixW,
    footerCenterY
  );

  const rightStamp = [
    data.profile.website.trim(),
    `${new Date().getFullYear()} MEDIA KIT`,
  ]
    .filter(Boolean)
    .join("  ·  ");
  ctx.fillStyle = theme.subtle;
  ctx.font = `600 13.5px ${MONO_FONT}`;
  const stampW = ctx.measureText(rightStamp).width;
  ctx.fillText(rightStamp, width - pad - stampW, footerCenterY);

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
 * Pure browser-side PDF 1.4 writer that embeds the rendered Media Kit page
 * as a crisp high-DPI JPEG XObject sized to exact A4 or US Letter print points.
 */
export function buildMediaKitPdfBlob(
  data: MediaKitData,
  assets: MediaKitAssets = {}
): Blob {
  const dims = getMediaKitDimensions(data.pageFormat);
  const canvas = renderMediaKitCanvas(data, assets);
  const jpegBytes = dataUrlToBytes(canvas.toDataURL("image/jpeg", 0.94));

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

  const pageW = dims.pdfWidthPt;
  const pageH = dims.pdfHeightPt;

  pushStr("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");

  // Object 1: Catalog
  offsets[1] = byteOffset;
  pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // Object 2: Pages
  offsets[2] = byteOffset;
  pushStr("2 0 obj\n<< /Type /Pages /Kids [5 0 R] /Count 1 >>\nendobj\n");

  // Object 3: Image XObject
  offsets[3] = byteOffset;
  pushStr(
    `3 0 obj\n<< /Type /XObject /Subtype /Image /Width ${dims.width} /Height ${dims.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr("\nendstream\nendobj\n");

  // Object 4: Content Stream
  const streamData = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
  const streamBytes = encoder.encode(streamData);
  offsets[4] = byteOffset;
  pushStr(
    `4 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`
  );
  pushBytes(streamBytes);
  pushStr("endstream\nendobj\n");

  // Object 5: Page
  offsets[5] = byteOffset;
  pushStr(
    `5 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 3 0 R >> >> /Contents 4 0 R >>\nendobj\n`
  );

  const xrefOffset = byteOffset;
  const totalObjects = 5;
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
