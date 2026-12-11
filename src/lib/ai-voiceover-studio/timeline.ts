export const SAMPLE_RATE = 24_000;
export type Normalization = "none" | "peak" | "lufs";

export interface AudioScene {
  text: string;
  pcm: Float32Array;
  pauseMs: number;
}

export interface SceneTiming {
  text: string;
  startSample: number;
  endSample: number;
}

export interface Timeline {
  pcm: Float32Array<ArrayBuffer>;
  scenes: SceneTiming[];
}

export function stitchScenes(scenes: AudioScene[], normalization: Normalization): Timeline {
  let length = 0;
  const timings = scenes.map(({ text, pcm, pauseMs }) => {
    const startSample = length;
    const endSample = startSample + pcm.length;
    length = endSample + Math.round((pauseMs * SAMPLE_RATE) / 1000);
    return { text, startSample, endSample };
  });
  const pcm = new Float32Array(length);
  scenes.forEach((scene, index) => pcm.set(scene.pcm, timings[index].startSample));
  if (normalization !== "none") normalize(pcm, normalization);
  return { pcm, scenes: timings };
}

function normalize(pcm: Float32Array, mode: Exclude<Normalization, "none">) {
  let peak = 0;
  for (const sample of pcm) peak = Math.max(peak, Math.abs(sample));
  if (peak === 0) return;

  const peakGain = 10 ** (-1 / 20) / peak;
  const loudness = mode === "lufs" ? measureLoudness(pcm) : -Infinity;
  const gain = Number.isFinite(loudness)
    ? Math.min(peakGain, 10 ** ((-16 - loudness) / 20))
    : mode === "peak" ? peakGain : 1;
  for (let i = 0; i < pcm.length; i++) pcm[i] *= gain;
}

type Biquad = [b0: number, b1: number, b2: number, a1: number, a2: number];

function filter([b0, b1, b2, a1, a2]: Biquad) {
  let z1 = 0;
  let z2 = 0;
  return (sample: number) => {
    const output = b0 * sample + z1;
    z1 = b1 * sample - a1 * output + z2;
    z2 = b2 * sample - a2 * output;
    return output;
  };
}

function measureLoudness(pcm: Float32Array) {
  // BS.1770 K-weighting stages recalculated for Kokoro's fixed 24 kHz output.
  const shelfK = Math.tan(Math.PI * 1681.97445 / SAMPLE_RATE);
  const shelfQ = 0.70717524;
  const shelfGain = 10 ** (3.99984385 / 20);
  const shelfMid = shelfGain ** 0.49966677;
  const shelfK2 = shelfK * shelfK;
  const shelfA0 = 1 + shelfK / shelfQ + shelfK2;
  const shelf = filter([
    (shelfGain + shelfMid * shelfK / shelfQ + shelfK2) / shelfA0,
    2 * (shelfK2 - shelfGain) / shelfA0,
    (shelfGain - shelfMid * shelfK / shelfQ + shelfK2) / shelfA0,
    2 * (shelfK2 - 1) / shelfA0,
    (1 - shelfK / shelfQ + shelfK2) / shelfA0,
  ]);
  const highpassK = Math.tan(Math.PI * 38.13547 / SAMPLE_RATE);
  const highpassQ = 0.50032704;
  const highpassK2 = highpassK * highpassK;
  const highpassA0 = 1 + highpassK / highpassQ + highpassK2;
  const highpass = filter([
    1, -2, 1,
    2 * (highpassK2 - 1) / highpassA0,
    (1 - highpassK / highpassQ + highpassK2) / highpassA0,
  ]);

  const hop = SAMPLE_RATE / 10;
  const absoluteGate = 10 ** ((-70 + 0.691) / 10);
  const energies: number[] = [];
  const windows = new Float64Array(4);
  // Zero-pad very short previews to the minimum 400 ms measurement window.
  const length = Math.max(pcm.length, hop * windows.length);
  for (let start = 0, frame = 0; start + hop <= length; start += hop, frame++) {
    let squareSum = 0;
    for (let i = start; i < start + hop; i++) {
      const sample = highpass(shelf(pcm[i] ?? 0));
      squareSum += sample * sample;
    }
    windows[frame % windows.length] = squareSum;
    if (frame >= windows.length - 1) {
      const energy = (windows[0] + windows[1] + windows[2] + windows[3]) / (4 * hop);
      if (energy > absoluteGate) energies.push(energy);
    }
  }
  if (energies.length === 0) return -Infinity;
  const relativeGate = energies.reduce((sum, energy) => sum + energy, 0) / energies.length / 10;
  const gated = energies.filter((energy) => energy > relativeGate);
  return -0.691 + 10 * Math.log10(gated.reduce((sum, energy) => sum + energy, 0) / gated.length);
}
