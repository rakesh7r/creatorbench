export const STORY_WIDTH = 1080;
export const STORY_HEIGHT = 1920;
export interface Rect { x: number; y: number; width: number; height: number }
export const STORY_ZONES = {
  top: { x: 0, y: 0, width: 1080, height: 250 },
  bottom: { x: 0, y: 1600, width: 1080, height: 320 },
  left: { x: 0, y: 250, width: 60, height: 1350 },
  right: { x: 1020, y: 250, width: 60, height: 1350 },
  safe: { x: 60, y: 250, width: 960, height: 1350 },
  // A conservative placement recommendation within the content-safe area.
  sticker: { x: 180, y: 1050, width: 720, height: 400 },
} as const;
export const HIGHLIGHT_CIRCLE = { cx: 540, cy: 960, radius: 310, diameter: 620 } as const;
export const HIGHLIGHT_BOUNDS: Rect = { x: 230, y: 650, width: 620, height: 620 };

export function containsRect(outer: Rect, inner: Rect): boolean {
  return [inner.x, inner.y, inner.width, inner.height].every(Number.isFinite)
    && inner.width > 0 && inner.height > 0 && inner.x >= outer.x && inner.y >= outer.y
    && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height;
}

export function stickerRect(x: number, y: number): Rect {
  if (![x, y].every(Number.isFinite)) throw new Error("Sticker position must be finite.");
  return { x: Math.min(660, Math.max(0, x)), y: Math.min(1790, Math.max(0, y)), width: 420, height: 130 };
}

export function storyImageRect(width: number, height: number, framed = false): Rect {
  if (![width, height].every((n) => Number.isFinite(n) && n > 0)) throw new Error("Invalid image dimensions.");
  const target = framed ? STORY_ZONES.safe : { x: 0, y: 0, width: STORY_WIDTH, height: STORY_HEIGHT };
  const scale = framed ? Math.min(target.width / width, target.height / height) : Math.max(target.width / width, target.height / height);
  return { x: target.x + (target.width - width * scale) / 2, y: target.y + (target.height - height * scale) / 2, width: width * scale, height: height * scale };
}

export const HIGHLIGHT_PALETTES = [
  { name: "Oat & ink", background: "#f3eadb", secondary: "#d8b78e", foreground: "#302b25" },
  { name: "Forest", background: "#183e35", secondary: "#476c52", foreground: "#f5edcf" },
  { name: "Berry", background: "#55284d", secondary: "#a35c84", foreground: "#fff0e5" },
  { name: "Cobalt", background: "#183da1", secondary: "#5378cf", foreground: "#ffffff" },
  { name: "Terracotta", background: "#f2d6bd", secondary: "#d69a7b", foreground: "#542d25" },
] as const;
export const HIGHLIGHT_PRESETS = [
  { label: "About", emoji: "👋", path: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 22v-2a8 8 0 0 1 16 0v2" },
  { label: "Reviews", emoji: "⭐", path: "m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z" },
  { label: "FAQ", emoji: "💬", path: "M4 4h16v13H9l-5 5ZM9 8a3 3 0 0 1 6 0c0 2-3 2-3 4m0 2v1" },
  { label: "Shop", emoji: "🛍️", path: "M4 7h16l1 15H3ZM8 8V6a4 4 0 0 1 8 0v2" },
  { label: "BTS", emoji: "🎬", path: "M3 6h18v15H3ZM3 6l3-4m3 4 3-4m3 4 3-4M3 11h18m-11 3 5 2-5 2Z" },
  { label: "Links", emoji: "🔗", path: "m10 14 4-4m-6 7-1 1a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0m0 0 1-1a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0" },
  { label: "Travel", emoji: "✈️", path: "m2 10 8 2 4 10 2-1-1-9 6-6c3-3 0-6-3-3l-6 6-9-1Z" },
  { label: "Tips", emoji: "💡", path: "M9 19h6m-6 3h6M8 16c0-3-3-3-3-7a7 7 0 0 1 14 0c0 4-3 4-3 7Z" },
  { label: "Work", emoji: "💼", path: "M3 7h18v14H3ZM8 7V3h8v4M3 12l9 3 9-3m-9 1v4" },
  { label: "Contact", emoji: "✉️", path: "M2 4h20v16H2ZM2 4l10 9L22 4" },
] as const;
export type HighlightStyle = "solid" | "gradient" | "ring";
export type HighlightSymbol = "icon" | "monogram" | "emoji";
export interface HighlightCover { label: string; symbol: string; preset: number }
export interface HighlightTheme { palette: number; style: HighlightStyle; symbol: HighlightSymbol }
export const DEFAULT_HIGHLIGHT_THEME: HighlightTheme = { palette: 0, style: "ring", symbol: "icon" };

export function createHighlightPack(labels: readonly string[], symbol: HighlightSymbol = "icon"): HighlightCover[] {
  if (labels.length < 4 || labels.length > 10) throw new Error("Choose 4–10 covers.");
  return labels.map((input, index) => {
    const label = input.trim().slice(0, 32);
    if (!label) throw new Error("Every cover needs a label.");
    const matching = HIGHLIGHT_PRESETS.findIndex((preset) => preset.label.toLowerCase() === label.toLowerCase());
    const preset = matching < 0 ? index : matching;
    return { label, preset, symbol: symbol === "emoji" ? HIGHLIGHT_PRESETS[preset].emoji : Array.from(label).slice(0, 2).join("").toUpperCase() };
  });
}

function escapeXml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[char]!);
}

export function highlightCoverSvg(cover: HighlightCover, theme: HighlightTheme, cropped = false): string {
  const palette = HIGHLIGHT_PALETTES[theme.palette];
  const preset = HIGHLIGHT_PRESETS[cover.preset];
  if (!palette || !preset || !["solid", "gradient", "ring"].includes(theme.style) || !["icon", "emoji", "monogram"].includes(theme.symbol)) throw new Error("Invalid cover theme or preset.");
  const artwork = theme.symbol === "icon"
    ? `<g transform="translate(410 830) scale(10.833333)" fill="none" stroke="${palette.foreground}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="${preset.path}"/></g>`
    : `<text x="540" y="960" dy=".35em" text-anchor="middle" font-family="Arial, sans-serif" font-weight="600" font-size="${theme.symbol === "emoji" ? 220 : 170}" fill="${palette.foreground}">${escapeXml(Array.from(cover.symbol).slice(0, theme.symbol === "emoji" ? 20 : 3).join(""))}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${cropped ? 620 : 1080}" height="${cropped ? 620 : 1920}" viewBox="${cropped ? "230 650 620 620" : "0 0 1080 1920"}"><defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="${palette.background}"/><stop offset="1" stop-color="${palette.secondary}"/></linearGradient></defs><rect width="1080" height="1920" fill="${theme.style === "gradient" ? "url(#bg)" : palette.background}"/>${theme.style === "ring" ? `<circle cx="540" cy="960" r="280" fill="none" stroke="${palette.foreground}" stroke-width="8"/>` : ""}${artwork}</svg>`;
}

export function highlightFilenames(covers: readonly HighlightCover[]): string[] {
  return covers.map(({ label }, index) => `${String(index + 1).padStart(2, "0")}-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "highlight"}.png`);
}

// Inject rendering and archiving so the pack logic stays independent of browser APIs.
export async function createHighlightZip(
  covers: readonly HighlightCover[], theme: HighlightTheme,
  render: (svg: string) => Promise<Blob>,
  archive: (entries: { filename: string; blob: Blob }[]) => Promise<Blob>,
): Promise<Blob> {
  if (covers.length < 4 || covers.length > 10) throw new Error("Choose 4–10 covers.");
  const filenames = highlightFilenames(covers);
  const entries = [];
  for (const [index, cover] of covers.entries()) {
    entries.push({ filename: filenames[index], blob: await render(highlightCoverSvg(cover, theme)) });
  }
  return archive(entries);
}
