export interface CrosspostBrief {
  topic: string;
  hook: string;
  keyPoints: string[];
  cta: string;
  link: string;
  hashtags: string[];
}

export interface CrosspostDrafts {
  youtube: { title: string; description: string; tags: string };
  instagram: { caption: string };
  tiktok: { hook: string; caption: string };
  x: { post: string; reply: string };
}

export type CrosspostPlatform = keyof CrosspostDrafts;
export interface CrosspostGauge {
  label: string;
  count: number;
  limit: number;
}
export interface CrosspostValidation {
  gauges: CrosspostGauge[];
  warnings: string[];
}

export const CROSSPOST_PLATFORMS = ["youtube", "instagram", "tiktok", "x"] as const;
export const CROSSPOST_NAMES = { youtube: "YouTube", instagram: "Instagram", tiktok: "TikTok", x: "X" };

const join = (parts: string[]) => parts.filter(Boolean).join("\n\n");
const urlPattern = /https?:\/\/\S+|www\.\S+/gi;
const withoutLinks = (text: string) => text.replace(urlPattern, "").trim();

// shortcut: non-ASCII code points each count as two; use twitter-text when exact X composition parity is needed.
export function countXCharacters(text: string): number {
  const urls = text.match(urlPattern) ?? [];
  const remaining = text.replace(urlPattern, "");
  return Array.from(remaining).reduce((sum, char) => sum + (char.codePointAt(0)! > 127 ? 2 : 1), 0) + urls.length * 23;
}

function fit(text: string, limit: number, count = (value: string) => value.length): string {
  if (count(text) <= limit) return text;
  let result = "";
  for (const character of text) {
    if (count(result + character + "…") > limit) break;
    result += character;
  }
  return result.trimEnd() + "…";
}

export function normalizeHashtags(values: string[]): string[] {
  return [...new Set(values.flatMap((value) => value.split(/[\s,#]+/))
    .map((value) => Array.from(value.replace(/[^\p{L}\p{N}_]/gu, "")).slice(0, 48).join(""))
    .filter(Boolean).map((value) => value.toLowerCase()))];
}

function taggedCaption(body: string, tags: string[], limit: number): string {
  const footer = tags.map((tag) => `#${tag}`).join(" ");
  return join([fit(body, limit - footer.length - 2), footer]);
}

export function adaptCrosspostBrief(brief: CrosspostBrief): { drafts: CrosspostDrafts; warnings: string[] } {
  const warnings: string[] = [];
  const hook = brief.hook.trim() || brief.topic.trim() || "Your next big idea";
  const points = brief.keyPoints.map((point) => point.trim()).filter(Boolean);
  const tags = normalizeHashtags([
    ...brief.hashtags,
    ...brief.topic.split(/\s+/).filter((word) => word.length > 3),
    "CreatorTips", "CreativeWorkflow", "LearnSomethingNew", "ContentCreation", "CreateAndShare",
  ]).slice(0, 5);
  const cta = brief.cta.trim();
  const suppliedLink = brief.link.trim();
  let link = "";
  if (suppliedLink) {
    try {
      const url = new URL(suppliedLink);
      if (!/^https?:$/.test(url.protocol) || !/^https?:\/\/\S+$/i.test(suppliedLink)) throw new Error("Invalid link");
      link = suppliedLink;
    } catch {
      warnings.push("Link omitted: use a complete http:// or https:// URL, then sync again.");
    }
  }
  const description = join([
    hook, brief.topic.trim(),
    points.length ? `IN THIS VIDEO\n${points.map((point) => `• ${point}`).join("\n")}` : "",
    join([cta, link]), tags.slice(0, 3).map((tag) => `#${tag}`).join(" "),
  ]);
  const instagram = join([
    fit(hook, 125), points.map((point) => `• ${point}`).join("\n"), cta,
    link ? `More details: ${link}\nAdd this URL to your bio for a tappable link.` : "",
  ]);
  const tiktokHook = fit(hook, 120);
  const tiktokBody = join([points.map((point, index) => `${index + 1}. ${point}`).join("\n"), cta, link]);
  const post = join([withoutLinks(hook), ...points.slice(0, 2).map(withoutLinks), !link ? withoutLinks(cta) : ""]);
  const replyCta = withoutLinks(cta);
  // Reserve the entire URL; never export a partially truncated link in a reply.
  const reply = link ? join([fit(replyCta, 280 - countXCharacters(link) - 2, countXCharacters), link]) : "";
  const drafts: CrosspostDrafts = {
    youtube: { title: fit(hook, 100), description: fit(description, 5000), tags: tags.join(", ") },
    instagram: { caption: taggedCaption(instagram, tags, 2200) },
    tiktok: { hook: tiktokHook, caption: taggedCaption(tiktokBody, tags.slice(0, 4), 4000 - tiktokHook.length - 2) },
    x: { post: fit(post || withoutLinks(brief.topic) || "New update — details in the reply.", 280, countXCharacters), reply },
  };
  if (hook.length > 100) warnings.push("YouTube title shortened to 100 characters.");
  if (hook.length > 125) warnings.push("Instagram hook shortened for the first-line fold; the fold varies by device.");
  if (hook.length > 120) warnings.push("TikTok hook shortened to 120 characters.");
  if (description.length > 5000) warnings.push("YouTube description shortened; review the ending and links.");
  if (instagram.length + tags.join(" ").length + tags.length + 2 > 2200) warnings.push("Instagram caption shortened; review the ending and links.");
  if (join([tiktokHook, tiktokBody]).length + tags.slice(0, 4).join(" ").length + 6 > 4000) warnings.push("TikTok caption shortened; review the ending and links.");
  if (countXCharacters(post) > 280) warnings.push("X post shortened to fit 280 characters.");
  if (link && countXCharacters(join([cta, link])) > 280) warnings.push("X reply CTA shortened to preserve the link.");
  return { drafts, warnings };
}

export function crosspostPlatformText(drafts: CrosspostDrafts, platform: CrosspostPlatform): string {
  switch (platform) {
    case "youtube": return join([drafts.youtube.title, drafts.youtube.description, `Tags: ${drafts.youtube.tags}`]);
    case "instagram": return drafts.instagram.caption;
    case "tiktok": return join([drafts.tiktok.hook, drafts.tiktok.caption]);
    case "x": return join([drafts.x.post, drafts.x.reply ? `REPLY (publish separately):\n${drafts.x.reply}` : ""]);
  }
}

export function validateCrosspostDrafts(drafts: CrosspostDrafts): Record<CrosspostPlatform, CrosspostValidation> {
  const gauge = (label: string, text: string, limit: number, x = false) => ({ label, count: x ? countXCharacters(text) : text.length, limit });
  const results: Record<CrosspostPlatform, CrosspostValidation> = {
    youtube: { gauges: [gauge("Title", drafts.youtube.title, 100), gauge("Description", drafts.youtube.description, 5000)], warnings: [] },
    instagram: { gauges: [gauge("Caption + hashtags", drafts.instagram.caption, 2200)], warnings: [] },
    tiktok: { gauges: [gauge("Hook", drafts.tiktok.hook, 120), gauge("Hook + caption + hashtags", crosspostPlatformText(drafts, "tiktok"), 4000)], warnings: [] },
    x: { gauges: [gauge("Main post (estimated)", drafts.x.post, 280, true), gauge("Reply (estimated)", drafts.x.reply, 280, true)], warnings: [] },
  };
  for (const platform of CROSSPOST_PLATFORMS) {
    for (const item of results[platform].gauges) {
      if (item.count > item.limit) results[platform].warnings.push(`${item.label} is ${item.count - item.limit} characters over the ${item.limit} limit.`);
    }
  }
  if (!drafts.youtube.title.trim()) results.youtube.warnings.push("Add a YouTube title.");
  if (!drafts.instagram.caption.trim()) results.instagram.warnings.push("Add an Instagram caption.");
  if (!drafts.tiktok.hook.trim()) results.tiktok.warnings.push("Add a TikTok hook.");
  if (!drafts.x.post.trim()) results.x.warnings.push("Add an X main post.");
  const igTags = drafts.instagram.caption.match(/#[\p{L}\p{N}_]+/gu) ?? [];
  const ttTags = crosspostPlatformText(drafts, "tiktok").match(/#[\p{L}\p{N}_]+/gu) ?? [];
  if (igTags.length !== 5) results.instagram.warnings.push("Aim for 5 focused hashtags.");
  if (ttTags.length < 3 || ttTags.length > 5) results.tiktok.warnings.push("Use 3–5 focused hashtags.");
  if (/https?:\/\/|www\./i.test(drafts.x.post)) results.x.warnings.push("Move the link to a reply to keep the main post focused on the hook.");
  return results;
}

export function exportCrosspostBundle(brief: CrosspostBrief, drafts: CrosspostDrafts, format: "md" | "json", generationWarnings: string[] = []): string {
  const validation = validateCrosspostDrafts(drafts);
  if (format === "json") return JSON.stringify({ version: 1, brief, drafts, generationWarnings, validation }, null, 2);
  return join([
    "# Multi-platform launch pack",
    `## Single Source Brief\n\n${join([brief.topic, brief.hook, brief.keyPoints.map((point) => `- ${point}`).join("\n"), brief.cta, brief.link, brief.hashtags.join(" ")])}`,
    ...CROSSPOST_PLATFORMS.map((platform) => `## ${CROSSPOST_NAMES[platform]}\n\n${crosspostPlatformText(drafts, platform)}`),
    `## Review notes\n\n${[...generationWarnings, ...CROSSPOST_PLATFORMS.flatMap((platform) => validation[platform].warnings.map((warning) => `${CROSSPOST_NAMES[platform]}: ${warning}`))].map((warning) => `- ${warning}`).join("\n") || "All configured limits passed."}`,
  ]) + "\n";
}
