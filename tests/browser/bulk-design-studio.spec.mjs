import { execFileSync } from "node:child_process";
import { PDFDocument, PDFName, PDFRawStream } from "pdf-lib";
import { readFileSync } from "node:fs";
import { test, expect } from "./local-studio.mjs";

const url = "/tools/bulk-design-studio";
const button = (page, name) => page.getByRole("button", { name, exact: true });

test("the sample previews each record and invalid edits recover through field assignment", async ({ page }) => {
  await page.goto(url, { waitUntil: "networkidle" });
  const preview = page.getByRole("img", { name: /Design preview/ });
  await expect(preview).toHaveAccessibleName(/Amara Chen/);
  await button(page, "Next record").click();
  await expect(preview).toHaveAccessibleName(/Ravi Patel/);
  const csv = page.getByLabel("Roster CSV");
  await csv.fill("Name,Name\nJo,A");
  await expect(page.locator("main").getByRole("alert")).toContainText("Duplicate");
  await expect(preview).toHaveCount(0);
  await csv.fill('Person,Project\n"Reyes, Ana",Mosaic');
  await expect(page.locator("main").getByRole("alert")).toContainText("name column");
  await page.getByLabel("Name column").selectOption("Person");
  await page.getByLabel("Detail column").selectOption("Project");
  await expect(preview).toHaveAccessibleName(/Reyes, Ana.*Mosaic/);
  await button(page, "Load sample").click();
  await expect(preview).toHaveAccessibleName(/Amara Chen/);
});

async function download(page, name) {
  const [file] = await Promise.all([page.waitForEvent("download"), button(page, name).click()]);
  return file;
}

const previewData = (page, type = "image/png") => page.locator("main canvas[role=img]")
  .evaluate((canvas, type) => canvas.toDataURL(type, 0.96).split(",")[1], type)
  .then(data => Buffer.from(data, "base64"));

test("custom art and a local logo reach the selected full-resolution PNG", async ({ page }) => {
  await page.goto(url, { waitUntil: "networkidle" });
  await page.getByLabel("Preview record").selectOption("1");
  const original = await previewData(page);
  expect(original.readUInt32BE(16)).toBe(2400);
  expect(original.readUInt32BE(20)).toBe(1680);
  await button(page, "Design").click();
  await button(page, "Spotlight").click();
  await page.getByLabel("Headline").fill("Featured artist");
  await page.getByLabel("Name type").selectOption("mono");
  await page.getByLabel("Vertical position").press("ArrowRight");
  await page.getByLabel("Paper color").fill("#fff000");
  const edited = await previewData(page);
  expect(edited.readUInt32BE(16)).toBe(edited.readUInt32BE(20));
  expect(await page.locator("main canvas[role=img]").evaluate(c =>
    Array.from(c.getContext("2d").getImageData(10, 10, 1, 1).data))).toEqual([255, 240, 0, 255]);
  await page.locator('input[accept*="image/png"]').setInputFiles({
    name: "logo.png", mimeType: "image/png", buffer: original,
  });
  await expect(button(page, "Remove logo")).toBeVisible();
  const art = await previewData(page);
  expect(art.equals(edited)).toBe(false);
  const png = await download(page, "Save PNG");
  expect(png.suggestedFilename()).toBe("Ravi-Patel.png");
  expect(readFileSync(await png.path()).equals(art)).toBe(true);
});

const roster = {
  name: "team.csv", mimeType: "text/csv",
  buffer: Buffer.from('Name,Course\n../Sam,History\nsam,"Arts, Visual"\nCON,Math'),
};

test("universal drop routes a roster and an imported CSV replaces it", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const [picker] = await Promise.all([page.waitForEvent("filechooser"), page.getByText("Drop anything").click()]);
  await picker.setFiles(roster);
  await page.getByRole("button", { name: /Bulk Design & Certificate Studio Personalize/ }).click();
  await expect(page.getByLabel("Roster CSV")).toHaveValue(roster.buffer.toString());
  const [importer] = await Promise.all([page.waitForEvent("filechooser"), button(page, "Import CSV").click()]);
  await importer.setFiles({ ...roster, buffer: Buffer.from("Name\nLola") });
  await expect(page.getByRole("img", { name: /Design preview/ })).toHaveAccessibleName(/Lola/);
});

test("the ZIP and combined PDF contain every reviewed design in roster order", async ({ page }) => {
  await page.goto(url, { waitUntil: "networkidle" });
  await page.getByLabel("Roster CSV").fill(roster.buffer.toString());
  const names = ["Sam.png", "sam-2.png", "_CON.png"];
  const zipPath = await (await download(page, "Download ZIP")).path();
  expect(execFileSync("unzip", ["-Z1", zipPath], { encoding: "utf8" }).trim().split("\n")).toEqual(names);
  const pdf = await PDFDocument.load(readFileSync(await (await download(page, "Combined PDF")).path()));
  expect(pdf.getPageCount()).toBe(3);
  for (const [i, name] of names.entries()) {
    await page.getByLabel("Preview record").selectOption(String(i));
    await expect(page.getByText(name, { exact: true })).toBeVisible();
    const png = execFileSync("unzip", ["-p", zipPath, name], { maxBuffer: 8_000_000 });
    expect(png.equals(await previewData(page))).toBe(true);
    const sheet = pdf.getPage(i);
    expect(sheet.getSize()).toEqual({ width: 720, height: 504 });
    const images = sheet.node.Resources().lookup(PDFName.of("XObject")).values();
    expect(images).toHaveLength(1);
    const jpeg = pdf.context.lookup(images[0], PDFRawStream).getContents();
    expect(Buffer.from(jpeg).equals(await previewData(page, "image/jpeg"))).toBe(true);
  }
});

test("only completed exports count and cancelling a batch allows a retry", async ({ page }) => {
  await page.goto(url, { waitUntil: "networkidle" });
  const downloads = [];
  page.on("download", file => downloads.push(file.suggestedFilename()));
  const runs = () => page.evaluate(() =>
    JSON.parse(localStorage.getItem("creatorbench:tool-counts") || "{}")["bulk-design-studio"] ?? 0);
  await page.getByLabel("Roster CSV").fill("Name\n" + "Sam\n".repeat(50));
  await button(page, "Download ZIP").click();
  await expect(page.getByRole("progressbar")).toBeVisible();
  await button(page, "Cancel export").click();
  await expect(button(page, "Save PNG")).toBeEnabled();
  expect(await runs()).toBe(0);
  await download(page, "Save PNG");
  expect(downloads).toEqual(["Sam.png"]);
  expect(await runs()).toBe(1);
});

test("catalog opens the studio and the preview fits a narrow light theme", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await button(page, "Bulk Design & Certificate Studio").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bulk Design & Certificate Studio");
  await button(page, "Switch to light theme").click();
  await page.setViewportSize({ width: 360, height: 800 });
  const preview = page.getByRole("img", { name: /Design preview/ });
  await expect(preview).toBeInViewport({ ratio: 1, timeout: 2000 });
  await button(page, "Design").click();
  await button(page, "Spotlight").click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test("editing a Windows CSV keeps manually mapped recipients", async ({ page }) => {
  await page.goto(url, { waitUntil: "networkidle" });
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), button(page, "Import CSV").click()]);
  await chooser.setFiles({ ...roster, buffer: Buffer.from("Name,Recipient\r\nSam,Ana\r\n") });
  await page.getByLabel("Name column").selectOption("Recipient");
  await page.getByLabel("Roster CSV").fill("Name,Recipient\nSam,Jo\n");
  await expect(page.getByLabel("Name column")).toHaveValue("Recipient", { timeout: 1500 });
});
