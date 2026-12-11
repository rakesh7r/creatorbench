import assert from "node:assert/strict";
import { test } from "node:test";
import {
  detectUniversalDropKind,
  extractFileExtension,
  formatFileSize,
  matchUniversalDropFiles,
} from "../src/lib/universal-drop.ts";

test("detects all 6 universal drop kinds from MIME type and extension", () => {
  assert.equal(
    detectUniversalDropKind({ name: "shot.png", type: "image/png", size: 100 }),
    "image"
  );
  assert.equal(
    detectUniversalDropKind({ name: "photo.WEBP", type: "", size: 100 }),
    "image"
  );
  assert.equal(
    detectUniversalDropKind({ name: "clip.mp4", type: "video/mp4", size: 100 }),
    "video"
  );
  assert.equal(
    detectUniversalDropKind({ name: "episode.wav", type: "audio/wav", size: 100 }),
    "audio"
  );
  assert.equal(
    detectUniversalDropKind({ name: "deck.pdf", type: "application/pdf", size: 100 }),
    "pdf"
  );
  assert.equal(
    detectUniversalDropKind({ name: "captions.srt", type: "", size: 100 }),
    "subtitle"
  );
  assert.equal(
    detectUniversalDropKind({ name: "script.md", type: "text/markdown", size: 100 }),
    "text"
  );
});

test("matches compatible tools and aggregates multi-file metadata", () => {
  assert.equal(matchUniversalDropFiles([]), null);

  const imgMatch = matchUniversalDropFiles([
    { name: "hero.png", type: "image/png", size: 1024 * 512 },
    { name: "thumb.jpg", type: "image/jpeg", size: 1024 * 512 },
  ]);
  assert.ok(imgMatch);
  assert.equal(imgMatch.kind, "image");
  assert.equal(imgMatch.fileCount, 2);
  assert.equal(imgMatch.extension, "PNG");
  assert.equal(imgMatch.formattedSize, "1.00 MB");
  assert.ok(imgMatch.toolIds.length >= 4);
  assert.equal(imgMatch.toolIds[0], "beautifier");

  const videoMatch = matchUniversalDropFiles([
    { name: "reel.mov", type: "video/quicktime", size: 5_242_880 },
  ]);
  assert.ok(videoMatch);
  assert.equal(videoMatch.kind, "video");
  assert.ok(videoMatch.toolIds.includes("video-trimmer"));
  assert.ok(videoMatch.toolIds.includes("gif-maker"));

  const pdfMatch = matchUniversalDropFiles([
    { name: "invoice.pdf", type: "application/pdf", size: 2048 },
  ]);
  assert.ok(pdfMatch);
  assert.equal(pdfMatch.toolIds[0], "pdf-studio");
});

test("extracts extensions and formats byte sizes cleanly", () => {
  assert.equal(extractFileExtension("archive.tar.gz"), "GZ");
  assert.equal(extractFileExtension("README"), "FILE");
  assert.equal(formatFileSize(0), "0 B");
  assert.equal(formatFileSize(512), "512 B");
  assert.equal(formatFileSize(1536), "1.50 KB");
});
