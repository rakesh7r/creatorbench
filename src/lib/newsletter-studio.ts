export const EMAIL_WIDTHS = [560, 600, 640] as const;
export type EmailWidth = (typeof EMAIL_WIDTHS)[number];

export const FONT_OPTIONS = {
  sans: {
    label: "Sans",
    stack: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  },
  serif: {
    label: "Serif",
    stack: "Georgia, 'Iowan Old Style', 'Palatino Linotype', Palatino, 'Times New Roman', serif",
  },
  mono: {
    label: "Mono",
    stack: "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace",
  },
} as const;

export type NewsletterFont = keyof typeof FONT_OPTIONS;

export const ACCENT_SWATCHES = ["#c9683b", "#df8457", "#1f4b3a", "#1d4e89", "#6b3fa0", "#1c1714"] as const;

export const INBOX_PREHEADER_LIMIT = 90;
export const INBOX_SUBJECT_LIMIT = 60;
export const GMAIL_CLIP_BYTES = 102 * 1024;
export const GMAIL_CLIP_WARN_BYTES = 80 * 1024;

const PAGE = "#f4efe9";
const CARD = "#fffdfb";
const INK = "#241e1a";
const BODY = "#3d342e";
const MUTED = "#6f645b";
const LINE = "#e6dcd2";
const CALLOUT = "#f8f1e9";
const CODE_BG = "#f3ebe3";
const SPONSOR_BG = "#fbf7f2";
const TABLE = `role="presentation" cellpadding="0" cellspacing="0" border="0"`;

const SPAM_PHRASES = [
  "$$$",
  "100% free",
  "act now",
  "apply now",
  "as seen on",
  "buy now",
  "call now",
  "cash bonus",
  "click below",
  "click here",
  "congratulations",
  "dear friend",
  "double your income",
  "earn extra cash",
  "extra cash",
  "free gift",
  "free money",
  "guarantee",
  "incredible deal",
  "limited time",
  "make money",
  "million dollars",
  "no credit check",
  "no obligation",
  "once in a lifetime",
  "order now",
  "pure profit",
  "risk free",
  "risk-free",
  "special promotion",
  "this is not spam",
  "this isn't spam",
  "urgent",
  "weight loss",
  "winner",
  "work from home",
  "you have been selected",
];

export type BlockType = "hero" | "markdown" | "callout" | "sponsor" | "cta" | "divider" | "footer";

export interface HeroBlock {
  id: string;
  type: "hero";
  kicker: string;
  headline: string;
  subhead: string;
  imageUrl: string;
  imageAlt: string;
}

export interface MarkdownBlock {
  id: string;
  type: "markdown";
  markdown: string;
}

export interface CalloutBlock {
  id: string;
  type: "callout";
  quote: string;
  attribution: string;
}

export interface SponsorBlock {
  id: string;
  type: "sponsor";
  label: string;
  name: string;
  copy: string;
  ctaLabel: string;
  ctaUrl: string;
  imageUrl: string;
}

export interface CtaBlock {
  id: string;
  type: "cta";
  label: string;
  url: string;
}

export interface DividerBlock {
  id: string;
  type: "divider";
}

export interface FooterBlock {
  id: string;
  type: "footer";
  signoff: string;
  address: string;
  unsubscribeLabel: string;
  unsubscribeUrl: string;
}

export type NewsletterBlock =
  | HeroBlock
  | MarkdownBlock
  | CalloutBlock
  | SponsorBlock
  | CtaBlock
  | DividerBlock
  | FooterBlock;

export interface NewsletterMeta {
  publication: string;
  senderEmail: string;
  subject: string;
  preheader: string;
}

export interface NewsletterTheme {
  accent: string;
  font: NewsletterFont;
  width: EmailWidth;
}

export interface NewsletterDocument {
  meta: NewsletterMeta;
  theme: NewsletterTheme;
  blocks: NewsletterBlock[];
}

export interface NewsletterTemplate {
  id: "weekly-digest" | "product-launch" | "curated-links" | "sponsor-spotlight";
  label: string;
  description: string;
  create: () => NewsletterDocument;
}

export const BLOCK_CATALOG: { type: BlockType; label: string }[] = [
  { type: "hero", label: "Hero Header" },
  { type: "markdown", label: "Markdown Body" },
  { type: "callout", label: "Callout / Quote Box" },
  { type: "sponsor", label: "Sponsor Ad Slot" },
  { type: "cta", label: "CTA Button" },
  { type: "divider", label: "Divider" },
  { type: "footer", label: "Footer" },
];

export type CheckStatus = "pass" | "warn" | "fail";

export interface DeliverabilityCheck {
  id: string;
  status: CheckStatus;
  label: string;
  detail: string;
}

export interface DeliverabilityReport {
  checks: DeliverabilityCheck[];
  bytes: number;
  linkCount: number;
  imageCount: number;
  missingAlt: number;
  wordCount: number;
  spamHits: string[];
}

interface InlineNode {
  type: "text" | "strong" | "em" | "code" | "link" | "image";
  text?: string;
  href?: string;
  alt?: string;
  src?: string;
  children?: InlineNode[];
}

interface MdNode {
  type: "heading" | "paragraph" | "quote" | "list" | "image" | "rule";
  level?: 1 | 2 | 3;
  ordered?: boolean;
  children?: InlineNode[];
  lines?: InlineNode[][];
  items?: InlineNode[][];
  alt?: string;
  src?: string;
}

interface Paint {
  font: string;
  accent: string;
  inkOnAccent: string;
  contentWidth: number;
}

export function normalizeHex(input: string): string | null {
  const value = input.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(value)) return null;
  const hex = value.length === 3 ? value.split("").map((channel) => channel + channel).join("") : value;
  return `#${hex.toLowerCase()}`;
}

function hasControlOrSpace(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 32 || code === 127) return true;
  }
  return false;
}

export function safeHref(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || hasControlOrSpace(trimmed)) return "";
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:" && url.protocol !== "mailto:") return "";
    return url.href;
  } catch {
    return "";
  }
}

function safeImageSrc(raw: string): string {
  const href = safeHref(raw);
  if (!href.startsWith("http://") && !href.startsWith("https://")) return "";
  return href;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function channelLuminance(hexPair: string): number {
  const value = parseInt(hexPair, 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

export function inkForAccent(input: string): string {
  return pickInk(normalizeHex(input) ?? "#c9683b");
}

function pickInk(background: string): string {
  const luminance =
    0.2126 * channelLuminance(background.slice(1, 3)) +
    0.7152 * channelLuminance(background.slice(3, 5)) +
    0.0722 * channelLuminance(background.slice(5, 7));
  const onLight = 1.05 / (luminance + 0.05);
  const onDark = (luminance + 0.05) / 0.058;
  return onLight >= onDark ? "#fffaf6" : "#1c1714";
}

function resolveWidth(width: number): EmailWidth {
  return width === 560 || width === 640 ? width : 600;
}

function resolveFont(font: string): string {
  if (font === "serif" || font === "mono" || font === "sans") return FONT_OPTIONS[font].stack;
  return FONT_OPTIONS.sans.stack;
}

function paintFor(theme: NewsletterTheme): Paint {
  const accent = normalizeHex(theme.accent) ?? "#c9683b";
  const width = resolveWidth(theme.width);
  return {
    font: resolveFont(theme.font),
    accent,
    inkOnAccent: pickInk(accent),
    contentWidth: Math.max(200, width - 64),
  };
}

export function blockLabel(type: BlockType): string {
  return BLOCK_CATALOG.find((item) => item.type === type)?.label ?? type;
}

export function createBlock(type: BlockType): NewsletterBlock {
  const id = crypto.randomUUID();
  switch (type) {
    case "hero":
      return {
        id,
        type,
        kicker: "Section",
        headline: "New headline",
        subhead: "",
        imageUrl: "",
        imageAlt: "",
      };
    case "markdown":
      return {
        id,
        type,
        markdown: "Write the section in Markdown.\n\n- A point worth keeping\n- Another point",
      };
    case "callout":
      return { id, type, quote: "A line worth pulling out of the essay.", attribution: "" };
    case "sponsor":
      return {
        id,
        type,
        label: "Sponsored",
        name: "Sponsor name",
        copy: "One or two sentences on why this sponsor belongs in the issue.",
        ctaLabel: "Visit sponsor",
        ctaUrl: "https://example.com",
        imageUrl: "",
      };
    case "cta":
      return { id, type, label: "Continue reading", url: "https://example.com" };
    case "divider":
      return { id, type };
    case "footer":
      return {
        id,
        type,
        signoff: "You are getting this because you subscribed.",
        address: "",
        unsubscribeLabel: "Unsubscribe",
        unsubscribeUrl: "https://example.com/unsubscribe",
      };
    default: {
      const neverType: never = type;
      return neverType;
    }
  }
}

export function updateBlock(
  blocks: NewsletterBlock[],
  id: string,
  patch: Readonly<Record<string, string>>,
): NewsletterBlock[] {
  return blocks.map((block) => {
    if (block.id !== id) return block;
    const next: NewsletterBlock = { ...block };
    const record = next as unknown as Record<string, unknown>;
    for (const [key, value] of Object.entries(patch)) {
      if (key === "id" || key === "type") continue;
      if (!Object.prototype.hasOwnProperty.call(block, key)) continue;
      record[key] = value;
    }
    return next;
  });
}

export function reorderBlocks(blocks: NewsletterBlock[], sourceId: string, targetId: string): NewsletterBlock[] {
  const from = blocks.findIndex((block) => block.id === sourceId);
  const to = blocks.findIndex((block) => block.id === targetId);
  if (from < 0 || to < 0 || from === to) return blocks;
  const next = blocks.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function moveBlock(blocks: NewsletterBlock[], id: string, direction: -1 | 1): NewsletterBlock[] {
  const index = blocks.findIndex((block) => block.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= blocks.length) return blocks;
  return reorderBlocks(blocks, id, blocks[target].id);
}

export function duplicateBlock(blocks: NewsletterBlock[], id: string): NewsletterBlock[] {
  const index = blocks.findIndex((block) => block.id === id);
  if (index < 0) return blocks;
  const copy = { ...blocks[index], id: crypto.randomUUID() };
  const next = blocks.slice();
  next.splice(index + 1, 0, copy);
  return next;
}

export function removeBlock(blocks: NewsletterBlock[], id: string): NewsletterBlock[] {
  return blocks.filter((block) => block.id !== id);
}

function weeklyDigest(): NewsletterDocument {
  return {
    meta: {
      publication: "Field Notes",
      senderEmail: "hello@fieldnotes.example",
      subject: "Field Notes #48: the quiet tools that shipped",
      preheader: "A calmer week, with one launch note, three links, and a sponsor that fits.",
    },
    theme: { accent: "#c9683b", font: "serif", width: 600 },
    blocks: [
      {
        id: "digest-hero",
        type: "hero",
        kicker: "Issue 48",
        headline: "The quiet tools that shipped",
        subhead: "Five things worth opening before the weekend.",
        imageUrl: "",
        imageAlt: "",
      },
      {
        id: "digest-body",
        type: "markdown",
        markdown: [
          "## In the studio",
          "",
          "Export paths got shorter this week. The desk is trying to spend more time on the sentence and less time on the file format.",
          "",
          "## Three links",
          "",
          "- [Why inline CSS still wins](https://example.com/inline-css) for newsletters that have to survive every inbox",
          "- [A pocket guide to type in email](https://example.com/email-type)",
          "- [Stay under the clip](https://example.com/clip-limit) so Gmail shows the whole issue",
        ].join("\n"),
      },
      {
        id: "digest-callout",
        type: "callout",
        quote: "Ship the email you would actually open on a Tuesday morning.",
        attribution: "The Field Notes desk",
      },
      {
        id: "digest-sponsor",
        type: "sponsor",
        label: "Sponsored",
        name: "Northwind Paper",
        copy: "Notebooks for people who still print the paragraph they want to keep.",
        ctaLabel: "Visit Northwind",
        ctaUrl: "https://example.com/northwind",
        imageUrl: "",
      },
      {
        id: "digest-cta",
        type: "cta",
        label: "Read the full issue",
        url: "https://example.com/field-notes/48",
      },
      { id: "digest-rule", type: "divider" },
      {
        id: "digest-footer",
        type: "footer",
        signoff: "You are getting Field Notes because you asked for it.",
        address: "18 Studio Lane, Portland, OR 97214",
        unsubscribeLabel: "Unsubscribe",
        unsubscribeUrl: "https://example.com/unsubscribe",
      },
    ],
  };
}

function productLaunch(): NewsletterDocument {
  return {
    meta: {
      publication: "Northwind",
      senderEmail: "studio@northwind.example",
      subject: "Northwind 2.0 is on your desk",
      preheader: "A quieter editor, faster export, and the same local-first promise.",
    },
    theme: { accent: "#1d4e89", font: "sans", width: 600 },
    blocks: [
      {
        id: "launch-hero",
        type: "hero",
        kicker: "Now shipping",
        headline: "Northwind 2.0",
        subhead: "The writing desk, tightened up.",
        imageUrl: "",
        imageAlt: "",
      },
      {
        id: "launch-body",
        type: "markdown",
        markdown: [
          "## What changed",
          "",
          "- A calmer editor with type you can read late at night",
          "- Export that keeps styles inline and the file small",
          "- Chapters, quotes, and cards that stay on this machine",
          "",
          "## Who it is for",
          "",
          "People who publish every week and do not want another account just to send an email.",
        ].join("\n"),
      },
      {
        id: "launch-callout",
        type: "callout",
        quote: "Same promise as 1.0: the draft never leaves the browser.",
        attribution: "Release notes",
      },
      {
        id: "launch-cta",
        type: "cta",
        label: "See the launch notes",
        url: "https://example.com/northwind-2",
      },
      { id: "launch-rule", type: "divider" },
      {
        id: "launch-footer",
        type: "footer",
        signoff: "You are on the Northwind product list.",
        address: "Northwind Studio, 400 Market Street, San Francisco, CA 94105",
        unsubscribeLabel: "Unsubscribe",
        unsubscribeUrl: "https://example.com/unsubscribe",
      },
    ],
  };
}

function curatedLinks(): NewsletterDocument {
  return {
    meta: {
      publication: "The Reading List",
      senderEmail: "editors@readinglist.example",
      subject: "Six tabs worth keeping this week",
      preheader: "A short stack of essays, one tool, and an interview.",
    },
    theme: { accent: "#1f4b3a", font: "serif", width: 560 },
    blocks: [
      {
        id: "links-hero",
        type: "hero",
        kicker: "Week of December 8",
        headline: "Tabs worth keeping",
        subhead: "Read these, then close the other forty.",
        imageUrl: "",
        imageAlt: "",
      },
      {
        id: "links-body",
        type: "markdown",
        markdown: [
          "A shorter list than last week. Each link earned the slot by being useful on a second read.",
          "",
          "1. [The case for shorter issues](https://example.com/shorter-issues)",
          "2. [How editors cut a paragraph in half](https://example.com/cutting)",
          "3. [An interview with a one-person newsroom](https://example.com/newsroom)",
          "4. [A field guide to subject lines](https://example.com/subject-lines)",
          "5. [Paper, screens, and the notes in between](https://example.com/paper-screens)",
        ].join("\n"),
      },
      {
        id: "links-callout",
        type: "callout",
        quote: "If a link does not change what you do on Monday, it can wait.",
        attribution: "The editors",
      },
      { id: "links-rule", type: "divider" },
      {
        id: "links-footer",
        type: "footer",
        signoff: "The Reading List arrives when there is something worth reading.",
        address: "The Reading List, Brooklyn, NY",
        unsubscribeLabel: "Unsubscribe",
        unsubscribeUrl: "https://example.com/unsubscribe",
      },
    ],
  };
}

function sponsorSpotlight(): NewsletterDocument {
  return {
    meta: {
      publication: "Studio Partners",
      senderEmail: "partners@studio.example",
      subject: "This week's sponsor: Northwind Paper",
      preheader: "A notebook studio we would buy from even if they were not in the issue.",
    },
    theme: { accent: "#6b3fa0", font: "sans", width: 640 },
    blocks: [
      {
        id: "sponsor-hero",
        type: "hero",
        kicker: "Sponsor spotlight",
        headline: "Northwind Paper",
        subhead: "A partner note, kept short on purpose.",
        imageUrl: "",
        imageAlt: "",
      },
      {
        id: "sponsor-slot",
        type: "sponsor",
        label: "Sponsored",
        name: "Northwind Paper",
        copy: "Cotton paper, a lay-flat binding, and a size that fits next to a laptop. We use the plain kraft cover in the studio.",
        ctaLabel: "See the notebooks",
        ctaUrl: "https://example.com/northwind",
        imageUrl: "",
      },
      {
        id: "sponsor-body",
        type: "markdown",
        markdown: [
          "## Why they are here",
          "",
          "Studio Partners only introduces a sponsor when someone on the desk already uses the product. Northwind has been on the table for two years.",
          "",
          "The issue after this one goes back to the regular desk notes.",
        ].join("\n"),
      },
      {
        id: "sponsor-cta",
        type: "cta",
        label: "Read the partner note",
        url: "https://example.com/partners/northwind",
      },
      { id: "sponsor-rule", type: "divider" },
      {
        id: "sponsor-footer",
        type: "footer",
        signoff: "Sponsor spots are labeled. The rest of the issue is ours.",
        address: "Studio Partners, Austin, TX",
        unsubscribeLabel: "Unsubscribe",
        unsubscribeUrl: "https://example.com/unsubscribe",
      },
    ],
  };
}

export const NEWSLETTER_TEMPLATES: NewsletterTemplate[] = [
  {
    id: "weekly-digest",
    label: "Weekly Digest",
    description: "Notes, a quote, a sponsor, and a footer.",
    create: weeklyDigest,
  },
  {
    id: "product-launch",
    label: "Product Launch",
    description: "Hero, feature list, and one launch button.",
    create: productLaunch,
  },
  {
    id: "curated-links",
    label: "Curated Links",
    description: "A short intro and a numbered stack of links.",
    create: curatedLinks,
  },
  {
    id: "sponsor-spotlight",
    label: "Sponsor Spotlight",
    description: "A labeled sponsor slot with supporting copy.",
    create: sponsorSpotlight,
  },
];

function parseInlines(input: string, depth = 0): InlineNode[] {
  if (!input) return [];
  if (depth > 8) return [{ type: "text", text: input }];
  const nodes: InlineNode[] = [];
  let buffer = "";
  const flush = () => {
    if (!buffer) return;
    nodes.push({ type: "text", text: buffer });
    buffer = "";
  };

  for (let index = 0; index < input.length; index += 1) {
    if (input[index] === "`") {
      const end = input.indexOf("`", index + 1);
      if (end > index + 1) {
        flush();
        nodes.push({ type: "code", text: input.slice(index + 1, end) });
        index = end;
        continue;
      }
    }

    if (input.startsWith("![", index)) {
      const close = input.indexOf("]", index + 2);
      if (close > index + 1 && input[close + 1] === "(") {
        const end = input.indexOf(")", close + 2);
        if (end > close + 2) {
          flush();
          nodes.push({
            type: "image",
            alt: input.slice(index + 2, close),
            src: input.slice(close + 2, end).trim(),
          });
          index = end;
          continue;
        }
      }
    }

    if (input[index] === "[") {
      const close = input.indexOf("]", index + 1);
      if (close > index && input[close + 1] === "(") {
        const end = input.indexOf(")", close + 2);
        if (end > close + 1) {
          flush();
          nodes.push({
            type: "link",
            href: input.slice(close + 2, end).trim(),
            children: parseInlines(input.slice(index + 1, close), depth + 1),
          });
          index = end;
          continue;
        }
      }
    }

    if (input.startsWith("**", index)) {
      const end = input.indexOf("**", index + 2);
      if (end > index + 2) {
        flush();
        nodes.push({ type: "strong", children: parseInlines(input.slice(index + 2, end), depth + 1) });
        index = end + 1;
        continue;
      }
    }

    if (input[index] === "*" && input[index + 1] !== " ") {
      const end = input.indexOf("*", index + 1);
      if (end > index + 1 && input[end - 1] !== " ") {
        flush();
        nodes.push({ type: "em", children: parseInlines(input.slice(index + 1, end), depth + 1) });
        index = end;
        continue;
      }
    }

    buffer += input[index];
  }

  flush();
  return nodes;
}

function isRule(line: string): boolean {
  return /^\s*([-*_])\1{2,}\s*$/.test(line);
}

function isHeading(line: string): boolean {
  return /^#{1,3}\s+\S/.test(line);
}

function isQuote(line: string): boolean {
  return /^>\s?/.test(line);
}

function isUl(line: string): boolean {
  return /^[-*]\s+\S/.test(line);
}

function isOl(line: string): boolean {
  return /^\d+\.\s+\S/.test(line);
}

function isImageLine(line: string): boolean {
  return /^!\[[^\]]*\]\(\s*[^)\s]+\s*\)\s*$/.test(line);
}

function isStructural(line: string): boolean {
  return isRule(line) || isHeading(line) || isQuote(line) || isUl(line) || isOl(line) || isImageLine(line);
}

function parseMarkdown(source: string): MdNode[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const nodes: MdNode[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      index += 1;
      continue;
    }
    if (isRule(line)) {
      nodes.push({ type: "rule" });
      index += 1;
      continue;
    }
    if (isHeading(line)) {
      const match = /^(#{1,3})\s+(.+)$/.exec(line);
      if (match) {
        nodes.push({
          type: "heading",
          level: match[1].length as 1 | 2 | 3,
          children: parseInlines(match[2].trim()),
        });
      }
      index += 1;
      continue;
    }
    if (isImageLine(line)) {
      const match = /^!\[([^\]]*)\]\(\s*([^)\s]+)\s*\)\s*$/.exec(line);
      if (match) nodes.push({ type: "image", alt: match[1], src: match[2] });
      index += 1;
      continue;
    }
    if (isQuote(line)) {
      const quote: InlineNode[][] = [];
      while (index < lines.length && isQuote(lines[index])) {
        quote.push(parseInlines(lines[index].replace(/^>\s?/, "")));
        index += 1;
      }
      nodes.push({ type: "quote", lines: quote });
      continue;
    }
    if (isUl(line) || isOl(line)) {
      const ordered = isOl(line);
      const items: InlineNode[][] = [];
      while (index < lines.length && (ordered ? isOl(lines[index]) : isUl(lines[index]))) {
        items.push(parseInlines(lines[index].replace(ordered ? /^\d+\.\s+/ : /^[-*]\s+/, "")));
        index += 1;
      }
      nodes.push({ type: "list", ordered, items });
      continue;
    }

    const paragraph: string[] = [];
    while (index < lines.length && lines[index].trim() && !isStructural(lines[index])) {
      paragraph.push(lines[index].trim());
      index += 1;
    }
    nodes.push({ type: "paragraph", children: parseInlines(paragraph.join(" ")) });
  }

  return nodes;
}

function renderInlines(nodes: InlineNode[] | undefined, paint: Paint): string {
  return (nodes ?? [])
    .map((node) => {
      switch (node.type) {
        case "text":
          return escapeHtml(node.text ?? "");
        case "strong":
          return `<strong style="font-weight:700;">${renderInlines(node.children, paint)}</strong>`;
        case "em":
          return `<em style="font-style:italic;">${renderInlines(node.children, paint)}</em>`;
        case "code":
          return `<code class="email-code" style="font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:13px;background:${CODE_BG};padding:1px 4px;border-radius:3px;">${escapeHtml(node.text ?? "")}</code>`;
        case "link": {
          const href = safeHref(node.href ?? "");
          const label = renderInlines(node.children, paint) || escapeHtml(href);
          if (!href) return label;
          return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" style="color:${paint.accent};text-decoration:underline;">${label}</a>`;
        }
        case "image":
          return renderImage(node.alt ?? "", node.src ?? "", paint, false);
        default:
          return "";
      }
    })
    .join("");
}

function renderImage(alt: string, src: string, paint: Paint, block: boolean): string {
  const href = safeImageSrc(src);
  if (!href) return alt.trim() ? escapeHtml(alt.trim()) : "";
  const display = block ? "block" : "inline-block";
  const margin = block ? "margin:0 0 14px;" : "margin:0 0 8px;";
  return `<img src="${escapeHtml(href)}" alt="${escapeHtml(alt.trim())}" width="${paint.contentWidth}" style="display:${display};width:100%;max-width:${paint.contentWidth}px;height:auto;border:0;${margin}">`;
}

function textStyle(paint: Paint, size: number, color: string, extra = ""): string {
  return `margin:0 0 14px;font-family:${paint.font};font-size:${size}px;line-height:1.6;color:${color};${extra}`;
}

function renderMarkdownHtml(source: string, paint: Paint): string {
  return parseMarkdown(source)
    .map((node) => {
      switch (node.type) {
        case "heading": {
          const size = node.level === 1 ? 28 : node.level === 2 ? 22 : 18;
          return `<p class="email-text" style="${textStyle(paint, size, INK, "font-weight:700;line-height:1.25;margin:0 0 10px;")}">${renderInlines(node.children, paint)}</p>`;
        }
        case "paragraph":
          return `<p class="email-text" style="${textStyle(paint, 16, BODY)}">${renderInlines(node.children, paint)}</p>`;
        case "quote": {
          const inner = (node.lines ?? []).map((line) => renderInlines(line, paint) || "&nbsp;").join("<br>");
          return `<table ${TABLE} class="email-callout" width="100%" style="margin:0 0 14px;background:${CALLOUT};border-left:3px solid ${paint.accent};"><tr><td class="email-text" style="padding:10px 14px;font-family:${paint.font};font-size:16px;line-height:1.6;color:${BODY};">${inner}</td></tr></table>`;
        }
        case "list": {
          const rows = (node.items ?? [])
            .map((item, itemIndex) => {
              const marker = node.ordered ? `${itemIndex + 1}.` : "•";
              return `<tr><td class="email-muted" valign="top" width="28" style="width:28px;padding:0 8px 8px 0;font-family:${paint.font};font-size:16px;line-height:1.6;color:${MUTED};">${marker}</td><td class="email-text" valign="top" style="padding:0 0 8px;font-family:${paint.font};font-size:16px;line-height:1.6;color:${BODY};">${renderInlines(item, paint)}</td></tr>`;
            })
            .join("");
          return `<table ${TABLE} width="100%" style="margin:0 0 14px;">${rows}</table>`;
        }
        case "image":
          return renderImage(node.alt ?? "", node.src ?? "", paint, true);
        case "rule":
          return `<div class="email-rule" style="border-top:1px solid ${LINE};line-height:0;font-size:0;margin:6px 0 16px;">&nbsp;</div>`;
        default:
          return "";
      }
    })
    .join("");
}

function plainInlines(nodes: InlineNode[] | undefined): string {
  return (nodes ?? [])
    .map((node) => {
      switch (node.type) {
        case "text":
        case "code":
          return node.text ?? "";
        case "strong":
        case "em":
          return plainInlines(node.children);
        case "link": {
          const label = plainInlines(node.children).trim();
          const href = safeHref(node.href ?? "");
          if (!href) return label;
          if (!label || label === href) return href;
          return `${label} (${href})`;
        }
        case "image": {
          const href = safeImageSrc(node.src ?? "");
          const alt = (node.alt ?? "").trim();
          if (!href) return alt;
          return alt ? `[Image: ${alt}] ${href}` : `[Image] ${href}`;
        }
        default:
          return "";
      }
    })
    .join("");
}

function markdownPlain(source: string): string {
  return parseMarkdown(source)
    .map((node) => {
      switch (node.type) {
        case "heading":
        case "paragraph":
          return plainInlines(node.children);
        case "quote":
          return (node.lines ?? [])
            .map((line) => plainInlines(line))
            .filter((line) => line.trim())
            .map((line) => `> ${line}`)
            .join("\n");
        case "list":
          return (node.items ?? [])
            .map((item, itemIndex) => `${node.ordered ? `${itemIndex + 1}.` : "-"} ${plainInlines(item)}`)
            .join("\n");
        case "image": {
          const href = safeImageSrc(node.src ?? "");
          const alt = (node.alt ?? "").trim();
          if (!href) return alt;
          return alt ? `[Image: ${alt}] ${href}` : `[Image] ${href}`;
        }
        case "rule":
          return "---";
        default:
          return "";
      }
    })
    .filter((part) => part.trim())
    .join("\n\n");
}

function renderButton(label: string, href: string, paint: Paint, align: "left" | "center"): string {
  const text = escapeHtml(label.trim() || "Continue");
  const safe = safeHref(href);
  const inner = safe
    ? `<a class="email-btn" href="${escapeHtml(safe)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 22px;font-family:${paint.font};font-size:15px;line-height:1.2;font-weight:700;color:${paint.inkOnAccent};text-decoration:none;">${text}</a>`
    : `<span class="email-btn" style="display:inline-block;padding:12px 22px;font-family:${paint.font};font-size:15px;line-height:1.2;font-weight:700;color:${paint.inkOnAccent};">${text}</span>`;
  const margin = align === "center" ? "margin:4px auto 8px;" : "margin:4px 0 0;";
  return `<table ${TABLE} style="${margin}"><tr><td align="center" bgcolor="${paint.accent}" style="background:${paint.accent};border-radius:6px;">${inner}</td></tr></table>`;
}

function row(inner: string, padding: string, align: "left" | "center" = "left"): string {
  if (!inner.trim()) return "";
  return `<tr><td align="${align}" style="padding:${padding};">${inner}</td></tr>`;
}

function renderBlock(block: NewsletterBlock, paint: Paint): string {
  switch (block.type) {
    case "hero": {
      const parts: string[] = [];
      if (block.kicker.trim()) {
        parts.push(
          `<p class="email-accent" style="margin:0 0 8px;font-family:${paint.font};font-size:12px;line-height:1.4;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${paint.accent};">${escapeHtml(block.kicker.trim())}</p>`,
        );
      }
      if (block.headline.trim()) {
        parts.push(
          `<p class="email-text" style="margin:0 0 8px;font-family:${paint.font};font-size:32px;line-height:1.15;font-weight:700;color:${INK};">${escapeHtml(block.headline.trim())}</p>`,
        );
      }
      if (block.subhead.trim()) {
        parts.push(
          `<p class="email-muted" style="margin:0 0 14px;font-family:${paint.font};font-size:16px;line-height:1.5;color:${MUTED};">${escapeHtml(block.subhead.trim())}</p>`,
        );
      }
      if (block.imageUrl.trim()) parts.push(renderImage(block.imageAlt, block.imageUrl, paint, true));
      return row(parts.join(""), "8px 32px 4px");
    }
    case "markdown":
      return row(renderMarkdownHtml(block.markdown, paint), "4px 32px 4px");
    case "callout": {
      if (!block.quote.trim() && !block.attribution.trim()) return "";
      const quote = escapeHtml(block.quote.trim()) || "&nbsp;";
      const attribution = block.attribution.trim()
        ? `<p class="email-muted" style="margin:10px 0 0;font-family:${paint.font};font-size:13px;line-height:1.4;color:${MUTED};">${escapeHtml(block.attribution.trim())}</p>`
        : "";
      const inner = `<table ${TABLE} class="email-callout" width="100%" style="background:${CALLOUT};border-left:4px solid ${paint.accent};"><tr><td style="padding:16px 18px;"><p class="email-text" style="margin:0;font-family:${paint.font};font-size:18px;line-height:1.45;font-style:italic;color:${INK};">${quote}</p>${attribution}</td></tr></table>`;
      return row(inner, "8px 32px");
    }
    case "sponsor": {
      const image = block.imageUrl.trim() ? renderImage(block.name, block.imageUrl, paint, true) : "";
      const label = block.label.trim()
        ? `<p class="email-muted" style="margin:0 0 8px;font-family:${paint.font};font-size:11px;line-height:1.4;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:${MUTED};">${escapeHtml(block.label.trim())}</p>`
        : "";
      const name = block.name.trim()
        ? `<p class="email-text" style="margin:0 0 6px;font-family:${paint.font};font-size:20px;line-height:1.25;font-weight:700;color:${INK};">${escapeHtml(block.name.trim())}</p>`
        : "";
      const copy = block.copy.trim()
        ? `<p class="email-text" style="margin:0 0 12px;font-family:${paint.font};font-size:15px;line-height:1.55;color:${BODY};">${escapeHtml(block.copy.trim())}</p>`
        : "";
      const button = block.ctaLabel.trim() ? renderButton(block.ctaLabel, block.ctaUrl, paint, "left") : "";
      if (!label && !image && !name && !copy && !button) return "";
      const inner = `<table ${TABLE} class="email-sponsor" width="100%" style="background:${SPONSOR_BG};border:1px solid ${LINE};"><tr><td style="padding:16px 18px;">${label}${image}${name}${copy}${button}</td></tr></table>`;
      return row(inner, "8px 32px");
    }
    case "cta":
      if (!block.label.trim()) return "";
      return row(renderButton(block.label, block.url, paint, "center"), "8px 32px 12px", "center");
    case "divider":
      return row(
        `<div class="email-rule" style="border-top:1px solid ${LINE};line-height:0;font-size:0;">&nbsp;</div>`,
        "8px 32px",
      );
    case "footer": {
      const parts: string[] = [];
      if (block.signoff.trim()) {
        parts.push(
          `<p class="email-muted" style="margin:0 0 8px;text-align:center;font-family:${paint.font};font-size:13px;line-height:1.5;color:${MUTED};">${escapeHtml(block.signoff.trim())}</p>`,
        );
      }
      if (block.address.trim()) {
        parts.push(
          `<p class="email-muted" style="margin:0 0 8px;text-align:center;font-family:${paint.font};font-size:12px;line-height:1.5;color:${MUTED};">${escapeHtml(block.address.trim())}</p>`,
        );
      }
      const href = safeHref(block.unsubscribeUrl);
      const label = escapeHtml(block.unsubscribeLabel.trim() || "Unsubscribe");
      if (href) {
        parts.push(
          `<p style="margin:0;text-align:center;font-family:${paint.font};font-size:12px;line-height:1.5;"><a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" style="color:${paint.accent};text-decoration:underline;">${label}</a></p>`,
        );
      } else if (block.unsubscribeLabel.trim()) {
        parts.push(
          `<p class="email-muted" style="margin:0;text-align:center;font-family:${paint.font};font-size:12px;line-height:1.5;color:${MUTED};">${label}</p>`,
        );
      }
      return row(parts.join(""), "12px 32px 28px");
    }
    default:
      return "";
  }
}

function blockPlain(block: NewsletterBlock): string {
  switch (block.type) {
    case "hero":
      return [block.kicker, block.headline, block.subhead, imagePlain(block.imageAlt, block.imageUrl)]
        .map((part) => part.trim())
        .filter(Boolean)
        .join("\n");
    case "markdown":
      return markdownPlain(block.markdown);
    case "callout":
      return [block.quote.trim() ? `> ${block.quote.trim()}` : "", block.attribution.trim()]
        .filter(Boolean)
        .join("\n");
    case "sponsor": {
      const href = safeHref(block.ctaUrl);
      return [
        block.label,
        block.name,
        block.copy,
        imagePlain(block.name, block.imageUrl),
        [block.ctaLabel.trim(), href].filter(Boolean).join("\n"),
      ]
        .map((part) => part.trim())
        .filter(Boolean)
        .join("\n");
    }
    case "cta": {
      const href = safeHref(block.url);
      return [block.label.trim(), href].filter(Boolean).join("\n");
    }
    case "divider":
      return "---";
    case "footer": {
      const href = safeHref(block.unsubscribeUrl);
      const unsub = [block.unsubscribeLabel.trim(), href].filter(Boolean).join(": ");
      return [block.signoff, block.address, unsub].map((part) => part.trim()).filter(Boolean).join("\n");
    }
    default:
      return "";
  }
}

function imagePlain(alt: string, src: string): string {
  const href = safeImageSrc(src);
  if (!href) return "";
  return alt.trim() ? `[Image: ${alt.trim()}] ${href}` : `[Image] ${href}`;
}

export function newsletterBodyText(doc: NewsletterDocument): string {
  return doc.blocks
    .map((block) => blockPlain(block))
    .filter((part) => part.trim())
    .join("\n\n");
}

export function compileNewsletterPlainText(doc: NewsletterDocument): string {
  const header = [
    doc.meta.publication.trim(),
    doc.meta.senderEmail.trim() ? `From: ${doc.meta.senderEmail.trim()}` : "",
    `Subject: ${doc.meta.subject.trim() || "(no subject)"}`,
  ].filter(Boolean);
  if (doc.meta.preheader.trim()) header.push("", doc.meta.preheader.trim());
  const body = newsletterBodyText(doc);
  return [header.join("\n"), body].filter(Boolean).join("\n\n---\n\n");
}

export function compileNewsletterHtml(doc: NewsletterDocument): string {
  const paint = paintFor(doc.theme);
  const width = resolveWidth(doc.theme.width);
  const subject = doc.meta.subject.trim() || doc.meta.publication.trim() || "Newsletter";
  const preheader = doc.meta.preheader.replace(/\s+/g, " ").trim();
  const publication = doc.meta.publication.trim();
  const masthead = publication
    ? row(
        `<p class="email-accent" style="margin:0;text-align:center;font-family:${paint.font};font-size:12px;line-height:1.4;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:${paint.accent};">${escapeHtml(publication)}</p>`,
        "28px 32px 12px",
        "center",
      )
    : row("&nbsp;", "16px 32px 0", "center");
  const blocks = doc.blocks.map((block) => renderBlock(block, paint)).join("\n");
  const hiddenPreheader = `${escapeHtml(preheader)}${"&nbsp;&zwnj;".repeat(12)}`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(subject)}</title>
<style>
  body { margin:0; padding:0; width:100%; background:${PAGE}; }
  table { border-collapse:collapse; }
  img { border:0; height:auto; line-height:100%; outline:none; text-decoration:none; -ms-interpolation-mode:bicubic; }
  a { text-decoration:underline; }
  p { margin:0; }
</style>
</head>
<body class="email-canvas" style="margin:0;padding:0;width:100%;background:${PAGE};">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:${PAGE};">${hiddenPreheader}</div>
<table ${TABLE} class="email-canvas" width="100%" style="background:${PAGE};">
<tr>
<td class="email-canvas" align="center" style="padding:24px 12px;background:${PAGE};">
<!--[if mso]><table ${TABLE} width="${width}" align="center"><tr><td><![endif]-->
<table ${TABLE} class="email-card" width="100%" style="width:100%;max-width:${width}px;background:${CARD};border:1px solid ${LINE};">
${masthead}
${blocks}
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td>
</tr>
</table>
</body>
</html>
`;
}

const DARK_PREVIEW_STYLE = `<style data-newsletter-preview="dark">
  body, .email-canvas { background:#12100e !important; }
  .email-card { background:#1c1917 !important; }
  .email-callout, .email-sponsor { background:#26211c !important; border-color:#3c342c !important; }
  .email-text { color:#f6f1ea !important; }
  .email-muted { color:#b7aea4 !important; }
  .email-rule { border-top-color:#3c342c !important; }
  .email-code { background:#2c2622 !important; color:#f6f1ea !important; }
  a:not(.email-btn) { color:#f0b48a !important; }
</style>`;

export function applyEmailPreviewMode(html: string, mode: "light" | "dark"): string {
  if (mode !== "dark") return html;
  if (!html.includes("</head>")) return `${html}\n${DARK_PREVIEW_STYLE}`;
  return html.replace("</head>", `${DARK_PREVIEW_STYLE}\n</head>`);
}

export function inboxPreviewLength(value: string): number {
  return value.replace(/\s+/g, " ").trim().length;
}

export function clipInboxText(value: string, limit: number): string {
  const single = value.replace(/\s+/g, " ").trim();
  if (single.length <= limit) return single;
  const slice = single.slice(0, Math.max(0, limit - 1));
  const space = slice.lastIndexOf(" ");
  const cut = space > limit * 0.55 ? slice.slice(0, space) : slice;
  return `${cut.trimEnd()}…`;
}

export function inboxSnippet(doc: NewsletterDocument): { text: string; fromBody: boolean } {
  const preheader = doc.meta.preheader.replace(/\s+/g, " ").trim();
  if (preheader) return { text: clipInboxText(preheader, INBOX_PREHEADER_LIMIT), fromBody: false };
  const body = newsletterBodyText(doc).replace(/\s+/g, " ").trim();
  return { text: clipInboxText(body, INBOX_PREHEADER_LIMIT), fromBody: true };
}

export function newsletterFileName(subject: string): string {
  const slug = subject
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `${slug || "newsletter"}.html`;
}

export function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kilobytes = bytes / 1024;
  return `${kilobytes >= 10 ? kilobytes.toFixed(0) : kilobytes.toFixed(1)} KB`;
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function spamHitsFor(doc: NewsletterDocument, body: string): string[] {
  const haystack = `${doc.meta.subject}\n${doc.meta.preheader}\n${body}`.toLowerCase();
  const hits = SPAM_PHRASES.filter((phrase) => haystack.includes(phrase));
  const subject = doc.meta.subject.trim();
  const letters = subject.replace(/[^A-Za-z]/g, "");
  if (letters.length >= 8 && letters === letters.toUpperCase()) hits.push("all-caps subject");
  const bangs = subject.match(/!/g)?.length ?? 0;
  if (bangs >= 2) hits.push("repeated exclamation marks");
  return hits;
}

function imageStats(html: string): { imageCount: number; missingAlt: number } {
  const tags = html.match(/<img\b[^>]*>/gi) ?? [];
  const missingAlt = tags.filter((tag) => /alt=""/.test(tag)).length;
  return { imageCount: tags.length, missingAlt };
}

function senderStatus(email: string): { status: CheckStatus; detail: string } {
  const value = email.trim();
  if (!value) return { status: "warn", detail: "Add a sender address so the inbox row has a real From line." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    return { status: "fail", detail: "This sender address does not look deliverable." };
  }
  return { status: "pass", detail: value };
}

export function analyzeNewsletter(doc: NewsletterDocument, html: string): DeliverabilityReport {
  const body = newsletterBodyText(doc);
  const bytes = new TextEncoder().encode(html).length;
  const linkCount = html.match(/<a\b/gi)?.length ?? 0;
  const { imageCount, missingAlt } = imageStats(html);
  const wordCount = countWords(body);
  const spamHits = spamHitsFor(doc, body);
  const subject = doc.meta.subject.trim();
  const subjectLength = inboxPreviewLength(doc.meta.subject);
  const preheaderLength = inboxPreviewLength(doc.meta.preheader);
  const sizeLabel = formatByteSize(bytes);

  let spamStatus: CheckStatus = "pass";
  let spamDetail = "No common spam triggers in the subject, preheader, or body.";
  if (spamHits.length > 2) {
    spamStatus = "fail";
    spamDetail = `Found ${spamHits.map((hit) => `"${hit}"`).join(", ")}. Rewrite those phrases before you send.`;
  } else if (spamHits.length > 0) {
    spamStatus = "warn";
    spamDetail = `Found ${spamHits.map((hit) => `"${hit}"`).join(", ")}. Fine in small doses, worth a second look.`;
  }

  let linkStatus: CheckStatus = "pass";
  let linkDetail = linkCount === 0 ? "No links. Fine for a plain letter." : `${linkCount} links. A modest number is easier to land.`;
  if (linkCount >= 20) {
    linkStatus = "fail";
    linkDetail = `${linkCount} links. Cut the list down before sending.`;
  } else if (linkCount >= 12) {
    linkStatus = "warn";
    linkDetail = `${linkCount} links. Large link lists can look promotional.`;
  }

  let imageStatus: CheckStatus = "pass";
  let imageDetail =
    imageCount === 0
      ? `${wordCount} words and no images. Text-forward issues tend to land more reliably.`
      : `${wordCount} words across ${imageCount} image${imageCount === 1 ? "" : "s"}.`;
  if (imageCount > 0 && wordCount < 20) {
    imageStatus = "fail";
    imageDetail = `${imageCount} image${imageCount === 1 ? "" : "s"} and only ${wordCount} words. Add body copy so filters can read the issue.`;
  } else if (imageCount > 0 && wordCount / imageCount < 40) {
    imageStatus = "warn";
    imageDetail = `About ${Math.round(wordCount / imageCount)} words per image. Add more text so this does not read as an image blast.`;
  }
  if (missingAlt > 0) {
    imageStatus = imageStatus === "fail" ? "fail" : "warn";
    imageDetail = `${imageDetail} ${missingAlt} image${missingAlt === 1 ? "" : "s"} still need alt text for when images are blocked.`;
  }

  let sizeStatus: CheckStatus = "pass";
  let sizeDetail = `${sizeLabel}. Under Gmail's 102KB clipping limit.`;
  if (bytes >= GMAIL_CLIP_BYTES) {
    sizeStatus = "fail";
    sizeDetail = `${sizeLabel}. Gmail clips messages around 102KB, so readers will get a chopped issue.`;
  } else if (bytes >= GMAIL_CLIP_WARN_BYTES) {
    sizeStatus = "warn";
    sizeDetail = `${sizeLabel}. Approaching Gmail's 102KB clipping limit.`;
  }

  let subjectStatus: CheckStatus = "pass";
  let subjectDetail = `${subjectLength} characters.`;
  if (!subject) {
    subjectStatus = "fail";
    subjectDetail = "The inbox row needs a subject line.";
  } else if (subjectLength > 78) {
    subjectStatus = "warn";
    subjectDetail = `${subjectLength} characters. Past the length most mobile inboxes show. Aim for about ${INBOX_SUBJECT_LIMIT}.`;
  } else if (subjectLength > INBOX_SUBJECT_LIMIT) {
    subjectStatus = "warn";
    subjectDetail = `${subjectLength} characters. Mobile inboxes often keep about ${INBOX_SUBJECT_LIMIT}.`;
  }

  let preheaderStatus: CheckStatus = "pass";
  let preheaderDetail = `${preheaderLength} characters. The inbox row can show this in full.`;
  if (!doc.meta.preheader.trim()) {
    preheaderStatus = "warn";
    preheaderDetail = "Empty. Inbox clients will pull the first line of the body instead.";
  } else if (preheaderLength > 140) {
    preheaderStatus = "warn";
    preheaderDetail = `${preheaderLength} characters. Long enough to be cut off on both mobile and desktop.`;
  } else if (preheaderLength > INBOX_PREHEADER_LIMIT) {
    preheaderStatus = "warn";
    preheaderDetail = `${preheaderLength} / ${INBOX_PREHEADER_LIMIT}. Mobile inboxes will clip the rest.`;
  }

  const sender = senderStatus(doc.meta.senderEmail);
  const hasUnsubscribe = /unsubscribe/i.test(body) || /unsubscribe/i.test(doc.meta.preheader);
  const unsubscribeStatus: CheckStatus = hasUnsubscribe ? "pass" : "warn";
  const unsubscribeDetail = hasUnsubscribe
    ? "An unsubscribe path is present."
    : "No unsubscribe link or mention. Mailing lists should include one in the footer.";

  return {
    bytes,
    linkCount,
    imageCount,
    missingAlt,
    wordCount,
    spamHits,
    checks: [
      { id: "spam-words", status: spamStatus, label: "Spam trigger words", detail: spamDetail },
      { id: "link-count", status: linkStatus, label: "Link count", detail: linkDetail },
      { id: "image-text", status: imageStatus, label: "Image-to-text balance", detail: imageDetail },
      { id: "html-size", status: sizeStatus, label: "HTML size", detail: sizeDetail },
      { id: "subject", status: subjectStatus, label: "Subject line", detail: subjectDetail },
      { id: "preheader", status: preheaderStatus, label: "Preheader", detail: preheaderDetail },
      { id: "sender", status: sender.status, label: "Sender address", detail: sender.detail },
      { id: "unsubscribe", status: unsubscribeStatus, label: "Unsubscribe path", detail: unsubscribeDetail },
    ],
  };
}
