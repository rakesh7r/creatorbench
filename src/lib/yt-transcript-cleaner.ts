interface CueTiming {
  timestamp: string;
  startMs: number;
  endMs: number;
}

export interface TranscriptEntry {
  text: string;
  timing: CueTiming | null;
}

interface CleanTranscriptOptions {
  stripTimestamps?: boolean;
  removeCues?: boolean;
  mergeParagraphs?: boolean;
  sentencesPerParagraph?: number;
  sectionMinutes?: number;
}

const timestamp = String.raw`(?:\d+:)?\d+:[0-5]\d(?:[.,]\d{1,3})?`;
const subtitleTiming = new RegExp(`^[ \t]*(${timestamp})[ \t]*-->[ \t]*(${timestamp})(?=[ \t]|$)`, "m");
const youtubeTiming = new RegExp(String.raw`^(?:\[(${timestamp})\]|\((${timestamp})\)|(${timestamp})(?![\d:]|[.,]\d))\s*(?:[-–—]\s+)?`);
const wordSegmenter = new Intl.Segmenter("en", { granularity: "word" });
const entities: Record<string, string> = {
  amp: "&", apos: "'", gt: ">", lt: "<", nbsp: " ", quot: '"', lrm: "\u200e", rlm: "\u200f",
};

function toMilliseconds(value: string): number {
  const [whole, fraction = ""] = value.split(/[.,]/);
  const seconds = whole.split(":").reduce((total, part) => total * 60 + Number(part), 0);
  return seconds * 1000 + Number(fraction.padEnd(3, "0"));
}

function cleanMarkup(text: string): string {
  return text
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<(?:\/?[a-z][^<>]*|\d[\d:.,]*)>/gi, "")
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (entity, name: string) => {
      if (name.startsWith("#")) {
        const point = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : Number(name.slice(1));
        return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : entity;
      }
      return Object.hasOwn(entities, name.toLowerCase()) ? entities[name.toLowerCase()] : entity;
    })
    .split("\n").map((line) => line.replace(/\s+/g, " ").trim()).join("\n").trim();
}

function parseSubtitles(input: string, isVtt: boolean): TranscriptEntry[] {
  return input.split(/\n(?:[ \t]*\n)+/).flatMap((block) => {
    if (isVtt && /^(?:WEBVTT|NOTE|STYLE|REGION)(?:\s|$)/.test(block.trimStart())) return [];

    const lines = block.split("\n");
    // A subtitle block starts with the time range or an identifier followed by it.
    const timingIndex = subtitleTiming.test(lines[0]) ? 0 : 1;
    const match = subtitleTiming.exec(lines[timingIndex] ?? "");
    if (!match) return [];

    const startMs = toMilliseconds(match[1]);
    const endMs = toMilliseconds(match[2]);
    if (!Number.isSafeInteger(startMs) || !Number.isSafeInteger(endMs) || endMs <= startMs) return [];

    const text = cleanMarkup(lines.slice(timingIndex + 1).join("\n"));
    return text ? [{ text, timing: { timestamp: match[1], startMs, endMs } }] : [];
  });
}

function parseYouTube(input: string): TranscriptEntry[] {
  const entries: TranscriptEntry[] = [];
  let start: Omit<CueTiming, "endMs"> | null = null;
  let lines: string[] = [];

  function flush(nextMs?: number) {
    const text = cleanMarkup(lines.join("\n"));
    if (text) {
      const timing = start && {
        ...start,
        endMs: nextMs !== undefined && nextMs > start.startMs ? nextMs : start.startMs + 2000,
      };
      entries.push({ text, timing });
    }
    lines = [];
  }

  for (const line of input.split("\n")) {
    const trimmed = line.trim();
    const match = youtubeTiming.exec(trimmed);
    const stamp = match?.[1] ?? match?.[2] ?? match?.[3];
    const startMs = stamp ? toMilliseconds(stamp) : NaN;
    if (match && stamp && Number.isSafeInteger(startMs)) {
      flush(startMs);
      start = { timestamp: stamp, startMs };
      lines.push(trimmed.slice(match[0].length));
    } else {
      lines.push(line);
    }
  }
  flush();
  return entries;
}

export function parseTranscript(raw: string): TranscriptEntry[] {
  const input = raw.replace(/\r\n?/g, "\n").trim();
  const isVtt = /^WEBVTT(?:\s|$)/.test(input);
  return isVtt || subtitleTiming.test(input) ? parseSubtitles(input, isVtt) : parseYouTube(input);
}

function formatSrtTime(milliseconds: number): string {
  const seconds = Math.floor(milliseconds / 1000);
  const time = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  return `${time.map((part) => String(part).padStart(2, "0")).join(":")},${String(milliseconds % 1000).padStart(3, "0")}`;
}

function serializeSrt(entries: TranscriptEntry[]): string {
  const timed = entries.flatMap(({ text, timing }) => timing ? [{ text, ...timing }] : []);
  const blocks = timed.map(({ text, startMs, endMs }, index) => (
    `${index + 1}\n${formatSrtTime(startMs)} --> ${formatSrtTime(endMs)}\n${text.replace(/\n{2,}/g, "\n")}`
  ));
  return blocks.length ? `${blocks.join("\n\n")}\n` : "";
}

function mergeIntoParagraphs(text: string, size: number): string {
  // Captions often use lowercase after a full stop, so group on punctuation.
  const sentences = text.replace(/\s+/g, " ").split(/(?<=[.!?。！？]["”’')\]]?)\s+|(?<=[。！？])(?=\S)/u);
  const paragraphs: string[] = [];
  for (let index = 0; index < sentences.length; index += size) {
    paragraphs.push(sentences.slice(index, index + size).join(" "));
  }
  return paragraphs.join("\n\n");
}

export function cleanTranscript(parsed: TranscriptEntry[], {
  stripTimestamps = true,
  removeCues = true,
  mergeParagraphs = true,
  sentencesPerParagraph = 4,
  sectionMinutes = 0,
}: CleanTranscriptOptions = {}) {
  const entries = removeCues
    ? parsed.map(({ text, timing }) => ({
        text: text.replace(/\[(?:music|applause)\]/gi, "").split("\n")
          .map((line) => line.replace(/ {2,}/g, " ").trim()).join("\n").trim(),
        timing,
      })).filter(({ text }) => text)
    : parsed;

  const paragraphSize = Number.isFinite(sentencesPerParagraph)
    ? Math.max(3, Math.min(6, Math.trunc(sentencesPerParagraph)))
    : 4;
  const interval = stripTimestamps && Number.isFinite(sectionMinutes) && sectionMinutes > 0
    ? sectionMinutes * 60_000
    : 0;
  const sections: { timestamp: string | null; lines: string[] }[] = [{ timestamp: null, lines: [] }];
  let lastSection = -1;
  let wordCount = 0;

  for (const { text, timing } of entries) {
    if (interval && timing) {
      const section = Math.floor(timing.startMs / interval);
      if (section > lastSection) {
        sections.push({ timestamp: timing.timestamp, lines: [] });
        lastSection = section;
      }
    }
    const line = !stripTimestamps && timing ? `[${timing.timestamp}] ${text}` : text;
    sections[sections.length - 1].lines.push(line);
    for (const word of wordSegmenter.segment(text)) {
      if (word.isWordLike) wordCount += 1;
    }
  }

  const formatted = sections.filter(({ lines }) => lines.length).map(({ timestamp, lines }) => {
    const body = lines.join("\n");
    return { timestamp, body: mergeParagraphs ? mergeIntoParagraphs(body, paragraphSize) : body };
  });
  const text = formatted.map(({ timestamp, body }) => timestamp ? `[${timestamp}]\n\n${body}` : body).join("\n\n");
  const markdown = formatted.map(({ timestamp, body }) => {
    const escaped = body.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    return timestamp ? `## ${timestamp}\n\n${escaped}` : escaped;
  }).join("\n\n");

  return {
    entries,
    text,
    markdown: markdown ? `# Transcript\n\n${markdown}\n` : "",
    srt: serializeSrt(entries),
    wordCount,
    readingSeconds: Math.ceil(wordCount / 220 * 60),
    speakingSeconds: Math.ceil(wordCount / 145 * 60),
  };
}

export function findSoundbites(entries: TranscriptEntry[], query: string): TranscriptEntry[] {
  const keywords = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!keywords.length) return [];

  return entries.flatMap(({ text, timing }) => {
    const lines = timing ? [text.replace(/\s+/g, " ")] : text.split("\n");
    return lines.filter((line) => {
      const lower = line.toLowerCase();
      return keywords.every((keyword) => lower.includes(keyword));
    }).map((line) => ({ text: line, timing }));
  });
}
