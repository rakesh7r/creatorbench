export const PINNED_COMMENT_VAULT_KEY = "creatorbench:yt-pinned-comment-kit:vault:v1";

export const PINNED_COMMENT_GOALS = [
  { template: "debate", label: "Spark Replies" },
  { template: "binge", label: "Binge Next Video" },
  { template: "resource", label: "Lead Magnet / Newsletter" },
  { template: "affiliate", label: "Affiliate / Gear Drop" },
] as const;

export type CommentTemplateId = (typeof PINNED_COMMENT_GOALS)[number]["template"] | "timestamps";
export type CommentFields = Record<string, string>;
export type CommentPreviewDevice = "mobile" | "desktop";

interface TemplateField {
  id: string;
  label: string;
  placeholder?: string;
  initial?: string;
  multiline?: boolean;
  optional?: boolean;
}

interface CommentTemplate {
  framework: string;
  fields: TemplateField[];
  lines: string[];
}

const RESOURCE_FRAMEWORK = "Resource / Lead-Magnet Drop";

export const PINNED_COMMENT_TEMPLATES: Record<CommentTemplateId, CommentTemplate> = {
  debate: {
    framework: "Debate / Question Starter",
    fields: [
      { id: "question", label: "Opening question", initial: "What would you improve first: your lighting or your audio?" },
      { id: "prompt", label: "Reply prompt", initial: "Pick one and tell me why. I’ll share my pick in the replies.", optional: true },
    ],
    lines: ["{question}", "{prompt}"],
  },
  binge: {
    framework: "Next-Video Binge Bridge",
    fields: [
      { id: "hook", label: "Why watch next?", initial: "Want to put this setup to work on your next shoot?" },
      { id: "title", label: "Next video title", placeholder: "My 10-minute lighting setup" },
      { id: "link", label: "Next video URL", placeholder: "https://youtu.be/…" },
    ],
    lines: ["{hook}", "Watch next → {title}", "{link}"],
  },
  resource: {
    framework: RESOURCE_FRAMEWORK,
    fields: [
      { id: "resource", label: "Resource or newsletter", placeholder: "The shoot-day checklist" },
      { id: "link", label: "Resource or signup URL", placeholder: "https://…" },
      { id: "benefit", label: "What viewers get", placeholder: "A one-page checklist to use before you hit record.", optional: true },
    ],
    lines: ["Get {resource} → {link}", "{benefit}"],
  },
  affiliate: {
    framework: RESOURCE_FRAMEWORK,
    fields: [
      { id: "gear", label: "Featured gear", placeholder: "The desk mic I used in this video" },
      { id: "link", label: "Gear URL", placeholder: "https://…" },
      { id: "disclosure", label: "Affiliate disclosure", initial: "I may earn a commission if you buy through this link.", optional: true },
    ],
    lines: ["{gear}", "{disclosure}", "{link}"],
  },
  timestamps: {
    framework: "Timestamp Highlights",
    fields: [
      { id: "intro", label: "Opening line", initial: "Jump to the part you need:" },
      { id: "highlights", label: "Highlights, one per line", initial: "0:42 Lighting setup\n3:18 Audio comparison\n6:05 Final results", multiline: true },
      { id: "prompt", label: "Reply prompt", initial: "Which part should I cover in more detail next?", optional: true },
    ],
    lines: ["{intro}", "{highlights}", "{prompt}"],
  },
};

export function initialCommentFields(template: CommentTemplateId): CommentFields {
  return Object.fromEntries(PINNED_COMMENT_TEMPLATES[template].fields.map(({ id, initial }) => [id, initial ?? ""]));
}

export function buildPinnedComment(template: CommentTemplateId, fields: CommentFields): string {
  return PINNED_COMMENT_TEMPLATES[template].lines.flatMap((line) => {
    const keys = Array.from(line.matchAll(/\{(\w+)\}/g), ([, key]) => key);
    if (keys.some((key) => !fields[key]?.trim())) return [];
    return line.replace(/\{(\w+)\}/g, (_, key: string) => fields[key].replace(/\r\n?/g, "\n").trim());
  }).join("\n");
}

export function previewPinnedCommentFold(comment: string, device: CommentPreviewDevice) {
  const text = comment.replace(/\r\n?/g, "\n").trim();
  const columns = device === "mobile" ? 36 : 60;
  const maxLines = 4;
  let line = 1;
  let column = 0;
  let cutoff = 0;

  // shortcut: estimate wrapping with character widths until a measured preview is needed.
  for (const [token] of text.matchAll(/\n|[^\S\n]+|\S+/gu)) {
    if (token === "\n") {
      if (line === maxLines) break;
      line++;
      column = 0;
    } else if (!token.trim()) {
      column = Math.min(columns, column + token.length);
    } else {
      const characters = Array.from(token);
      if (column > 0 && column + characters.length > columns) {
        line++;
        column = 0;
      }
      const available = (maxLines - line + 1) * columns - column;
      if (characters.length > available) {
        cutoff += characters.slice(0, available).join("").length;
        break;
      }
      const lastColumn = column + characters.length - 1;
      line += Math.floor(lastColumn / columns);
      column = lastColumn % columns + 1;
    }
    cutoff += token.length;
  }

  return { text: text.slice(0, cutoff).trimEnd(), truncated: cutoff < text.length };
}

export function parseCommentTimestamps(comment: string) {
  const pattern = /(?:https?:\/\/|www\.)\S+|(?<![\p{L}\p{N}_:/@.])\d{1,3}:(?:[0-5]\d:)?[0-5]\d(?![\p{L}\p{N}_:/]|\.\d)/giu;
  return Array.from(comment.matchAll(pattern)).flatMap(({ 0: text, index }) => {
    if (!/^\d/.test(text)) return [];
    const seconds = text.split(":").reduce((total, part) => total * 60 + Number(part), 0);
    return { text, index, seconds };
  });
}

export interface CommentPreset {
  id: string;
  name: string;
  handle: string;
  template: CommentTemplateId;
  fields: CommentFields;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isCommentPreset(value: unknown): value is CommentPreset {
  if (!isRecord(value)) return false;
  const { id, name, handle, template, fields } = value;
  if (typeof id !== "string" || !id.trim() || typeof name !== "string" || !name.trim() || typeof handle !== "string"
    || typeof template !== "string" || !Object.hasOwn(PINNED_COMMENT_TEMPLATES, template) || !isRecord(fields)) return false;
  const expected = PINNED_COMMENT_TEMPLATES[template as CommentTemplateId].fields;
  return Object.keys(fields).length === expected.length && expected.every(({ id }) => typeof fields[id] === "string");
}

export function loadCommentPresets(storage: Pick<Storage, "getItem">): CommentPreset[] {
  const raw = storage.getItem(PINNED_COMMENT_VAULT_KEY);
  if (raw === null) return [];
  const presets: unknown = JSON.parse(raw);
  if (!Array.isArray(presets) || !presets.every(isCommentPreset)
    || new Set(presets.map(({ id }) => id)).size !== presets.length) throw new Error("Invalid pinned comment vault");
  return presets;
}

export function saveCommentPresets(storage: Pick<Storage, "setItem">, presets: CommentPreset[]) {
  storage.setItem(PINNED_COMMENT_VAULT_KEY, JSON.stringify(presets));
}
