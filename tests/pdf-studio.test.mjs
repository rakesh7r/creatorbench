import assert from "node:assert/strict";
import { test } from "node:test";
import { decodePDFRawStream, degrees, PDFDocument, PDFRawStream } from "pdf-lib";
import { buildPdf, parsePageRange, pdfFilename, readPdf, splitPdfPages } from "../src/lib/pdf-studio.ts";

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
