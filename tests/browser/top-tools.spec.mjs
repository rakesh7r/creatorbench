import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let dir, video, voice;
test.beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "localkit-"));
  video = join(dir, "source.mp4");
  voice = join(dir, "voice.wav");
  execFileSync("ffmpeg", ["-loglevel", "error", "-f", "lavfi", "-i", "testsrc2=size=640x360:rate=30",
    "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000", "-t", "4", "-c:v", "libx264", "-c:a", "aac", video]);
  execFileSync("ffmpeg", ["-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=880", "-t", "1", voice]);
});
test.afterAll(() => { if (dir) rmSync(dir, { recursive: true, force: true }); });

async function openVideo(page, tool) {
  await page.goto("/tools/" + tool);
  await page.locator('input[type=file][accept*=".mp4"]').first().setInputFiles(video);
}

async function download(page, control) {
  const [file] = await Promise.all([page.waitForEvent("download"), control.click()]);
  const path = join(dir, file.suggestedFilename());
  await file.saveAs(path);
  return path;
}

function probe(file) {
  return JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", file]));
}

test("GIF Maker previews caption changes and exports a single play GIF", async ({ page }) => {
  await openVideo(page, "gif-maker");
  await page.getByLabel("Top caption").fill("Release");
  await page.getByLabel("Loop count").selectOption("-1");
  await page.getByLabel("End in seconds").fill("0.75");
  await page.getByLabel("End in seconds").press("Enter");
  await expect(page.getByLabel("Caption preview")).toBeVisible();
  await page.getByText("Generate GIF", { exact: true }).click();
  const file = await download(page, page.getByText("Download GIF", { exact: true }));
  expect(readFileSync(file).includes("NETSCAPE2.0")).toBe(false);
  expect(probe(file).streams[0]).toMatchObject({ codec_name: "gif", nb_frames: "9" });
});
