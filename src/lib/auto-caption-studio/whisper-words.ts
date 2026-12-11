"use client";

import {
  decodeBlobTo16kMonoFloat32,
  isWhisperAbortError,
  type WhisperModelId,
  type WhisperProgress,
} from "@/lib/video-editor/whisper-subtitles";
import {
  createWhisperProgressTracker,
  type WhisperProgressTracker,
} from "@/lib/video-editor/whisper-progress";
import {
  createCaptionWordId,
  distributeWordsAcrossCue,
  roundTime,
  type CaptionWord,
} from "@/lib/auto-caption-studio";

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

export interface WordTranscriptionOptions {
  modelId?: WhisperModelId;
  onProgress?: (progress: WhisperProgress) => void;
  signal?: AbortSignal;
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

function extractWordsFromWhisperOutput(
  output: unknown,
  durationSec: number,
): CaptionWord[] {
  const value = Array.isArray(output) ? output[0] : output;
  if (!value || typeof value !== "object") return [];
  const record = value as { text?: unknown; chunks?: unknown };
  const chunks = Array.isArray(record.chunks) ? record.chunks : [];

  const words: CaptionWord[] = [];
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
      Math.max(start + 0.06, chunkEnd ?? Math.max(start + 0.08, fallbackEnd)),
    );

    if (parts.length === 1) {
      words.push({
        id: createCaptionWordId(),
        text: parts[0],
        start,
        end,
        emphasis: "none",
      });
    } else {
      words.push(...distributeWordsAcrossCue(parts.join(" "), start, end));
    }
    cursor = end;
  }

  if (words.length === 0) {
    const fullText = typeof record.text === "string" ? cleanToken(record.text) : "";
    const parts = fullText
      .split(/\s+/)
      .filter((part) => part && !isNonSpeechToken(part));
    if (parts.length > 0) {
      return distributeWordsAcrossCue(
        parts.join(" "),
        0,
        Math.max(durationSec, parts.length * 0.28),
      );
    }
    return [];
  }

  // Sort and deduplicate overlapping stride tokens
  words.sort((a, b) => a.start - b.start || a.end - b.end);
  const deduped: CaptionWord[] = [];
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
  tracker: WhisperProgressTracker,
  signal?: AbortSignal,
): Promise<SpeechTranscriber> {
  throwIfAborted(signal);
  tracker.emit({
    status: "loading-model",
    phase: "loading-model",
    progress: 15,
    message: `Loading/caching ${modelId.replace("Xenova/", "")}…`,
  });

  const { pipeline, env } = await raceWithAbort(
    import("@huggingface/transformers"),
    signal,
  );
  throwIfAborted(signal);
  env.allowLocalModels = false;

  // Use quantized WASM execution directly. Running Whisper on ONNX Runtime
  // WebGPU in `@huggingface/transformers` v4 triggers `GPUBuffer` `mapAsync`
  // unmap errors and leaves its module-level `webInferenceChain` rejected.
  const pipelinePromise = pipeline("automatic-speech-recognition", modelId, {
    device: "wasm",
    dtype: "q8",
    progress_callback: (info) => {
      tracker.handleTransformersProgress(info);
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
 * Transcribes a local video/audio Blob into word-level timestamped CaptionWords
 * 100% locally using `@huggingface/transformers` Whisper on WASM (q8).
 */
export async function transcribeBlobToCaptionWords(
  blob: Blob,
  options: WordTranscriptionOptions = {},
): Promise<CaptionWord[]> {
  const { signal, onProgress } = options;
  const modelId: WhisperModelId = options.modelId ?? "Xenova/whisper-tiny.en";
  throwIfAborted(signal);

  const tracker = createWhisperProgressTracker({
    onProgress,
    signal,
    modelLoadingMessage: "Loading/caching model…",
    modelReadyMessage: "Model cached & ready",
  });

  tracker.emit({
    status: "decoding",
    phase: "decoding",
    progress: 5,
    message: "Decoding audio…",
  });

  const pcm = await decodeBlobTo16kMonoFloat32(blob, signal);
  throwIfAborted(signal);
  if (pcm.length === 0) {
    throw new Error("This clip has no audio samples to transcribe.");
  }

  tracker.emit({
    status: "decoding",
    phase: "decoding",
    progress: 15,
    message: "Audio decoded",
  });

  const durationSec = pcm.length / SAMPLE_RATE;
  let transcriber: SpeechTranscriber | null = null;

  try {
    transcriber = await loadWhisperPipeline(modelId, tracker, signal);
    throwIfAborted(signal);

    tracker.emit({
      status: "transcribing",
      phase: "transcribing",
      progress: 75,
      message: "Transcribing locally (WASM)…",
    });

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
      // Fallback to segment timestamps and proportional word spread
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
    tracker.emit({
      status: "done",
      phase: "transcribing",
      progress: 100,
      message: "Transcription complete",
    });

    return extractWordsFromWhisperOutput(output, durationSec);
  } catch (error) {
    if (isWhisperAbortError(error) || signal?.aborted) {
      throw createAbortError();
    }
    if (error instanceof Error) throw error;
    throw new Error("Local Whisper transcription failed.");
  } finally {
    if (transcriber) {
      await transcriber.dispose().catch(() => undefined);
    }
  }
}
