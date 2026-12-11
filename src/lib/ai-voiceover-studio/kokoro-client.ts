import type { VoiceId } from "./voices";

export type Device = "auto" | "webgpu" | "wasm";
export type Precision = "q8" | "fp32";

export interface SynthesisRequest {
  text: string;
  voice: VoiceId;
  speed: number;
  device: Device;
  precision: Precision;
}

export type ModelStatus =
  | { phase: "loading"; detail: string; loaded?: number; total?: number }
  | { phase: "ready"; detail: string; cached: boolean };

export type WorkerResponse =
  | { type: "model"; status: ModelStatus }
  | { type: "audio"; pcm: Float32Array<ArrayBuffer> }
  | { type: "error"; message: string }
  | { type: "fallback" };

export class KokoroClient {
  private worker: Worker | null = null;
  private cancelCurrent: (() => void) | null = null;

  private autoUsesWasm = false;

  async generate(
    request: SynthesisRequest,
    onModelStatus: (status: ModelStatus) => void,
  ): Promise<Float32Array<ArrayBuffer>> {
    const choice = this.autoUsesWasm && request.device === "auto" ? "wasm" : request.device;
    const audio = await this.requestAudio({ ...request, device: choice }, onModelStatus);
    if (audio) return audio;

    // A failed WebGPU inference can leave ONNX Runtime's queue rejected.
    this.stop();
    this.autoUsesWasm = true;
    onModelStatus({ phase: "loading", detail: "WebGPU failed · switching to WASM" });
    const fallback = await this.requestAudio({ ...request, device: "wasm" }, onModelStatus);
    if (!fallback) throw new Error("Could not start WebAssembly synthesis.");
    return fallback;
  }

  private requestAudio(
    request: SynthesisRequest,
    onModelStatus: (status: ModelStatus) => void,
  ): Promise<Float32Array<ArrayBuffer> | null> {
    return new Promise((resolve, reject) => {
      if (this.cancelCurrent) {
        reject(new Error("A scene is already generating."));
        return;
      }

      const worker = (this.worker ??= new Worker(
        new URL("./kokoro.worker.ts", import.meta.url),
        { type: "module", name: "localkit-kokoro" },
      ));
      const clear = () => {
        worker.onmessage = null;
        worker.onerror = null;
        worker.onmessageerror = null;
        this.cancelCurrent = null;
      };
      this.cancelCurrent = () => {
        clear();
        reject(new DOMException("Voiceover generation cancelled.", "AbortError"));
      };
      worker.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
        if (data.type === "model") {
          onModelStatus(data.status);
          return;
        }
        clear();
        if (data.type === "audio") resolve(data.pcm);
        else if (data.type === "fallback") resolve(null);
        else {
          worker.terminate();
          this.worker = null;
          reject(new Error(data.message));
        }
      };
      const onWorkerError = (message: string) => {
        clear();
        worker.terminate();
        this.worker = null;
        reject(new Error(message));
      };
      worker.onerror = (event) => onWorkerError(event.message || "Could not start the Kokoro worker.");
      worker.onmessageerror = () => onWorkerError("Could not read audio from the Kokoro worker.");
      try {
        worker.postMessage(request);
      } catch (error) {
        clear();
        reject(error);
      }
    });
  }

  stop() {
    this.cancelCurrent?.();
    this.worker?.terminate();
    this.worker = null;
  }
}
