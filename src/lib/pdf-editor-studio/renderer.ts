import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { readPdf } from "../pdf-studio";
import { readFields } from "./form-filler";
import type { Mark } from "./marks";

export async function openRenderer(bytes: Uint8Array, signal: AbortSignal) {
  const { getDocument, GlobalWorkerOptions } = await import("pdfjs-dist");
  signal.throwIfAborted();
  GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const task = getDocument({ data: bytes.slice(), enableXfa: false, stopAtErrors: true });
  const close = () => { void task.destroy().catch(() => {}); };
  signal.addEventListener("abort", close, { once: true });
  try {
    const pdf = await task.promise;
    return {
      pdf,
      close() {
        signal.removeEventListener("abort", close);
        close();
      },
    };
  } catch (error) {
    signal.removeEventListener("abort", close);
    close();
    throw error;
  }
}

export async function readSource(file: File, signal: AbortSignal) {
  const { document, ...source } = await readPdf(file);
  const fields = readFields(document);
  const renderer = await openRenderer(source.data, signal);
  return { ...source, ...renderer, fields, id: crypto.randomUUID() };
}

export type Source = Awaited<ReturnType<typeof readSource>>;
export type EditorPage = {
  id: string;
  source: Source;
  index: number;
  rotation: number;
  marks: Mark[];
  selected: boolean;
};

export async function renderPage(
  page: PDFPageProxy,
  rotation: number,
  scale: number,
  signal: AbortSignal,
  annotationMode?: number,
) {
  signal.throwIfAborted();
  const viewport = page.getViewport({ scale, rotation });
  const width = Math.ceil(viewport.width);
  const height = Math.ceil(viewport.height);
  if (width < 1 || height < 1 || width > 16384 || height > 16384 || width * height > 48_000_000) {
    throw new Error("This page is too large to render at this resolution. Try a lower DPI.");
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const task = page.render({
    canvas, viewport, annotationMode,
    transform: [width / viewport.width, 0, 0, height / viewport.height, 0, 0],
  });
  const cancel = () => task.cancel();
  signal.addEventListener("abort", cancel, { once: true });
  try {
    await task.promise;
    signal.throwIfAborted();
    return canvas;
  } catch (error) {
    canvas.width = canvas.height = 0;
    throw error;
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

export function canvasBytes(canvas: HTMLCanvasElement, type: "image/png" | "image/jpeg", quality?: number) {
  return new Promise<Uint8Array>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) reject(new Error("The browser could not encode a page image."));
      else void blob.arrayBuffer().then((buffer) => resolve(new Uint8Array(buffer)), reject);
    }, type, quality);
  });
}

export async function setPreviewFields(
  pdf: PDFDocumentProxy, page: PDFPageProxy, values: ReadonlyMap<string, string | boolean>, signal: AbortSignal,
) {
  const { AnnotationMode } = await import("pdfjs-dist");
  if (!values.size) return AnnotationMode.ENABLE;
  const annotations = await page.getAnnotations({ intent: "display" });
  signal.throwIfAborted();
  for (const annotation of annotations) {
    const value = values.get(annotation.fieldName);
    if (value !== undefined && (annotation.checkBox || annotation.fieldType === "Tx")) {
      pdf.annotationStorage.setValue(annotation.id, { value });
    }
  }
  return AnnotationMode.ENABLE_STORAGE;
}
