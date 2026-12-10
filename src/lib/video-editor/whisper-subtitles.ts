import type {
  SubtitleCue,
  SubtitleStyleConfig,
  SubtitleStylePreset,
} from "@/types/video-editor";

export type WhisperModelId = "Xenova/whisper-tiny.en" | "Xenova/whisper-base.en";

export interface WhisperProgress {
  status: string;
  progress?: number;
  file?: string;
}

export interface TranscribeWhisperOptions {
  modelId?: WhisperModelId;
  onProgress?: (progress: WhisperProgress) => void;
}

const SAMPLE_RATE = 16000;
const MIN_CUE_WORDS = 4;
const MAX_CUE_WORDS = 6;

interface TimedWord {
  text: string;
  start: number;
  end: number;
}

interface SpeechTranscriber {
  (
    audio: Float32Array,
    options: {
      chunk_length_s: number;
      stride_length_s: number;
      return_timestamps: "word" | true;
    },
  ): Promise<unknown>;
  dispose: () => Promise<void>;
}

interface GpuNavigator {
  gpu?: {
    requestAdapter: () => Promise<unknown>;
  };
}

let cueSerial = 0;

export function createSubtitleCueId(): string {
  cueSerial += 1;
  const entropy =
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now().toString(36)}-${cueSerial.toString(36)}`;
  return `cue-${entropy}`;
}

function roundSeconds(seconds: number): number {
  if (!Number.isFinite(seconds) || seconds < 0) return 0;
  return Math.round(seconds * 1000) / 1000;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export async function decodeBlobTo16kMonoFloat32(blob: Blob): Promise<Float32Array> {
  if (typeof AudioContext === "undefined" || typeof OfflineAudioContext === "undefined") {
    throw new Error("Audio decoding is only available in the browser.");
  }

  const bytes = await blob.arrayBuffer();
  if (bytes.byteLength === 0) {
    throw new Error("This clip has no audio samples to transcribe.");
  }

  const audioContext = new AudioContext();
  try {
    if (audioContext.state === "suspended") {
      await audioContext.resume();
    }

    const decoded = await audioContext.decodeAudioData(bytes.slice(0));
    if (!Number.isFinite(decoded.duration) || decoded.duration <= 0 || decoded.length === 0) {
      throw new Error("This clip has no audio samples to transcribe.");
    }

    const frameCount = Math.max(1, Math.ceil(decoded.duration * SAMPLE_RATE));
    const offline = new OfflineAudioContext(1, frameCount, SAMPLE_RATE);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start(0);

    const rendered = await offline.startRendering();
    return new Float32Array(rendered.getChannelData(0));
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("This clip")) {
      throw error;
    }
    throw new Error(
      "Could not read audio from this clip. The browser needs a decodable audio track.",
    );
  } finally {
    await audioContext.close().catch(() => undefined);
  }
}

async function canUseWebGpu(): Promise<boolean> {
  if (typeof navigator === "undefined") return false;
  const gpu = (navigator as GpuNavigator).gpu;
  if (!gpu) return false;
  try {
    const adapter = await gpu.requestAdapter();
    return adapter != null;
  } catch {
    return false;
  }
}

function reportProgress(
  onProgress: TranscribeWhisperOptions["onProgress"],
  progress: WhisperProgress,
): void {
  onProgress?.(progress);
}

async function loadTranscriber(
  modelId: WhisperModelId,
  device: "webgpu" | "wasm",
  onProgress: TranscribeWhisperOptions["onProgress"],
): Promise<SpeechTranscriber> {
  const { pipeline, env } = await import("@huggingface/transformers");
  env.allowLocalModels = false;

  let lastFile: string | undefined;
  const transcriber = await pipeline("automatic-speech-recognition", modelId, {
    device,
    progress_callback: (info) => {
      if (info.status === "progress") {
        lastFile = info.file;
        reportProgress(onProgress, {
          status: "progress",
          file: info.file,
        });
        return;
      }
      if (info.status === "progress_total") {
        reportProgress(onProgress, {
          status: "progress",
          progress: info.progress,
          file: lastFile,
        });
        return;
      }
      if (info.status === "ready") {
        reportProgress(onProgress, { status: "ready", file: info.model });
        return;
      }
      const file = "file" in info ? info.file : lastFile;
      if (file) lastFile = file;
      reportProgress(onProgress, { status: info.status, file });
    },
  });

  return transcriber as unknown as SpeechTranscriber;
}

async function recognizeSpeech(
  transcriber: SpeechTranscriber,
  pcm: Float32Array,
  onProgress: TranscribeWhisperOptions["onProgress"],
): Promise<unknown> {
  try {
    return await transcriber(pcm, {
      chunk_length_s: 30,
      stride_length_s: 5,
      return_timestamps: "word",
    });
  } catch {
    reportProgress(onProgress, {
      status: "transcribing",
      file: "segment timestamps",
    });
    return transcriber(pcm, {
      chunk_length_s: 30,
      stride_length_s: 5,
      return_timestamps: true,
    });
  }
}

function cleanToken(raw: string): string {
  return raw
    .replace(/<\|[^|>]*\|>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isNonSpeech(token: string): boolean {
  const bare = token.replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi, "");
  return /^(?:music|applause|laughter|laughs|silence|noise|blank_audio|blank|inaudible|foreign|singing)$/i.test(
    bare,
  );
}

function readTimestamp(value: unknown): { start: number | null; end: number | null } {
  if (!Array.isArray(value)) return { start: null, end: null };
  const start = typeof value[0] === "number" && Number.isFinite(value[0]) ? value[0] : null;
  const end = typeof value[1] === "number" && Number.isFinite(value[1]) ? value[1] : null;
  return { start, end };
}

function spreadWords(parts: string[], start: number, end: number): TimedWord[] {
  const weights = parts.map((part) => Math.max(1, part.length));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const span = Math.max(0.05, end - start);
  let cursor = start;

  return parts.map((text, index) => {
    const slice =
      index === parts.length - 1 ? end : cursor + (weights[index] / total) * span;
    const word: TimedWord = {
      text,
      start: cursor,
      end: Math.max(cursor + 0.04, slice),
    };
    cursor = word.end;
    return word;
  });
}

function chunksToWords(chunks: unknown[], durationSec: number): TimedWord[] {
  const words: TimedWord[] = [];
  let cursor = 0;

  for (let index = 0; index < chunks.length; index += 1) {
    const chunk = chunks[index];
    if (!chunk || typeof chunk !== "object") continue;
    const record = chunk as { text?: unknown; timestamp?: unknown };
    const text = typeof record.text === "string" ? cleanToken(record.text) : "";
    if (!text) continue;

    const parts = text
      .split(/\s+/)
      .filter((part) => part && part !== "-" && part !== "—" && !isNonSpeech(part));
    if (parts.length === 0) continue;

    const { start: chunkStart, end: chunkEnd } = readTimestamp(record.timestamp);
    const next = chunks[index + 1];
    let nextStart: number | null = null;
    if (next && typeof next === "object") {
      nextStart = readTimestamp((next as { timestamp?: unknown }).timestamp).start;
    }

    const start = Math.max(0, chunkStart ?? cursor);
    const fallbackEnd =
      nextStart ?? Math.min(Math.max(durationSec, start), start + parts.length * 0.32);
    const end = Math.max(start + 0.05, chunkEnd ?? Math.max(start + 0.08, fallbackEnd));
    words.push(...spreadWords(parts, start, end));
    cursor = end;
  }

  words.sort((a, b) => a.start - b.start || a.end - b.end);
  const deduped: TimedWord[] = [];
  for (const word of words) {
    const previous = deduped[deduped.length - 1];
    if (
      previous &&
      previous.text.toLowerCase() === word.text.toLowerCase() &&
      word.start < previous.end + 0.05
    ) {
      previous.end = Math.max(previous.end, word.end);
      continue;
    }
    deduped.push({ ...word });
  }
  return deduped;
}

function outputToWords(output: unknown, durationSec: number): TimedWord[] {
  const value = Array.isArray(output) ? output[0] : output;
  if (!value || typeof value !== "object") return [];
  const record = value as { text?: unknown; chunks?: unknown };
  const chunks = Array.isArray(record.chunks) ? record.chunks : [];
  const fromChunks = chunksToWords(chunks, durationSec);
  if (fromChunks.length > 0) return fromChunks;

  const text = typeof record.text === "string" ? cleanToken(record.text) : "";
  const parts = text
    .split(/\s+/)
    .filter((part) => part && !isNonSpeech(part));
  if (parts.length === 0) return [];
  return spreadWords(parts, 0, Math.max(durationSec, parts.length * 0.28));
}

function endsSentence(text: string): boolean {
  return /[.!?]["')\]]*$/.test(text);
}

function endsClause(text: string): boolean {
  return /[,;:]["')\]]*$/.test(text);
}

function groupWords(words: TimedWord[]): TimedWord[][] {
  const groups: TimedWord[][] = [];
  let bucket: TimedWord[] = [];

  const flush = () => {
    if (bucket.length === 0) return;
    groups.push(bucket);
    bucket = [];
  };

  for (const word of words) {
    bucket.push(word);
    const count = bucket.length;
    const chars = bucket.map((item) => item.text).join(" ").length;
    if (
      count >= MAX_CUE_WORDS ||
      endsSentence(word.text) ||
      (endsClause(word.text) && count >= MIN_CUE_WORDS) ||
      (chars >= 46 && count >= MIN_CUE_WORDS)
    ) {
      flush();
    }
  }
  flush();

  const merged: TimedWord[][] = [];
  for (const group of groups) {
    const previous = merged[merged.length - 1];
    if (!previous) {
      merged.push(group);
      continue;
    }
    const previousEnd = previous[previous.length - 1];
    const gap = group[0].start - previousEnd.end;
    const previousIsFullSentence =
      endsSentence(previousEnd.text) && previous.length >= MIN_CUE_WORDS;
    const combined = previous.length + group.length;
    if (
      gap <= 0.8 &&
      combined <= MAX_CUE_WORDS &&
      !previousIsFullSentence &&
      (previous.length < MIN_CUE_WORDS || group.length < MIN_CUE_WORDS)
    ) {
      merged[merged.length - 1] = previous.concat(group);
    } else {
      merged.push(group);
    }
  }
  return merged;
}

function wordsToCues(words: TimedWord[]): SubtitleCue[] {
  const cues: SubtitleCue[] = groupWords(words)
    .map((group) => {
      const text = group
        .map((word) => word.text)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      const startTime = roundSeconds(group[0].start);
      return {
        id: createSubtitleCueId(),
        startTime,
        endTime: roundSeconds(Math.max(startTime + 0.2, group[group.length - 1].end)),
        text,
      };
    })
    .filter((cue) => cue.text.length > 0);

  for (let index = 0; index < cues.length - 1; index += 1) {
    const cue = cues[index];
    const next = cues[index + 1];
    if (cue.endTime > next.startTime) {
      cue.endTime = roundSeconds(Math.max(cue.startTime + 0.12, next.startTime));
    }
  }
  return cues;
}

export async function transcribeAudioWithWhisper(
  blob: Blob,
  options: TranscribeWhisperOptions = {},
): Promise<SubtitleCue[]> {
  const modelId = options.modelId ?? "Xenova/whisper-tiny.en";
  reportProgress(options.onProgress, { status: "decoding" });
  const pcm = await decodeBlobTo16kMonoFloat32(blob);
  if (pcm.length === 0) {
    throw new Error("This clip has no audio samples to transcribe.");
  }

  const devices: Array<"webgpu" | "wasm"> = [];
  if (await canUseWebGpu()) devices.push("webgpu");
  devices.push("wasm");

  let lastError: unknown;
  for (const device of devices) {
    let transcriber: SpeechTranscriber | null = null;
    try {
      transcriber = await loadTranscriber(modelId, device, options.onProgress);
      reportProgress(options.onProgress, { status: "transcribing" });
      const output = await recognizeSpeech(transcriber, pcm, options.onProgress);
      return wordsToCues(outputToWords(output, pcm.length / SAMPLE_RATE));
    } catch (error) {
      lastError = error;
      if (device === "webgpu") {
        reportProgress(options.onProgress, { status: "fallback", file: "wasm" });
      }
    } finally {
      if (transcriber) {
        await transcriber.dispose().catch(() => undefined);
      }
    }
  }

  if (lastError instanceof Error) throw lastError;
  throw new Error("Whisper transcription failed.");
}

function parseTimestamp(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\d+(\.\d+)?$/.test(trimmed)) return roundSeconds(Number(trimmed));

  const match = trimmed.match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/);
  if (!match) return null;

  const hours = match[1] ? Number(match[1]) : 0;
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const millis = Number((match[4] ?? "0").padEnd(3, "0"));
  if (![hours, minutes, seconds, millis].every(Number.isFinite)) return null;
  return roundSeconds(hours * 3600 + minutes * 60 + seconds + millis / 1000);
}

function formatSrtTime(seconds: number): string {
  const totalMs = Math.max(0, Math.round(seconds * 1000));
  const millis = totalMs % 1000;
  const totalSec = Math.floor(totalMs / 1000);
  const secs = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const mins = totalMin % 60;
  const hours = Math.floor(totalMin / 60);
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(millis).padStart(3, "0")}`;
}

function formatVttTime(seconds: number): string {
  return formatSrtTime(seconds).replace(",", ".");
}

function stripInlineTags(text: string): string {
  return text.replace(/<\/?[^>]+>/g, "").trim();
}

function sortCues(cues: SubtitleCue[]): SubtitleCue[] {
  return [...cues].sort((a, b) => a.startTime - b.startTime || a.endTime - b.endTime);
}

function parseCueDocument(input: string, format: "srt" | "vtt"): SubtitleCue[] {
  const lines = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
  const cues: SubtitleCue[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index]?.trim() ?? "";
    if (!line) {
      index += 1;
      continue;
    }

    if (
      format === "vtt" &&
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

    const [startRaw, endAndSettings] = timingLine.split("-->");
    const endRaw = (endAndSettings ?? "").trim().split(/\s+/)[0] ?? "";
    const start = parseTimestamp(startRaw ?? "");
    const end = parseTimestamp(endRaw);
    index += 1;

    const textLines: string[] = [];
    while (index < lines.length && lines[index]?.trim() !== "") {
      textLines.push(stripInlineTags(lines[index] ?? ""));
      index += 1;
    }

    if (start === null || end === null) continue;
    const text = textLines.join("\n").trim();
    if (!text) continue;
    cues.push({
      id: createSubtitleCueId(),
      startTime: start,
      endTime: roundSeconds(Math.max(start + 0.1, end)),
      text,
    });
  }

  return sortCues(cues);
}

export function parseSubtitles(content: string, fileName?: string): SubtitleCue[] {
  const trimmed = content.replace(/^\uFEFF/, "").trimStart();
  const isVtt =
    trimmed.startsWith("WEBVTT") || Boolean(fileName?.toLowerCase().endsWith(".vtt"));
  return parseCueDocument(content, isVtt ? "vtt" : "srt");
}

export function serializeSrt(cues: SubtitleCue[]): string {
  const sorted = sortCues(cues).filter((cue) => cue.text.trim().length > 0);
  if (sorted.length === 0) return "";
  return (
    sorted
      .map((cue, index) => {
        const start = formatSrtTime(cue.startTime);
        const end = formatSrtTime(Math.max(cue.startTime + 0.1, cue.endTime));
        return `${index + 1}\n${start} --> ${end}\n${cue.text.trim()}`;
      })
      .join("\n\n") + "\n"
  );
}

export function serializeVtt(cues: SubtitleCue[]): string {
  const sorted = sortCues(cues).filter((cue) => cue.text.trim().length > 0);
  const body = sorted
    .map((cue) => {
      const start = formatVttTime(cue.startTime);
      const end = formatVttTime(Math.max(cue.startTime + 0.1, cue.endTime));
      return `${start} --> ${end}\n${cue.text.trim()}`;
    })
    .join("\n\n");
  return body ? `WEBVTT\n\n${body}\n` : "WEBVTT\n";
}

function fontFor(preset: SubtitleStylePreset, fontSize: number): string {
  const px = `${fontSize}px`;
  switch (preset) {
    case "bold-pop":
      return `900 ${px} Inter, "Arial Black", Impact, system-ui, sans-serif`;
    case "pill":
      return `700 ${px} Inter, system-ui, sans-serif`;
    case "cinema":
      return `500 ${px} Georgia, "Iowan Old Style", "Times New Roman", serif`;
    case "minimal":
      return `600 ${px} Inter, system-ui, sans-serif`;
  }
}

function wrapSubtitleLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxCharsPerLine: number,
  maxWidth: number,
): string[] {
  const charBudget = Math.round(clamp(maxCharsPerLine, 8, 80));
  const lines: string[] = [];

  const pushWrapped = (paragraph: string) => {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    let current = "";
    for (const word of words) {
      if (!current) {
        current = word;
        continue;
      }
      const candidate = `${current} ${word}`;
      const overChars = candidate.length > charBudget;
      const overWidth = ctx.measureText(candidate).width > maxWidth;
      if (overChars || overWidth) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
  };

  for (const paragraph of text.split(/\n+/)) {
    if (paragraph.trim()) pushWrapped(paragraph);
  }
  return lines;
}

function withAlpha(color: string, alpha: number): string {
  const hex = color.trim().match(/^#([0-9a-fA-F]{3,8})$/);
  if (hex) {
    const raw = hex[1];
    const expanded =
      raw.length === 3
        ? raw
            .split("")
            .map((channel) => channel + channel)
            .join("")
        : raw.slice(0, 6);
    if (expanded.length === 6) {
      const r = Number.parseInt(expanded.slice(0, 2), 16);
      const g = Number.parseInt(expanded.slice(2, 4), 16);
      const b = Number.parseInt(expanded.slice(4, 6), 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  const rgb = color.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgb) return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${alpha})`;
  return color;
}

function fillRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function anchorCenter(height: number, positionY: number, blockHeight: number): number {
  const desired = height * clamp(positionY, 0.1, 0.95);
  const half = blockHeight / 2;
  const lower = Math.min(half + 8, height / 2);
  const upper = Math.max(height - half - 8, height / 2);
  return clamp(desired, Math.min(lower, upper), Math.max(lower, upper));
}

function drawBoldPop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  lines: string[],
  fontSize: number,
  style: SubtitleStyleConfig,
): void {
  const lineHeight = fontSize * 1.22;
  const blockHeight = lines.length * lineHeight;
  const centerY = anchorCenter(height, style.positionY, blockHeight);
  const firstY = centerY - blockHeight / 2 + lineHeight / 2;
  const flat = lines.flatMap((line) => line.split(" "));
  const popIndex = flat.length > 1 ? flat.length - 1 : -1;
  let seen = 0;

  ctx.textAlign = "left";
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  const strokeWidth = Math.max(3, fontSize * 0.16);

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const words = lines[lineIndex]?.split(" ") ?? [];
    const y = firstY + lineIndex * lineHeight;
    const spaceWidth = ctx.measureText(" ").width;
    const widths = words.map((word) => ctx.measureText(word).width);
    const lineWidth =
      widths.reduce((sum, wordWidth) => sum + wordWidth, 0) +
      spaceWidth * Math.max(0, words.length - 1);
    let cursorX = width / 2 - lineWidth / 2;

    for (let wordIndex = 0; wordIndex < words.length; wordIndex += 1) {
      const word = words[wordIndex] ?? "";
      const isPop = seen === popIndex;
      ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
      ctx.shadowBlur = fontSize * 0.2;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = fontSize * 0.09;
      ctx.strokeStyle = style.outlineColor;
      ctx.lineWidth = strokeWidth;
      ctx.strokeText(word, cursorX, y);
      ctx.shadowColor = "transparent";
      ctx.fillStyle = isPop ? style.accentColor : style.textColor;
      ctx.fillText(word, cursorX, y);
      cursorX += (widths[wordIndex] ?? 0) + spaceWidth;
      seen += 1;
    }
  }
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  lines: string[],
  fontSize: number,
  style: SubtitleStyleConfig,
): void {
  const padX = fontSize * 0.62;
  const padY = fontSize * 0.28;
  const boxH = fontSize + padY * 2;
  const gap = fontSize * 0.14;
  const blockHeight = lines.length * boxH + Math.max(0, lines.length - 1) * gap;
  const top = anchorCenter(height, style.positionY, blockHeight) - blockHeight / 2;

  ctx.textAlign = "center";
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    const y = top + index * (boxH + gap);
    const boxW = Math.min(width * 0.92, ctx.measureText(line).width + padX * 2);
    const x = width / 2 - boxW / 2;
    ctx.shadowColor = "rgba(0, 0, 0, 0.38)";
    ctx.shadowBlur = fontSize * 0.28;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = fontSize * 0.08;
    ctx.fillStyle = style.backgroundColor;
    fillRoundRect(ctx, x, y, boxW, boxH, boxH / 2);
    ctx.shadowColor = "transparent";
    ctx.lineWidth = Math.max(1.25, fontSize * 0.045);
    ctx.strokeStyle = style.accentColor;
    ctx.beginPath();
    ctx.roundRect(x, y, boxW, boxH, boxH / 2);
    ctx.stroke();
    ctx.fillStyle = style.textColor;
    ctx.fillText(line, width / 2, y + boxH / 2);
  }
}

function drawMinimal(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  lines: string[],
  fontSize: number,
  style: SubtitleStyleConfig,
): void {
  const lineHeight = fontSize * 1.28;
  const blockHeight = lines.length * lineHeight;
  const top = anchorCenter(height, style.positionY, blockHeight) - blockHeight / 2;
  ctx.textAlign = "center";
  ctx.shadowColor = withAlpha(style.outlineColor, 0.8);
  ctx.shadowBlur = fontSize * 0.34;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = fontSize * 0.06;
  ctx.fillStyle = style.textColor;

  let widest = 0;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    widest = Math.max(widest, ctx.measureText(line).width);
    ctx.fillText(line, width / 2, top + index * lineHeight + lineHeight / 2);
  }

  ctx.shadowColor = "transparent";
  const ruleW = Math.min(Math.max(widest * 0.34, fontSize * 1.4), width * 0.28);
  const ruleH = Math.max(2, fontSize * 0.055);
  ctx.fillStyle = style.accentColor;
  ctx.fillRect(width / 2 - ruleW / 2, top + blockHeight + fontSize * 0.08, ruleW, ruleH);
}

function drawCinema(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  lines: string[],
  fontSize: number,
  style: SubtitleStyleConfig,
): void {
  const lineHeight = fontSize * 1.36;
  const blockHeight = lines.length * lineHeight;
  const top = anchorCenter(height, style.positionY, blockHeight) - blockHeight / 2;
  const bandPad = fontSize * 0.72;
  const bandTop = top - bandPad * 0.45;
  const bandHeight = blockHeight + bandPad;
  const gradient = ctx.createLinearGradient(0, bandTop, 0, bandTop + bandHeight);
  gradient.addColorStop(0, withAlpha(style.backgroundColor, 0));
  gradient.addColorStop(0.22, withAlpha(style.backgroundColor, 0.55));
  gradient.addColorStop(0.78, withAlpha(style.backgroundColor, 0.72));
  gradient.addColorStop(1, withAlpha(style.backgroundColor, 0));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, bandTop, width, bandHeight);

  const ruleW = Math.min(width * 0.16, fontSize * 2.6);
  ctx.fillStyle = style.accentColor;
  ctx.fillRect(
    width / 2 - ruleW / 2,
    top - fontSize * 0.22,
    ruleW,
    Math.max(1.5, fontSize * 0.045),
  );

  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(1.5, fontSize * 0.075);
  ctx.strokeStyle = style.outlineColor;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    const y = top + index * lineHeight + lineHeight / 2;
    ctx.shadowColor = withAlpha(style.outlineColor, 0.92);
    ctx.shadowBlur = fontSize * 0.14;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = fontSize * 0.05;
    ctx.strokeText(line, width / 2, y);
    ctx.shadowColor = "transparent";
    ctx.fillStyle = style.textColor;
    ctx.fillText(line, width / 2, y);
  }
}

export function drawSubtitleOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  text: string,
  style: SubtitleStyleConfig,
): void {
  if (!style.enabled) return;
  const source = text.replace(/\r\n/g, "\n").trim();
  if (!source || width < 2 || height < 2) return;

  ctx.save();
  try {
    const scale = clamp(height / 720, 0.5, 2.6);
    const fontSize = Math.round(clamp(style.fontSize, 24, 72) * scale);
    const display = style.uppercase ? source.toUpperCase() : source;
    ctx.letterSpacing =
      style.preset === "bold-pop" ? `${Math.max(0.6, fontSize * 0.035)}px` : "0px";
    ctx.font = fontFor(style.preset, fontSize);
    ctx.textBaseline = "middle";

    const lines = wrapSubtitleLines(
      ctx,
      display,
      style.maxCharsPerLine,
      Math.max(48, width * 0.9),
    );
    if (lines.length === 0) return;

    if (style.preset === "bold-pop") {
      drawBoldPop(ctx, width, height, lines, fontSize, style);
    } else if (style.preset === "pill") {
      drawPill(ctx, width, height, lines, fontSize, style);
    } else if (style.preset === "cinema") {
      drawCinema(ctx, width, height, lines, fontSize, style);
    } else {
      drawMinimal(ctx, width, height, lines, fontSize, style);
    }
  } finally {
    ctx.restore();
  }
}
