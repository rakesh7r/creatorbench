import { SAMPLE_RATE } from "./timeline";

export type WavSampleRate = 24_000 | 44_100;

export function encodeWav(pcm: Float32Array, sampleRate: WavSampleRate = SAMPLE_RATE): Blob {
  const ratio = SAMPLE_RATE / sampleRate;
  const frames = Math.round(pcm.length / ratio);
  const dataSize = frames * 2;
  if (dataSize > 0xffffffff - 36) throw new Error("This voiceover is too large for a standard WAV file.");

  const wav = new ArrayBuffer(44 + dataSize);
  const view = new DataView(wav);
  view.setUint32(0, 0x52494646); // RIFF
  view.setUint32(4, 36 + dataSize, true);
  view.setUint32(8, 0x57415645); // WAVE
  view.setUint32(12, 0x666d7420); // fmt
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  view.setUint32(36, 0x64617461); // data
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < frames; i++) {
    const position = i * ratio;
    const left = Math.floor(position);
    const right = Math.min(left + 1, pcm.length - 1);
    const value = pcm[left] + (pcm[right] - pcm[left]) * (position - left);
    const sample = Math.max(-1, Math.min(1, value));
    view.setInt16(44 + i * 2, Math.round(sample * (sample < 0 ? 32768 : 32767)), true);
  }
  return new Blob([wav], { type: "audio/wav" });
}

const CORE_URL = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm/ffmpeg-core";

export async function encodeMp3(
  pcm: Float32Array,
  onProgress: (detail: string, progress?: number) => void,
  signal: AbortSignal,
): Promise<Blob> {
  onProgress("Loading the local MP3 encoder…");
  const { FFmpeg } = await import("@ffmpeg/ffmpeg");
  signal.throwIfAborted();
  const ffmpeg = new FFmpeg();
  const stop = () => ffmpeg.terminate();
  signal.addEventListener("abort", stop, { once: true });

  try {
    await ffmpeg.load({
      classWorkerURL: new URL("/ffmpeg/ffmpeg-worker.mjs", window.location.origin).href,
      coreURL: `${CORE_URL}.js`,
      wasmURL: `${CORE_URL}.wasm`,
    });
    ffmpeg.on("progress", ({ progress }) => {
      if (Number.isFinite(progress)) {
        onProgress("Encoding MP3…", Math.min(99, Math.max(0, Math.round(progress * 100))));
      }
    });
    onProgress("Encoding MP3…", 0);
    await ffmpeg.writeFile("master.wav", new Uint8Array(await encodeWav(pcm).arrayBuffer()));
    const exit = await ffmpeg.exec(["-i", "master.wav", "-c:a", "libmp3lame", "-b:a", "128k", "master.mp3"]);
    if (exit !== 0) throw new Error("FFmpeg could not encode this voiceover as MP3.");
    const result = await ffmpeg.readFile("master.mp3");
    if (typeof result === "string" || !result.length) throw new Error("The MP3 encoder returned no audio.");
    onProgress("MP3 ready", 100);
    return new Blob([new Uint8Array(result)], { type: "audio/mpeg" });
  } finally {
    signal.removeEventListener("abort", stop);
    stop();
  }
}
