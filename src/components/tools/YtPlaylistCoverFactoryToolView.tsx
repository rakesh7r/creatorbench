import { useEffect, useRef, useState } from "react";
import { Archive, Download, Plus, X } from "lucide-react";
import { BATCH_IMAGE_ACCEPT, createStoredZip } from "@/lib/batch-image";
import {
  COVER_HEIGHT,
  COVER_WIDTH,
  DEFAULT_TEMPLATE,
  MAX_COVERS,
  MIN_COVERS,
  SERIES_THEMES,
  buildCoverZip,
  coverFilenames,
  coverNumber,
  createCoverItems,
  drawPlaylistGuide,
  renderPlaylistCover,
  resizeCoverItems,
  themeById,
  type BrandTemplate,
  type CoverItem,
  type RenderAssets,
} from "@/lib/yt-playlist-cover-factory";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

const panel = "min-w-0 rounded-md border border-hairline bg-surface p-4";
const field = "mt-1.5 w-full min-w-0 rounded border border-hairline bg-canvas px-2.5 py-2 text-sm text-ink";
const label = "block min-w-0 text-xs text-ink-muted";
const button = "inline-flex items-center justify-center gap-2 rounded border border-hairline bg-canvas px-3 py-2 text-xs font-semibold text-ink hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50";
const primary = `${button} border-butter bg-butter text-butter-ink hover:bg-butter/85`;
const badgeLabels = ["Episode", "Part", "Season", "Videos"] as const;
const assetFields = [
  { key: "logo", name: "Series logo" },
  { key: "backdrop", name: "Backdrop image" },
] as const;

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function YtPlaylistCoverFactoryToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}) {
  const [template, setTemplate] = useState(DEFAULT_TEMPLATE);
  const [items, setItems] = useState(() => createCoverItems(["Start here", "Build your first project"]));
  const [selected, setSelected] = useState(0);
  const [showGuide, setShowGuide] = useState(true);
  const [assets, setAssets] = useState<RenderAssets>({});
  const [activity, setActivity] = useState<"upload" | "png" | "zip" | null>(null);
  const [error, setError] = useState("");
  const preview = useRef<HTMLCanvasElement>(null);
  const operation = useRef<AbortController | null>(null);

  const item = items[selected];
  const theme = themeById(template.themeId);
  const filenames = coverFilenames(items, template.seriesName);
  const busy = activity !== null;

  useEffect(() => () => operation.current?.abort(), []);
  useEffect(() => {
    const ctx = preview.current?.getContext("2d");
    if (!ctx) return;
    renderPlaylistCover(ctx, item, selected, items.length, template, assets);
    if (showGuide) {
      drawPlaylistGuide(ctx, template.badgeLabel === "Videos" ? item.count : undefined);
    }
  }, [item, selected, items.length, template, assets, showGuide]);

  function updateTemplate(patch: Partial<BrandTemplate>) {
    setTemplate((current) => ({ ...current, ...patch }));
  }

  function updateItem(patch: Partial<CoverItem>) {
    setItems((current) => current.map((cover) => cover.id === item.id ? { ...cover, ...patch } : cover));
  }

  async function uploadAsset(key: keyof RenderAssets, file: File) {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setActivity("upload");
    setError("");
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (!image.naturalWidth || !image.naturalHeight) throw new Error("Empty image.");
      if (!controller.signal.aborted) setAssets((current) => ({ ...current, [key]: image }));
    } catch {
      if (!controller.signal.aborted) setError(`Could not open “${file.name}”. Choose a supported image.`);
    } finally {
      URL.revokeObjectURL(url);
      operation.current = null;
      if (!controller.signal.aborted) setActivity(null);
    }
  }

  useIncomingPayload(incomingPayload, ({ kind, file }) => {
    if (kind === "image" && file) void uploadAsset("backdrop", file);
  });

  async function exportCovers(format: "png" | "zip") {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setActivity(format);
    setError("");
    try {
      const canvas = document.createElement("canvas");
      canvas.width = COVER_WIDTH;
      canvas.height = COVER_HEIGHT;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas rendering is unavailable.");

      const render = (cover: CoverItem, index: number) => {
        controller.signal.throwIfAborted();
        renderPlaylistCover(ctx, cover, index, items.length, template, assets);
        return new Promise<Blob>((resolve, reject) => {
          canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Could not encode the cover as PNG.")), "image/png");
        });
      };

      const blob = format === "zip"
        ? await buildCoverZip(items, template, render, (entries) => createStoredZip(entries, controller.signal))
        : await render(item, selected);
      if (controller.signal.aborted) return;
      downloadBlob(blob, format === "zip" ? "youtube-playlist-covers.zip" : filenames[selected]);
      onRunComplete?.();
    } catch (error) {
      if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "Could not export the covers.");
    } finally {
      operation.current = null;
      if (!controller.signal.aborted) setActivity(null);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1120px] space-y-6 px-5 py-7 lg:px-9">
      <header className="border-b border-hairline pb-5">
        <h1 className="text-2xl font-bold tracking-display text-ink">YouTube Series &amp; Playlist Cover Art Factory</h1>
        <p className="mt-1 text-sm text-ink-muted">Make 2–12 matching covers and export them locally as 1280 × 720 PNGs.</p>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(15rem,1fr)_minmax(0,2fr)]">
        <section className={panel}>
          <h2 className="mb-4 text-base font-semibold text-ink">Shared brand template</h2>
          <fieldset disabled={busy} className="space-y-4">
            <label className={label}>
              Series name
              <input className={field} value={template.seriesName} maxLength={60}
                onChange={(event) => updateTemplate({ seriesName: event.target.value })} />
            </label>
            <label className={label}>
              Theme palette
              <select className={field} value={template.themeId} onChange={(event) => updateTemplate({ themeId: event.target.value })}>
                {SERIES_THEMES.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            <label className={label}>
              Typography
              <select className={field} value={template.font ?? ""} onChange={(event) => {
                const { value } = event.target;
                updateTemplate({ font: value === "sans" || value === "serif" || value === "mono" ? value : undefined });
              }}>
                <option value="">Theme default</option>
                <option value="sans">Sans serif</option>
                <option value="serif">Serif</option>
                <option value="mono">Monospace</option>
              </select>
            </label>
            <div className="flex items-end gap-2">
              <label className={`${label} flex-1`}>
                Brand accent
                <input className={`${field} h-9 p-1`} type="color" value={template.accent ?? theme.accent}
                  onChange={(event) => updateTemplate({ accent: event.target.value })} />
              </label>
              <button type="button" className={button} disabled={!template.accent}
                onClick={() => updateTemplate({ accent: undefined })}>Use theme</button>
            </div>
            <label className={label}>
              Badge label
              <select className={field} value={template.badgeLabel}
                onChange={(event) => updateTemplate({ badgeLabel: badgeLabels[event.target.selectedIndex] })}>
                {badgeLabels.map((name) => <option key={name}>{name}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" className="accent-butter" checked={template.showNumber}
                onChange={(event) => updateTemplate({ showNumber: event.target.checked })} />
              Show cover number on artwork
            </label>

            {assetFields.map(({ key, name }) => (
              <div key={key} className="border-t border-hairline pt-3">
                <label className={label}>
                  {name} <span>(optional)</span>
                  <input type="file" className={`${field} file:mr-2 file:text-ink`} accept={BATCH_IMAGE_ACCEPT} onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = "";
                    if (file) void uploadAsset(key, file);
                  }} />
                </label>
                {assets[key] && (
                  <button type="button" className={`${button} mt-2`}
                    onClick={() => setAssets((current) => ({ ...current, [key]: undefined }))}>
                    <X size={14} aria-hidden="true" /> Remove {name.toLowerCase()}
                  </button>
                )}
              </div>
            ))}
          </fieldset>
        </section>

        <div className="min-w-0 space-y-4">
          <section className={panel}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-ink">Cover preview</h2>
              <label className="flex items-center gap-2 text-xs text-ink-muted">
                <input type="checkbox" className="accent-butter" checked={showGuide}
                  onChange={(event) => setShowGuide(event.target.checked)} />
                YouTube Playlist Right-Side Overlay Guide
              </label>
            </div>
            <canvas ref={preview} width={COVER_WIDTH} height={COVER_HEIGHT} role="img"
              aria-label={`Preview of ${item.title.trim() || "Untitled"}`}
              className="mt-3 block aspect-video w-full rounded border border-hairline bg-canvas" />
            <p className="mt-2 text-xs text-ink-muted">The guide shades the right 36% in the preview. Titles stay in the clear area on the left.</p>
          </section>

          <section className={panel}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-ink">Batch covers <span className="ml-1 font-mono text-xs font-normal text-ink-muted">{items.length} / {MAX_COVERS}</span></h2>
              <button type="button" className={button} disabled={busy || items.length >= MAX_COVERS} onClick={() => {
                setItems(resizeCoverItems(items, items.length + 1));
                setSelected(items.length);
              }}>
                <Plus size={14} aria-hidden="true" /> Add cover
              </button>
            </div>
            <fieldset disabled={busy} className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="flex min-w-0 items-end gap-2 sm:col-span-2">
                <label className={`${label} flex-1`}>
                  Edit cover
                  <select className={field} value={selected} onChange={(event) => setSelected(event.target.selectedIndex)}>
                    {items.map((cover, index) => (
                      <option key={cover.id} value={index}>
                        {coverNumber(index, items.length)} · {cover.title.trim() || "Untitled"}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="button" className={button} disabled={items.length <= MIN_COVERS} onClick={() => {
                  setItems(items.filter((cover) => cover.id !== item.id));
                  setSelected(Math.min(selected, items.length - 2));
                }}>
                  <X size={14} aria-hidden="true" /> Remove cover
                </button>
              </div>
              <label className={label}>
                Title
                <input className={field} value={item.title} maxLength={110} onChange={(event) => updateItem({ title: event.target.value })} />
              </label>
              <label className={label}>
                Subtitle
                <input className={field} value={item.subtitle} maxLength={120} onChange={(event) => updateItem({ subtitle: event.target.value })} />
              </label>
              <label className={label}>
                {template.badgeLabel === "Videos" ? "Video count" : `${template.badgeLabel} number`} (0 hides badge)
                <input className={field} type="number" min="0" max="9999" value={item.count}
                  onChange={(event) => updateItem({ count: Math.min(9999, Math.max(0, Math.trunc(event.target.valueAsNumber || 0))) })} />
              </label>
              <div className="flex items-end gap-2">
                <label className={`${label} flex-1`}>
                  Cover accent
                  <input className={`${field} h-9 p-1`} type="color" value={item.accent ?? template.accent ?? theme.accent}
                    onChange={(event) => updateItem({ accent: event.target.value })} />
                </label>
                <button type="button" className={button} disabled={!item.accent}
                  onClick={() => updateItem({ accent: undefined })}>Use brand</button>
              </div>
            </fieldset>
            <div className="mt-4 flex flex-wrap gap-2 border-t border-hairline pt-4">
              <button type="button" className={button} disabled={busy} onClick={() => void exportCovers("png")}>
                <Download size={15} aria-hidden="true" /> Download selected PNG
              </button>
              <button type="button" className={primary} disabled={busy} onClick={() => void exportCovers("zip")}>
                <Archive size={15} aria-hidden="true" /> Download all as ZIP
              </button>
            </div>
            <p role="status" className="mt-2 text-xs text-ink-muted">
              {activity === "zip" ? "Creating ZIP…" : activity === "png" ? "Encoding PNG…" : activity === "upload" ? "Reading image…" : filenames[selected]}
            </p>
            {error && <p role="alert" className="mt-2 text-sm text-ink">{error}</p>}
          </section>
        </div>
      </div>
    </div>
  );
}
