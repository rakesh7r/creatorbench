import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_PREMIERE_DURATION,
  PREMIERE_DURATIONS,
  PREMIERE_HEIGHT,
  PREMIERE_THEMES,
  PREMIERE_WIDTH,
  clampPremiereDuration,
  countdownProgress,
  formatCountdown,
} from "../src/lib/yt-premiere-countdown-slate.ts";

test("the countdown keeps the current second visible until it elapses", () => {
  assert.equal(formatCountdown(120), "02:00");
  assert.equal(formatCountdown(60.01), "01:01");
  assert.equal(formatCountdown(59.99), "01:00");
  assert.equal(formatCountdown(59), "00:59");
  assert.equal(formatCountdown(9), "00:09");
  assert.equal(formatCountdown(0.01), "00:01");
  assert.equal(formatCountdown(0), "00:00");
  assert.equal(formatCountdown(-4), "00:00");
  assert.equal(formatCountdown(NaN), "00:00");
});

test("duration is bounded to the supported range with a finite default", () => {
  assert.deepEqual(PREMIERE_DURATIONS, [10, 30, 60, 120]);
  for (const duration of PREMIERE_DURATIONS) {
    assert.equal(clampPremiereDuration(duration), duration);
  }
  assert.equal(clampPremiereDuration(-5), 10);
  assert.equal(clampPremiereDuration(300), 120);
  assert.equal(clampPremiereDuration(24.6), 25);
  assert.equal(clampPremiereDuration(NaN), DEFAULT_PREMIERE_DURATION);
  assert.equal(clampPremiereDuration(Infinity), DEFAULT_PREMIERE_DURATION);
});

test("the ring and bar use the same bounded fraction of elapsed time", () => {
  assert.equal(countdownProgress(0, 30), 0);
  assert.equal(countdownProgress(7.5, 30), 0.25);
  assert.equal(countdownProgress(120, 120), 1);
  assert.equal(countdownProgress(-1, 30), 0);
  assert.equal(countdownProgress(60, 30), 1);
  assert.equal(countdownProgress(5, 0), 0.5);
  assert.equal(countdownProgress(15, NaN), 0.5);
  assert.equal(countdownProgress(NaN, 30), 0);
});

test("the 1080p slate offers four distinct theme palettes", () => {
  assert.deepEqual([PREMIERE_WIDTH, PREMIERE_HEIGHT], [1920, 1080]);
  const themes = Object.values(PREMIERE_THEMES);
  assert.deepEqual(themes.map(({ name }) => name), [
    "Studio Noir",
    "Butter Warmth",
    "Neon Broadcast",
    "Minimal Editorial",
  ]);
  for (const key of ["background", "backdrop", "panel", "ink", "muted", "accent", "track"]) {
    assert.equal(new Set(themes.map((theme) => theme[key])).size, themes.length);
    for (const theme of themes) assert.match(theme[key], /^#[a-f0-9]{6}$/i);
  }
});
