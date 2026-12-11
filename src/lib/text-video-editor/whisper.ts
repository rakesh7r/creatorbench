"use client";

import {
  decodeBlobTo16kMonoFloat32,
  isWhisperAbortError,
  type WhisperModelId,
  type WhisperProgress,
} from "@/lib/video-editor/whisper-subtitles";
import {
  computePeaks,
  detectSilentRanges,
  refineWordsWithSilence,
  roundTime,
  type TimedWord,
} from "@/lib/text-video-editor";

export type { WhisperModelId, WhisperProgress };
export { isWhisperAbortError };

const SAMPLE_RATE = 16_000;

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

export interface LocalTranscribeOptions {
  modelId?: WhisperModelId;
  onProgress?: (progress: WhisperProgress) => void;
  signal?: AbortSignal;
}

export interface LocalTranscribeResult {
  words: TimedWord[];
  durationSec: number;
  peaks: number[];
  device: "webgpu" | "wasm";
}

function createAbortError(): Error {
  if (typeof DOMException !== "undefined") {
    return new DOMException("Transcription cancelled.", "AbortError");
  }
  const error = new Error("Transcription cancelled.");
  error.name = "AbortError";
  return error;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw createAbortError();
}

function raceWithAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    promise.catch(() => undefined);
    return Promise.reject(createAbortError());
  }
  return new Promise<T>((resolve, reject) => {
    const cleanup = () => signal.removeEventListener("abort", onAbort);
    const onAbort = () => {
      cleanup();
      promise.catch(() => undefined);
      reject(createAbortError());
    };
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        cleanup();
        resolve(value);
      },
      (reason) => {
        cleanup();
        reject(reason);
      },
    );
  });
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

function emitProgress(
  onProgress: LocalTranscribeOptions["onProgress"],
  progress: WhisperProgress,
  signal?: AbortSignal,
): void {
  if (signal?.aborted) return;
  onProgress?.(progress);
}

function cleanToken(raw: string): string {
  return raw
    .replace(/<\|[^|>]*\|>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isNonSpeechToken(token: string): boolean {
  const bare = token.replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi, "");
  return /^(?:music|applause|laughter|laughs|silence|noise|blank_audio|blank|inaudible|foreign|singing)$/i.test(
    bare,
  );
}

function readTimestamp(value: unknown): { start: number | null; end: number | null } {
  if (!Array.isArray(value)) return { start: null, end: null };
  const start =
    typeof value[0] === "number" && Number.isFinite(value[0]) ? value[0] : null;
  const end =
    typeof value[1] === "number" && Number.isFinite(value[1]) ? value[1] : null;
  return { start, end };
}

function spreadWords(parts: string[], start: number, end: number): TimedWord[] {
  const weights = parts.map((part) => Math.max(1, part.length));
  const total = weights.reduce((sum, w) => sum + w, 0);
  const span = Math.max(0.05, end - start);
  let cursor = start;

  return parts.map((text, index) => {
    const slice =
      index === parts.length - 1 ? end : cursor + (weights[index] / total) * span;
    const wordEnd = roundTime(Math.max(cursor + 0.04, slice));
    const word: TimedWord = {
      text,
      start: roundTime(cursor),
      end: wordEnd,
    };
    cursor = wordEnd;
    return word;
  });
}

function extractWordsFromWhisperOutput(
  output: unknown,
  durationSec: number,
): TimedWord[] {
  const value = Array.isArray(output) ? output[0] : output;
  if (!value || typeof value !== "object") return [];
  const record = value as { text?: unknown; chunks?: unknown };
  const chunks = Array.isArray(record.chunks) ? record.chunks : [];

  const words: TimedWord[] = [];
  let cursor = 0;

  for (let i = 0; i < chunks.length; i += 1) {
    const chunk = chunks[i];
    if (!chunk || typeof chunk !== "object") continue;
    const entry = chunk as { text?: unknown; timestamp?: unknown };
    const text = typeof entry.text === "string" ? cleanToken(entry.text) : "";
    if (!text) continue;

    const parts = text
      .split(/\s+/)
      .filter((part) => part && part !== "-" && part !== "—" && !isNonSpeechToken(part));
    if (parts.length === 0) continue;

    const { start: chunkStart, end: chunkEnd } = readTimestamp(entry.timestamp);
    const next = chunks[i + 1];
    const nextStart =
      next && typeof next === "object"
        ? readTimestamp((next as { timestamp?: unknown }).timestamp).start
        : null;

    const start = roundTime(Math.max(0, chunkStart ?? cursor));
    const fallbackEnd =
      nextStart ??
      Math.min(Math.max(durationSec, start + 0.1), start + parts.length * 0.32);
    const end = roundTime(
      Math.max(start + 0.05, chunkEnd ?? Math.max(start + 0.08, fallbackEnd)),
    );

    if (parts.length === 1) {
      words.push({ text: parts[0], start, end });
    } else {
      words.push(...spreadWords(parts, start, end));
    }
    cursor = end;
  }

  if (words.length === 0) {
    const fullText = typeof record.text === "string" ? cleanToken(record.text) : "";
    const parts = fullText
      .split(/\s+/)
      .filter((part) => part && !isNonSpeechToken(part));
    if (parts.length > 0) {
      return spreadWords(parts, 0, Math.max(durationSec, parts.length * 0.28));
    }
    return [];
  }

  words.sort((a, b) => a.start - b.start || a.end - b.end);
  const deduped: TimedWord[] = [];
  for (const word of words) {
    const prev = deduped[deduped.length - 1];
    if (
      prev &&
      prev.text.toLowerCase() === word.text.toLowerCase() &&
      word.start < prev.end + 0.05
    ) {
      prev.end = roundTime(Math.max(prev.end, word.end));
      continue;
    }
    deduped.push({ ...word });
  }
  return deduped;
}

async function loadWhisperPipeline(
  modelId: WhisperModelId,
  device: "webgpu" | "wasm",
  onProgress: LocalTranscribeOptions["onProgress"],
  signal?: AbortSignal,
): Promise<SpeechTranscriber> {
  throwIfAborted(signal);
  emitProgress(
    onProgress,
    {
      status: "loading-model",
      phase: "loading-model",
      progress: 0,
      message: `Loading/caching ${modelId.replace("Xenova/", "")}…`,
    },
    signal,
  );

  const { pipeline, env } = await raceWithAbort(
    import("@huggingface/transformers"),
    signal,
  );
  throwIfAborted(signal);
  env.allowLocalModels = false;

  let lastFile: string | undefined;
  const pipelinePromise = pipeline("automatic-speech-recognition", modelId, {
    device,
    progress_callback: (info) => {
      if (signal?.aborted) return;
      if (info.status === "progress") {
        lastFile = info.file;
        const pct =
          "progress" in info &&
          typeof info.progress === "number" &&
          Number.isFinite(info.progress)
            ? Math.round(info.progress)
            : undefined;
        emitProgress(
          onProgress,
          {
            status: "progress",
            phase: "loading-model",
            progress: pct,
            file: info.file,
            message: "Loading/caching model…",
          },
          signal,
        );
        return;
      }
      if (info.status === "progress_total") {
        emitProgress(
          onProgress,
          {
            status: "progress",
            phase: "loading-model",
            progress: Math.round(info.progress),
            file: lastFile,
            message: "Loading/caching model…",
          },
          signal,
        );
        return;
      }
      if (info.status === "ready") {
        emitProgress(
          onProgress,
          {
            status: "ready",
            phase: "loading-model",
            progress: 100,
            file: info.model,
            message: "Model cached & ready",
          },
          signal,
        );
        return;
      }
      const file = "file" in info ? info.file : lastFile;
      if (file) lastFile = file;
      emitProgress(
        onProgress,
        {
          status: info.status,
          phase: "loading-model",
          file,
          message: "Loading/caching model…",
        },
        signal,
      );
    },
  });

  try {
    const transcriber = await raceWithAbort(pipelinePromise, signal);
    return transcriber as unknown as SpeechTranscriber;
  } catch (error) {
    pipelinePromise
      .then((loaded) =>
        (loaded as unknown as SpeechTranscriber).dispose().catch(() => undefined),
      )
      .catch(() => undefined);
    throw error;
  }
}

/**
 * Decodes waveform peaks for a local audio/video blob without loading Whisper.
 */
export async function analyzeMediaWaveform(
  blob: Blob,
  buckets = 180,
  signal?: AbortSignal,
): Promise<{ peaks: number[]; durationSec: number }> {
  const pcm = await decodeBlobTo16kMonoFloat32(blob, signal);
  return {
    peaks: computePeaks(pcm, buckets),
    durationSec: roundTime(pcm.length / SAMPLE_RATE),
  };
}

/**
 * Transcribes a local media Blob into word-level timestamps 100% locally via
 * `@huggingface/transformers` Whisper (WebGPU → WASM fallback) and refines
 * word boundaries against measured PCM silence ranges.
 */
export async function transcribeMediaLocally(
  blob: Blob,
  options: LocalTranscribeOptions = {},
): Promise<LocalTranscribeResult> {
  const { signal, onProgress } = options;
  const modelId: WhisperModelId = options.modelId ?? "Xenova/whisper-tiny.en";
  throwIfAborted(signal);

  emitProgress(
    onProgress,
    {
      status: "decoding",
      phase: "decoding",
      progress: 8,
      message: "Decoding audio…",
    },
    signal,
  );

  const pcm = await decodeBlobTo16kMonoFloat32(blob, signal);
  throwIfAborted(signal);
  if (pcm.length === 0) {
    throw new Error("This clip has no audio samples to transcribe.");
  }

  const durationSec = roundTime(pcm.length / SAMPLE_RATE);
  const peaks = computePeaks(pcm, 180);
  const silentRanges = detectSilentRanges(pcm, SAMPLE_RATE);

  const devices: Array<"webgpu" | "wasm"> = [];
  if (await raceWithAbort(canUseWebGpu(), signal)) devices.push("webgpu");
  devices.push("wasm");

  let lastError: unknown;
  for (const device of devices) {
    throwIfAborted(signal);
    let transcriber: SpeechTranscriber | null = null;
    try {
      transcriber = await loadWhisperPipeline(modelId, device, onProgress, signal);
      throwIfAborted(signal);

      emitProgress(
        onProgress,
        {
          status: "transcribing",
          phase: "transcribing",
          progress: 68,
          message: `Transcribing (${device.toUpperCase()})…`,
        },
        signal,
      );

      let output: unknown;
      try {
        output = await raceWithAbort(
          transcriber(pcm, {
            chunk_length_s: 30,
            stride_length_s: 5,
            return_timestamps: "word",
          }),
          signal,
        );
      } catch (wordErr) {
        if (isWhisperAbortError(wordErr) || signal?.aborted) {
          throw createAbortError();
        }
        output = await raceWithAbort(
          transcriber(pcm, {
            chunk_length_s: 30,
            stride_length_s: 5,
            return_timestamps: true,
          }),
          signal,
        );
      }

      throwIfAborted(signal);
      const rawWords = extractWordsFromWhisperOutput(output, durationSec);
      const words = refineWordsWithSilence(rawWords, silentRanges);

      emitProgress(
        onProgress,
        {
          status: "done",
          phase: "transcribing",
          progress: 100,
          message: "Transcription complete",
        },
        signal,
      );

      return { words, durationSec, peaks, device };
    } catch (error) {
      if (isWhisperAbortError(error) || signal?.aborted) {
        throw createAbortError();
      }
      lastError = error;
      if (device === "webgpu") {
        emitProgress(
          onProgress,
          {
            status: "fallback",
            phase: "loading-model",
            progress: 12,
            message: "WebGPU unavailable — switching to WASM…",
          },
          signal,
        );
      }
    } finally {
      if (transcriber) {
        await transcriber.dispose().catch(() => undefined);
      }
    }
  }

  if (lastError instanceof Error) throw lastError;
  throw new Error("Local Whisper transcription failed.");
}
