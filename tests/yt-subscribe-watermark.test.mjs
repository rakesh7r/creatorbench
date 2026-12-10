import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clampWatermarkPadding,
  measureWatermarkContrast,
  WATERMARK_HEIGHT,
  WATERMARK_MAX_BYTES,
  WATERMARK_MAX_PADDING,
  WATERMARK_MIME,
  WATERMARK_PRESETS,
  WATERMARK_WIDTH,
  watermarkContrastRatio,
} from "../src/lib/yt-subscribe-watermark.ts";

test("uses a square 150×150 PNG with a strict 1 MB ceiling", () => {
  assert.equal(WATERMARK_WIDTH, 150);
  assert.equal(WATERMARK_HEIGHT, 150);
  assert.equal(WATERMARK_MIME, "image/png");
  assert.equal(WATERMARK_MAX_BYTES, 1_000_000);
});

test("offers four distinct presets with usable defaults", () => {
  assert.deepEqual(WATERMARK_PRESETS.map(({ id }) => id), ["subscribe", "minimal", "monogram", "logo"]);
  const [subscribe, minimal, monogram, logo] = WATERMARK_PRESETS.map(({ design }) => design);
  assert.equal(subscribe.accent, "#ff0000");
  assert.equal(subscribe.label, "SUBSCRIBE");
  assert.equal(minimal.label, "SUB");
  assert.match(monogram.label, /^[A-Z]{1,3}$/);
  assert.equal(logo.border, true);
  assert.equal(logo.shadow, true);
  for (const { id, design } of WATERMARK_PRESETS) {
    assert.equal(design.preset, id);
    assert.equal(clampWatermarkPadding(design.padding), design.padding);
    assert.ok(design.opacity > 0 && design.opacity <= 1);
    assert.match(design.accent, /^#[a-f\d]{6}$/);
  }
});

test("clamps padding and handles fractional and non-finite values", () => {
  assert.equal(clampWatermarkPadding(-4), 0);
  assert.equal(clampWatermarkPadding(0), 0);
  assert.equal(clampWatermarkPadding(12.6), 13);
  assert.equal(clampWatermarkPadding(500), WATERMARK_MAX_PADDING);
  assert.ok(WATERMARK_WIDTH - 2 * WATERMARK_MAX_PADDING >= 50);
  assert.equal(clampWatermarkPadding(Number.NaN), 8);
  assert.equal(clampWatermarkPadding(Infinity), 8);
});

test("calculates luminance contrast after compositing opacity", () => {
  assert.equal(watermarkContrastRatio("#ffffff", "#000000"), 21);
  assert.equal(watermarkContrastRatio("#000000", "#ffffff"), 21);
  assert.equal(watermarkContrastRatio("#815666", "#815666"), 1);
  assert.equal(watermarkContrastRatio("#ffffff", "#000000", 0), 1);
  const halfWhite = watermarkContrastRatio("#ffffff", "#000000", 0.5);
  assert.ok(Math.abs(halfWhite - 5.2808) < 0.0001);
  assert.throws(() => watermarkContrastRatio("invalid", "#000000"), /hex color/);
});

test("reports median visible pixel contrast and skips fully transparent pixels", () => {
  const pixels = { data: new Uint8ClampedArray([
    0, 0, 0, 0,
    255, 255, 255, 255,
    255, 255, 255, 128,
    255, 255, 255, 64,
  ]) };
  assert.equal(measureWatermarkContrast(pixels, "#000000"), watermarkContrastRatio("#ffffff", "#000000", 128 / 255));
  assert.equal(measureWatermarkContrast({ data: pixels.data.slice(0, 4) }, "#ffffff"), null);
});
