import { KokoroTTS } from "kokoro-js";
import type { ModelStatus, Precision, SynthesisRequest, WorkerResponse } from "./kokoro-client";
import { SAMPLE_RATE } from "./timeline";

const MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";
const MODEL_URL = `https://huggingface.co/${MODEL}/resolve/main`;
type Backend = "webgpu" | "wasm";

const scope = self as unknown as {
  postMessage: (message: WorkerResponse, transfer?: Transferable[]) => void;
  onmessage: ((event: MessageEvent<SynthesisRequest>) => void) | null;
};

let engine: { device: Backend; dtype: Precision; model: KokoroTTS; cached: boolean } | null = null;

function report(status: ModelStatus) {
  scope.postMessage({ type: "model", status });
}

async function downloadModel(device: Backend, dtype: Precision) {
  const label = `${device === "webgpu" ? "WebGPU" : "WASM"} · ${dtype}`;
  if (engine?.device === device && engine.dtype === dtype) {
    report({ phase: "ready", detail: label, cached: engine.cached });
    return engine.model;
  }
  if (engine) {
    const previous = engine.model;
    engine = null;
    await previous.model.dispose().catch(() => {});
  }

  const file = dtype === "q8" ? "onnx/model_quantized.onnx" : "onnx/model.onnx";
  const detail = `Loading Kokoro · ${label}`;
  report({ phase: "loading", detail });
  const modelCache = await globalThis.caches?.open("transformers-cache").catch(() => null);
  const weightsUrl = `${MODEL_URL}/${file}`;
  const hasCachedWeights = async () => Boolean(await modelCache?.match(weightsUrl).catch(() => null));
  const wasCached = await hasCachedWeights();
  let lastUpdate = -Infinity;
  const model = await KokoroTTS.from_pretrained(MODEL, {
    device,
    dtype,
    progress_callback: (progress) => {
      if (progress.status === "done" && progress.file === file) {
        report({ phase: "loading", detail: `Starting Kokoro · ${label}` });
      }
      if (progress.status !== "progress" || progress.file !== file || wasCached) return;
      const now = performance.now();
      if (now - lastUpdate < 100 && progress.loaded < progress.total) return;
      lastUpdate = now;
      report({ phase: "loading", detail: `Downloading Kokoro · ${label}`, loaded: progress.loaded, total: progress.total });
    },
  });
  const cached = await hasCachedWeights();
  engine = { device, dtype, model, cached };
  report({ phase: "ready", detail: label, cached });
  return model;
}

async function hasWebGpu() {
  const { gpu } = navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } };
  return Boolean(await gpu?.requestAdapter().catch(() => null));
}

let webGpuSupport: Promise<boolean> | undefined;

function* inferenceChunks(text: string) {
  // Keep long paragraphs below Kokoro's phoneme context while retaining sentence breaks.
  const segmenter = new Intl.Segmenter("en", { granularity: "sentence" });
  for (const { segment } of segmenter.segment(text)) {
    const words = segment.trim().split(/\s+/);
    let line = "";
    for (const word of words) {
      if (line && line.length + word.length > 180) {
        yield line;
        line = "";
      }
      line = line ? `${line} ${word}` : word;
    }
    if (line) yield line;
  }
}

scope.onmessage = async ({ data: request }) => {
  let device: Backend = "wasm";
  try {
    if (request.device !== "wasm") {
      if (await (webGpuSupport ??= hasWebGpu())) device = "webgpu";
      else if (request.device === "webgpu") throw new Error("WebGPU is unavailable. Select Auto or WASM.");
    }

    const model = await downloadModel(device, device === "webgpu" ? request.precision : "q8");
    const chunks: Float32Array[] = [];
    let length = 0;
    for (const text of inferenceChunks(request.text)) {
      const { audio, sampling_rate } = await model.generate(text, {
        voice: request.voice,
        speed: request.speed,
      });
      if (sampling_rate !== SAMPLE_RATE) throw new Error("Kokoro returned an unexpected sample rate.");
      chunks.push(audio);
      length += audio.length;
    }
    if (length === 0) throw new Error("This scene produced no audio. Check the script and try again.");

    const pcm = new Float32Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      pcm.set(chunk, offset);
      offset += chunk.length;
    }
    scope.postMessage({ type: "audio", pcm }, [pcm.buffer]);
  } catch (error) {
    if (device === "webgpu" && request.device === "auto") {
      scope.postMessage({ type: "fallback" });
    } else {
      scope.postMessage({ type: "error", message: error instanceof Error ? error.message : String(error) });
    }
  }
};
