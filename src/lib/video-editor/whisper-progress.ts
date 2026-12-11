export type WhisperProgressPhase =
  | "decoding"
  | "loading-model"
  | "transcribing";

export interface WhisperProgress {
  status: string;
  phase?: WhisperProgressPhase;
  progress?: number;
  file?: string;
  message?: string;
}

export interface TransformersProgressInfo {
  status: string;
  file?: string;
  model?: string;
  progress?: number;
  loaded?: number;
  total?: number;
}

export interface WhisperProgressTrackerOptions {
  onProgress?: (progress: WhisperProgress) => void;
  signal?: AbortSignal;
  modelLoadingMessage?: string;
  modelReadyMessage?: string;
}

export interface WhisperProgressTracker {
  emit: (event: WhisperProgress) => void;
  handleTransformersProgress: (info: TransformersProgressInfo) => void;
}

const MODEL_LOAD_START_PCT = 15;
const MODEL_LOAD_DOWNLOAD_END_PCT = 68;
const MODEL_LOAD_READY_PCT = 70;

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

function mapDownloadPercent(rawPercent: number): number {
  const ratio = clampPercent(rawPercent) / 100;
  return (
    MODEL_LOAD_START_PCT +
    ratio * (MODEL_LOAD_DOWNLOAD_END_PCT - MODEL_LOAD_START_PCT)
  );
}

/**
 * Normalizes decoding, model download, and transcription events onto a single
 * strictly monotonic 0-100% progress scale.
 *
 * `@huggingface/transformers` v4 emits both `progress_total` and per-file
 * `progress` on every chunk, plus `initiate`/`download`/`done` events without a
 * numeric percentage. Tracking the aggregate stream and enforcing a high-water
 * mark prevents the progress bar from oscillating backward and forward.
 */
export function createWhisperProgressTracker(
  options: WhisperProgressTrackerOptions,
): WhisperProgressTracker {
  const {
    onProgress,
    signal,
    modelLoadingMessage = "Loading/caching model…",
    modelReadyMessage = "Model cached & ready",
  } = options;

  let highWaterMark = 0;
  let lastFile: string | undefined;
  let sawProgressTotal = false;
  const fileBytes = new Map<string, { loaded: number; total: number }>();

  const emit = (event: WhisperProgress): void => {
    if (signal?.aborted) return;
    if (typeof event.progress === "number" && Number.isFinite(event.progress)) {
      const clamped = Math.round(clampPercent(event.progress));
      if (clamped > highWaterMark) {
        highWaterMark = clamped;
      }
    }
    onProgress?.({
      ...event,
      progress: highWaterMark,
    });
  };

  const computeFallbackFilePercent = (): number | null => {
    let loaded = 0;
    let total = 0;
    for (const entry of fileBytes.values()) {
      loaded += entry.loaded;
      total += entry.total;
    }
    if (total <= 0) return null;
    return (loaded / total) * 100;
  };

  const handleTransformersProgress = (info: TransformersProgressInfo): void => {
    if (signal?.aborted) return;

    if (info.file) {
      lastFile = info.file;
    }

    if (info.status === "progress_total") {
      sawProgressTotal = true;
      const mapped =
        typeof info.progress === "number" && Number.isFinite(info.progress)
          ? mapDownloadPercent(info.progress)
          : highWaterMark;
      emit({
        status: "progress",
        phase: "loading-model",
        progress: mapped,
        file: lastFile,
        message: modelLoadingMessage,
      });
      return;
    }

    if (info.status === "progress") {
      // `DefaultProgressCallback` emits `progress_total` right before each
      // per-file `progress` event; ignore the per-file percentage once we have
      // aggregate totals so the bar never toggles between files.
      if (sawProgressTotal) return;

      if (
        info.file &&
        typeof info.loaded === "number" &&
        typeof info.total === "number" &&
        Number.isFinite(info.loaded) &&
        Number.isFinite(info.total) &&
        info.total > 0
      ) {
        fileBytes.set(info.file, { loaded: info.loaded, total: info.total });
        const aggregatePct = computeFallbackFilePercent();
        if (aggregatePct !== null) {
          emit({
            status: "progress",
            phase: "loading-model",
            progress: mapDownloadPercent(aggregatePct),
            file: info.file,
            message: modelLoadingMessage,
          });
          return;
        }
      }

      if (typeof info.progress === "number" && Number.isFinite(info.progress)) {
        emit({
          status: "progress",
          phase: "loading-model",
          progress: mapDownloadPercent(info.progress),
          file: info.file,
          message: modelLoadingMessage,
        });
      }
      return;
    }

    if (info.status === "ready") {
      emit({
        status: "ready",
        phase: "loading-model",
        progress: MODEL_LOAD_READY_PCT,
        file: info.model ?? lastFile,
        message: modelReadyMessage,
      });
      return;
    }

    emit({
      status: info.status,
      phase: "loading-model",
      file: info.file ?? lastFile,
      message: modelLoadingMessage,
    });
  };

  return {
    emit,
    handleTransformersProgress,
  };
}
