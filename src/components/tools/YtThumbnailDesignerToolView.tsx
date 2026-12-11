import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  Circle, CornerDownRight, Download, Grid3X3, ImagePlus, Layers3,
  Plus, Smartphone, Smile, Sparkles, Timer, Trash2,
} from "lucide-react";
import {
  DESIGN_HEIGHT, DESIGN_WIDTH, INITIAL_THUMBNAIL, STICKER_LABELS,
  STUDIO_GRADIENTS, THUMBNAIL_FONTS, YOUTUBE_LIMIT, createTextLayer,
  drawThumbnail, drawThumbnailSelection, encodeThumbnail, pickThumbnailLayer,
  type Point, type StickerKind, type ThumbnailBackground, type ThumbnailFormat,
  type ThumbnailLayer, type ThumbnailScene, type ThumbnailWidth,
} from "@/lib/yt-thumbnail-designer";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

const button = "inline-flex min-h-8 items-center justify-center gap-1.5 rounded-md border border-hairline-strong px-2.5 py-1.5 text-xs font-medium hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50";
const field = "min-w-0 rounded-md border border-hairline-strong bg-canvas px-2.5 py-1.5 text-xs text-ink";
const panel = "rounded-xl border border-hairline bg-surface";
const arrowDirections: Partial<Record<string, Point>> = {
  ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 },
};
const stickerButtons = [
  { kind: "arrow", icon: CornerDownRight },
  { kind: "circle", icon: Circle },
  { kind: "NEW" },
  { kind: "FREE" },
  { kind: "$0" },
  { kind: "pill", icon: Smile },
] as const;

type Drag = { pointer: number; id: string; start: Point; origin: Point; span?: Point };
type Encoded = {
  scene: ThumbnailScene;
  width: ThumbnailWidth;
  format: ThumbnailFormat;
  quality: number;
} & ({ blob: Blob } | { error: string });

function clamp(value: number, max = 1) {
  return Math.max(0, Math.min(max, value));
}

function Range({ label, value, min = 0, max, step = 1, display = value, onChange }: {
  label: string;
  value: number;
  min?: number;
  max: number;
  step?: number;
  display?: string | number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block min-w-0 space-y-1 text-xs text-ink-muted">
      <span className="flex justify-between gap-2"><span>{label}</span><span className="font-mono text-ink">{display}</span></span>
      <input type="range" className="block w-full" min={min} max={max} step={step} value={value}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)} />
    </label>
  );
}

function Color({ label, value, onChange }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex min-w-0 items-center gap-2 text-xs text-ink-muted">
      <input type="color" value={value} onChange={(event) => onChange(event.currentTarget.value)}
        className="h-7 w-8 shrink-0 cursor-pointer rounded border border-hairline-strong bg-canvas p-0.5" />
      {label}
    </label>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-xs text-ink">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.currentTarget.checked)} /> {label}
    </label>
  );
}

function ImagePicker({ label, onPick }: { label: string; onPick: (file: File) => void }) {
  return (
    <label className={`${button} relative cursor-pointer focus-within:outline focus-within:outline-butter`}>
      <ImagePlus size={14} />
      {label}
      <input type="file" accept="image/*" className="sr-only" onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        if (file) onPick(file);
        event.currentTarget.value = "";
      }} />
    </label>
  );
}

function layerLabel(layer: ThumbnailLayer) {
  if (layer.kind === "subject") return "Subject cutout";
  if (layer.kind === "sticker") return STICKER_LABELS[layer.sticker];
  return layer.text.trim().replace(/\s+/g, " ") || "Empty text layer";
}

export function YtThumbnailDesignerToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete: () => void;
}) {
  const [scene, setScene] = useState(INITIAL_THUMBNAIL);
  const [selected, setSelected] = useState("headline");
  const [grid, setGrid] = useState(false);
  const [safeZone, setSafeZone] = useState(true);
  const [width, setWidth] = useState<ThumbnailWidth>(1280);
  const [format, setFormat] = useState<ThumbnailFormat>("image/jpeg");
  const [quality, setQuality] = useState(0.9);
  const [encoded, setEncoded] = useState<Encoded>();
  const [imageError, setImageError] = useState("");
  const stage = useRef<HTMLCanvasElement>(null);
  const mobile = useRef<HTMLCanvasElement>(null);
  const bounds = useRef<ReturnType<typeof drawThumbnail>>([]);
  const drag = useRef<Drag | null>(null);
  const nextId = useRef(0);
  const uploads = useRef({ background: 0, subject: 0 });
  const background = scene.background;
  const layer = scene.layers.find((item) => item.id === selected);
  const subject = scene.layers.find((item) => item.kind === "subject");
  const exportQuality = format === "image/jpeg" ? quality : 1;
  const current = encoded?.scene === scene && encoded.width === width &&
    encoded.format === format && encoded.quality === exportQuality ? encoded : undefined;
  const blob = current && "blob" in current ? current.blob : undefined;
  const oversized = !!blob && blob.size >= YOUTUBE_LIMIT;

  useEffect(() => {
    const request = requestAnimationFrame(() => {
      const canvas = stage.current;
      const ctx = canvas?.getContext("2d");
      const preview = mobile.current?.getContext("2d");
      if (!canvas || !ctx) return;

      bounds.current = drawThumbnail(ctx, scene);
      if (preview) {
        preview.imageSmoothingQuality = "high";
        preview.drawImage(canvas, 0, 0, preview.canvas.width, preview.canvas.height);
      }
      drawThumbnailSelection(ctx, bounds.current, selected);
    });
    return () => cancelAnimationFrame(request);
  }, [scene, selected]);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const job = { scene, width, format, quality: exportQuality };
      try {
        const blob = await encodeThumbnail(scene, width, format, exportQuality);
        if (!cancelled) setEncoded({ ...job, blob });
      } catch (error) {
        if (!cancelled) setEncoded({ ...job, error: error instanceof Error ? error.message : "Export failed." });
      }
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [scene, width, format, exportQuality]);

  useEffect(() => {
    const pending = uploads.current;
    return () => {
      pending.background++;
      pending.subject++;
    };
  }, []);

  function changeBackground(patch: Partial<ThumbnailBackground>) {
    setScene((previous) => ({ ...previous, background: { ...previous.background, ...patch } }));
  }

  function replaceLayer(updated: ThumbnailLayer) {
    setScene((previous) => ({
      ...previous, layers: previous.layers.map((item) => item.id === updated.id ? updated : item),
    }));
  }

  function addLayer(newLayer: ThumbnailLayer) {
    setScene((previous) => ({ ...previous, layers: [...previous.layers, newLayer] }));
    setSelected(newLayer.id);
  }

  function addSticker(sticker: StickerKind) {
    const ribbon = sticker === "NEW" || sticker === "FREE" || sticker === "$0";
    addLayer({
      kind: "sticker", sticker, id: `layer-${++nextId.current}`, scale: 1,
      x: ribbon ? 1150 : 935, y: ribbon ? 106 : 445, text: "🔥 HOT",
    });
  }

  function removeLayer() {
    if (selected === "subject") uploads.current.subject++;
    setScene((previous) => ({ ...previous, layers: previous.layers.filter((item) => item.id !== selected) }));
    setSelected("background");
  }

  async function loadImage(file: File, slot: "background" | "subject") {
    const request = ++uploads.current[slot];
    setImageError("");
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (request !== uploads.current[slot]) return;
      if (!image.naturalWidth || !image.naturalHeight) throw new Error("Empty image");

      if (slot === "background") {
        changeBackground({ image, mode: "photo", panX: 0.5, panY: 0.5 });
      } else {
        setScene((previous) => {
          const existing = previous.layers.find((item) => item.kind === "subject");
          const cutout = existing ? { ...existing, image } : {
            kind: "subject" as const, id: "subject", image, x: 965, y: 397,
            scale: 1, flip: false, outline: "#ffffff", outlineWidth: 10,
          };
          return { ...previous, layers: [cutout, ...previous.layers.filter((item) => item.kind !== "subject")] };
        });
      }
      setSelected(slot);
    } catch {
      if (request === uploads.current[slot]) setImageError(`Could not open “${file.name}”. Choose a supported image.`);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  useIncomingPayload(incomingPayload, ({ kind, file }) => {
    if (kind === "image" && file) void loadImage(file, "background");
  });

  function stagePoint(event: PointerEvent<HTMLCanvasElement>): Point {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) / rect.width * DESIGN_WIDTH,
      y: (event.clientY - rect.top) / rect.height * DESIGN_HEIGHT,
    };
  }

  function startDrag(event: PointerEvent<HTMLCanvasElement>) {
    if (event.button !== 0 || drag.current) return;
    const start = stagePoint(event);
    const picked = pickThumbnailLayer(bounds.current, start) ?? "background";
    const target = scene.layers.find((item) => item.id === picked);
    setSelected(picked);
    event.currentTarget.focus({ preventScroll: true });
    if (target) {
      drag.current = { pointer: event.pointerId, id: picked, start, origin: target };
    } else if (background.mode === "photo" && background.image) {
      const { naturalWidth, naturalHeight } = background.image;
      const bleed = background.blur * 4;
      const scale = Math.max((DESIGN_WIDTH + bleed) / naturalWidth, (DESIGN_HEIGHT + bleed) / naturalHeight) * background.zoom;
      drag.current = {
        pointer: event.pointerId, id: "background", start,
        origin: { x: background.panX, y: background.panY },
        span: { x: naturalWidth * scale - DESIGN_WIDTH - bleed, y: naturalHeight * scale - DESIGN_HEIGHT - bleed },
      };
    }
    if (drag.current) event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveLayer(id: string, point: Point) {
    setScene((previous) => ({
      ...previous,
      layers: previous.layers.map((item) => item.id === id
        ? { ...item, x: clamp(point.x, DESIGN_WIDTH), y: clamp(point.y, DESIGN_HEIGHT) }
        : item),
    }));
  }

  function moveDrag(event: PointerEvent<HTMLCanvasElement>) {
    const active = drag.current;
    if (!active || active.pointer !== event.pointerId) return;
    const point = stagePoint(event);
    const dx = point.x - active.start.x;
    const dy = point.y - active.start.y;
    if (active.span) {
      changeBackground({
        panX: clamp(active.origin.x - dx / Math.max(1, active.span.x)),
        panY: clamp(active.origin.y - dy / Math.max(1, active.span.y)),
      });
    } else {
      moveLayer(active.id, { x: active.origin.x + dx, y: active.origin.y + dy });
    }
  }

  function stopDrag(event: PointerEvent<HTMLCanvasElement>) {
    if (drag.current?.pointer === event.pointerId) drag.current = null;
  }

  function download() {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `youtube-thumbnail-${width}x${width * 9 / 16}.${format === "image/png" ? "png" : "jpg"}`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onRunComplete();
  }

  const sizeLabel = blob && (blob.size < 1_000_000
    ? `${(blob.size / 1000).toFixed(1)} KB`
    : `${(blob.size / 1_000_000).toFixed(2)} MB`);

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-5 px-4 py-6 sm:px-7 lg:px-9">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-hairline pb-5">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 rounded-lg bg-butter/15 p-2.5 text-butter"><Sparkles size={19} /></span>
          <div>
            <h1 className="text-xl font-bold tracking-display sm:text-2xl">YouTube Thumbnail Designer &amp; Text Studio</h1>
            <p className="mt-1 text-xs text-ink-muted sm:text-sm">Layer photos, bold type, and callouts. Your images stay in this browser.</p>
          </div>
        </div>
      </header>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_310px]">
        <section className={`${panel} min-w-0 xl:col-start-1 xl:row-start-1`} aria-label="Thumbnail canvas">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-3 py-2.5 sm:px-4">
            <span className="font-mono text-xs text-ink-muted">{width} × {width * 9 / 16}</span>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={`${button} ${grid ? "bg-butter/15 text-butter" : "text-ink-muted"}`}
                aria-pressed={grid} onClick={() => setGrid(!grid)}><Grid3X3 size={13} /> Thirds grid</button>
              <button type="button" className={`${button} ${safeZone ? "bg-butter/15 text-butter" : "text-ink-muted"}`}
                aria-pressed={safeZone} onClick={() => setSafeZone(!safeZone)}><Timer size={13} /> Safe zone</button>
            </div>
          </div>
          <div className="bg-dot-grid px-2 py-3 sm:p-4">
            <div className="relative overflow-hidden rounded-md bg-black">
              <canvas ref={stage} width={DESIGN_WIDTH} height={DESIGN_HEIGHT} tabIndex={0}
                aria-label="Thumbnail editor. Drag layers to move them or use the arrow keys to move the selected layer."
                className="block aspect-video w-full touch-none cursor-grab focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-butter active:cursor-grabbing"
                onPointerDown={startDrag} onPointerMove={moveDrag}
                onPointerUp={stopDrag} onPointerCancel={stopDrag} onLostPointerCapture={stopDrag}
                onKeyDown={(event) => {
                  const direction = arrowDirections[event.key];
                  if (!layer || !direction) return;
                  event.preventDefault();
                  const step = event.shiftKey ? 16 : 4;
                  moveLayer(layer.id, { x: layer.x + direction.x * step, y: layer.y + direction.y * step });
                }} />
              {grid && (
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                  {Array.from({ length: 9 }, (_, i) => (
                    <div key={i} className="border-r border-b border-white/45 [&:nth-child(3n)]:border-r-0 [&:nth-child(n+7)]:border-b-0" />
                  ))}
                </div>
              )}
              {safeZone && (
                <div aria-hidden="true" className="pointer-events-none absolute right-0 bottom-0 flex h-[13%] w-[17%] items-end justify-end border-t border-l border-dashed border-white/80 bg-red-600/30 p-[1%]">
                  <span className="rounded-sm bg-black/85 px-1 font-mono text-[clamp(7px,1.2vw,15px)] font-semibold text-white">12:34</span>
                </div>
              )}
            </div>
            <p className="mt-2 text-[11px] text-ink-muted">Drag layers to position them. Drag empty space to pan a zoomed photo.</p>
          </div>
        </section>

        <aside className={`${panel} overflow-hidden xl:col-start-2 xl:row-span-2 xl:row-start-1`} aria-label="Layer controls">
          <div className="space-y-3 border-b border-hairline p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold"><Layers3 size={15} /> Layers</h2>
              <button type="button" className={button} onClick={() => addLayer(createTextLayer(`layer-${++nextId.current}`))}>
                <Plus size={14} /> Add text
              </button>
            </div>
            <div className="max-h-48 space-y-1 overflow-y-auto">
              {[...scene.layers].reverse().map((item) => (
                <button key={item.id} type="button" aria-pressed={selected === item.id}
                  onClick={() => setSelected(item.id)}
                  className={`block w-full truncate rounded-md border px-2.5 py-1.5 text-left text-xs ${selected === item.id
                    ? "border-butter/40 bg-butter/10 text-butter"
                    : "border-transparent text-ink hover:bg-surface-hover"}`}>
                  {layerLabel(item)}
                </button>
              ))}
              <button type="button" aria-pressed={selected === "background"} onClick={() => setSelected("background")}
                className={`block w-full rounded-md border px-2.5 py-1.5 text-left text-xs ${selected === "background"
                  ? "border-butter/40 bg-butter/10 text-butter" : "border-transparent text-ink hover:bg-surface-hover"}`}>
                Background
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <ImagePicker label={background.image ? "Replace photo" : "Upload photo"}
                onPick={(file) => void loadImage(file, "background")} />
              <ImagePicker label={subject ? "Replace cutout" : "Upload cutout"}
                onPick={(file) => void loadImage(file, "subject")} />
            </div>
            {imageError && <p role="alert" className="text-xs text-butter">{imageError}</p>}
          </div>

          <div className="space-y-4 p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">{layer?.kind === "text" ? "Text" : layer ? layerLabel(layer) : "Background"}</h2>
              {layer && (
                <button type="button" className={button} onClick={removeLayer} aria-label="Delete selected layer">
                  <Trash2 size={13} /> Delete
                </button>
              )}
            </div>

            {!layer && (
              <div className="space-y-4">
                <label className="grid gap-1 text-xs text-ink-muted">
                  Background type
                  <select className={field} value={background.mode}
                    onChange={(event) => changeBackground({ mode: event.currentTarget.value === "photo" ? "photo" : "gradient" })}>
                    <option value="gradient">Studio gradient</option>
                    {background.image && <option value="photo">Uploaded photo</option>}
                  </select>
                </label>
                {background.mode === "gradient" ? (
                  <>
                    <div className="grid grid-cols-4 gap-2">
                      {STUDIO_GRADIENTS.map(({ name, start, end }) => (
                        <button key={name} type="button" aria-pressed={background.start === start && background.end === end}
                          onClick={() => changeBackground({ start, end })} className="space-y-1 text-[10px] text-ink-muted">
                          <span className="block h-8 rounded border border-hairline-strong in-aria-pressed:outline-2 in-aria-pressed:outline-butter"
                            style={{ background: `linear-gradient(135deg, ${start}, ${end})` }} />
                          <span>{name}</span>
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Color label="Gradient start" value={background.start} onChange={(start) => changeBackground({ start })} />
                      <Color label="Gradient end" value={background.end} onChange={(end) => changeBackground({ end })} />
                    </div>
                  </>
                ) : (
                  <>
                    <Range label="Zoom" value={background.zoom} min={1} max={3} step={0.01}
                      display={`${Math.round(background.zoom * 100)}%`} onChange={(zoom) => changeBackground({ zoom })} />
                    <div className="grid grid-cols-2 gap-3">
                      <Range label="Pan X" value={background.panX} max={1} step={0.01}
                        display={`${Math.round(background.panX * 100)}%`} onChange={(panX) => changeBackground({ panX })} />
                      <Range label="Pan Y" value={background.panY} max={1} step={0.01}
                        display={`${Math.round(background.panY * 100)}%`} onChange={(panY) => changeBackground({ panY })} />
                    </div>
                    <Range label="Brightness" value={background.brightness} max={200} onChange={(brightness) => changeBackground({ brightness })} />
                    <Range label="Contrast" value={background.contrast} max={200} onChange={(contrast) => changeBackground({ contrast })} />
                    <Range label="Saturation" value={background.saturation} max={250} onChange={(saturation) => changeBackground({ saturation })} />
                    <Range label="Blur" value={background.blur} max={32} onChange={(blur) => changeBackground({ blur })} />
                  </>
                )}
                <Range label="Vignette" value={background.vignette} max={100} onChange={(vignette) => changeBackground({ vignette })} />
              </div>
            )}

            {layer?.kind === "text" && (
              <>
                <label className="grid gap-1 text-xs text-ink-muted">
                  Text content
                  <textarea className={`${field} resize-y`} rows={3} maxLength={180} value={layer.text}
                    onChange={(event) => replaceLayer({ ...layer, text: event.currentTarget.value })} />
                </label>
                <label className="grid gap-1 text-xs text-ink-muted">
                  Font
                  <select className={field} value={layer.font} onChange={(event) =>
                    replaceLayer({ ...layer, font: event.currentTarget.value as typeof layer.font })}>
                    {Object.keys(THUMBNAIL_FONTS).map((font) => <option key={font}>{font}</option>)}
                  </select>
                </label>
                <Range label="Font size" value={layer.size} min={20} max={280} onChange={(size) => replaceLayer({ ...layer, size })} />
                <Range label="Rotation" value={layer.rotation} min={-25} max={25} display={`${layer.rotation}°`}
                  onChange={(rotation) => replaceLayer({ ...layer, rotation })} />
                <Range label="Stroke width" value={layer.strokeWidth} max={32} onChange={(strokeWidth) => replaceLayer({ ...layer, strokeWidth })} />
                <div className="grid grid-cols-2 gap-3">
                  <Color label="Text color" value={layer.color} onChange={(color) => replaceLayer({ ...layer, color })} />
                  <Color label="Stroke color" value={layer.stroke} onChange={(stroke) => replaceLayer({ ...layer, stroke })} />
                  <Toggle label="Uppercase" checked={layer.uppercase} onChange={(uppercase) => replaceLayer({ ...layer, uppercase })} />
                  <Toggle label="Drop shadow" checked={layer.shadow} onChange={(shadow) => replaceLayer({ ...layer, shadow })} />
                  <Toggle label="Highlighter pill" checked={layer.pill} onChange={(pill) => replaceLayer({ ...layer, pill })} />
                  {layer.pill && <Color label="Pill color" value={layer.pillColor} onChange={(pillColor) => replaceLayer({ ...layer, pillColor })} />}
                </div>
              </>
            )}

            {layer?.kind === "subject" && (
              <>
                <Range label="Outline & glow" value={layer.outlineWidth} max={32}
                  onChange={(outlineWidth) => replaceLayer({ ...layer, outlineWidth })} />
                <div className="grid grid-cols-2 gap-3">
                  <Color label="Outline color" value={layer.outline} onChange={(outline) => replaceLayer({ ...layer, outline })} />
                  <Toggle label="Flip horizontal" checked={layer.flip} onChange={(flip) => replaceLayer({ ...layer, flip })} />
                </div>
                <p className="text-xs text-ink-muted">Use a transparent PNG for a glow that follows the cutout.</p>
              </>
            )}

            {layer?.kind === "sticker" && layer.sticker === "pill" && (
              <label className="grid gap-1 text-xs text-ink-muted">
                Badge text or emoji
                <input className={field} value={layer.text} maxLength={24}
                  onChange={(event) => replaceLayer({ ...layer, text: event.currentTarget.value })} />
              </label>
            )}

            {layer && layer.kind !== "text" && (
              <Range label="Scale" value={layer.scale} min={0.25} max={2.5} step={0.01}
                display={`${Math.round(layer.scale * 100)}%`} onChange={(scale) => replaceLayer({ ...layer, scale })} />
            )}

            {layer && (
              <div className="grid grid-cols-2 gap-3 border-t border-hairline pt-3">
                <Range label="Position X" value={Math.round(layer.x)} max={DESIGN_WIDTH}
                  onChange={(x) => moveLayer(layer.id, { x, y: layer.y })} />
                <Range label="Position Y" value={Math.round(layer.y)} max={DESIGN_HEIGHT}
                  onChange={(y) => moveLayer(layer.id, { x: layer.x, y })} />
              </div>
            )}
          </div>
        </aside>

        <div className="min-w-0 space-y-4 xl:col-start-1 xl:row-start-2">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(180px,248px)]">
            <section className={`${panel} space-y-3 p-4`} aria-label="Creator stickers">
              <h2 className="text-sm font-semibold">Creator stickers</h2>
              <div className="flex flex-wrap gap-2">
                {stickerButtons.map(({ kind, ...options }) => {
                  const Icon = "icon" in options ? options.icon : null;
                  const name = STICKER_LABELS[kind];
                  return (
                    <button key={kind} type="button" className={button} onClick={() => addSticker(kind)}
                      aria-label={Icon ? `Add ${name.toLowerCase()}` : `Add ${name} ribbon`}>
                      {Icon && <Icon size={14} className="text-butter" />} {name}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className={`${panel} p-4`} aria-label="Mobile preview">
              <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold"><Smartphone size={14} /> Mobile preview</h2>
              <div className="relative w-full max-w-[208px] overflow-hidden rounded-md bg-black">
                <canvas ref={mobile} width={416} height={234} className="block aspect-video w-full"
                  aria-label="Small thumbnail preview with YouTube timestamp" />
                <span aria-hidden="true" className="absolute right-1 bottom-1 rounded-sm bg-black/85 px-1 font-mono text-[9px] text-white">12:34</span>
              </div>
            </section>
          </div>

          <section className={`${panel} flex flex-wrap items-end gap-x-4 gap-y-3 p-4`} aria-label="Export thumbnail">
            <label className="grid gap-1 text-xs text-ink-muted">
              Resolution
              <select className={field} value={width} onChange={(event) => setWidth(event.currentTarget.value === "1920" ? 1920 : 1280)}>
                <option value={1280}>1280 × 720</option>
                <option value={1920}>1920 × 1080</option>
              </select>
            </label>
            <label className="grid gap-1 text-xs text-ink-muted">
              Format
              <select className={field} value={format}
                onChange={(event) => setFormat(event.currentTarget.value === "image/png" ? "image/png" : "image/jpeg")}>
                <option value="image/jpeg">JPG</option>
                <option value="image/png">PNG</option>
              </select>
            </label>
            {format === "image/jpeg" && (
              <div className="w-28">
                <Range label="JPG quality" value={quality} min={0.1} max={1} step={0.01}
                  display={`${Math.round(quality * 100)}%`} onChange={setQuality} />
              </div>
            )}
            <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
              <span aria-live="polite" title={blob ? `${blob.size.toLocaleString()} bytes` : undefined}
                className={`rounded-md border px-2 py-1.5 font-mono text-[11px] ${oversized
                  ? "border-butter/40 bg-butter/10 text-butter"
                  : "border-sage-border bg-sage-bg text-sage"}`}>
                {blob ? `${sizeLabel} · ${oversized ? "2 MB limit reached" : "Under 2 MB"}`
                  : current && "error" in current ? "Size unavailable" : "Measuring…"}
              </span>
              <button type="button" className="inline-flex min-h-8 items-center justify-center gap-1.5 rounded-md bg-butter px-2.5 py-1.5 text-xs font-semibold text-butter-ink hover:bg-butter-hover disabled:cursor-not-allowed disabled:opacity-50"
                onClick={download} disabled={!blob}><Download size={15} /> Download</button>
            </div>
            {current && "error" in current && <p role="alert" className="w-full text-xs text-butter">{current.error}</p>}
            {oversized && <p className="w-full text-xs text-ink-muted">Try 1280 × 720 or use JPG with a lower quality setting.</p>}
          </section>
        </div>
      </div>
    </div>
  );
}
