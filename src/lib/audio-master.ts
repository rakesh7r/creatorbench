export interface MasterSettings {
  highPass: boolean;
  cutoff: number;
  warmth: number;
  presence: number;
  presenceHz: number;
  air: number;
  threshold: number;
  ratio: number;
  makeup: number;
  target: "streaming" | "podcast" | "peak" | "off";
}

export const VOCAL_PRESETS = {
  "Podcast Voice": { highPass: true, cutoff: 85, warmth: 2, presence: 3, presenceHz: 3200, air: 1.5, threshold: -22, ratio: 3, makeup: 3 },
  "YouTube Talking Head": { highPass: true, cutoff: 100, warmth: 0.5, presence: 4, presenceHz: 3500, air: 2.5, threshold: -24, ratio: 3.5, makeup: 4 },
  "Warm Radio": { highPass: true, cutoff: 65, warmth: 4, presence: 1.5, presenceHz: 2700, air: 0.5, threshold: -26, ratio: 4.5, makeup: 4 },
  "Crisp Voiceover": { highPass: true, cutoff: 95, warmth: -1, presence: 3.5, presenceHz: 3900, air: 4, threshold: -19, ratio: 2.5, makeup: 2 },
  Flat: { highPass: false, cutoff: 80, warmth: 0, presence: 0, presenceHz: 3200, air: 0, threshold: -22, ratio: 1, makeup: 0 },
} satisfies Record<string, Omit<MasterSettings, "target">>;

export const DEFAULT_MASTER: MasterSettings = {
  ...VOCAL_PRESETS["Podcast Voice"],
  target: "podcast",
};

export interface AudioMetrics {
  peak: number;
  rms: number;
  range: number | null;
  loudness: number;
  waveform: { min: number; max: number }[];
}

interface GainEnvelope {
  values: Float32Array<ArrayBuffer>;
  duration: number;
}

interface SignalScan {
  metrics: AudioMetrics;
  peak: number;
  blockPeaks: Float32Array;
}

export interface AudioMaster {
  processed: AudioBuffer;
  envelope: GainEnvelope;
  before: AudioMetrics;
  after: AudioMetrics;
}

const toGain = (db: number) => 10 ** (db / 20);
const toDb = (gain: number) => 20 * Math.log10(gain);
const PEAK_CEILING = toGain(-1);
const PAUSE_INTERVAL = 1_048_576;

export async function decodeMasterAudio(blob: Blob): Promise<AudioBuffer> {
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer());
    if (decoded.numberOfChannels <= 2) return decoded;

    const stereo = new OfflineAudioContext(2, decoded.length, decoded.sampleRate);
    const source = stereo.createBufferSource();
    source.buffer = decoded;
    source.connect(stereo.destination);
    source.start();
    return await stereo.startRendering();
  } finally {
    await context.close();
  }
}

async function conditionAudio(input: AudioBuffer, settings: MasterSettings) {
  const { numberOfChannels, length, sampleRate } = input;
  // The Web Audio compressor delays the signal by 6 ms for lookahead.
  const delay = settings.ratio > 1 ? Math.round(sampleRate * 0.006) : 0;
  const context = new OfflineAudioContext(numberOfChannels, length + delay, sampleRate);
  const source = context.createBufferSource();
  source.buffer = input;

  let tail: AudioNode = source;
  const addFilter = (type: BiquadFilterType, frequency: number, gain = 0) => {
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = Math.min(frequency, sampleRate * 0.49);
    filter.gain.value = gain;
    filter.Q.value = type === "highpass" ? -3 : 1;
    tail.connect(filter);
    tail = filter;
  };

  if (settings.highPass) addFilter("highpass", settings.cutoff);
  if (settings.warmth) addFilter("lowshelf", 180, settings.warmth);
  if (settings.presence) addFilter("peaking", settings.presenceHz, settings.presence);
  if (settings.air) addFilter("highshelf", 8500, settings.air);

  if (delay) {
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = settings.threshold;
    compressor.ratio.value = settings.ratio;
    compressor.knee.value = 9;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.12;
    tail.connect(compressor);
    tail = compressor;
  }

  tail.connect(context.destination);
  source.start();
  const rendered = await context.startRendering();
  if (!delay) return rendered;

  const aligned = context.createBuffer(numberOfChannels, length, sampleRate);
  for (let channel = 0; channel < numberOfChannels; channel++) {
    aligned.copyToChannel(rendered.getChannelData(channel).subarray(delay), channel);
  }
  return aligned;
}

function kWeighting(sampleRate: number) {
  // ITU-R BS.1770 Annex 1 prefilter and RLB high-pass, adapted to the sample rate.
  const shelf = Math.tan(Math.PI * 1681.97445 / sampleRate);
  const shelfQ = 0.70717524;
  const highGain = toGain(3.99984385);
  const bandGain = highGain ** 0.49966677;
  const shelfA0 = 1 + shelf / shelfQ + shelf * shelf;
  const shelfB0 = (highGain + bandGain * shelf / shelfQ + shelf * shelf) / shelfA0;
  const shelfB1 = 2 * (shelf * shelf - highGain) / shelfA0;
  const shelfB2 = (highGain - bandGain * shelf / shelfQ + shelf * shelf) / shelfA0;
  const shelfA1 = 2 * (shelf * shelf - 1) / shelfA0;
  const shelfA2 = (1 - shelf / shelfQ + shelf * shelf) / shelfA0;

  const highPass = Math.tan(Math.PI * 38.13547 / sampleRate);
  const highPassQ = 0.50032704;
  const highPassA0 = 1 + highPass / highPassQ + highPass * highPass;
  const highPassA1 = 2 * (highPass * highPass - 1) / highPassA0;
  const highPassA2 = (1 - highPass / highPassQ + highPass * highPass) / highPassA0;
  let shelf1 = 0;
  let shelf2 = 0;
  let highPass1 = 0;
  let highPass2 = 0;

  return (sample: number) => {
    const shelved = shelfB0 * sample + shelf1;
    shelf1 = shelfB1 * sample - shelfA1 * shelved + shelf2;
    shelf2 = shelfB2 * sample - shelfA2 * shelved;
    const weighted = shelved + highPass1;
    highPass1 = -2 * shelved - highPassA1 * weighted + highPass2;
    highPass2 = shelved - highPassA2 * weighted;
    return weighted;
  };
}

function gatedLoudness(hops: Float64Array, hopSize: number, length: number) {
  const powers: number[] = [];
  const gate = 10 ** ((-70 + 0.691) / 10);
  if (length < 4 * hopSize) {
    const power = hops.reduce((sum, hop) => sum + hop, 0) / length;
    if (power >= gate) powers.push(power);
  }
  for (let i = 3; (i + 1) * hopSize <= length; i++) {
    const power = (hops[i] + hops[i - 1] + hops[i - 2] + hops[i - 3]) / (4 * hopSize);
    if (power >= gate) powers.push(power);
  }
  if (!powers.length) return -Infinity;
  const mean = powers.reduce((sum, power) => sum + power, 0) / powers.length;
  const foreground = powers.filter((power) => power >= mean / 10);
  return -0.691 + 10 * Math.log10(foreground.reduce((sum, power) => sum + power, 0) / foreground.length);
}

async function scan(buffer: AudioBuffer, signal: AbortSignal, envelope?: GainEnvelope): Promise<SignalScan> {
  const { length, sampleRate, numberOfChannels, duration } = buffer;
  const columns = Math.min(length, 240);
  const waveform = Array.from({ length: columns }, () => ({ min: 0, max: 0 }));
  const hopSize = Math.round(sampleRate * 0.1);
  const hops = new Float64Array(Math.ceil(length / hopSize));
  const blockPeaks = new Float32Array(Math.max(1, Math.ceil(duration / 0.005)));
  let peak = 0;
  let squares = 0;

  for (let channel = 0; channel < numberOfChannels; channel++) {
    const data = buffer.getChannelData(channel);
    const weight = kWeighting(sampleRate);
    for (let start = 0; start < length; start += PAUSE_INTERVAL) {
      signal.throwIfAborted();
      const end = Math.min(start + PAUSE_INTERVAL, length);
      for (let i = start; i < end; i++) {
        const blockPosition = i * blockPeaks.length / length;
        const block = Math.floor(blockPosition);
        const fraction = blockPosition - block;
        const gain = envelope
          ? envelope.values[block] * (1 - fraction) + envelope.values[block + 1] * fraction
          : 1;
        const sample = data[i] * gain;
        const amplitude = Math.abs(sample);
        const column = waveform[Math.floor(i * columns / length)];
        column.min = Math.min(column.min, sample);
        column.max = Math.max(column.max, sample);
        peak = Math.max(peak, amplitude);
        blockPeaks[block] = Math.max(blockPeaks[block], amplitude);
        squares += sample * sample;
        const weighted = weight(sample);
        hops[Math.floor(i / hopSize)] += weighted * weighted;
      }
      if (end < length) await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }

  const peakDb = toDb(peak);
  const rms = toDb(Math.sqrt(squares / (length * numberOfChannels)));
  return {
    peak,
    blockPeaks,
    metrics: {
      peak: peakDb,
      rms,
      range: peak > 0 ? peakDb - rms : null,
      loudness: gatedLoudness(hops, hopSize, length),
      waveform,
    },
  };
}

function limiterEnvelope(blockPeaks: Float32Array, duration: number, gain: number): GainEnvelope {
  const values = new Float32Array(blockPeaks.length + 1);
  const limitFor = (peak: number) => Math.min(gain, PEAK_CEILING / peak);
  const release = Math.exp(-duration / blockPeaks.length / 0.065);
  values[0] = blockPeaks[0] ? limitFor(blockPeaks[0]) : gain;
  for (let i = 1; i < values.length; i++) {
    // Both ends of each linear segment must respect that segment's largest sample.
    const maxPeak = Math.max(blockPeaks[i - 1], blockPeaks[i] ?? 0);
    const ceiling = maxPeak ? limitFor(maxPeak) : gain;
    values[i] = Math.min(ceiling, gain + (values[i - 1] - gain) * release);
  }
  return { values, duration };
}

export async function masterAudio(
  input: AudioBuffer,
  settings: MasterSettings,
  signal: AbortSignal,
  original?: AudioMetrics,
): Promise<AudioMaster> {
  const processed = await conditionAudio(input, settings);
  signal.throwIfAborted();
  const before = original ?? (await scan(input, signal)).metrics;
  const { peak, blockPeaks, metrics } = await scan(processed, signal);
  const target = settings.target === "streaming" ? -14 : -16;
  const useLoudness = settings.target === "streaming" || settings.target === "podcast";
  let gain = toGain(settings.makeup);
  if (settings.target === "peak" && peak > 0) gain = PEAK_CEILING / peak;
  if (useLoudness && Number.isFinite(metrics.loudness)) {
    gain = toGain(Math.min(36, target - metrics.loudness));
  }

  let envelope = limiterEnvelope(blockPeaks, processed.duration, gain);
  let after = (await scan(processed, signal, envelope)).metrics;
  for (let pass = 0; pass < 2 && useLoudness && Number.isFinite(after.loudness); pass++) {
    const adjustment = target - after.loudness;
    if (Math.abs(adjustment) < 0.1 || gain >= toGain(36)) break;
    gain = Math.min(toGain(36), gain * toGain(adjustment));
    envelope = limiterEnvelope(blockPeaks, processed.duration, gain);
    after = (await scan(processed, signal, envelope)).metrics;
  }
  return { processed, envelope, before, after };
}

function scheduleEnvelope(param: AudioParam, envelope: GainEnvelope, start: number, offset: number) {
  const { duration, values } = envelope;
  const interval = duration / (values.length - 1);
  const position = offset / interval;
  const index = Math.min(values.length - 2, Math.floor(position));
  const fraction = position - index;
  const boundary = start + (1 - fraction) * interval;
  param.setValueAtTime(values[index] * (1 - fraction) + values[index + 1] * fraction, start);
  param.linearRampToValueAtTime(values[index + 1], boundary);
  if (index + 2 < values.length) {
    param.setValueCurveAtTime(values.subarray(index + 1), boundary, (values.length - index - 2) * interval);
  }
}

function connectMaster(context: BaseAudioContext, master: AudioMaster, start: number, offset: number) {
  const source = context.createBufferSource();
  source.buffer = master.processed;
  const limiter = context.createGain();
  scheduleEnvelope(limiter.gain, master.envelope, start, offset);
  source.connect(limiter);
  return { source, limiter };
}

export function startMasterPlayback(
  context: AudioContext,
  input: AudioBuffer,
  master: AudioMaster,
  offset: number,
  bypass: boolean,
  onEnd: () => void,
) {
  const start = context.currentTime + 0.02;
  const dry = context.createBufferSource();
  dry.buffer = input;
  const wet = connectMaster(context, master, start, offset);
  const dryLevel = context.createGain();
  const wetLevel = context.createGain();
  dryLevel.gain.value = Number(bypass);
  wetLevel.gain.value = Number(!bypass);
  dry.connect(dryLevel).connect(context.destination);
  wet.limiter.connect(wetLevel).connect(context.destination);
  dry.start(start, offset);
  wet.source.start(start, offset);
  dry.onended = onEnd;

  return {
    position: () => Math.min(input.duration, offset + Math.max(0, context.currentTime - start)),
    setBypass(next: boolean) {
      dryLevel.gain.setTargetAtTime(Number(next), context.currentTime, 0.004);
      wetLevel.gain.setTargetAtTime(Number(!next), context.currentTime, 0.004);
    },
    stop() {
      dry.onended = null;
      dry.stop();
      wet.source.stop();
      dryLevel.disconnect();
      wetLevel.disconnect();
    },
  };
}

export function encodeAudioBufferToWav(buffer: AudioBuffer): Blob {
  const { numberOfChannels, sampleRate, length } = buffer;
  const blockAlign = numberOfChannels * 2;
  const dataSize = length * blockAlign;
  if (dataSize > 0xffffffff - 36) throw new Error("This audio is too large for a standard WAV file.");

  const wav = new ArrayBuffer(44 + dataSize);
  const view = new DataView(wav);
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

  const channels = Array.from({ length: numberOfChannels }, (_, index) => buffer.getChannelData(index));
  let offset = 44;
  for (let frame = 0; frame < length; frame++) {
    for (const channel of channels) {
      const sample = Math.max(-1, Math.min(1, channel[frame]));
      view.setInt16(offset, Math.round(sample * (sample < 0 ? 32768 : 32767)), true);
      offset += 2;
    }
  }
  return new Blob([wav], { type: "audio/wav" });
}

export async function exportMasterWav(master: AudioMaster): Promise<Blob> {
  const { numberOfChannels, length, sampleRate } = master.processed;
  const context = new OfflineAudioContext(numberOfChannels, length, sampleRate);
  const { source, limiter } = connectMaster(context, master, 0, 0);
  limiter.connect(context.destination);
  source.start();
  return encodeAudioBufferToWav(await context.startRendering());
}
