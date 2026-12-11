/**
 * Browser-only sponsor invoice model, canvas renderer, and PDF 1.4 writer.
 * The PDF embeds one JPEG page the same way the media kit and carousel tools do,
 * so the export stays print-sized without a PDF library.
 */

export type InvoicePageFormat = "a4" | "letter";
export type InvoiceCurrency = "USD" | "EUR" | "GBP" | "INR" | "CAD" | "AUD";
export type InvoiceStatus = "UNPAID" | "PAID" | "DRAFT";
export type InvoiceThemeId = "warm-editorial" | "swiss-minimal" | "obsidian";
export type DuePresetId = "receipt" | "net15" | "net30";

export interface CreatorProfile {
  name: string;
  businessName: string;
  email: string;
  address: string;
  taxId: string;
}

export interface SponsorClient {
  brandName: string;
  contactPerson: string;
  billingEmail: string;
  poNumber: string;
}

export interface InvoiceMeta {
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  currency: InvoiceCurrency;
  status: InvoiceStatus;
}

export interface InvoiceLineItem {
  id: string;
  description: string;
  qty: number;
  rate: number;
  taxPercent: number;
  discountPercent: number;
}

export interface SponsorInvoiceData {
  creator: CreatorProfile;
  sponsor: SponsorClient;
  meta: InvoiceMeta;
  items: InvoiceLineItem[];
  paymentInstructions: string;
  terms: string;
  pageFormat: InvoicePageFormat;
  themeId: InvoiceThemeId;
  accentOverride?: string;
}

export interface SponsorInvoiceAssets {
  logoImage?: HTMLImageElement | null;
}

export interface InvoiceTheme {
  id: InvoiceThemeId;
  name: string;
  blurb: string;
  bg: string;
  bgEnd: string;
  surface: string;
  ink: string;
  muted: string;
  subtle: string;
  accent: string;
  rule: string;
  displayFont: string;
  radius: number;
  stampRotation: number;
  titleTracking: number;
}

export interface ResolvedInvoiceTheme extends InvoiceTheme {
  accentInk: string;
}

export interface LineAmounts {
  gross: number;
  discount: number;
  net: number;
  tax: number;
  total: number;
}

export interface InvoiceSummary {
  lines: LineAmounts[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
}

export interface StoredCreatorProfile {
  version: 1;
  creator: CreatorProfile;
  paymentInstructions: string;
  logoDataUrl?: string;
}

export interface DeliverableTemplate {
  id: string;
  description: string;
  rate: number;
}

export const CREATOR_PROFILE_STORAGE_KEY = "creatorbench.sponsor-invoice.creator-profile.v1";
export const MAX_LINE_ITEMS = 12;
export const INVOICE_EXPORT_SCALE = 2;

export const INVOICE_CURRENCIES: InvoiceCurrency[] = [
  "USD",
  "EUR",
  "GBP",
  "INR",
  "CAD",
  "AUD",
];

export const INVOICE_STATUSES: InvoiceStatus[] = ["UNPAID", "PAID", "DRAFT"];

export const DUE_PRESETS: Array<{ id: DuePresetId; label: string; days: number }> = [
  { id: "receipt", label: "Due on Receipt", days: 0 },
  { id: "net15", label: "Net 15", days: 15 },
  { id: "net30", label: "Net 30", days: 30 },
];

export const DELIVERABLE_TEMPLATES: DeliverableTemplate[] = [
  { id: "yt-midroll", description: "YouTube Mid-roll 60s", rate: 2400 },
  { id: "dedicated", description: "Dedicated Video", rate: 4800 },
  { id: "newsletter", description: "Newsletter Primary Slot", rate: 1450 },
  { id: "whitelist", description: "90-Day Whitelisting / Usage Rights", rate: 900 },
  { id: "exclusivity", description: "Exclusivity Fee", rate: 1200 },
];

const SANS = "-apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', sans-serif";
const SERIF = "Georgia, 'Iowan Old Style', 'Palatino Linotype', Palatino, serif";
const MONO = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";

const CURRENCY_PREFIX: Record<InvoiceCurrency, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  INR: "₹",
  CAD: "CA$",
  AUD: "A$",
};

export const INVOICE_THEMES: InvoiceTheme[] = [
  {
    id: "warm-editorial",
    name: "Warm Editorial Paper",
    blurb: "Cream stock and a serif letterhead",
    bg: "#F7F1E6",
    bgEnd: "#F3EBDD",
    surface: "#FFFCF8",
    ink: "#1C1612",
    muted: "#5C534A",
    subtle: "#7A7066",
    accent: "#C45C26",
    rule: "rgba(28, 22, 18, 0.16)",
    displayFont: SERIF,
    radius: 10,
    stampRotation: -0.16,
    titleTracking: 2,
  },
  {
    id: "swiss-minimal",
    name: "Clean Swiss Minimal",
    blurb: "White page, hard rules, one red",
    bg: "#FFFFFF",
    bgEnd: "#FFFFFF",
    surface: "#F5F5F5",
    ink: "#111111",
    muted: "#3A3A3A",
    subtle: "#5E5E5E",
    accent: "#E10600",
    rule: "#161616",
    displayFont: SANS,
    radius: 0,
    stampRotation: 0,
    titleTracking: 4,
  },
  {
    id: "obsidian",
    name: "Obsidian Executive",
    blurb: "Charcoal page with a gold total",
    bg: "#12110F",
    bgEnd: "#1A1816",
    surface: "rgba(244, 240, 232, 0.06)",
    ink: "#F4F0E8",
    muted: "#C9C0B4",
    subtle: "#9A9186",
    accent: "#D4B483",
    rule: "rgba(212, 180, 131, 0.4)",
    displayFont: SANS,
    radius: 8,
    stampRotation: -0.14,
    titleTracking: 3,
  },
];

export const DEFAULT_SPONSOR_INVOICE: SponsorInvoiceData = {
  creator: {
    name: "Maya Lin",
    businessName: "Lin Studio",
    email: "billing@mayalin.studio",
    address: "418 Valencia Street\nSan Francisco, CA 94103",
    taxId: "84-2291847",
  },
  sponsor: {
    brandName: "Northwind Audio",
    contactPerson: "Priya Shah",
    billingEmail: "partnerships@northwindaudio.com",
    poNumber: "PO-44821",
  },
  meta: {
    invoiceNumber: "INV-2026-0148",
    issueDate: "2026-12-10",
    dueDate: "2027-01-09",
    currency: "USD",
    status: "UNPAID",
  },
  items: [
    {
      id: "li-midroll",
      description: "YouTube Mid-roll 60s",
      qty: 1,
      rate: 2400,
      taxPercent: 0,
      discountPercent: 0,
    },
    {
      id: "li-newsletter",
      description: "Newsletter Primary Slot",
      qty: 1,
      rate: 1450,
      taxPercent: 0,
      discountPercent: 10,
    },
    {
      id: "li-whitelist",
      description: "90-Day Whitelisting / Usage Rights",
      qty: 1,
      rate: 900,
      taxPercent: 10,
      discountPercent: 0,
    },
  ],
  paymentInstructions:
    "Wire / ACH · Studio Ledger Bank\nRouting 021000021 · Account 88421903\nUPI · maya@okstudio\nPayPal / Stripe · pay.mayalin.studio/sponsors",
  terms:
    "Usage covers one organic integration plus 90 days of brand whitelisting on the listed deliverables. Exclusivity applies only to direct competitors in the audio software category for 30 days from publish. Late balances accrue 1.5% per month. Reference the invoice number on the payment.",
  pageFormat: "a4",
  themeId: "warm-editorial",
};

export function cloneInvoiceData(
  data: SponsorInvoiceData = DEFAULT_SPONSOR_INVOICE
): SponsorInvoiceData {
  return {
    ...data,
    creator: { ...data.creator },
    sponsor: { ...data.sponsor },
    meta: { ...data.meta },
    items: data.items.map((item) => ({ ...item })),
    accentOverride: data.accentOverride,
  };
}

export function getInvoicePageDimensions(format: InvoicePageFormat): {
  width: number;
  height: number;
  pdfWidthPt: number;
  pdfHeightPt: number;
  exportWidth: number;
  exportHeight: number;
  label: string;
} {
  const base =
    format === "letter"
      ? {
          width: 1275,
          height: 1650,
          pdfWidthPt: 612,
          pdfHeightPt: 792,
          label: "US Letter",
        }
      : {
          width: 1240,
          height: 1754,
          pdfWidthPt: 595,
          pdfHeightPt: 842,
          label: "A4",
        };
  return {
    ...base,
    exportWidth: base.width * INVOICE_EXPORT_SCALE,
    exportHeight: base.height * INVOICE_EXPORT_SCALE,
  };
}

export function createLineItem(partial: Partial<InvoiceLineItem> = {}): InvoiceLineItem {
  const token = Math.random().toString(36).slice(2, 8);
  return {
    id: partial.id ?? `li-${token}`,
    description: partial.description ?? "Custom deliverable",
    qty: partial.qty ?? 1,
    rate: partial.rate ?? 0,
    taxPercent: partial.taxPercent ?? 0,
    discountPercent: partial.discountPercent ?? 0,
  };
}

export function appendLineItem(
  items: InvoiceLineItem[],
  partial: Partial<InvoiceLineItem> = {}
): InvoiceLineItem[] {
  if (items.length >= MAX_LINE_ITEMS) return items;
  return [...items, createLineItem(partial)];
}

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function lineAmounts(item: InvoiceLineItem): LineAmounts {
  const qty = clampNumber(item.qty, 0, 9999);
  const rate = clampNumber(item.rate, 0, 999_999_999);
  const taxPercent = clampNumber(item.taxPercent, 0, 100);
  const discountPercent = clampNumber(item.discountPercent, 0, 100);
  const gross = roundMoney(qty * rate);
  const discount = roundMoney((gross * discountPercent) / 100);
  const net = roundMoney(gross - discount);
  const tax = roundMoney((net * taxPercent) / 100);
  const total = roundMoney(net + tax);
  return { gross, discount, net, tax, total };
}

export function summarizeInvoice(items: InvoiceLineItem[]): InvoiceSummary {
  const lines = items.map((item) => lineAmounts(item));
  const subtotal = roundMoney(lines.reduce((sum, line) => sum + line.gross, 0));
  const discount = roundMoney(lines.reduce((sum, line) => sum + line.discount, 0));
  const tax = roundMoney(lines.reduce((sum, line) => sum + line.tax, 0));
  const total = roundMoney(subtotal - discount + tax);
  return { lines, subtotal, discount, tax, total };
}

export function formatMoney(amount: number, currency: InvoiceCurrency): string {
  const abs = Math.abs(roundMoney(amount));
  const formatted = new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs);
  const sign = amount < 0 ? "−" : "";
  return `${sign}${CURRENCY_PREFIX[currency]}${formatted}`;
}

export function formatQty(qty: number): string {
  const rounded = roundMoney(clampNumber(qty, 0, 9999));
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

export function formatPercent(value: number): string {
  const rounded = roundMoney(clampNumber(value, 0, 100));
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(2)}%`;
}

export function parseIsoDate(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

function formatIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function addDays(iso: string, days: number): string {
  const date = parseIsoDate(iso);
  if (!date) return iso;
  date.setDate(date.getDate() + days);
  return formatIsoDate(date);
}

export function formatDisplayDate(iso: string): string {
  const date = parseIsoDate(iso);
  if (!date) return "—";
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function matchingDuePreset(issueDate: string, dueDate: string): DuePresetId | null {
  const match = DUE_PRESETS.find((preset) => addDays(issueDate, preset.days) === dueDate);
  return match?.id ?? null;
}

export function compareIsoDates(a: string, b: string): number | null {
  const left = parseIsoDate(a);
  const right = parseIsoDate(b);
  if (!left || !right) return null;
  return left.getTime() - right.getTime();
}

function normalizeHex(input: string | undefined): string | null {
  if (!input) return null;
  const match = /^#([0-9a-fA-F]{6})$/.exec(input.trim());
  if (!match) return null;
  return `#${match[1].toUpperCase()}`;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const match = /^#([0-9a-fA-F]{6})$/.exec(hex);
  if (!match) return null;
  const value = match[1];
  return {
    r: Number.parseInt(value.slice(0, 2), 16),
    g: Number.parseInt(value.slice(2, 4), 16),
    b: Number.parseInt(value.slice(4, 6), 16),
  };
}

function withAlpha(hex: string, alpha: number): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

function channelLuminance(value: number): number {
  const s = value / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  return (
    0.2126 * channelLuminance(rgb.r) +
    0.7152 * channelLuminance(rgb.g) +
    0.0722 * channelLuminance(rgb.b)
  );
}

function contrastRatio(a: string, b: string): number {
  const left = relativeLuminance(a);
  const right = relativeLuminance(b);
  const lighter = Math.max(left, right);
  const darker = Math.min(left, right);
  return (lighter + 0.05) / (darker + 0.05);
}

function readableInk(hex: string): string {
  return relativeLuminance(hex) > 0.62 ? "#1A140F" : "#FFFFFF";
}

export function resolveInvoiceTheme(
  data: Pick<SponsorInvoiceData, "themeId" | "accentOverride">
): ResolvedInvoiceTheme {
  const base = INVOICE_THEMES.find((theme) => theme.id === data.themeId) ?? INVOICE_THEMES[0];
  const accent = normalizeHex(data.accentOverride) ?? base.accent;
  return { ...base, accent, accentInk: readableInk(accent) };
}

function clipStored(value: string, max: number): string {
  return value.slice(0, max);
}

function isCreatorProfile(value: unknown): value is CreatorProfile {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.name === "string" &&
    typeof record.businessName === "string" &&
    typeof record.email === "string" &&
    typeof record.address === "string" &&
    typeof record.taxId === "string"
  );
}

const CREATOR_PROFILE_EVENT = "creatorbench-sponsor-profile";

function notifyStoredCreatorProfile() {
  window.dispatchEvent(new Event(CREATOR_PROFILE_EVENT));
}

export function parseStoredCreatorProfile(raw: string): StoredCreatorProfile | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    const record = parsed as Record<string, unknown>;
    if (record.version !== 1 || !isCreatorProfile(record.creator)) return null;
    if (typeof record.paymentInstructions !== "string") return null;
    const creator = record.creator;
    const stored: StoredCreatorProfile = {
      version: 1,
      creator: {
        name: clipStored(creator.name, 80),
        businessName: clipStored(creator.businessName, 100),
        email: clipStored(creator.email, 120),
        address: clipStored(creator.address, 240),
        taxId: clipStored(creator.taxId, 40),
      },
      paymentInstructions: clipStored(record.paymentInstructions, 500),
    };
    if (
      typeof record.logoDataUrl === "string" &&
      record.logoDataUrl.startsWith("data:image/") &&
      record.logoDataUrl.length <= 1_200_000
    ) {
      stored.logoDataUrl = record.logoDataUrl;
    }
    return stored;
  } catch {
    return null;
  }
}

export function readStoredCreatorProfileRaw(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(CREATOR_PROFILE_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function subscribeStoredCreatorProfile(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === CREATOR_PROFILE_STORAGE_KEY) onStoreChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(CREATOR_PROFILE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CREATOR_PROFILE_EVENT, onStoreChange);
  };
}

export function loadStoredCreatorProfile(): StoredCreatorProfile | null {
  return parseStoredCreatorProfile(readStoredCreatorProfileRaw());
}

export function saveStoredCreatorProfile(profile: StoredCreatorProfile): boolean {
  if (typeof window === "undefined") return false;
  try {
    const payload: StoredCreatorProfile = {
      version: 1,
      creator: {
        name: clipStored(profile.creator.name, 80),
        businessName: clipStored(profile.creator.businessName, 100),
        email: clipStored(profile.creator.email, 120),
        address: clipStored(profile.creator.address, 240),
        taxId: clipStored(profile.creator.taxId, 40),
      },
      paymentInstructions: clipStored(profile.paymentInstructions, 500),
    };
    if (
      profile.logoDataUrl &&
      profile.logoDataUrl.startsWith("data:image/") &&
      profile.logoDataUrl.length <= 1_200_000
    ) {
      payload.logoDataUrl = profile.logoDataUrl;
    }
    window.localStorage.setItem(CREATOR_PROFILE_STORAGE_KEY, JSON.stringify(payload));
    notifyStoredCreatorProfile();
    return true;
  } catch {
    return false;
  }
}

export function clearStoredCreatorProfile(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(CREATOR_PROFILE_STORAGE_KEY);
    notifyStoredCreatorProfile();
  } catch {
    // Private browsing can throw. The in-memory invoice still works.
  }
}

export function logoToDataUrl(image: HTMLImageElement): string | undefined {
  const sourceW = image.naturalWidth || image.width;
  const sourceH = image.naturalHeight || image.height;
  if (sourceW < 1 || sourceH < 1) return undefined;
  const scale = Math.min(1, 320 / Math.max(sourceW, sourceH));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sourceW * scale));
  canvas.height = Math.max(1, Math.round(sourceH * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL("image/png");
  return url.length <= 1_200_000 ? url : undefined;
}

function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return slug || "invoice";
}

export function invoiceDownloadName(
  data: SponsorInvoiceData,
  extension: "pdf" | "png"
): string {
  const number = slugify(data.meta.invoiceNumber || "invoice");
  const brand = slugify(data.sponsor.brandName || data.creator.businessName || "sponsor");
  return `${number}-${brand}-${data.pageFormat}.${extension}`;
}

function traceRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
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

function fillRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string
) {
  traceRoundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function clipText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "";
  if (ctx.measureText(clean).width <= maxWidth) return clean;
  let lo = 0;
  let hi = clean.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(`${clean.slice(0, mid)}…`).width <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return lo < 1 ? "…" : `${clean.slice(0, lo)}…`;
}

function splitWideToken(
  ctx: CanvasRenderingContext2D,
  token: string,
  maxWidth: number
): string[] {
  if (ctx.measureText(token).width <= maxWidth) return [token];
  const parts: string[] = [];
  let chunk = "";
  for (const char of Array.from(token)) {
    const next = chunk + char;
    if (chunk && ctx.measureText(next).width > maxWidth) {
      parts.push(chunk);
      chunk = char;
    } else {
      chunk = next;
    }
  }
  if (chunk) parts.push(chunk);
  return parts.length > 0 ? parts : [token];
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\n/)) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = "";
    for (const word of words) {
      for (const piece of splitWideToken(ctx, word, maxWidth)) {
        const candidate = current ? `${current} ${piece}` : piece;
        if (ctx.measureText(candidate).width <= maxWidth) {
          current = candidate;
        } else {
          if (current) lines.push(current);
          current = piece;
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function takeLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const wrapped = wrapText(ctx, text, maxWidth);
  if (wrapped.length <= maxLines) return wrapped;
  const kept = wrapped.slice(0, maxLines);
  kept[maxLines - 1] = clipText(ctx, kept[maxLines - 1], maxWidth);
  return kept;
}

function fillTextTracked(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  tracking: number
) {
  if (tracking <= 0) {
    ctx.fillText(text, x, y);
    return;
  }
  const chars = Array.from(text);
  const widths = chars.map((char) => ctx.measureText(char).width);
  const total =
    widths.reduce((sum, width) => sum + width, 0) + tracking * Math.max(0, chars.length - 1);
  let cursor = x;
  if (ctx.textAlign === "right") cursor = x - total;
  else if (ctx.textAlign === "center") cursor = x - total / 2;
  const align = ctx.textAlign;
  ctx.textAlign = "left";
  chars.forEach((char, index) => {
    ctx.fillText(char, cursor, y);
    cursor += widths[index] + tracking;
  });
  ctx.textAlign = align;
}

function initials(source: string): string {
  const parts = source.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "IN";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

function drawableLogo(image: HTMLImageElement | null | undefined): image is HTMLImageElement {
  return !!image && (image.naturalWidth || image.width) > 0;
}

interface Paper {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  theme: ResolvedInvoiceTheme;
  data: SponsorInvoiceData;
  summary: InvoiceSummary;
  logo: HTMLImageElement | null;
}

interface StackItem {
  text: string;
  font: string;
  color: string;
  lineHeight: number;
  maxLines: number;
  gap: number;
}

function drawStack(
  ctx: CanvasRenderingContext2D,
  items: StackItem[],
  x: number,
  y: number,
  maxW: number,
  maxY: number
) {
  let cursor = y;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  for (const item of items) {
    if (!item.text.trim()) continue;
    ctx.font = item.font;
    ctx.fillStyle = item.color;
    const lines = takeLines(ctx, item.text, maxW, item.maxLines);
    for (const line of lines) {
      if (cursor + item.lineHeight > maxY) return;
      ctx.fillText(line, x, cursor);
      cursor += item.lineHeight;
    }
    cursor += item.gap;
  }
}

function drawLogoMark(paper: Paper, x: number, y: number, size: number) {
  const { ctx, theme, logo, data } = paper;
  const radius = Math.min(theme.radius, 12);
  ctx.save();
  traceRoundRect(ctx, x, y, size, size, radius);
  ctx.clip();
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(x, y, size, size);
  if (drawableLogo(logo)) {
    const pad = 8;
    const innerW = size - pad * 2;
    const innerH = size - pad * 2;
    const imgW = logo.naturalWidth || logo.width;
    const imgH = logo.naturalHeight || logo.height;
    const fit = Math.min(innerW / imgW, innerH / imgH);
    const dw = imgW * fit;
    const dh = imgH * fit;
    ctx.drawImage(logo, x + (size - dw) / 2, y + (size - dh) / 2, dw, dh);
  } else {
    ctx.fillStyle = theme.accent;
    ctx.fillRect(x, y, size, size);
    ctx.fillStyle = theme.accentInk;
    ctx.font = `700 ${Math.round(size * 0.32)}px ${SANS}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const source = data.creator.businessName || data.creator.name;
    ctx.fillText(initials(source), x + size / 2, y + size / 2 + 1);
  }
  ctx.restore();
  traceRoundRect(ctx, x, y, size, size, radius);
  ctx.strokeStyle = theme.rule;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
}

function stampColor(paper: Paper): string {
  const { data, theme } = paper;
  if (data.meta.status === "PAID") {
    return theme.id === "obsidian" ? "#9DDCB4" : "#1B6B45";
  }
  if (data.meta.status === "DRAFT") return theme.muted;
  return contrastRatio(theme.accent, theme.bg) >= 3 ? theme.accent : theme.ink;
}

function drawStatusStamp(paper: Paper, centerX: number, centerY: number) {
  const { ctx, theme, data } = paper;
  const color = stampColor(paper);
  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.rotate(theme.stampRotation);
  ctx.font = `800 16px ${MONO}`;
  const label = data.meta.status;
  const boxW = ctx.measureText(label).width + 28;
  const boxH = 34;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.strokeRect(-boxW / 2, -boxH / 2, boxW, boxH);
  ctx.lineWidth = 1;
  ctx.strokeRect(-boxW / 2 + 4, -boxH / 2 + 4, boxW - 8, boxH - 8);
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, 0, 1);
  ctx.restore();
}

function drawHeader(paper: Paper, y: number): number {
  const { ctx, width, theme, data } = paper;
  const pad = 64;
  const logo = 78;
  drawLogoMark(paper, pad, y, logo);

  const textX = pad + logo + 18;
  const textMax = width - pad - 250 - textX;
  const business = data.creator.businessName.trim() || data.creator.name.trim() || "Creator Studio";
  const person = data.creator.name.trim();

  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = theme.ink;
  ctx.font = `700 30px ${theme.displayFont}`;
  ctx.fillText(clipText(ctx, business, textMax), textX, y + 6);

  let lineY = y + 44;
  ctx.font = `500 15px ${SANS}`;
  ctx.fillStyle = theme.muted;
  if (person && person.toLowerCase() !== business.toLowerCase()) {
    ctx.fillText(clipText(ctx, person, textMax), textX, lineY);
    lineY += 22;
  }
  ctx.font = `500 13px ${MONO}`;
  ctx.fillStyle = theme.subtle;
  if (data.creator.email.trim()) {
    ctx.fillText(clipText(ctx, data.creator.email.trim(), textMax), textX, lineY);
  }

  ctx.textAlign = "right";
  ctx.fillStyle = theme.ink;
  ctx.font = `700 40px ${theme.displayFont}`;
  fillTextTracked(ctx, "INVOICE", width - pad, y + 2, theme.titleTracking);
  drawStatusStamp(paper, width - pad - 78, y + 78);
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  return y + 120;
}

function drawMetaStrip(paper: Paper, y: number): number {
  const { ctx, width, theme, data } = paper;
  const pad = 64;
  const stripH = 68;
  const stripW = width - pad * 2;
  const fill =
    theme.id === "swiss-minimal"
      ? "#F3F3F3"
      : withAlpha(theme.accent, theme.id === "obsidian" ? 0.16 : 0.1);
  fillRoundRect(ctx, pad, y, stripW, stripH, theme.radius, fill);

  const cells = [
    ["INVOICE NO.", data.meta.invoiceNumber.trim() || "—"],
    ["ISSUED", formatDisplayDate(data.meta.issueDate)],
    ["DUE", formatDisplayDate(data.meta.dueDate)],
    ["CURRENCY", data.meta.currency],
  ];
  const cellW = stripW / cells.length;
  ctx.strokeStyle = theme.rule;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let index = 1; index < cells.length; index += 1) {
    const x = pad + cellW * index;
    ctx.moveTo(x, y + 14);
    ctx.lineTo(x, y + stripH - 14);
  }
  ctx.stroke();

  cells.forEach(([label, value], index) => {
    const x = pad + cellW * index + 16;
    ctx.font = `700 11px ${MONO}`;
    ctx.fillStyle = theme.subtle;
    ctx.fillText(label, x, y + 14);
    ctx.font = `600 16px ${SANS}`;
    ctx.fillStyle = theme.ink;
    ctx.fillText(clipText(ctx, value, cellW - 32), x, y + 34);
  });
  return y + stripH;
}

function drawPartyCard(
  paper: Paper,
  x: number,
  y: number,
  w: number,
  h: number,
  items: StackItem[]
) {
  const { ctx, theme } = paper;
  fillRoundRect(ctx, x, y, w, h, theme.radius, theme.surface);
  traceRoundRect(ctx, x, y, w, h, theme.radius);
  ctx.strokeStyle = theme.rule;
  ctx.lineWidth = theme.id === "swiss-minimal" ? 1.25 : 1;
  ctx.stroke();
  drawStack(ctx, items, x + 16, y + 14, w - 32, y + h - 14);
}

function drawParties(paper: Paper, y: number): number {
  const { width, theme, data } = paper;
  const pad = 64;
  const gap = 16;
  const cardH = 220;
  const cardW = (width - pad * 2 - gap) / 2;
  const fromTitle = data.creator.businessName.trim() || data.creator.name.trim() || "Creator";
  const person = data.creator.name.trim();
  const billTitle = data.sponsor.brandName.trim() || "Client";

  drawPartyCard(paper, pad, y, cardW, cardH, [
    { text: "BILLED BY", font: `700 11px ${MONO}`, color: theme.accent, lineHeight: 14, maxLines: 1, gap: 8 },
    { text: fromTitle, font: `700 18px ${SANS}`, color: theme.ink, lineHeight: 22, maxLines: 2, gap: 4 },
    {
      text: person && person.toLowerCase() !== fromTitle.toLowerCase() ? person : "",
      font: `500 14px ${SANS}`,
      color: theme.muted,
      lineHeight: 18,
      maxLines: 1,
      gap: 6,
    },
    { text: data.creator.address.trim(), font: `500 14px ${SANS}`, color: theme.muted, lineHeight: 18, maxLines: 3, gap: 6 },
    { text: data.creator.email.trim(), font: `500 13px ${MONO}`, color: theme.subtle, lineHeight: 16, maxLines: 1, gap: 2 },
    {
      text: data.creator.taxId.trim() ? `Tax ID ${data.creator.taxId.trim()}` : "",
      font: `500 13px ${MONO}`,
      color: theme.subtle,
      lineHeight: 16,
      maxLines: 1,
      gap: 0,
    },
  ]);

  drawPartyCard(paper, pad + cardW + gap, y, cardW, cardH, [
    { text: "BILL TO", font: `700 11px ${MONO}`, color: theme.accent, lineHeight: 14, maxLines: 1, gap: 8 },
    { text: billTitle, font: `700 18px ${SANS}`, color: theme.ink, lineHeight: 22, maxLines: 2, gap: 4 },
    { text: data.sponsor.contactPerson.trim(), font: `500 14px ${SANS}`, color: theme.muted, lineHeight: 18, maxLines: 1, gap: 6 },
    { text: data.sponsor.billingEmail.trim(), font: `500 13px ${MONO}`, color: theme.subtle, lineHeight: 16, maxLines: 2, gap: 6 },
    {
      text: data.sponsor.poNumber.trim() ? `PO ${data.sponsor.poNumber.trim()}` : "",
      font: `500 13px ${MONO}`,
      color: theme.subtle,
      lineHeight: 16,
      maxLines: 1,
      gap: 0,
    },
  ]);

  return y + cardH;
}

interface TableColumns {
  descX: number;
  descW: number;
  qtyRight: number;
  rateRight: number;
  taxRight: number;
  discRight: number;
  amountRight: number;
}

function tableColumns(x: number, tableW: number): TableColumns {
  const left = x + 14;
  const right = x + tableW - 14;
  const gap = 12;
  const amountRight = right;
  const discRight = amountRight - 148 - gap;
  const taxRight = discRight - 64 - gap;
  const rateRight = taxRight - 64 - gap;
  const qtyRight = rateRight - 128 - gap;
  const descW = Math.max(80, qtyRight - 52 - gap - left);
  return { descX: left, descW, qtyRight, rateRight, taxRight, discRight, amountRight };
}

function drawTable(paper: Paper, y: number): number {
  const { ctx, width, theme, data, summary } = paper;
  const pad = 64;
  const tableX = pad;
  const tableW = width - pad * 2;
  const headerH = 36;
  const rowH = data.items.length > 8 ? 44 : 54;
  const rowCount = Math.max(data.items.length, 1);
  const tableH = headerH + rowCount * rowH;
  const cols = tableColumns(tableX, tableW);

  ctx.save();
  traceRoundRect(ctx, tableX, y, tableW, tableH, theme.radius);
  ctx.clip();
  ctx.fillStyle = theme.accent;
  ctx.fillRect(tableX, y, tableW, headerH);
  data.items.forEach((_, index) => {
    if (index % 2 === 1) {
      ctx.fillStyle = withAlpha(theme.accent, theme.id === "obsidian" ? 0.1 : 0.06);
      ctx.fillRect(tableX, y + headerH + index * rowH, tableW, rowH);
    }
  });
  ctx.restore();

  traceRoundRect(ctx, tableX, y, tableW, tableH, theme.radius);
  ctx.strokeStyle = theme.rule;
  ctx.lineWidth = theme.id === "swiss-minimal" ? 1.25 : 1;
  ctx.stroke();

  ctx.textBaseline = "middle";
  ctx.font = `700 11px ${MONO}`;
  ctx.fillStyle = theme.accentInk;
  const headerY = y + headerH / 2;
  ctx.textAlign = "left";
  ctx.fillText("DELIVERABLE", cols.descX, headerY);
  ctx.textAlign = "right";
  ctx.fillText("QTY", cols.qtyRight, headerY);
  ctx.fillText("RATE", cols.rateRight, headerY);
  ctx.fillText("TAX", cols.taxRight, headerY);
  ctx.fillText("DISC", cols.discRight, headerY);
  ctx.fillText("AMOUNT", cols.amountRight, headerY);

  if (data.items.length === 0) {
    ctx.textAlign = "left";
    ctx.font = `500 15px ${SANS}`;
    ctx.fillStyle = theme.muted;
    ctx.fillText("Add a deliverable to build this invoice.", cols.descX, y + headerH + rowH / 2);
  }

  data.items.forEach((item, index) => {
    const amounts = summary.lines[index];
    const rowY = y + headerH + index * rowH + rowH / 2;
    ctx.textAlign = "left";
    ctx.font = `600 15px ${SANS}`;
    ctx.fillStyle = theme.ink;
    const label = item.description.trim() || "Untitled deliverable";
    ctx.fillText(clipText(ctx, label, cols.descW), cols.descX, rowY);

    ctx.textAlign = "right";
    ctx.font = `500 14px ${MONO}`;
    ctx.fillStyle = theme.muted;
    ctx.fillText(formatQty(item.qty), cols.qtyRight, rowY);
    ctx.fillText(formatMoney(item.rate, data.meta.currency), cols.rateRight, rowY);
    ctx.fillText(formatPercent(item.taxPercent), cols.taxRight, rowY);
    ctx.fillText(formatPercent(item.discountPercent), cols.discRight, rowY);
    ctx.font = `600 14px ${MONO}`;
    ctx.fillStyle = theme.ink;
    ctx.fillText(formatMoney(amounts?.total ?? 0, data.meta.currency), cols.amountRight, rowY);
  });

  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  let next = y + tableH;
  if (summary.discount > 0 || summary.tax > 0) {
    next += 10;
    ctx.font = `500 12px ${SANS}`;
    ctx.fillStyle = theme.subtle;
    ctx.fillText("Tax is calculated after each line discount.", pad, next);
    next += 16;
  }
  return next;
}

function drawTotals(paper: Paper, y: number): number {
  const { ctx, width, theme, data, summary } = paper;
  const pad = 64;
  const boxW = 320;
  const boxX = width - pad - boxW;
  const rows: Array<{ label: string; value: string }> = [
    { label: "Subtotal", value: formatMoney(summary.subtotal, data.meta.currency) },
  ];
  if (summary.discount > 0) {
    rows.push({
      label: "Discount",
      value: `−${formatMoney(summary.discount, data.meta.currency)}`,
    });
  }
  if (summary.tax > 0) {
    rows.push({ label: "Tax", value: formatMoney(summary.tax, data.meta.currency) });
  }

  const rowH = 26;
  const barH = 54;
  const blockH = rows.length * rowH + 10 + barH;
  const message =
    data.meta.status === "PAID"
      ? "Paid in full. Thank you for the partnership."
      : data.meta.status === "DRAFT"
        ? "Draft only. This invoice has not been issued."
        : `Amount due by ${formatDisplayDate(data.meta.dueDate)}.`;
  const messageW = boxX - pad - 24;
  ctx.font = `500 16px ${SANS}`;
  const messageLines = takeLines(ctx, message, messageW, 3);
  const messageTop = y + Math.max(0, (blockH - messageLines.length * 22) / 2);
  ctx.fillStyle = theme.ink;
  messageLines.forEach((line, index) => {
    ctx.fillText(line, pad, messageTop + index * 22);
  });

  rows.forEach((row, index) => {
    const rowY = y + index * rowH + 8;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.font = `500 14px ${SANS}`;
    ctx.fillStyle = theme.muted;
    ctx.fillText(row.label, boxX, rowY);
    ctx.textAlign = "right";
    ctx.font = `600 14px ${MONO}`;
    ctx.fillStyle = theme.ink;
    ctx.fillText(row.value, width - pad, rowY);
  });

  const barY = y + rows.length * rowH + 10;
  fillRoundRect(ctx, boxX, barY, boxW, barH, theme.radius === 0 ? 0 : 8, theme.accent);
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = theme.accentInk;
  ctx.font = `700 12px ${MONO}`;
  ctx.fillText(`TOTAL  ${data.meta.currency}`, boxX + 16, barY + barH / 2);
  ctx.textAlign = "right";
  ctx.font = `700 20px ${MONO}`;
  const amount = formatMoney(summary.total, data.meta.currency);
  if (ctx.measureText(amount).width > boxW * 0.58) {
    ctx.font = `700 15px ${MONO}`;
  }
  ctx.fillText(amount, boxX + boxW - 16, barY + barH / 2);
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  return y + blockH;
}

function drawNoteCard(
  paper: Paper,
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  body: string
) {
  const { ctx, theme } = paper;
  fillRoundRect(ctx, x, y, w, h, theme.radius, theme.surface);
  traceRoundRect(ctx, x, y, w, h, theme.radius);
  ctx.strokeStyle = theme.rule;
  ctx.lineWidth = theme.id === "swiss-minimal" ? 1.25 : 1;
  ctx.stroke();
  ctx.fillStyle = theme.accent;
  ctx.font = `700 11px ${MONO}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(title, x + 14, y + 12);
  ctx.font = `500 13.5px ${SANS}`;
  ctx.fillStyle = theme.ink;
  const maxLines = Math.max(1, Math.floor((h - 44) / 18));
  const lines = takeLines(ctx, body, w - 28, maxLines);
  lines.forEach((line, index) => {
    ctx.fillText(line, x + 14, y + 32 + index * 18);
  });
}

function drawNotes(paper: Paper, y: number, maxBottom: number) {
  const { width, data } = paper;
  const payment = data.paymentInstructions.trim();
  const terms = data.terms.trim();
  if ((!payment && !terms) || y > maxBottom - 72) return;
  const pad = 64;
  const gap = 16;
  const available = maxBottom - y;
  const height = Math.min(168, available);
  if (payment && terms) {
    const cardW = (width - pad * 2 - gap) / 2;
    drawNoteCard(paper, pad, y, cardW, height, "PAYMENT", payment);
    drawNoteCard(paper, pad + cardW + gap, y, cardW, height, "TERMS & USAGE RIGHTS", terms);
    return;
  }
  drawNoteCard(
    paper,
    pad,
    y,
    width - pad * 2,
    height,
    payment ? "PAYMENT" : "TERMS & USAGE RIGHTS",
    payment || terms
  );
}

function drawFooter(paper: Paper) {
  const { ctx, width, height, theme, data } = paper;
  const pad = 64;
  const footerTop = height - 42;
  ctx.strokeStyle = theme.rule;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad, footerTop);
  ctx.lineTo(width - pad, footerTop);
  ctx.stroke();
  const dims = getInvoicePageDimensions(data.pageFormat);
  const left = [data.creator.businessName.trim() || data.creator.name.trim(), data.creator.email.trim()]
    .filter(Boolean)
    .join("   ·   ");
  const right = [data.meta.invoiceNumber.trim(), dims.label, "1 / 1"].filter(Boolean).join("   ·   ");
  ctx.font = `500 12px ${MONO}`;
  ctx.fillStyle = theme.subtle;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(clipText(ctx, left || "Sponsor invoice", width * 0.55), pad, footerTop + 22);
  ctx.textAlign = "right";
  ctx.fillText(clipText(ctx, right, width * 0.4), width - pad, footerTop + 22);
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
}

function drawWatermark(paper: Paper) {
  const { ctx, width, height, theme, data } = paper;
  if (data.meta.status === "UNPAID") return;
  ctx.save();
  ctx.translate(width / 2, height / 2 + 30);
  ctx.rotate(-0.45);
  ctx.font = `700 128px ${theme.displayFont}`;
  ctx.fillStyle = data.meta.status === "PAID" ? stampColor(paper) : theme.ink;
  ctx.globalAlpha = theme.id === "obsidian" ? 0.07 : 0.05;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(data.meta.status, 0, 0);
  ctx.restore();
}

/**
 * Rasterizes the invoice. `scale` 1 is the on-screen preview.
 * `scale` 2 is a 300 dpi A4 or US Letter bitmap for PNG and PDF export.
 */
export function renderSponsorInvoiceCanvas(
  data: SponsorInvoiceData,
  assets: SponsorInvoiceAssets = {},
  scale = 1
): HTMLCanvasElement {
  const dims = getInvoicePageDimensions(data.pageFormat);
  const canvas = document.createElement("canvas");
  const safeScale = scale === INVOICE_EXPORT_SCALE ? INVOICE_EXPORT_SCALE : 1;
  canvas.width = dims.width * safeScale;
  canvas.height = dims.height * safeScale;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable.");
  ctx.setTransform(safeScale, 0, 0, safeScale, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const theme = resolveInvoiceTheme(data);
  const paper: Paper = {
    ctx,
    width: dims.width,
    height: dims.height,
    theme,
    data,
    summary: summarizeInvoice(data.items),
    logo: drawableLogo(assets.logoImage) ? assets.logoImage : null,
  };

  const background = ctx.createLinearGradient(0, 0, 0, dims.height);
  background.addColorStop(0, theme.bg);
  background.addColorStop(1, theme.bgEnd);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, dims.width, dims.height);
  ctx.fillStyle = theme.accent;
  ctx.fillRect(0, 0, dims.width, theme.id === "swiss-minimal" ? 12 : 8);
  if (theme.id === "warm-editorial") {
    ctx.fillStyle = theme.ink;
    ctx.fillRect(0, 8, dims.width, 1.5);
  }
  drawWatermark(paper);

  let y = 36;
  y = drawHeader(paper, y);
  y += 18;
  y = drawMetaStrip(paper, y);
  y += 16;
  y = drawParties(paper, y);
  y += 20;
  y = drawTable(paper, y);
  y += 18;
  y = drawTotals(paper, y);
  y += 16;
  const notesTop = Math.max(y, dims.height - 56 - 168);
  drawNotes(paper, notesTop, dims.height - 56);
  drawFooter(paper);
  return canvas;
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(",")[1] ?? "";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

/**
 * Pure browser-side PDF 1.4 writer. The invoice page is one JPEG XObject
 * sized to exact A4 or US Letter points.
 */
export function buildSponsorInvoicePdfBlob(
  data: SponsorInvoiceData,
  assets: SponsorInvoiceAssets = {}
): Blob {
  const dims = getInvoicePageDimensions(data.pageFormat);
  const canvas = renderSponsorInvoiceCanvas(data, assets, INVOICE_EXPORT_SCALE);
  const jpegBytes = dataUrlToBytes(canvas.toDataURL("image/jpeg", 0.93));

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

  offsets[1] = byteOffset;
  pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  offsets[2] = byteOffset;
  pushStr("2 0 obj\n<< /Type /Pages /Kids [5 0 R] /Count 1 >>\nendobj\n");

  offsets[3] = byteOffset;
  pushStr(
    `3 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr("\nendstream\nendobj\n");

  const streamData = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
  const streamBytes = encoder.encode(streamData);
  offsets[4] = byteOffset;
  pushStr(`4 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`);
  pushBytes(streamBytes);
  pushStr("endstream\nendobj\n");

  offsets[5] = byteOffset;
  pushStr(
    `5 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 3 0 R >> >> /Contents 4 0 R >>\nendobj\n`
  );

  const xrefOffset = byteOffset;
  const totalObjects = 5;
  pushStr(`xref\n0 ${totalObjects + 1}\n`);
  pushStr("0000000000 65535 f \n");
  for (let id = 1; id <= totalObjects; id += 1) {
    const off = String(offsets[id] ?? 0).padStart(10, "0");
    pushStr(`${off} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  );

  return new Blob(chunks as BlobPart[], { type: "application/pdf" });
}
