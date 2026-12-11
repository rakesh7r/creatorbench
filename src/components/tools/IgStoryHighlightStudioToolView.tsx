"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Download, Heart, Send, Upload } from "lucide-react";
import { createStoredZip } from "@/lib/batch-image";
import {
  STORY_WIDTH, STORY_HEIGHT, STORY_ZONES, HIGHLIGHT_PRESETS, HIGHLIGHT_PALETTES,
  DEFAULT_HIGHLIGHT_THEME, containsRect, stickerRect, storyImageRect,
  createHighlightPack, createHighlightZip, highlightCoverSvg, highlightFilenames,
  type HighlightCover, type HighlightTheme, type HighlightStyle, type HighlightSymbol,
} from "@/lib/ig-story-highlight-studio";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

const panel = "min-w-0 rounded-2xl border border-hairline bg-surface p-4 sm:p-5";
const field = "mt-1.5 w-full rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-butter";
const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-hairline-strong px-3 py-2 text-xs font-semibold text-ink hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";
const primary = `${button} border-butter bg-butter text-butter-ink hover:bg-butter-hover`;

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new window.Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not decode this image. Try a PNG, JPEG or WebP."));
    image.src = url;
  });
}

function png(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("PNG export failed.")), "image/png"));
}

async function renderSvg(svg: string): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const image = await loadImage(url);
    const canvas = document.createElement("canvas");
    canvas.width = STORY_WIDTH;
    canvas.height = STORY_HEIGHT;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is unavailable in this browser.");
    ctx.drawImage(image, 0, 0);
    return await png(canvas);
  } finally { URL.revokeObjectURL(url); }
}

function CoverImage({ cover, theme, cropped = false }: { cover: HighlightCover; theme: HighlightTheme; cropped?: boolean }) {
  // Inline, local SVG artwork needs no image optimization service.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(highlightCoverSvg(cover, theme, cropped))}`}
    alt={`${cover.label} ${cropped ? "circular crop" : "1080 by 1920 cover"}`} className="h-full w-full object-contain" />;
}

interface StoryOptions { chrome: boolean; danger: boolean; sticker: boolean; x: number; y: number; kind: "link" | "poll"; username: string }

function drawStory(canvas: HTMLCanvasElement, image: HTMLImageElement | null, options: StoryOptions, framed = false, annotated = true) {
  canvas.width = STORY_WIDTH;
  canvas.height = STORY_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable in this browser.");
  ctx.fillStyle = "#25242b";
  ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
  if (image) {
    const rect = storyImageRect(image.naturalWidth, image.naturalHeight, framed);
    ctx.drawImage(image, rect.x, rect.y, rect.width, rect.height);
  } else {
    ctx.fillStyle = "#f3eadb";
    ctx.textAlign = "center";
    ctx.font = "bold 68px Arial";
    ctx.fillText("Your next story", 540, 800);
    ctx.font = "36px Arial";
    ctx.fillText("Drop a graphic to check the fit", 540, 870);
  }
  if (!annotated) return;
  const box = stickerRect(options.x, options.y);
  if (options.danger) {
    ctx.fillStyle = "rgba(240,65,85,.28)";
    for (const zone of [STORY_ZONES.top, STORY_ZONES.bottom, STORY_ZONES.left, STORY_ZONES.right]) ctx.fillRect(zone.x, zone.y, zone.width, zone.height);
    ctx.strokeStyle = "#b6edbd";
    ctx.lineWidth = 4;
    ctx.setLineDash([16, 12]);
    const safe = STORY_ZONES.safe;
    ctx.strokeRect(safe.x, safe.y, safe.width, safe.height);
    const recommended = STORY_ZONES.sticker;
    ctx.strokeRect(recommended.x, recommended.y, recommended.width, recommended.height);
    ctx.setLineDash([]);
    ctx.font = "28px Arial";
    ctx.textAlign = "left";
    ctx.fillStyle = "#b6edbd";
    ctx.fillText("LINK / POLL RECOMMENDED", recommended.x + 12, recommended.y + 40);
    ctx.fillText("SAFE CONTENT · 960 × 1350", safe.x + 12, safe.y + 45);
  }
  if (options.chrome) {
    const gradient = ctx.createLinearGradient(0, 0, 0, 250);
    gradient.addColorStop(0, "rgba(0,0,0,.65)"); gradient.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, 1080, 250);
    ctx.fillStyle = "rgba(255,255,255,.5)";
    for (let n = 0; n < 4; n++) ctx.fillRect(30 + n * 258, 35, 245, 7);
    ctx.fillStyle = "white"; ctx.fillRect(30, 35, 245, 7);
    ctx.beginPath(); ctx.arc(78, 110, 35, 0, Math.PI * 2); ctx.fill();
    ctx.font = "bold 34px Arial"; ctx.textAlign = "left";
    ctx.fillText(options.username || "your.studio", 138, 120);
    ctx.font = "30px Arial"; ctx.fillText("2h", 760, 120); ctx.fillText("···  ×", 900, 120);
    ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(0, 1715, 1080, 205);
    ctx.strokeStyle = "white"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(40, 1770, 760, 100, 50); ctx.stroke();
    ctx.font = "32px Arial"; ctx.fillStyle = "white"; ctx.fillText("Send message", 75, 1833);
    ctx.font = "64px Arial"; ctx.fillText("♡", 840, 1842);
    ctx.beginPath(); ctx.moveTo(965, 1810); ctx.lineTo(1030, 1780); ctx.lineTo(1000, 1850); ctx.lineTo(990, 1820); ctx.closePath(); ctx.stroke();
  }
  if (options.sticker) {
    ctx.fillStyle = "white"; ctx.beginPath(); ctx.roundRect(box.x, box.y, box.width, box.height, 24); ctx.fill();
    ctx.strokeStyle = containsRect(STORY_ZONES.safe, box) ? "#26874b" : "#e63950"; ctx.lineWidth = 6; ctx.stroke();
    ctx.fillStyle = "#163a8a"; ctx.textAlign = "center"; ctx.font = "bold 34px Arial";
    ctx.fillText(options.kind === "link" ? "↗ VISIT LINK" : "YES    |    NO", box.x + box.width / 2, box.y + 78);
  }
}

export function IgStoryHighlightStudioToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}) {
  const id = useId();
  const [tab, setTab] = useState<"story" | "covers">("story");
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [imageName, setImageName] = useState("");
  const [story, setStory] = useState<StoryOptions>({ chrome: true, danger: true, sticker: true, x: 330, y: 1200, kind: "link", username: "your.studio" });
  const [theme, setTheme] = useState<HighlightTheme>(DEFAULT_HIGHLIGHT_THEME);
  const [covers, setCovers] = useState(() => createHighlightPack(HIGHLIGHT_PRESETS.slice(0, 6).map((p) => p.label)));
  const [selected, setSelected] = useState(0);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const loading = useRef(0);
  const exporting = useRef(false);
  useEffect(() => () => { loading.current++; }, []);
  useEffect(() => {
    if (tab === "story" && canvas.current) drawStory(canvas.current, image, story);
  }, [image, story, tab]);

  async function openFile(file?: File) {
    if (!file) return;
    const request = ++loading.current;
    setStatus("");
    const supported = /^image\/(png|jpeg|webp|avif|gif)$/.test(file.type) || /\.(png|jpe?g|webp|avif|gif)$/i.test(file.name);
    if (!supported || file.size > 30 * 1024 * 1024) {
      setStatus("Choose a PNG, JPEG, WebP, AVIF or GIF under 30 MB. Animated files use a still frame."); return;
    }
    const url = URL.createObjectURL(file);
    try {
      const next = await loadImage(url);
      if (request !== loading.current) return;
      if (next.naturalWidth * next.naturalHeight > 50_000_000) throw new Error("Choose an image under 50 megapixels.");
      setImage(next); setImageName(file.name);
      setStatus(Math.abs(next.naturalWidth / next.naturalHeight - 9 / 16) > 0.005 ? "This image is center-cropped to 9:16 in the checker. Safe-framed export preserves the entire image." : "Image loaded locally.");
    } catch (error) { if (request === loading.current) setStatus(error instanceof Error ? error.message : "Could not open the image."); }
    finally { URL.revokeObjectURL(url); }
  }

  useIncomingPayload(incomingPayload, ({ kind, file }) => {
    if (kind === "image" && file) void openFile(file);
  });

  async function runExport(action: () => Promise<{ blob: Blob; filename: string }>) {
    if (exporting.current) return;
    exporting.current = true; setBusy(true); setStatus("");
    try {
      const result = await action(); download(result.blob, result.filename);
      setStatus(`Downloaded ${result.filename}.`); onRunComplete?.();
    } catch (error) { setStatus(error instanceof Error ? error.message : "Export failed. Please try again."); }
    finally { exporting.current = false; setBusy(false); }
  }

  function exportStory(framed: boolean) {
    void runExport(async () => {
      const output = document.createElement("canvas");
      drawStory(output, image, story, framed, !framed);
      return { blob: await png(output), filename: framed ? "story-safe-framed.png" : "story-annotated-check.png" };
    });
  }
  function changeSymbol(symbol: HighlightSymbol) {
    setTheme({ ...theme, symbol });
    setCovers(covers.map((cover) => ({ ...cover, symbol: symbol === "emoji" ? HIGHLIGHT_PRESETS[cover.preset].emoji : Array.from(cover.label).slice(0, 2).join("").toUpperCase() })));
  }
  function updateCover(patch: Partial<HighlightCover>) {
    setCovers(covers.map((cover, index) => index === selected ? { ...cover, ...patch } : cover));
  }
  const active = covers[selected];
  const sticker = stickerRect(story.x, story.y);

  return <div className="mx-auto w-full max-w-[1120px] space-y-5 px-5 py-7 lg:px-9">
    <header className="border-b border-hairline pb-5">
      <h1 className="text-2xl font-bold tracking-display text-ink">Instagram Story &amp; Highlight Kit</h1>
      <p className="mt-1 text-sm text-ink-muted">Check your story. Build a matching highlight set. Everything stays in your browser.</p>
    </header>
    <div className="flex flex-wrap gap-2" aria-label="Studio modes">
      {([['story', 'Story Safe-Zone Previewer'], ['covers', 'Highlight Cover Factory']] as const).map(([mode, label]) =>
        <button key={mode} type="button" aria-pressed={tab === mode} onClick={() => { setTab(mode); setStatus(""); }} className={tab === mode ? primary : button}>{label}</button>)}
    </div>
    {tab === "story" ? <div className="grid items-start gap-5 lg:grid-cols-[minmax(16rem,1fr)_minmax(0,1.4fr)]">
      <section className={`${panel} space-y-4 text-sm text-ink-muted`} aria-label="Story controls">
        <h2 className="font-semibold text-ink">Check the fit</h2>
        <input ref={input} type="file" hidden accept="image/png,image/jpeg,image/webp,image/avif,image/gif" onChange={(e) => { void openFile(e.target.files?.[0]); e.target.value = ""; }} />
        <button className={`${button} w-full border-dashed py-6`} onClick={() => input.current?.click()}
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void openFile(e.dataTransfer.files[0]); }}>
          <Upload size={16} aria-hidden="true" /> Drop a story or browse
        </button>
        <p className="break-words text-xs">{imageName || "PNG, JPEG, WebP, AVIF, GIF · 30 MB max"}</p>
        <label className="block">Preview username<input className={field} value={story.username} maxLength={24} onChange={(e) => setStory({ ...story, username: e.target.value })} /></label>
        {([['chrome', 'Instagram UI chrome'], ['danger', 'Safe-zone danger tints'], ['sticker', 'Test interactive sticker']] as const).map(([key, label]) =>
          <label key={key} className="flex items-center gap-2"><input type="checkbox" className="accent-butter" checked={story[key]} onChange={(e) => setStory({ ...story, [key]: e.target.checked })} />{label}</label>)}
        {story.sticker && <fieldset className="space-y-3">
          <legend className="font-semibold text-ink">Sticker placement</legend>
          <label className="block">Type<select className={field} value={story.kind} onChange={(e) => setStory({ ...story, kind: e.target.value as "link" | "poll" })}><option value="link">Link</option><option value="poll">Poll</option></select></label>
          <label className="block">Horizontal · {story.x} px<input className="mt-2 w-full accent-butter" type="range" min="0" max="660" step="10" value={story.x} onChange={(e) => setStory({ ...story, x: e.target.valueAsNumber })} /></label>
          <label className="block">Vertical · {story.y} px<input className="mt-2 w-full accent-butter" type="range" min="0" max="1790" step="10" value={story.y} onChange={(e) => setStory({ ...story, y: e.target.valueAsNumber })} /></label>
          <p className="text-xs" role="status">{!containsRect(STORY_ZONES.safe, sticker) ? "Sticker overlaps the UI danger zone." : containsRect(STORY_ZONES.sticker, sticker) ? "Sticker is inside the recommended zone." : "Inside content-safe bounds; try the recommended zone."}</p>
        </fieldset>}
        <p className="border-t border-hairline pt-3 text-xs">1080 × 1920 · Top 250 px · Bottom 320 px · Sides 60 px. The dashed lower box recommends link/poll placement. Instagram layouts can vary by device.</p>
        <div className="flex flex-wrap gap-2"><button disabled={!image || busy} className={primary} onClick={() => exportStory(false)}><Download size={14} aria-hidden="true" />Annotated check PNG</button><button disabled={!image || busy} className={button} onClick={() => exportStory(true)}>Safe-framed PNG</button></div>
        <p className="text-xs">Annotated exports include the enabled preview layers. Safe-framed exports fit the entire image within content-safe bounds, with no preview layers.</p>
      </section>
      <section className={`${panel} flex flex-col items-center gap-3`} aria-label="Live story preview">
        <canvas ref={canvas} width={1080} height={1920} className="aspect-[9/16] w-full max-w-[320px] rounded-xl" aria-label="Story preview with selected safety guides and Instagram interface" role="img" />
        <p className="text-xs text-ink-muted">1080 × 1920 · Preview only, no uploads</p>
      </section>
    </div> : <div className="grid items-start gap-5 lg:grid-cols-[minmax(16rem,1fr)_minmax(0,1.4fr)]">
      <section className={`${panel} space-y-4 text-sm text-ink-muted`} aria-label="Highlight settings">
        <h2 className="font-semibold text-ink">One cohesive set</h2>
        <label className="block">Brand palette<select className={field} value={theme.palette} onChange={(e) => setTheme({ ...theme, palette: Number(e.target.value) })}>{HIGHLIGHT_PALETTES.map((palette, index) => <option key={palette.name} value={index}>{palette.name}</option>)}</select></label>
        <div className="flex gap-2" aria-label="Selected palette colors">{Object.entries(HIGHLIGHT_PALETTES[theme.palette]).filter(([key]) => key !== "name").map(([key, color]) => <span key={key} title={`${key}: ${color}`} className="size-7 rounded-full border border-hairline" style={{ background: color }} />)}</div>
        <label className="block">Background style<select className={field} value={theme.style} onChange={(e) => setTheme({ ...theme, style: e.target.value as HighlightStyle })}><option value="solid">Solid</option><option value="gradient">Gradient</option><option value="ring">Ring border</option></select></label>
        <label className="block">Artwork<select className={field} value={theme.symbol} onChange={(e) => changeSymbol(e.target.value as HighlightSymbol)}><option value="icon">Vector icons</option><option value="monogram">Monograms</option><option value="emoji">Emoji</option></select></label>
        <label className="block">Number of covers<select className={field} value={covers.length} onChange={(e) => {
          const count = Number(e.target.value);
          setCovers(Array.from({ length: count }, (_, index) => covers[index] ?? createHighlightPack(HIGHLIGHT_PRESETS.map((p) => p.label), theme.symbol)[index]));
          setSelected(Math.min(selected, count - 1));
        }}>{[4, 5, 6, 7, 8, 9, 10].map((n) => <option key={n}>{n}</option>)}</select></label>
        <fieldset className="space-y-3 border-t border-hairline pt-3">
          <legend className="font-semibold text-ink">Edit cover {selected + 1}</legend>
          <label className="block">Profile label<input className={field} maxLength={32} value={active.label} onChange={(e) => updateCover({ label: e.target.value })} /></label>
          {theme.symbol === "icon" ? <label className="block">Symbol<select className={field} value={active.preset} onChange={(e) => updateCover({ preset: Number(e.target.value) })}>{HIGHLIGHT_PRESETS.map((p, index) => <option key={p.label} value={index}>{p.label}</option>)}</select></label> : <label className="block">{theme.symbol === "emoji" ? "Emoji" : "Monogram (up to 3 letters)"}<input className={field} maxLength={theme.symbol === "emoji" ? 32 : 3} value={active.symbol} onChange={(e) => updateCover({ symbol: e.target.value })} /></label>}
        </fieldset>
        <button className={`${primary} w-full`} disabled={busy || covers.some((c) => !c.label.trim() || (theme.symbol !== "icon" && !c.symbol.trim()))} onClick={() => void runExport(async () => ({ blob: await createHighlightZip(covers, theme, renderSvg, createStoredZip), filename: "instagram-highlight-covers.zip" }))}><Download size={14} aria-hidden="true" />{busy ? "Exporting…" : `Download ${covers.length} covers as ZIP`}</button>
        <p className="text-xs">Full-resolution 1080 × 1920 PNGs. No watermark. Emoji appearance follows your device fonts.</p>
      </section>
      <div className="min-w-0 space-y-4">
        <section className={panel} aria-labelledby={`${id}-profile`}>
          <div className="mb-4 flex items-center justify-between gap-2"><div><h2 id={`${id}-profile`} className="font-semibold text-ink">your.studio</h2><p className="text-xs text-ink-muted">Profile highlight preview · Select a cover to edit</p></div><div className="flex gap-2 text-ink-muted"><Heart size={17} aria-hidden="true" /><Send size={17} aria-hidden="true" /></div></div>
          <div className="flex gap-4 overflow-x-auto pb-2">{covers.map((cover, index) => <button key={index} className="w-[72px] shrink-0 text-center focus-visible:outline-2 focus-visible:outline-butter" aria-pressed={selected === index} aria-label={`Edit ${cover.label || `cover ${index + 1}`}`} onClick={() => setSelected(index)}><span className={`block size-[72px] overflow-hidden rounded-full border-2 p-1 ${selected === index ? "border-butter" : "border-hairline-strong"}`}><span className="block size-full overflow-hidden rounded-full"><CoverImage cover={cover} theme={theme} cropped /></span></span><span className="mt-1.5 block truncate text-xs text-ink">{cover.label || "Untitled"}</span></button>)}</div>
        </section>
        <section className={`${panel} flex flex-col items-center gap-3`} aria-label="Selected cover preview">
          <div className="relative aspect-[9/16] w-full max-w-[260px] overflow-hidden rounded-xl"><CoverImage cover={active} theme={theme} /><div aria-hidden="true" className="pointer-events-none absolute rounded-full border-2 border-dashed border-white/80" style={{ left: `${230 / 1080 * 100}%`, top: `${650 / 1920 * 100}%`, width: `${620 / 1080 * 100}%`, height: `${620 / 1920 * 100}%` }} /></div>
          <p className="text-xs text-ink-muted">Centered 620 px circular safe crop · Guide excluded from export</p>
          <button className={button} disabled={busy || !active.label.trim() || (theme.symbol !== "icon" && !active.symbol.trim())} onClick={() => void runExport(async () => ({ blob: await renderSvg(highlightCoverSvg(active, theme)), filename: highlightFilenames(covers)[selected] }))}><Download size={14} aria-hidden="true" />Download selected PNG</button>
        </section>
      </div>
    </div>}
    <p role="status" aria-live="polite" className="text-sm text-ink-muted">{status}</p>
  </div>;
}
