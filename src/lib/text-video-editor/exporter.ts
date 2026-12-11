"use client";

import { fetchFile } from "@ffmpeg/util";
import {
  isAbortError,
  loadFfmpegSingleThread,
  throwIfAborted,
} from "@/lib/video-editor/ffmpeg-export";
import {
  baseName,
  buildFfmpegCutPlan,
  parseFfmpegTime,
  type AudioExportFormat,
  type MediaKind,
  type TimeRange,
} from "@/lib/text-video-editor";

export { isAbortError };

export type CutExportPhase = "loading-ffmpeg" | "preparing" | "encoding" | "finalizing" | "done";

export interface CutExportProgress {
  phase: CutExportPhase;
  percent: number;
  detail: string;
}

export interface CutExportParams {
  file: Blob;
  sourceName: string;
  mediaKind: MediaKind;
  keep: readonly TimeRange[];
  editedDurationSec: number;
  hasAudio?: boolean;
  audioFormat?: AudioExportFormat;
  onProgress?: (progress: CutExportProgress) => void;
  signal?: AbortSignal;
}

export interface CutExportResult {
  blob: Blob;
  filename: string;
  bytes: number;
  mimeType: string;
}

let exportInFlight = false;

function inputExtension(sourceName: string, mediaKind: MediaKind): string {
  const match = sourceName.toLowerCase().match(/\.([a-z0-9]{2,5})$/);
  if (match) return match[1];
  return mediaKind === "video" ? "mp4" : "wav";
}

function outputMetadata(
  sourceName: string,
  mediaKind: MediaKind,
  audioFormat: AudioExportFormat,
): { ext: string; mimeType: string; filename: string } {
  const stem = baseName(sourceName);
  if (mediaKind === "video") {
    return {
      ext: "mp4",
      mimeType: "video/mp4",
      filename: `${stem}-edited.mp4`,
    };
  }
  if (audioFormat === "mp3") {
    return {
      ext: "mp3",
      mimeType: "audio/mpeg",
      filename: `${stem}-edited.mp3`,
    };
  }
  return {
    ext: "wav",
    mimeType: "audio/wav",
    filename: `${stem}-edited.wav`,
  };
}

/**
 * Stitches the kept `[start, end]` ranges into a frame-accurate MP4 (video) or
 * WAV/MP3 (audio) 100% locally via FFmpeg.wasm `filter_complex` trim+concat.
 */
export async function exportStitchedMedia(
  params: CutExportParams,
): Promise<CutExportResult> {
  if (exportInFlight) {
    throw new Error("An export is already running.");
  }
  exportInFlight = true;
  try {
    return await runStitchedExport(params);
  } finally {
    exportInFlight = false;
  }
}

async function runStitchedExport(
  params: CutExportParams,
): Promise<CutExportResult> {
  const {
    file,
    sourceName,
    mediaKind,
    keep,
    editedDurationSec,
    audioFormat = "wav",
    onProgress,
    signal,
  } = params;

  if (keep.length === 0) {
    throw new Error("Nothing is kept — restore at least one word before exporting.");
  }
  throwIfAborted(signal);

  let lastPercent = 0;
  const report = (info: CutExportProgress) => {
    if (signal?.aborted) return;
    const percent = Math.max(lastPercent, Math.min(100, Math.round(info.percent)));
    lastPercent = percent;
    onProgress?.({ ...info, percent });
  };

  report({
    phase: "loading-ffmpeg",
    percent: 4,
    detail: "Loading FFmpeg.wasm…",
  });

  const ffmpeg = await loadFfmpegSingleThread();
  throwIfAborted(signal);

  const stamp = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const inExt = inputExtension(sourceName, mediaKind);
  const outMeta = outputMetadata(sourceName, mediaKind, audioFormat);
  const inputName = `tve_in_${stamp}.${inExt}`;
  const outputName = `tve_out_${stamp}.${outMeta.ext}`;
  const targetDuration = Math.max(0.1, editedDurationSec);

  let lastLog = "";
  let noAudioStream = false;

  const onLog = ({ message }: { message: string }) => {
    if (!message) return;
    lastLog = message;
    if (/matches no streams|Stream specifier ':a'/i.test(message)) {
      noAudioStream = true;
    }
    const encodedSec = parseFfmpegTime(message);
    if (encodedSec !== null) {
      const ratio = Math.min(1, Math.max(0, encodedSec / targetDuration));
      report({
        phase: "encoding",
        percent: 16 + ratio * 78,
        detail: `Stitching ${keep.length} ${keep.length === 1 ? "segment" : "segments"} (${Math.round(ratio * 100)}%)…`,
      });
    }
  };

  const onFfmpegProgress = ({ progress }: { progress: number }) => {
    if (signal?.aborted) return;
    if (typeof progress === "number" && Number.isFinite(progress) && progress > 0 && progress <= 1) {
      report({
        phase: "encoding",
        percent: 16 + progress * 78,
        detail: `Stitching ${keep.length} ${keep.length === 1 ? "segment" : "segments"} (${Math.round(progress * 100)}%)…`,
      });
    }
  };

  ffmpeg.on("log", onLog);
  ffmpeg.on("progress", onFfmpegProgress);

  try {
    report({
      phase: "preparing",
      percent: 12,
      detail: "Loading media into FFmpeg memory…",
    });
    await ffmpeg.writeFile(inputName, await fetchFile(file), { signal });
    throwIfAborted(signal);

    report({
      phase: "encoding",
      percent: 16,
      detail: `Trimming & concatenating ${keep.length} kept ${keep.length === 1 ? "range" : "ranges"}…`,
    });

    const executePlan = async (hasAudio: boolean): Promise<number> => {
      const plan = buildFfmpegCutPlan({
        inputName,
        outputName,
        keep,
        mediaKind,
        hasAudio,
        audioFormat,
      });
      return ffmpeg.exec(plan.args, -1, { signal });
    };

    const initialHasAudio = params.hasAudio ?? true;
    let code = await executePlan(initialHasAudio);
    throwIfAborted(signal);

    if (code !== 0 && mediaKind === "video" && initialHasAudio && noAudioStream) {
      await ffmpeg.deleteFile(outputName).catch(() => undefined);
      code = await executePlan(false);
      throwIfAborted(signal);
    }

    if (code !== 0) {
      const suffix = lastLog ? ` (${lastLog})` : "";
      throw new Error(`FFmpeg export failed with code ${code}${suffix}`);
    }

    report({
      phase: "finalizing",
      percent: 96,
      detail: "Packaging stitched output…",
    });

    const data = await ffmpeg.readFile(outputName, "binary", { signal });
    throwIfAborted(signal);
    if (typeof data === "string" || data.byteLength === 0) {
      throw new Error("FFmpeg produced an empty file.");
    }

    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    const blob = new Blob([copy.buffer], { type: outMeta.mimeType });

    report({
      phase: "done",
      percent: 100,
      detail: "Export ready",
    });

    return {
      blob,
      filename: outMeta.filename,
      bytes: copy.byteLength,
      mimeType: outMeta.mimeType,
    };
  } catch (error) {
    if (signal?.aborted || isAbortError(error)) {
      throw new DOMException("Export cancelled.", "AbortError");
    }
    throw error;
  } finally {
    ffmpeg.off("log", onLog);
    ffmpeg.off("progress", onFfmpegProgress);
    if (ffmpeg.loaded) {
      const cleanup = Promise.all([
        ffmpeg.deleteFile(inputName).catch(() => undefined),
        ffmpeg.deleteFile(outputName).catch(() => undefined),
      ]);
      if (!signal?.aborted) {
        await cleanup;
      }
    }
  }
}
