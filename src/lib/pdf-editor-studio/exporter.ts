import { PDFArray, PDFDocument, PDFName, degrees, type PDFPage } from "pdf-lib";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { writeFields, type FormValues } from "./form-filler";
import { paintMarks } from "./marks";
import { canvasBytes, openRenderer, renderPage, setPreviewFields, type EditorPage, type Source } from "./renderer";

export type ExportOptions = {
  trueRedact: boolean;
  dpi: 150 | 200 | 300;
  compress: boolean;
  quality: number;
};

async function rasterPage(
  page: EditorPage, pdf: PDFDocumentProxy, options: ExportOptions, signal: AbortSignal, previewValues?: FormValues,
) {
  const renderedPage = await pdf.getPage(page.index + 1);
  const viewport = renderedPage.getViewport({ scale: 1, rotation: page.rotation });
  const annotationMode = previewValues && await setPreviewFields(pdf, renderedPage, previewValues, signal);
  const canvas = await renderPage(renderedPage, page.rotation, options.dpi / 72, signal, annotationMode);
  try {
    await paintMarks(canvas, page.marks, viewport.width, false, signal);
    const data = await canvasBytes(canvas, options.compress ? "image/jpeg" : "image/png", options.quality);
    signal.throwIfAborted();
    return { data, width: viewport.width, height: viewport.height };
  } finally {
    canvas.width = canvas.height = 0;
  }
}

export async function estimateCompression(
  pages: readonly EditorPage[], options: ExportOptions, values: ReadonlyMap<Source, FormValues>, signal: AbortSignal,
) {
  const sampleCount = Math.min(pages.length, 3);
  let size = 0;
  for (let i = 0; i < sampleCount; i++) {
    const page = pages[Math.floor((i + 0.5) * pages.length / sampleCount)];
    const { data } = await rasterPage(page, page.source.pdf, options, signal, values.get(page.source));
    size += data.byteLength;
  }
  return Math.round((size / sampleCount + 440) * pages.length + 800);
}

async function stampPage(output: PDFDocument, copy: PDFPage, page: EditorPage, signal: AbortSignal) {
  if (!page.marks.length) return;
  const original = await page.source.pdf.getPage(page.index + 1);
  const viewport = original.getViewport({ scale: 1, rotation: page.rotation });
  const scale = Math.min(3, 4096 / Math.max(viewport.width, viewport.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(viewport.width * scale));
  canvas.height = Math.max(1, Math.ceil(viewport.height * scale));
  try {
    await paintMarks(canvas, page.marks, viewport.width, false, signal);
    const image = await output.embedPng(await canvasBytes(canvas, "image/png"));
    const [x, y] = viewport.convertToPdfPoint(0, viewport.height);
    const [rightX, rightY] = viewport.convertToPdfPoint(viewport.width, viewport.height);
    const [topX, topY] = viewport.convertToPdfPoint(0, 0);
    const contents = copy.node.Contents();
    if (contents instanceof PDFArray) copy.node.set(PDFName.Contents, contents.clone());
    copy.drawImage(image, {
      x, y, rotate: degrees(page.rotation),
      width: Math.hypot(rightX - x, rightY - y), height: Math.hypot(topX - x, topY - y),
    });
  } finally {
    canvas.width = canvas.height = 0;
  }
}

export async function exportPdf(
  pages: readonly EditorPage[],
  protectedSources: ReadonlySet<Source>,
  options: ExportOptions,
  formValues: ReadonlyMap<Source, FormValues>,
  signal: AbortSignal,
) {
  if (!pages.length) throw new Error("Select at least one page to export.");
  const output = await PDFDocument.create();
  const bySource = new Map<Source, EditorPage[]>();
  for (const page of pages) {
    const group = bySource.get(page.source) ?? [];
    group.push(page);
    bySource.set(page.source, group);
  }
  const copies = new Map<EditorPage, PDFPage>();
  const renderers = new Map<Source, PDFDocumentProxy>();
  const closeRenderers: (() => void)[] = [];
  try {
    for (const [source, group] of bySource) {
      signal.throwIfAborted();
      // A source's resources and annotation references may be shared between pages.
      const hasRedactions = protectedSources.has(source) || group.some(({ marks }) => marks.some(({ kind }) => kind === "redaction"));
      let raster = options.compress || (options.trueRedact && hasRedactions);
      const values = formValues.get(source);
      const edited = values?.size
        ? await PDFDocument.load(source.data, { updateMetadata: false })
        : undefined;
      if (edited && values) writeFields(edited, values);
      const updatedBytes = edited && await edited.save({ updateFieldAppearances: false });
      if (!raster) {
        const vector = edited ?? await PDFDocument.load(source.data, { updateMetadata: false });
        try {
          vector.getForm().flatten({ updateFieldAppearances: false });
        } catch {
          // Some PDFs have widgets without usable appearances. Render their visible state instead.
          raster = true;
        }
        if (!raster) {
          const copied = await output.copyPages(vector, group.map(({ index }) => index));
          group.forEach((page, index) => copies.set(page, copied[index]));
        }
      }
      if (raster && updatedBytes) {
        const renderer = await openRenderer(updatedBytes, signal);
        renderers.set(source, renderer.pdf);
        closeRenderers.push(renderer.close);
      }
    }
    for (const page of pages) {
      signal.throwIfAborted();
      const copy = copies.get(page);
      if (copy) {
        output.addPage(copy);
        copy.setRotation(degrees(page.rotation));
        await stampPage(output, copy, page, signal);
      } else {
        const { data, width, height } = await rasterPage(page, renderers.get(page.source) ?? page.source.pdf, options, signal);
        const image = await (options.compress ? output.embedJpg(data) : output.embedPng(data));
        output.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
      }
    }
    signal.throwIfAborted();
    output.setProducer("LocalKit PDF Editor Studio");
    return new Blob([new Uint8Array(await output.save())], { type: "application/pdf" });
  } finally {
    closeRenderers.forEach((close) => close());
  }
}
