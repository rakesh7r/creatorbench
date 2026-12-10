import assert from "node:assert/strict";
import { test } from "node:test";
import {
  FRAME_WIDTH, FRAME_HEIGHT, PLATFORMS, PLATFORM_SPECS, UNIVERSAL_SAFE_ZONE,
  checkSafeZoneOverlap, fitFrame, getSafeZone, intersectRects, previewToFrame,
} from "../src/lib/shortform-safezone-checker.ts";

test("platform presets have explicit bounds within the 1080 × 1920 frame", () => {
  assert.equal(FRAME_WIDTH, 1080);
  assert.equal(FRAME_HEIGHT, 1920);
  assert.deepEqual(PLATFORMS, ["tiktok", "reels", "shorts"]);
  assert.deepEqual(getSafeZone("tiktok"), { x: 90, y: 200, width: 810, height: 1280 });
  assert.deepEqual(getSafeZone("reels"), { x: 65, y: 269, width: 835, height: 979 });
  assert.deepEqual(getSafeZone("shorts"), { x: 90, y: 180, width: 810, height: 1260 });
  for (const { safeZone: r } of Object.values(PLATFORM_SPECS)) {
    assert.ok(r.x > 0 && r.y > 0 && r.width > 0 && r.height > 0);
    assert.ok(r.x + r.width < FRAME_WIDTH && r.y + r.height < FRAME_HEIGHT);
  }
  const copy = getSafeZone("tiktok"); copy.x = 0;
  assert.equal(getSafeZone("tiktok").x, 90);
});

test("universal safe zone is the exact intersection, contained by all platforms", () => {
  assert.deepEqual(UNIVERSAL_SAFE_ZONE, { x: 90, y: 269, width: 810, height: 979 });
  assert.deepEqual(getSafeZone("universal"), intersectRects(PLATFORMS.map((p) => getSafeZone(p))));
  for (const platform of PLATFORMS) assert.equal(checkSafeZoneOverlap(UNIVERSAL_SAFE_ZONE, platform).isSafe, true);
  assert.deepEqual(intersectRects([]), { x: 0, y: 0, width: 0, height: 0 });
  assert.deepEqual(intersectRects([{ x: 0, y: 0, width: 10, height: 10 }, { x: 20, y: 30, width: 5, height: 5 }]), { x: 20, y: 30, width: 0, height: 0 });
});

test("overlap checks fully safe, partial, touching, off-frame, and invalid rectangles", () => {
  assert.deepEqual(checkSafeZoneOverlap({ x: 90, y: 269, width: 20, height: 20 }, "universal"), { isSafe: true, obscuredFraction: 0 });
  assert.deepEqual(checkSafeZoneOverlap({ x: 80, y: 300, width: 20, height: 20 }, "universal"), { isSafe: false, obscuredFraction: 0.5 });
  for (const rect of [
    { x: 900, y: 300, width: 20, height: 20 }, { x: -20, y: -20, width: 10, height: 10 },
    { x: 100, y: 300, width: 0, height: 20 }, { x: 100, y: 300, width: -20, height: 20 },
    { x: NaN, y: 300, width: 20, height: 20 },
  ]) assert.deepEqual(checkSafeZoneOverlap(rect, "universal"), { isSafe: false, obscuredFraction: 1 });
});

test("preview coordinates scale and clamp consistently on a responsive portrait", () => {
  assert.deepEqual(previewToFrame(180, 320, 360, 640), { x: 540, y: 960 });
  assert.deepEqual(previewToFrame(-5, 999, 360, 640), { x: 0, y: 1920 });
  assert.deepEqual(previewToFrame(270, 480, 270, 480), { x: 1080, y: 1920 });
  assert.throws(() => previewToFrame(1, 1, 0, 1), /positive/);
  assert.throws(() => previewToFrame(NaN, 1, 1, 1), /finite/);
});

test("media fitting preserves aspect ratio without cropping or distortion", () => {
  assert.deepEqual(fitFrame(1080, 1920), { x: 0, y: 0, width: 1080, height: 1920 });
  assert.deepEqual(fitFrame(540, 960), fitFrame(1080, 1920));
  assert.deepEqual(fitFrame(100, 100), { x: 0, y: 420, width: 1080, height: 1080 });
  const landscape = fitFrame(1920, 1080);
  assert.equal(landscape.width, 1080);
  assert.equal(landscape.width / landscape.height, 1920 / 1080);
  for (const size of [[0, 1], [1, -1], [Infinity, 1]]) assert.throws(() => fitFrame(...size), /positive/);
});
