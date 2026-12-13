import assert from "node:assert/strict";
import { test } from "node:test";
import { TOOLS } from "../src/data/tools.ts";
import {
  detectUniversalDropKind,
  extractFileExtension,
  formatFileSize,
  getIncomingFiles,
  matchUniversalDropFiles,
} from "../src/lib/universal-drop.ts";

function file(name, type = "", size = 100) {
  return { name, type, size };
}

const kinds = [
  { name: "clip.webm", kind: "video", firstTool: "text-video-editor" },
  { name: "clip.mp4", type: "video/mp4", kind: "video", firstTool: "text-video-editor" },
  { name: "clip", type: "video/webm", kind: "video", firstTool: "text-video-editor" },
  { name: "episode.mp3", kind: "audio", firstTool: "audio-master" },
  { name: "episode.wav", type: "audio/wav", kind: "audio", firstTool: "audio-master" },
  { name: "episode", type: "audio/mpeg", kind: "audio", firstTool: "audio-master" },
  { name: "hero.png", kind: "image", firstTool: "beautifier" },
  { name: "hero", type: "image/png", kind: "image", firstTool: "beautifier" },
  { name: "captions.srt", kind: "subtitle", firstTool: "auto-caption-studio" },
  { name: "captions.vtt", kind: "subtitle", firstTool: "auto-caption-studio" },
  { name: "captions", type: "text/vtt; charset=utf-8", kind: "subtitle", firstTool: "auto-caption-studio" },
  { name: "captions", type: "application/x-subrip", kind: "subtitle", firstTool: "auto-caption-studio" },
  { name: "project.JSON", kind: "json", firstTool: "ig-grid-planner" },
  { name: "project", type: "application/json", kind: "json", firstTool: "ig-grid-planner" },
  { name: "deck.pdf", kind: "pdf", firstTool: "pdf-editor-studio" },
  { name: "deck", type: "application/pdf", kind: "pdf", firstTool: "pdf-editor-studio" },
  { name: "script.txt", type: "text/plain", kind: "text", firstTool: "teleprompter" },
  { name: "roster.CSV", kind: "text", firstTool: "bulk-design-studio" },
  { name: "roster", type: "text/csv;charset=utf-8", kind: "text", firstTool: "bulk-design-studio" },
  { name: "README", kind: "text", firstTool: "teleprompter" },
];

for (const { name, type, kind, firstTool } of kinds) {
  test(`detects ${name}${type ? ` (${type})` : ""} and recommends a ${kind} tool`, () => {
    const dropped = file(name, type);
    assert.equal(detectUniversalDropKind(dropped), kind);
    const match = matchUniversalDropFiles([dropped]);
    assert.equal(match.kind, kind);
    assert.equal(match.toolIds[0], firstTool);
    assert.equal(match.fileCount, 1);
  });
}

test("only offers the new studios for supported single-file inputs", () => {
  for (const source of [file("logo.png"), file("scan", "image/jpeg"), file("badge.WEBP")]) {
    const { toolIds } = matchUniversalDropFiles([source]);
    assert.ok(toolIds.includes("image-to-vector"));
    assert.ok(toolIds.includes("ocr-studio"));
  }
  for (const files of [[file("drawing.svg")], [file("a.pdf"), file("b.pdf")],
    [file("a.csv"), file("b.csv")], [file("a.png"), file("b.png")]]) {
    const { toolIds } = matchUniversalDropFiles(files);
    assert.ok(!toolIds.some(id => ["bulk-design-studio", "image-to-vector", "ocr-studio"].includes(id)));
  }
});

test("prioritizes multi-image tools in order and keeps every compatible tool", () => {
  assert.equal(matchUniversalDropFiles([]), null);

  const images = [file("hero.png", "image/png", 512 * 1024), file("thumb.png", "", 512 * 1024)];
  const single = matchUniversalDropFiles(images.slice(0, 1));
  const batch = matchUniversalDropFiles(images);
  const priority = ["interactive-demo-builder", "batch-image", "tiktok-slideshow-maker", "ig-grid-planner", "before-after"];

  assert.equal(batch.kind, "image");
  assert.equal(batch.fileCount, 2);
  assert.equal(batch.extension, "PNG");
  assert.equal(batch.formattedSize, "1.00 MB");
  assert.deepEqual(batch.toolIds, [
    ...priority,
    ...single.toolIds.filter((id) => ![...priority, "image-to-vector", "ocr-studio"].includes(id)),
  ]);
  assert.ok(priority.every((id) => batch.multiFileToolIds.includes(id)));
  assert.deepEqual(batch.legacyToolIds, single.legacyToolIds);
});

test("keeps legacy tools separate and resolves every listed tool in the catalog", () => {
  const expectedLegacy = {
    image: ["social-resize", "device-mockup", "thumbnail-studio", "ig-panorama-splitter", "ig-reel-cover-studio", "x-media-grid-composer", "og-studio", "favicon-studio"],
    video: ["caption-burner", "thumbnail-studio", "ig-reel-cover-studio", "yt-midroll-ad-planner"],
    audio: ["yt-midroll-ad-planner"],
    subtitle: ["caption-burner", "yt-transcript-cleaner"],
    json: ["launch-planner"],
    text: ["thread-splitter", "headline-scorer", "yt-transcript-cleaner", "qr-studio"],
    pdf: [],
  };
  const catalog = new Map(TOOLS.map((tool) => [tool.id, tool]));
  for (const kind of Object.keys(expectedLegacy)) {
    const { name, type } = kinds.find((entry) => entry.kind === kind);
    const { toolIds, legacyToolIds, multiFileToolIds } = matchUniversalDropFiles([file(name, type)]);
    assert.deepEqual(legacyToolIds, expectedLegacy[kind]);

    const compatible = [...toolIds, ...legacyToolIds];
    assert.equal(new Set(compatible).size, compatible.length, kind);
    for (const id of compatible) assert.ok(catalog.has(id), `Missing tool ${id}`);
    for (const id of legacyToolIds) assert.equal(catalog.get(id).category, "deprecated", id);
    for (const id of toolIds) {
      if (id !== "pdf-studio") assert.notEqual(catalog.get(id).category, "deprecated", id);
    }
    for (const id of multiFileToolIds) assert.ok(compatible.includes(id), `Unexpected multi-file tool ${id}`);
    if (kind === "pdf") assert.deepEqual(toolIds, ["pdf-editor-studio", "ocr-studio", "pdf-studio"]);
  }
});

test("uses the full incoming file list and supports older single-file payloads", () => {
  const first = new File(["image"], "before.png");
  const second = new File(["image"], "after.png");
  assert.deepEqual(getIncomingFiles({ file: first, files: [first, second] }), [first, second]);
  assert.deepEqual(getIncomingFiles({ file: first }), [first]);
  assert.deepEqual(getIncomingFiles({}), []);
});

test("extracts extensions and formats byte sizes cleanly", () => {
  assert.equal(extractFileExtension("archive.tar.gz"), "GZ");
  assert.equal(extractFileExtension("README"), "FILE");
  assert.equal(formatFileSize(0), "0 B");
  assert.equal(formatFileSize(512), "512 B");
  assert.equal(formatFileSize(1536), "1.50 KB");
});
