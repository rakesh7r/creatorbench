import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clampOverlayTime,
  getActiveChapter,
  parseOverlayTimeline,
} from "../src/lib/yt-progress-bar-overlay.ts";

test("parses YouTube chapter timestamps and an hours-long total duration", () => {
  const timeline = parseOverlayTimeline(
    "Chapters\r\n- 00:00 Setup\r\n1. 12:34 — Demo\r\nWrap-up (1:02:03)\r\n99:99 Invalid",
    "1:03:00",
  );
  assert.equal(timeline.duration, 3780);
  assert.deepEqual(timeline.segments.map(({ start, title }) => [start, title]), [
    [0, "Setup"], [754, "Demo"], [3723, "Wrap-up"],
  ]);
});

test("normalizes chapter widths across the entire timeline", () => {
  const timeline = parseOverlayTimeline("00:30 Demo\n00:10 Setup\n00:10 Duplicate\n01:00 End\n01:01 Late", "60");
  assert.deepEqual(timeline.segments.map(({ start, end, title }) => [start, end, title]), [
    [0, 10, "Intro"], [10, 30, "Setup"], [30, 60, "Demo"],
  ]);
  assert.deepEqual(timeline.segments.map(({ offset }) => offset), [0, 1 / 6, 1 / 2]);
  const sum = timeline.segments.reduce((total, segment) => total + segment.fraction, 0);
  assert.ok(Math.abs(sum - 1) < Number.EPSILON);
});

test("finds the active chapter at boundaries and at the end", () => {
  const timeline = parseOverlayTimeline("00:00 Setup\n00:10 Demo\n00:30 Wrap-up", "01:00");
  for (const [time, title] of [[-1, "Setup"], [9.99, "Setup"], [10, "Demo"], [29.99, "Demo"], [30, "Wrap-up"], [60, "Wrap-up"], [61, "Wrap-up"]]) {
    assert.equal(getActiveChapter(timeline, time)?.title, title, `chapter at ${time}s`);
  }
});

test("clamps the playhead to the duration and handles invalid time values", () => {
  assert.deepEqual([-1, 0, 1.5, 60, 61, -Infinity, Infinity, NaN].map((time) => clampOverlayTime(time, 60)),
    [0, 0, 1.5, 60, 60, 0, 60, 0]);
  assert.equal(clampOverlayTime(10, 0), 0);
});

test("supports a single reading timer and rejects invalid timelines", () => {
  assert.deepEqual(parseOverlayTimeline("", "02:00"), {
    duration: 120,
    segments: [{ start: 0, end: 120, title: "Reading timer", offset: 0, fraction: 1 }],
  });
  for (const duration of ["", "0", "-1", "1:60"]) {
    assert.equal(parseOverlayTimeline("00:00 Setup", duration), null);
  }
  assert.equal(parseOverlayTimeline("No timestamps", "60"), null);
  assert.equal(parseOverlayTimeline("01:00 End", "60"), null);
});
