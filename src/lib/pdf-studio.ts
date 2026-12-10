import {
  degrees, EncryptedPDFError, PDFArray, PDFDocument, PDFName, rgb, StandardFonts,
  type PDFFont, type PDFPage,
} from "pdf-lib";

export interface PdfSource {
  document: PDFDocument;
  data: Uint8Array;
  name: string;
  bytes: number;
  pages: { width: number; height: number; rotation: number }[];
}

export interface PdfPageEdit {
  source: PdfSource;
  index: number;
  rotation: number;
}

interface PdfOptions {
  title: string;
  author: string;
  numberPages: boolean;
}

export function normalizeRotation(angle: number): number {
  return ((angle % 360) + 360) % 360;
}

export async function readPdf(file: File): Promise<PdfSource> {
  let document: PDFDocument;
  let data: Uint8Array;
  try {
    data = new Uint8Array(await file.arrayBuffer());
    document = await PDFDocument.load(data, {
      updateMetadata: false,
      throwOnInvalidObject: true,
    });
  } catch (error) {
    throw new Error(error instanceof EncryptedPDFError
      ? "Encrypted PDFs are unsupported. Open an unlocked copy."
      : "This file could not be read as a PDF.");
  }
  const pages = document.getPages().map((page) => {
    const { width, height } = page.getCropBox();
    return { width, height, rotation: normalizeRotation(page.getRotation().angle) };
  });
  if (!pages.length) throw new Error("This PDF has no pages.");
  return { document, data, name: file.name, bytes: file.size, pages };
}

export function parsePageRange(expression: string, pageCount: number): number[] {
  const selected = new Set<number>();
  for (const part of expression.split(",")) {
    const match = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(part.trim());
    if (!match) throw new Error("Enter page numbers or ranges separated by commas.");
    const start = Number(match[1]);
    const end = Number(match[2] ?? match[1]);
    if (start < 1 || end < start || end > pageCount) {
      throw new Error(`Use ascending ranges between 1 and ${pageCount}.`);
    }
    for (let page = start; page <= end; page++) selected.add(page - 1);
  }
  return [...selected].sort((a, b) => a - b);
}

export function splitPdfPages<T>(pages: readonly T[], size: number): T[][] {
  if (!Number.isSafeInteger(size) || size < 1) {
    throw new Error("Enter a positive whole number of pages.");
  }
  const groups: T[][] = [];
  for (let start = 0; start < pages.length; start += size) {
    groups.push(pages.slice(start, start + size));
  }
  return groups;
}

export type PdfActionPreviewOptions = { numberPages: boolean } & (
  | { mode: "merge" }
  | { mode: "extract"; extractBy: "selection" }
  | { mode: "extract"; extractBy: "range"; range: string }
  | { mode: "split"; chunkSize: number }
);

export interface PdfActionPreviewPage {
  included: boolean;
  partIndex: number | null;
  partNumber: number | null;
  outputPageNumber: number | null;
  outputPageTotal: number | null;
  footerLabel: string | null;
}

export interface PdfActionPreview {
  pages: PdfActionPreviewPage[];
  includedCount: number;
  partCount: number;
  rangeError: string | null;
  partSummaries: { partNumber: number; pageCount: number }[];
}

export function computePdfActionPreview(
  pages: readonly { selected: boolean }[],
  options: PdfActionPreviewOptions,
): PdfActionPreview {
  const indexes = pages.map((_, index) => index);
  let parts: number[][] = [];
  let rangeError: string | null = null;
  try {
    switch (options.mode) {
      case "merge":
        parts = [indexes];
        break;
      case "extract": {
        const included = options.extractBy === "range"
          ? parsePageRange(options.range, pages.length)
          : indexes.filter((index) => pages[index].selected);
        if (included.length) parts = [included];
        break;
      }
      case "split":
        parts = splitPdfPages(indexes, options.chunkSize);
        break;
    }
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    rangeError = error.message;
  }

  const previewPages = indexes.map<PdfActionPreviewPage>(() => ({
    included: false, partIndex: null, partNumber: null,
    outputPageNumber: null, outputPageTotal: null, footerLabel: null,
  }));
  let includedCount = 0;
  const partSummaries = parts.map((part, partIndex) => {
    const partNumber = partIndex + 1;
    includedCount += part.length;
    part.forEach((pageIndex, index) => {
      previewPages[pageIndex] = {
        included: true, partIndex, partNumber,
        outputPageNumber: index + 1, outputPageTotal: part.length,
        footerLabel: options.numberPages ? `Page ${index + 1} of ${part.length}` : null,
      };
    });
    return { partNumber, pageCount: part.length };
  });
  return { pages: previewPages, includedCount, partCount: parts.length, rangeError, partSummaries };
}

function stampFooter(page: PDFPage, label: string, font: PDFFont) {
  const media = page.getMediaBox();
  const crop = page.getCropBox();
  const left = Math.max(media.x, crop.x);
  const bottom = Math.max(media.y, crop.y);
  const right = Math.min(media.x + media.width, crop.x + crop.width);
  const top = Math.min(media.y + media.height, crop.y + crop.height);
  const angle = normalizeRotation(page.getRotation().angle);
  const sideways = angle === 90 || angle === 270;
  const width = sideways ? top - bottom : right - left;
  const height = sideways ? right - left : top - bottom;
  const size = Math.min(10, width / (font.widthOfTextAtSize(label, 1) + 4), height / 5);
  if (size <= 0) throw new Error("A page has no visible area for the footer.");

  // Isolate the content array before appending a stamp to pages that share it.
  const contents = page.node.Contents();
  if (contents instanceof PDFArray) page.node.set(PDFName.Contents, contents.clone());

  const textWidth = font.widthOfTextAtSize(label, size);
  const inset = (width - textWidth) / 2;
  const baseline = Math.min(15, height / 4);
  function position(x: number, y: number) {
    switch (angle) {
      case 90: return { x: right - y, y: bottom + x };
      case 180: return { x: right - x, y: top - y };
      case 270: return { x: left + y, y: top - x };
      default: return { x: left + x, y: bottom + y };
    }
  }
  const rotate = degrees(angle);
  page.drawRectangle({
    ...position(inset - size, baseline - size / 3),
    width: textWidth + 2 * size,
    height: 1.4 * size,
    color: rgb(1, 1, 1),
    rotate,
  });
  page.drawText(label, { ...position(inset, baseline), size, font, rotate, color: rgb(0, 0, 0) });
}

export async function buildPdf(pages: readonly PdfPageEdit[], options: PdfOptions): Promise<Uint8Array> {
  if (!pages.length) throw new Error("Add at least one page to export.");
  const document = await PDFDocument.create();
  if (options.title.trim()) document.setTitle(options.title.trim());
  if (options.author.trim()) document.setAuthor(options.author.trim());
  const font = options.numberPages ? await document.embedFont(StandardFonts.Helvetica) : null;

  // Batch each source's copies so shared fonts and images stay shared in the output.
  const bySource = new Map<PdfSource, { index: number; position: number }[]>();
  pages.forEach(({ source, index }, position) => {
    const entries = bySource.get(source) ?? [];
    entries.push({ index, position });
    bySource.set(source, entries);
  });
  const copies: PDFPage[] = [];
  for (const [source, entries] of bySource) {
    const copied = await document.copyPages(source.document, entries.map(({ index }) => index));
    entries.forEach(({ position }, index) => { copies[position] = copied[index]; });
  }
  copies.forEach((page, position) => {
    document.addPage(page);
    page.setRotation(degrees(normalizeRotation(pages[position].rotation)));
    if (font) stampFooter(page, `Page ${position + 1} of ${pages.length}`, font);
  });
  return document.save();
}

export function pdfFilename(name: string, part?: number): string {
  const base = name.trim().replace(/\.pdf$/i, "").replace(/[<>:"/\\|?*\p{Cc}]/gu, "_")
    .replace(/[. ]+$/, "") || "document";
  return `${base}${part === undefined ? "" : `-part-${part}`}.pdf`;
}
