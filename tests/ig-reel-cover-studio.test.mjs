import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clampTextOffset,
  COVER_PRESETS,
  drawGridCrop,
  gridCrop,
  gridTextSafeBounds,
  isTextGridSafe,
  REEL_HEIGHT,
  REEL_WIDTH,
  renderReelCover,
} from "../src/lib/ig-reel-cover-studio.ts";

test("centers both Instagram grid crops in the 1080×1920 cover", () => {
  assert.equal(REEL_WIDTH, 1080);
  assert.equal(REEL_HEIGHT, 1920);
  assert.deepEqual(gridCrop("3:4"), { x: 0, y: 240, width: 1080, height: 1440 });
  assert.deepEqual(gridCrop("1:1"), { x: 0, y: 420, width: 1080, height: 1080 });
});

test("copies exact cover pixels to the profile tile and export canvas", () => {
  const cover = {};
  const context = {
    drawImage(...args) {
      this.args = args;
    },
  };
  drawGridCrop(context, cover, "3:4");
  assert.deepEqual(context.args, [cover, 0, 240, 1080, 1440, 0, 0, 1080, 1440]);
  drawGridCrop(context, cover, "1:1");
  assert.deepEqual(context.args, [cover, 0, 420, 1080, 1080, 0, 0, 1080, 1080]);
});

test("checks padded safe areas independently, including their exact boundaries", () => {
  assert.deepEqual(gridTextSafeBounds("3:4"), { x: 64, y: 288, width: 952, height: 1344 });
  const square = { x: 64, y: 468, width: 952, height: 984 };
  assert.deepEqual(gridTextSafeBounds("1:1"), square);
  assert.ok(isTextGridSafe(square, "1:1"));
  assert.ok(isTextGridSafe(square, "3:4"));
  assert.equal(isTextGridSafe({ ...square, x: 63 }, "1:1"), false);
  assert.equal(isTextGridSafe({ ...square, width: 953 }, "1:1"), false);
  assert.equal(isTextGridSafe({ ...square, y: 467 }, "1:1"), false);
  assert.equal(isTextGridSafe({ ...square, height: 985 }, "1:1"), false);
  const nearTop = { x: 100, y: 360, width: 600, height: 150 };
  assert.ok(isTextGridSafe(nearTop, "3:4"));
  assert.equal(isTextGridSafe(nearTop, "1:1"), false);
});

test("clamps offsets up and down and centers blocks too tall for the crop", () => {
  const bounds = { x: 100, y: 408, width: 700, height: 200 };
  assert.equal(clampTextOffset(-220, bounds, "1:1"), -160);
  assert.equal(clampTextOffset(-220, bounds, "3:4"), -220);
  assert.equal(clampTextOffset(315, { ...bounds, y: 1300 }, "1:1"), 267);
  assert.equal(clampTextOffset(50, { ...bounds, y: 500 }, "1:1"), 50);

  const tall = { ...bounds, y: 300, height: 1200 };
  assert.equal(clampTextOffset(0, tall, "1:1"), 60);
  assert.equal(isTextGridSafe({ ...tall, y: 360 }, "1:1"), false);
  assert.ok(isTextGridSafe({ ...tall, y: 360 }, "3:4"));
});

test("presets have distinct positions, typography and scrim treatments", () => {
  const center = COVER_PRESETS["Bold Center Pill"];
  const editorial = COVER_PRESETS["Editorial Minimal"];
  const upper = COVER_PRESETS["Top-Subhead + Hook"];
  const lower = COVER_PRESETS["Gradient Scrim"];
  assert.equal(Object.keys(COVER_PRESETS).length, 4);
  assert.equal(center.alignment, "center");
  assert.equal(center.anchor, REEL_HEIGHT / 2);
  assert.equal(center.pill, "light");
  assert.equal(editorial.alignment, "left");
  assert.match(editorial.family, /Georgia/);
  assert.equal(editorial.pill, "none");
  assert.ok(editorial.weight < center.weight);
  assert.ok(upper.anchor < center.anchor);
  assert.equal(upper.pill, "dark");
  assert.ok(lower.anchor > center.anchor);
  assert.ok(lower.scrim > upper.scrim);
});

test("rendered bounds include wrapped headline rows, kicker and pill padding", () => {
  const ctx = {
    save() {},
    restore() {},
    createLinearGradient() { return { addColorStop() {} }; },
    fillRect() {},
    measureText(text) {
      return { width: text.length * 100, actualBoundingBoxAscent: 1, actualBoundingBoxDescent: 1 };
    },
    beginPath() {},
    roundRect(...args) { this.pills.push(args); },
    fill() {},
    fillText() {},
    pills: [],
  };
  const design = { ...COVER_PRESETS["Bold Center Pill"], headline: "FIRST SECOND", kicker: "SERIES", offset: 0 };
  const bounds = renderReelCover(ctx, design, null);
  assert.equal(ctx.pills.length, 3);
  assert.equal(bounds.y + bounds.height / 2, REEL_HEIGHT / 2);
  assert.equal(bounds.width, 664);
  assert.ok(isTextGridSafe(bounds, "1:1"));
  const moved = renderReelCover(ctx, { ...design, offset: -600 }, null);
  assert.equal(moved.y, bounds.y - 600);
  assert.equal(isTextGridSafe(moved, "1:1"), false);
  assert.equal(renderReelCover(ctx, { ...design, headline: "", kicker: "" }, null), null);
});
