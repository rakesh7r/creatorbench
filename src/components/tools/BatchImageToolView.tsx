"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Archive, Download, ImagePlus, Images, ShieldCheck, X } from "lucide-react";
import {
  BATCH_IMAGE_ACCEPT,
  BATCH_IMAGE_LIMIT,
  DEFAULT_FILENAME_PATTERN,
  batchImageFilenames,
  createStoredZip,
  inspectBatchImage,
  isBatchImage,
  processImageBatch,
  type BatchImageOutcome,
  type BatchResizeRule,
} from "@/lib/batch-image";
import { formatBytes, type OutputImageFormat } from "@/lib/image-processor";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import { getIncomingFiles } from "@/lib/universal-drop";
import type { IncomingPayload } from "@/types/workbench";

interface QueueItem {
  id: number;
  file: File;
  preview?: Awaited<ReturnType<typeof inspectBatchImage>>;
  error?: string;
}

type Activity = "loading" | "processing" | "zipping";

const panel = "rounded-md border border-hairline bg-surface p-4";
const field = "mt-1.5 w-full rounded border border-hairline bg-canvas px-2.5 py-2 text-sm text-ink";
const buttonBase = "inline-flex items-center justify-center gap-2 rounded border text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50";
const secondary = `${buttonBase} border-hairline bg-canvas text-ink hover:bg-surface-hover`;
const button = `${secondary} px-3 py-2`;
const primary = `${buttonBase} border-butter bg-butter px-3 py-2 text-butter-ink hover:bg-butter/85`;
const iconButton = `${secondary} p-2`;

function Thumbnail({ blob }: { blob: Blob }) {
  const imageRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const image = imageRef.current;
    if (!image) return;
    const objectUrl = URL.createObjectURL(blob);
    image.src = objectUrl;
    return () => {
      image.removeAttribute("src");
      URL.revokeObjectURL(objectUrl);
    };
  }, [blob]);

  // A native image can render the local object URL directly.
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={imageRef} alt="" className="h-full w-full object-contain" />;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function BatchImageToolView({
  incomingPayload,
  defaultQuality,
  onRunComplete,
}: {
  incomingPayload?: IncomingPayload | null;
  defaultQuality: number;
  onRunComplete: () => void;
}) {
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [outcomes, setOutcomes] = useState<Record<number, BatchImageOutcome>>({});
  const [activity, setActivity] = useState<Activity | null>(null);
  const [queueNotice, setQueueNotice] = useState("");
  const [zipError, setZipError] = useState("");
  const [dragging, setDragging] = useState(false);

  const [format, setFormat] = useState<OutputImageFormat>("image/webp");
  const [quality, setQuality] = useState(() => Math.min(100, Math.max(40, Math.round(defaultQuality * 100))));
  const [mode, setMode] = useState<BatchResizeRule["mode"]>("original");
  const [widthPreset, setWidthPreset] = useState("1920");
  const [customWidth, setCustomWidth] = useState("1600");
  const [coverWidth, setCoverWidth] = useState("1080");
  const [coverHeight, setCoverHeight] = useState("1080");
  const [scale, setScale] = useState(75);
  const [pattern, setPattern] = useState(DEFAULT_FILENAME_PATTERN);
  const [watermark, setWatermark] = useState("");

  const id = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const nextId = useRef(0);
  const operation = useRef<AbortController | null>(null);
  useEffect(() => () => operation.current?.abort(), []);

  const ready = queue.filter(({ preview }) => preview);
  const names = batchImageFilenames(ready.map(({ file }) => file), pattern, format);
  const filenames = new Map(ready.map(({ id }, index) => [id, names[index]]));
  const exported = ready.flatMap(({ id, file }) => {
    const outcome = outcomes[id];
    return outcome?.status === "done" ? [{ ...outcome, originalBytes: file.size }] : [];
  });
  const finished = Object.keys(outcomes).length;
  const outputBytes = exported.reduce((sum, item) => sum + item.blob.size, 0);
  const originalBytes = exported.reduce((sum, item) => sum + item.originalBytes, 0);
  const savedBytes = originalBytes - outputBytes;
  const busy = activity !== null;
  const processLabel = ready.length === 0 ? "Process images"
    : `Process ${ready.length} ${ready.length === 1 ? "image" : "images"}`;

  function resetResults() {
    setOutcomes({});
    setZipError("");
  }

  async function addFiles(files: readonly File[]) {
    if (operation.current || !files.length) return;
    const supported = files.filter(isBatchImage);
    const items = supported.slice(0, BATCH_IMAGE_LIMIT - queue.length).map((file) => ({
      id: nextId.current++,
      file,
    }));
    const unsupportedCount = files.length - supported.length;
    const overflow = supported.length - items.length;
    setQueueNotice([
      unsupportedCount ? `Skipped ${unsupportedCount} unsupported file${unsupportedCount === 1 ? "" : "s"}.` : "",
      overflow ? `Skipped ${overflow} beyond the 100-image queue limit.` : "",
    ].filter(Boolean).join(" "));
    if (!items.length) return;

    const controller = new AbortController();
    operation.current = controller;
    setActivity("loading");
    resetResults();
    setQueue((current) => [...current, ...items]);
    for (const item of items) {
      if (controller.signal.aborted) break;
      let inspected: QueueItem;
      try {
        inspected = { ...item, preview: await inspectBatchImage(item.file) };
      } catch (error) {
        inspected = { ...item, error: error instanceof Error ? error.message : "Could not open this image." };
      }
      if (!controller.signal.aborted) {
        setQueue((current) => current.map((entry) => entry.id === item.id ? inspected : entry));
      }
    }
    operation.current = null;
    if (!controller.signal.aborted) setActivity(null);
  }

  useIncomingPayload(incomingPayload, (payload) => {
    if (payload.kind === "image") void addFiles(getIncomingFiles(payload));
  });

  async function startBatch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (operation.current || !ready.length) return;

    const maxWidth = Number(widthPreset === "custom" ? customWidth : widthPreset);
    const resizeRules = {
      original: { mode: "original" },
      "max-width": { mode: "max-width", width: maxWidth },
      cover: { mode: "cover", width: Number(coverWidth), height: Number(coverHeight) },
      scale: { mode: "scale", percent: scale },
    } satisfies Record<BatchResizeRule["mode"], BatchResizeRule>;

    const controller = new AbortController();
    operation.current = controller;
    setActivity("processing");
    resetResults();
    let succeeded = false;
    try {
      await processImageBatch(
        ready.map(({ file }, index) => ({ file, filename: names[index] })),
        { format, quality: quality / 100, resize: resizeRules[mode], watermark },
        (outcome, index) => {
          if (outcome.status === "done") succeeded = true;
          setOutcomes((current) => ({ ...current, [ready[index].id]: outcome }));
        },
        controller.signal,
      );
      if (!controller.signal.aborted && succeeded) onRunComplete();
    } finally {
      operation.current = null;
      if (!controller.signal.aborted) setActivity(null);
    }
  }

  async function downloadZip() {
    if (operation.current || !exported.length) return;
    const controller = new AbortController();
    operation.current = controller;
    setActivity("zipping");
    setZipError("");
    try {
      const zip = await createStoredZip(exported, controller.signal);
      if (!controller.signal.aborted) downloadBlob(zip, "batch-images.zip");
    } catch (error) {
      if (!controller.signal.aborted) {
        setZipError(error instanceof Error ? error.message : "Could not create the ZIP.");
      }
    } finally {
      operation.current = null;
      if (!controller.signal.aborted) setActivity(null);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1120px] space-y-6 px-5 py-7 lg:px-9">
      <header className="border-b border-hairline pb-5">
        <h1 className="text-2xl font-bold tracking-display text-ink">Batch Image Resizer &amp; ZIP Exporter</h1>
        <p className="mt-1 text-sm text-ink-muted">Apply one set of rules to up to 100 images. Your files stay in this browser.</p>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(15rem,1fr)_minmax(0,1.8fr)]">
        <form onSubmit={startBatch} onChange={resetResults} className={panel}>
          <h2 className="mb-4 text-base font-semibold text-ink">Batch rules</h2>
          <fieldset disabled={busy} className="space-y-4 text-sm text-ink-muted">
            <label className="block">
              Output format
              <select className={field} value={format} onChange={(event) => setFormat(event.target.value as OutputImageFormat)}>
                <option value="image/webp">WebP</option>
                <option value="image/jpeg">JPEG</option>
                <option value="image/png">PNG</option>
              </select>
            </label>

            {format === "image/png" ? (
              <p className="text-xs">PNG uses lossless encoding.</p>
            ) : (
              <label className="block">
                <span className="flex justify-between">
                  Quality <output className="font-mono text-ink">{quality}%</output>
                </span>
                <input type="range" min="40" max="100" value={quality} className="mt-2 w-full accent-butter"
                  onChange={(event) => setQuality(event.target.valueAsNumber)} />
              </label>
            )}

            <label className="block">
              Resize strategy
              <select className={field} value={mode} onChange={(event) => setMode(event.target.value as BatchResizeRule["mode"])}>
                <option value="original">Keep Original</option>
                <option value="max-width">Max Width</option>
                <option value="cover">Exact Dimensions (Cover Crop)</option>
                <option value="scale">Scale %</option>
              </select>
            </label>

            {mode === "max-width" && (
              <>
                <label className="block">
                  Max width
                  <select className={field} value={widthPreset} onChange={(event) => setWidthPreset(event.target.value)}>
                    <option value="1920">1920 px</option>
                    <option value="1280">1280 px</option>
                    <option value="800">800 px</option>
                    <option value="custom">Custom</option>
                  </select>
                </label>
                {widthPreset === "custom" && (
                  <label className="block">
                    Custom width (px)
                    <input className={field} type="number" min="1" required value={customWidth}
                      onChange={(event) => setCustomWidth(event.target.value)} />
                  </label>
                )}
              </>
            )}

            {mode === "cover" && (
              <div className="grid grid-cols-2 gap-2">
                <label className="min-w-0">
                  Width (px)
                  <input className={field} type="number" min="1" required value={coverWidth}
                    onChange={(event) => setCoverWidth(event.target.value)} />
                </label>
                <label className="min-w-0">
                  Height (px)
                  <input className={field} type="number" min="1" required value={coverHeight}
                    onChange={(event) => setCoverHeight(event.target.value)} />
                </label>
                <p className="col-span-2 text-xs">Images are cropped from the center to fill these dimensions.</p>
              </div>
            )}

            {mode === "scale" && (
              <label className="block">
                <span className="flex justify-between">
                  Scale <output className="font-mono text-ink">{scale}%</output>
                </span>
                <input type="range" min="25" max="100" value={scale} className="mt-2 w-full accent-butter"
                  onChange={(event) => setScale(event.target.valueAsNumber)} />
              </label>
            )}

            <label className="block">
              Filename pattern
              <input className={`${field} font-mono`} value={pattern} maxLength={160}
                aria-describedby={`${id}-pattern-help`} onChange={(event) => setPattern(event.target.value)} />
              <span id={`${id}-pattern-help`} className="mt-1.5 block text-xs">
                Try <code>{"{name}-opt"}</code>, <code>{"post-{n}"}</code>, or <code>{"gallery-{00n}"}</code>.
              </span>
            </label>
            <label className="block">
              Text watermark <span className="text-xs">(optional)</span>
              <input className={field} placeholder="Studio name or @handle" value={watermark} maxLength={100}
                onChange={(event) => setWatermark(event.target.value)} />
            </label>

            <p className="flex items-center gap-2 border-t border-hairline pt-3 text-xs text-sage">
              <ShieldCheck size={15} aria-hidden="true" /> EXIF metadata removed on export
            </p>
            <button type="submit" className={`${primary} w-full`} disabled={!ready.length}>
              <Images size={15} aria-hidden="true" />
              {activity === "processing" ? "Processing images…" : processLabel}
            </button>
          </fieldset>
        </form>

        <div className="min-w-0 space-y-4">
          {(activity === "processing" || finished > 0) && (
            <section className={panel} aria-labelledby={`${id}-results`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 id={`${id}-results`} className="text-base font-semibold text-ink">Batch results</h2>
                  <p role="status" className="mt-1 text-xs text-ink-muted">
                    {finished} of {ready.length} processed · {exported.length} ready to download
                    {finished > exported.length && ` · ${finished - exported.length} failed`}
                  </p>
                </div>
                <button type="button" className={primary} onClick={downloadZip} disabled={busy || !exported.length}>
                  <Archive size={15} aria-hidden="true" />
                  {activity === "zipping" ? "Creating ZIP…" : "Download All as ZIP"}
                </button>
              </div>
              <progress aria-label="Batch processing progress" value={finished} max={ready.length}
                className="mt-3 h-2 w-full overflow-hidden rounded-full bg-canvas accent-butter [&::-webkit-progress-bar]:bg-canvas [&::-webkit-progress-value]:bg-butter [&::-moz-progress-bar]:bg-butter" />
              {exported.length > 0 && (
                <div className="mt-3 rounded border border-hairline bg-canvas p-3">
                  <p className={`font-mono text-xl font-semibold ${savedBytes >= 0 ? "text-sage" : "text-ink"}`}>
                    {(Math.abs(savedBytes) / (1000 * 1000)).toFixed(2)} MB {savedBytes >= 0 ? "saved" : "added"}
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    {formatBytes(originalBytes)} original → {formatBytes(outputBytes)} exported
                  </p>
                </div>
              )}
              {zipError && <p role="alert" className="mt-3 text-sm text-ink">{zipError}</p>}
            </section>
          )}

          <section
            aria-labelledby={`${id}-queue`}
            onDragOver={(event) => {
              if (!event.dataTransfer.types.includes("Files")) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = busy ? "none" : "copy";
              setDragging(!busy);
            }}
            onDragLeave={(event) => {
              if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false);
            }}
            onDrop={(event) => {
              if (!event.dataTransfer.files.length) return;
              event.preventDefault();
              setDragging(false);
              void addFiles(Array.from(event.dataTransfer.files));
            }}
            className={`${panel} ${dragging ? "border-butter" : ""}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id={`${id}-queue`} className="text-base font-semibold text-ink">
                Image queue <span className="ml-1 font-mono text-xs font-normal text-ink-muted">{queue.length} / {BATCH_IMAGE_LIMIT}</span>
              </h2>
              {queue.length > 0 && (
                <button type="button" className={button} disabled={busy} onClick={() => {
                  setQueue([]);
                  setQueueNotice("");
                  resetResults();
                }}>Clear queue</button>
              )}
            </div>
            <input ref={fileInput} type="file" accept={BATCH_IMAGE_ACCEPT} multiple hidden onChange={(event) => {
              const files = Array.from(event.currentTarget.files ?? []);
              event.currentTarget.value = "";
              void addFiles(files);
            }} />
            <button type="button" disabled={busy} onClick={() => fileInput.current?.click()}
              className={`mt-3 flex w-full flex-col items-center gap-1 rounded-md border border-dashed bg-dot-grid px-3 py-5 text-center text-sm text-ink hover:bg-surface-hover disabled:opacity-60 ${dragging ? "border-butter bg-surface-hover" : "border-hairline-strong bg-canvas"}`}>
              <ImagePlus size={21} className="mb-1 text-butter" aria-hidden="true" />
              <span className="font-semibold">Drop images or browse files</span>
              <span className="text-xs text-ink-muted">PNG, JPEG, WebP, AVIF, GIF · Still image export</span>
            </button>
            <div role="status" className="text-xs text-ink-muted">
              {queueNotice && <p className="mt-3">{queueNotice}</p>}
              {activity === "loading" && <p className="mt-3">Reading image dimensions and thumbnails…</p>}
            </div>

            {queue.length > 0 && (
              <ol className="mt-3 grid gap-2">
                {queue.map(({ id: itemId, file, preview, error }) => {
                  const outcome = outcomes[itemId];
                  const output = outcome?.status === "done" ? outcome : undefined;
                  const message = error || (outcome?.status === "error" ? outcome.message : "");
                  const delta = output ? file.size - output.blob.size : 0;
                  const percentage = file.size ? (Math.abs(delta) / file.size * 100).toFixed(1) : "0";
                  return (
                    <li key={itemId} className="flex items-start gap-2.5 rounded border border-hairline bg-canvas p-2.5 sm:gap-3">
                      <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded border border-hairline bg-surface text-ink-subtle">
                        {preview ? <Thumbnail blob={preview.thumbnail} /> : <Images size={17} aria-hidden="true" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p title={file.name} className="truncate text-sm font-medium text-ink">{file.name}</p>
                        <p className="text-xs text-ink-muted">
                          {preview && `${preview.width} × ${preview.height} · `}{formatBytes(file.size)}
                        </p>
                        {filenames.has(itemId) && (
                          <p title={filenames.get(itemId)} className="mt-1 truncate font-mono text-xs text-ink-muted">
                            <span className="sr-only">Output filename </span>→ {filenames.get(itemId)}
                          </p>
                        )}
                        {output && (
                          <p className="mt-1 text-xs text-ink-muted">
                            {output.width} × {output.height} · {formatBytes(file.size)} → {formatBytes(output.blob.size)}
                            <span className={delta >= 0 ? "ml-1.5 text-sage" : "ml-1.5"}>
                              {percentage}% {delta >= 0 ? "saved" : "larger"}
                            </span>
                          </p>
                        )}
                        {message && <p className="mt-1 text-xs text-ink">{message}</p>}
                      </div>
                      {output && (
                        <button type="button" className={iconButton} aria-label={`Download ${output.filename}`}
                          title={`Download ${output.filename}`} onClick={() => downloadBlob(output.blob, output.filename)}>
                          <Download size={14} aria-hidden="true" />
                        </button>
                      )}
                      <button type="button" className={iconButton} disabled={busy} aria-label={`Remove ${file.name}`}
                        title={`Remove ${file.name}`} onClick={() => {
                          setQueue((current) => current.filter((entry) => entry.id !== itemId));
                          setQueueNotice("");
                          resetResults();
                        }}>
                        <X size={14} aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

        </div>
      </div>
    </div>
  );
}
