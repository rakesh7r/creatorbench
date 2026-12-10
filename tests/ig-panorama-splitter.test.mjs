import assert from "node:assert/strict";
import { test } from "node:test";
import {
  drawPanorama,
  encodePanoramaSlide,
  panoramaLayout,
  panoramaSlideFilename,
} from "../src/lib/ig-panorama-splitter.ts";

const options = { count: 4, aspect: "4:5", fit: "cover", zoom: 100, verticalOffset: 0 };

test("both aspect ratios tile the output and share the same source cuts across 2–10 slides", () => {
  for (const [aspect, height] of [["4:5", 1350], ["1:1", 1080]]) {
    for (let count = 2; count <= 10; count++) {
      const layout = panoramaLayout(5107, 1729, { ...options, count, aspect, zoom: 137 });
      assert.equal(layout.width, 1080 * count);
      assert.equal(layout.height, height);
      assert.equal(layout.slides.length, count);
      layout.slides.forEach(({ index, output, sourceCrop }, i) => {
        assert.equal(index, i);
        assert.deepEqual(output, { x: i * 1080, y: 0, width: 1080, height });
        assert.ok(sourceCrop.width > 0 && sourceCrop.height > 0);
        assert.ok(sourceCrop.x >= 0 && sourceCrop.x + sourceCrop.width <= 5107);
        assert.ok(sourceCrop.y >= 0 && sourceCrop.y + sourceCrop.height <= 1729);
        if (i > 0) {
          const previous = layout.slides[i - 1];
          assert.equal(previous.output.x + previous.output.width, output.x);
          assert.ok(Math.abs(previous.sourceCrop.x + previous.sourceCrop.width - sourceCrop.x) < 1e-9);
          assert.equal(previous.sourceCrop.y, sourceCrop.y);
          assert.equal(previous.sourceCrop.height, sourceCrop.height);
        }
      });
      const last = layout.slides.at(-1).output;
      assert.equal(last.x + last.width, layout.width);
    }
  }
});

test("cover clamps slide count, zoom, and vertical pan at the available edges", () => {
  const top = panoramaLayout(3000, 1500, { ...options, count: -9, zoom: 10, verticalOffset: -500 });
  assert.equal(top.slides.length, 2);
  assert.deepEqual(top.photo, { x: -270, y: 0, width: 2700, height: 1350 });

  const bottom = panoramaLayout(3000, 1500, { ...options, count: 15, zoom: 999, verticalOffset: 500 });
  assert.equal(bottom.slides.length, 10);
  assert.deepEqual(bottom.photo, { x: -10800, y: -14850, width: 32400, height: 16200 });
  assert.equal(bottom.slides[0].sourceCrop.y + bottom.slides[0].sourceCrop.height, 1500);

  const centered = panoramaLayout(3000, 1500, { ...options, zoom: Number.NaN, verticalOffset: Infinity });
  assert.deepEqual(centered, panoramaLayout(3000, 1500, options));
  assert.throws(() => panoramaLayout(0, 1500, options), /positive image dimensions/);
});

test("letterbox preserves source bounds and identifies slices filled only by the background", () => {
  const wide = panoramaLayout(8000, 1000, { ...options, fit: "letterbox", verticalOffset: 500 });
  assert.deepEqual(wide.photo, { x: 0, y: 810, width: 4320, height: 540 });
  assert.deepEqual(wide.slides[3].sourceCrop, { x: 6000, y: 0, width: 2000, height: 1000 });

  const narrow = panoramaLayout(2100, 1500, { ...options, fit: "letterbox", verticalOffset: -500 });
  assert.deepEqual(narrow.photo, { x: 1215, y: 0, width: 1890, height: 1350 });
  assert.equal(narrow.slides[0].sourceCrop, null);
  assert.deepEqual(narrow.slides[1].sourceCrop, { x: 0, y: 0, width: 1050, height: 1500 });
  assert.equal(narrow.slides[3].sourceCrop, null);
});

test("filenames sort in posting order for PNG and JPG, including slide 10", () => {
  for (const format of ["png", "jpg"]) {
    const names = Array.from({ length: 10 }, (_, index) => panoramaSlideFilename(index, format));
    assert.equal(names[0], `slide-01.${format}`);
    assert.equal(names.at(-1), `slide-10.${format}`);
    assert.deepEqual([...new Set(names)].reverse().sort(), names);
  }
});

test("encoding clips the shared transform at whole-pixel boundaries and requests JPG at 95%", async () => {
  const layout = panoramaLayout(3821, 1399, options);
  const image = {};
  const style = { background: "#141414", counter: false, swipeCue: false };
  const draws = [];
  const context = {
    save() {}, restore() {}, scale() {}, fillRect() {},
    drawImage(...args) { draws.push(args); },
  };
  const canvas = {
    width: 1080,
    height: 1350,
    getContext() { return context; },
    toBlob(callback, mime, quality) {
      assert.equal(mime, "image/jpeg");
      assert.equal(quality, 0.95);
      callback(new Blob(["slide"], { type: mime }));
    },
  };
  drawPanorama(canvas, image, layout, style, layout.slides[0]);
  const result = await encodePanoramaSlide(canvas, image, layout, layout.slides[1], style, "jpg");
  const { x, y, width, height } = layout.photo;
  assert.deepEqual(draws, [[image, x, y, width, height], [image, x - 1080, y, width, height]]);
  assert.equal(result.filename, "slide-02.jpg");
});
