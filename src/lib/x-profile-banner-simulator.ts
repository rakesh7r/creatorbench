export const X_BANNER_WIDTH = 1500;
export const X_BANNER_HEIGHT = 500;
export const X_BIO_LIMIT = 160;

export const X_BANNER_SAFE_ZONES = {
  desktop: { crop: 0, avatar: { x: 210, y: X_BANNER_HEIGHT, radius: 170 } },
  mobile: { crop: 60, avatar: { x: 225, y: X_BANNER_HEIGHT - 60, radius: 165 } },
} as const;

export type XPreviewDevice = keyof typeof X_BANNER_SAFE_ZONES;
export type XBannerFormat = "image/png" | "image/jpeg";

export type XBannerDesign = {
  headline: string;
  cta: string;
  background: "gradient" | "solid" | "image";
  color: string;
  gradientEnd: string;
  accent: string;
};

export const X_BANNER_PRESETS = [
  {
    name: "Founder / Indie Hacker",
    headline: "Build smaller. Ship sooner.",
    cta: "Get the launch checklist below",
    background: "gradient",
    color: "#101c30",
    gradientEnd: "#21636c",
    accent: "#a8f2d8",
  },
  {
    name: "Newsletter / Writer",
    headline: "Better ideas for your inbox",
    cta: "Read the newsletter below",
    background: "gradient",
    color: "#301a37",
    gradientEnd: "#7d3950",
    accent: "#ffe0b2",
  },
  {
    name: "Video Creator",
    headline: "Make videos worth watching",
    cta: "Find my latest video below",
    background: "gradient",
    color: "#191d48",
    gradientEnd: "#633aa2",
    accent: "#e7d7ff",
  },
  {
    name: "Minimal Dark",
    headline: "Make good work.",
    cta: "Explore my work below",
    background: "solid",
    color: "#15171a",
    gradientEnd: "#393c43",
    accent: "#f4eacb",
  },
] as const satisfies readonly (XBannerDesign & { name: string })[];

export function validateXBio(bio: string) {
  const length = Array.from(bio.normalize("NFC")).length;
  return { length, remaining: X_BIO_LIMIT - length, valid: length <= X_BIO_LIMIT };
}

export function parseXProfileLink(value: string) {
  const text = value.trim();
  if (!text || /[\s\\]/.test(text)) return null;
  try {
    const url = new URL(text.includes("://") ? text : `https://${text}`);
    return /^https?:$/.test(url.protocol) && !url.username && !url.password &&
      /^[a-z0-9-]+(?:\.[a-z0-9-]+)+\.?$/.test(url.hostname) ? url : null;
  } catch {
    return null;
  }
}

export function scoreXProfileFunnel(profile: {
  displayName: string;
  handle: string;
  hasAvatar: boolean;
  headline: string;
  cta: string;
  bio: string;
  link: string;
  pinnedPost: string;
}) {
  const checks = [
    { label: "Display name and handle", ready: Boolean(profile.displayName.trim()) && /^@?[a-z0-9_]{1,15}$/i.test(profile.handle.trim()) },
    { label: "Profile avatar", ready: profile.hasAvatar },
    { label: "Banner value proposition", ready: Boolean(profile.headline.trim()) },
    { label: "Banner call to action", ready: Boolean(profile.cta.trim()) },
    { label: "Bio within 160 characters", ready: Boolean(profile.bio.trim()) && validateXBio(profile.bio).valid },
    { label: "Valid website link", ready: Boolean(parseXProfileLink(profile.link)) },
    { label: "Pinned post", ready: Boolean(profile.pinnedPost.trim()) },
  ];
  return { checks, score: checks.filter(({ ready }) => ready).length, total: checks.length };
}

export function renderXBanner(
  ctx: CanvasRenderingContext2D,
  design: XBannerDesign,
  image?: HTMLImageElement,
  guides?: XPreviewDevice,
) {
  const width = X_BANNER_WIDTH;
  const height = X_BANNER_HEIGHT;
  ctx.save();

  ctx.fillStyle = design.color;
  if (design.background === "gradient") {
    const gradient = ctx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, design.color);
    gradient.addColorStop(1, design.gradientEnd);
    ctx.fillStyle = gradient;
  }
  ctx.fillRect(0, 0, width, height);

  if (design.background === "image" && image?.naturalWidth && image.naturalHeight) {
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const scaledWidth = image.naturalWidth * scale;
    const scaledHeight = image.naturalHeight * scale;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, (width - scaledWidth) / 2, (height - scaledHeight) / 2, scaledWidth, scaledHeight);
    ctx.fillStyle = "rgba(0, 0, 0, 0.48)";
    ctx.fillRect(0, 0, width, height);
  }

  const left = Math.max(...Object.values(X_BANNER_SAFE_ZONES).map(({ avatar }) => avatar.x + avatar.radius)) + 40;
  const availableWidth = width - left - 65;
  const headline = design.headline.trim();
  const cta = design.cta.trim();
  ctx.textBaseline = "middle";
  ctx.font = "800 80px system-ui, sans-serif";
  ctx.fillStyle = "#fff";
  ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
  ctx.shadowBlur = 12;
  if (headline) ctx.fillText(headline, left, cta ? 205 : 250, availableWidth);
  ctx.shadowBlur = 0;

  if (cta) {
    const y = headline ? 310 : 250;
    const padding = 22;
    ctx.font = "700 35px system-ui, sans-serif";
    const pillWidth = Math.min(availableWidth, ctx.measureText(cta).width + 2 * padding + 40);
    ctx.fillStyle = design.accent;
    ctx.beginPath();
    ctx.roundRect(left, y - 34, pillWidth, 68, 34);
    ctx.fill();
    ctx.fillStyle = "#12161c";
    ctx.fillText("↓", left + padding, y);
    ctx.fillText(cta, left + padding + 40, y, pillWidth - 2 * padding - 40);
  }

  if (guides) {
    const { avatar } = X_BANNER_SAFE_ZONES[guides];
    const { crop } = X_BANNER_SAFE_ZONES.mobile;
    ctx.fillStyle = "rgba(255, 194, 86, 0.25)";
    ctx.fillRect(0, 0, width, crop);
    ctx.fillRect(0, height - crop, width, crop);
    ctx.strokeStyle = "#ffe1a3";
    ctx.lineWidth = 5;
    ctx.setLineDash([16, 10]);
    ctx.beginPath();
    ctx.moveTo(0, crop);
    ctx.lineTo(width, crop);
    ctx.moveTo(0, height - crop);
    ctx.lineTo(width, height - crop);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(avatar.x, avatar.y, avatar.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

export function encodeXBanner(canvas: HTMLCanvasElement, format: XBannerFormat = "image/png") {
  return new Promise<Blob>((resolve, reject) => {
    if (canvas.width !== X_BANNER_WIDTH || canvas.height !== X_BANNER_HEIGHT) {
      reject(new Error("The header must be 1500 × 500 pixels."));
      return;
    }
    canvas.toBlob((blob) => {
      if (blob?.type === format && blob.size > 0) resolve(blob);
      else reject(new Error("This browser could not export the header."));
    }, format, format === "image/jpeg" ? 0.92 : undefined);
  });
}
