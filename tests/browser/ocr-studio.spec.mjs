import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

test.beforeEach(async ({ context, baseURL }) => {
  // Block third-party scripts (including the site-wide support widget) and any uploads.
  await context.route(/^https?:/, route => {
    const request = route.request();
    return new URL(request.url()).origin === new URL(baseURL).origin && request.method() === "GET"
      ? route.continue() : route.abort();
  });
});

const button = (page, name) => page.getByRole("button", { name, exact: true });
const runs = page => page.evaluate(() =>
  JSON.parse(localStorage.getItem("creatorbench:tool-counts") || "{}")["ocr-studio"] ?? 0);

test("the sample runs English OCR locally and can be cancelled and restarted", async ({ page }) => {
  await page.goto("/tools/ocr-studio", { waitUntil: "networkidle" });
  const requests = [];
  page.context().on("request", request => {
    if (/^https?:/.test(request.url())) requests.push(new URL(request.url()));
  });
  await button(page, "Try sample").click();
  await button(page, "Recognize text").click();
  await button(page, "Cancel").click();
  await expect(page.getByText(/Recognition cancelled/)).toBeVisible();
  await button(page, "Recognize text").click();
  await expect(page.getByRole("textbox", { name: "Page 1 text" })).toHaveValue(/Pine Ridge/);
  expect(await runs(page)).toBe(0);
  const paths = requests.map(url => url.pathname);
  expect(paths).toContain("/ocr/worker.min.js");
  expect(paths).toContain("/ocr/eng.traineddata.gz");
  expect(paths.some(path => /^\/ocr\/tesseract-core-.*lstm\.wasm\.js$/.test(path))).toBe(true);
  expect(requests.filter(url => url.origin !== new URL(page.url()).origin)).toEqual([]);
});

async function raster(page, text, sideways = false) {
  const url = await page.evaluate(({ text, sideways }) => {
    const canvas = document.createElement("canvas");
    canvas.width = sideways ? 540 : 1200;
    canvas.height = sideways ? 1200 : 540;
    const ctx = canvas.getContext("2d");
    if (sideways) {
      ctx.translate(0, 1200);
      ctx.rotate(-Math.PI / 2);
    }
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 1200, 540);
    ctx.font = "bold 78px Arial";
    ctx.fillStyle = "#123456";
    ctx.fillText(text, 90, 210);
    return canvas.toDataURL();
  }, { text, sideways });
  return Buffer.from(url.split(",")[1], "base64");
}

async function download(page, name) {
  const [file] = await Promise.all([page.waitForEvent("download"), button(page, name).click()]);
  return readFile(await file.path());
}

test("universal drop reads a scanned PDF, preserves a blank page and exports reviewed pages in order", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const source = await PDFDocument.create();
  for (const title of ["Summer Report", "", "Winter Report"]) {
    const scan = source.addPage([400, 180]);
    if (title) scan.drawImage(await source.embedPng(await raster(page, title)), { width: 400, height: 180 });
  }
  const input = Buffer.from(await source.save());
  await page.locator('input[type="file"][accept*="application/pdf"]').first().setInputFiles({
    name: "seasons.pdf", mimeType: "application/pdf", buffer: input,
  });
  await page.getByRole("dialog").getByRole("button", { name: /OCR & Searchable PDF Studio/ }).click();
  await expect(page.getByText("seasons.pdf", { exact: true })).toBeVisible();
  await button(page, "Recognize text").click();
  const first = page.getByRole("textbox", { name: "Page 1 text" });
  await expect(first).toHaveValue("Summer Report");
  await first.fill("Summer Review");
  await button(page, "Next page").click();
  await expect(page.getByText(/No text detected/)).toBeVisible();
  await button(page, "Next page").click();
  const last = page.getByRole("textbox", { name: "Page 3 text" });
  await expect(last).toHaveValue("Winter Report");
  await last.fill("Annual summary");
  await page.getByLabel("Current page").selectOption("0");
  await expect(first).toHaveValue("Summer Review");
  expect(await runs(page)).toBe(0);
  expect((await download(page, "Download TXT")).toString()).toBe("Summer Review\n\f\n\n\f\nAnnual summary");
  const output = await download(page, "Searchable PDF");
  expect(await runs(page)).toBe(2);
  const task = getDocument({ data: new Uint8Array(output), useSystemFonts: true });
  const original = getDocument({ data: new Uint8Array(input) });
  try {
    const pdf = await task.promise;
    const scans = await original.promise;
    expect(pdf.numPages).toBe(3);
    const text = [];
    for (let i = 1; i <= 3; i++) {
      const sheet = await pdf.getPage(i);
      expect(sheet.view).toEqual([0, 0, 400, 180]);
      const { items } = await sheet.getTextContent();
      text.push(items.map(item => item.str).join("").trim());
      if (i === 1) {
        expect(items[0].transform[4]).toBeCloseTo(30, -1);
        expect(items[0].transform[5]).toBeCloseTo(110, -1);
      }
      const render = async page => {
        const { canvas, context } = pdf.canvasFactory.create(1200, 540);
        await page.render({ canvas, viewport: page.getViewport({ scale: 3 }) }).promise;
        return Buffer.from(context.getImageData(0, 0, 1200, 540).data);
      };
      const after = await render(sheet);
      const before = await render(await scans.getPage(i));
      expect(after.equals(before)).toBe(true);
    }
    expect(text).toEqual(["Summer Review", "", "Annual summary"]);
  } finally {
    await task.destroy();
    await original.destroy();
  }
});

test("narrow layout recovers from invalid files and rotates an image before reading", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/tools/ocr-studio", { waitUntil: "networkidle" });
  const picker = page.locator('main input[type="file"]');
  for (const [name, mimeType] of [["bad.pdf", "application/pdf"], ["bad.png", "image/png"]]) {
    await picker.setInputFiles({ name, mimeType, buffer: Buffer.from("broken") });
    await expect(page.getByRole("main").getByRole("alert")).toContainText(/valid/);
  }
  await picker.setInputFiles({
    name: "sideways.png", mimeType: "image/png", buffer: await raster(page, "River Valley", true),
  });
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  await button(page, "Rotate clockwise").click();
  await button(page, "Recognize text").click();
  const text = page.getByRole("textbox", { name: "Page 1 text" });
  await expect(text).toHaveValue("River Valley");
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  await text.fill("River ≥ Valley");
  await button(page, "Searchable PDF").click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("download TXT");
  await button(page, "Restore OCR").click();
  await expect(text).toHaveValue("River Valley");
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  expect(await runs(page)).toBe(0);
});
