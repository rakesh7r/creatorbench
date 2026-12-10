import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ENDSCREEN_HEIGHT,
  ENDSCREEN_PRESETS,
  ENDSCREEN_SAFE_ZONE,
  ENDSCREEN_WIDTH,
  clampEndscreenDuration,
  getEndscreenSlots,
} from "../src/lib/yt-endscreen-template.ts";

test("layouts supply the expected video, playlist, subscribe and channel or link elements", () => {
  assert.deepEqual(
    getEndscreenSlots("two-videos", "channel").map(({ kind }) => kind),
    ["video", "subscribe", "video"],
  );
  assert.deepEqual(
    getEndscreenSlots("video-playlist", "channel").map(({ kind }) => kind),
    ["video", "subscribe", "playlist"],
  );
  assert.deepEqual(
    getEndscreenSlots("clean-split", "channel").map(({ kind }) => kind),
    ["subscribe", "channel", "video"],
  );
  assert.deepEqual(
    getEndscreenSlots("clean-split", "link").map(({ kind }) => kind),
    ["subscribe", "link", "video"],
  );
});

test("all element boxes fit inside the measured 1080p margins without overlap", () => {
  const zone = ENDSCREEN_SAFE_ZONE;
  assert.deepEqual([ENDSCREEN_WIDTH, ENDSCREEN_HEIGHT], [1920, 1080]);
  assert.deepEqual(zone, { x: 44, y: 141, width: 1832, height: 775 });

  for (const preset of Object.keys(ENDSCREEN_PRESETS)) {
    for (const secondary of ["channel", "link"]) {
      const slots = getEndscreenSlots(preset, secondary);
      assert.ok(slots.length <= 4, preset);
      for (const [index, slot] of slots.entries()) {
        const { x, y, width, height, kind } = slot;
        const description = `${preset} ${kind} ${index + 1}`;
        assert.ok([x, y, width, height].every(Number.isInteger), description);
        assert.ok(x >= zone.x && x + width <= zone.x + zone.width, description);
        assert.ok(y >= zone.y && y + height <= zone.y + zone.height, description);
        if (kind === "video" || kind === "playlist") {
          assert.ok(width >= 620 && width <= 862, description);
          assert.equal(height, Math.round(width * 9 / 16), description);
        } else {
          assert.deepEqual([width, height], [296, 296], description);
        }

        for (const other of slots.slice(index + 1)) {
          assert.ok(
            x + width <= other.x || other.x + other.width <= x ||
            y + height <= other.y || other.y + other.height <= y,
            `${description} overlaps ${other.kind}`,
          );
        }
      }
    }
  }
});

test("duration limits are inclusive and cover non-finite input", () => {
  assert.equal(clampEndscreenDuration(0), 5);
  assert.equal(clampEndscreenDuration(5), 5);
  assert.equal(clampEndscreenDuration(12.5), 12.5);
  assert.equal(clampEndscreenDuration(20), 20);
  assert.equal(clampEndscreenDuration(21), 20);
  assert.equal(clampEndscreenDuration(-Infinity), 5);
  assert.equal(clampEndscreenDuration(Infinity), 20);
  assert.equal(clampEndscreenDuration(NaN), 10);
});
