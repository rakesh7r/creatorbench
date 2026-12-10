import assert from "node:assert/strict";
import { test } from "node:test";
import { decodePDFRawStream, degrees, PDFDocument, PDFRawStream } from "pdf-lib";
import {
  buildPdf, computePdfActionPreview, parsePageRange, pdfFilename, readPdf, splitPdfPages,
} from "../src/lib/pdf-studio.ts";
import { renderPdfPagePreview } from "../src/lib/pdf-preview.ts";

const settings = { title: "Creator kit", author: "J. García", numberPages: true };
const decoder = new TextDecoder();

async function makeSource(name, widths) {
  const document = await PDFDocument.create();
  widths.forEach((width, index) => {
    const page = document.addPage([width, 300]);
    page.setCropBox(10, 20, width - 20, 260);
    page.setRotation(degrees(index * 90));
    page.drawText(`Original ${index + 1}`, { x: 40, y: 100 });
  });
  const file = new File([await document.save()], name, { type: "application/pdf" });
  const source = await readPdf(file);
  assert.equal(source.bytes, file.size);
  return source;
}

function pageContent(page) {
  return page.node.Contents().asArray().map((ref) => {
    const stream = page.doc.context.lookup(ref, PDFRawStream);
    return decoder.decode(decodePDFRawStream(stream).decode());
  }).join("\n");
}

function hex(text) {
  return Buffer.from(text).toString("hex").toUpperCase();
}

test("imports and merges reordered, rotated, and duplicated pages with independent footers", async () => {
  const first = await makeSource("book.pdf", [200, 220]);
  const second = await makeSource("slides.pdf", [180]);
  assert.equal(first.name, "book.pdf");
  assert.deepEqual(first.pages, [
    { width: 180, height: 260, rotation: 0 },
    { width: 200, height: 260, rotation: 90 },
  ]);
  const edits = [
    { source: first, index: 1, rotation: 90 },
    { source: second, index: 0, rotation: 180 },
    { source: first, index: 1, rotation: 270 },
    { source: first, index: 1, rotation: 0 },
  ];

  const document = await PDFDocument.load(await buildPdf(edits, settings));
  assert.equal(document.getTitle(), settings.title);
  assert.equal(document.getAuthor(), settings.author);
  assert.deepEqual(document.getPages().map((page) => [page.getWidth(), page.getRotation().angle]), [
    [220, 90], [180, 180], [220, 270], [220, 0],
  ]);

  document.getPages().forEach((page, index) => {
    const content = pageContent(page);
    assert.ok(content.includes(hex(index === 1 ? "Original 1" : "Original 2")));
    assert.deepEqual(content.match(/<50616765[\dA-F]+>/g), [`<${hex(`Page ${index + 1} of 4`)}>`]);
    const matrices = [...content.matchAll(/^(.+) Tm$/gm)];
    const [a, b, c, d, x, y] = matrices.at(-1)[1].split(" ").map(Number);
    assert.deepEqual([a, b, c, d].map((value) => Math.round(value) || 0), [
      [0, 1, -1, 0], [-1, 0, 0, -1], [0, -1, 1, 0], [1, 0, 0, 1],
    ][index]);
    assert.equal([x, y, x, y][index], [195, 265, 25, 35][index]);
  });

  assert.equal(first.document.getPage(1).getRotation().angle, 90);
});

test("validates ranges, extracts in organizer order, and splits consecutive groups", async () => {
  const source = await makeSource("book.pdf", [170, 180, 190, 200, 210]);
  const pages = source.pages.map(({ rotation }, index) => ({ source, index, rotation }));
  const range = parsePageRange("5, 2 - 3, 2", pages.length);
  assert.deepEqual(range, [1, 2, 4]);
  for (const value of ["", "1,", "0", "3-2", "3-6", "1.2", "999999999999999999999999"]) {
    assert.throws(() => parsePageRange(value, pages.length));
  }
  const extracted = await PDFDocument.load(await buildPdf(range.map((index) => pages[index]), {
    ...settings, numberPages: false,
  }));
  assert.deepEqual(extracted.getPages().map((page) => page.getWidth()), [180, 190, 210]);
  assert.ok(!pageContent(extracted.getPage(0)).includes(hex("Page ")));
  const groups = splitPdfPages(pages, 2);
  assert.deepEqual(groups.map((group) => group.map(({ index }) => index)), [[0, 1], [2, 3], [4]]);
  const last = await PDFDocument.load(await buildPdf(groups[2], settings));
  assert.ok(pageContent(last.getPage(0)).includes(hex("Page 1 of 1")));
  assert.throws(() => splitPdfPages(pages, 0));
  await assert.rejects(buildPdf([], settings), /at least one page/);
  assert.equal(pdfFilename(" Launch/pack.PDF ", 2), "Launch_pack-part-2.pdf");
  assert.equal(pdfFilename(""), "document.pdf");
  await assert.rejects(readPdf(new File(["bad input"], "bad.pdf")), /could not be read/);
});

const organizerPages = [false, true, true, false, true].map((selected) => ({ selected }));
const excluded = {
  included: false, partIndex: null, partNumber: null,
  outputPageNumber: null, outputPageTotal: null, footerLabel: null,
};

function included(partNumber, outputPageNumber, outputPageTotal, footerLabel) {
  return {
    included: true, partIndex: partNumber - 1, partNumber,
    outputPageNumber, outputPageTotal, footerLabel,
  };
}

test("plans merge output for every organizer page with optional footers", () => {
  const pages = organizerPages.slice(0, 2);
  for (const numberPages of [false, true]) {
    assert.deepEqual(computePdfActionPreview(pages, { mode: "merge", numberPages }), {
      pages: [
        included(1, 1, 2, numberPages ? "Page 1 of 2" : null),
        included(1, 2, 2, numberPages ? "Page 2 of 2" : null),
      ],
      includedCount: 2, partCount: 1, rangeError: null,
      partSummaries: [{ partNumber: 1, pageCount: 2 }],
    });
  }
});

test("plans selected pages and parsed ranges in organizer order", () => {
  const expected = {
    pages: [
      excluded, included(1, 1, 3, "Page 1 of 3"), included(1, 2, 3, "Page 2 of 3"),
      excluded, included(1, 3, 3, "Page 3 of 3"),
    ],
    includedCount: 3, partCount: 1, rangeError: null,
    partSummaries: [{ partNumber: 1, pageCount: 3 }],
  };
  const options = { mode: "extract", extractBy: "selection", numberPages: true };
  assert.deepEqual(computePdfActionPreview(organizerPages, options), expected);

  const unselected = organizerPages.map(() => ({ selected: false }));
  assert.deepEqual(computePdfActionPreview(unselected, options), {
    pages: Array(5).fill(excluded), includedCount: 0, partCount: 0, rangeError: null, partSummaries: [],
  });
  assert.deepEqual(computePdfActionPreview(unselected, { ...options, extractBy: "range", range: "5, 2-3" }), expected);
});

test("marks all pages excluded for empty ranges, invalid ranges, and invalid chunk sizes", () => {
  const expected = {
    pages: Array(5).fill(excluded), includedCount: 0, partCount: 0, partSummaries: [],
  };
  const options = { mode: "extract", extractBy: "range", numberPages: true };
  for (const [range, rangeError] of [
    ["", "Enter page numbers or ranges separated by commas."],
    ["1, 6", "Use ascending ranges between 1 and 5."],
  ]) {
    assert.deepEqual(computePdfActionPreview(organizerPages, { ...options, range }), { ...expected, rangeError });
  }
  for (const chunkSize of [0, 1.5]) {
    assert.deepEqual(computePdfActionPreview(organizerPages, { mode: "split", chunkSize, numberPages: true }), {
      ...expected, rangeError: "Enter a positive whole number of pages.",
    });
  }
});

test("plans exact and uneven splits with per-part page numbers and totals", () => {
  const expected = {
    pages: [
      included(1, 1, 2, "Page 1 of 2"), included(1, 2, 2, "Page 2 of 2"),
      included(2, 1, 2, "Page 1 of 2"), included(2, 2, 2, "Page 2 of 2"),
    ],
    includedCount: 4, partCount: 2, rangeError: null,
    partSummaries: [{ partNumber: 1, pageCount: 2 }, { partNumber: 2, pageCount: 2 }],
  };
  const options = { mode: "split", chunkSize: 2, numberPages: true };
  assert.deepEqual(computePdfActionPreview(organizerPages.slice(0, 4), options), expected);
  assert.deepEqual(computePdfActionPreview(organizerPages, options), {
    ...expected,
    pages: [...expected.pages, included(3, 1, 1, "Page 1 of 1")],
    includedCount: 5, partCount: 3,
    partSummaries: [...expected.partSummaries, { partNumber: 3, pageCount: 1 }],
  });
});

test("retains the original file bytes for previewing", async () => {
  const document = await PDFDocument.create();
  document.addPage();
  const bytes = await document.save();
  const source = await readPdf(new File([bytes], "preview.pdf", { type: "application/pdf" }));
  assert.ok(source.data instanceof Uint8Array);
  assert.deepEqual(source.data, bytes);
});

test("loads the preview module in Node without loading PDF.js", async () => {
  await assert.rejects(renderPdfPagePreview({
    sourceKey: "preview", data: new Uint8Array(), pageIndex: 0, rotation: 0, maxWidth: 100, maxHeight: 100,
  }), /only available in the browser/);
});
