import assert from "node:assert/strict";
import { test } from "node:test";
import {
  bpmToSlideDuration,
  getSlideFrame,
  isValidSlideCount,
  kenBurnsTransform,
  reorderSlides,
  totalVideoDuration,
} from "../src/lib/tiktok-slideshow-maker.ts";

test("BPM and beats per slide set the cut interval", () => {
  assert.equal(bpmToSlideDuration(120), 2);
  assert.equal(bpmToSlideDuration(120, 1), 0.5);
  assert.equal(bpmToSlideDuration(90, 2), 4 / 3);
  assert.equal(bpmToSlideDuration(127.5, 8), 480 / 127.5);
  for (const bpm of [0, -120, NaN, Infinity]) {
    assert.throws(() => bpmToSlideDuration(bpm), RangeError);
  }
  assert.throws(() => bpmToSlideDuration(120, 1.5), RangeError);
});

test("carousel and video exports accept 3–15 slides", () => {
  for (const count of [0, 2, 3.5, 16]) assert.equal(isValidSlideCount(count), false);
  for (const count of [3, 10, 15]) assert.equal(isValidSlideCount(count), true);
});

test("reordering moves the photo and its caption together without mutating the deck", () => {
  const first = { id: 1, caption: "Before" };
  const second = { id: 2, caption: "After" };
  const third = { id: 3, caption: "Detail" };
  const slides = Object.freeze([first, second, third]);
  assert.deepEqual(reorderSlides(slides, 0, 2), [second, third, first]);
  assert.deepEqual(reorderSlides(slides, 2, 0), [third, first, second]);
  assert.deepEqual(slides, [first, second, third]);
  assert.equal(reorderSlides(slides, -1, 1), slides);
  assert.equal(reorderSlides(slides, 1, 3), slides);
  assert.equal(reorderSlides(slides, 1.5, 2), slides);
  assert.equal(reorderSlides(slides, 1, 1), slides);
});

test("Ken Burns motion eases pan and zoom, clamps progress, and reverses on alternating slides", () => {
  const first = kenBurnsTransform(0, 0);
  const last = kenBurnsTransform(1, 0);
  assert.deepEqual(first, { zoom: 1.02, focalX: 0.38, focalY: 0.42 });
  assert.deepEqual(last, { zoom: 1.1, focalX: 0.62, focalY: 0.58 });
  assert.deepEqual(kenBurnsTransform(-1, 0), first);
  assert.deepEqual(kenBurnsTransform(2, 0), last);
  assert.deepEqual(kenBurnsTransform(0, 1), last);
  assert.deepEqual(kenBurnsTransform(1, 1), first);
  assert.deepEqual(kenBurnsTransform(0.5, 0), { zoom: 1.06, focalX: 0.5, focalY: 0.5 });
  assert.ok(kenBurnsTransform(0.25, 0).zoom < first.zoom + 0.25 * (last.zoom - first.zoom));
});

test("duration and frame selection follow the same beat or fixed-time cuts", () => {
  const slideDuration = bpmToSlideDuration(128, 4);
  const duration = totalVideoDuration(3, slideDuration);
  assert.equal(duration, 5.625);
  assert.equal(totalVideoDuration(15, 1.25), 18.75);
  assert.equal(totalVideoDuration(0, 1.25), 0);
  assert.deepEqual(getSlideFrame(-1, slideDuration, 3), { index: 0, progress: 0 });
  assert.deepEqual(getSlideFrame(slideDuration, slideDuration, 3), { index: 1, progress: 0 });
  assert.deepEqual(getSlideFrame(slideDuration * 2.5, slideDuration, 3), { index: 2, progress: 0.5 });
  assert.deepEqual(getSlideFrame(duration, slideDuration, 3), { index: 2, progress: 1 });
});
