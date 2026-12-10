import type { PDFDocumentProxy } from "pdfjs-dist";

interface PreviewOptions {
  pageIndex: number;
  maxWidth: number;
  maxHeight: number;
  signal?: AbortSignal;
}

export interface PdfPagePreview {
  url: string;
  width: number;
  height: number;
}

type PreviewInput = Uint8Array | Blob;

async function openDocument(input: PreviewInput, signal: AbortSignal) {
  if (typeof window === "undefined") throw new Error("PDF previews are only available in the browser.");
  const { getDocument, GlobalWorkerOptions } = await import("pdfjs-dist");
  signal.throwIfAborted();
  GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  // PDF.js transfers its input to the worker.
  const data = input instanceof Uint8Array ? input.slice() : new Uint8Array(await input.arrayBuffer());
  signal.throwIfAborted();
  return getDocument({ data });
}

interface PreviewDocument {
  input: PreviewInput;
  lifetime: AbortController;
  task: ReturnType<typeof openDocument>;
  loaded: Promise<PDFDocumentProxy>;
}

const documents = new Map<string, PreviewDocument>();
const previews = new Map<string, { documentKey: string; preview: PdfPagePreview }>();
const maxCachedPreviews = 48;
const maxCanvasEdge = 2048;

async function releaseDocument(documentKey: string) {
  const entry = documents.get(documentKey);
  if (!entry) return;
  documents.delete(documentKey);
  entry.lifetime.abort();
  for (const [key, cached] of previews) {
    if (cached.documentKey === documentKey) previews.delete(key);
  }
  const task = await entry.task.catch(() => undefined);
  await task?.destroy();
}

export async function releasePdfPreviewDocument(key: string): Promise<void> {
  await Promise.all([releaseDocument(`source:${key}`), releaseDocument(`blob:${key}`)]);
}

function getPreviewDocument(documentKey: string, input: PreviewInput) {
  const previous = documents.get(documentKey);
  if (previous?.input === input) return previous;
  if (previous) void releaseDocument(documentKey).catch(() => {});

  const lifetime = new AbortController();
  const task = openDocument(input, lifetime.signal);
  const loaded = task.then((loadingTask) => loadingTask.promise);
  const entry = { input, lifetime, task, loaded };
  documents.set(documentKey, entry);
  void loaded.catch(() => {
    if (documents.get(documentKey) === entry) return releaseDocument(documentKey).catch(() => {});
  });
  return entry;
}

async function drawPage(
  entry: PreviewDocument,
  { pageIndex, maxWidth, maxHeight }: PreviewOptions,
  rotation: number | undefined,
  pixelRatio: number,
  signal: AbortSignal,
): Promise<PdfPagePreview> {
  const pdf = await entry.loaded;
  signal.throwIfAborted();
  const page = await pdf.getPage(pageIndex + 1);
  signal.throwIfAborted();
  const original = page.getViewport({ scale: 1, rotation });
  const viewport = page.getViewport({
    scale: Math.min(maxWidth / original.width, maxHeight / original.height),
    rotation,
  });
  const { width, height } = viewport;
  const scale = Math.min(pixelRatio, maxCanvasEdge / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(width * scale));
  canvas.height = Math.max(1, Math.ceil(height * scale));

  try {
    const task = page.render({ canvas, viewport, transform: [scale, 0, 0, scale, 0, 0] });
    const cancel = () => task.cancel();
    signal.addEventListener("abort", cancel, { once: true });
    try {
      await task.promise;
      signal.throwIfAborted();
      return { url: canvas.toDataURL(), width, height };
    } finally {
      signal.removeEventListener("abort", cancel);
    }
  } finally {
    canvas.width = canvas.height = 0;
  }
}

async function renderPreview(
  documentKey: string, input: PreviewInput, options: PreviewOptions, rotation?: number,
): Promise<PdfPagePreview> {
  if (typeof window === "undefined") throw new Error("PDF previews are only available in the browser.");
  const { pageIndex, maxWidth, maxHeight, signal } = options;
  signal?.throwIfAborted();
  if (!Number.isSafeInteger(pageIndex) || pageIndex < 0) throw new Error("Invalid PDF page index.");
  if (![maxWidth, maxHeight].every((size) => Number.isFinite(size) && size > 0)) {
    throw new Error("Preview dimensions must be positive finite numbers.");
  }

  const entry = getPreviewDocument(documentKey, input);
  const pixelRatio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  const key = JSON.stringify([documentKey, pageIndex, rotation, maxWidth, maxHeight, pixelRatio]);
  const cached = previews.get(key);
  if (cached) {
    previews.delete(key);
    previews.set(key, cached);
    return cached.preview;
  }

  const renderSignal = signal ? AbortSignal.any([signal, entry.lifetime.signal]) : entry.lifetime.signal;
  // Abort the caller promptly, even when a shared document is still opening.
  const aborted = Promise.withResolvers<never>();
  const onAbort = () => aborted.reject(renderSignal.reason);
  renderSignal.addEventListener("abort", onAbort, { once: true });
  try {
    const preview = await Promise.race([
      drawPage(entry, options, rotation, pixelRatio, renderSignal), aborted.promise,
    ]);
    renderSignal.throwIfAborted();
    previews.delete(key);
    previews.set(key, { documentKey, preview });
    if (previews.size > maxCachedPreviews) previews.delete(previews.keys().next().value!);
    return preview;
  } finally {
    renderSignal.removeEventListener("abort", onAbort);
  }
}

export function renderPdfPagePreview({ sourceKey, data, rotation, ...options }: PreviewOptions & {
  sourceKey: string;
  data: Uint8Array;
  rotation: number;
}): Promise<PdfPagePreview> {
  const quarterTurns = Math.round((Number.isFinite(rotation) ? rotation % 360 : 0) / 90);
  const normalizedRotation = ((quarterTurns + 4) % 4) * 90;
  return renderPreview(`source:${sourceKey}`, data, options, normalizedRotation);
}

export function renderPdfBlobPagePreview({ blobKey, blob, ...options }: PreviewOptions & {
  blobKey: string;
  blob: Blob;
}): Promise<PdfPagePreview> {
  return renderPreview(`blob:${blobKey}`, blob, options);
}
