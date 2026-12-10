import assert from "node:assert/strict";
import { test } from "node:test";
import {
  LOWER_THIRD_HEIGHT,
  LOWER_THIRD_POSITIONS,
  LOWER_THIRD_PRESETS,
  LOWER_THIRD_SAFE_MARGIN,
  LOWER_THIRD_WIDTH,
  clampLowerThirdDuration,
  getLowerThirdBounds,
  getLowerThirdMotion,
} from "../src/lib/yt-lower-third-generator.ts";

test("animation eases in from transparent, holds still, and eases back out", () => {
  for (const duration of [3, 5, 8]) {
    const start = getLowerThirdMotion(0, duration);
    const earlyIntro = getLowerThirdMotion(0.15, duration);
    const lateIntro = getLowerThirdMotion(0.45, duration);
    const hold = getLowerThirdMotion(1, duration);
    const earlyOutro = getLowerThirdMotion(duration - 0.45, duration);
    const lateOutro = getLowerThirdMotion(duration - 0.15, duration);
    const end = getLowerThirdMotion(duration, duration);

    assert.deepEqual(start, { phase: "intro", opacity: 0, offset: 48 });
    assert.deepEqual(hold, { phase: "hold", opacity: 1, offset: 0 });
    assert.deepEqual(getLowerThirdMotion(duration - 1, duration), hold);
    assert.deepEqual(end, { ...start, phase: "outro" });
    assert.equal(earlyIntro.phase, "intro");
    assert.equal(lateOutro.phase, "outro");
    assert.ok(earlyIntro.opacity > 0 && earlyIntro.opacity < 0.25);
    assert.ok(lateIntro.opacity > 0.75 && lateIntro.opacity < 1);
    assert.ok(start.offset > earlyIntro.offset && earlyIntro.offset > lateIntro.offset);
    assert.ok(Math.abs(earlyOutro.offset - lateIntro.offset) < 1e-9);
    assert.ok(Math.abs(lateOutro.opacity - earlyIntro.opacity) < 1e-9);
    assert.deepEqual(getLowerThirdMotion(-1, duration), start);
    assert.deepEqual(getLowerThirdMotion(duration + 1, duration), end);
  }
});

test("duration stays within three to eight seconds", () => {
  assert.equal(clampLowerThirdDuration(2), 3);
  assert.equal(clampLowerThirdDuration(9), 8);
  assert.equal(clampLowerThirdDuration(4.5), 4.5);
  assert.equal(clampLowerThirdDuration(NaN), 5);
});

test("the four presets have distinct styles and usable sample copy", () => {
  assert.deepEqual(Object.values(LOWER_THIRD_PRESETS).map(({ name }) => name), [
    "Speaker Name + Role",
    "Social Handle Pill",
    "Chapter Title Banner",
    "Subscribe Reminder Callout",
  ]);
  assert.equal(new Set(Object.values(LOWER_THIRD_PRESETS).map(({ radius }) => radius)).size, 4);
  for (const { primary, secondary, width, height, radius } of Object.values(LOWER_THIRD_PRESETS)) {
    assert.ok(primary.trim() && secondary.trim());
    assert.ok(width > 0 && height > 0 && radius <= height / 2);
  }
});

test("every preset stays inside the 1080p safe margins during the entire slide", () => {
  assert.deepEqual([LOWER_THIRD_WIDTH, LOWER_THIRD_HEIGHT], [1920, 1080]);
  for (const preset of Object.keys(LOWER_THIRD_PRESETS)) {
    for (const position of Object.keys(LOWER_THIRD_POSITIONS)) {
      for (const elapsed of [0, 0.2, 2, 4.8, 5]) {
        const { offset } = getLowerThirdMotion(elapsed, 5);
        const { x, y, width, height } = getLowerThirdBounds(preset, position, offset);
        assert.ok(x >= LOWER_THIRD_SAFE_MARGIN && x + width <= LOWER_THIRD_WIDTH - LOWER_THIRD_SAFE_MARGIN, position);
        assert.ok(y >= LOWER_THIRD_SAFE_MARGIN && y + height <= LOWER_THIRD_HEIGHT - LOWER_THIRD_SAFE_MARGIN, position);
        if (position === "bottom-center") assert.equal(x + width / 2, LOWER_THIRD_WIDTH / 2);
      }
    }

    const left = getLowerThirdBounds(preset, "bottom-left");
    const right = getLowerThirdBounds(preset, "bottom-right");
    const top = getLowerThirdBounds(preset, "top-left");
    assert.equal(right.y, left.y);
    assert.equal(right.x + right.width, LOWER_THIRD_WIDTH - left.x);
    assert.equal(top.x, left.x);
    assert.equal(top.y, LOWER_THIRD_HEIGHT - left.y - left.height);
  }
});
