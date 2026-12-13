import { test, expect } from "./local-studio.mjs";
import { readFile } from "node:fs/promises";

const route = "/tools/image-to-vector";

const runs = page => page.evaluate(() =>
  JSON.parse(localStorage.getItem("creatorbench:tool-counts") || "{}")["image-to-vector"] ?? 0);

async function artwork(page, type = "png") {
  const mimeType = "image/" + type;
  const data = await page.evaluate(mime => {
    const canvas = document.createElement("canvas");
    canvas.width = 120;
    canvas.height = 80;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ef4433";
    ctx.fillRect(10, 10, 40, 60);
    ctx.clearRect(20, 20, 20, 40);
    ctx.fillStyle = "#123456";
    ctx.fillRect(70, 10, 40, 60);
    return canvas.toDataURL(mime).split(",")[1];
  }, mimeType);
  return { name: "badge." + type, mimeType, buffer: Buffer.from(data, "base64") };
}

async function download(page) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download SVG" }).click(),
  ]);
  expect(file.suggestedFilename()).toMatch(/\.svg$/);
  return readFile(await file.path(), "utf8");
}

test("universal drop traces locally and downloads recolored geometry with transparent holes", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await page.locator('input[accept*="image/*"]').first().setInputFiles(await artwork(page));
  await page.getByRole("dialog").getByRole("button", { name: /Image-to-Vector Studio/ }).click();
  await expect(page.getByText("badge.png", { exact: true })).toBeVisible();
  await page.getByLabel("Replace #ef4433").fill("#00cc66");
  expect(await runs(page)).toBe(0);
  const svg = await download(page);
  expect(await runs(page)).toBe(1);
  expect(svg).not.toMatch(/<image|href|url\(|data:|<script|<foreignObject/i);
  const result = await page.evaluate(async source => {
    const root = new DOMParser().parseFromString(source, "image/svg+xml").documentElement;
    const img = new Image();
    img.src = "data:image/svg+xml," + encodeURIComponent(source);
    await img.decode();
    const ctx = document.createElement("canvas").getContext("2d");
    ctx.drawImage(img, 0, 0);
    const pixel = x => Array.from(ctx.getImageData(x, 40, 1, 1).data);
    return {
      viewBox: root.getAttribute("viewBox"),
      geometry: [...root.children].map(path => [path.localName, path.getTotalLength() > 0]),
      pixels: [pixel(0), pixel(15), pixel(30), pixel(90)],
    };
  }, svg);
  expect(result.viewBox).toBe("0 0 120 80");
  expect(result.geometry).toEqual([["path", true], ["path", true]]);
  expect(result.pixels).toEqual([[0, 0, 0, 0], [0, 204, 102, 255], [0, 0, 0, 0], [18, 52, 86, 255]]);
});

test("sample supports comparison, zooming and selecting one path, then retraces in monochrome", async ({ page }) => {
  await page.goto(route);
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await page.getByLabel("Comparison split").fill("30");
  await page.getByLabel("Zoom in").click();
  await expect(page.getByRole("button", { name: "200%" })).toBeVisible();
  await page.getByRole("button", { name: "Vector", exact: true }).click();
  await page.getByLabel("Next path").click();
  await page.getByLabel("Selected path fill").fill("#7711aa");
  expect((await download(page)).match(/fill="#7711aa"/g)).toHaveLength(1);
  await page.getByRole("button", { name: "Monochrome" }).click();
  await page.getByLabel("Threshold").fill("100");
  await page.getByLabel("Curve smoothing").fill("0");
  await page.getByLabel("Noise removal").fill("7");
  const svg = await download(page);
  expect(svg).toContain('viewBox="0 0 720 720"');
  expect([...new Set([...svg.matchAll(/fill="([^"]+)"/g)].map(match => match[1]))]).toEqual(["#000000"]);
  expect(svg).not.toMatch(/d="[^"]*[Cc]/);
  expect(await runs(page)).toBe(2);
});

test("invalid images cannot export an old trace and the sample recovers on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto(route);
  await page.getByRole("button", { name: "Switch to light theme" }).click();
  const save = page.getByRole("button", { name: "Download SVG" });
  await expect(save).toBeEnabled();
  const input = page.getByLabel("Source image");
  await input.setInputFiles(await artwork(page, "jpeg"));
  await expect(page.getByText("badge.jpeg")).toBeVisible();
  await expect(save).toBeEnabled();
  await input.setInputFiles(await artwork(page, "webp"));
  await expect(page.getByText("badge.webp")).toBeVisible();
  await expect(save).toBeEnabled();
  await page.getByLabel("Noise removal").fill("12");
  await input.setInputFiles({ name: "bad.png", mimeType: "image/png", buffer: Buffer.from("<svg onload='alert(1)'/>") });
  await expect(page.locator("main").getByRole("alert")).toContainText("PNG, JPEG or WebP");
  await expect(save).toBeDisabled();
  await page.getByRole("button", { name: "Use sample" }).click();
  await expect(save).toBeEnabled();
  await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
  expect(await runs(page)).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  expect(await download(page)).toContain('viewBox="0 0 720 720"');
});

test("a blank trace explains how to recover and cannot download", async ({ page }) => {
  await page.goto(route);
  await page.getByRole("button", { name: "Monochrome" }).click();
  await page.getByLabel("Threshold").fill("1");
  await expect(page.locator("main").getByRole("alert")).toContainText("Raise the threshold");
  await expect(page.getByRole("button", { name: "Download SVG" })).toBeDisabled();
  await page.getByLabel("Threshold").fill("145");
  await expect(page.getByRole("button", { name: "Download SVG" })).toBeEnabled();
  expect(await runs(page)).toBe(0);
});

test("a failed replacement can be dismissed without losing edited fills", async ({ page }) => {
  await page.goto(route, { waitUntil: "networkidle" });
  const input = page.getByLabel("Source image");
  await input.setInputFiles(await artwork(page));
  await page.getByLabel("Replace #ef4433").fill("#00cc66");
  await input.setInputFiles({ name: "bad.png", mimeType: "image/png", buffer: Buffer.from("corrupt") });
  await expect(page.getByRole("button", { name: "Download SVG" })).toBeDisabled();
  await page.getByRole("button", { name: "Keep previous image" }).click({ timeout: 2000 });
  expect(await download(page)).toContain('fill="#00cc66"');
});
