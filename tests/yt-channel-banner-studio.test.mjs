import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BANNER_FONTS,
  BANNER_GRADIENTS,
  BANNER_HEIGHT,
  BANNER_SAFE_ZONES,
  BANNER_WIDTH,
  INITIAL_BANNER,
  YOUTUBE_BANNER_BYTE_LIMIT,
  bannerPhotoRect,
  centeredBannerCrop,
  encodeBanner,
  isBannerWithinLimit,
} from "../src/lib/yt-channel-banner-studio.ts";

test("centers the exact device crops without rounding half-pixel offsets", () => {
  assert.deepEqual(BANNER_SAFE_ZONES, {
    tv: { x: 0, y: 0, width: 2560, height: 1440 },
    desktop: { x: 0, y: 508.5, width: 2560, height: 423 },
    tablet: { x: 352.5, y: 508.5, width: 1855, height: 423 },
    mobile: { x: 507, y: 508.5, width: 1546, height: 423 },
  });
  for (const { x, y, width, height } of Object.values(BANNER_SAFE_ZONES)) {
    assert.equal(x * 2 + width, BANNER_WIDTH);
    assert.equal(y * 2 + height, BANNER_HEIGHT);
  }
  assert.deepEqual(centeredBannerCrop(1280, 720), { x: 640, y: 360, width: 1280, height: 720 });
});

test("covers the banner and clamps panning to the zoomed photo edges", () => {
  assert.deepEqual(bannerPhotoRect(1000, 1000, 100, 50, 50), {
    x: 0, y: -560, width: 2560, height: 2560,
  });
  assert.deepEqual(bannerPhotoRect(2560, 1440, 200, 150, 110), {
    x: -2560, y: -1440, width: 5120, height: 2880,
  });
  const topLeft = bannerPhotoRect(2560, 1440, 200, -50, -20);
  assert.ok(topLeft.x === 0 && topLeft.y === 0);
});

test("ships distinct multi-stop gradients and a usable initial composition", () => {
  assert.ok(BANNER_GRADIENTS.length >= 3);
  assert.equal(new Set(BANNER_GRADIENTS.map(({ name }) => name)).size, BANNER_GRADIENTS.length);
  for (const { stops } of BANNER_GRADIENTS) {
    assert.ok(stops.length >= 3);
    assert.equal(new Set(stops).size, stops.length);
    stops.forEach((stop) => assert.match(stop, /^#[0-9a-f]{6}$/i));
  }
  assert.equal(INITIAL_BANNER.background, "gradient");
  assert.ok(BANNER_GRADIENTS.includes(INITIAL_BANNER.gradient));
  assert.ok(Object.hasOwn(BANNER_FONTS, INITIAL_BANNER.font));
  assert.equal(INITIAL_BANNER.alignment, "center");
  assert.equal(INITIAL_BANNER.verticalPosition, 50);
});

test("validates a strict decimal 6 MB threshold in whole bytes", () => {
  assert.equal(YOUTUBE_BANNER_BYTE_LIMIT, 6_000_000);
  assert.equal(isBannerWithinLimit(YOUTUBE_BANNER_BYTE_LIMIT - 1), true);
  for (const bytes of [YOUTUBE_BANNER_BYTE_LIMIT, YOUTUBE_BANNER_BYTE_LIMIT + 1, 0, -1, 2.5, NaN, Infinity]) {
    assert.equal(isBannerWithinLimit(bytes), false);
  }
});

function fakeCanvas(sizeForQuality) {
  const requests = [];
  return {
    requests,
    toBlob(callback, type, quality) {
      requests.push({ type, quality });
      callback({ type, size: sizeForQuality(quality) });
    },
  };
}

test("exports lossless PNG under the cap and reports an oversized PNG", async () => {
  const canvas = fakeCanvas(() => 420_000);
  assert.deepEqual(await encodeBanner(canvas, "image/png"), { type: "image/png", size: 420_000 });
  assert.deepEqual(canvas.requests, [{ type: "image/png", quality: undefined }]);
  await assert.rejects(encodeBanner(fakeCanvas(() => 6_000_001), "image/png"), /Select JPG/);
});

test("keeps high-quality JPG when it fits and searches for the best fitting lower quality", async () => {
  const small = fakeCanvas(() => 200_000);
  assert.equal((await encodeBanner(small, "image/jpeg")).size, 200_000);
  assert.deepEqual(small.requests, [{ type: "image/jpeg", quality: 0.95 }]);

  const large = fakeCanvas((quality) => 1_000_000 + Math.round(quality * 10_000_000));
  const encoded = await encodeBanner(large, "image/jpeg");
  assert.equal(encoded.type, "image/jpeg");
  assert.ok(isBannerWithinLimit(encoded.size));
  assert.ok(encoded.size > 5_900_000);
  assert.ok(large.requests.every(({ type }) => type === "image/jpeg"));
});

test("fails cleanly if the encoder cannot produce a valid size or the requested format", async () => {
  await assert.rejects(encodeBanner(fakeCanvas(() => 6_000_000), "image/jpeg"), /could not compress/);
  const unsupported = { toBlob: (callback) => callback(new Blob(["image"], { type: "image/png" })) };
  await assert.rejects(encodeBanner(unsupported, "image/jpeg"), /could not encode/);
});
