import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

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

async function openVideo(page, tool, file = video) {
  await page.goto("/tools/" + tool, { waitUntil: "networkidle" });
  await expect(page.locator("main h1").first()).toBeVisible();
  const control = page.getByRole("button", {
    name: /Choose or drop a video|Drop a video or choose a file|Import Video|Choose Local Media|Upload Image \/ Video|Import Existing Video|Choose video/i,
  }).first();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), control.click()]);
  await chooser.setFiles(file);
}

async function download(page, control) {
  const [file] = await Promise.all([page.waitForEvent("download"), control.click()]);
  const path = join(dir, "saved-" + file.suggestedFilename());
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

async function enterTime(page, field, value) {
  const input = page.getByLabel(field + " in seconds", { exact: true });
  await input.fill(String(value));
  await input.press("Enter");
}

test("trimmer saves just the requested interval with sound in an MP4", async ({ page }) => {
  await openVideo(page, "video-trimmer");
  await enterTime(page, "In", 1.25);
  await enterTime(page, "Out", 2.75);
  await expect(page.getByText("Output duration 00:00:01.500")).toBeVisible();
  await page.getByText("Export MP4", { exact: true }).click();
  const file = await download(page, page.getByRole("link", { name: "Download MP4" }));
  const info = probe(file);
  expect(info.streams.map((s) => s.codec_name).sort()).toEqual(["aac", "h264"]);
  expect(Number(info.format.duration)).toBeGreaterThan(1.2);
  expect(Number(info.format.duration)).toBeLessThan(1.85);
});

test("Shorts can cancel and restart a muted vertical export with a timed hook", async ({ page }) => {
  await openVideo(page, "yt-shorts-extractor");
  await page.getByLabel("Top hook title").fill("Opening shot");
  await page.getByLabel("Show title for").selectOption("1");
  await page.getByLabel("Output size").selectOption("fast");
  await page.getByLabel("Mute audio").check();
  const exportButton = page.getByText("Export MP4 without audio");
  await exportButton.click();
  await page.getByText("Cancel export").click();
  await enterTime(page, "Out", 2);
  const file = await download(page, exportButton);
  const info = probe(file);
  expect(info.streams).toHaveLength(1);
  expect(info.streams[0]).toMatchObject({ width: 720, height: 1280, codec_name: "h264" });
});

test("compressor respects a frame-rate cap and clears stale results", async ({ page }) => {
  await openVideo(page, "video-compressor-social");
  await page.getByLabel("Frame rate").selectOption("24");
  await page.getByLabel("Resolution").selectOption("480p");
  await page.getByText("Compress to MP4").click();
  const link = page.getByRole("link", { name: "Download MP4" });
  await expect(link).toBeVisible({ timeout: 35000 });
  const info = probe(await download(page, link));
  expect(Number(info.format.size)).toBeLessThanOrEqual(readFileSync(video).length * 0.75);
  expect(info.streams[0]).toMatchObject({ codec_name: "h264", r_frame_rate: "24/1" });
  await page.getByLabel("Audio bitrate").selectOption("0");
  await expect(link).toHaveCount(0);
});

test("audio swap keeps four seconds of video with a delayed one second track", async ({ page }) => {
  await openVideo(page, "video-audio-extractor");
  await page.getByRole("tab", { name: /Swap/ }).click();
  await page.locator('input[accept*=".wav"]').setInputFiles(voice);
  await enterTime(page, "Voiceover start", 1.25);
  await page.getByText("Export MP4", { exact: true }).click();
  const link = page.getByRole("link", { name: "Download", exact: true });
  await expect(link).toBeVisible({ timeout: 35000 });
  const file = await download(page, link);
  expect(Number(probe(file).format.duration)).toBeCloseTo(4, 1);
  const pcm = execFileSync("ffmpeg", ["-loglevel", "error", "-i", file, "-ac", "1", "-ar", "8000", "-f", "s16le", "-"]);
  const samples = new Int16Array(pcm.buffer, pcm.byteOffset, pcm.byteLength / 2);
  expect(samples.slice(0, 8000).every((sample) => Math.abs(sample) < 20)).toBe(true);
  expect(samples.slice(12000, 16000).some((sample) => Math.abs(sample) > 1000)).toBe(true);
});

test("manual captions survive delete and undo and download as timed SRT", async ({ page }) => {
  await openVideo(page, "auto-caption-studio");
  await page.getByLabel("Caption text").fill("Welcome back");
  await page.getByRole("button", { name: "Add caption" }).click();
  await page.getByLabel("Delete caption 1").click();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  const file = await download(page, page.getByRole("button", { name: ".SRT", exact: true }));
  expect(readFileSync(file, "utf8")).toContain("00:00:00,000 --> 00:00:02,000\nWelcome back");
  const burned = await download(page, page.getByRole("button", { name: /Export Burned MP4/ }));
  expect(probe(burned).streams.map((stream) => stream.codec_name).sort()).toEqual(["aac", "h264"]);
});

test("text editor can cut fillers in a subtitle import without downloading Whisper", async ({ page }) => {
  await openVideo(page, "text-video-editor");
  await expect(page.getByText("Import SRT / VTT", { exact: true })).toBeEnabled();
  await page.locator('input[accept*=".srt"]').setInputFiles({
    name: "intro.vtt", mimeType: "text/vtt",
    buffer: Buffer.from("WEBVTT\n\n00:00.500 --> 00:02.500\nUm welcome back\n"),
  });
  await page.getByRole("button", { name: "back", exact: true }).click();
  await page.getByLabel("Correct selected word").fill("home");
  await page.getByText("Apply correction").click();
  await page.getByText("Remove All Fillers (1)").click();
  const file = await download(page, page.getByText("Remapped .SRT", { exact: true }));
  const text = readFileSync(file, "utf8");
  expect(text).toContain("welcome home");
  expect(text).not.toContain("Um");
  const stitched = await download(page, page.getByText("Export Stitched MP4", { exact: true }));
  const info = probe(stitched);
  expect(Number(info.format.duration)).toBeLessThan(3.95);
  expect(info.streams.map((stream) => stream.codec_name).sort()).toEqual(["aac", "h264"]);
});

test("3D mockup preset remembers video timing", async ({ page }) => {
  await openVideo(page, "device-mockup-3d-video");
  await page.getByLabel(/Screen starts at/).fill("1.5");
  await page.getByLabel(/Hold last frame/).check();
  const file = await download(page, page.getByText("Save JSON", { exact: true }));
  expect(JSON.parse(readFileSync(file))).toMatchObject({ screenStartSec: 1.5, holdScreenEnd: true });
});

test("demo project reopens with screenshots, edited names and clickable output", async ({ page }) => {
  await page.goto("/tools/interactive-demo-builder", { waitUntil: "networkidle" });
  await page.getByText("Sample tour", { exact: true }).click();
  await page.getByLabel("Step name").fill("First feature");
  await page.getByLabel("Brand title").fill("My tour");
  const project = await download(page, page.getByText("Save project", { exact: true }));
  await page.reload({ waitUntil: "networkidle" });
  await page.locator('input[accept*=".json"]').setInputFiles(project);
  await expect(page.getByLabel("Step name")).toHaveValue("First feature");
  const html = await download(page, page.getByText("Interactive HTML", { exact: true }));
  await page.goto(pathToFileURL(html).href);
  await expect(page.getByRole("heading", { name: "My tour" })).toBeVisible();
  await page.getByRole("button", { name: "Next →" }).click();
  await expect(page.getByRole("progressbar")).toHaveAttribute("value", "2");
});

test("Screen Studio offers the untouched source before editing", async ({ page }) => {
  await openVideo(page, "screen-studio");
  const file = await download(page, page.getByRole("link", { name: "Original video" }));
  expect(readFileSync(file).equals(readFileSync(video))).toBe(true);
  await page.getByText("Burn & Export", { exact: true }).click();
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const link = page.getByRole("link", { name: "Download MP4" });
  await expect(link).toBeVisible({ timeout: 30000 });
  const info = probe(await download(page, link));
  expect(info.streams.map((stream) => stream.codec_type).sort()).toEqual(["audio", "video"]);
});

test("3D mockup reads the real duration of a WebM recording without duration metadata", async ({ page }) => {
  const webm = join(dir, "screen.webm");
  execFileSync("ffmpeg", ["-loglevel", "error", "-i", video, "-an", "-c:v", "libvpx",
    "-deadline", "realtime", "-live", "1", webm]);
  await openVideo(page, "device-mockup-3d-video", webm);
  await expect(page.getByLabel(/Screen starts at/)).toBeVisible();
  const preset = JSON.parse(readFileSync(await download(page, page.getByText("Save JSON", { exact: true }))));
  expect(preset.durationSec).toBeCloseTo(4, 0);
  const png = await download(page, page.getByText("2K PNG Still", { exact: true }));
  expect(probe(png).streams[0].codec_name).toBe("png");
});
