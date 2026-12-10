export const BLOCK_LABELS = {
  hook: "Above-the-Fold Hook", sponsor: "Sponsor Callout", links: "Key Links / CTA",
  chapters: "Chapters / Timestamps", gear: "Gear & Tools List",
  socials: "Socials & Newsletter", disclosure: "FTC Affiliate Disclosure", hashtags: "Hashtags",
} as const;

export type BlockKind = keyof typeof BLOCK_LABELS;
export interface DescriptionBlock { kind: BlockKind; enabled: boolean; text: string }
export interface ChannelPreset { id: string; name: string; blocks: DescriptionBlock[]; tags: string }

export const AFFILIATE_DISCLOSURES = {
  affiliate: "Some links below are affiliate links. If you buy through them, I may earn a commission at no extra cost to you.",
  amazon: "As an Amazon Associate I earn from qualifying purchases.",
  sponsored: "This video is sponsored by [brand]. [Brand] paid me to feature their product in this video.",
};

export function assembleDescription(blocks: readonly DescriptionBlock[]): string {
  return blocks.filter((block) => block.enabled).map((block) => block.text.replace(/\r\n?/g, "\n").trim()).filter(Boolean).join("\n\n");
}

export function extractHook(description: string): string {
  return description.trim().split(/\r?\n/).slice(0, 2).join("\n");
}

// Character-based approximation: YouTube's fold also depends on font, viewport, and UI experiments.
export function aboveTheFoldPreview(description: string, device: "desktop" | "mobile" = "desktop") {
  const limit = device === "desktop" ? 150 : 100;
  const width = limit / 2;
  const chars = Array.from(description.replace(/\r\n?/g, "\n").trim());
  let line = 1;
  let column = 0;
  let end = 0;
  for (const char of chars) {
    if (char === "\n") { line++; column = 0; }
    else { if (column === width) { line++; column = 0; } column++; }
    if (line > 2 || end >= limit) break;
    end++;
  }
  return { text: chars.slice(0, end).join("").trimEnd(), truncated: end < chars.length, limit };
}

export function validateDescription(description: string) {
  const count = Array.from(description).length;
  return { count, limit: 5000, remaining: 5000 - count, valid: count <= 5000 };
}

export function validateTags(input: string) {
  const tags = input.split(",").map((tag) => tag.trim()).filter(Boolean);
  const text = tags.join(", ");
  // YouTube counts multi-word tags as quoted strings, including the two quotation marks.
  const count = tags.reduce((sum, tag) => sum + Array.from(tag).length + (/\s/.test(tag) ? 2 : 0), Math.max(0, tags.length - 1));
  return { tags, text, count, limit: 500, remaining: 500 - count, valid: count <= 500 };
}

export function validateHashtags(description: string) {
  const hashtags = Array.from(description.matchAll(/(?:^|\s)(#[\p{L}\p{N}_]+)/gu), (match) => match[1]);
  const count = hashtags.length;
  return { hashtags, count, display: hashtags.slice(0, 3), exceedsDisplay: count > 3, exceedsRecommended: count > 15, valid: count <= 15 };
}

export function serializePreset(preset: ChannelPreset, format: "txt" | "md" | "json"): string {
  if (format === "json") return JSON.stringify({ version: 1, ...preset }, null, 2);
  const description = assembleDescription(preset.blocks);
  const tags = validateTags(preset.tags).text;
  return format === "md"
    ? `# ${preset.name}\n\n## Description\n\n${description}\n\n## YouTube tags\n\n${tags}\n`
    : `${description}\n\n--- YouTube tags (separate field) ---\n${tags}\n`;
}

export function isChannelPreset(value: unknown): value is ChannelPreset {
  if (!value || typeof value !== "object") return false;
  const preset = value as Partial<ChannelPreset>;
  return typeof preset.id === "string" && typeof preset.name === "string" && typeof preset.tags === "string"
    && Array.isArray(preset.blocks) && preset.blocks.length === Object.keys(BLOCK_LABELS).length
    && new Set(preset.blocks.map((block) => block?.kind)).size === preset.blocks.length
    && preset.blocks.every((block) => block && Object.hasOwn(BLOCK_LABELS, block.kind)
      && typeof block.text === "string" && typeof block.enabled === "boolean");
}

export const STARTER_PRESETS: ChannelPreset[] = [
  { id: "starter-tech", name: "Tech Review", hook: "Is this gear worth it? Here is what worked, what didn't, and who should buy it.", tags: "tech review, gear", hashtags: "#Tech #Review #Gear" },
  { id: "starter-tutorial", name: "Tutorial", hook: "Learn this workflow step by step.\nGrab the resources below and follow along.", tags: "tutorial, how to", hashtags: "#Tutorial #HowTo #Learn" },
  { id: "starter-podcast", name: "Podcast", hook: "A conversation worth your time.\nMeet our guest and explore today's big ideas.", tags: "podcast, interview", hashtags: "#Podcast #Interview #Conversation" },
].map((starter) => ({
  id: starter.id, name: starter.name, tags: starter.tags,
  blocks: (Object.keys(BLOCK_LABELS) as BlockKind[]).map((kind) => ({
    kind, enabled: !["sponsor", "gear", "disclosure"].includes(kind),
    text: ({ hook: starter.hook, sponsor: "Sponsored by [brand] — [link]", links: "Subscribe → [channel link]\nResources → [link]", chapters: "0:00 Intro\n0:30 Main topic\n2:00 Takeaways", gear: "Camera → [link]\nMicrophone → [link]", socials: "Newsletter → [link]\nFollow → [social link]", disclosure: AFFILIATE_DISCLOSURES.affiliate, hashtags: starter.hashtags })[kind],
  })),
}));
