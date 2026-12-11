"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Download, GripVertical, ImagePlus, Play, X } from "lucide-react";
import {
  bpmToSlideDuration,
  buildPhotoModeZip,
  CAPTION_LIMIT,
  CAPTION_STYLES,
  drawSlideshowImage,
  drawSlideshowSlide,
  getSlideFrame,
  isValidSlideCount,
  kenBurnsTransform,
  MAX_SLIDES,
  reorderSlides,
  SLIDE_HEIGHT,
  SLIDE_WIDTH,
  totalVideoDuration,
  type CaptionStyle,
  type SlideshowSlide,
} from "@/lib/tiktok-slideshow-maker";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import { getIncomingFiles } from "@/lib/universal-drop";
import type { IncomingPayload } from "@/types/workbench";

type Slide = SlideshowSlide & { id: number; name: string };
type Activity = "loading" | "preview" | "photo" | "video";

const panel = "space-y-3 rounded-xl border border-hairline bg-surface p-4";
const field = "mt-1.5 block min-h-9 w-full min-w-0 rounded-md border border-hairline bg-canvas px-2.5 text-sm text-ink";
const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-hairline px-3 text-xs font-semibold text-ink hover:bg-surface-hover disabled:opacity-50";
const primary = `${button} border-butter bg-butter text-butter-ink hover:bg-butter/85`;
const dragType = "application/x-creatorbench-slide";

function canvasContext(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable.");
  return ctx;
}

function preparePhoto(image: ImageBitmap | HTMLImageElement, zoom = 1) {
  const canvas = document.createElement("canvas");
  // Keep enough pixels for the largest Ken Burns zoom at 1080p.
  canvas.width = 1188;
  canvas.height = 2112;
  drawSlideshowImage(canvasContext(canvas), image, { zoom, focalX: 0.5, focalY: 0.5 });
  return canvas;
}

async function demoPhoto(path: string) {
  const image = new Image();
  image.src = path;
  await image.decode();
  return image;
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function webmType(withAudio: boolean) {
  if (typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream) return;
  const audioCodec = withAudio ? ",opus" : "";
  return [`video/webm;codecs=vp9${audioCodec}`, `video/webm;codecs=vp8${audioCodec}`, "video/webm"]
    .find((type) => MediaRecorder.isTypeSupported(type));
}

async function runTimeline(
  duration: number,
  getElapsed: () => number,
  frame: (elapsed: number) => void,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  if (document.hidden) throw new Error("Keep this tab visible while playing or recording.");
  let animation = 0;
  let cleanup = () => {};

  try {
    await new Promise<void>((resolve, reject) => {
      const abort = () => reject(signal.reason);
      const visibility = () => {
        if (document.hidden) reject(new Error("Playback stopped because the tab was hidden."));
      };
      signal.addEventListener("abort", abort, { once: true });
      document.addEventListener("visibilitychange", visibility);
      cleanup = () => {
        cancelAnimationFrame(animation);
        signal.removeEventListener("abort", abort);
        document.removeEventListener("visibilitychange", visibility);
      };

      const tick = () => {
        try {
          const elapsed = getElapsed();
          if (elapsed >= duration) {
            resolve();
            return;
          }
          frame(elapsed);
          animation = requestAnimationFrame(tick);
        } catch (error) {
          reject(error);
        }
      };
      tick();
    });
  } finally {
    cleanup();
  }
}

export function TiktokSlideshowMakerToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}) {
  const [slides, setSlides] = useState<readonly Slide[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [playingIndex, setPlayingIndex] = useState<number | null>(null);
  const [style, setStyle] = useState<CaptionStyle>("classic");
  const [mode, setMode] = useState<"photo" | "video">(incomingPayload?.kind === "audio" ? "video" : "photo");
  const [timing, setTiming] = useState<"bpm" | "seconds">("bpm");
  const [bpm, setBpm] = useState(120);
  const [beats, setBeats] = useState(4);
  const [seconds, setSeconds] = useState(2);
  const [motion, setMotion] = useState(true);
  const [width, setWidth] = useState(SLIDE_WIDTH);
  const [audio, setAudio] = useState<File | null>(null);
  const [activity, setActivity] = useState<Activity | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const nextId = useRef(0);
  const preview = useRef<HTMLCanvasElement>(null);
  const operation = useRef<AbortController | null>(null);
  const busy = activity !== null;
  const ready = isValidSlideCount(slides.length);
  const validTiming = timing === "bpm" ? bpm >= 30 && bpm <= 300 : seconds >= 0.25 && seconds <= 30;
  const slideSeconds = !validTiming ? 0 : timing === "bpm" ? bpmToSlideDuration(bpm, beats) : seconds;
  const duration = totalVideoDuration(slides.length, slideSeconds);
  const selected = slides.find(({ id }) => id === selectedId) ?? slides[0];

  useEffect(() => () => {
    const controller = operation.current;
    operation.current = null;
    controller?.abort();
  }, []);

  useEffect(() => {
    if (!preview.current || activity === "preview") return;
    const ctx = preview.current.getContext("2d");
    if (!ctx) return;
    if (selected) drawSlideshowSlide(ctx, selected, style);
    else ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }, [activity, selected, style]);

  async function run(kind: Activity, task: (signal: AbortSignal) => Promise<void>) {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setActivity(kind);
    setError("");
    setNotice("");
    try {
      await task(controller.signal);
    } catch (error) {
      if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "The slideshow operation failed.");
    } finally {
      if (operation.current === controller) {
        operation.current = null;
        setActivity(null);
        setPlayingIndex(null);
      }
    }
  }

  async function addPhotos(files: File[]) {
    if (!files.length) return;
    await run("loading", async (signal) => {
      const available = MAX_SLIDES - slides.length;
      const loaded: Slide[] = [];
      let failures = 0;
      for (const file of files.slice(0, available)) {
        try {
          const bitmap = await createImageBitmap(file);
          try {
            signal.throwIfAborted();
            loaded.push({ id: nextId.current++, name: file.name, image: preparePhoto(bitmap), caption: "" });
          } finally {
            bitmap.close();
          }
        } catch {
          signal.throwIfAborted();
          failures++;
        }
      }
      signal.throwIfAborted();
      setSlides((current) => [...current, ...loaded]);
      if (loaded.length && !selected) setSelectedId(loaded[0].id);
      if (failures) setError(`Could not open ${failures} of the selected images.`);
      if (files.length > available) setNotice(`Only the first ${available} selected photos fit in this deck.`);
    });
  }

  useIncomingPayload(incomingPayload, (payload) => {
    if (payload.kind === "image") void addPhotos(getIncomingFiles(payload));
    if (payload.kind === "audio" && payload.file) setAudio(payload.file);
  });

  async function loadDemo() {
    await run("loading", async (signal) => {
      const [before, after] = await Promise.all([
        demoPhoto("/before-after/before.jpg"),
        demoPhoto("/before-after/after.jpg"),
      ]);
      signal.throwIfAborted();
      const demo = [
        { name: "Alpine original", image: preparePhoto(before), caption: "An alpine edit in three frames" },
        { name: "Alpine color grade", image: preparePhoto(after), caption: "Warm up the light" },
        { name: "Alpine detail", image: preparePhoto(after, 1.5), caption: "Get closer to the details" },
      ].map((slide) => ({ ...slide, id: nextId.current++ }));
      setSlides(demo);
      setSelectedId(demo[0].id);
    });
  }

  function moveSlide(id: number, to: number) {
    setSlides((current) => reorderSlides(current, current.findIndex((slide) => slide.id === id), to));
  }

  async function exportPhotos() {
    if (!ready) return;
    await run("photo", async (signal) => {
      const blob = await buildPhotoModeZip(slides, style, signal);
      signal.throwIfAborted();
      download(blob, "tiktok-photo-carousel.zip");
      setNotice(`Downloaded ${slides.length} PNG slides.`);
      onRunComplete?.();
    });
  }

  async function playVideo(record: boolean) {
    if (!ready || !validTiming) return;
    await run(record ? "video" : "preview", async (signal) => {
      const mimeType = record ? webmType(Boolean(audio)) : undefined;
      if (record && !mimeType) throw new Error("This browser cannot record WebM video.");
      if (!preview.current || document.hidden) throw new Error("Keep this tab visible while playing or recording.");

      const canvas = record ? document.createElement("canvas") : preview.current;
      if (record) {
        canvas.width = width;
        canvas.height = width === SLIDE_WIDTH ? SLIDE_HEIGHT : 1280;
      }
      const ctx = canvasContext(canvas);
      let lastIndex = -1;
      const renderFrame = (elapsed: number) => {
        const { index, progress } = getSlideFrame(elapsed, slideSeconds, slides.length);
        if (record || motion || index !== lastIndex) {
          drawSlideshowSlide(ctx, slides[index], style, motion ? kenBurnsTransform(progress, index) : undefined);
        }
        if (index !== lastIndex) {
          setPlayingIndex(index);
          lastIndex = index;
        }
      };

      const audioContext = audio ? new AudioContext() : undefined;
      let stream: MediaStream | undefined;
      let recorder: MediaRecorder | undefined;
      const timeline = new AbortController();
      try {
        let source: AudioBufferSourceNode | undefined;
        if (audio && audioContext) {
          const [buffer] = await Promise.all([
            audio.arrayBuffer().then((bytes) => audioContext.decodeAudioData(bytes))
              .catch(() => { throw new Error("This browser could not decode the selected audio file."); }),
            audioContext.resume(),
          ]);
          signal.throwIfAborted();
          source = audioContext.createBufferSource();
          source.buffer = buffer;
          if (record) {
            const destination = audioContext.createMediaStreamDestination();
            source.connect(destination);
            stream = destination.stream;
          } else {
            source.connect(audioContext.destination);
          }
        }

        renderFrame(0);
        const playbackSignal = AbortSignal.any([signal, timeline.signal]);
        const play = () => {
          const startedAt = performance.now();
          const audioStart = audioContext?.currentTime ?? 0;
          source?.start(audioStart);
          const elapsed = () => audioContext ? audioContext.currentTime - audioStart : (performance.now() - startedAt) / 1000;
          return runTimeline(duration, elapsed, renderFrame, playbackSignal);
        };

        if (!record) {
          await play();
          return;
        }

        stream ??= new MediaStream();
        canvas.captureStream(30).getVideoTracks().forEach((track) => stream?.addTrack(track));
        recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: width === SLIDE_WIDTH ? 8_000_000 : 4_000_000 });
        const activeRecorder = recorder;
        const recording = new Promise<Blob>((resolve, reject) => {
          const chunks: Blob[] = [];
          activeRecorder.ondataavailable = ({ data }) => {
            if (data.size) chunks.push(data);
          };
          activeRecorder.onerror = () => {
            const failure = new Error("The browser could not record the slideshow.");
            reject(failure);
            timeline.abort(failure);
          };
          activeRecorder.onstop = () => {
            if (chunks.length) resolve(new Blob(chunks, { type: "video/webm" }));
            else reject(new Error("The browser returned an empty video."));
          };
        });
        const playback = async () => {
          activeRecorder.start();
          await play();
          if (activeRecorder.state !== "inactive") activeRecorder.stop();
        };

        const [blob] = await Promise.all([recording, playback()]);
        signal.throwIfAborted();
        download(blob, "tiktok-slideshow.webm");
        setNotice("Downloaded the WebM slideshow.");
        onRunComplete?.();
      } finally {
        timeline.abort();
        if (recorder && recorder.state !== "inactive") recorder.stop();
        stream?.getTracks().forEach((track) => track.stop());
        await audioContext?.close();
      }
    });
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
      <section aria-label="Slideshow preview" className={panel}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">Preview</h2>
          <span className="text-xs text-ink-muted">
            {activity === "preview" && playingIndex !== null ? `Slide ${playingIndex + 1} of ${slides.length}` : "9:16 portrait"}
          </span>
        </div>
        <div className="relative mx-auto aspect-[9/16] w-full max-w-64 overflow-hidden rounded-lg border border-hairline bg-canvas">
          <canvas ref={preview} width={360} height={640} className="block h-full w-full"
            aria-label="Slideshow preview" />
          {!selected && <p className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-ink-muted">Add photos or load the demo deck.</p>}
        </div>
        {mode === "video" && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
            <span>{validTiming && slides.length > 0 ? `${duration.toFixed(2)} s total` : "Slideshow timing"}</span>
            {activity === "preview" ? (
              <button type="button" className={button} onClick={() => operation.current?.abort()}>Stop preview</button>
            ) : (
              <button type="button" className={button} disabled={busy || !ready || !validTiming}
                onClick={() => void playVideo(false)}>
                <Play size={15} aria-hidden="true" /> Play preview
              </button>
            )}
          </div>
        )}
      </section>

      <div className="min-w-0 space-y-4">
        <fieldset disabled={busy} className={panel}>
          <legend className="sr-only">Slide deck</legend>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">Slides <span className="ml-1 text-xs font-normal text-ink-muted">{slides.length} / {MAX_SLIDES}</span></h2>
            <button type="button" className={button} onClick={() => void loadDemo()} disabled={slides.length > 0}>
              Load demo deck
            </button>
          </div>
          <label className="relative flex min-h-12 items-center justify-center gap-2 rounded-lg border border-dashed border-hairline-strong bg-canvas p-2 text-center text-xs font-semibold text-ink focus-within:border-butter">
            <ImagePlus size={16} className="text-sage" aria-hidden="true" />
            {slides.length === MAX_SLIDES ? "Deck is full" : "Choose photos"}
            <input type="file" accept="image/*" multiple className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
              disabled={slides.length === MAX_SLIDES}
              onChange={(event) => {
                const files = Array.from(event.currentTarget.files ?? []);
                event.currentTarget.value = "";
                void addPhotos(files);
              }} />
          </label>
          {slides.length > 0 && (
            <ol aria-label="Slide order" className="max-h-64 space-y-1 overflow-y-auto">
              {slides.map((slide, index) => (
                <li key={slide.id} className={`flex min-w-0 items-center gap-1 rounded-md border p-1 ${slide.id === selected?.id ? "border-butter bg-butter/10" : "border-hairline bg-canvas"}`}
                  onDragOver={(event) => {
                    if (!busy && event.dataTransfer.types.includes(dragType)) {
                      event.preventDefault();
                      event.dataTransfer.dropEffect = "move";
                    }
                  }}
                  onDrop={(event) => {
                    const source = event.dataTransfer.getData(dragType);
                    if (!busy && source) {
                      event.preventDefault();
                      moveSlide(Number(source), index);
                    }
                  }}>
                  <span draggable={!busy} className="cursor-grab p-1 text-ink-muted" aria-hidden="true"
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = "move";
                      event.dataTransfer.setData(dragType, String(slide.id));
                    }}>
                    <GripVertical size={15} />
                  </span>
                  <button type="button" className="min-w-0 flex-1 truncate px-1 py-2 text-left text-xs text-ink"
                    aria-pressed={slide.id === selected?.id} onClick={() => setSelectedId(slide.id)} title={slide.name}>
                    {index + 1}. {slide.name}
                  </button>
                  <button type="button" className={`${button} px-2`} aria-label={`Move slide ${index + 1} up`}
                    disabled={index === 0} onClick={() => moveSlide(slide.id, index - 1)}><ArrowUp size={14} /></button>
                  <button type="button" className={`${button} px-2`} aria-label={`Move slide ${index + 1} down`}
                    disabled={index === slides.length - 1} onClick={() => moveSlide(slide.id, index + 1)}><ArrowDown size={14} /></button>
                  <button type="button" className={`${button} px-2`} aria-label={`Remove slide ${index + 1}`}
                    onClick={() => setSlides((current) => current.filter(({ id }) => id !== slide.id))}><X size={14} /></button>
                </li>
              ))}
            </ol>
          )}
          {selected && (
            <label className="block text-xs text-ink-muted">
              Caption for slide {slides.indexOf(selected) + 1}
              <input className={field} value={selected.caption} maxLength={CAPTION_LIMIT} placeholder="Optional caption"
                onChange={(event) => {
                  const caption = event.currentTarget.value;
                  setSlides((current) => current.map((slide) => slide.id === selected.id ? { ...slide, caption } : slide));
                }} />
            </label>
          )}
          <label className="block text-xs text-ink-muted">
            Caption style
            <select className={field} value={style} onChange={(event) => setStyle(event.target.value as CaptionStyle)}>
              {Object.entries(CAPTION_STYLES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </fieldset>

        <section aria-label="Export settings" className={panel}>
          <fieldset className="space-y-3" disabled={busy}>
            <legend className="sr-only">Export settings</legend>
            <div className="grid grid-cols-2 gap-2">
              {(["photo", "video"] as const).map((value) => (
                <button key={value} type="button" className={`${button} ${mode === value ? "border-butter bg-butter/10" : "bg-canvas"}`}
                  aria-pressed={mode === value} onClick={() => setMode(value)}>
                  {value === "photo" ? "Photo Mode" : "Beat-Synced Video"}
                </button>
              ))}
            </div>
            {mode === "video" ? (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs text-ink-muted">
                    Timing
                    <select className={field} value={timing} onChange={(event) => setTiming(event.target.value as typeof timing)}>
                      <option value="bpm">Beats per minute</option>
                      <option value="seconds">Seconds per slide</option>
                    </select>
                  </label>
                  {timing === "bpm" ? (
                    <label className="text-xs text-ink-muted">
                      BPM (30–300)
                      <input className={field} type="number" min={30} max={300} step="any" value={Number.isNaN(bpm) ? "" : bpm}
                        onChange={(event) => setBpm(event.target.valueAsNumber)} />
                    </label>
                  ) : (
                    <label className="text-xs text-ink-muted">
                      Seconds (0.25–30)
                      <input className={field} type="number" min={0.25} max={30} step="any" value={Number.isNaN(seconds) ? "" : seconds}
                        onChange={(event) => setSeconds(event.target.valueAsNumber)} />
                    </label>
                  )}
                  {timing === "bpm" && (
                    <label className="text-xs text-ink-muted">
                      Beats per slide
                      <select className={field} value={beats} onChange={(event) => setBeats(Number(event.target.value))}>
                        {[1, 2, 4, 8].map((count) => <option key={count} value={count}>{count}</option>)}
                      </select>
                    </label>
                  )}
                  <label className="text-xs text-ink-muted">
                    Video resolution
                    <select className={field} value={width} onChange={(event) => setWidth(Number(event.target.value))}>
                      <option value={SLIDE_WIDTH}>1080 × 1920</option>
                      <option value={720}>720 × 1280</option>
                    </select>
                  </label>
                </div>
                <label className="flex items-center gap-2 text-xs text-ink">
                  <input type="checkbox" className="accent-butter" checked={motion} onChange={(event) => setMotion(event.target.checked)} />
                  Ken Burns pan and zoom
                </label>
                <label className="block text-xs text-ink-muted">
                  Local audio (optional)
                  <input className={`${field} py-1.5`} type="file" accept="audio/*"
                    onChange={(event) => {
                      const file = event.currentTarget.files?.[0];
                      event.currentTarget.value = "";
                      if (file) setAudio(file);
                    }} />
                </label>
                {audio && (
                  <div className="flex items-center gap-2 text-xs text-ink">
                    <span className="min-w-0 truncate" title={audio.name}>{audio.name}</span>
                    <button type="button" className={button} onClick={() => setAudio(null)}>Remove audio</button>
                  </div>
                )}
                {validTiming && <p className="text-xs text-ink-muted">{slideSeconds.toFixed(2)} s per slide. Audio starts at the first slide.</p>}
              </>
            ) : (
              <p className="text-xs text-ink-muted">Numbered 1080 × 1920 PNGs in a ZIP file.</p>
            )}
            <button type="button" className={`${primary} w-full`}
              disabled={!ready || (mode === "video" && !validTiming)}
              onClick={() => mode === "photo" ? void exportPhotos() : void playVideo(true)}>
              <Download size={15} aria-hidden="true" />
              {mode === "photo" ? "Download Photo Mode ZIP" : "Export WebM"}
            </button>
          </fieldset>
          {(!ready || (activity && activity !== "preview") || notice) && (
            <p role="status" className="text-xs text-ink-muted">
              {activity === "loading" ? "Opening photos…" : activity === "photo" ? "Building the carousel ZIP…"
                : activity === "video"
                  ? `Recording slide ${(playingIndex ?? 0) + 1} of ${slides.length}. Keep this tab visible.`
                  : notice || "Add at least 3 photos to export."}
            </p>
          )}
          {activity === "video" && <button type="button" className={button} onClick={() => operation.current?.abort()}>Cancel export</button>}
          {error && <p role="alert" className="text-sm text-red-500 dark:text-red-400">{error}</p>}
        </section>
      </div>
    </div>
  );
}
