import assert from "node:assert/strict";
import { test } from "node:test";
import {
  POLL_OPTION_LETTERS,
  POLL_ZIP_FILENAME,
  TEASER_FILENAME,
  drawSquareImage,
  pollCardFilename,
  squareCrop,
  validatePollOption,
} from "../src/lib/yt-community-post-studio.ts";

test("text polls allow 65 characters and image polls allow 36", () => {
  for (const [type, limit] of [["text", 65], ["image", 36]]) {
    const option = "x".repeat(limit);
    assert.deepEqual(validatePollOption(option, type), { characters: limit, limit, valid: true });
    assert.deepEqual(validatePollOption(option + "x", type), {
      characters: limit + 1,
      limit,
      valid: false,
    });
  }
  assert.equal(validatePollOption("x".repeat(65), "image").valid, false);
});

test("option validation trims copied text and counts an astral character once", () => {
  assert.equal(validatePollOption("  " + "🎬".repeat(36), "image").valid, true);
  assert.equal(validatePollOption("🎬".repeat(37), "image").valid, false);
  assert.equal(validatePollOption("   ", "image").valid, true);
  assert.equal(validatePollOption("   ", "text").valid, false);
});

test("landscape, portrait, and square crops map to a 1080×1080 output", () => {
  const output = { width: 1080, height: 1080 };
  assert.deepEqual(squareCrop(3001, 1500), { source: { x: 750.5, y: 0, size: 1500 }, output });
  assert.deepEqual(squareCrop(900, 2400), { source: { x: 0, y: 750, size: 900 }, output });
  assert.deepEqual(squareCrop(320, 320), { source: { x: 0, y: 0, size: 320 }, output });
  assert.throws(() => squareCrop(0, 1080), /positive image dimensions/);
  assert.throws(() => squareCrop(1080, Infinity), /positive image dimensions/);
});

test("square drawing crops the source and scales into all 1080×1080 pixels", () => {
  const image = {};
  const calls = [];
  const context = { drawImage: (...args) => calls.push(args) };
  drawSquareImage(context, image, 600, 1000);
  assert.deepEqual(calls, [[image, 0, 200, 600, 600, 0, 0, 1080, 1080]]);
  assert.equal(context.imageSmoothingQuality, "high");
});

test("PNG cards sort alphabetically in upload order and outputs have stable names", () => {
  assert.equal(TEASER_FILENAME, "youtube-community-teaser.png");
  assert.equal(POLL_ZIP_FILENAME, "youtube-community-image-poll.zip");
  assert.deepEqual(POLL_OPTION_LETTERS.map(pollCardFilename), [
    "poll-option-01-a.png",
    "poll-option-02-b.png",
    "poll-option-03-c.png",
    "poll-option-04-d.png",
  ]);
});
