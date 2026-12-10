export type SocialPlatform = "x" | "threads" | "linkedin";
export type NumberingStyle = "slash" | "dot" | "thread" | "none";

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
  numbering: boolean | NumberingStyle,
  options?: {
    customLimit?: number;
    ctaFooter?: string;
  }
): ThreadChunk[] {
  const style: NumberingStyle =
    typeof numbering === "boolean" ? (numbering ? "slash" : "none") : numbering;
  const limit =
    options?.customLimit && options.customLimit >= 80
      ? options.customLimit
      : getPlatformLimit(platform);
  const cleaned = raw.trim();
  if (!cleaned) return [];

  const reserve = style === "none" ? 0 : style === "thread" ? 11 : 8;
  const maxChunk = Math.max(40, limit - reserve);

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

  const cta = options?.ctaFooter?.trim();
  if (cta) {
    const lastIdx = rawChunks.length - 1;
    if (
      lastIdx >= 0 &&
      rawChunks[lastIdx].length + 2 + cta.length <= maxChunk
    ) {
      rawChunks[lastIdx] = `${rawChunks[lastIdx]}\n\n${cta}`;
    } else {
      rawChunks.push(cta);
    }
  }

  const total = rawChunks.length;
  return rawChunks.map((chunk, i) => {
    let text = chunk;
    if (style !== "none" && total > 1) {
      if (style === "slash") {
        text = `${chunk}\n\n${i + 1}/${total}`;
      } else if (style === "dot") {
        text = `${i + 1}. ${chunk}`;
      } else if (style === "thread") {
        text = `${chunk}\n\n🧵 ${i + 1}/${total}`;
      }
    }
    return {
      index: i + 1,
      total,
      text,
      charCount: text.length,
      limit,
    };
  });
}

export function analyzeCopyMetrics(raw: string, wpm = 145): CopyMetrics {
  const trimmed = raw.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const chars = trimmed.length;
  const readSeconds = Math.max(1, Math.round((words / 220) * 60));
  const speakSeconds = Math.max(
    1,
    Math.round((words / Math.max(60, wpm)) * 60)
  );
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
