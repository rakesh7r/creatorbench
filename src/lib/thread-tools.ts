export type SocialPlatform = "x" | "threads" | "linkedin";

export interface ThreadChunk {
  index: number;
  total: number;
  text: string;
  charCount: number;
  limit: number;
}

export interface CopyMetrics {
  words: number;
  chars: number;
  readSeconds: number;
  speakSeconds: number;
  hookPreview: string;
  exceedsLinkedInFold: boolean;
}

export function getPlatformLimit(platform: SocialPlatform): number {
  switch (platform) {
    case "x":
      return 280;
    case "threads":
      return 500;
    case "linkedin":
      return 3000;
  }
}

export function splitIntoThread(
  raw: string,
  platform: SocialPlatform,
  addNumbering: boolean
): ThreadChunk[] {
  const limit = getPlatformLimit(platform);
  const cleaned = raw.trim();
  if (!cleaned) return [];

  const reserve = addNumbering ? 7 : 0; // e.g. "\n\n1/12"
  const maxChunk = limit - reserve;

  // Split by explicit --- dividers or paragraphs first
  const blocks = cleaned
    .split(/\n{2,}|^---$/m)
    .map((b) => b.trim())
    .filter(Boolean);

  const rawChunks: string[] = [];
  let current = "";

  for (const block of blocks) {
    if (block.length > maxChunk) {
      if (current) {
        rawChunks.push(current);
        current = "";
      }
      // Split oversized block by sentences / words
      const words = block.split(/\s+/);
      let line = "";
      for (const word of words) {
        const candidate = line ? `${line} ${word}` : word;
        if (candidate.length <= maxChunk) {
          line = candidate;
        } else {
          if (line) rawChunks.push(line);
          line = word;
        }
      }
      if (line) rawChunks.push(line);
    } else if (!current) {
      current = block;
    } else if (current.length + 2 + block.length <= maxChunk) {
      current = `${current}\n\n${block}`;
    } else {
      rawChunks.push(current);
      current = block;
    }
  }

  if (current) rawChunks.push(current);

  const total = rawChunks.length;
  return rawChunks.map((chunk, i) => {
    const suffix = addNumbering && total > 1 ? `\n\n${i + 1}/${total}` : "";
    const text = `${chunk}${suffix}`;
    return {
      index: i + 1,
      total,
      text,
      charCount: text.length,
      limit,
    };
  });
}

export function analyzeCopyMetrics(raw: string): CopyMetrics {
  const trimmed = raw.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const chars = trimmed.length;
  const readSeconds = Math.max(1, Math.round((words / 220) * 60));
  const speakSeconds = Math.max(1, Math.round((words / 145) * 60));
  const hookLimit = 210;
  const exceedsLinkedInFold = chars > hookLimit;
  const hookPreview = exceedsLinkedInFold
    ? `${trimmed.slice(0, hookLimit).trimEnd()}... see more`
    : trimmed;

  return {
    words,
    chars,
    readSeconds,
    speakSeconds,
    hookPreview,
    exceedsLinkedInFold,
  };
}
