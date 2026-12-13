export type WordEmphasis = "none" | "accent" | "alert";

export interface CaptionWord {
  id: string;
  text: string;
  start: number;
  end: number;
  emphasis: WordEmphasis;
}

export interface CaptionSegment {
  id: string;
  words: CaptionWord[];
  start: number;
  end: number;
}

export type CaptionPresetId =
  | "hormozi-bold"
  | "submagic-pill"
  | "mrbeast-impact"
  | "karaoke-sweep"
  | "apple-glass";

export interface CaptionStyle {
  preset: CaptionPresetId;
  /** Vertical anchor percentage from top of frame (10..92). */
  positionY: number;
  /** Base font size at 1080px short edge (28..88). */
  fontSize: number;
  /** Maximum words per short-form caption line (2..5). */
  maxWordsPerLine: number;
  uppercase: boolean;
  primaryColor: string;
  activeColor: string;
  accentColor: string;
  strokeColor: string;
}

export interface CaptionPresetDefinition {
  id: CaptionPresetId;
  name: string;
  tagline: string;
  defaults: Omit<CaptionStyle, "preset" | "positionY" | "maxWordsPerLine">;
}

export interface ActiveWordState {
  activeWordIndex: number;
  wordProgress: number;
  popScale: number;
  segmentEntrance: number;
}

export type ExportQualityMode = "1080p" | "720p";
export type ExportContainerFormat = "mp4" | "webm";

export const DEFAULT_PAUSE_THRESHOLD_SEC = 0.35;
export const MIN_WORDS_PER_LINE = 2;
export const MAX_WORDS_PER_LINE = 5;
export const MIN_WORD_DURATION_SEC = 0.05;
const ALERT_COLOR = "#FF3B30";

export const CAPTION_PRESETS: CaptionPresetDefinition[] = [
  {
    id: "hormozi-bold",
    name: "Hormozi Bold",
    tagline: "Heavy uppercase, thick outline & spring-pop yellow highlight",
    defaults: {
      fontSize: 60,
      uppercase: true,
      primaryColor: "#FFFFFF",
      activeColor: "#FFE600",
      accentColor: "#4ADE80",
      strokeColor: "#000000",
    },
  },
  {
    id: "submagic-pill",
    name: "Submagic Pill",
    tagline: "Vibrant rounded pill tracks & pops each spoken word",
    defaults: {
      fontSize: 54,
      uppercase: false,
      primaryColor: "#FFFFFF",
      activeColor: "#7C3AED",
      accentColor: "#10B981",
      strokeColor: "#09090B",
    },
  },
  {
    id: "mrbeast-impact",
    name: "MrBeast Impact",
    tagline: "Chunky comic bounce with alternating punchy accents",
    defaults: {
      fontSize: 64,
      uppercase: true,
      primaryColor: "#FFFFFF",
      activeColor: "#FACC15",
      accentColor: "#22C55E",
      strokeColor: "#000000",
    },
  },
  {
    id: "karaoke-sweep",
    name: "Karaoke Sweep",
    tagline: "Silky left-to-right color sweep locked to speech cadence",
    defaults: {
      fontSize: 56,
      uppercase: false,
      primaryColor: "#E4E4E7",
      activeColor: "#38BDF8",
      accentColor: "#F59E0B",
      strokeColor: "#09090B",
    },
  },
  {
    id: "apple-glass",
    name: "Clean Apple Glass",
    tagline: "Frosted translucent pill backdrop with crisp studio type",
    defaults: {
      fontSize: 46,
      uppercase: false,
      primaryColor: "#FFFFFF",
      activeColor: "#DF8457",
      accentColor: "#A9BA8A",
      strokeColor: "#0B0B0F",
    },
  },
];

export const DEFAULT_CAPTION_STYLE: CaptionStyle = {
  preset: "hormozi-bold",
  positionY: 74,
  maxWordsPerLine: 3,
  ...CAPTION_PRESETS[0].defaults,
};

export const DEMO_DURATION_SEC = 7.6;

export const DEMO_CAPTION_WORDS: CaptionWord[] = [
  { id: "demo-w-1", text: "Stop", start: 0.15, end: 0.48, emphasis: "alert" },
  { id: "demo-w-2", text: "paying", start: 0.49, end: 0.84, emphasis: "none" },
  { id: "demo-w-3", text: "$49/mo", start: 0.85, end: 1.38, emphasis: "accent" },
  { id: "demo-w-4", text: "for", start: 1.4, end: 1.58, emphasis: "none" },
  { id: "demo-w-5", text: "viral", start: 1.59, end: 1.96, emphasis: "accent" },
  { id: "demo-w-6", text: "captions.", start: 1.97, end: 2.52, emphasis: "none" },

  { id: "demo-w-7", text: "Whisper", start: 2.95, end: 3.38, emphasis: "accent" },
  { id: "demo-w-8", text: "runs", start: 3.39, end: 3.66, emphasis: "none" },
  { id: "demo-w-9", text: "100%", start: 3.67, end: 4.06, emphasis: "accent" },
  { id: "demo-w-10", text: "locally", start: 4.07, end: 4.54, emphasis: "none" },
  { id: "demo-w-11", text: "in", start: 4.55, end: 4.72, emphasis: "none" },
  { id: "demo-w-12", text: "your", start: 4.73, end: 4.95, emphasis: "none" },
  { id: "demo-w-13", text: "browser!", start: 4.96, end: 5.45, emphasis: "alert" },

  { id: "demo-w-14", text: "Zero", start: 5.88, end: 6.18, emphasis: "accent" },
  { id: "demo-w-15", text: "uploads.", start: 6.19, end: 6.62, emphasis: "none" },
  { id: "demo-w-16", text: "Zero", start: 6.68, end: 6.96, emphasis: "accent" },
  { id: "demo-w-17", text: "watermarks.", start: 6.97, end: 7.48, emphasis: "alert" },
];

let idCounter = 0;

export function createCaptionWordId(): string {
  idCounter += 1;
  return `cw-${idCounter}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createCaptionSegmentId(): string {
  idCounter += 1;
  return `cs-${idCounter}-${Math.random().toString(36).slice(2, 7)}`;
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function roundTime(seconds: number): number {
  if (!Number.isFinite(seconds) || seconds < 0) return 0;
  return Math.round(seconds * 1000) / 1000;
}

export function formatCompactTimestamp(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const hundredths = Math.floor((safe * 100) % 100);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(hundredths).padStart(2, "0")}`;
}

export function formatSrtTimestamp(seconds: number): string {
  const totalMs = Math.max(0, Math.round(seconds * 1000));
  const ms = totalMs % 1000;
  const totalSec = Math.floor(totalMs / 1000);
  const secs = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const mins = totalMin % 60;
  const hrs = Math.floor(totalMin / 60);
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

export function formatVttTimestamp(seconds: number): string {
  return formatSrtTimestamp(seconds).replace(",", ".");
}

export function parseSubtitleTimestamp(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\d+(\.\d+)?$/.test(trimmed)) return roundTime(Number(trimmed));

  const match = trimmed.match(
    /^(?:(\d{1,2}):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/,
  );
  if (!match) return null;

  const hours = match[1] ? Number(match[1]) : 0;
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const millis = Number((match[4] ?? "0").padEnd(3, "0"));
  if (![hours, minutes, seconds, millis].every(Number.isFinite)) return null;
  if (minutes >= 60 || seconds >= 60) return null;
  return roundTime(hours * 3600 + minutes * 60 + seconds + millis / 1000);
}

function stripSubtitleMarkup(text: string): string {
  return text
    .replace(/<[^>]+>/g, "")
    .replace(/\{\\[^}]*\}/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Proportionally distributes word timestamps across a cue's [start, end] span,
 * weighted by character length so longer words receive proportionally more time.
 */
export function distributeWordsAcrossCue(
  text: string,
  start: number,
  end: number,
): CaptionWord[] {
  const tokens = stripSubtitleMarkup(text)
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return [];

  const safeStart = roundTime(Math.max(0, start));
  const safeEnd = roundTime(
    Math.max(safeStart + tokens.length * MIN_WORD_DURATION_SEC, end),
  );
  const span = safeEnd - safeStart;

  const weights = tokens.map((token) =>
    Math.max(1, token.replace(/[^a-z0-9]/gi, "").length || token.length),
  );
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);

  let cursor = safeStart;
  return tokens.map((token, idx) => {
    const isLast = idx === tokens.length - 1;
    const rawEnd = isLast
      ? safeEnd
      : cursor + (weights[idx] / totalWeight) * span;
    const wordStart = roundTime(cursor);
    // Reserve space for short trailing words so they never spill into the next cue.
    const latestEnd = safeEnd - (tokens.length - idx - 1) * MIN_WORD_DURATION_SEC;
    const wordEnd = roundTime(Math.min(latestEnd, Math.max(wordStart + MIN_WORD_DURATION_SEC, rawEnd)));
    cursor = wordEnd;
    return {
      id: createCaptionWordId(),
      text: token,
      start: wordStart,
      end: wordEnd,
      emphasis: "none",
    };
  });
}

/**
 * Parses an `.srt` or `.vtt` file into timed word tokens with proportional
 * word-level timestamps so creators can animate existing subtitle files directly.
 */
export function parseSubtitleToWords(
  content: string,
  fileName?: string,
): CaptionWord[] {
  const cleaned = content.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const isVtt =
    cleaned.trimStart().startsWith("WEBVTT") ||
    Boolean(fileName?.toLowerCase().endsWith(".vtt"));

  const lines = cleaned.split("\n");
  const words: CaptionWord[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index]?.trim() ?? "";
    if (!line) {
      index += 1;
      continue;
    }

    if (
      isVtt &&
      !line.includes("-->") &&
      (line.startsWith("WEBVTT") ||
        line.startsWith("NOTE") ||
        line.startsWith("STYLE") ||
        line.startsWith("REGION") ||
        line.startsWith("X-TIMESTAMP"))
    ) {
      index += 1;
      while (index < lines.length && lines[index]?.trim() !== "") index += 1;
      continue;
    }

    let timingLine = line;
    if (!timingLine.includes("-->")) {
      index += 1;
      while (index < lines.length && lines[index]?.trim() === "") index += 1;
      timingLine = lines[index]?.trim() ?? "";
    }

    if (!timingLine.includes("-->")) {
      index += 1;
      continue;
    }

    const [startRaw, endRest] = timingLine.split("-->");
    const endRaw = (endRest ?? "").trim().split(/\s+/)[0] ?? "";
    const start = parseSubtitleTimestamp(startRaw ?? "");
    const end = parseSubtitleTimestamp(endRaw);
    index += 1;

    const textLines: string[] = [];
    while (index < lines.length && lines[index]?.trim() !== "") {
      const cleanedLine = stripSubtitleMarkup(lines[index] ?? "");
      if (cleanedLine) textLines.push(cleanedLine);
      index += 1;
    }

    if (start === null || end === null || end <= start || textLines.length === 0) continue;
    const cueText = textLines.join(" ");
    words.push(...distributeWordsAcrossCue(cueText, start, end));
  }

  return normalizeWordSequence(words);
}

function normalizeWordSequence(words: CaptionWord[]): CaptionWord[] {
  const sorted = [...words]
    .filter((w) => w.text.trim().length > 0)
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const normalized: CaptionWord[] = [];
  for (const word of sorted) {
    const start = roundTime(Math.max(0, word.start));
    const end = roundTime(Math.max(start + MIN_WORD_DURATION_SEC, word.end));
    normalized.push({
      id: word.id || createCaptionWordId(),
      text: word.text.trim(),
      start,
      end,
      emphasis: word.emphasis ?? "none",
    });
  }
  return normalized;
}

function endsSentence(text: string): boolean {
  return /[.!?]["')\]]*$/.test(text.trim());
}

function endsClause(text: string): boolean {
  return /[,;:—–]["')\]]*$/.test(text.trim());
}

/**
 * Groups timed words into punchy short-form caption segments, breaking
 * naturally on pauses > `pauseThresholdSec`, sentence/clause punctuation,
 * and `maxWordsPerLine` (2..5).
 */
export function chunkWordsIntoSegments(
  words: CaptionWord[],
  maxWordsPerLine = 3,
  pauseThresholdSec = DEFAULT_PAUSE_THRESHOLD_SEC,
): CaptionSegment[] {
  const safeMax = Math.round(
    clamp(maxWordsPerLine, MIN_WORDS_PER_LINE, MAX_WORDS_PER_LINE),
  );
  const safePause = Math.max(0.05, Number.isFinite(pauseThresholdSec) ? pauseThresholdSec : DEFAULT_PAUSE_THRESHOLD_SEC);
  const cleaned = normalizeWordSequence(words);
  if (cleaned.length === 0) return [];

  const segments: CaptionSegment[] = [];
  let bucket: CaptionWord[] = [];

  const flush = () => {
    if (bucket.length === 0) return;
    const start = roundTime(bucket[0].start);
    const end = roundTime(
      Math.max(start + MIN_WORD_DURATION_SEC, bucket[bucket.length - 1].end),
    );
    segments.push({
      id: createCaptionSegmentId(),
      words: bucket.map((w) => ({ ...w })),
      start,
      end,
    });
    bucket = [];
  };

  for (const word of cleaned) {
    const previous = bucket[bucket.length - 1];
    if (previous) {
      const gap = word.start - previous.end;
      if (gap > safePause) {
        flush();
      }
    }

    bucket.push(word);

    const count = bucket.length;
    const hitMax = count >= safeMax;
    const hitSentenceEnd = endsSentence(word.text);
    const hitClauseBreak = endsClause(word.text) && count >= 2;

    if (hitMax || hitSentenceEnd || hitClauseBreak) {
      flush();
    }
  }
  flush();

  // Prevent segment overlap while preserving clean timing order
  for (let i = 0; i < segments.length - 1; i += 1) {
    const curr = segments[i];
    const next = segments[i + 1];
    if (curr.end > next.start) {
      curr.end = roundTime(Math.max(curr.start + MIN_WORD_DURATION_SEC, next.start));
      const lastWord = curr.words[curr.words.length - 1];
      if (lastWord && lastWord.end > curr.end) {
        lastWord.end = roundTime(
          Math.max(lastWord.start + MIN_WORD_DURATION_SEC, curr.end),
        );
      }
    }
  }

  return segments;
}

export function shiftCaptions(segments: CaptionSegment[], delta: number, duration = 0) {
  if (!Number.isFinite(delta)) throw new Error("Enter a sync offset in seconds.");
  if (!delta) return segments;
  function shift<T extends { start: number; end: number }>(item: T) {
    if (item.start + delta < -0.0005) throw new Error("This offset would start a caption before the video.");
    const end = roundTime(item.end + delta);
    if (duration && end > roundTime(duration)) throw new Error("This offset would end a caption after the video.");
    return { ...item, start: roundTime(item.start + delta), end };
  }
  return segments.map((segment) => ({ ...shift(segment), words: segment.words.map(shift) }));
}

export function insertCaption(
  segments: CaptionSegment[], text: string, start: number, end: number, maxWords: number,
): CaptionSegment[] {
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) {
    throw new Error("Set an end time after the start.");
  }
  if (segments.some((line) => line.start < end && line.end > start)) {
    throw new Error("That time overlaps an existing line. Choose a gap or remove the line first.");
  }
  const words = distributeWordsAcrossCue(text, start, end);
  if (!words.length) throw new Error("Enter caption text.");
  if (words[words.length - 1].end > roundTime(end)) {
    throw new Error("Allow more time for this many words.");
  }
  return [...segments, ...chunkWordsIntoSegments(words, maxWords)].sort((a, b) => a.start - b.start);
}

export function flattenSegmentsToWords(segments: CaptionSegment[]): CaptionWord[] {
  return segments.flatMap((seg) => seg.words.map((w) => ({ ...w })));
}

export function rechunkSegments(
  segments: CaptionSegment[],
  maxWordsPerLine: number,
  pauseThresholdSec = DEFAULT_PAUSE_THRESHOLD_SEC,
): CaptionSegment[] {
  return chunkWordsIntoSegments(
    flattenSegmentsToWords(segments),
    maxWordsPerLine,
    pauseThresholdSec,
  );
}

export function cycleWordEmphasis(emphasis: WordEmphasis): WordEmphasis {
  if (emphasis === "none") return "accent";
  if (emphasis === "accent") return "alert";
  return "none";
}

function buildSegmentFromWords(id: string, words: CaptionWord[]): CaptionSegment {
  const start = roundTime(words[0]?.start ?? 0);
  const end = roundTime(
    Math.max(start + MIN_WORD_DURATION_SEC, words[words.length - 1]?.end ?? start + MIN_WORD_DURATION_SEC),
  );
  return { id, words, start, end };
}

export function updateWordInSegments(
  segments: CaptionSegment[],
  segmentId: string,
  wordId: string,
  patch: Partial<Pick<CaptionWord, "text" | "emphasis" | "start" | "end">>,
): CaptionSegment[] {
  return segments
    .map((segment) => {
      if (segment.id !== segmentId) return segment;
      const nextWords = segment.words
        .map((word) => {
          if (word.id !== wordId) return word;
          const nextStart =
            patch.start !== undefined ? roundTime(Math.max(0, patch.start)) : word.start;
          const nextEnd =
            patch.end !== undefined
              ? roundTime(Math.max(nextStart + MIN_WORD_DURATION_SEC, patch.end))
              : Math.max(nextStart + MIN_WORD_DURATION_SEC, word.end);
          return {
            ...word,
            text: patch.text !== undefined ? patch.text : word.text,
            emphasis: patch.emphasis !== undefined ? patch.emphasis : word.emphasis,
            start: nextStart,
            end: roundTime(nextEnd),
          };
        })
        .filter((word) => word.text.length > 0 || patch.text === "");

      if (nextWords.length === 0) return null;
      return buildSegmentFromWords(segment.id, nextWords);
    })
    .filter((segment): segment is CaptionSegment => segment !== null);
}

/**
 * Nudges a segment's start or end edge by `deltaSec` (e.g. ±0.05s) and smoothly
 * keeps all word timestamps valid within the updated segment span.
 */
export function nudgeSegmentTiming(
  segments: CaptionSegment[],
  segmentId: string,
  edge: "start" | "end",
  deltaSec: number,
): CaptionSegment[] {
  if (!Number.isFinite(deltaSec) || deltaSec === 0) return segments;

  return segments.map((segment, index) => {
    if (segment.id !== segmentId || segment.words.length === 0) return segment;

    const minSpan = Math.max(0.1, segment.words.length * MIN_WORD_DURATION_SEC);
    const prevSegment = segments[index - 1];
    const nextSegment = segments[index + 1];

    const oldStart = segment.start;
    const oldEnd = segment.end;
    let newStart = oldStart;
    let newEnd = oldEnd;

    if (edge === "start") {
      const lowerBound = prevSegment ? prevSegment.end : 0;
      const upperBound = Math.max(lowerBound, oldEnd - minSpan);
      newStart = roundTime(clamp(oldStart + deltaSec, lowerBound, upperBound));
    } else {
      const lowerBound = oldStart + minSpan;
      const upperBound = nextSegment ? Math.max(lowerBound, nextSegment.start) : Infinity;
      newEnd = roundTime(clamp(oldEnd + deltaSec, lowerBound, upperBound));
    }

    const oldSpan = Math.max(MIN_WORD_DURATION_SEC, oldEnd - oldStart);
    const newSpan = Math.max(MIN_WORD_DURATION_SEC, newEnd - newStart);

    const nextWords = segment.words.map((word, wordIdx) => {
      const relStart = clamp((word.start - oldStart) / oldSpan, 0, 1);
      const relEnd = clamp((word.end - oldStart) / oldSpan, relStart, 1);
      const mappedStart =
        wordIdx === 0 ? newStart : roundTime(newStart + relStart * newSpan);
      const mappedEnd =
        wordIdx === segment.words.length - 1
          ? newEnd
          : roundTime(
              Math.max(
                mappedStart + MIN_WORD_DURATION_SEC,
                newStart + relEnd * newSpan,
              ),
            );
      return {
        ...word,
        start: mappedStart,
        end: Math.min(newEnd, mappedEnd),
      };
    });

    return {
      ...segment,
      start: newStart,
      end: newEnd,
      words: nextWords,
    };
  });
}

/**
 * Splits a segment into two segments at `wordIndex` (1 .. words.length - 1).
 */
export function splitSegmentAtWord(
  segments: CaptionSegment[],
  segmentId: string,
  wordIndex: number,
): CaptionSegment[] {
  const result: CaptionSegment[] = [];
  for (const segment of segments) {
    if (
      segment.id !== segmentId ||
      wordIndex <= 0 ||
      wordIndex >= segment.words.length
    ) {
      result.push(segment);
      continue;
    }

    const leftWords = segment.words.slice(0, wordIndex).map((w) => ({ ...w }));
    const rightWords = segment.words.slice(wordIndex).map((w) => ({ ...w }));
    result.push(buildSegmentFromWords(segment.id, leftWords));
    result.push(buildSegmentFromWords(createCaptionSegmentId(), rightWords));
  }
  return result;
}

/**
 * Merges `segmentId` with the immediately following segment.
 */
export function mergeSegmentWithNext(
  segments: CaptionSegment[],
  segmentId: string,
): CaptionSegment[] {
  const index = segments.findIndex((seg) => seg.id === segmentId);
  if (index < 0 || index >= segments.length - 1) return segments;

  const current = segments[index];
  const next = segments[index + 1];
  const mergedWords = [
    ...current.words.map((w) => ({ ...w })),
    ...next.words.map((w) => ({ ...w })),
  ];
  const merged = buildSegmentFromWords(current.id, mergedWords);
  return [...segments.slice(0, index), merged, ...segments.slice(index + 2)];
}

export function serializeSegmentsToSrt(segments: CaptionSegment[]): string {
  const valid = segments
    .map((seg) => ({
      start: seg.start,
      end: Math.max(seg.start + MIN_WORD_DURATION_SEC, seg.end),
      text: seg.words
        .map((w) => w.text.trim())
        .filter(Boolean)
        .join(" ")
        .trim(),
    }))
    .filter((seg) => seg.text.length > 0);

  if (valid.length === 0) return "";
  return (
    valid
      .map(
        (seg, idx) =>
          `${idx + 1}\n${formatSrtTimestamp(seg.start)} --> ${formatSrtTimestamp(seg.end)}\n${seg.text}`,
      )
      .join("\n\n") + "\n"
  );
}

export function serializeSegmentsToVtt(segments: CaptionSegment[]): string {
  const valid = segments
    .map((seg) => ({
      start: seg.start,
      end: Math.max(seg.start + MIN_WORD_DURATION_SEC, seg.end),
      text: seg.words
        .map((w) => w.text.trim())
        .filter(Boolean)
        .join(" ")
        .trim(),
    }))
    .filter((seg) => seg.text.length > 0);

  if (valid.length === 0) return "WEBVTT\n";
  const body = valid
    .map(
      (seg) =>
        `${formatVttTimestamp(seg.start)} --> ${formatVttTimestamp(seg.end)}\n${seg.text}`,
    )
    .join("\n\n");
  return `WEBVTT\n\n${body}\n`;
}

/**
 * Computes even-pixel export dimensions preserving aspect ratio while capping
 * the short edge at 1080p (max 1920 long) or 720p (max 1280 long).
 */
export function computeExportDimensions(
  sourceWidth: number,
  sourceHeight: number,
  quality: ExportQualityMode,
): { width: number; height: number } {
  const safeW = Math.max(2, Math.round(Number.isFinite(sourceWidth) ? sourceWidth : 1080));
  const safeH = Math.max(2, Math.round(Number.isFinite(sourceHeight) ? sourceHeight : 1920));
  const maxShort = quality === "720p" ? 720 : 1080;
  const maxLong = quality === "720p" ? 1280 : 1920;

  const shortSide = Math.min(safeW, safeH);
  const longSide = Math.max(safeW, safeH);
  const scale = Math.min(1, maxShort / shortSide, maxLong / longSide);

  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  return {
    width: even(safeW * scale),
    height: even(safeH * scale),
  };
}

/**
 * Deterministic spring-ease pop scale for an active word:
 * rises swiftly 1.0 -> peakScale (default 1.15), settles smoothly to a crisp
 * elevated hold while active, and returns to 1.0 outside the word span.
 */
export function springPopScale(
  elapsedSec: number,
  durationSec = 0.35,
  peakScale = 1.15,
): number {
  if (!Number.isFinite(elapsedSec) || elapsedSec <= 0) return 1;
  const safeDur = Math.max(0.08, Number.isFinite(durationSec) ? durationSec : 0.35);
  if (elapsedSec >= safeDur) return 1;

  const extra = Math.max(0, peakScale - 1);
  const riseSec = Math.min(0.065, Math.max(0.025, safeDur * 0.25));
  const settleSec = Math.min(0.16, Math.max(0.05, safeDur * 0.55));
  const sustainExtra = extra * 0.34;

  if (elapsedSec <= riseSec) {
    const u = elapsedSec / riseSec;
    const eased = 1 - Math.pow(1 - u, 3);
    return Number((1 + extra * eased).toFixed(4));
  }

  if (elapsedSec <= riseSec + settleSec) {
    const u = (elapsedSec - riseSec) / settleSec;
    // Smooth critically-damped settle with subtle organic bounce
    const decay = Math.exp(-4.2 * u) * Math.cos(u * Math.PI * 0.75);
    const value = 1 + sustainExtra + (extra - sustainExtra) * Math.max(0, decay);
    return Number(clamp(value, 1, peakScale).toFixed(4));
  }

  return Number((1 + sustainExtra).toFixed(4));
}

export function findActiveSegment(
  segments: CaptionSegment[],
  currentTimeSec: number,
): CaptionSegment | null {
  if (!Number.isFinite(currentTimeSec) || segments.length === 0) return null;
  for (const segment of segments) {
    if (currentTimeSec >= segment.start && currentTimeSec <= segment.end) {
      return segment;
    }
  }
  return null;
}

export function findActiveWordState(
  segment: CaptionSegment,
  currentTimeSec: number,
): ActiveWordState {
  const words = segment.words;
  if (words.length === 0) {
    return {
      activeWordIndex: -1,
      wordProgress: 0,
      popScale: 1,
      segmentEntrance: 1,
    };
  }

  const segElapsed = Math.max(0, currentTimeSec - segment.start);
  const segmentEntrance = clamp(segElapsed / 0.085, 0, 1);

  let activeWordIndex = -1;
  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    if (currentTimeSec >= word.start && currentTimeSec <= word.end) {
      activeWordIndex = i;
      break;
    }
  }

  // If playhead falls in a tiny micro-gap between two words inside the same segment,
  // hold the most recently spoken word so highlights never flicker.
  if (activeWordIndex === -1) {
    for (let i = words.length - 1; i >= 0; i -= 1) {
      if (currentTimeSec >= words[i].start) {
        activeWordIndex = i;
        break;
      }
    }
    if (activeWordIndex === -1) activeWordIndex = 0;
  }

  const activeWord = words[activeWordIndex];
  const wordDuration = Math.max(
    MIN_WORD_DURATION_SEC,
    activeWord.end - activeWord.start,
  );
  const wordElapsed = clamp(currentTimeSec - activeWord.start, 0, wordDuration);
  const wordProgress = clamp(wordElapsed / wordDuration, 0, 1);
  const popScale = springPopScale(
    currentTimeSec - activeWord.start,
    wordDuration,
    1.15,
  );

  return {
    activeWordIndex,
    wordProgress,
    popScale,
    segmentEntrance,
  };
}

/* -------------------------------------------------------------------------- */
/*                      Shared Pure Canvas 2D Caption Renderer                */
/* -------------------------------------------------------------------------- */

interface LayoutWord {
  word: CaptionWord;
  displayText: string;
  wordIndex: number;
  width: number;
  x: number;
  y: number;
}

interface LayoutLine {
  words: LayoutWord[];
  width: number;
  y: number;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}

function hexLuminance(hexColor: string): number {
  const match = hexColor.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!match) return 0.5;
  const raw = match[1];
  const full =
    raw.length === 3
      ? raw
          .split("")
          .map((c) => c + c)
          .join("")
      : raw;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function withAlpha(color: string, alpha: number): string {
  const match = color.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!match) return color;
  const raw = match[1];
  const full =
    raw.length === 3
      ? raw
          .split("")
          .map((c) => c + c)
          .join("")
      : raw;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${clamp(alpha, 0, 1)})`;
}

function fontForPreset(preset: CaptionPresetId, fontSize: number): string {
  const px = `${Math.round(fontSize)}px`;
  switch (preset) {
    case "hormozi-bold":
      return `900 ${px} "Montserrat", "Inter", "Arial Black", Impact, system-ui, sans-serif`;
    case "mrbeast-impact":
      return `900 ${px} "Arial Black", Impact, "Inter", system-ui, sans-serif`;
    case "submagic-pill":
      return `800 ${px} "Inter", -apple-system, BlinkMacSystemFont, system-ui, sans-serif`;
    case "karaoke-sweep":
      return `800 ${px} "Inter", -apple-system, BlinkMacSystemFont, system-ui, sans-serif`;
    case "apple-glass":
      return `700 ${px} -apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", system-ui, sans-serif`;
  }
}

function layoutSegmentLines(
  ctx: CanvasRenderingContext2D,
  segment: CaptionSegment,
  style: CaptionStyle,
  canvasWidth: number,
  canvasHeight: number,
  fontSize: number,
  lineHeight: number,
  wordGap: number,
): { lines: LayoutLine[]; blockTop: number; blockHeight: number } {
  const maxWidth = canvasWidth * 0.86;
  const rawLines: Array<Array<{ word: CaptionWord; displayText: string; wordIndex: number; width: number }>> = [];
  let currentLine: Array<{ word: CaptionWord; displayText: string; wordIndex: number; width: number }> = [];
  let currentWidth = 0;

  for (let i = 0; i < segment.words.length; i += 1) {
    const word = segment.words[i];
    const displayText = style.uppercase ? word.text.toUpperCase() : word.text;
    const width = ctx.measureText(displayText).width;
    const candidateWidth =
      currentLine.length === 0 ? width : currentWidth + wordGap + width;

    if (currentLine.length > 0 && candidateWidth > maxWidth) {
      rawLines.push(currentLine);
      currentLine = [{ word, displayText, wordIndex: i, width }];
      currentWidth = width;
    } else {
      currentLine.push({ word, displayText, wordIndex: i, width });
      currentWidth = candidateWidth;
    }
  }
  if (currentLine.length > 0) rawLines.push(currentLine);

  const blockHeight = rawLines.length * lineHeight;
  const anchorY = canvasHeight * (clamp(style.positionY, 10, 92) / 100);
  const pad = Math.max(fontSize * 0.75, 24);
  const centerY = clamp(
    anchorY,
    Math.min(canvasHeight / 2, pad + blockHeight / 2),
    Math.max(canvasHeight / 2, canvasHeight - pad - blockHeight / 2),
  );
  const blockTop = centerY - blockHeight / 2;

  const lines: LayoutLine[] = rawLines.map((items, lineIdx) => {
    const totalW =
      items.reduce((acc, item) => acc + item.width, 0) +
      wordGap * Math.max(0, items.length - 1);
    const y = blockTop + lineIdx * lineHeight + lineHeight / 2;
    let cursorX = canvasWidth / 2 - totalW / 2;

    const placed: LayoutWord[] = items.map((item) => {
      const placedWord: LayoutWord = {
        ...item,
        x: cursorX,
        y,
      };
      cursorX += item.width + wordGap;
      return placedWord;
    });

    return { words: placed, width: totalW, y };
  });

  return { lines, blockTop, blockHeight };
}

function resolveWordColor(
  word: CaptionWord,
  isActive: boolean,
  style: CaptionStyle,
  alternateMrBeast = false,
  wordIndex = 0,
): string {
  if (word.emphasis === "alert") return ALERT_COLOR;
  if (isActive) {
    if (word.emphasis === "accent") return style.accentColor;
    if (alternateMrBeast && wordIndex % 2 === 1) return style.accentColor;
    return style.activeColor;
  }
  if (word.emphasis === "accent") return style.accentColor;
  return style.primaryColor;
}

/**
 * Shared pure Canvas 2D renderer used identically by BOTH the live preview
 * overlay AND the burned-in video exporter so exports match preview frame-for-frame.
 */
export function renderAnimatedCaptionFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  currentTimeSec: number,
  segments: CaptionSegment[],
  style: CaptionStyle,
): void {
  if (width < 2 || height < 2 || segments.length === 0) return;

  const activeSegment = findActiveSegment(segments, currentTimeSec);
  if (!activeSegment || activeSegment.words.length === 0) return;

  const state = findActiveWordState(activeSegment, currentTimeSec);
  const shortEdge = Math.min(width, height);
  const scaleFactor = clamp(shortEdge / 1080, 0.32, 2.2);
  const fontSize = Math.round(clamp(style.fontSize, 28, 88) * scaleFactor);

  ctx.save();
  try {
    ctx.font = fontForPreset(style.preset, fontSize);
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.lineJoin = "round";
    ctx.miterLimit = 2;

    const spaceWidth = ctx.measureText(" ").width;
    const wordGap =
      style.preset === "submagic-pill"
        ? Math.max(spaceWidth * 1.35, fontSize * 0.34)
        : Math.max(spaceWidth * 1.08, fontSize * 0.24);
    const lineHeight =
      style.preset === "submagic-pill"
        ? fontSize * 1.36
        : style.preset === "apple-glass"
          ? fontSize * 1.32
          : fontSize * 1.24;

    const { lines, blockTop, blockHeight } = layoutSegmentLines(
      ctx,
      activeSegment,
      style,
      width,
      height,
      fontSize,
      lineHeight,
      wordGap,
    );

    const entranceScale = 0.92 + 0.08 * (1 - Math.pow(1 - state.segmentEntrance, 3));
    const blockCenterY = blockTop + blockHeight / 2;

    ctx.translate(width / 2, blockCenterY);
    ctx.scale(entranceScale, entranceScale);
    ctx.translate(-width / 2, -blockCenterY);

    if (style.preset === "apple-glass") {
      drawAppleGlassPreset(ctx, lines, blockTop, blockHeight, width, fontSize, state, style);
    } else if (style.preset === "submagic-pill") {
      drawSubmagicPillPreset(ctx, lines, fontSize, state, style);
    } else if (style.preset === "mrbeast-impact") {
      drawMrBeastImpactPreset(ctx, lines, fontSize, state, style);
    } else if (style.preset === "karaoke-sweep") {
      drawKaraokeSweepPreset(ctx, lines, fontSize, state, style);
    } else {
      drawHormoziBoldPreset(ctx, lines, fontSize, state, style);
    }
  } finally {
    ctx.restore();
  }
}

function drawHormoziBoldPreset(
  ctx: CanvasRenderingContext2D,
  lines: LayoutLine[],
  fontSize: number,
  state: ActiveWordState,
  style: CaptionStyle,
): void {
  const strokeWidth = Math.max(4, fontSize * 0.19);
  const shadowOffsetY = Math.max(3, fontSize * 0.11);

  for (const line of lines) {
    for (const item of line.words) {
      const isActive = item.wordIndex === state.activeWordIndex;
      const scale = isActive ? state.popScale : 1;
      const cx = item.x + item.width / 2;
      const cy = item.y;
      const fillColor = resolveWordColor(item.word, isActive, style);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);

      // Hard comic drop shadow
      ctx.shadowColor = "rgba(0, 0, 0, 0.95)";
      ctx.shadowBlur = Math.max(2, fontSize * 0.05);
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = shadowOffsetY;
      ctx.strokeStyle = style.strokeColor;
      ctx.lineWidth = strokeWidth;
      ctx.strokeText(item.displayText, 0, 0);

      // Crisp outline pass without shadow blur muddying fill
      ctx.shadowColor = "transparent";
      ctx.strokeText(item.displayText, 0, 0);

      // Vibrant fill
      ctx.fillStyle = fillColor;
      ctx.fillText(item.displayText, 0, 0);
      ctx.restore();
    }
  }
}

function drawSubmagicPillPreset(
  ctx: CanvasRenderingContext2D,
  lines: LayoutLine[],
  fontSize: number,
  state: ActiveWordState,
  style: CaptionStyle,
): void {
  const strokeWidth = Math.max(2.5, fontSize * 0.12);
  const padX = fontSize * 0.34;
  const padY = fontSize * 0.2;
  const pillH = fontSize + padY * 2;
  const radius = Math.min(pillH * 0.38, fontSize * 0.32);

  for (const line of lines) {
    for (const item of line.words) {
      const isActive = item.wordIndex === state.activeWordIndex;
      const pillScale = isActive ? 1 + (state.popScale - 1) * 0.85 : 1;
      const cx = item.x + item.width / 2;
      const cy = item.y;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(pillScale, pillScale);

      if (isActive) {
        const pillColor =
          item.word.emphasis === "alert"
            ? ALERT_COLOR
            : item.word.emphasis === "accent"
              ? style.accentColor
              : style.activeColor;
        const pillW = item.width + padX * 2;

        ctx.shadowColor = withAlpha(pillColor, 0.45);
        ctx.shadowBlur = fontSize * 0.35;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = fontSize * 0.08;
        ctx.fillStyle = pillColor;
        drawRoundedRect(ctx, -pillW / 2, -pillH / 2, pillW, pillH, radius);
        ctx.fill();

        // Crisp readable text inside pill
        ctx.shadowColor = "transparent";
        ctx.fillStyle = hexLuminance(pillColor) > 0.62 ? "#110F0E" : "#FFFFFF";
        ctx.fillText(item.displayText, 0, 1);
      } else {
        const wordColor =
          item.word.emphasis === "alert"
            ? ALERT_COLOR
            : item.word.emphasis === "accent"
              ? style.accentColor
              : style.primaryColor;

        ctx.shadowColor = "rgba(0, 0, 0, 0.72)";
        ctx.shadowBlur = fontSize * 0.2;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = fontSize * 0.06;
        ctx.strokeStyle = style.strokeColor;
        ctx.lineWidth = strokeWidth;
        ctx.strokeText(item.displayText, 0, 0);
        ctx.shadowColor = "transparent";
        ctx.fillStyle = wordColor;
        ctx.fillText(item.displayText, 0, 0);
      }

      ctx.restore();
    }
  }
}

function drawMrBeastImpactPreset(
  ctx: CanvasRenderingContext2D,
  lines: LayoutLine[],
  fontSize: number,
  state: ActiveWordState,
  style: CaptionStyle,
): void {
  const strokeWidth = Math.max(5, fontSize * 0.22);
  const hardShadowY = Math.max(4, fontSize * 0.13);
  const hardShadowX = Math.max(2, fontSize * 0.05);

  for (const line of lines) {
    for (const item of line.words) {
      const isActive = item.wordIndex === state.activeWordIndex;
      const bounceScale = isActive ? 1 + (state.popScale - 1) * 1.2 : 1;
      const tiltRad = isActive
        ? (item.wordIndex % 2 === 0 ? -1 : 1) * 0.036
        : 0;
      const cx = item.x + item.width / 2;
      const cy = item.y;
      const fillColor = resolveWordColor(
        item.word,
        isActive,
        style,
        true,
        item.wordIndex,
      );

      ctx.save();
      ctx.translate(cx, cy);
      if (tiltRad !== 0) ctx.rotate(tiltRad);
      ctx.scale(bounceScale, bounceScale);

      // Thick comic offset shadow
      ctx.fillStyle = style.strokeColor;
      ctx.strokeStyle = style.strokeColor;
      ctx.lineWidth = strokeWidth;
      ctx.strokeText(item.displayText, hardShadowX, hardShadowY);

      // Main thick outline
      ctx.strokeText(item.displayText, 0, 0);

      // Chunky vibrant face
      ctx.fillStyle = fillColor;
      ctx.fillText(item.displayText, 0, 0);
      ctx.restore();
    }
  }
}

function drawKaraokeSweepPreset(
  ctx: CanvasRenderingContext2D,
  lines: LayoutLine[],
  fontSize: number,
  state: ActiveWordState,
  style: CaptionStyle,
): void {
  const strokeWidth = Math.max(3, fontSize * 0.14);

  for (const line of lines) {
    for (const item of line.words) {
      const isPast = item.wordIndex < state.activeWordIndex;
      const isActive = item.wordIndex === state.activeWordIndex;
      const liftScale = isActive ? 1 + (state.popScale - 1) * 0.45 : 1;
      const cx = item.x + item.width / 2;
      const cy = item.y;
      const sweepColor =
        item.word.emphasis === "alert"
          ? ALERT_COLOR
          : item.word.emphasis === "accent"
            ? style.accentColor
            : style.activeColor;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(liftScale, liftScale);

      // Dark legibility stroke + soft drop shadow
      ctx.shadowColor = "rgba(0, 0, 0, 0.78)";
      ctx.shadowBlur = fontSize * 0.24;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = fontSize * 0.06;
      ctx.strokeStyle = style.strokeColor;
      ctx.lineWidth = strokeWidth;
      ctx.strokeText(item.displayText, 0, 0);
      ctx.shadowColor = "transparent";

      if (isPast) {
        ctx.fillStyle = sweepColor;
        ctx.fillText(item.displayText, 0, 0);
      } else if (isActive) {
        // Unswept base
        ctx.fillStyle = withAlpha(style.primaryColor, 0.78);
        ctx.fillText(item.displayText, 0, 0);

        // Smooth left-to-right color sweep clipped to exact spoken progress
        const left = -item.width / 2 - strokeWidth;
        const fullW = item.width + strokeWidth * 2;
        const sweepW = fullW * clamp(state.wordProgress, 0, 1);

        ctx.save();
        ctx.beginPath();
        ctx.rect(left, -fontSize, sweepW, fontSize * 2);
        ctx.clip();
        ctx.fillStyle = sweepColor;
        ctx.fillText(item.displayText, 0, 0);
        ctx.restore();
      } else {
        ctx.fillStyle = withAlpha(style.primaryColor, 0.72);
        ctx.fillText(item.displayText, 0, 0);
      }

      ctx.restore();
    }
  }
}

function drawAppleGlassPreset(
  ctx: CanvasRenderingContext2D,
  lines: LayoutLine[],
  blockTop: number,
  blockHeight: number,
  canvasWidth: number,
  fontSize: number,
  state: ActiveWordState,
  style: CaptionStyle,
): void {
  const widestLine = lines.reduce((max, line) => Math.max(max, line.width), 0);
  const padX = fontSize * 0.72;
  const padY = fontSize * 0.38;
  const boxW = Math.min(canvasWidth * 0.92, widestLine + padX * 2);
  const boxH = blockHeight + padY * 2;
  const boxX = canvasWidth / 2 - boxW / 2;
  const boxY = blockTop - padY;
  const radius = Math.min(boxH * 0.42, fontSize * 0.65);

  // Frosted dark translucent glass card
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.42)";
  ctx.shadowBlur = fontSize * 0.55;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = fontSize * 0.14;
  ctx.fillStyle = "rgba(15, 16, 20, 0.72)";
  drawRoundedRect(ctx, boxX, boxY, boxW, boxH, radius);
  ctx.fill();

  // Subtle glass top sheen
  ctx.shadowColor = "transparent";
  const sheen = ctx.createLinearGradient(boxX, boxY, boxX, boxY + boxH);
  sheen.addColorStop(0, "rgba(255, 255, 255, 0.12)");
  sheen.addColorStop(0.45, "rgba(255, 255, 255, 0.02)");
  sheen.addColorStop(1, "rgba(0, 0, 0, 0.08)");
  ctx.fillStyle = sheen;
  drawRoundedRect(ctx, boxX, boxY, boxW, boxH, radius);
  ctx.fill();

  // Hairline glass border
  ctx.lineWidth = Math.max(1.2, fontSize * 0.032);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
  drawRoundedRect(ctx, boxX, boxY, boxW, boxH, radius);
  ctx.stroke();
  ctx.restore();

  // Crisp studio typography with subtle active-word emphasis
  for (const line of lines) {
    for (const item of line.words) {
      const isPast = item.wordIndex < state.activeWordIndex;
      const isActive = item.wordIndex === state.activeWordIndex;
      const lift = isActive ? 1 + (state.popScale - 1) * 0.35 : 1;
      const cx = item.x + item.width / 2;
      const cy = item.y;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(lift, lift);

      if (isActive) {
        const highlight =
          item.word.emphasis === "alert"
            ? ALERT_COLOR
            : item.word.emphasis === "accent"
              ? style.accentColor
              : style.activeColor;
        ctx.shadowColor = withAlpha(highlight, 0.55);
        ctx.shadowBlur = fontSize * 0.28;
        ctx.fillStyle =
          item.word.emphasis === "none" ? style.primaryColor : highlight;
        ctx.fillText(item.displayText, 0, 0);

        // Subtle underline pill accent for active word
        ctx.shadowColor = "transparent";
        const barH = Math.max(2.5, fontSize * 0.07);
        ctx.fillStyle = highlight;
        drawRoundedRect(
          ctx,
          -item.width / 2,
          fontSize * 0.54,
          item.width,
          barH,
          barH / 2,
        );
        ctx.fill();
      } else if (isPast) {
        ctx.fillStyle =
          item.word.emphasis === "alert"
            ? ALERT_COLOR
            : item.word.emphasis === "accent"
              ? style.accentColor
              : withAlpha(style.primaryColor, 0.94);
        ctx.fillText(item.displayText, 0, 0);
      } else {
        ctx.fillStyle = withAlpha(style.primaryColor, 0.55);
        ctx.fillText(item.displayText, 0, 0);
      }

      ctx.restore();
    }
  }
}

/**
 * Draws the toggleable TikTok / Reels / Shorts safe-zone guide ONLY on the
 * live preview canvas (never burned into exported videos).
 */
export function renderSafeZoneOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): void {
  if (width < 2 || height < 2) return;
  const isVertical = height >= width * 1.15;

  ctx.save();
  try {
    const topZone = isVertical ? height * 0.12 : height * 0.1;
    const bottomZone = isVertical ? height * 0.21 : height * 0.16;
    const rightRail = isVertical ? width * 0.15 : width * 0.08;
    const leftPad = width * 0.04;

    // Unsafe shaded zones
    ctx.fillStyle = "rgba(239, 68, 68, 0.18)";
    ctx.fillRect(0, 0, width, topZone);
    ctx.fillRect(0, height - bottomZone, width, bottomZone);
    ctx.fillRect(
      width - rightRail,
      topZone,
      rightRail,
      height - topZone - bottomZone,
    );

    // Safe boundary dashed frame
    ctx.strokeStyle = "rgba(169, 186, 138, 0.85)";
    ctx.lineWidth = Math.max(1.5, Math.min(width, height) * 0.0025);
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(
      leftPad,
      topZone,
      width - leftPad - rightRail,
      height - topZone - bottomZone,
    );
    ctx.setLineDash([]);

    // Labels
    const labelSize = Math.max(11, Math.round(Math.min(width, height) * 0.02));
    ctx.font = `600 ${labelSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.textAlign = "center";
    ctx.fillText("TOP UI / STATUS BAR", width / 2, topZone / 2);
    ctx.fillText(
      "TIKTOK / REELS / SHORTS CAPTION & AUDIO UI",
      width / 2,
      height - bottomZone / 2,
    );

    // Safe badge inside safe area
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(169, 186, 138, 0.95)";
    ctx.fillText("SAFE CAPTION ZONE", leftPad + 10, topZone + labelSize * 1.1);
  } finally {
    ctx.restore();
  }
}
