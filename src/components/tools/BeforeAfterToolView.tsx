"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  ArrowLeftRight, Columns2, Download, Film, ImagePlus, LayoutGrid, Rows2, Slash,
} from "lucide-react";
import {
  comparisonCanvas, comparisonFrame, comparisonSize, COMPARISON_RATIOS,
  drawComparison, recordReveal, revealMimeType,
  type ComparisonBadge, type ComparisonImages, type ComparisonLayout,
  type ComparisonSettings, type Corner, type ImageSide,
} from "@/lib/before-after";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import { detectUniversalDropKind, getIncomingFiles } from "@/lib/universal-drop";
import type { IncomingPayload } from "@/types/workbench";

const layouts = [
  { id: "horizontal", label: "Horizontal Split", icon: Columns2 },
  { id: "vertical", label: "Vertical Split", icon: Rows2 },
  { id: "diagonal", label: "Diagonal Slash", icon: Slash },
  { id: "cards", label: "Side-by-Side 2-Up", icon: LayoutGrid },
] satisfies { id: ComparisonLayout; label: string; icon: typeof Columns2 }[];

const sides = ["before", "after"] as const;
const sideLabels = { before: "Before", after: "After" };
const corners: Record<Corner, string> = {
  "top-left": "Top left", "top-right": "Top right",
  "bottom-left": "Bottom left", "bottom-right": "Bottom right",
};

const initialSettings: ComparisonSettings = {
  layout: "horizontal", aspect: "16:9", split: 0.5,
  padding: 20, gap: 16, radius: 18, title: "",
  backdrop: "gradient", startColor: "#2f221b", endColor: "#775540",
  dividerWidth: 3, dividerColor: "#fae6bd", handle: "arrows",
  badges: {
    before: { text: "Before", visible: true, color: "#231c17", corner: "top-left" },
    after: { text: "After", visible: true, color: "#fae6bd", corner: "top-right" },
  },
};

type Source = { image: HTMLImageElement; name: string };
type Sources = Record<ImageSide, Source | null>;

const fieldClass = "mt-1.5 block min-h-9 w-full min-w-0 rounded-md border border-hairline bg-canvas px-2.5 text-sm text-ink focus-visible:outline-2 focus-visible:outline-butter";
const buttonClass = "inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-hairline px-3 text-xs font-semibold text-ink hover:border-hairline-strong disabled:opacity-50";
const detailsClass = "rounded-xl border border-hairline bg-surface px-4";
const summaryClass = "cursor-pointer py-3.5 text-sm font-semibold text-ink";

async function decodeImage(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  if (!image.naturalWidth || !image.naturalHeight) throw new Error("Image has no dimensions.");
  return image;
}

function RangeField({ label, value, max, onChange }: {
  label: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block text-xs text-ink-muted">
      <span className="flex justify-between gap-2"><span>{label}</span><span className="tabular-nums">{value}</span></span>
      <input
        className="mt-1 w-full accent-butter"
        type="range" min={0} max={max} value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

export function BeforeAfterToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete: () => void;
}) {
  const [settings, setSettings] = useState(initialSettings);
  const [sources, setSources] = useState<Sources>({ before: null, after: null });
  const [pending, setPending] = useState({ before: false, after: false });
  const [dragSide, setDragSide] = useState<ImageSide | null>(null);
  const [seconds, setSeconds] = useState(4);
  const [exporting, setExporting] = useState<"png" | "webm" | null>(null);
  const [webmSupported, setWebmSupported] = useState<boolean | null>(null);
  const [notice, setNotice] = useState("");
  const [imageError, setImageError] = useState("");
  const [error, setError] = useState("");

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const uploadRequests = useRef({ before: 0, after: 0 });
  const exportRequest = useRef<AbortController | null>(null);

  const { before, after } = sources;
  const ready = Boolean(before && after);
  const preview = comparisonSize(settings.aspect, 1280);
  const pngSize = comparisonSize(settings.aspect, 3840);
  const draggingEnabled = ready && settings.layout === "horizontal";
  const isLoading = pending.before || pending.after;

  useEffect(() => {
    let active = true;
    const requests = uploadRequests.current;
    const loadDemo = async (side: ImageSide) => {
      const request = requests[side];
      try {
        const image = await decodeImage(`/before-after/${side}.jpg`);
        if (active) {
          setSources((current) => current[side]
            ? current
            : { ...current, [side]: { image, name: "Alpine color grade · demo" } });
        }
      } catch {
        if (active && requests[side] === request) setImageError("The demo could not load. Choose images to start.");
      }
    };
    void Promise.all(sides.map(loadDemo)).then(() => {
      if (active) setWebmSupported(Boolean(revealMimeType()));
    });

    return () => {
      active = false;
      exportRequest.current?.abort();
      requests.before++;
      requests.after++;
    };
  }, []);

  useEffect(() => {
    if (canvasRef.current && before && after) {
      drawComparison(canvasRef.current, { before: before.image, after: after.image }, settings);
    }
  }, [before, after, settings]);

  function update<K extends keyof ComparisonSettings>(key: K, value: ComparisonSettings[K]) {
    setSettings((current) => ({ ...current, [key]: value }));
  }

  function updateBadge(side: ImageSide, change: Partial<ComparisonBadge>) {
    setSettings((current) => ({
      ...current,
      badges: { ...current.badges, [side]: { ...current.badges[side], ...change } },
    }));
  }

  async function loadImage(side: ImageSide, file: File) {
    const requests = uploadRequests.current;
    const request = ++requests[side];
    setImageError("");
    setNotice("");
    setPending((current) => ({ ...current, [side]: true }));

    const url = URL.createObjectURL(file);
    try {
      const image = await decodeImage(url);
      if (request === requests[side]) {
        setSources((current) => ({ ...current, [side]: { image, name: file.name } }));
      }
    } catch {
      if (request === requests[side]) {
        setImageError(`Could not open the ${side} image. Choose a browser-supported image such as JPEG, PNG, or WebP.`);
      }
    } finally {
      URL.revokeObjectURL(url);
      if (request === requests[side]) setPending((current) => ({ ...current, [side]: false }));
    }
  }

  useIncomingPayload(incomingPayload, (payload) => {
    if (payload.kind !== "image") return;
    const [before, after] = getIncomingFiles(payload)
      .filter((file) => detectUniversalDropKind(file) === "image");
    if (before) void loadImage("before", before);
    if (after) void loadImage("after", after);
  });

  function dragDivider(event: PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const frame = comparisonFrame(preview.width, preview.height, settings);
    const x = (event.clientX - bounds.left) * preview.width / bounds.width;
    const y = (event.clientY - bounds.top) * preview.height / bounds.height;
    if (event.type === "pointerdown") {
      if (event.button !== 0 || x < frame.x || x > frame.x + frame.w || y < frame.y || y > frame.y + frame.h) return;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    update("split", Math.max(0, Math.min((x - frame.x) / frame.w, 1)));
  }

  async function exportFile(format: "png" | "webm") {
    if (!before || !after || isLoading || exportRequest.current) return;
    const images: ComparisonImages = { before: before.image, after: after.image };
    const controller = new AbortController();
    exportRequest.current = controller;
    setError("");
    setNotice("");
    setExporting(format);
    try {
      let blob: Blob;
      if (format === "webm") {
        blob = await recordReveal(images, settings, seconds, controller.signal);
      } else {
        const canvas = comparisonCanvas(settings.aspect, 3840);
        drawComparison(canvas, images, settings);
        blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob((result) => {
            if (result) resolve(result);
            else reject(new Error("The browser could not encode the PNG."));
          }, "image/png");
        });
      }
      if (controller.signal.aborted) return;

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `before-after.${format}`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(`${format.toUpperCase()} download started.`);
      onRunComplete();
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError(failure instanceof Error ? failure.message : "Export failed. Try again.");
      }
    } finally {
      exportRequest.current = null;
      if (!controller.signal.aborted) setExporting(null);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-7 lg:py-8">
      <header className="mb-6 flex items-start gap-3 border-b border-hairline pb-5">
        <span className="rounded-lg bg-butter p-2.5 text-butter-ink"><Columns2 size={21} /></span>
        <div>
          <h1 className="text-2xl font-bold tracking-display text-ink">Before / After Comparison Studio</h1>
          <p className="mt-1 text-sm text-ink-muted">Compare two images and export a still or an animated reveal, right in your browser.</p>
        </div>
      </header>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          <section aria-labelledby="comparison-preview" className="overflow-hidden rounded-xl border border-hairline bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <h2 id="comparison-preview" className="text-sm font-semibold text-ink">Live preview</h2>
              <span className="font-mono text-xs text-ink-muted">{settings.aspect} · {pngSize.width} × {pngSize.height} PNG</span>
            </div>
            <div className="border-y border-hairline bg-canvas bg-dot-grid p-3 sm:p-5">
              <div
                className={`relative mx-auto overflow-hidden rounded-md border border-hairline bg-surface shadow-sm ${draggingEnabled ? "cursor-ew-resize touch-pan-y" : ""}`}
                style={{ maxWidth: 520 * preview.width / preview.height }}
                onPointerDown={draggingEnabled ? dragDivider : undefined}
                onPointerMove={(event) => {
                  if (draggingEnabled && event.currentTarget.hasPointerCapture(event.pointerId)) dragDivider(event);
                }}
              >
                <canvas
                  ref={canvasRef}
                  width={preview.width} height={preview.height}
                  className="block h-auto w-full"
                  role="img"
                  aria-label={`Preview of ${layouts.find((layout) => layout.id === settings.layout)?.label} comparison`}
                />
                {!ready && (
                  <p className="absolute inset-0 grid place-content-center px-4 text-center text-sm text-ink-muted">
                    {imageError ? "Add a Before and an After image to preview." : "Loading the comparison…"}
                  </p>
                )}
              </div>
            </div>

            {settings.layout !== "cards" && (
              <div className="px-4 py-3">
                <RangeField
                  label={draggingEnabled ? "Divider position · drag in preview or use the slider" : "Divider position"}
                  value={Math.round(settings.split * 100)} max={100}
                  onChange={(value) => update("split", value / 100)}
                />
              </div>
            )}
          </section>

          <section aria-label="Source images" className="grid grid-cols-2 gap-2 rounded-xl border border-hairline bg-surface p-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center">
            {sides.map((side) => (
              <label
                key={side}
                className={`flex min-w-0 cursor-pointer items-center gap-2.5 rounded-lg border border-dashed p-3 focus-within:border-butter hover:border-butter ${dragSide === side ? "border-butter bg-butter/10" : "border-hairline-strong bg-canvas"} ${side === "after" ? "sm:col-start-3 sm:row-start-1" : ""}`}
                onDragOver={(event) => {
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "copy";
                  setDragSide(side);
                }}
                onDragLeave={(event) => {
                  if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragSide(null);
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragSide(null);
                  const file = event.dataTransfer.files[0];
                  if (file) void loadImage(side, file);
                }}
              >
                <ImagePlus size={17} className="shrink-0 text-sage" />
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-ink">{sideLabels[side]} image</span>
                  <span className="block truncate text-xs text-ink-muted" title={sources[side]?.name}>
                    {pending[side] ? "Opening image…" : sources[side]?.name ?? "Drop or choose an image"}
                  </span>
                </span>
                <input
                  className="sr-only" type="file" accept="image/*"
                  aria-label={`Choose ${side} image`}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void loadImage(side, file);
                  }}
                />
              </label>
            ))}
            <button
              type="button" className={`${buttonClass} col-span-2 sm:col-span-1 sm:col-start-2 sm:row-start-1`}
              disabled={!ready || isLoading}
              onClick={() => setSources({ before: after, after: before })}
            >
              <ArrowLeftRight size={15} /> Swap
            </button>
          </section>
          {imageError && <p role="alert" className="text-sm text-red-500 dark:text-red-400">{imageError}</p>}
        </div>

        <div className="min-w-0 space-y-3">
          <section aria-labelledby="comparison-layout" className="space-y-4 rounded-xl border border-hairline bg-surface p-4">
            <div>
              <h2 id="comparison-layout" className="mb-2 text-sm font-semibold text-ink">Comparison layout</h2>
              <div className="grid grid-cols-2 gap-2">
                {layouts.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id} type="button" aria-pressed={settings.layout === id}
                    className={`flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-md border px-1.5 py-2 text-center text-xs font-medium ${settings.layout === id ? "border-butter bg-butter text-butter-ink" : "border-hairline bg-canvas text-ink hover:border-hairline-strong"}`}
                    onClick={() => update("layout", id)}
                  >
                    <Icon size={17} /> {label}
                  </button>
                ))}
              </div>
            </div>
            <fieldset>
              <legend className="mb-2 text-xs font-medium text-ink-muted">Aspect ratio</legend>
              <div className="grid grid-cols-4 gap-1.5">
                {(Object.keys(COMPARISON_RATIOS) as ComparisonSettings["aspect"][]).map((aspect) => (
                  <button
                    key={aspect} type="button" aria-pressed={settings.aspect === aspect}
                    className={`${buttonClass} px-1 ${settings.aspect === aspect ? "border-butter bg-butter/10" : "bg-canvas"}`}
                    onClick={() => update("aspect", aspect)}
                  >
                    {aspect}
                  </button>
                ))}
              </div>
            </fieldset>
          </section>

          <details className={detailsClass}>
            <summary className={summaryClass}>Frame &amp; title</summary>
            <div className="space-y-3 pb-4">
              <label className="block text-xs text-ink-muted">
                Header title
                <input className={fieldClass} placeholder="Optional" value={settings.title} maxLength={100} onChange={(event) => update("title", event.target.value)} />
              </label>
              <RangeField label="Studio padding" value={settings.padding} max={100} onChange={(value) => update("padding", value)} />
              <label className="block text-xs text-ink-muted">
                Backdrop
                <select className={fieldClass} value={settings.backdrop} onChange={(event) => update("backdrop", event.target.value as ComparisonSettings["backdrop"])}>
                  <option value="solid">Solid</option>
                  <option value="gradient">Gradient</option>
                </select>
              </label>
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 text-xs text-ink-muted">
                  {settings.backdrop === "solid" ? "Color" : "Start color"}
                  <input type="color" value={settings.startColor} onChange={(event) => update("startColor", event.target.value)} />
                </label>
                {settings.backdrop === "gradient" && (
                  <label className="flex items-center gap-2 text-xs text-ink-muted">
                    End color
                    <input type="color" value={settings.endColor} onChange={(event) => update("endColor", event.target.value)} />
                  </label>
                )}
              </div>
            </div>
          </details>

          <details className={detailsClass}>
            <summary className={summaryClass}>Pill badges</summary>
            <div className="grid grid-cols-2 gap-3 pb-4">
              {sides.map((side) => {
                const badge = settings.badges[side];
                return (
                  <fieldset key={side} className="min-w-0 space-y-2 text-xs text-ink-muted">
                    <legend className="mb-2 font-semibold text-ink">{sideLabels[side]}</legend>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" className="accent-butter" checked={badge.visible} onChange={(event) => updateBadge(side, { visible: event.target.checked })} />
                      Show badge
                    </label>
                    <label className="block">
                      Label
                      <input className={fieldClass} value={badge.text} maxLength={32} onChange={(event) => updateBadge(side, { text: event.target.value })} />
                    </label>
                    <label className="block">
                      Position
                      <select className={fieldClass} value={badge.corner} onChange={(event) => updateBadge(side, { corner: event.target.value as Corner })}>
                        {Object.entries(corners).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                      </select>
                    </label>
                    <label className="flex items-center gap-2">
                      Color
                      <input type="color" value={badge.color} onChange={(event) => updateBadge(side, { color: event.target.value })} />
                    </label>
                  </fieldset>
                );
              })}
            </div>
          </details>

          <details className={detailsClass}>
            <summary className={summaryClass}>{settings.layout === "cards" ? "Card spacing & corners" : "Divider style"}</summary>
            <div className="space-y-3 pb-4">
              {settings.layout === "cards" ? (
                <>
                  <RangeField label="Card gap" value={settings.gap} max={80} onChange={(value) => update("gap", value)} />
                  <RangeField label="Corner radius" value={settings.radius} max={70} onChange={(value) => update("radius", value)} />
                </>
              ) : (
                <>
                  <RangeField label="Line width" value={settings.dividerWidth} max={16} onChange={(value) => update("dividerWidth", value)} />
                  <label className="flex items-center gap-2 text-xs text-ink-muted">
                    Divider color
                    <input type="color" value={settings.dividerColor} onChange={(event) => update("dividerColor", event.target.value)} />
                  </label>
                  <label className="block text-xs text-ink-muted">
                    Handle style
                    <select className={fieldClass} value={settings.handle} onChange={(event) => update("handle", event.target.value as ComparisonSettings["handle"])}>
                      <option value="arrows">Arrows</option>
                      <option value="dot">Dot</option>
                      <option value="none">Hidden</option>
                    </select>
                  </label>
                </>
              )}
            </div>
          </details>

          <section aria-labelledby="comparison-export" className="space-y-3 rounded-xl border border-hairline bg-surface p-4">
            <h2 id="comparison-export" className="text-sm font-semibold text-ink">Export</h2>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="comparison-duration" className="text-xs text-ink-muted">Reveal duration</label>
              <select id="comparison-duration" className="min-h-9 rounded-md border border-hairline bg-canvas px-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-butter" value={seconds} onChange={(event) => setSeconds(Number(event.target.value))}>
                <option value={2}>2 seconds</option>
                <option value={4}>4 seconds</option>
                <option value={6}>6 seconds</option>
              </select>
            </div>
            <button
              type="button" className="flex min-h-10 w-full items-center justify-center gap-2 rounded-md bg-butter px-2 text-xs font-bold text-butter-ink hover:brightness-105 disabled:opacity-50"
              disabled={!ready || isLoading || Boolean(exporting) || webmSupported !== true}
              onClick={() => void exportFile("webm")}
            >
              <Film size={15} /> {exporting === "webm" ? "Recording reveal…" : "Export Animated Reveal Video"}
            </button>
            <button
              type="button" className={`${buttonClass} w-full bg-canvas`}
              disabled={!ready || isLoading || Boolean(exporting)}
              onClick={() => void exportFile("png")}
            >
              <Download size={15} /> {exporting === "png" ? "Rendering PNG…" : "Export high-res PNG"}
            </button>
            <p className="text-xs text-ink-muted">
              {webmSupported === false
                ? "WebM recording is unavailable in this browser."
                : settings.layout === "cards"
                  ? "WebM uses a horizontal swipe for side-by-side cards."
                  : "WebM · up to 30 fps"}
            </p>
            {error && <p role="alert" className="text-xs text-red-500 dark:text-red-400">{error}</p>}
            {notice && <p role="status" className="text-xs text-sage">{notice}</p>}
          </section>
        </div>
      </div>
    </div>
  );
}
