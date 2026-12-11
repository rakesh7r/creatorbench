export const YOUTUBE_TAG_LIMIT = 500;
export const TAG_PACKS_STORAGE_KEY = "creatorbench:yt-tag-keyword-organizer:packs";

export type TagPack = { name: string; tags: string[] };

export function cleanTags(input: string | readonly string[]): string[] {
  const entries = typeof input === "string" ? [input] : input;
  const tags = new Map<string, string>();

  for (const entry of entries) {
    for (const part of entry.split(/[,\r\n]/)) {
      let tag = part.trim();
      while (tag.startsWith('"') && tag.endsWith('"')) tag = tag.slice(1, -1).trim();
      tag = tag.replace(/\s+/g, " ").normalize();
      const key = tag.toLowerCase();
      if (tag && !tags.has(key)) tags.set(key, tag);
    }
  }

  return [...tags.values()];
}

function tagCost(tag: string): number {
  // YouTube charges two implicit quotation marks for a tag containing a space.
  return Array.from(tag).length + (tag.includes(" ") ? 2 : 0);
}

export function countTagCharacters(input: string | readonly string[]): number {
  const tags = cleanTags(input);
  return tags.reduce((total, tag, index) => total + tagCost(tag) + Number(index > 0), 0);
}

export function trimTagsToFit(input: string | readonly string[]): string[] {
  const kept: string[] = [];
  let count = 0;

  for (const tag of cleanTags(input)) {
    const nextCount = count + tagCost(tag) + Number(kept.length > 0);
    if (nextCount <= YOUTUBE_TAG_LIMIT) {
      kept.push(tag);
      count = nextCount;
    }
  }

  return kept;
}

export function analyzeKeywordAlignment(input: string | readonly string[], title: string, description: string) {
  const normalize = (text: string) => text.normalize().toLowerCase().replace(/\s+/g, " ");
  const titleText = normalize(title);
  const opening = normalize(description.split(/\r\n?|\n/, 2).join(" "));
  const keywords = cleanTags(input).map((tag) => {
    const phrase = normalize(tag).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${phrase}(?![\\p{L}\\p{M}\\p{N}])`, "u");
    return { tag, inTitle: match.test(titleText), inDescription: match.test(opening) };
  });
  const aligned = keywords.filter(({ inTitle, inDescription }) => inTitle || inDescription).length;
  const score = keywords.length ? Math.round((aligned / keywords.length) * 100) : 0;
  return { keywords, aligned, score };
}

export function formatStudioTags(input: string | readonly string[]): string {
  return cleanTags(input).join(",");
}

export function exportTags(input: string | readonly string[], format: "csv" | "json"): string {
  const tags = cleanTags(input);
  if (format === "json") return JSON.stringify({ tags }, null, 2);

  const rows = tags.map((tag) => {
    const cell = /^[=+@-]/.test(tag) ? `'${tag}` : tag;
    return `"${cell.replace(/"/g, '""')}"`;
  });
  return ["Tag", ...rows].join("\r\n");
}

export function serializeTagPacks(packs: readonly TagPack[]): string {
  return JSON.stringify(packs);
}

export function parseTagPacks(raw: string | null): TagPack[] {
  if (raw === null) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];

    const packs = new Map<string, TagPack>();
    for (const item of data) {
      if (!item || typeof item.name !== "string" || !Array.isArray(item.tags)) continue;
      const name = item.name.trim().normalize();
      const tags = cleanTags(item.tags.filter((tag: unknown) => typeof tag === "string"));
      const key = name.toLowerCase();
      if (name && tags.length && !packs.has(key)) packs.set(key, { name, tags });
    }
    return [...packs.values()];
  } catch {
    return [];
  }
}
