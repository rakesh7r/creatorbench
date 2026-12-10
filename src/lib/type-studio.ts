export const FONT_ROLES = ["display", "body", "mono"] as const;
type FontRole = (typeof FONT_ROLES)[number];

const MONO = 'ui-monospace, Menlo, Consolas, monospace';
const SYSTEM = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export const FONT_PAIRINGS = [
  ["Editorial Magazine", '"Playfair Display", Georgia, serif', '"Source Sans 3", Arial, sans-serif', '"IBM Plex Mono", "Courier New", monospace'],
  ["Tech Founder", '"Space Grotesk", "Trebuchet MS", sans-serif', `"Inter", ${SYSTEM}`, `"JetBrains Mono", ${MONO}`],
  ["Warm Newsletter", '"Lora", "Palatino Linotype", Palatino, serif', '"Nunito", Verdana, sans-serif', '"DM Mono", "Courier New", monospace'],
  ["Neo-Swiss Minimal", '"Helvetica Neue", Helvetica, Arial, sans-serif', '"Arial", sans-serif', `"Roboto Mono", ${MONO}`],
  ["Bold YouTube", '"Anton", Impact, "Arial Black", sans-serif', '"Barlow", "Trebuchet MS", sans-serif', `"Space Mono", ${MONO}`],
  ["Classic Book", '"EB Garamond", Garamond, "Times New Roman", serif', '"Libre Baskerville", Baskerville, Georgia, serif', '"Courier Prime", "Courier New", monospace'],
  ["Independent Portfolio", '"Bodoni Moda", Didot, "Times New Roman", serif', '"Manrope", "Century Gothic", sans-serif', `"Inconsolata", ${MONO}`],
  ["Outdoor Journal", '"Roboto Slab", Rockwell, Georgia, serif', '"Work Sans", Tahoma, sans-serif', `"Fira Mono", ${MONO}`],
  ["Product Handbook", '"IBM Plex Sans", "Segoe UI", sans-serif', SYSTEM, `"IBM Plex Mono", ${MONO}`],
].map(([name, display, body, mono]) => ({ name, fonts: { display, body, mono } }));

export const SCALE_RATIOS = [
  { value: 1.125, label: "Major Second" },
  { value: 1.2, label: "Minor Third" },
  { value: 1.25, label: "Major Third" },
  { value: 1.333, label: "Perfect Fourth" },
  { value: 1.414, label: "Augmented Fourth" },
  { value: 1.5, label: "Perfect Fifth" },
];

const TOKEN_DEFINITIONS = [
  { id: "display", label: "Display", role: "display", step: 4 },
  { id: "h1", label: "H1", role: "display", step: 3 },
  { id: "h2", label: "H2", role: "display", step: 2 },
  { id: "h3", label: "H3", role: "display", step: 1 },
  { id: "body", label: "Body", role: "body", step: 0 },
  { id: "caption", label: "Caption", role: "body", step: -1 },
  { id: "mono", label: "Mono", role: "mono", step: 0 },
] as const;

interface FontSettings {
  weight: number;
  tracking: number;
  leading: number;
}

export type TypeSettings = Record<FontRole, FontSettings>;
type FontStacks = Record<FontRole, string>;
type TokenId = (typeof TOKEN_DEFINITIONS)[number]["id"];

export const DEFAULT_TYPE_SETTINGS: TypeSettings = {
  display: { weight: 700, tracking: -0.025, leading: 1.1 },
  body: { weight: 400, tracking: 0, leading: 1.55 },
  mono: { weight: 400, tracking: 0.02, leading: 1.4 },
};

export const SPECIMENS = [
  {
    id: "article", name: "Article Hero", titleToken: "h1", detailToken: "body",
    title: "The art of paying attention",
    detail: "A field guide to finding good ideas in ordinary places.",
  },
  {
    id: "card", name: "UI Card", titleToken: "h3", detailToken: "body",
    title: "Your reading list",
    detail: "Save the stories you want to come back to.",
  },
  {
    id: "thumbnail", name: "Thumbnail Headline", titleToken: "display",
    title: "Make it worth watching",
    detailToken: null, detail: "",
  },
  {
    id: "quote", name: "Pull Quote", titleToken: "h2", detailToken: "caption",
    title: "Good work starts with a better question.",
    detail: "From the studio notebook",
  },
] as const;

export type SpecimenId = (typeof SPECIMENS)[number]["id"];
export type SpecimenCopy = Record<SpecimenId, { title: string; detail: string }>;

export interface SpecimenColors {
  foreground: string;
  background: string;
}

export function makeTypeScale(base: number, ratio: number) {
  const tokens = TOKEN_DEFINITIONS.map((token) => {
    const px = Number((base * ratio ** token.step).toFixed(2));
    return { ...token, px, rem: Number((px / 16).toFixed(5)) };
  });
  return Object.fromEntries(tokens.map((token) => [token.id, token])) as Record<TokenId, (typeof tokens)[number]>;
}

type TypeScale = ReturnType<typeof makeTypeScale>;

export function typeStudioStyles(fonts: FontStacks, settings: TypeSettings, scale: TypeScale) {
  return Object.fromEntries(Object.values(scale).map(({ id, role, px }) => [
    id,
    {
      fontFamily: fonts[role],
      fontSize: px,
      fontWeight: settings[role].weight,
      letterSpacing: `${settings[role].tracking}em`,
      lineHeight: settings[role].leading,
    },
  ])) as Record<TokenId, {
    fontFamily: string; fontSize: number; fontWeight: number; letterSpacing: string; lineHeight: number;
  }>;
}

export function formatTypeStudioTokens(
  format: "css" | "tailwind",
  fonts: FontStacks,
  settings: TypeSettings,
  scale: TypeScale,
  colors: SpecimenColors,
) {
  const tailwind = format === "tailwind";
  const vars = FONT_ROLES.map((role) => `  --font-brand-${role}: ${fonts[role]};`);
  vars.push(`  --color-brand-ink: ${colors.foreground};`, `  --color-brand-paper: ${colors.background};`);
  for (const { id, role, rem } of Object.values(scale)) {
    const { weight, tracking, leading } = settings[role];
    const property = `--text-brand-${id}`;
    vars.push(
      `  ${property}: ${rem}rem;`,
      `  ${property}--line-height: ${leading};`,
      `  ${property}--letter-spacing: ${tracking}em;`,
      `  ${property}--font-weight: ${weight};`,
    );
  }
  return [tailwind ? "@theme {" : ":root {", ...vars, "}", ""].join("\n");
}

type TypeStyle = ReturnType<typeof typeStudioStyles>[TokenId];

function wrapText(measure: (text: string) => number, copy: string, width: number) {
  const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  return copy.split("\n").flatMap((paragraph) => {
    const lines: string[] = [];
    let line = "";
    for (const word of paragraph.trim().split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (measure(next) <= width) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const { segment } of segmenter.segment(word)) {
        if (line && measure(line + segment) > width) {
          lines.push(line);
          line = "";
        }
        line += segment;
      }
    }
    lines.push(line);
    return lines;
  });
}

const SHEET_SCALE = 3;
const SHEET_WIDTH = 850;
const SHEET_HEIGHT = 1100;
export const TYPE_SHEET_DIMENSIONS = { width: SHEET_WIDTH * SHEET_SCALE, height: SHEET_HEIGHT * SHEET_SCALE };

export function renderTypeSheet(
  canvas: HTMLCanvasElement,
  studio: {
    name: string;
    fonts: FontStacks;
    settings: TypeSettings;
    scale: TypeScale;
    colors: SpecimenColors;
    copy: SpecimenCopy;
    contrast: string;
  },
) {
  canvas.width = TYPE_SHEET_DIMENSIONS.width;
  canvas.height = TYPE_SHEET_DIMENSIONS.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D is unavailable.");
  const ctx = context;

  const { name, fonts, settings, scale, colors, copy, contrast } = studio;
  const styles = typeStudioStyles(fonts, settings, scale);
  const ink = "#231a15";
  const muted = "#664e41";
  ctx.scale(SHEET_SCALE, SHEET_SCALE);
  ctx.fillStyle = "#fffbf5";
  ctx.fillRect(0, 0, SHEET_WIDTH, SHEET_HEIGHT);
  ctx.textBaseline = "middle";

  function label(text: string, x: number, y: number, color = muted, size = 13) {
    ctx.fillStyle = color;
    ctx.font = `500 ${size}px ${SYSTEM}`;
    ctx.letterSpacing = "0px";
    ctx.fillText(text, x, y);
  }

  function rule(y: number) {
    ctx.fillStyle = "#dccbbe";
    ctx.fillRect(54, y, 742, 1);
  }

  function layout(text: string, style: TypeStyle, width: number, factor: number) {
    const size = style.fontSize * factor;
    const font = `${style.fontWeight} ${size}px ${style.fontFamily}`;
    const tracking = `${Number.parseFloat(style.letterSpacing) * size}px`;
    ctx.font = font;
    ctx.letterSpacing = tracking;
    const lines = text.trim() ? wrapText((line) => ctx.measureText(line).width, text, width) : [];
    const lineHeight = size * style.lineHeight;
    return { lines, font, tracking, lineHeight, height: lines.length * lineHeight };
  }

  function draw(block: ReturnType<typeof layout>, x: number, y: number, color: string) {
    ctx.font = block.font;
    ctx.letterSpacing = block.tracking;
    ctx.fillStyle = color;
    block.lines.forEach((line, index) => ctx.fillText(line, x, y + (index + 0.5) * block.lineHeight));
  }

  label("BRAND TYPOGRAPHY / SPECIMEN SHEET", 54, 60);
  draw(layout(name, { ...styles.h1, fontSize: 48, lineHeight: 1 }, 742, 1), 54, 83, ink);
  label(`Base ${scale.body.px}px   /   WCAG ${contrast}   /   Installed fonts from each stack`, 54, 156);
  rule(180);

  FONT_ROLES.forEach((role, index) => {
    const x = 54 + index * 250;
    const primary = fonts[role].split(",")[0].replaceAll('"', "");
    const { weight, tracking, leading } = settings[role];
    label(role.toUpperCase(), x, 208);
    draw(layout("Aa 012", { ...styles[role], fontSize: 30, lineHeight: 1.2 }, 230, 1), x, 224, ink);
    label(primary, x, 276, ink, 14);
    label(`${weight} weight / ${tracking}em / ${leading} line height`, x, 298, muted, 11);
  });

  rule(320);
  const rowHeights = [80, 58, 46, 38, 33, 33, 33];
  let y = 333;
  Object.values(scale).forEach(({ id, label: name, px, rem }, index) => {
    const height = rowHeights[index];
    label(name, 54, y + height / 2, ink, 14);
    const sample = layout(id === "mono" ? "Aa 0123456789" : "Aa Bb Cc", styles[id], 430, Math.min(1, height / styles[id].lineHeight / px));
    draw(sample, 164, y + (height - sample.height) / 2, ink);
    label(`${px}px / ${rem}rem`, 645, y + height / 2);
    y += height;
  });
  rule(y + 6);

  const cardWidth = 363;
  const cardHeight = 156;
  SPECIMENS.forEach((specimen, index) => {
    const x = 54 + (index % 2) * 379;
    const y = 708 + Math.floor(index / 2) * 172;
    const { title, detail } = copy[specimen.id];
    ctx.fillStyle = colors.background;
    ctx.fillRect(x, y, cardWidth, cardHeight);
    label(specimen.name.toUpperCase(), x + 16, y + 19, colors.foreground, 11);

    let factor = 1;
    let heading = layout(title, styles[specimen.titleToken], 327, factor);
    let body = specimen.detailToken ? layout(detail, styles[specimen.detailToken], 327, factor) : null;
    while (heading.height + (body?.height ?? 0) > 96) {
      factor *= 0.8;
      heading = layout(title, styles[specimen.titleToken], 327, factor);
      body = specimen.detailToken ? layout(detail, styles[specimen.detailToken], 327, factor) : null;
    }
    draw(heading, x + 16, y + 37, colors.foreground);
    if (body) draw(body, x + 16, y + 43 + heading.height, colors.foreground);
  });
}

export async function typeSheetPng(studio: Parameters<typeof renderTypeSheet>[1]) {
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  renderTypeSheet(canvas, studio);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("PNG encoding failed."));
    }, "image/png");
  });
}
