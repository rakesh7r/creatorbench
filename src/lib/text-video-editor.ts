/**
 * Text-Based Video Editor — pure, framework-free engine.
 *
 * Everything here is deterministic and DOM-free so it can be unit tested with
 * `node --test`. Browser-only work (Whisper, FFmpeg, demo synthesis, playback)
 * lives in `src/lib/text-video-editor/*` and builds on these primitives.
 */

export type TokenKind = "word" | "silence";

export interface TranscriptToken {
  id: string;
  kind: TokenKind;
  text: string;
  /** Source-timeline start, seconds. */
  start: number;
  /** Source-timeline end, seconds. */
  end: number;
  deleted: boolean;
  isFiller: boolean;
  /**
   * Silence tokens only: when set, the pause is shortened to this many seconds
   * of natural breath (half kept on each side) instead of being fully cut.
   */
  trimTo?: number | null;
}

export interface TimedWord {
  text: string;
  start: number;
  end: number;
}

export interface TimeRange {
  start: number;
  end: number;
}

export interface SubtitleCue {
  index: number;
  start: number;
  end: number;
  text: string;
}

export type MediaKind = "video" | "audio";
export type AudioExportFormat = "wav" | "mp3";

/* ------------------------------------------------------------------ */
/* Constants                                                           */
/* ------------------------------------------------------------------ */

export const SILENCE_THRESHOLD_OPTIONS = [0.6, 1.0, 1.5] as const;
export const DEFAULT_SILENCE_THRESHOLD_SEC = 0.6;
export const FILLER_GUARD_SEC = 0.03;
export const MICRO_GAP_SEC = 0.08;
export const BREATH_SEC = 0.25;
export const MIN_KEEP_SEC = 0.05;
export const DEFAULT_EDL_FPS = 30;
export const EDL_FPS_OPTIONS = [24, 25, 30, 60] as const;

/** Default single- and multi-word filler phrases (normalized, lowercase). */
export const DEFAULT_FILLER_PHRASES: readonly string[] = [
  "um",
  "uh",
  "umm",
  "uhh",
  "er",
  "ah",
  "erm",
  "uhm",
  "you know",
  "i mean",
  "basically",
  "literally",
  "sort of",
  "kind of",
];

/** Elongated hesitation sounds: "ummm", "uhhh", "errr", "ahh", "hmm". */
const VOCAL_FILLER_PATTERN = /^(?:u+h*m+|u+h+|e+r+m*|a+h+|h+m+)$/;

/** "what kind of", "a sort of" — descriptive, not filler. */
const KIND_SORT_BLOCKERS = new Set([
  "what",
  "this",
  "that",
  "these",
  "those",
  "the",
  "a",
  "an",
  "any",
  "some",
  "every",
  "which",
  "one",
  "same",
  "different",
  "new",
  "right",
]);

/** "do you know", "if you know" — real questions/clauses, not filler. */
const YOU_KNOW_BLOCKERS = new Set([
  "do",
  "did",
  "does",
  "dont",
  "didnt",
  "if",
  "would",
  "will",
  "could",
  "should",
  "might",
  "may",
  "what",
  "as",
]);

/* ------------------------------------------------------------------ */
/* Small numeric helpers                                               */
/* ------------------------------------------------------------------ */

export function roundTime(seconds: number): number {
  if (!Number.isFinite(seconds)) return 0;
  return Math.round(seconds * 1000) / 1000;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function formatClock(seconds: number, withTenths = true): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const totalTenths = Math.floor(safe * 10 + 1e-6);
  const tenths = totalTenths % 10;
  const totalSec = Math.floor(totalTenths / 10);
  const secs = totalSec % 60;
  const mins = Math.floor(totalSec / 60) % 60;
  const hours = Math.floor(totalSec / 3600);
  const base = hours
    ? `${hours}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
    : `${mins}:${String(secs).padStart(2, "0")}`;
  return withTenths ? `${base}.${tenths}` : base;
}

/* ------------------------------------------------------------------ */
/* Filler detection                                                    */
/* ------------------------------------------------------------------ */

/** Lowercase, strip apostrophes and surrounding punctuation: "Um," → "um". */
export function normalizeWord(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, "");
}

/** Parses a comma/newline separated custom filler list into normalized phrases. */
export function parseCustomFillers(input: string): string[] {
  const seen = new Set<string>();
  for (const raw of input.split(/[,\n;]+/)) {
    const phrase = raw
      .split(/\s+/)
      .map(normalizeWord)
      .filter(Boolean)
      .join(" ");
    if (phrase) seen.add(phrase);
  }
  return [...seen];
}

function phraseBlocked(phrase: string, previousWord: string | undefined): boolean {
  if (!previousWord) return false;
  if (phrase === "kind of" || phrase === "sort of") {
    return KIND_SORT_BLOCKERS.has(previousWord);
  }
  if (phrase === "you know") return YOU_KNOW_BLOCKERS.has(previousWord);
  return false;
}

/**
 * Flags which normalized words belong to a filler phrase. Longest phrases win,
 * so "you know" is matched before a custom single-word "you" would be.
 */
export function detectFillerFlags(
  normalizedWords: readonly string[],
  phrases: readonly string[] = DEFAULT_FILLER_PHRASES,
): boolean[] {
  const flags = normalizedWords.map(() => false);
  const parsed = [...new Set(phrases)]
    .map((phrase) => phrase.split(/\s+/).map(normalizeWord).filter(Boolean))
    .filter((parts) => parts.length > 0)
    .sort((a, b) => b.length - a.length);

  for (let index = 0; index < normalizedWords.length; index += 1) {
    if (flags[index]) continue;
    const word = normalizedWords[index];
    if (!word) continue;

    let matched = 0;
    for (const parts of parsed) {
      if (index + parts.length > normalizedWords.length) continue;
      const hit = parts.every((part, offset) => normalizedWords[index + offset] === part);
      if (!hit) continue;
      if (phraseBlocked(parts.join(" "), normalizedWords[index - 1])) continue;
      matched = parts.length;
      break;
    }
    if (!matched && VOCAL_FILLER_PATTERN.test(word)) matched = 1;
    for (let offset = 0; offset < matched; offset += 1) flags[index + offset] = true;
    if (matched > 1) index += matched - 1;
  }
  return flags;
}

/**
 * Re-tags `isFiller` on word tokens. Phrases only match across adjacent word
 * tokens — an inserted silence chip breaks a phrase.
 */
export function tagFillers(
  tokens: readonly TranscriptToken[],
  phrases: readonly string[] = DEFAULT_FILLER_PHRASES,
): TranscriptToken[] {
  const result = tokens.map((token) => ({ ...token, isFiller: false }));
  let run: number[] = [];
  const flush = () => {
    if (run.length === 0) return;
    const flags = detectFillerFlags(
      run.map((index) => normalizeWord(result[index].text)),
      phrases,
    );
    run.forEach((index, offset) => {
      result[index].isFiller = flags[offset];
    });
    run = [];
  };
  result.forEach((token, index) => {
    if (token.kind === "word") run.push(index);
    else flush();
  });
  flush();
  return result;
}

/* ------------------------------------------------------------------ */
/* Silence analysis (decoded PCM)                                      */
/* ------------------------------------------------------------------ */

export interface SilenceAnalysisOptions {
  /** Absolute floor: anything quieter is always silence. */
  floorDb?: number;
  /** Absolute ceiling: anything louder is never silence. */
  ceilingDb?: number;
  minSilenceSec?: number;
  windowSec?: number;
}

function dbToAmplitude(db: number): number {
  return 10 ** (db / 20);
}

/**
 * Finds quiet stretches in mono PCM with an adaptive threshold
 * (3× the room-noise floor, bounded by `floorDb`..`ceilingDb`), mirroring
 * the windowed-RMS approach used by CreatorBench's Silence Trimmer.
 */
export function detectSilentRanges(
  pcm: Float32Array,
  sampleRate: number,
  options: SilenceAnalysisOptions = {},
): TimeRange[] {
  const { floorDb = -48, ceilingDb = -28, minSilenceSec = 0.2, windowSec = 0.01 } = options;
  if (pcm.length === 0 || sampleRate <= 0) return [];
  const windowSize = Math.max(1, Math.round(sampleRate * windowSec));
  const windowCount = Math.ceil(pcm.length / windowSize);
  const rms = new Float32Array(windowCount);
  for (let w = 0; w < windowCount; w += 1) {
    const from = w * windowSize;
    const to = Math.min(pcm.length, from + windowSize);
    let energy = 0;
    for (let i = from; i < to; i += 1) energy += pcm[i] * pcm[i];
    rms[w] = Math.sqrt(energy / Math.max(1, to - from));
  }

  const sorted = Array.from(rms).sort((a, b) => a - b);
  const noiseFloor = sorted[Math.floor(sorted.length * 0.1)] ?? 0;
  const threshold = clamp(noiseFloor * 3, dbToAmplitude(floorDb), dbToAmplitude(ceilingDb));
  const minWindows = Math.max(1, Math.round(minSilenceSec / windowSec));

  const ranges: TimeRange[] = [];
  let quietStart = -1;
  for (let w = 0; w <= windowCount; w += 1) {
    if (w < windowCount && rms[w] < threshold) {
      if (quietStart < 0) quietStart = w;
      continue;
    }
    if (quietStart >= 0 && w - quietStart >= minWindows) {
      ranges.push({
        start: roundTime((quietStart * windowSize) / sampleRate),
        end: roundTime(Math.min(pcm.length, w * windowSize) / sampleRate),
      });
    }
    quietStart = -1;
  }
  return ranges;
}

/** Downsampled absolute peaks (0..1) for drawing a waveform strip. */
export function computePeaks(pcm: Float32Array, buckets: number): number[] {
  const count = Math.max(1, Math.floor(buckets));
  if (pcm.length === 0) return new Array(count).fill(0);
  const size = pcm.length / count;
  const peaks: number[] = [];
  let max = 0;
  for (let b = 0; b < count; b += 1) {
    const from = Math.floor(b * size);
    const to = Math.max(from + 1, Math.floor((b + 1) * size));
    let peak = 0;
    for (let i = from; i < to && i < pcm.length; i += 1) {
      const v = Math.abs(pcm[i]);
      if (v > peak) peak = v;
    }
    peaks.push(peak);
    if (peak > max) max = peak;
  }
  return max > 0 ? peaks.map((p) => Math.round((p / max) * 1000) / 1000) : peaks;
}

/**
 * Whisper often stretches a word's timestamps across the pause that follows
 * it. Pulls word edges back to the measured silent audio so pause chips and
 * cuts land on real dead air instead of clipping speech.
 */
export function refineWordsWithSilence(
  words: readonly TimedWord[],
  silentRanges: readonly TimeRange[],
  minWordSec = 0.08,
): TimedWord[] {
  const result = words.map((word) => ({ ...word }));
  if (result.length === 0 || silentRanges.length === 0) return result;
  const tolerance = 0.02;

  for (let i = 0; i < result.length - 1; i += 1) {
    const a = result[i];
    const b = result[i + 1];
    const lo = a.start + minWordSec;
    const hi = b.end - minWordSec;
    const boundaryLo = Math.min(a.end, b.start) - tolerance;
    const boundaryHi = Math.max(a.end, b.start) + tolerance;
    for (const range of silentRanges) {
      if (range.end < boundaryLo || range.start > boundaryHi) continue;
      if (range.end <= lo || range.start >= hi) continue;
      a.end = roundTime(Math.max(lo, Math.min(a.end, range.start)));
      b.start = roundTime(Math.min(hi, Math.max(b.start, range.end)));
    }
    if (b.start < a.end) b.start = a.end;
  }

  const first = result[0];
  for (const range of silentRanges) {
    if (range.start <= first.start + tolerance && range.end > first.start) {
      first.start = roundTime(Math.min(first.end - minWordSec, range.end));
    }
  }
  const last = result[result.length - 1];
  for (const range of silentRanges) {
    if (range.end >= last.end - tolerance && range.start < last.end) {
      last.end = roundTime(Math.max(last.start + minWordSec, range.start));
    }
  }
  return result;
}

/* ------------------------------------------------------------------ */
/* Token construction                                                  */
/* ------------------------------------------------------------------ */

export interface BuildTokensOptions {
  duration?: number;
  silenceThreshold?: number;
  fillers?: readonly string[];
}

function sanitizeWords(words: readonly TimedWord[], duration: number): TimedWord[] {
  const limit = duration > 0 ? duration : Number.POSITIVE_INFINITY;
  return words
    .map((word) => ({
      text: word.text.trim(),
      start: roundTime(clamp(word.start, 0, limit)),
      end: roundTime(clamp(word.end, 0, limit)),
    }))
    .filter((word) => word.text.length > 0)
    .map((word) => ({ ...word, end: roundTime(Math.max(word.end, word.start + 0.02)) }))
    .sort((a, b) => a.start - b.start || a.end - b.end);
}

function silenceToken(start: number, end: number): TranscriptToken {
  const duration = roundTime(end - start);
  return {
    id: `s-${Math.round(start * 1000)}`,
    kind: "silence",
    text: `${duration.toFixed(1)}s`,
    start: roundTime(start),
    end: roundTime(end),
    deleted: false,
    isFiller: false,
    trimTo: null,
  };
}

/**
 * Drops existing silence tokens and re-inserts pause chips for every gap of at
 * least `threshold` seconds (including lead-in and tail). Word edits and edits
 * to surviving pauses (same start time) are preserved.
 */
export function insertSilenceTokens(
  tokens: readonly TranscriptToken[],
  threshold: number,
  duration: number,
): TranscriptToken[] {
  const previous = new Map(
    tokens.filter((t) => t.kind === "silence").map((t) => [t.id, t] as const),
  );
  const words = tokens.filter((t) => t.kind === "word").sort((a, b) => a.start - b.start);
  const result: TranscriptToken[] = [];
  const minGap = Math.max(0.05, threshold);
  const push = (start: number, end: number) => {
    if (end - start + 1e-9 < minGap) return;
    const fresh = silenceToken(start, end);
    const old = previous.get(fresh.id);
    result.push(old && Math.abs(old.end - fresh.end) < 0.002 ? { ...fresh, deleted: old.deleted, trimTo: old.trimTo ?? null } : fresh);
  };

  let cursor = 0;
  for (const word of words) {
    push(cursor, word.start);
    result.push({ ...word });
    cursor = Math.max(cursor, word.end);
  }
  if (words.length > 0 && duration > 0) push(cursor, duration);
  return result;
}

export function buildTokens(
  words: readonly TimedWord[],
  options: BuildTokensOptions = {},
): TranscriptToken[] {
  const duration = options.duration ?? 0;
  const threshold = options.silenceThreshold ?? DEFAULT_SILENCE_THRESHOLD_SEC;
  const clean = sanitizeWords(words, duration);
  const wordTokens: TranscriptToken[] = clean.map((word, index) => ({
    id: `w${index}`,
    kind: "word",
    text: word.text,
    start: word.start,
    end: word.end,
    deleted: false,
    isFiller: false,
  }));
  const withSilences = insertSilenceTokens(wordTokens, threshold, duration);
  return tagFillers(withSilences, options.fillers ?? DEFAULT_FILLER_PHRASES);
}

/* ------------------------------------------------------------------ */
/* Edit operations                                                     */
/* ------------------------------------------------------------------ */

export function correctTranscriptWord(
  tokens: TranscriptToken[], id: string, replacement: string,
  fillers: readonly string[] = DEFAULT_FILLER_PHRASES,
): TranscriptToken[] {
  const text = replacement.trim();
  const target = tokens.find((token) => token.kind === "word" && token.id === id);
  if (!target || !text || text === target.text) return tokens;
  return tagFillers(tokens.map((token) => token === target ? { ...token, text } : token), fillers);
}

export function setTokensDeleted(
  tokens: readonly TranscriptToken[],
  ids: Iterable<string>,
  deleted: boolean,
): TranscriptToken[] {
  const targets = new Set(ids);
  return tokens.map((token) =>
    targets.has(token.id)
      ? { ...token, deleted, trimTo: deleted ? token.trimTo ?? null : token.kind === "silence" ? null : token.trimTo }
      : token,
  );
}

/** Cuts the selection, or restores it when every selected token is already cut. */
export function toggleTokensDeleted(
  tokens: readonly TranscriptToken[],
  ids: Iterable<string>,
): TranscriptToken[] {
  const targets = new Set(ids);
  const selected = tokens.filter((token) => targets.has(token.id));
  if (selected.length === 0) return [...tokens];
  const allCut = selected.every((token) => token.deleted || (token.trimTo ?? null) !== null);
  return setTokensDeleted(tokens, targets, !allCut);
}

/** Inclusive id range between two tokens, in transcript order. */
export function selectRange(
  tokens: readonly TranscriptToken[],
  anchorId: string,
  focusId: string,
): string[] {
  const a = tokens.findIndex((token) => token.id === anchorId);
  const b = tokens.findIndex((token) => token.id === focusId);
  if (a < 0 || b < 0) return b >= 0 ? [focusId] : [];
  const [from, to] = a <= b ? [a, b] : [b, a];
  return tokens.slice(from, to + 1).map((token) => token.id);
}

export function countFillers(tokens: readonly TranscriptToken[], onlyKept = true): number {
  return tokens.filter((t) => t.kind === "word" && t.isFiller && (!onlyKept || !t.deleted)).length;
}

export function removeAllFillers(tokens: readonly TranscriptToken[]): TranscriptToken[] {
  return tokens.map((token) =>
    token.kind === "word" && token.isFiller ? { ...token, deleted: true } : token,
  );
}

export function countLongSilences(tokens: readonly TranscriptToken[], minSec: number, breath = BREATH_SEC): number {
  return tokens.filter(
    (t) =>
      t.kind === "silence" &&
      !t.deleted &&
      (t.trimTo ?? null) === null &&
      t.end - t.start > Math.max(minSec, breath + MICRO_GAP_SEC),
  ).length;
}

/** Shortens every kept pause longer than `minSec` to a natural `breath`. */
export function shortenSilences(
  tokens: readonly TranscriptToken[],
  minSec: number,
  breath = BREATH_SEC,
): TranscriptToken[] {
  return tokens.map((token) =>
    token.kind === "silence" &&
    !token.deleted &&
    token.end - token.start > Math.max(minSec, breath + MICRO_GAP_SEC)
      ? { ...token, trimTo: breath }
      : token,
  );
}

export function restoreAllCuts(tokens: readonly TranscriptToken[]): TranscriptToken[] {
  return tokens.map((token) =>
    token.deleted || (token.trimTo ?? null) !== null ? { ...token, deleted: false, trimTo: null } : token,
  );
}

export function countCuts(tokens: readonly TranscriptToken[]): number {
  return tokens.filter((t) => t.deleted || (t.trimTo ?? null) !== null).length;
}

/** Index of the token playing at `time` (source timeline), or -1. */
export function findActiveTokenIndex(tokens: readonly TranscriptToken[], time: number): number {
  let lo = 0;
  let hi = tokens.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const token = tokens[mid];
    if (time < token.start) hi = mid - 1;
    else if (time >= token.end) lo = mid + 1;
    else return mid;
  }
  return -1;
}

/* ------------------------------------------------------------------ */
/* Undo / redo                                                         */
/* ------------------------------------------------------------------ */

export interface EditHistory<T> {
  past: T[];
  present: T;
  future: T[];
}

export function createHistory<T>(present: T): EditHistory<T> {
  return { past: [], present, future: [] };
}

export function commitHistory<T>(history: EditHistory<T>, next: T, limit = 200): EditHistory<T> {
  if (Object.is(next, history.present)) return history;
  const past = [...history.past, history.present];
  return { past: past.length > limit ? past.slice(past.length - limit) : past, present: next, future: [] };
}

export function undoHistory<T>(history: EditHistory<T>): EditHistory<T> {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1];
  return { past: history.past.slice(0, -1), present: previous, future: [history.present, ...history.future] };
}

export function redoHistory<T>(history: EditHistory<T>): EditHistory<T> {
  if (history.future.length === 0) return history;
  const [next, ...future] = history.future;
  return { past: [...history.past, history.present], present: next, future };
}

/* ------------------------------------------------------------------ */
/* Keep-range compiler                                                 */
/* ------------------------------------------------------------------ */

export interface CompileOptions {
  /** Pulled back from kept neighbouring words so syllables aren't clipped. */
  guardSec?: number;
  /** Cuts shorter than this are dropped (kept ranges merge). */
  microGapSec?: number;
  /** Kept slivers shorter than this are dropped. */
  minKeepSec?: number;
}

export interface CompiledEdit {
  keep: TimeRange[];
  cuts: TimeRange[];
  originalDuration: number;
  editedDuration: number;
  savedSec: number;
  savedPct: number;
}

interface TimelinePiece {
  start: number;
  end: number;
  deleted: boolean;
  isWord: boolean;
}

function mergeRanges(ranges: TimeRange[]): TimeRange[] {
  const sorted = ranges.filter((r) => r.end > r.start).sort((a, b) => a.start - b.start);
  const merged: TimeRange[] = [];
  for (const range of sorted) {
    const last = merged[merged.length - 1];
    if (last && range.start <= last.end + 1e-9) last.end = Math.max(last.end, range.end);
    else merged.push({ ...range });
  }
  return merged;
}

function complement(cuts: TimeRange[], total: number): TimeRange[] {
  const keep: TimeRange[] = [];
  let cursor = 0;
  for (const cut of cuts) {
    if (cut.start > cursor) keep.push({ start: cursor, end: Math.min(cut.start, total) });
    cursor = Math.max(cursor, cut.end);
  }
  if (cursor < total) keep.push({ start: cursor, end: total });
  return keep.filter((r) => r.end > r.start);
}

/**
 * Compiles the non-destructive token edits into sorted source-timeline keep
 * ranges. Contiguous cut tokens (and the small gaps between them) merge into
 * one cut, cut edges are pulled back by `guardSec` from kept words, shortened
 * pauses keep a centred breath, and micro-gaps/slivers are collapsed.
 */
export function compileKeepRanges(
  tokens: readonly TranscriptToken[],
  totalDuration: number,
  options: CompileOptions = {},
): CompiledEdit {
  const guard = options.guardSec ?? FILLER_GUARD_SEC;
  const microGap = options.microGapSec ?? MICRO_GAP_SEC;
  const minKeep = options.minKeepSec ?? MIN_KEEP_SEC;
  const sorted = [...tokens].sort((a, b) => a.start - b.start || a.end - b.end);
  const lastEnd = sorted.reduce((max, t) => Math.max(max, t.end), 0);
  const total = Number.isFinite(totalDuration) && totalDuration > 0 ? totalDuration : lastEnd;

  const pieces: TimelinePiece[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const token = sorted[i];
    const prevToken = sorted[i - 1];
    if (prevToken && token.start > prevToken.end) {
      pieces.push({ start: prevToken.end, end: token.start, deleted: prevToken.deleted && token.deleted, isWord: false });
    }
    pieces.push({
      start: Math.max(0, token.start),
      end: Math.min(total, token.end),
      deleted: token.deleted,
      isWord: token.kind === "word",
    });
  }

  const cuts: TimeRange[] = [];
  let i = 0;
  while (i < pieces.length) {
    if (!pieces[i].deleted) {
      i += 1;
      continue;
    }
    let j = i;
    let runEnd = pieces[i].end;
    while (j + 1 < pieces.length && pieces[j + 1].deleted) {
      j += 1;
      runEnd = Math.max(runEnd, pieces[j].end);
    }
    let lo = pieces[i].start;
    let hi = runEnd;
    let prevKeptWord: TimelinePiece | null = null;
    for (let k = i - 1; k >= 0; k -= 1) {
      if (!pieces[k].deleted && pieces[k].isWord) {
        prevKeptWord = pieces[k];
        break;
      }
    }
    let nextKeptWord: TimelinePiece | null = null;
    for (let k = j + 1; k < pieces.length; k += 1) {
      if (!pieces[k].deleted && pieces[k].isWord) {
        nextKeptWord = pieces[k];
        break;
      }
    }
    if (prevKeptWord) lo = Math.max(lo, prevKeptWord.end + guard);
    if (nextKeptWord) hi = Math.min(hi, nextKeptWord.start - guard);
    if (hi > lo) cuts.push({ start: lo, end: hi });
    i = j + 1;
  }

  for (const token of sorted) {
    const trimTo = token.trimTo ?? null;
    if (token.kind !== "silence" || token.deleted || trimTo === null) continue;
    const breath = Math.max(0, trimTo);
    const isLeading = token.start <= 0.005;
    const isTrailing = total > 0 && token.end >= total - 0.005;
    let lo: number;
    let hi: number;
    if (isLeading && !isTrailing) {
      lo = token.start;
      hi = token.end - breath;
    } else if (isTrailing && !isLeading) {
      lo = token.start + breath;
      hi = token.end;
    } else {
      const half = breath / 2;
      lo = token.start + half;
      hi = token.end - half;
    }
    if (hi - lo >= microGap) cuts.push({ start: lo, end: hi });
  }

  const significant = mergeRanges(
    cuts.map((c) => ({ start: clamp(c.start, 0, total), end: clamp(c.end, 0, total) })),
  ).filter((c) => c.end - c.start >= microGap);

  let keep = complement(significant, total).filter(
    (r) => r.end - r.start >= minKeep || (r.start === 0 && r.end === total),
  );
  keep = keep.map((r) => ({ start: roundTime(r.start), end: roundTime(r.end) })).filter((r) => r.end > r.start);
  const finalCuts = complement(keep, total).map((r) => ({ start: roundTime(r.start), end: roundTime(r.end) }));
  const editedDuration = roundTime(keep.reduce((sum, r) => sum + (r.end - r.start), 0));
  const originalDuration = roundTime(total);
  const savedSec = roundTime(Math.max(0, originalDuration - editedDuration));
  return {
    keep,
    cuts: finalCuts.filter((r) => r.end > r.start),
    originalDuration,
    editedDuration,
    savedSec,
    savedPct: originalDuration > 0 ? Math.round((savedSec / originalDuration) * 1000) / 10 : 0,
  };
}

/* ------------------------------------------------------------------ */
/* Timeline mapping                                                    */
/* ------------------------------------------------------------------ */

/** Source → edited time. Times inside a cut snap to the next kept frame. */
export function mapSourceToEdited(time: number, keep: readonly TimeRange[]): number {
  let acc = 0;
  for (const range of keep) {
    if (time < range.start) return roundTime(acc);
    if (time <= range.end) return roundTime(acc + time - range.start);
    acc += range.end - range.start;
  }
  return roundTime(acc);
}

/** Edited → source time. */
export function mapEditedToSource(time: number, keep: readonly TimeRange[]): number {
  let acc = 0;
  for (const range of keep) {
    const length = range.end - range.start;
    if (time <= acc + length) return roundTime(range.start + Math.max(0, time - acc));
    acc += length;
  }
  return keep.length ? keep[keep.length - 1].end : 0;
}

export type PlaybackSkip = { action: "none" } | { action: "seek"; to: number } | { action: "end" };

/**
 * Decides whether edited-mode playback must jump. Seeks slightly early
 * (`lookahead`) so the tail of a cut never leaks out between animation frames.
 */
export function resolvePlaybackSkip(
  time: number,
  keep: readonly TimeRange[],
  lookahead = 0.012,
): PlaybackSkip {
  if (keep.length === 0) return { action: "end" };
  for (let index = 0; index < keep.length; index += 1) {
    const range = keep[index];
    if (time < range.start - 1e-3) return { action: "seek", to: range.start };
    if (time < range.end - lookahead) return { action: "none" };
    if (time < range.end + 1e-3 || index === keep.length - 1) {
      const next = keep[index + 1];
      if (!next) return time >= range.end - 1e-3 ? { action: "end" } : { action: "none" };
      return { action: "seek", to: next.start };
    }
  }
  return { action: "end" };
}

/** Kept word tokens with timestamps on the edited timeline. */
export function remapWordsToEdited(
  tokens: readonly TranscriptToken[],
  keep: readonly TimeRange[],
): TimedWord[] {
  const words: TimedWord[] = [];
  for (const token of tokens) {
    if (token.kind !== "word" || token.deleted) continue;
    let first: number | null = null;
    let last: number | null = null;
    let kept = 0;
    for (const range of keep) {
      const lo = Math.max(token.start, range.start);
      const hi = Math.min(token.end, range.end);
      if (hi <= lo) continue;
      kept += hi - lo;
      if (first === null) first = lo;
      last = hi;
    }
    if (first === null || last === null || kept < 0.02) continue;
    words.push({
      text: token.text,
      start: mapSourceToEdited(first, keep),
      end: mapSourceToEdited(last, keep),
    });
  }
  return words;
}

/* ------------------------------------------------------------------ */
/* Subtitles & transcripts                                             */
/* ------------------------------------------------------------------ */

export interface CueOptions {
  maxWords?: number;
  maxChars?: number;
  maxGapSec?: number;
}

export function buildCues(words: readonly TimedWord[], options: CueOptions = {}): SubtitleCue[] {
  const { maxWords = 7, maxChars = 42, maxGapSec = 0.8 } = options;
  const groups: TimedWord[][] = [];
  let bucket: TimedWord[] = [];
  for (const word of words) {
    const prev = bucket[bucket.length - 1];
    const chars = [...bucket, word].map((w) => w.text).join(" ").length;
    if (prev && (word.start - prev.end > maxGapSec || chars > maxChars)) {
      groups.push(bucket);
      bucket = [];
    }
    bucket.push(word);
    if (bucket.length >= maxWords || /[.!?]["')\]]*$/.test(word.text)) {
      groups.push(bucket);
      bucket = [];
    }
  }
  if (bucket.length) groups.push(bucket);

  const cues = groups.map((group, index) => ({
    index: index + 1,
    start: roundTime(group[0].start),
    end: roundTime(Math.max(group[group.length - 1].end, group[0].start + 0.3)),
    text: group.map((w) => w.text).join(" ").trim(),
  }));
  for (let index = 0; index < cues.length - 1; index += 1) {
    if (cues[index].end > cues[index + 1].start) {
      cues[index].end = roundTime(Math.max(cues[index].start + 0.05, cues[index + 1].start));
    }
  }
  return cues;
}

export function formatTimestamp(seconds: number, separator: "," | "."): string {
  const totalMs = Math.max(0, Math.round(seconds * 1000));
  const ms = totalMs % 1000;
  const totalSec = Math.floor(totalMs / 1000);
  const hh = Math.floor(totalSec / 3600);
  const mm = Math.floor(totalSec / 60) % 60;
  const ss = totalSec % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}${separator}${String(ms).padStart(3, "0")}`;
}

export function serializeSrt(cues: readonly SubtitleCue[]): string {
  return cues
    .map((cue, index) => `${index + 1}\n${formatTimestamp(cue.start, ",")} --> ${formatTimestamp(cue.end, ",")}\n${cue.text}\n`)
    .join("\n");
}

export function serializeVtt(cues: readonly SubtitleCue[]): string {
  const body = cues
    .map((cue) => `${formatTimestamp(cue.start, ".")} --> ${formatTimestamp(cue.end, ".")}\n${cue.text}\n`)
    .join("\n");
  return `WEBVTT\n\n${body}`;
}

/** SRT/VTT with timestamps recalculated for the edited (cut) video. */
export function buildRemappedSubtitles(
  tokens: readonly TranscriptToken[],
  keep: readonly TimeRange[],
  format: "srt" | "vtt",
): string {
  const cues = buildCues(remapWordsToEdited(tokens, keep));
  return format === "srt" ? serializeSrt(cues) : serializeVtt(cues);
}

export interface TranscriptExportOptions {
  format: "txt" | "md";
  title?: string;
  paragraphGapSec?: number;
  compiled?: CompiledEdit;
}

function capitalize(text: string): string {
  return text.replace(/^([^a-zA-Z]*)([a-z])/, (_, lead: string, ch: string) => lead + ch.toUpperCase());
}

/**
 * Clean, cut-aware transcript: deleted words are gone, long pauses start new
 * paragraphs, and sentences orphaned by a removed filler are re-capitalised.
 */
export function buildCleanTranscript(
  tokens: readonly TranscriptToken[],
  options: TranscriptExportOptions,
): string {
  const gap = options.paragraphGapSec ?? 1.2;
  const paragraphs: { start: number; words: string[] }[] = [];
  let current: { start: number; words: string[] } | null = null;
  let pendingBreak = false;
  let prevKept = "";

  for (const token of tokens) {
    if (token.kind === "silence") {
      if (token.end - token.start >= gap) pendingBreak = true;
      continue;
    }
    if (token.deleted) continue;
    if (!current || pendingBreak) {
      current = { start: token.start, words: [] };
      paragraphs.push(current);
      pendingBreak = false;
    }
    let text = token.text.trim();
    const startsSentence = current.words.length === 0 || /[.!?]["')\]]*$/.test(prevKept);
    if (startsSentence) text = capitalize(text);
    current.words.push(text);
    prevKept = text;
  }

  const blocks = paragraphs.map((p) => p.words.join(" ").replace(/\s+([,.!?;:])/g, "$1"));
  if (options.format === "txt") return blocks.length ? `${blocks.join("\n\n")}\n` : "";

  const lines: string[] = [`# ${options.title?.trim() || "Edited transcript"}`, ""];
  if (options.compiled) {
    const c = options.compiled;
    lines.push(
      `> ${formatClock(c.originalDuration, false)} → ${formatClock(c.editedDuration, false)} · saved ${c.savedSec.toFixed(1)}s (${c.savedPct}%) · edited locally with CreatorBench`,
      "",
    );
  }
  paragraphs.forEach((p, index) => {
    const stamp = options.compiled ? mapSourceToEdited(p.start, options.compiled.keep) : p.start;
    lines.push(`**[${formatClock(stamp, false)}]** ${blocks[index]}`, "");
  });
  return `${lines.join("\n").trimEnd()}\n`;
}

/* ------------------------------------------------------------------ */
/* CMX 3600 EDL                                                        */
/* ------------------------------------------------------------------ */

export function framesToTimecode(frames: number, fps: number): string {
  const f = Math.max(0, Math.round(frames));
  const hh = Math.floor(f / (fps * 3600));
  const mm = Math.floor(f / (fps * 60)) % 60;
  const ss = Math.floor(f / fps) % 60;
  const ff = f % fps;
  return [hh, mm, ss, ff].map((v) => String(v).padStart(2, "0")).join(":");
}

export interface EdlOptions {
  title?: string;
  clipName: string;
  fps?: number;
  mediaKind?: MediaKind;
  hasAudio?: boolean;
}

/** CMX 3600 cut list (Premiere Pro / DaVinci Resolve) for the kept ranges. */
export function formatCmx3600Edl(keep: readonly TimeRange[], options: EdlOptions): string {
  const fps = Math.max(1, Math.round(options.fps ?? DEFAULT_EDL_FPS));
  const kind = options.mediaKind ?? "video";
  const track = kind === "audio" ? "AA" : options.hasAudio === false ? "V" : "AA/V";
  const clipName = options.clipName.replace(/[\r\n]+/g, " ").trim() || "source";
  const title = (options.title ?? "CreatorBench Text Edit").replace(/[\r\n]+/g, " ").trim();
  const lines = [`TITLE: ${title}`, "FCM: NON-DROP FRAME", ""];
  let record = 0;
  let event = 1;
  for (const range of keep) {
    const srcIn = Math.round(range.start * fps);
    const srcOut = Math.round(range.end * fps);
    if (srcOut <= srcIn) continue;
    if (event > 999) throw new Error("CMX 3600 supports up to 999 edits. Merge some cuts first.");
    const recOut = record + (srcOut - srcIn);
    lines.push(
      `${String(event).padStart(3, "0")}  AX       ${track.padEnd(5)} C        ${framesToTimecode(srcIn, fps)} ${framesToTimecode(srcOut, fps)} ${framesToTimecode(record, fps)} ${framesToTimecode(recOut, fps)}`,
      `* FROM CLIP NAME: ${clipName}`,
      "",
    );
    record = recOut;
    event += 1;
  }
  if (event === 1) throw new Error("Nothing is kept long enough for a single EDL frame.");
  return `${lines.join("\r\n")}\r\n`;
}

/* ------------------------------------------------------------------ */
/* FFmpeg filter_complex builder                                       */
/* ------------------------------------------------------------------ */

export interface FfmpegCutPlanInput {
  inputName: string;
  outputName: string;
  keep: readonly TimeRange[];
  mediaKind: MediaKind;
  hasAudio: boolean;
  audioFormat?: AudioExportFormat;
  /** Short fade at internal joins to avoid audible clicks. */
  fadeSec?: number;
  crf?: number;
}

export interface FfmpegCutPlan {
  filterComplex: string;
  args: string[];
}

const t3 = (value: number) => Math.max(0, value).toFixed(3);

function appendFfmpegEncodeArgs(
  args: string[],
  input: Pick<FfmpegCutPlanInput, "mediaKind" | "hasAudio" | "audioFormat" | "crf">,
): void {
  const crf = input.crf ?? 20;
  if (input.mediaKind === "video") {
    args.push(
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-crf",
      String(crf),
      "-pix_fmt",
      "yuv420p",
    );
    if (input.hasAudio) args.push("-c:a", "aac", "-b:a", "192k");
    else args.push("-an");
    args.push("-movflags", "+faststart");
  } else {
    args.push("-vn");
    if ((input.audioFormat ?? "wav") === "mp3") args.push("-c:a", "libmp3lame", "-q:a", "2");
    else args.push("-c:a", "pcm_s16le");
  }
}

function audioChain(range: TimeRange, index: number, count: number, fadeSec: number): string {
  const duration = range.end - range.start;
  const filters = [`atrim=start=${t3(range.start)}:end=${t3(range.end)}`, "asetpts=PTS-STARTPTS"];
  if (fadeSec > 0 && duration > fadeSec * 4) {
    if (index > 0) filters.push(`afade=t=in:st=0:d=${t3(fadeSec)}`);
    if (index < count - 1) filters.push(`afade=t=out:st=${t3(duration - fadeSec)}:d=${t3(fadeSec)}`);
  }
  return `[0:a]${filters.join(",")}[a${index}]`;
}

/**
 * Frame-accurate trim+concat: every kept range becomes a `trim`/`atrim`
 * branch with reset timestamps, then one `concat` joins them in order.
 */
export function buildFfmpegCutPlan(input: FfmpegCutPlanInput): FfmpegCutPlan {
  const keep = input.keep.filter((r) => r.end > r.start);
  if (keep.length === 0) throw new Error("Nothing is kept — restore some words before exporting.");
  const fade = input.fadeSec ?? 0.012;
  const n = keep.length;
  const parts: string[] = [];
  const pads: string[] = [];
  const wantVideo = input.mediaKind === "video";
  const wantAudio = input.hasAudio;
  if (!wantVideo && !wantAudio) throw new Error("This file has no audio track to export.");

  keep.forEach((range, index) => {
    if (wantVideo) {
      parts.push(
        `[0:v]trim=start=${t3(range.start)}:end=${t3(range.end)},setpts=PTS-STARTPTS,format=yuv420p[v${index}]`,
      );
      pads.push(`[v${index}]`);
    }
    if (wantAudio) {
      parts.push(audioChain(range, index, n, fade));
      pads.push(`[a${index}]`);
    }
  });
  const outs = `${wantVideo ? "[outv]" : ""}${wantAudio ? "[outa]" : ""}`;
  parts.push(`${pads.join("")}concat=n=${n}:v=${wantVideo ? 1 : 0}:a=${wantAudio ? 1 : 0}${outs}`);
  const filterComplex = parts.join(";");

  const args = [
    "-fflags",
    "+genpts",
    "-i",
    input.inputName,
    "-filter_complex",
    filterComplex,
  ];
  if (wantVideo) {
    args.push("-map", "[outv]");
    if (wantAudio) args.push("-map", "[outa]");
  } else {
    args.push("-map", "[outa]");
  }
  appendFfmpegEncodeArgs(args, input);
  args.push(input.outputName);
  return { filterComplex, args };
}

export interface FfmpegSingleSegmentPlanInput {
  inputName: string;
  outputName: string;
  range: TimeRange;
  mediaKind: MediaKind;
  hasAudio: boolean;
  audioFormat?: AudioExportFormat;
  crf?: number;
}

/** One kept range → one small intermediate file (used for reliable multi-cut exports). */
export function buildFfmpegSingleSegmentPlan(input: FfmpegSingleSegmentPlanInput): string[] {
  const { range } = input;
  if (range.end <= range.start) throw new Error("Segment duration must be positive.");
  const start = t3(range.start);
  const end = t3(range.end);
  const parts: string[] = [];
  const wantVideo = input.mediaKind === "video";
  const wantAudio = input.hasAudio;
  if (!wantVideo && !wantAudio) throw new Error("This file has no audio track to export.");

  if (wantVideo) {
    parts.push(
      `[0:v]trim=start=${start}:end=${end},setpts=PTS-STARTPTS,format=yuv420p[v0]`,
    );
  }
  if (wantAudio) {
    parts.push(`[0:a]atrim=start=${start}:end=${end},asetpts=PTS-STARTPTS[a0]`);
  }

  const args = [
    "-fflags",
    "+genpts",
    "-i",
    input.inputName,
    "-filter_complex",
    parts.join(";"),
  ];
  if (wantVideo) args.push("-map", "[v0]");
  if (wantAudio) args.push("-map", "[a0]");
  appendFfmpegEncodeArgs(args, input);
  args.push(input.outputName);
  return args;
}

/** concat demuxer list body (`file 'segment0.mp4'` lines). */
export function buildFfmpegConcatList(segmentNames: readonly string[]): string {
  return segmentNames.map((name) => `file '${name.replace(/'/g, "'\\''")}'`).join("\n");
}

export function buildFfmpegConcatDemuxerArgs(
  listFileName: string,
  outputName: string,
  mediaKind: MediaKind,
): string[] {
  const args = ["-f", "concat", "-safe", "0", "-i", listFileName, "-c", "copy"];
  if (mediaKind === "video") args.push("-movflags", "+faststart");
  args.push(outputName);
  return args;
}

/** Parses an FFmpeg log line's `time=HH:MM:SS.xx` progress stamp. */
export function parseFfmpegTime(line: string): number | null {
  const match = line.match(/time=\s*(\d+):(\d{2}):(\d{2}(?:\.\d+)?)/);
  if (!match) return null;
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
}

/* ------------------------------------------------------------------ */
/* Media helpers                                                       */
/* ------------------------------------------------------------------ */

const AUDIO_EXT = /\.(wav|mp3|m4a|aac|ogg|oga|flac|opus)$/i;
const VIDEO_EXT = /\.(mp4|m4v|mov|webm|mkv)$/i;

export function detectMediaKind(name: string, mime: string): MediaKind | null {
  if (mime.startsWith("video/") || VIDEO_EXT.test(name)) return "video";
  if (mime.startsWith("audio/") || AUDIO_EXT.test(name)) return "audio";
  return null;
}

export function baseName(name: string): string {
  return name.replace(/\.[^.]+$/, "").replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "") || "edit";
}

/* ------------------------------------------------------------------ */
/* Built-in demo script                                                */
/* ------------------------------------------------------------------ */

export const DEMO_DURATION_SEC = 16.2;

/** Timed demo words with real hesitations and dead air, used by the demo clip. */
export const DEMO_WORDS: readonly TimedWord[] = [
  { text: "Hey", start: 0.4, end: 0.68 },
  { text: "everyone,", start: 0.7, end: 1.12 },
  { text: "um,", start: 1.4, end: 1.86 },
  { text: "welcome", start: 2.02, end: 2.4 },
  { text: "back", start: 2.42, end: 2.66 },
  { text: "to", start: 2.68, end: 2.78 },
  { text: "the", start: 2.8, end: 2.9 },
  { text: "channel.", start: 2.92, end: 3.46 },
  { text: "Today", start: 4.9, end: 5.24 },
  { text: "I", start: 5.3, end: 5.38 },
  { text: "want", start: 5.4, end: 5.62 },
  { text: "to,", start: 5.64, end: 5.76 },
  { text: "uh,", start: 5.95, end: 6.45 },
  { text: "show", start: 6.62, end: 6.9 },
  { text: "you", start: 6.92, end: 7.04 },
  { text: "how", start: 7.06, end: 7.24 },
  { text: "to", start: 7.26, end: 7.34 },
  { text: "cut", start: 7.36, end: 7.62 },
  { text: "filler", start: 7.64, end: 7.98 },
  { text: "words,", start: 8.0, end: 8.36 },
  { text: "you", start: 8.56, end: 8.7 },
  { text: "know,", start: 8.72, end: 8.98 },
  { text: "instantly.", start: 9.1, end: 9.7 },
  { text: "It", start: 11.6, end: 11.72 },
  { text: "basically", start: 11.76, end: 12.3 },
  { text: "runs", start: 12.36, end: 12.64 },
  { text: "right", start: 12.66, end: 12.88 },
  { text: "in", start: 12.9, end: 12.98 },
  { text: "your", start: 13.0, end: 13.16 },
  { text: "browser.", start: 13.18, end: 13.7 },
  { text: "Umm,", start: 14.0, end: 14.5 },
  { text: "no", start: 14.7, end: 14.9 },
  { text: "uploads.", start: 14.92, end: 15.5 },
];
