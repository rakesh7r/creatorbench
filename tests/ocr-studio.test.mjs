import assert from "node:assert/strict";
import { test } from "node:test";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { exportPdf, exportText } from "../src/lib/ocr-studio/index.ts";

test("TXT keeps corrections, line breaks and blank pages in reading order", async () => {
  const text = exportText([{ text: "Café\nRevised" }, { text: "" }, { text: "Last" }]);
  assert.equal(await text.text(), "Café\nRevised\n\f\n\n\f\nLast");
});

const green = new Blob([Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAABHNCSVQICAgIfAhkiAAAAAFzUkdCAK7OHOkAAAANSURBVAiZYzh6r+U/AAe6Aycy/TKbAAAAAElFTkSuQmCC",
  "base64",
)]);
const sheet = { width: 300, height: 160, image: green, lines: [], text: "" };

test("corrected words occupy the scan boxes without painting over the page", async () => {
  const pdf = await exportPdf([{
    ...sheet, text: "First year", lines: [[
      { x0: 20, x1: 65, y0: 40, y1: 60 },
      { x0: 120, x1: 160, y0: 40, y1: 60 },
    ]],
  }]);
  const task = getDocument({ data: await pdf.arrayBuffer(), useSystemFonts: true });
  try {
    const doc = await task.promise;
    const page = await doc.getPage(1);
    const { items } = await page.getTextContent();
    const words = items.filter(item => item.str.trim());
    assert.deepEqual(words.map(item => item.str.trim()), ["First", "year"]);
    assert.deepEqual(words.map(item => Math.round(item.transform[4])), [20, 120]);
    assert.deepEqual(words.map(item => Math.round(item.width)), [45, 40]);
    assert.ok(Math.abs(words[0].transform[5] - 100) < 5);
    const viewport = page.getViewport({ scale: 1 });
    const { canvas, context } = doc.canvasFactory.create(300, 160);
    await page.render({ canvas, viewport }).promise;
    const pixels = context.getImageData(0, 0, 300, 160).data;
    assert.ok(pixels.every((channel, i) => channel === [197, 222, 132, 255][i % 4]));
  } finally {
    await task.destroy();
  }
});

test("replacing lines, adding text to a blank scan and leaving a page blank preserve page order", async () => {
  const pdf = await exportPdf([
    { ...sheet, text: "Corrected booking reference\nItem 17", lines: [[{ x0: 15, x1: 170, y0: 20, y1: 32 }]] },
    sheet,
    { ...sheet, text: "Typed by hand" },
  ]);
  const task = getDocument({ data: await pdf.arrayBuffer(), useSystemFonts: true });
  try {
    const doc = await task.promise;
    const texts = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const { items } = await (await doc.getPage(i)).getTextContent();
      texts.push(items.map(item => item.str).join(" ").replace(/\s+/g, " ").trim());
    }
    assert.deepEqual(texts, ["Corrected booking reference Item 17", "", "Typed by hand"]);
  } finally {
    await task.destroy();
  }
});

test("a PDF encoding error identifies the page and points to lossless TXT", async () => {
  await assert.rejects(exportPdf([sheet, { ...sheet, text: "Range ≥ 90" }]), /page 2.*≥.*TXT/i);
});

test("short replacement words stay separated in tightly spaced scans", async () => {
  const pdf = await exportPdf([{ ...sheet, text: "Test ok", lines: [[
    { x0: 15, y0: 20, x1: 112, y1: 36 }, { x0: 116, y0: 20, x1: 170, y1: 36 },
  ]] }]);
  const task = getDocument({ data: await pdf.arrayBuffer(), useSystemFonts: true });
  try {
    const doc = await task.promise;
    const { items } = await (await doc.getPage(1)).getTextContent();
    assert.equal(items.map(item => item.str).join(""), "Test ok");
  } finally {
    await task.destroy();
  }
});

test("removing a stray line keeps the next line at its scanned position", async () => {
  const pdf = await exportPdf([{ ...sheet, original: "noise\nKeep", text: "Keep", lines: [
    [{ x0: 5, y0: 10, x1: 42, y1: 20 }], [{ x0: 80, y0: 90, x1: 122, y1: 110 }],
  ] }]);
  const task = getDocument({ data: await pdf.arrayBuffer(), useSystemFonts: true });
  try {
    const doc = await task.promise;
    const { items } = await (await doc.getPage(1)).getTextContent();
    assert.equal(Math.round(items[0].transform[4]), 80);
    assert.ok(Math.abs(items[0].transform[5] - 50) < 5);
  } finally {
    await task.destroy();
  }
});
