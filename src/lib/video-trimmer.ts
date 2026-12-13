import { pickSupportedWebmMimeType } from "./caption-burner";

export const VIDEO_ASPECTS = {
  original: { label: "Original", ratio: null },
  youtube: { label: "16:9 YouTube", ratio: [16, 9] },
  vertical: { label: "9:16 Reels / Shorts", ratio: [9, 16] },
  square: { label: "1:1 Square", ratio: [1, 1] },
  portrait: { label: "4:5 Portrait", ratio: [4, 5] },
} as const;

export type VideoAspect = keyof typeof VIDEO_ASPECTS;

export interface VideoFraming {
  mode: "crop" | "blur" | "solid";
  focalX: number;
  focalY: number;
  backdrop: string;
  brightness: number;
  contrast: number;
  saturation: number;
  flip: boolean;
}

export function getVideoDimensions(width: number, height: number, aspect: VideoAspect) {
  const maxEdge = Math.min(1920, Math.max(width, height));
  const ratio = VIDEO_ASPECTS[aspect].ratio;
  if (!ratio) {
    const scale = maxEdge / Math.max(width, height);
    return [Math.max(2, Math.round(width * scale / 2) * 2), Math.max(2, Math.round(height * scale / 2) * 2)];
  }

  const units = Math.max(1, Math.floor(maxEdge / (2 * Math.max(...ratio)))) * 2;
  return [ratio[0] * units, ratio[1] * units];
}

export function formatVideoTime(seconds: number) {
  const milliseconds = Math.round(seconds * 1000);
  const hours = Math.floor(milliseconds / 3600000);
  const minutes = Math.floor(milliseconds / 60000) % 60;
  const wholeSeconds = Math.floor(milliseconds / 1000) % 60;
  return [hours, minutes, wholeSeconds].map((part) => String(part).padStart(2, "0")).join(":")
    + "." + String(milliseconds % 1000).padStart(3, "0");
}

export function createVideoRenderer(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d", { alpha: false });
  let blurBuffer: CanvasRenderingContext2D | null = null;
  if (!ctx) return null;

  return (video: HTMLVideoElement, framing: VideoFraming) => {
    const { width, height } = canvas;
    const { videoWidth, videoHeight } = video;
    if (video.readyState < 2 || !videoWidth || !videoHeight) return;

    const { mode, focalX, focalY, backdrop, brightness, contrast, saturation, flip } = framing;
    const filtering = typeof ctx.filter === "string";
    const adjusted = brightness !== 100 || contrast !== 100 || saturation !== 100;
    const colorFilter = adjusted ? `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)` : "none";
    const cover = Math.max(width / videoWidth, height / videoHeight);
    const contain = Math.min(width / videoWidth, height / videoHeight);
    const fit = mode !== "crop";
    const drawWidth = videoWidth * (fit ? contain : cover);
    const drawHeight = videoHeight * (fit ? contain : cover);

    ctx.fillStyle = mode === "solid" ? backdrop : "#000000";
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    if (flip) {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }

    if (mode === "blur" && Math.abs(cover - contain) * Math.max(videoWidth, videoHeight) >= 1) {
      if (filtering) {
        const radius = Math.max(4, Math.min(width, height) / 28);
        const scale = Math.max((width + radius * 6) / videoWidth, (height + radius * 6) / videoHeight);
        ctx.filter = adjusted ? `${colorFilter} blur(${radius}px)` : `blur(${radius}px)`;
        ctx.drawImage(video, (width - videoWidth * scale) / 2, (height - videoHeight * scale) / 2,
          videoWidth * scale, videoHeight * scale);
      } else {
        blurBuffer ??= document.createElement("canvas").getContext("2d", { alpha: false });
        if (blurBuffer) {
          // Bilinear upscaling softens the backdrop in browsers without canvas filters.
          const scale = 16 / Math.max(width, height);
          blurBuffer.canvas.width = Math.max(1, Math.round(width * scale));
          blurBuffer.canvas.height = Math.max(1, Math.round(height * scale));
          blurBuffer.imageSmoothingQuality = "high";
          const w = videoWidth * cover * scale;
          const h = videoHeight * cover * scale;
          blurBuffer.drawImage(video, (blurBuffer.canvas.width - w) / 2, (blurBuffer.canvas.height - h) / 2, w, h);
          ctx.drawImage(blurBuffer.canvas, 0, 0, width, height);
        }
      }
    }

    if (filtering) ctx.filter = colorFilter;
    const x = fit ? 0.5 : (flip ? 100 - focalX : focalX) / 100;
    const y = fit ? 0.5 : focalY / 100;
    ctx.drawImage(video, (width - drawWidth) * x, (height - drawHeight) * y, drawWidth, drawHeight);
    ctx.restore();

    if (!filtering && adjusted) {
      // Limit the software color pass to the video area when the backdrop is solid.
      const left = mode === "solid" ? Math.ceil((width - drawWidth) / 2) : 0;
      const top = mode === "solid" ? Math.ceil((height - drawHeight) / 2) : 0;
      const pixels = ctx.getImageData(left, top, Math.max(1, width - left * 2), Math.max(1, height - top * 2));
      const data = pixels.data;
      const slope = brightness * contrast / 10000;
      const offset = 127.5 * (1 - contrast / 100);
      const chroma = saturation / 100;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i] * slope + offset;
        const g = data[i + 1] * slope + offset;
        const b = data[i + 2] * slope + offset;
        const luma = 0.213 * r + 0.715 * g + 0.072 * b;
        data[i] = luma + (r - luma) * chroma;
        data[i + 1] = luma + (g - luma) * chroma;
        data[i + 2] = luma + (b - luma) * chroma;
      }
      ctx.putImageData(pixels, left, top);
    }
  };
}

export function createVideoAudio(video: HTMLVideoElement) {
  const context = new AudioContext();
  const source = context.createMediaElementSource(video);
  const gain = context.createGain();
  const monitor = context.createGain();
  source.connect(gain);
  gain.connect(monitor).connect(context.destination);
  return { context, gain, monitor };
}

export type ClipFormat = "mp4" | "webm";

export function clipMimeType(format: ClipFormat, audio: boolean) {
  if (typeof MediaRecorder === "undefined") return;
  const candidates = format === "mp4"
    ? (audio ? ["video/mp4;codecs=avc1,mp4a.40.2", "video/mp4;codecs=avc1.640033,mp4a.40.2"]
      : ["video/mp4;codecs=avc1", "video/mp4;codecs=avc1.640033"])
    : (audio ? [pickSupportedWebmMimeType()] : ["video/webm;codecs=vp8", "video/webm;codecs=vp9", "video/webm"]);
  return candidates.find((mime) => MediaRecorder.isTypeSupported(mime));
}

interface VideoExportOptions {
  format: ClipFormat;
  video: HTMLVideoElement;
  canvas: HTMLCanvasElement;
  renderFrame: () => void;
  audio: ReturnType<typeof createVideoAudio> | null;
  start: number;
  end: number;
  speed: number;
  signal: AbortSignal;
  onProgress: (progress: number) => void;
}

function seekVideo(video: HTMLVideoElement, time: number, signal: AbortSignal) {
  video.currentTime = time;
  if (!video.seeking && video.readyState >= 2) return Promise.resolve();

  return new Promise<void>((resolve, reject) => {
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    const timeout = window.setTimeout(() => finish(new Error("The video could not seek to the In point.")), 10000);

    function finish(error?: unknown) {
      window.clearTimeout(timeout);
      listeners.abort();
      if (error) reject(error);
      else resolve();
    }

    video.addEventListener(video.seeking ? "seeked" : "loadeddata", () => finish(), options);
    video.addEventListener("error", () => finish(new Error("The source video could not be decoded.")), options);
    signal.addEventListener("abort", () => finish(signal.reason), options);
  });
}

export async function exportVideoClip({
  video, canvas, renderFrame, audio, start, end, speed, signal, onProgress, format,
}: VideoExportOptions) {
  if (typeof MediaRecorder === "undefined" || !canvas.captureStream) {
    throw new Error("This browser cannot record a canvas. Try a recent desktop browser.");
  }
  const mimeType = clipMimeType(format, !!audio);
  if (!mimeType) {
    throw new Error(`This browser cannot record ${format.toUpperCase()}. Try another format.`);
  }
  if (document.hidden) throw new Error("Keep this tab visible while exporting.");

  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  let stream: MediaStream | undefined;
  let destination: MediaStreamAudioDestinationNode | undefined;
  let recorder: MediaRecorder | undefined;
  let frame = 0;
  try {
    signal.throwIfAborted();
    video.pause();
    video.playbackRate = speed;
    if (audio) {
      audio.monitor.gain.value = 0;
      await audio.context.resume();
    }
    signal.throwIfAborted();
    await seekVideo(video, start, signal);
    signal.throwIfAborted();
    if (document.hidden) throw new Error("Keep this tab visible while exporting.");

    renderFrame();
    stream = canvas.captureStream(30);
    if (audio) {
      destination = audio.context.createMediaStreamDestination();
      audio.gain.connect(destination);
      for (const track of destination.stream.getAudioTracks()) stream.addTrack(track);
    }
    const recording = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: Math.min(12_000_000, Math.max(1_000_000, canvas.width * canvas.height * 6)),
    });
    recorder = recording;

    return await new Promise<Blob>((resolve, reject) => {
      const chunks: Blob[] = [];
      let complete = false;
      let lastTime = start;
      let lastAdvance = performance.now();

      function update(now: number) {
        if (complete || recording.state !== "recording") return;
        const time = video.currentTime;
        if (video.ended || time >= end) {
          finish();
          return;
        }
        if (time > lastTime) {
          lastTime = time;
          lastAdvance = now;
        } else if (now - lastAdvance > 5000) {
          reject(new Error("Video playback stalled during export."));
          return;
        }

        renderFrame();
        onProgress(Math.min(99, Math.max(0, Math.floor((time - start) / (end - start) * 100))));
        frame = requestAnimationFrame(update);
      }

      function finish() {
        if (complete) return;
        complete = true;
        video.pause();
        recording.stop();
      }

      recording.addEventListener("dataavailable", (event) => {
        if (event.data.size) chunks.push(event.data);
      }, options);
      recording.addEventListener("stop", () => {
        if (complete && chunks.length) resolve(new Blob(chunks, { type: `video/${format}` }));
        else reject(new Error("The browser did not record a playable clip."));
      }, options);
      recording.addEventListener("error", () => reject(new Error(`${format.toUpperCase()} recording failed. Try a lower resolution or another format.`)), options);
      signal.addEventListener("abort", () => reject(signal.reason), options);
      video.addEventListener("ended", finish, options);
      video.addEventListener("error", () => reject(new Error("The source video could not be decoded.")), options);
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) reject(new Error("Export stopped when this tab was hidden. Keep it visible and retry."));
      }, options);

      recording.start();
      renderFrame();
      video.play().catch(reject);
      frame = requestAnimationFrame(update);
    });
  } finally {
    listeners.abort();
    cancelAnimationFrame(frame);
    video.pause();
    if (recorder && recorder.state !== "inactive") recorder.stop();
    if (destination && audio) {
      audio.gain.disconnect(destination);
      destination.stream.getTracks().forEach((track) => track.stop());
    }
    stream?.getTracks().forEach((track) => track.stop());
    if (audio) audio.monitor.gain.value = 1;
  }
}
