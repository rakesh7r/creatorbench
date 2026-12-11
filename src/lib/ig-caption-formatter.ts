export const BRAILLE_BLANK = "\u2800";
export const CAPTION_LIMIT = 2200;
export const HASHTAG_VAULT_KEY = "creatorbench:ig-caption-formatter:vault:v1";
export type IgPlacement = "feed" | "reels";
export interface HashtagGroup { id: string; name: string; tags: string[] }

export const STARTER_HASHTAG_GROUPS: HashtagGroup[] = [
  { id: "starter-education", name: "Creator education", tags: ["#CreatorTips", "#ContentStrategy", "#LearnWithMe", "#CreativeProcess"] },
  { id: "starter-design", name: "Design & making", tags: ["#DesignProcess", "#MadeByMe", "#CreativeStudio", "#BehindTheDesign"] },
  { id: "starter-business", name: "Small business", tags: ["#SmallBusiness", "#ShopSmall", "#MeetTheMaker", "#ProductLaunch"] },
];

export const CAPTION_TEMPLATES = [
  { name: "Carousel Hook", text: "Save this before your next creative block.\n\nSwipe for 5 small changes that make a big difference.\n\nWhich one will you try first?" },
  { name: "Reel CTA", text: "Your next idea starts here.\n\nHere’s the process, from first sketch to final result.\n\nSave this Reel and follow for more behind the scenes." },
  { name: "Storytime", text: "I almost gave up on this.\n\nHere’s what happened, what I learned, and what I’d do differently.\n\nHave you been here too? Tell me below." },
  { name: "Product Drop", text: "It’s finally here. Meet your new favorite.\n\nMade with care, designed for everyday use.\n\nAvailable now — tap the link in my bio to explore." },
];

// Count Unicode code points, including newlines and preservation spacers.
export function countCaptionCharacters(text: string): number {
  return Array.from(text).length;
}

export function formatIgCaption(text: string, preserveBlankLines = true): string {
  return text.replace(/\r\n?/g, "\n").split("\n")
    .map((line) => /^[\s\u2800]*$/u.test(line) ? (preserveBlankLines ? BRAILLE_BLANK : "") : line.trimEnd())
    .join("\n").replace(/^[\n\u2800]+|[\n\u2800]+$/g, "");
}

export function calculateIgFold(text: string, placement: IgPlacement) {
  const characters = Array.from(text.replace(/\r\n?/g, "\n"));
  const limit = placement === "feed" ? 125 : 55;
  const maxLines = placement === "feed" ? 2 : 1;
  const lineWidth = placement === "feed" ? 63 : 55;
  let lines = 1;
  let column = 0;
  let cutoff = 0;
  for (const character of characters) {
    if (cutoff >= limit) break;
    if (character === "\n") {
      if (lines === maxLines) break;
      lines += 1;
      column = 0;
    } else {
      if (column === lineWidth) {
        if (lines === maxLines) break;
        lines += 1;
        column = 0;
      }
      column += 1;
    }
    cutoff += 1;
  }
  return { visible: characters.slice(0, cutoff).join(""), hidden: characters.slice(cutoff).join(""), cutoff, limit, maxLines, truncated: cutoff < characters.length };
}

export function extractHashtags(text: string): string[] {
  return Array.from(text.matchAll(/(?:^|[^\p{L}\p{M}\p{N}_#])#([\p{L}\p{M}\p{N}_]+)/gu), (match) => `#${match[1]}`);
}

export function uniqueHashtags(text: string): string[] {
  const seen = new Set<string>();
  return extractHashtags(text).filter((tag) => {
    const key = tag.normalize("NFC").toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function appendHashtags(text: string, tags: string[], otherBlock = ""): string {
  const existing = new Set(uniqueHashtags(`${text}\n${otherBlock}`).map((tag) => tag.normalize("NFC").toLowerCase()));
  const fresh = uniqueHashtags(tags.join(" ")).filter((tag) => !existing.has(tag.normalize("NFC").toLowerCase()));
  return fresh.length ? [text.trimEnd(), fresh.join(" ")].filter(Boolean).join("\n\n") : text;
}

export function analyzeIgCaption(text: string) {
  const characters = countCaptionCharacters(text);
  const hashtags = extractHashtags(text);
  const unique = uniqueHashtags(text);
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const tag of hashtags) {
    const key = tag.normalize("NFC").toLowerCase();
    if (seen.has(key)) duplicates.add(key);
    seen.add(key);
  }
  const mentions = Array.from(text.matchAll(/(?:^|[^\p{L}\p{N}_.@])@[a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)*/gu)).length;
  const warnings: string[] = [];
  if (characters > CAPTION_LIMIT) warnings.push(`Caption exceeds 2,200 characters by ${characters - CAPTION_LIMIT}.`);
  if (hashtags.length > 30) warnings.push("More than 30 hashtags. Remove tags before publishing.");
  else if (unique.length < 3 || unique.length > 5) warnings.push("Aim for 3–5 targeted hashtags.");
  if (duplicates.size) warnings.push(`Duplicate hashtags: ${[...duplicates].join(", ")}.`);
  return { characters, remaining: CAPTION_LIMIT - characters, hashtagCount: hashtags.length, mentions, duplicates: [...duplicates], warnings, valid: characters <= CAPTION_LIMIT && hashtags.length <= 30 };
}

/** Validate stored data before permitting edits; malformed storage must not be overwritten. */
export function parseHashtagVault(raw: string | null): HashtagGroup[] {
  if (raw === null) return STARTER_HASHTAG_GROUPS.map((group) => ({ ...group, tags: [...group.tags] }));
  const data: unknown = JSON.parse(raw);
  if (!Array.isArray(data)) throw new Error("Invalid hashtag vault");
  const ids = new Set<string>();
  return data.map((item: unknown) => {
    if (!item || typeof item !== "object" || !("id" in item) || !("name" in item) || !("tags" in item)
      || typeof item.id !== "string" || !item.id || ids.has(item.id)
      || typeof item.name !== "string" || !item.name.trim()
      || !Array.isArray(item.tags) || !item.tags.every((tag: unknown) => typeof tag === "string" && uniqueHashtags(tag).length === 1 && uniqueHashtags(tag)[0] === tag)) {
      throw new Error("Invalid hashtag group");
    }
    ids.add(item.id);
    return { id: item.id, name: item.name, tags: uniqueHashtags(item.tags.join(" ")) };
  });
}
