const DEFAULT_BAR_COUNT = 180;
const MAX_BAR_COUNT = 2000;
const MAX_SAMPLES_PER_BUCKET = 512;

interface AudioContextGlobal {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
}

function resolveAudioContextCtor(): typeof AudioContext | null {
  if (typeof globalThis === "undefined") return null;
  const scope = globalThis as unknown as AudioContextGlobal;
  return scope.AudioContext ?? scope.webkitAudioContext ?? null;
}

function sanitizeBarCount(barCount: number): number {
  if (!Number.isFinite(barCount) || barCount < 1) {
    return DEFAULT_BAR_COUNT;
  }
  return Math.min(MAX_BAR_COUNT, Math.floor(barCount));
}

function computeNormalizedPeaks(
  audioBuffer: AudioBuffer,
  barCount: number,
): number[] {
  const channelCount = audioBuffer.numberOfChannels;
  const totalSamples = audioBuffer.length;
  if (channelCount <= 0 || totalSamples <= 0) return [];

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < channelCount; ch += 1) {
    channels.push(audioBuffer.getChannelData(ch));
  }

  const rawLevels = new Float64Array(barCount);
  let maxLevel = 0;

  for (let bucket = 0; bucket < barCount; bucket += 1) {
    const start = Math.floor((bucket * totalSamples) / barCount);
    const end = Math.min(
      totalSamples,
      Math.max(start + 1, Math.floor(((bucket + 1) * totalSamples) / barCount)),
    );
    const span = end - start;
    const stride = Math.max(1, Math.floor(span / MAX_SAMPLES_PER_BUCKET));

    let sumSquares = 0;
    let peak = 0;
    let count = 0;

    for (let i = start; i < end; i += stride) {
      let sampleSum = 0;
      for (let ch = 0; ch < channelCount; ch += 1) {
        sampleSum += channels[ch][i] ?? 0;
      }
      const mono = sampleSum / channelCount;
      const abs = Math.abs(mono);
      if (abs > peak) peak = abs;
      sumSquares += mono * mono;
      count += 1;
    }

    const rms = count > 0 ? Math.sqrt(sumSquares / count) : 0;
    // Blend RMS envelope with transient peak so speech cadence reads clearly.
    const combined = rms * 0.65 + peak * 0.35;
    rawLevels[bucket] = combined;
    if (combined > maxLevel) {
      maxLevel = combined;
    }
  }

  if (maxLevel <= 1e-6) {
    return new Array<number>(barCount).fill(0);
  }

  const normalized = new Array<number>(barCount);
  for (let i = 0; i < barCount; i += 1) {
    const ratio = rawLevels[i] / maxLevel;
    const shaped = Math.pow(Math.min(1, Math.max(0, ratio)), 0.85);
    normalized[i] = Math.round(shaped * 1000) / 1000;
  }

  return normalized;
}

/**
 * Decodes audio from a recorded or imported video/audio Blob using `AudioContext.decodeAudioData`
 * and computes normalized RMS/peak amplitudes (`0..1`) across `barCount` buckets.
 *
 * Gracefully returns `[]` if the clip has no audio track or decoding fails.
 */
export async function extractAudioWaveformPeaks(
  blob: Blob,
  barCount = DEFAULT_BAR_COUNT,
): Promise<number[]> {
  if (!blob || blob.size === 0) return [];

  const AudioContextCtor = resolveAudioContextCtor();
  if (!AudioContextCtor) return [];

  const targetBars = sanitizeBarCount(barCount);
  let audioContext: AudioContext | null = null;

  try {
    const arrayBuffer = await blob.arrayBuffer();
    if (arrayBuffer.byteLength === 0) return [];

    audioContext = new AudioContextCtor();
    const audioBuffer = await audioContext.decodeAudioData(arrayBuffer.slice(0));

    if (
      !Number.isFinite(audioBuffer.duration) ||
      audioBuffer.duration <= 0 ||
      audioBuffer.length === 0 ||
      audioBuffer.numberOfChannels === 0
    ) {
      return [];
    }

    return computeNormalizedPeaks(audioBuffer, targetBars);
  } catch {
    return [];
  } finally {
    if (audioContext) {
      await audioContext.close().catch(() => undefined);
    }
  }
}

/**
 * Extracts and resamples the portion of `peaks` corresponding to `[rangeStart, rangeEnd]`
 * within a source media file of length `totalSourceDuration`.
 */
export function sliceWaveformPeaksForRange(
  peaks: readonly number[],
  rangeStart: number,
  rangeEnd: number,
  totalSourceDuration: number,
  targetBars: number,
): number[] {
  if (
    peaks.length === 0 ||
    !Number.isFinite(totalSourceDuration) ||
    totalSourceDuration <= 0 ||
    !Number.isFinite(rangeStart) ||
    !Number.isFinite(rangeEnd) ||
    rangeEnd <= rangeStart
  ) {
    return [];
  }

  const clampedBars = Math.max(4, Math.min(240, Math.round(targetBars)));
  const startFrac = Math.min(1, Math.max(0, rangeStart / totalSourceDuration));
  const endFrac = Math.min(1, Math.max(startFrac, rangeEnd / totalSourceDuration));
  const startIdx = startFrac * peaks.length;
  const endIdx = endFrac * peaks.length;
  const span = endIdx - startIdx;

  if (span <= 0) return [];

  const result = new Array<number>(clampedBars);
  for (let i = 0; i < clampedBars; i += 1) {
    const bucketStart = startIdx + (i / clampedBars) * span;
    const bucketEnd = startIdx + ((i + 1) / clampedBars) * span;
    const lo = Math.max(0, Math.floor(bucketStart));
    const hi = Math.min(peaks.length - 1, Math.max(lo, Math.ceil(bucketEnd) - 1));

    let peak = 0;
    for (let j = lo; j <= hi; j += 1) {
      const value = peaks[j];
      if (Number.isFinite(value) && value > peak) {
        peak = value;
      }
    }
    result[i] = Math.min(1, Math.max(0, peak));
  }

  return result;
}
