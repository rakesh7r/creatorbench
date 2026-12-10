import assert from "node:assert/strict";
import { test } from "node:test";
import {
  SHORTS_SIZES,
  clampTrim,
  cropRect,
  drawShortsFrame,
  letterboxRect,
  splitRegions,
  validateTrim,
} from "../src/lib/yt-shorts-extractor.ts";

const source = { width: 1920, height: 1080 };
const output = SHORTS_SIZES.full;
const center = { x: 0.5, y: 0.5, zoom: 1 };

test("focal crop fills a vertical frame without stretching and centers by default", () => {
  assert.deepEqual(cropRect(source, output, center), {
    x: 656.25, y: 0, width: 607.5, height: 1080,
  });
  assert.deepEqual(cropRect(source, output, { x: 1, y: 0, zoom: 2 }), {
    x: 1616.25, y: 0, width: 303.75, height: 540,
  });
  assert.deepEqual(cropRect(source, output, { x: -0.5, y: 4, zoom: 2 }), {
    x: 0, y: 540, width: 303.75, height: 540,
  });
});

test("split regions use independent source crops and tile the output at 40/60", () => {
  const top = { x: -1, y: -2, zoom: 3 };
  const bottom = { x: 5, y: 2, zoom: 2 };
  const regions = splitRegions(source, output, 0.4, top, bottom);
  assert.deepEqual(regions.top.panel, { x: 0, y: 0, width: 1080, height: 768 });
  assert.deepEqual(regions.bottom.panel, { x: 0, y: 768, width: 1080, height: 1152 });
  assert.equal(regions.top.crop.x, 0);
  assert.equal(regions.top.crop.y, 0);
  assert.equal(regions.bottom.crop.x + regions.bottom.crop.width, source.width);
  assert.equal(regions.bottom.crop.y + regions.bottom.crop.height, source.height);
  for (const { crop, panel } of Object.values(regions)) {
    assert.equal(crop.width / crop.height, panel.width / panel.height);
  }
});

test("out-of-range ratios preserve two nonempty panels at both export sizes", () => {
  for (const size of Object.values(SHORTS_SIZES)) {
    const low = splitRegions(source, size, -1, center, center);
    const high = splitRegions(source, size, 2, center, center);
    assert.equal(low.top.panel.height, size.height * 0.25);
    assert.equal(high.bottom.panel.height, size.height * 0.25);
    assert.equal(high.bottom.panel.y + high.bottom.panel.height, size.height);
  }
});

test("blur backdrop centers the entire sharp frame at 1080p and 720p", () => {
  assert.deepEqual(letterboxRect(source, output), { x: 0, y: 656.25, width: 1080, height: 607.5 });
  assert.deepEqual(letterboxRect(source, SHORTS_SIZES.fast), { x: 0, y: 437.5, width: 720, height: 405 });
});

test("blur rendering draws the backdrop and full source frame, then the text bars", () => {
  const frame = {};
  const backgroundCanvas = { width: 9, height: 16 };
  const calls = [];
  const ctx = {
    canvas: output,
    save() {},
    restore() {},
    drawImage(...args) { calls.push(args); },
    fillRect() {},
    fillText(text) { calls.push(text); },
  };
  const backdrop = { canvas: backgroundCanvas, drawImage(...args) { calls.push(args); } };
  drawShortsFrame(ctx, frame, source, {
    mode: "blur-backdrop", caption: "Caption", captionPosition: "bottom",
  }, "Hook", backdrop);
  assert.deepEqual(calls, [
    [frame, 656.25, 0, 607.5, 1080, 0, 0, 9, 16],
    [backgroundCanvas, 0, 0, 1080, 1920],
    [frame, 0, 656.25, 1080, 607.5],
    "Caption",
    "Hook",
  ]);
});

test("trim clamps the edited edge, including very short sources", () => {
  assert.deepEqual(clampTrim({ start: -2, end: 100 }, 80), { start: 0, end: 80 });
  assert.deepEqual(clampTrim({ start: 20, end: 10 }, 80, "start"), { start: 9.9, end: 10 });
  assert.deepEqual(clampTrim({ start: 20, end: 10 }, 80, "end"), { start: 20, end: 20.1 });
  assert.deepEqual(clampTrim({ start: 1, end: 0 }, 0.05), { start: 0, end: 0.05 });
  assert.deepEqual(clampTrim({ start: 1, end: 2 }, Infinity), { start: 0, end: 0 });
});

test("trim validates duration and flags clips beyond the 60-second guide", () => {
  assert.deepEqual(validateTrim({ start: 10, end: 70 }, 80), { valid: true, seconds: 60, overGuide: false });
  assert.equal(validateTrim({ start: 10, end: 70.01 }, 80).overGuide, true);
  assert.equal(validateTrim({ start: 0.1, end: 60.1 }, 80).overGuide, false);
  for (const trim of [
    { start: 10, end: 10 }, { start: 10, end: 5 }, { start: -1, end: 5 },
    { start: 0, end: 90 }, { start: NaN, end: 1 },
  ]) {
    assert.equal(validateTrim(trim, 80).valid, false);
  }
});
