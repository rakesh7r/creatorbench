export interface SilenceSettings {
  thresholdDb: number;
  minSilenceSeconds: number;
  paddingMs: number;
}

export interface SampleRange {
  start: number;
  end: number;
}

interface Splice extends SampleRange {
  outputStart: number;
  overlap: number;
}

export const DEFAULT_SILENCE_SETTINGS: SilenceSettings = {
  thresholdDb: -36,
  minSilenceSeconds: 0.5,
  paddingMs: 120,
};

export async function decodeSilenceAudio(file: Blob) {
  const context = new AudioContext();
  try {
    return await context.decodeAudioData(await file.arrayBuffer());
  } finally {
    await context.close();
  }
}

export function analyzeAudio(audio: AudioBuffer) {
  const { length, sampleRate, numberOfChannels } = audio;
  const windowSize = Math.max(1, Math.round(sampleRate * 0.01));
  const rms = new Float32Array(Math.ceil(length / windowSize));
  const peakWindow = Math.max(1, Math.ceil(length / 1200));
  const peaks = new Float32Array(Math.ceil(length / peakWindow));

  for (let channel = 0; channel < numberOfChannels; channel++) {
    const samples = audio.getChannelData(channel);
    for (let offset = 0, window = 0; offset < length; offset += windowSize, window++) {
      const end = Math.min(offset + windowSize, length);
      let energy = 0;
      for (let i = offset; i < end; i++) energy += samples[i] * samples[i];
      // Use the loudest channel so speech on a single channel still protects the cut.
      rms[window] = Math.max(rms[window], Math.sqrt(energy / (end - offset)));
    }
    for (let offset = 0, bucket = 0; offset < length; offset += peakWindow, bucket++) {
      const end = Math.min(offset + peakWindow, length);
      let peak = peaks[bucket];
      for (let i = offset; i < end; i++) peak = Math.max(peak, Math.abs(samples[i]));
      peaks[bucket] = peak;
    }
  }

  return { length, sampleRate, windowSize, rms, peaks };
}

export function detectSilence(
  { length, sampleRate, windowSize, rms }: ReturnType<typeof analyzeAudio>,
  settings: SilenceSettings,
): SampleRange[] {
  const threshold = 10 ** (settings.thresholdDb / 20);
  const minLength = Math.round(settings.minSilenceSeconds * sampleRate);
  const padding = Math.round(settings.paddingMs * sampleRate / 1000);
  const cuts: SampleRange[] = [];
  let quietStart = -1;

  for (let window = 0; window <= rms.length; window++) {
    if (window < rms.length && rms[window] < threshold) {
      if (quietStart === -1) quietStart = window * windowSize;
      continue;
    }
    if (quietStart === -1) continue;

    const quietEnd = Math.min(length, window * windowSize);
    if (quietEnd - quietStart >= minLength) {
      const start = quietStart === 0 ? 0 : quietStart + padding;
      const end = quietEnd === length ? length : quietEnd - padding;
      if (end > start) cuts.push({ start, end });
    }
    quietStart = -1;
  }

  return cuts;
}

export function planSplices(length: number, sampleRate: number, cuts: SampleRange[]) {
  const kept: Splice[] = [];
  const fadeLength = Math.round(sampleRate * 0.015);
  let cursor = 0;
  let outputLength = 0;

  function keep(start: number, end: number) {
    if (end <= start) return;
    const previous = kept.at(-1);
    const overlap = previous
      ? Math.min(fadeLength, Math.floor((end - start) / 2), Math.floor((previous.end - previous.start) / 2))
      : 0;
    kept.push({ start, end, overlap, outputStart: outputLength - overlap });
    outputLength += end - start - overlap;
  }

  for (const cut of cuts) {
    keep(cursor, cut.start);
    cursor = cut.end;
  }
  keep(cursor, length);

  return { kept, outputLength, fadeLength };
}

type SplicePlan = ReturnType<typeof planSplices>;

export function spliceAudio(audio: AudioBuffer, plan: SplicePlan): AudioBuffer {
  if (!plan.outputLength) throw new Error("Restore a silent region to keep audio for playback or export.");
  if (plan.outputLength === audio.length) return audio;

  const { sampleRate, numberOfChannels } = audio;
  const output = new AudioBuffer({ sampleRate, numberOfChannels, length: plan.outputLength });
  for (let channel = 0; channel < numberOfChannels; channel++) {
    const source = audio.getChannelData(channel);
    const target = output.getChannelData(channel);
    for (const { start, end, overlap, outputStart } of plan.kept) {
      for (let i = 0; i < overlap; i++) {
        const incoming = (i + 1) / (overlap + 1);
        const index = outputStart + i;
        target[index] = target[index] * (1 - incoming) + source[start + i] * incoming;
      }
      target.set(source.subarray(start + overlap, end), outputStart + overlap);
    }

    // Newly exposed edges also need a short fade to and from zero.
    const first = plan.kept[0];
    const last = plan.kept[plan.kept.length - 1];
    const fadeIn = first.start > 0 ? Math.min(plan.fadeLength, Math.floor((first.end - first.start) / 2)) : 0;
    const fadeOut = last.end < audio.length ? Math.min(plan.fadeLength, Math.floor((last.end - last.start) / 2)) : 0;
    for (let i = 0; i < fadeIn; i++) target[i] *= i / fadeIn;
    for (let i = 0; i < fadeOut; i++) target[target.length - 1 - i] *= i / fadeOut;
  }
  return output;
}

export function encodePcmWave(audio: AudioBuffer): Blob {
  const { numberOfChannels, sampleRate, length } = audio;
  const blockAlign = numberOfChannels * 2;
  const dataSize = length * blockAlign;
  if (dataSize > 0xffffffff - 36) throw new Error("This audio exceeds the 4 GB WAV limit.");
  const view = new DataView(new ArrayBuffer(44 + dataSize));
  view.setUint32(0, 0x52494646); // RIFF
  view.setUint32(4, 36 + dataSize, true);
  view.setUint32(8, 0x57415645); // WAVE
  view.setUint32(12, 0x666d7420); // fmt
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numberOfChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  view.setUint32(36, 0x64617461); // data
  view.setUint32(40, dataSize, true);

  const channels = Array.from({ length: numberOfChannels }, (_, channel) => audio.getChannelData(channel));
  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (const samples of channels) {
      const value = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(offset, Math.round(value * (value < 0 ? 32768 : 32767)), true);
      offset += 2;
    }
  }
  return new Blob([view.buffer], { type: "audio/wav" });
}

export function makeCutList(filename: string, audio: AudioBuffer, cuts: SampleRange[], plan: SplicePlan) {
  const rows = [
    ...cuts.map(({ start, end }) => ({
      action: "cut", sourceStartSample: start, sourceEndSample: end, outputStartSample: null, crossfadeSamples: 0,
    })),
    ...plan.kept.map(({ start, end, outputStart, overlap }) => ({
      action: "keep", sourceStartSample: start, sourceEndSample: end, outputStartSample: outputStart, crossfadeSamples: overlap,
    })),
  ];
  rows.sort((a, b) => a.sourceStartSample - b.sourceStartSample);
  return {
    source: filename,
    sampleRate: audio.sampleRate,
    originalSamples: audio.length,
    trimmedSamples: plan.outputLength,
    segments: rows,
  };
}

export function formatCutCsv({ sampleRate, segments }: ReturnType<typeof makeCutList>) {
  const seconds = (samples: number) => (samples / sampleRate).toFixed(6);
  const header = "action,source_start_seconds,source_end_seconds,output_start_seconds,crossfade_seconds";
  const rows = segments.map(({ action, sourceStartSample, sourceEndSample, outputStartSample, crossfadeSamples }) => [
    action, seconds(sourceStartSample), seconds(sourceEndSample),
    outputStartSample === null ? "" : seconds(outputStartSample), seconds(crossfadeSamples),
  ].join(","));
  return [header, ...rows, ""].join("\r\n");
}

export function formatEdl(filename: string, audio: AudioBuffer, plan: SplicePlan, fps: number) {
  const frame = (sample: number) => Math.round(sample * fps / audio.sampleRate);
  const timecode = (frames: number) => [
    Math.floor(frames / (fps * 3600)),
    Math.floor(frames / (fps * 60)) % 60,
    Math.floor(frames / fps) % 60,
    frames % fps,
  ].map((value) => String(value).padStart(2, "0")).join(":");

  const clipName = filename.replace(/[\r\n]/g, " ");
  const track = audio.numberOfChannels > 1 ? "AA" : "A";
  const lines = ["TITLE: Silence Trimmer", "FCM: NON-DROP FRAME", ""];
  let record = 0;
  let event = 1;

  for (const clip of plan.kept) {
    const start = frame(clip.start);
    const end = frame(clip.end);
    if (end === start) continue;
    if (event > 999) throw new Error("CMX 3600 supports up to 999 edits. Use JSON or CSV for this clip.");
    const recordEnd = record + end - start;
    if (end >= fps * 86400 || recordEnd >= fps * 86400) {
      throw new Error("This clip exceeds the EDL timecode range. Use JSON or CSV instead.");
    }
    lines.push(
      `${String(event).padStart(3, "0")}  AX       ${track.padEnd(3)} C        ${timecode(start)} ${timecode(end)} ${timecode(record)} ${timecode(recordEnd)}`,
      `* FROM CLIP NAME: ${clipName}`,
      "",
    );
    record = recordEnd;
    event++;
  }
  if (event === 1) throw new Error("There is no kept audio long enough for a frame at this EDL rate.");
  return lines.join("\r\n");
}
