import assert from "node:assert/strict";
import { test } from "node:test";
import { parseChapterList } from "../src/lib/chapter-builder.ts";
import {
  canPlaceMidroll,
  formatMidrollCsv,
  formatMidrollEdl,
  formatMidrollList,
  isMidrollEligible,
  MAX_VIDEO_SECONDS,
  midrollPlacementLabel,
  suggestMidrollSlots,
} from "../src/lib/yt-midroll-ad-planner.ts";

test("the duration requirement starts at exactly eight minutes", () => {
  for (const duration of [NaN, Infinity, 0, 479.999]) {
    assert.equal(isMidrollEligible(duration), false);
    assert.deepEqual(suggestMidrollSlots(duration, 90, [90]), []);
  }
  assert.equal(isMidrollEligible(480), true);
  assert.deepEqual(suggestMidrollSlots(480, 240), [240]);
  assert.deepEqual(suggestMidrollSlots(480, 150), [150, 300, 450]);
  assert.deepEqual(suggestMidrollSlots(480, 90), [90, 180, 270, 360, 450]);
  assert.deepEqual(suggestMidrollSlots(MAX_VIDEO_SECONDS + 1, 90), []);
});

test("intro and outro protection apply to manual slots and snapped suggestions", () => {
  assert.equal(canPlaceMidroll(59, 481), false);
  assert.equal(canPlaceMidroll(60, 481), true);
  assert.equal(canPlaceMidroll(451, 481), true);
  assert.equal(canPlaceMidroll(452, 481), false);
  assert.equal(canPlaceMidroll(450.5, 481), false);
  assert.equal(canPlaceMidroll(240, 479), false);
  assert.deepEqual(suggestMidrollSlots(480, 90, [59, 91, 449, 451]), [91, 180, 270, 360, 449]);
  assert.deepEqual(suggestMidrollSlots(480, 150, [451]), [150, 300, 450]);
});

test("snaps to nearby chapter and pause markers and flags unmatched slots", () => {
  const markers = parseChapterList([
    "05:07 Pause",
    "[02:38] New chapter",
    "02:25 Setup complete",
    "00:00 Intro",
    "08:05 Distant scene cut",
    "05:07 Duplicate timestamp",
  ].join("\n")).map(({ start }) => start);
  const slots = suggestMidrollSlots(600, 150, markers);
  assert.deepEqual(slots, [145, 307, 450]);
  assert.deepEqual(slots.map((seconds) => midrollPlacementLabel(seconds, new Set(markers))),
    ["Natural Pause", "Natural Pause", "Check Transition"]);
});

test("exports sorted, unique MM:SS lines and editor cue sheets", () => {
  const slots = [3661, 307, 145, 307, 60];
  assert.equal(formatMidrollList(slots), "01:00\n02:25\n05:07\n61:01");
  assert.equal(formatMidrollList([]), "");
  assert.equal(formatMidrollCsv([307, 145], new Set([145])),
    "Timestamp,Seconds,Placement\r\n02:25,145,Natural Pause\r\n05:07,307,Check Transition\r\n");
  assert.equal(formatMidrollEdl([3661]),
    "TITLE: YouTube Mid-Roll Slots\nFCM: NON-DROP FRAME\n\n" +
    "001  AX       V     C        01:01:01:00 01:01:01:01 01:01:01:00 01:01:01:01\n" +
    "* FROM CLIP NAME: Mid-roll 001\n");
});
