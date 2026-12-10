// Pure, dependency-free batch generator for YouTube playlist / series covers (1280×720).
// Kept free of relative imports so Node's type stripping can load it in tests.

export const COVER_WIDTH = 1280;
export const COVER_HEIGHT = 720;
export const MIN_COVERS = 2;
export const MAX_COVERS = 12;

/** YouTube draws a translucent playlist bar (video count + icon) over the right ~36% of a playlist thumbnail. */
export const PLAYLIST_BAR_RATIO = 0.36;
export const SAFE_PADDING = 64;

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function playlistSafeZones(width = COVER_WIDTH, height = COVER_HEIGHT) {
  const barWidth = Math.round(width * PLAYLIST_BAR_RATIO);
  const bar: Rect = { x: width - barWidth, y: 0, width: barWidth, height };
  const clear: Rect = { x: 0, y: 0, width: width - barWidth, height };
  const pad = Math.round((SAFE_PADDING * width) / COVER_WIDTH);
  const text: Rect = { x: pad, y: pad, width: clear.width - pad * 2, height: height - pad * 2 };
  return { bar, clear, text };
}

export const SERIES_FONTS = {
  sans: "Inter, system-ui, sans-serif",
  serif: "Georgia, 'Times New Roman', serif",
  mono: "ui-monospace, monospace",
} as const;

export interface SeriesTheme {
  id: string;
  label: string;
  background: [string, string];
  ink: string;
  muted: string;
  accent: string;
  font: string;
}

export const SERIES_THEMES: readonly SeriesTheme[] = [
  { id: "studio-noir", label: "Studio Noir", background: ["#14181F", "#384354"], ink: "#FFFFFF", muted: "#C9D1DE", accent: "#F5C451", font: "Inter, system-ui, sans-serif" },
  { id: "copper-dusk", label: "Copper Dusk", background: ["#2B1B15", "#DF8457"], ink: "#FFF7F0", muted: "#F3D2BD", accent: "#FFE08A", font: "Georgia, 'Times New Roman', serif" },
  { id: "olive-lab", label: "Olive Lab", background: ["#1F261C", "#5E6E4E"], ink: "#F4F7EE", muted: "#CBD5BC", accent: "#B6E36B", font: "'Trebuchet MS', system-ui, sans-serif" },
  { id: "sandstone", label: "Sandstone", background: ["#F2E8DA", "#D1B9A2"], ink: "#221A14", muted: "#5B4A3D", accent: "#B85B38", font: "Inter, system-ui, sans-serif" },
  { id: "electric", label: "Electric", background: ["#1B0F3B", "#3B2BD9"], ink: "#FFFFFF", muted: "#D6D1FF", accent: "#4CF2C8", font: "'Arial Black', Impact, sans-serif" },
];

export interface CoverItem {
  id: number;
  title: string;
  subtitle: string;
  /** Videos in this playlist / episode number, rendered as a badge. 0 hides it. */
  count: number;
  accent?: string;
}

export interface BrandTemplate {
  themeId: string;
  seriesName: string;
  badgeLabel: "Episode" | "Part" | "Videos" | "Season";
  showNumber: boolean;
  accent?: string;
  font?: keyof typeof SERIES_FONTS;
}

export const DEFAULT_TEMPLATE: BrandTemplate = { themeId: SERIES_THEMES[0].id, seriesName: "Build in Public", badgeLabel: "Episode", showNumber: true };

export function themeById(id: string): SeriesTheme {
  return SERIES_THEMES.find((theme) => theme.id === id) ?? SERIES_THEMES[0];
}

export function clampCoverCount(count: number) {
  return Math.min(MAX_COVERS, Math.max(MIN_COVERS, Math.round(count) || MIN_COVERS));
}

export function createCoverItems(titles: readonly string[]): CoverItem[] {
  return titles.slice(0, MAX_COVERS).map((title, index) => ({ id: index + 1, title, subtitle: "", count: index + 1 }));
}

export function resizeCoverItems(items: readonly CoverItem[], count: number): CoverItem[] {
  const target = clampCoverCount(count);
  const next = items.slice(0, target);
  let id = items.reduce((max, item) => Math.max(max, item.id), 0);
  while (next.length < target) next.push({ id: ++id, title: `Episode ${next.length + 1}`, subtitle: "", count: next.length + 1 });
  return next;
}

/** 1-based display number for item `index`, zero-padded to the batch size. */
export function coverNumber(index: number, total: number) {
  return String(index + 1).padStart(Math.max(2, String(total).length), "0");
}

export function sanitizeFilename(value: string, fallback = "cover") {
  const slug = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return slug || fallback;
}

export function coverFilenames(items: readonly CoverItem[], seriesName = "") {
  const prefix = seriesName.trim() ? `${sanitizeFilename(seriesName, "series")}-` : "";
  return items.map((item, index) => `${coverNumber(index, items.length)}-${prefix}${sanitizeFilename(item.title, `cover-${index + 1}`)}.png`);
}

export function badgeText(item: CoverItem, template: BrandTemplate) {
  if (!item.count) return "";
  return template.badgeLabel === "Videos"
    ? `${item.count} ${item.count === 1 ? "Video" : "Videos"}`
    : `${template.badgeLabel} ${item.count}`;
}

export interface RenderAssets {
  backdrop?: HTMLImageElement;
  logo?: HTMLImageElement;
}

function wrapText(ctx: CanvasRenderingContext2D, value: string, width: number) {
  const [first, ...words] = value.trim().split(/\s+/);
  const lines = [first];
  for (const word of words) {
    const last = lines.length - 1;
    const candidate = `${lines[last]} ${word}`;
    if (ctx.measureText(candidate).width <= width) lines[last] = candidate;
    else lines.push(word);
  }
  return lines;
}

function drawTextBlock(
  ctx: CanvasRenderingContext2D, value: string, x: number, y: number, width: number,
  font: string, weight: number, size: number, maxLines: number,
) {
  let lines: string[];
  do {
    ctx.font = `${weight} ${size}px ${font}`;
    lines = wrapText(ctx, value, width);
    if (lines.length <= maxLines || size <= 26) break;
    size -= 4;
  } while (true);
  const visible = lines.slice(0, maxLines - 1).concat(lines.slice(maxLines - 1).join(" "));
  const lineHeight = Math.ceil(size * 1.1);
  visible.forEach((line, index) => ctx.fillText(line, x, y + index * lineHeight, width));
  return y + visible.length * lineHeight;
}

export function renderPlaylistCover(
  ctx: CanvasRenderingContext2D,
  item: CoverItem,
  index: number,
  total: number,
  template: BrandTemplate,
  assets: RenderAssets = {},
) {
  const W = COVER_WIDTH;
  const H = COVER_HEIGHT;
  const theme = themeById(template.themeId);
  const accent = item.accent ?? template.accent ?? theme.accent;
  const font = template.font ? SERIES_FONTS[template.font] : theme.font;
  const { bar, text } = playlistSafeZones();

  ctx.save();
  ctx.clearRect(0, 0, W, H);
  const gradient = ctx.createLinearGradient(0, 0, W, H);
  gradient.addColorStop(0, theme.background[0]);
  gradient.addColorStop(1, theme.background[1]);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, W, H);

  if (assets.backdrop) {
    const image = assets.backdrop;
    const scale = Math.max(W / image.naturalWidth, H / image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    ctx.imageSmoothingQuality = "high";
    ctx.globalAlpha = 0.55;
    ctx.drawImage(image, (W - width) / 2, (H - height) / 2, width, height);
    ctx.globalAlpha = 1;
    const shade = ctx.createLinearGradient(0, 0, bar.x, 0);
    shade.addColorStop(0, `${theme.background[0]}EE`);
    shade.addColorStop(1, `${theme.background[0]}66`);
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, H);
  }

  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 14, H);

  ctx.textBaseline = "middle";
  if (template.showNumber) {
    ctx.textAlign = "center";
    ctx.font = `900 240px ${font}`;
    ctx.fillStyle = `${theme.ink}24`;
    ctx.fillText(coverNumber(index, total), bar.x + bar.width / 2, H / 2, bar.width - 56);
  }

  ctx.textAlign = "left";
  let y = text.y;
  if (assets.logo) {
    const { naturalWidth, naturalHeight } = assets.logo;
    const scale = Math.min(88 / naturalHeight, 300 / naturalWidth);
    ctx.drawImage(assets.logo, text.x, y, naturalWidth * scale, naturalHeight * scale);
    y += naturalHeight * scale + 24;
  }

  ctx.textBaseline = "top";
  if (template.seriesName.trim()) {
    ctx.font = `700 30px ${font}`;
    ctx.fillStyle = theme.ink;
    ctx.fillText(template.seriesName.trim().toUpperCase(), text.x, y, text.width);
    y += 50;
  }

  ctx.fillStyle = theme.ink;
  y = drawTextBlock(ctx, item.title.trim() || "Untitled", text.x, y, text.width, font, 800, 76, 3);

  if (item.subtitle.trim()) {
    ctx.fillStyle = theme.muted;
    drawTextBlock(ctx, item.subtitle, text.x, y + 12, text.width, font, 500, 34, 2);
  }

  const badge = badgeText(item, template);
  if (badge) {
    const badgeY = text.y + text.height - 56;
    ctx.font = `800 28px ${font}`;
    ctx.fillStyle = theme.ink;
    ctx.beginPath();
    ctx.roundRect(text.x, badgeY, Math.min(text.width, ctx.measureText(badge).width + 56), 56, 28);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.fillRect(text.x + 18, badgeY + 22, 12, 12);
    ctx.fillStyle = theme.background[0];
    ctx.textBaseline = "middle";
    ctx.fillText(badge, text.x + 40, badgeY + 28, text.width - 56);
  }

  ctx.restore();
}

export function drawPlaylistGuide(ctx: CanvasRenderingContext2D, videoCount?: number) {
  const { bar } = playlistSafeZones();
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.62)";
  ctx.fillRect(bar.x, bar.y, bar.width, bar.height);
  ctx.strokeStyle = "rgba(255,90,90,0.9)";
  ctx.setLineDash([14, 10]);
  ctx.lineWidth = 3;
  ctx.strokeRect(bar.x + 1.5, 1.5, bar.width - 3, bar.height - 3);
  ctx.setLineDash([]);
  const cx = bar.x + bar.width / 2;
  ctx.fillStyle = "#FFFFFF";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 64px Inter, system-ui, sans-serif";
  ctx.fillText(videoCount ? String(videoCount) : "Video count", cx, COVER_HEIGHT / 2 - 30, bar.width - 48);
  // Playlist glyph: three lines + play triangle.
  ctx.fillRect(cx - 44, COVER_HEIGHT / 2 + 30, 60, 6);
  ctx.fillRect(cx - 44, COVER_HEIGHT / 2 + 46, 60, 6);
  ctx.fillRect(cx - 44, COVER_HEIGHT / 2 + 62, 40, 6);
  ctx.beginPath();
  ctx.moveTo(cx + 22, COVER_HEIGHT / 2 + 44);
  ctx.lineTo(cx + 46, COVER_HEIGHT / 2 + 57);
  ctx.lineTo(cx + 22, COVER_HEIGHT / 2 + 70);
  ctx.fill();
  ctx.font = "600 22px Inter, system-ui, sans-serif";
  ctx.fillText("YouTube playlist bar", cx, COVER_HEIGHT - 48);
  ctx.restore();
}

export type CoverArchiver = (entries: { filename: string; blob: Blob }[]) => Promise<Blob>;

export async function buildCoverZip(
  items: readonly CoverItem[],
  template: BrandTemplate,
  render: (item: CoverItem, index: number) => Promise<Blob>,
  archive: CoverArchiver,
): Promise<Blob> {
  if (items.length < MIN_COVERS || items.length > MAX_COVERS) throw new Error(`Choose ${MIN_COVERS}–${MAX_COVERS} covers.`);
  const filenames = coverFilenames(items, template.seriesName);
  const entries: { filename: string; blob: Blob }[] = [];
  for (const [index, item] of items.entries()) entries.push({ filename: filenames[index], blob: await render(item, index) });
  return archive(entries);
}
