import QRCode from "qrcode";

export interface NamingConvention {
  lowercase: boolean;
  replaceSpaces: boolean;
  spaceSeparator: "hyphen" | "underscore";
  stripTrailingSlash: boolean;
}

export const DEFAULT_NAMING: NamingConvention = {
  lowercase: true,
  replaceSpaces: true,
  spaceSeparator: "hyphen",
  stripTrailingSlash: true,
};

export interface UtmFields {
  source: string;
  medium: string;
  campaign: string;
  term: string;
  content: string;
  utmId: string;
}

export interface UtmDraft extends UtmFields {
  destination: string;
}

export interface BuiltUtmLink extends UtmFields {
  url: string;
  destination: string;
}

export interface ChannelPreset {
  id: string;
  label: string;
  source: string;
  medium: string;
  hint: string;
}

export const CHANNEL_PRESETS: readonly ChannelPreset[] = [
  {
    id: "youtube-description",
    label: "YouTube Description",
    source: "youtube",
    medium: "description",
    hint: "Links under the video",
  },
  {
    id: "newsletter-sponsor",
    label: "Newsletter Sponsor",
    source: "newsletter",
    medium: "sponsor",
    hint: "Sponsor clicks from an email",
  },
  {
    id: "x-bio",
    label: "X Bio",
    source: "x",
    medium: "bio",
    hint: "The link in a profile bio",
  },
  {
    id: "instagram-story",
    label: "Instagram Story",
    source: "instagram",
    medium: "story",
    hint: "Story sticker or link",
  },
  {
    id: "podcast-show-notes",
    label: "Podcast Show Notes",
    source: "podcast",
    medium: "show-notes",
    hint: "Links in the episode notes",
  },
  {
    id: "linkedin-post",
    label: "LinkedIn Post",
    source: "linkedin",
    medium: "post",
    hint: "Clicks from a post or article",
  },
];

export interface BulkUtmLink extends BuiltUtmLink {
  presetId: string;
  label: string;
}

export type UtmBuildResult =
  | { ok: true; error: null; warnings: string[]; link: BuiltUtmLink }
  | { ok: false; error: string; warnings: []; link: null };

export interface BulkBuildResult {
  error: string | null;
  warnings: string[];
  links: BulkUtmLink[];
}

export type ParsedCampaignUrl =
  | {
      ok: true;
      destination: string;
      utmCount: number;
      preserved: Array<{ key: string; value: string }>;
    } & UtmFields
  | { ok: false; error: string };

export interface UtmLinkRecord extends UtmFields {
  label: string;
  url: string;
  destination: string;
  notes: string;
  tags: string[];
  savedAt: number | null;
}

export interface SavedUtmLink extends UtmLinkRecord {
  id: string;
  savedAt: number;
}

const STORAGE_KEY = "creatorbench:utm-builder";
const CHANGE_EVENT = "creatorbench:utm-builder-change";
const LIBRARY_LIMIT = 200;
const EMPTY_LIBRARY: SavedUtmLink[] = [];

const UTM_KEY_TO_FIELD: Record<string, keyof UtmFields> = {
  utm_source: "source",
  utm_medium: "medium",
  utm_campaign: "campaign",
  utm_term: "term",
  utm_content: "content",
  utm_id: "utmId",
};

const FIELD_ORDER: ReadonlyArray<readonly [keyof UtmFields, string]> = [
  ["source", "utm_source"],
  ["medium", "utm_medium"],
  ["campaign", "utm_campaign"],
  ["term", "utm_term"],
  ["content", "utm_content"],
  ["utmId", "utm_id"],
];

let cachedRaw: string | null = null;
let cachedLibrary: SavedUtmLink[] = EMPTY_LIBRARY;

export function applyNaming(value: string, rules: NamingConvention): string {
  let next = value.trim();
  if (rules.lowercase) next = next.toLowerCase();
  if (!rules.replaceSpaces) return next;

  const separator = rules.spaceSeparator === "underscore" ? "_" : "-";
  next = next.replace(/\s+/g, separator);
  if (separator === "-") return next.replace(/-+/g, "-").replace(/^-+|-+$/g, "");
  return next.replace(/_+/g, "_").replace(/^_+|_+$/g, "");
}

export function matchChannelPreset(source: string, medium: string): ChannelPreset | null {
  const left = canonicalToken(source);
  const right = canonicalToken(medium);
  if (!left || !right) return null;
  return CHANNEL_PRESETS.find((preset) => preset.source === left && preset.medium === right) ?? null;
}

export function parseCampaignUrl(input: string): ParsedCampaignUrl {
  const located = parseHttpUrl(input);
  if ("error" in located) return { ok: false, error: located.error };

  const read = readParams(located.url);
  return {
    ok: true,
    destination: hrefFrom(located.url, queryString(toPairs(read.preserved)), false),
    utmCount: read.utmCount,
    preserved: read.preserved,
    ...read.fields,
  };
}

export function buildUtmLink(draft: UtmDraft, rules: NamingConvention): UtmBuildResult {
  const located = parseHttpUrl(draft.destination);
  if ("error" in located) return { ok: false, error: located.error, warnings: [], link: null };

  const url = located.url;
  const read = readParams(url);
  if (rules.stripTrailingSlash) stripTrailingPathSlash(url);
  const named = nameFields(draft, rules);
  const destination = hrefFrom(url, queryString(toPairs(read.preserved)), rules.stripTrailingSlash);
  const href = hrefFrom(url, trackedQuery(named, read.preserved), rules.stripTrailingSlash);

  return {
    ok: true,
    error: null,
    warnings: collectWarnings(named, href),
    link: { url: href, destination, ...named },
  };
}

export function buildChannelBundle(
  draft: Pick<UtmDraft, "destination" | "campaign" | "term" | "content" | "utmId">,
  presetIds: readonly string[],
  rules: NamingConvention,
): BulkBuildResult {
  const wanted = new Set(presetIds);
  const links: BulkUtmLink[] = [];
  let warnings: string[] = [];

  for (const preset of CHANNEL_PRESETS) {
    if (!wanted.has(preset.id)) continue;
    const result = buildUtmLink(
      {
        destination: draft.destination,
        source: preset.source,
        medium: preset.medium,
        campaign: draft.campaign,
        term: draft.term,
        content: draft.content,
        utmId: draft.utmId,
      },
      rules,
    );
    if (!result.ok) return { error: result.error, warnings: [], links: [] };
    if (!links.length) warnings = result.warnings;
    links.push({ ...result.link, presetId: preset.id, label: preset.label });
  }

  return { error: null, warnings, links };
}

export function formatPlainLinkList(links: readonly { label: string; url: string }[]): string {
  return links.map((link) => `${link.label}\n${link.url}`).join("\n\n");
}

export function linksToCsv(links: readonly UtmLinkRecord[]): string {
  const header = [
    "Label",
    "URL",
    "Destination",
    "Source",
    "Medium",
    "Campaign",
    "Term",
    "Content",
    "Campaign ID",
    "Notes",
    "Tags",
    "Saved at",
  ];
  const rows = links.map((link) =>
    [
      link.label,
      link.url,
      link.destination,
      link.source,
      link.medium,
      link.campaign,
      link.term,
      link.content,
      link.utmId,
      link.notes,
      link.tags.join("; "),
      link.savedAt === null ? "" : new Date(link.savedAt).toISOString(),
    ]
      .map(csvCell)
      .join(","),
  );
  return `\uFEFF${[header.join(","), ...rows, ""].join("\r\n")}`;
}

export function linksToMarkdown(links: readonly UtmLinkRecord[]): string {
  const lines = ["# Campaign links", ""];
  for (const link of links) {
    const label = escapeMarkdownText(link.label.trim() || "Link");
    const meta = [link.source, link.medium, link.campaign].filter(Boolean).map(escapeMarkdownText).join(" · ");
    lines.push(`- [${label}](${markdownHref(link.url)})${meta ? ` — ${meta}` : ""}`);
    const notes = link.notes.replace(/\s+/g, " ").trim();
    if (notes) lines.push(`  - ${escapeMarkdownText(notes)}`);
    if (link.tags.length) {
      lines.push(`  - Tags: ${link.tags.map((tag) => `#${escapeMarkdownText(tag.replace(/\s+/g, "-"))}`).join(" ")}`);
    }
  }
  lines.push("");
  return lines.join("\n");
}

export function fileSlug(value: string): string {
  const slug = applyNaming(value, {
    lowercase: true,
    replaceSpaces: true,
    spaceSeparator: "hyphen",
    stripTrailingSlash: true,
  })
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return slug || "utm-links";
}

export function normalizeTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  const next: string[] = [];
  for (const tag of tags) {
    const clean = tag.trim().replace(/\s+/g, " ").slice(0, 32);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    next.push(clean);
    if (next.length === 12) break;
  }
  return next;
}

export function parseTags(input: string): string[] {
  return normalizeTags(input.split(/[,#]/));
}

export function createSavedLink(input: Omit<SavedUtmLink, "id" | "savedAt">): SavedUtmLink {
  return {
    id: crypto.randomUUID(),
    savedAt: Date.now(),
    label: input.label.trim().slice(0, 80) || "Custom",
    url: input.url,
    destination: input.destination,
    source: input.source.slice(0, 200),
    medium: input.medium.slice(0, 200),
    campaign: input.campaign.slice(0, 200),
    term: input.term.slice(0, 200),
    content: input.content.slice(0, 200),
    utmId: input.utmId.slice(0, 200),
    notes: input.notes.trim().slice(0, 500),
    tags: normalizeTags(input.tags),
  };
}

export function upsertSavedLinks(existing: readonly SavedUtmLink[], incoming: readonly SavedUtmLink[]): SavedUtmLink[] {
  const now = Date.now();
  const previousByUrl = new Map(existing.map((link) => [link.url, link]));
  const incomingUrls = new Set(incoming.map((link) => link.url));
  const merged = incoming.map((item, index) => ({
    ...item,
    id: previousByUrl.get(item.url)?.id ?? item.id,
    savedAt: now + (incoming.length - index),
  }));
  const rest = existing.filter((link) => !incomingUrls.has(link.url));
  return [...merged, ...rest].sort((a, b) => b.savedAt - a.savedAt).slice(0, LIBRARY_LIMIT);
}

export function filterSavedLinks(
  links: readonly SavedUtmLink[],
  query: string,
  tag: string | null,
): SavedUtmLink[] {
  const needle = query.trim().toLowerCase();
  const tagKey = tag?.trim().toLowerCase() || null;
  return links.filter((link) => {
    if (tagKey && !link.tags.some((item) => item.toLowerCase() === tagKey)) return false;
    if (!needle) return true;
    const haystack = [
      link.label,
      link.url,
      link.destination,
      link.notes,
      link.campaign,
      link.source,
      link.medium,
      link.term,
      link.content,
      link.utmId,
      ...link.tags,
    ]
      .join("\n")
      .toLowerCase();
    return haystack.includes(needle);
  });
}

export function collectTags(links: readonly SavedUtmLink[]): string[] {
  const seen = new Map<string, string>();
  for (const link of links) {
    for (const tag of link.tags) {
      const key = tag.toLowerCase();
      if (!seen.has(key)) seen.set(key, tag);
    }
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

export function getUtmLibraryServerSnapshot(): SavedUtmLink[] {
  return EMPTY_LIBRARY;
}

export function getUtmLibrarySnapshot(): SavedUtmLink[] {
  if (typeof window === "undefined") return EMPTY_LIBRARY;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedLibrary;
    cachedRaw = raw;
    cachedLibrary = raw ? parseStoredLibrary(raw) : EMPTY_LIBRARY;
    return cachedLibrary;
  } catch {
    return EMPTY_LIBRARY;
  }
}

export function subscribeUtmLibrary(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};

  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) onStoreChange();
  };

  window.addEventListener("storage", onStorage);
  window.addEventListener(CHANGE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CHANGE_EVENT, onStoreChange);
  };
}

export function writeUtmLibrary(links: readonly SavedUtmLink[]): boolean {
  if (typeof window === "undefined") return false;
  const next = [...links].sort((a, b) => b.savedAt - a.savedAt).slice(0, LIBRARY_LIMIT);
  try {
    const serialized = JSON.stringify(next);
    window.localStorage.setItem(STORAGE_KEY, serialized);
    cachedRaw = serialized;
    cachedLibrary = next.length ? next : EMPTY_LIBRARY;
    window.dispatchEvent(new Event(CHANGE_EVENT));
    return true;
  } catch {
    return false;
  }
}

export async function renderUtmQr(url: string): Promise<string> {
  const value = url.trim();
  if (!value) throw new Error("Missing URL");

  const base = {
    margin: 2,
    width: 440,
    color: { dark: "#110F0E", light: "#FFFFFF" },
  };
  try {
    return await QRCode.toDataURL(value, { ...base, errorCorrectionLevel: "M" });
  } catch {
    return QRCode.toDataURL(value, { ...base, errorCorrectionLevel: "L" });
  }
}

function canonicalToken(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function emptyFields(): UtmFields {
  return { source: "", medium: "", campaign: "", term: "", content: "", utmId: "" };
}

function nameFields(fields: UtmFields, rules: NamingConvention): UtmFields {
  return {
    source: applyNaming(fields.source, rules),
    medium: applyNaming(fields.medium, rules),
    campaign: applyNaming(fields.campaign, rules),
    term: applyNaming(fields.term, rules),
    content: applyNaming(fields.content, rules),
    utmId: applyNaming(fields.utmId, rules),
  };
}

function parseHttpUrl(input: string): { url: URL } | { error: string } {
  const trimmed = input.trim();
  if (!trimmed) return { error: "Paste a destination URL to start." };
  if (trimmed.length > 8000) return { error: "That URL is too long to build from." };

  let candidate = trimmed;
  if (candidate.startsWith("//")) candidate = `https:${candidate}`;
  else if (!/^[a-z][a-z\d+.-]*:/i.test(candidate)) candidate = `https://${candidate}`;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return { error: "That doesn't look like a valid web address." };
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { error: "Use an http or https link." };
  }
  if (url.username || url.password) {
    return { error: "Remove the username and password from this URL first." };
  }
  if (!isUsableHost(url.hostname)) {
    return { error: "That doesn't look like a valid web address." };
  }
  return { url };
}

function isUsableHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (!host || host === ".") return false;
  if (host === "localhost") return true;
  if (host.includes(":")) return true;
  return host.includes(".") && /[a-z0-9]/.test(host);
}

function readParams(url: URL): {
  fields: UtmFields;
  utmCount: number;
  preserved: Array<{ key: string; value: string }>;
} {
  const fields = emptyFields();
  const preserved: Array<{ key: string; value: string }> = [];
  const drop: string[] = [];

  url.searchParams.forEach((value, key) => {
    const field = UTM_KEY_TO_FIELD[key.toLowerCase()];
    if (!field) {
      preserved.push({ key, value });
      return;
    }
    if (!fields[field]) fields[field] = value;
    drop.push(key);
  });

  for (const key of new Set(drop)) url.searchParams.delete(key);
  const utmCount = FIELD_ORDER.filter(([field]) => fields[field]).length;
  return { fields, utmCount, preserved };
}

function stripTrailingPathSlash(url: URL): void {
  if (url.pathname.length > 1 && url.pathname.endsWith("/")) {
    url.pathname = url.pathname.replace(/\/+$/, "") || "/";
  }
}

function toPairs(items: ReadonlyArray<{ key: string; value: string }>): Array<[string, string]> {
  return items.map((item) => [item.key, item.value]);
}

function queryString(pairs: ReadonlyArray<readonly [string, string]>): string {
  const params = new URLSearchParams();
  for (const [key, value] of pairs) params.append(key, value);
  return params.toString().replaceAll("+", "%20");
}

function trackedQuery(fields: UtmFields, preserved: ReadonlyArray<{ key: string; value: string }>): string {
  const pairs: Array<[string, string]> = [];
  for (const [field, key] of FIELD_ORDER) {
    if (fields[field]) pairs.push([key, fields[field]]);
  }
  for (const item of preserved) pairs.push([item.key, item.value]);
  return queryString(pairs);
}

function hrefFrom(url: URL, query: string, stripRootSlash: boolean): string {
  const search = query ? `?${query}` : "";
  const href = `${url.origin}${url.pathname}${search}${url.hash}`;
  if (!stripRootSlash) return href;
  return href.replace(/^(https?:\/\/[^/?#]+)\/(?=[?#]|$)/, "$1");
}

function collectWarnings(fields: UtmFields, href: string): string[] {
  const warnings: string[] = [];
  const missing = [
    !fields.source ? "a source" : "",
    !fields.medium ? "a medium" : "",
    !fields.campaign ? "a campaign" : "",
  ].filter(Boolean);
  if (missing.length) warnings.push(`Add ${formatJoined(missing)} before you share this link.`);
  if (FIELD_ORDER.some(([field]) => fields[field].length > 100)) {
    warnings.push("Keep each parameter under 100 characters so analytics can store it.");
  }
  if (href.length > 2000) warnings.push("This link is over 2,000 characters and may be cut off by some apps.");
  return warnings;
}

function formatJoined(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

function csvCell(value: string): string {
  const guarded = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${guarded.replaceAll('"', '""')}"`;
}

function escapeMarkdownText(value: string): string {
  return value.replace(/[\\[\]]/g, "\\$&");
}

function markdownHref(url: string): string {
  return url.replaceAll(" ", "%20").replaceAll("(", "%28").replaceAll(")", "%29");
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password;
  } catch {
    return false;
  }
}

function parseStoredLibrary(raw: string): SavedUtmLink[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return EMPTY_LIBRARY;
    const links = parsed.flatMap((item) => {
      const link = readSavedLink(item);
      return link ? [link] : [];
    });
    links.sort((a, b) => b.savedAt - a.savedAt);
    return links.slice(0, LIBRARY_LIMIT);
  } catch {
    return EMPTY_LIBRARY;
  }
}

function readSavedLink(value: unknown): SavedUtmLink | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (typeof record.id !== "string" || record.id.length < 1 || record.id.length > 80) return null;
  if (typeof record.url !== "string" || record.url.length > 8000 || !isHttpUrl(record.url)) return null;
  if (typeof record.savedAt !== "number" || !Number.isFinite(record.savedAt)) return null;
  if (!Array.isArray(record.tags) || record.tags.some((tag) => typeof tag !== "string")) return null;

  const text: Partial<Record<keyof UtmLinkRecord, string>> = {};
  const keys = ["label", "destination", "source", "medium", "campaign", "term", "content", "utmId", "notes"] as const;
  for (const key of keys) {
    const item = record[key];
    if (typeof item !== "string") return null;
    text[key] = item;
  }

  const destination = text.destination ?? "";
  if (!destination || destination.length > 8000 || !isHttpUrl(destination)) return null;

  return {
    id: record.id,
    savedAt: record.savedAt,
    url: record.url,
    label: (text.label ?? "").slice(0, 80) || "Custom",
    destination,
    source: (text.source ?? "").slice(0, 200),
    medium: (text.medium ?? "").slice(0, 200),
    campaign: (text.campaign ?? "").slice(0, 200),
    term: (text.term ?? "").slice(0, 200),
    content: (text.content ?? "").slice(0, 200),
    utmId: (text.utmId ?? "").slice(0, 200),
    notes: (text.notes ?? "").slice(0, 500),
    tags: normalizeTags(record.tags as string[]),
  };
}
