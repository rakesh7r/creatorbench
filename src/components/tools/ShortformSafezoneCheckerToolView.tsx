"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Download, Film, Pause, Play, ShieldCheck, Upload } from "lucide-react";
import {
  FRAME_HEIGHT, FRAME_WIDTH, MODE_LABELS, checkSafeZoneOverlap, fitFrame,
  getSafeZone, previewToFrame, renderSafezoneOverlay, type Rect, type SafezoneMode,
} from "@/lib/shortform-safezone-checker";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import { detectUniversalDropKind } from "@/lib/universal-drop";
import type { IncomingPayload } from "@/types/workbench";

const panel = "min-w-0 rounded-2xl border border-hairline bg-surface p-4 sm:p-5";
const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-hairline-strong px-3 py-2 text-xs font-semibold hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";
const primary = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg bg-butter px-3 py-2 text-xs font-semibold text-butter-ink hover:bg-butter-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";

function drawDemo(ctx: CanvasRenderingContext2D) {
  const gradient = ctx.createLinearGradient(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
  gradient.addColorStop(0, "#244c54"); gradient.addColorStop(1, "#101b31");
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
  ctx.fillStyle = "#dab894";
  ctx.beginPath(); ctx.ellipse(540, 690, 170, 205, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#6c9385";
  ctx.beginPath(); ctx.ellipse(540, 1260, 330, 370, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.textAlign = "center";
  ctx.font = "bold 64px sans-serif"; ctx.fillText("MAKE ROOM", 520, 360);
  ctx.font = "38px sans-serif"; ctx.fillText("for your story", 520, 422);
  ctx.fillStyle = "#fde68a"; ctx.fillRect(120, 1360, 700, 100);
  ctx.fillStyle = "#27231b"; ctx.font = "bold 34px sans-serif";
  ctx.fillText("Does this callout survive all 3 apps?", 470, 1423, 660);
  ctx.fillStyle = "#fff"; ctx.font = "30px sans-serif";
  ctx.fillText("DEMO FRAME · CreatorBench", 540, 1850);
  ctx.textAlign = "left";
}

function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(2).padStart(5, "0")}`;
}

export function ShortformSafezoneCheckerToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}) {
  const [source, setSource] = useState<{ url: string; name: string; kind: "image" | "video" } | null>(null);
  const [mode, setMode] = useState<SafezoneMode>("universal");
  const [opacity, setOpacity] = useState(0.8);
  const [dangerOpacity, setDangerOpacity] = useState(0.22);
  const [ready, setReady] = useState(true);
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [seeking, setSeeking] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [status, setStatus] = useState("");
  const [selection, setSelection] = useState<Rect | null>(null);
  const pickerRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const demoRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const safe = getSafeZone(mode);
  const overlap = selection ? checkSafeZoneOverlap(selection, mode) : null;

  useEffect(() => () => { if (source) URL.revokeObjectURL(source.url); }, [source]);

  useEffect(() => {
    const canvas = overlayRef.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx || !canvas) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    renderSafezoneOverlay(ctx, mode, { opacity, dangerOpacity });
    if (selection) {
      ctx.strokeStyle = checkSafeZoneOverlap(selection, mode).isSafe ? "#86efac" : "#fca5a5";
      ctx.lineWidth = 6;
      ctx.strokeRect(selection.x, selection.y, selection.width, selection.height);
    }
  }, [mode, opacity, dangerOpacity, selection]);

  useEffect(() => {
    if (!source) {
      const ctx = demoRef.current?.getContext("2d");
      if (ctx) drawDemo(ctx);
    }
  }, [source]);

  function loadFile(file: File) {
    const kind = detectUniversalDropKind(file);
    if (kind !== "video" && kind !== "image") {
      setStatus("Choose an MP4, WebM, MOV, PNG, JPG, or WebP file.");
      return;
    }
    videoRef.current?.pause();
    setReady(false); setTime(0); setDuration(0); setPlaying(false); setSeeking(false); setSelection(null);
    setStatus("Loading local media…");
    setSource({ url: URL.createObjectURL(file), name: file.name, kind });
  }

  useIncomingPayload(incomingPayload, ({ kind, file }) => {
    if ((kind === "video" || kind === "image") && file) loadFile(file);
  });

  function mediaReady(width: number, height: number) {
    if (!width || !height) return;
    setReady(true);
    setStatus(Math.abs(width / height - 9 / 16) > 0.01
      ? `Loaded ${width} × ${height}. Fitted with black bars into 9:16; no cropping.`
      : `Loaded ${width} × ${height}. All processing stays on this device.`);
  }

  function mediaError() {
    setReady(false); setPlaying(false);
    setStatus("This file could not be decoded. MOV support depends on the browser and codec. Try H.264 MP4, WebM, or a still image.");
  }

  function seek(next: number) {
    const video = videoRef.current;
    if (!video || !duration) return;
    const target = Math.max(0, Math.min(next, duration));
    if (Math.abs(video.currentTime - target) < 0.001) return;
    setSeeking(true); video.currentTime = target; setTime(target);
  }

  function point(event: PointerEvent<HTMLCanvasElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return previewToFrame(event.clientX - bounds.left, event.clientY - bounds.top, bounds.width, bounds.height);
  }

  async function exportAudit() {
    if (!ready || seeking || exporting) return;
    videoRef.current?.pause();
    setExporting(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = FRAME_WIDTH; canvas.height = FRAME_HEIGHT;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas is unavailable in this browser.");
      ctx.fillStyle = "#000"; ctx.fillRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
      if (!source) drawDemo(ctx);
      else {
        const media = source.kind === "video" ? videoRef.current : imageRef.current;
        if (!media) throw new Error("Load a media frame first.");
        const width = media instanceof HTMLVideoElement ? media.videoWidth : media.naturalWidth;
        const height = media instanceof HTMLVideoElement ? media.videoHeight : media.naturalHeight;
        const fit = fitFrame(width, height);
        ctx.drawImage(media, fit.x, fit.y, fit.width, fit.height);
      }
      renderSafezoneOverlay(ctx, mode, { opacity, dangerOpacity });
      if (selection) {
        ctx.strokeStyle = overlap?.isSafe ? "#86efac" : "#fca5a5"; ctx.lineWidth = 6;
        ctx.strokeRect(selection.x, selection.y, selection.width, selection.height);
      }
      ctx.fillStyle = "rgba(0,0,0,.85)"; ctx.fillRect(0, 0, FRAME_WIDTH, 48);
      ctx.fillStyle = "#fff"; ctx.font = "24px sans-serif";
      ctx.fillText(`CreatorBench audit · ${MODE_LABELS[mode]} · ${source?.kind === "video" ? clock(videoRef.current?.currentTime ?? time) : "Still frame"} · guide preset`, 24, 33, 1030);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error("PNG encoding failed.")), "image/png"));
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url; anchor.download = `safe-zone-audit-${mode}-${time.toFixed(2)}s.png`; anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus("Downloaded annotated 1080 × 1920 Safe-Zone Audit PNG.");
      onRunComplete?.();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not export this frame.");
    } finally { setExporting(false); }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 text-ink sm:px-6 lg:px-8">
      <header className="flex items-start gap-3">
        <div className="rounded-xl border border-hairline bg-surface p-2.5 text-butter"><ShieldCheck size={22} aria-hidden="true" /></div>
        <div>
          <h1 className="tracking-display text-xl font-semibold sm:text-2xl">Short-Form Safe-Zone Checker</h1>
          <p className="mt-1 text-sm text-ink-muted">Check faces, captions, and callouts across TikTok, Reels, and Shorts. Zero uploads.</p>
        </div>
      </header>
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_1fr]">
        <section className={panel} aria-label="Frame preview" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const file = event.dataTransfer.files[0]; if (file) loadFile(file); }}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">9:16 preview</h2>
            <button className={button} onClick={() => pickerRef.current?.click()}><Upload size={14} aria-hidden="true" />Open media</button>
          </div>
          <input ref={pickerRef} type="file" hidden aria-label="Open local video or image" accept="video/mp4,video/webm,video/quicktime,image/png,image/jpeg,image/webp,.mp4,.webm,.mov,.png,.jpg,.jpeg,.webp" onChange={(event) => { const file = event.target.files?.[0]; if (file) loadFile(file); event.target.value = ""; }} />
          <div className="relative mx-auto aspect-[9/16] w-full max-w-[360px] overflow-hidden rounded-xl border border-hairline bg-black">
            {!source && <canvas ref={demoRef} width={FRAME_WIDTH} height={FRAME_HEIGHT} className="absolute inset-0 h-full w-full" aria-label="Demo portrait with headline and lower callout" />}
            {source?.kind === "image" && <Image key={source.url} ref={imageRef} src={source.url} alt={source.name} fill unoptimized className="object-contain" onLoad={(event) => mediaReady(event.currentTarget.naturalWidth, event.currentTarget.naturalHeight)} onError={mediaError} />}
            {source?.kind === "video" && <video key={source.url} ref={videoRef} src={source.url} className="absolute inset-0 h-full w-full object-contain" playsInline muted preload="auto" aria-label={source.name}
              onLoadedData={(event) => mediaReady(event.currentTarget.videoWidth, event.currentTarget.videoHeight)}
              onDurationChange={(event) => { const value = event.currentTarget.duration; setDuration(Number.isFinite(value) ? value : 0); }}
              onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
              onSeeking={() => setSeeking(true)} onSeeked={() => setSeeking(false)} onError={mediaError} />}
            <canvas ref={overlayRef} width={FRAME_WIDTH} height={FRAME_HEIGHT} className="absolute inset-0 h-full w-full touch-none cursor-crosshair" aria-label={`${MODE_LABELS[mode]} UI guides. Drag to check a content rectangle.`}
              onPointerDown={(event) => { if (!event.isPrimary) return; dragStart.current = point(event); event.currentTarget.setPointerCapture(event.pointerId); setSelection(null); }}
              onPointerMove={(event) => { const start = dragStart.current; if (!start) return; const end = point(event); setSelection({ x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), width: Math.abs(end.x - start.x), height: Math.abs(end.y - start.y) }); }}
              onPointerUp={() => { dragStart.current = null; }} onPointerCancel={() => { dragStart.current = null; }} />
          </div>
          <p className="mt-3 truncate text-xs text-ink-muted" title={source?.name}>{source?.name ?? "Built-in demo frame"}</p>
          <p className="mt-1 text-xs text-ink-muted">Drop a video or image here. Best with 9:16; other sizes fit without cropping.</p>
          {source?.kind === "video" && <div className="mt-4 space-y-3">
            <label className="block text-xs font-medium">Playback scrubber · {clock(time)} / {clock(duration)}
              <input type="range" className="mt-2 w-full accent-butter" min={0} max={duration || 1} step={0.01} value={time} disabled={!ready || !duration} onChange={(event) => seek(Number(event.target.value))} />
            </label>
            <div className="flex flex-wrap gap-2">
              <button className={button} disabled={!ready || !duration} onClick={() => { const video = videoRef.current; if (!video) return; if (video.paused) void video.play().catch(() => setStatus("Playback failed. Try a different codec.")); else video.pause(); }}>{playing ? <Pause size={14} /> : <Play size={14} />}{playing ? "Pause" : "Play"}</button>
              <button className={button} disabled={!ready || !duration} onClick={() => seek(time - 0.1)}>−0.1s</button>
              <button className={button} disabled={!ready || !duration} onClick={() => seek(time + 0.1)}>+0.1s</button>
            </div>
          </div>}
        </section>
        <section className={`${panel} space-y-5`} aria-label="Audit controls">
          <div>
            <h2 className="font-semibold">Platform overlay</h2>
            <div className="mt-3 grid grid-cols-2 gap-2">{(Object.keys(MODE_LABELS) as SafezoneMode[]).map((value) => <button key={value} className={mode === value ? primary : button} aria-pressed={mode === value} onClick={() => setMode(value)}>{MODE_LABELS[value]}</button>)}</div>
          </div>
          <label className="block text-sm font-medium">UI overlay opacity · {Math.round(opacity * 100)}%
            <input className="mt-2 block w-full accent-butter" type="range" min={0} max={1} step={0.01} value={opacity} onChange={(event) => setOpacity(Number(event.target.value))} />
          </label>
          <label className="block text-sm font-medium">Danger-zone tint · {Math.round(dangerOpacity * 100)}%
            <input className="mt-2 block w-full accent-butter" type="range" min={0} max={0.8} step={0.01} value={dangerOpacity} onChange={(event) => setDangerOpacity(Number(event.target.value))} />
          </label>
          <div className="space-y-2 rounded-xl border border-hairline bg-canvas p-4 text-sm">
            <p className="font-semibold">Keep key content inside the green guide</p>
            <p className="font-mono text-xs text-ink-muted">1080 × 1920 · x {safe.x}–{safe.x + safe.width} · y {safe.y}–{safe.y + safe.height}</p>
            <p className="text-ink-muted">{mode === "universal" ? "Intersection of all three platform presets. Colored outlines show each platform; UI chrome is layered together." : "Red areas reserve space for app navigation, engagement buttons, and caption/audio controls."}</p>
            <p className="text-xs text-ink-muted">Planning guides, not guaranteed clearance. Device layouts, ads, and expanded captions can change the visible area. Verify in-app before publishing.</p>
          </div>
          <div className="space-y-2 text-sm">
            <p>Drag over text or a face in the preview to check its rectangle.</p>
            <p role="status" className="text-ink-muted">{overlap ? overlap.isSafe ? "Selected area is fully inside the guide." : `${Math.round(overlap.obscuredFraction * 100)}% of the selected area is outside the guide.` : "No area selected. Keyboard users can inspect the exact bounds above."}</p>
            {selection && <button className={button} onClick={() => setSelection(null)}>Clear selection</button>}
          </div>
          <div className="flex flex-wrap gap-2">
            <button className={primary} disabled={!ready || seeking || exporting} onClick={() => void exportAudit()}><Download size={14} aria-hidden="true" />{exporting ? "Exporting…" : "Export Safe-Zone Audit PNG"}</button>
            <button className={button} onClick={() => { videoRef.current?.pause(); setSource(null); setReady(true); setDuration(0); setTime(0); setPlaying(false); setSeeking(false); setSelection(null); setStatus("Demo frame loaded."); }}><Film size={14} aria-hidden="true" />Use demo frame</button>
          </div>
          <p role="status" className="text-sm text-ink-muted">{status}</p>
        </section>
      </div>
    </div>
  );
}
