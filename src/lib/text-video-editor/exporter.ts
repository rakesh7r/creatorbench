"use client";

import type { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile } from "@ffmpeg/util";
import {
  isAbortError,
  loadFfmpegSingleThread,
  resetFfmpegSingleThread,
  throwIfAborted,
} from "@/lib/video-editor/ffmpeg-export";
import {
  baseName,
  buildFfmpegConcatDemuxerArgs,
  buildFfmpegConcatList,
  buildFfmpegCutPlan,
  buildFfmpegSingleSegmentPlan,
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

/** FFmpeg.wasm worker rejections are plain strings, not `Error` instances. */
export function describeFfmpegExportError(
  error: unknown,
  fallback = "FFmpeg export failed.",
): string {
  if (isAbortError(error)) return "Export cancelled.";
  if (error instanceof Error && error.message.trim()) return error.message.trim();
  if (typeof error === "string" && error.trim()) return error.trim();
  return fallback;
}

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

function segmentExtension(mediaKind: MediaKind, audioFormat: AudioExportFormat): string {
  if (mediaKind === "video") return "mp4";
  return audioFormat === "mp3" ? "mp3" : "wav";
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

  let ffmpeg = await loadFfmpegSingleThread();
  throwIfAborted(signal);

  const stamp = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const inExt = inputExtension(sourceName, mediaKind);
  const outMeta = outputMetadata(sourceName, mediaKind, audioFormat);
  const inputName = `tve_in_${stamp}.${inExt}`;
  const outputName = `tve_out_${stamp}.${outMeta.ext}`;
  const segExt = segmentExtension(mediaKind, audioFormat);
  const targetDuration = Math.max(0.1, editedDurationSec);

  let lastLog = "";
  let lastWorkerError = "";
  const tempFiles = new Set<string>([inputName, outputName]);

  const onLog = ({ message }: { message: string }) => {
    if (!message) return;
    lastLog = message;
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

  const attachListeners = (instance: FFmpeg) => {
    instance.on("log", onLog);
    instance.on("progress", onFfmpegProgress);
  };

  const detachListeners = (instance: FFmpeg) => {
    instance.off("log", onLog);
    instance.off("progress", onFfmpegProgress);
  };

  attachListeners(ffmpeg);

  const writeInputFile = async () => {
    await ffmpeg.writeFile(inputName, await fetchFile(file), { signal });
  };

  const reloadFfmpeg = async () => {
    detachListeners(ffmpeg);
    resetFfmpegSingleThread();
    ffmpeg = await loadFfmpegSingleThread();
    attachListeners(ffmpeg);
    await writeInputFile();
  };

  const exec = async (args: string[]): Promise<number> => {
    try {
      return await ffmpeg.exec(args, -1, { signal });
    } catch (error) {
      lastWorkerError = describeFfmpegExportError(error, lastLog || "FFmpeg worker error.");
      if (!ffmpeg.loaded) {
        try {
          await reloadFfmpeg();
        } catch {
          // Surface the original worker error below.
        }
      }
      return -1;
    }
  };

  const tryMonolithic = async (hasAudio: boolean): Promise<number> => {
    const plan = buildFfmpegCutPlan({
      inputName,
      outputName,
      keep,
      mediaKind,
      hasAudio,
      audioFormat,
    });
    return exec(plan.args);
  };

  const tryChunked = async (hasAudio: boolean): Promise<number> => {
    const segmentNames: string[] = [];
    for (let index = 0; index < keep.length; index += 1) {
      throwIfAborted(signal);
      const range = keep[index]!;
      const segName = `tve_seg_${stamp}_${index}.${segExt}`;
      segmentNames.push(segName);
      tempFiles.add(segName);

      report({
        phase: "encoding",
        percent: 16 + (index / keep.length) * 70,
        detail: `Encoding segment ${index + 1} of ${keep.length}…`,
      });

      const segArgs = buildFfmpegSingleSegmentPlan({
        inputName,
        outputName: segName,
        range,
        mediaKind,
        hasAudio,
        audioFormat,
      });
      let segCode = await exec(segArgs);
      if (segCode !== 0 && lastWorkerError) {
        await reloadFfmpeg();
        lastWorkerError = "";
        segCode = await exec(segArgs);
      }
      if (segCode !== 0) return segCode;
    }

    const listName = `tve_list_${stamp}.txt`;
    tempFiles.add(listName);
    const listBody = buildFfmpegConcatList(segmentNames);
    await ffmpeg.writeFile(listName, new TextEncoder().encode(listBody), { signal });

    report({
      phase: "encoding",
      percent: 90,
      detail: "Joining segments…",
    });

    const joinArgs = buildFfmpegConcatDemuxerArgs(listName, outputName, mediaKind);
    return exec(joinArgs);
  };

  const scrubSegments = async () => {
    for (const name of [...tempFiles]) {
      if (name.startsWith(`tve_seg_${stamp}`) || name === `tve_list_${stamp}.txt`) {
        await ffmpeg.deleteFile(name).catch(() => undefined);
        tempFiles.delete(name);
      }
    }
    await ffmpeg.deleteFile(outputName).catch(() => undefined);
  };

  const runExportAttempts = async (): Promise<number> => {
    let hasAudio = params.hasAudio ?? true;
    const preferChunked = keep.length > 1;

    let code = preferChunked ? -1 : await tryMonolithic(hasAudio);
    if (!preferChunked && code !== 0 && mediaKind === "video" && hasAudio) {
      await scrubSegments();
      hasAudio = false;
      code = await tryMonolithic(false);
    }

    if (code !== 0) {
      await scrubSegments();
      code = await tryChunked(hasAudio);
    }

    if (code !== 0 && mediaKind === "video" && hasAudio) {
      await scrubSegments();
      hasAudio = false;
      code = await tryChunked(false);
    }

    return code;
  };

  try {
    report({
      phase: "preparing",
      percent: 12,
      detail: "Loading media into FFmpeg memory…",
    });
    await writeInputFile();
    throwIfAborted(signal);

    report({
      phase: "encoding",
      percent: 16,
      detail: `Trimming & concatenating ${keep.length} kept ${keep.length === 1 ? "range" : "ranges"}…`,
    });

    const code = await runExportAttempts();
    throwIfAborted(signal);

    if (code !== 0) {
      const details = lastWorkerError || lastLog;
      const suffix = details ? ` (${details})` : "";
      throw new Error(`FFmpeg export failed${code > 0 ? ` with code ${code}` : ""}${suffix}`);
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
    throw error instanceof Error
      ? error
      : new Error(describeFfmpegExportError(error));
  } finally {
    detachListeners(ffmpeg);
    if (ffmpeg.loaded) {
      const cleanup = Promise.all(
        [...tempFiles].map((name) => ffmpeg.deleteFile(name).catch(() => undefined)),
      );
      if (!signal?.aborted) {
        await cleanup;
      }
    }
  }
}