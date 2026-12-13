"use client";

import { useEffect, useRef, useState } from "react";
import type { DragEvent, KeyboardEvent, PointerEvent } from "react";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";
import { Camera, Monitor, Upload } from "lucide-react";

import { drawScreenStudioFrame, getResolutionDimensions, SCREEN_BACKDROP_PRESETS } from "@/lib/screen-studio";
import {
  createDualTrackRecorder,
  importVideoFileToTake,
  supportsLiveCaptions,
  type CapturedSize,
} from "@/lib/video-editor/recorder";
import {
  DEFAULT_BACKDROP_CONFIG,
  DEFAULT_WEBCAM_OVERLAY,
  type BackdropConfig,
  type CaptureResolution,
  type RecordedTakePayload,
  type WebcamOverlayConfig,
  type WebcamShape,
} from "@/types/video-editor";

export interface RecorderPanelProps {
  incomingPayload?: IncomingPayload | null;
  backdrop: BackdropConfig;
  onChangeBackdrop: (next: BackdropConfig) => void;
  webcam: WebcamOverlayConfig;
  onChangeWebcam: (next: WebcamOverlayConfig) => void;
  onTakeReady: (take: RecordedTakePayload) => void;
}

type CaptureState = "idle" | "sharing" | "ready" | "countdown" | "recording" | "paused" | "finishing" | "importing";

const shapes: Record<WebcamShape, { label: string; ratio: number }> = {
  circle: { label: "Circle", ratio: 1 },
  square: { label: "Square", ratio: 1 },
  "rect-16-9": { label: "Rectangle 16:9", ratio: 16 / 9 },
  "rect-4-3": { label: "Rectangle 4:3", ratio: 4 / 3 },
};

const resolutions: Record<CaptureResolution, { label: string; name: string }> = {
  "1080p": { name: "1080p", label: "1080p · 1920×1080" },
  "2k": { name: "2K", label: "2K · 2560×1440" },
  "4k": { name: "4K", label: "4K · 3840×2160" },
};

function isCaptureResolution(value: string): value is CaptureResolution {
  return value in resolutions;
}

function describeCapturedSize(captured: CapturedSize, requested: CaptureResolution) {
  if (!captured.width || !captured.height) return "";
  const size = `${captured.width}×${captured.height}`;
  const target = getResolutionDimensions(requested);
  const lower = captured.width * captured.height < target.width * target.height;
  return lower
    ? `Captured at ${size} — lower than ${resolutions[requested].name} because of the shared display or window size.`
    : `Captured at ${size}`;
}

const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-hairline bg-surface px-3 py-1.5 text-sm font-semibold text-ink hover:bg-canvas focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-50";
const primary = "inline-flex min-h-9 items-center justify-center gap-2 rounded-md bg-butter px-3 py-1.5 text-sm font-semibold text-butter-ink hover:bg-butter-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-50";
const field = "min-h-9 rounded-md border border-hairline bg-canvas px-2 text-sm text-ink";

function describeError(error: unknown) {
  if (error instanceof DOMException && error.name === "NotAllowedError") {
    return "Capture permission was declined. Check your sharing, microphone, and camera permissions, or turn off any inputs you don’t need.";
  }
  return error instanceof Error ? error.message : "The browser could not complete this action.";
}

export function RecorderPanel({ incomingPayload, backdrop, onChangeBackdrop, webcam, onChangeWebcam, onTakeReady }: RecorderPanelProps) {
  const [state, setState] = useState<CaptureState>("idle");
  const [error, setError] = useState("");
  const [screenStream, setScreenStream] = useState<MediaStream>();
  const [webcamStream, setWebcamStream] = useState<MediaStream | null>(null);
  const [microphone, setMicrophone] = useState(true);
  const [systemAudio, setSystemAudio] = useState(false);
  const [captions, setCaptions] = useState(false);
  const [speechSupported, setSpeechSupported] = useState<boolean>();
  const [countdownEnabled, setCountdownEnabled] = useState(true);
  const [count, setCount] = useState(3);
  const [resolution, setResolution] = useState<CaptureResolution>("1080p");
  const [captured, setCaptured] = useState<CapturedSize>();

  const recorder = useRef<ReturnType<typeof createDualTrackRecorder> | null>(null);
  const activeImport = useRef<object | null>(null);
  const countdown = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const screenVideo = useRef<HTMLVideoElement>(null);
  const webcamVideo = useRef<HTMLVideoElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const wallpaperReader = useRef<FileReader | null>(null);
  const drag = useRef<{ id: number; dx: number; dy: number } | null>(null);
  const takeReady = useRef(onTakeReady);

  const idle = state === "idle";
  const isRecording = state === "recording" || state === "paused";
  const preset = SCREEN_BACKDROP_PRESETS.find(({ id }) => id === backdrop.presetId)
    ?? SCREEN_BACKDROP_PRESETS[0];
  const webcamHeight = webcam.sizePct / 100;
  const webcamWidth = webcamHeight * shapes[webcam.shape].ratio * 9 / 16;

  useEffect(() => { takeReady.current = onTakeReady; }, [onTakeReady]);
  useEffect(() => () => {
    clearTimeout(countdown.current);
    recorder.current?.dispose();
    recorder.current = null;
    activeImport.current = null;
    wallpaperReader.current?.abort();
  }, []);

  useEffect(() => {
    const element = screenVideo.current;
    if (element) element.srcObject = screenStream ?? null;
  }, [screenStream]);

  useEffect(() => {
    const element = webcamVideo.current;
    if (element) element.srcObject = webcamStream;
  }, [webcam.enabled, webcamStream]);

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    let image: HTMLImageElement | null = null;
    if (backdrop.mode === "image" && backdrop.imageUrl) {
      image = new Image();
      image.src = backdrop.imageUrl;
    }

    let frame: number | undefined;
    function draw(ctx: CanvasRenderingContext2D) {
      drawScreenStudioFrame(ctx, {
        width: ctx.canvas.width,
        height: ctx.canvas.height,
        screenVideo: screenVideo.current,
        webcamVideo: null,
        showWebcam: false,
        backdropMode: backdrop.mode,
        preset,
        customStart: backdrop.customStart,
        customEnd: backdrop.customEnd,
        bgImage: image,
        bgBlur: backdrop.blurPx,
        bgDim: backdrop.dimOpacity,
        padding: backdrop.padding,
        borderRadius: backdrop.borderRadius,
        shadowDepth: backdrop.shadowDepth,
        webcamCorner: "bottom-left",
        webcamShape: "circle",
        webcamSizePct: DEFAULT_WEBCAM_OVERLAY.sizePct,
        mirrorWebcam: false,
        accentRingColor: DEFAULT_WEBCAM_OVERLAY.ringColor,
      });
    }

    const tick = () => {
      draw(context);
      frame = requestAnimationFrame(tick);
    };
    if (screenStream) tick();
    else {
      draw(context);
      if (image) image.onload = () => draw(context);
    }
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      if (image) image.onload = null;
    };
  }, [backdrop, preset, screenStream]);

  function resetCapture() {
    clearTimeout(countdown.current);
    recorder.current?.dispose();
    recorder.current = null;
    setScreenStream(undefined);
    setWebcamStream(null);
    setCaptured(undefined);
    setState("idle");
  }

  async function shareScreen() {
    if (recorder.current || activeImport.current) return;
    setError("");
    setState("sharing");
    const session = createDualTrackRecorder({
      webcam: webcam.enabled,
      microphone,
      systemAudio,
      liveCaptions: captions,
      resolution,
      onShareEnded() {
        if (recorder.current !== session) return;
        resetCapture();
        setError("Screen sharing ended before recording started.");
      },
    });
    recorder.current = session;
    try {
      const streams = await session.prepare();
      if (recorder.current !== session) return;
      setScreenStream(streams.screenStream);
      setWebcamStream(streams.webcamStream);
      setCaptured(streams.captured);
      setState("ready");
    } catch (error) {
      if (recorder.current !== session) return;
      resetCapture();
      setError(describeError(error));
    }
  }

  function startRecording() {
    const session = recorder.current;
    if (!session) return;
    session.activateAudio();

    const record = async () => {
      if (recorder.current !== session) return;
      setState("recording");
      try {
        const take = await session.start();
        if (recorder.current !== session) {
          URL.revokeObjectURL(take.screenUrl);
          if (take.webcamUrl) URL.revokeObjectURL(take.webcamUrl);
          return;
        }
        resetCapture();
        takeReady.current(take);
      } catch (error) {
        if (recorder.current !== session) return;
        resetCapture();
        setError(describeError(error));
      }
    };

    if (!countdownEnabled) {
      void record();
      return;
    }
    setState("countdown");
    function tick(remaining: number) {
      setCount(remaining);
      countdown.current = setTimeout(() => {
        if (remaining === 1) void record();
        else tick(remaining - 1);
      }, 1000);
    }
    tick(3);
  }

  async function importFile(file?: File) {
    if (!file || recorder.current || activeImport.current) return;
    const job = {};
    activeImport.current = job;
    setError("");
    setState("importing");
    try {
      const take = await importVideoFileToTake(file);
      if (activeImport.current !== job) {
        URL.revokeObjectURL(take.screenUrl);
        return;
      }
      takeReady.current(take);
    } catch (error) {
      if (activeImport.current === job) setError(describeError(error));
    } finally {
      if (activeImport.current === job) {
        activeImport.current = null;
        setState("idle");
      }
    }
  }

  useIncomingPayload(incomingPayload, ({ kind, file }) => {
    if (kind === "video") return importFile(file);
  });

  function dropVideo(event: DragEvent) {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    void importFile(event.dataTransfer.files[0]);
  }

  function setWallpaper(file?: File) {
    if (!file) return;
    wallpaperReader.current?.abort();
    const reader = new FileReader();
    wallpaperReader.current = reader;
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onChangeBackdrop({ ...backdrop, mode: "image", imageUrl: reader.result });
      }
    };
    reader.onerror = () => setError("The wallpaper could not be read.");
    reader.readAsDataURL(file);
  }

  function updateWebcam(next: WebcamOverlayConfig) {
    const halfHeight = next.sizePct / 200;
    const halfWidth = halfHeight * shapes[next.shape].ratio * 9 / 16;
    onChangeWebcam({
      ...next,
      x: Math.max(halfWidth, Math.min(1 - halfWidth, next.x)),
      y: Math.max(halfHeight, Math.min(1 - halfHeight, next.y)),
    });
  }

  function beginDrag(event: PointerEvent<HTMLButtonElement>) {
    const bounds = stage.current?.getBoundingClientRect();
    if (!bounds || event.button !== 0 || drag.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      id: event.pointerId,
      dx: webcam.x - (event.clientX - bounds.left) / bounds.width,
      dy: webcam.y - (event.clientY - bounds.top) / bounds.height,
    };
  }

  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    const bounds = stage.current?.getBoundingClientRect();
    if (!bounds || drag.current?.id !== event.pointerId) return;
    updateWebcam({
      ...webcam,
      x: (event.clientX - bounds.left) / bounds.width + drag.current.dx,
      y: (event.clientY - bounds.top) / bounds.height + drag.current.dy,
    });
  }

  function moveWithKeys(event: KeyboardEvent<HTMLButtonElement>) {
    const offsets: Record<string, [number, number]> = {
      ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
    };
    const offset = offsets[event.key];
    if (!offset) return;
    event.preventDefault();
    const step = event.shiftKey ? 0.05 : 0.01;
    updateWebcam({ ...webcam, x: webcam.x + offset[0] * step, y: webcam.y + offset[1] * step });
  }

  return (
    <section
      aria-label="Video recorder"
      className="grid gap-4 text-ink lg:grid-cols-[minmax(0,1fr)_17rem]"
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = idle ? "copy" : "none";
      }}
      onDrop={dropVideo}
    >
      <div className="min-w-0 space-y-3">
        <video ref={screenVideo} autoPlay muted playsInline className="hidden" />
        <div ref={stage} className="relative aspect-video overflow-hidden rounded-xl border border-hairline bg-canvas">
          <canvas ref={canvas} width={1280} height={720} className="block h-full w-full" aria-label="Screen recording preview" />
          {webcam.enabled && (
            <button
              type="button"
              aria-label="Move webcam overlay with arrow keys or drag"
              onPointerDown={beginDrag}
              onPointerMove={moveDrag}
              onLostPointerCapture={() => { drag.current = null; }}
              onKeyDown={moveWithKeys}
              className="absolute grid -translate-x-1/2 -translate-y-1/2 touch-none cursor-grab place-items-center overflow-hidden border-solid bg-surface text-sage focus-visible:outline-2 focus-visible:outline-butter active:cursor-grabbing"
              style={{
                left: `${webcam.x * 100}%`,
                top: `${webcam.y * 100}%`,
                width: `${webcamWidth * 100}%`,
                height: `${webcamHeight * 100}%`,
                borderRadius: webcam.shape === "circle" ? "50%" : webcam.borderRadius,
                borderColor: webcam.ringColor,
                borderWidth: webcam.ringWidth,
                boxShadow: webcam.shadow ? "0 8px 20px rgb(0 0 0 / 45%)" : undefined,
              }}
            >
              <video
                ref={webcamVideo}
                autoPlay
                muted
                playsInline
                className={`pointer-events-none absolute inset-0 h-full w-full object-cover ${webcamStream ? "" : "invisible"}`}
                style={{ transform: webcam.mirror ? "scaleX(-1)" : undefined }}
              />
              {!webcamStream && <Camera aria-hidden="true" size={20} />}
            </button>
          )}
          {state === "countdown" && (
            <div aria-live="assertive" className="pointer-events-none absolute inset-0 grid place-items-center bg-black/35 text-6xl font-bold text-white">
              {count}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-hairline bg-surface p-3">
          {idle && (
            <>
              <button type="button" className={primary} onClick={() => void shareScreen()}>
                <Monitor aria-hidden="true" size={16} /> Share screen
              </button>
              <button type="button" className={button} onClick={() => fileInput.current?.click()}>
                <Upload aria-hidden="true" size={16} /> Import Existing Video
              </button>
            </>
          )}
          {state === "ready" && <button type="button" className={primary} onClick={startRecording}>Start recording</button>}
          {(state === "sharing" || state === "ready" || state === "countdown") && (
            <button type="button" className={button} onClick={resetCapture}>Cancel</button>
          )}
          {isRecording && (
            <>
              <button type="button" className={button} onClick={() => {
                if (state === "recording") {
                  recorder.current?.pause();
                  setState("paused");
                } else {
                  recorder.current?.resume();
                  setState("recording");
                }
              }}>{state === "recording" ? "Pause" : "Resume"}</button>
              <button type="button" className={primary} onClick={() => {
                setState("finishing");
                recorder.current?.stop();
              }}>Stop recording</button>
            </>
          )}
          <span role="status" className="text-xs text-sage">
            {state === "idle" && "Drop an MP4, WebM, or MOV here"}
            {state === "sharing" && "Waiting for capture permissions…"}
            {state === "recording" && "Recording"}
            {state === "paused" && "Paused"}
            {state === "finishing" && "Finishing recording…"}
            {state === "importing" && "Reading video…"}
          </span>
          {captured && (state === "ready" || state === "countdown" || isRecording) && (
            <span className="ml-auto rounded-full border border-hairline bg-canvas px-2 py-0.5 text-xs text-sage">
              {describeCapturedSize(captured, resolution)}
            </span>
          )}
        </div>
        {error && <p role="alert" className="rounded-lg border border-hairline bg-surface p-3 text-sm text-ink">{error}</p>}
        <input
          ref={fileInput}
          type="file"
          accept="video/*,.mp4,.webm,.mov"
          hidden
          onChange={(event) => {
            void importFile(event.currentTarget.files?.[0]);
            event.currentTarget.value = "";
          }}
        />
      </div>

      <div className="space-y-4 rounded-xl border border-hairline bg-surface p-4 text-sm">
        <fieldset className="grid gap-2" disabled={!idle}>
          <legend className="mb-2 font-semibold">Capture inputs</legend>
          <label className="grid gap-1">
            Resolution
            <select
              className={field}
              value={resolution}
              onChange={(event) => {
                const value = event.target.value;
                if (isCaptureResolution(value)) setResolution(value);
              }}
            >
              {Object.entries(resolutions).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={microphone} onChange={(event) => setMicrophone(event.target.checked)} /> Microphone
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={systemAudio} onChange={(event) => setSystemAudio(event.target.checked)} /> Shared screen audio
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={webcam.enabled} onChange={(event) => onChangeWebcam({ ...webcam, enabled: event.target.checked })} /> Webcam
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={microphone && captions} disabled={!microphone || speechSupported === false} onChange={(event) => {
              const supported = supportsLiveCaptions();
              setSpeechSupported(supported);
              setCaptions(supported && event.target.checked);
            }} /> Live mic captions
          </label>
          <p className="text-xs text-sage">
            {speechSupported === false ? "Live captions are unavailable in this browser." : "Live captions may use your browser’s speech service."}
          </p>
        </fieldset>

        <label className="flex items-center gap-2">
          <input type="checkbox" checked={countdownEnabled} disabled={!idle && state !== "ready"} onChange={(event) => setCountdownEnabled(event.target.checked)} /> 3-2-1 countdown
        </label>

        {webcam.enabled && (
          <fieldset className="grid gap-2 border-t border-hairline pt-2">
            <legend className="font-semibold">Webcam overlay</legend>
            <label className="grid gap-1">
              Shape
              <select className={field} value={webcam.shape} onChange={(event) => updateWebcam({ ...webcam, shape: event.target.value as WebcamShape })}>
                {Object.entries(shapes).map(([shape, { label }]) => <option key={shape} value={shape}>{label}</option>)}
              </select>
            </label>
            <label className="grid gap-1">
              <span>Size <span className="text-sage">{webcam.sizePct}%</span></span>
              <input type="range" min={12} max={42} value={webcam.sizePct} onChange={(event) => updateWebcam({ ...webcam, sizePct: event.target.valueAsNumber })} />
            </label>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={webcam.mirror} onChange={(event) => onChangeWebcam({ ...webcam, mirror: event.target.checked })} /> Mirror
              </label>
              <label className="flex items-center gap-2">
                Ring color <input className="h-7 w-8" type="color" value={webcam.ringColor} onChange={(event) => onChangeWebcam({ ...webcam, ringColor: event.target.value })} />
              </label>
            </div>
          </fieldset>
        )}

        <fieldset className="grid gap-2 border-t border-hairline pt-2">
          <legend className="font-semibold">Backdrop</legend>
          <label className="grid gap-1">
            Style
            <select
              className={field}
              value={backdrop.mode === "preset" ? preset.id : backdrop.mode}
              onChange={(event) => {
                const value = event.target.value;
                if (value === "image" || value === "custom-gradient") onChangeBackdrop({ ...backdrop, mode: value });
                else onChangeBackdrop({ ...backdrop, mode: "preset", presetId: value });
              }}
            >
              {SCREEN_BACKDROP_PRESETS.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
              <option value="custom-gradient">Custom gradient</option>
              <option value="image">Wallpaper</option>
            </select>
          </label>
          {backdrop.mode === "custom-gradient" && (
            <div className="flex flex-wrap gap-3">
              <label className="flex items-center gap-2">
                Start <input className="h-7 w-8" type="color" value={backdrop.customStart || DEFAULT_BACKDROP_CONFIG.customStart} onChange={(event) => onChangeBackdrop({ ...backdrop, customStart: event.target.value })} />
              </label>
              <label className="flex items-center gap-2">
                End <input className="h-7 w-8" type="color" value={backdrop.customEnd || DEFAULT_BACKDROP_CONFIG.customEnd} onChange={(event) => onChangeBackdrop({ ...backdrop, customEnd: event.target.value })} />
              </label>
            </div>
          )}
          {backdrop.mode === "image" && (
            <label className="grid gap-1">
              Upload wallpaper
              <input className="w-full text-xs file:mr-2 file:rounded-sm file:bg-canvas file:px-2 file:py-1" type="file" accept="image/*" onChange={(event) => setWallpaper(event.target.files?.[0])} />
            </label>
          )}
        </fieldset>
      </div>
    </section>
  );
}

export default RecorderPanel;
