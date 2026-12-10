import assert from "node:assert/strict";
import { test } from "node:test";
import {
  formatDeltaPercentage,
  normalizeBarData,
  normalizeSparkline,
  parseBarData,
  parseSparkline,
  STAT_CARD_DIMENSIONS,
} from "../src/lib/social-stat-chart-card.ts";

test("exports each aspect ratio at its target pixel dimensions", () => {
  assert.deepEqual(STAT_CARD_DIMENSIONS, {
    "16:9": { width: 1600, height: 900 },
    "4:5": { width: 1080, height: 1350 },
    "1:1": { width: 1200, height: 1200 },
  });
});

test("parses sparkline points across separators and skips invalid values", () => {
  assert.deepEqual(parseSparkline("  10, −5; .5\n 0\t20, 0x20, Infinity, 4abc "), {
    values: [10, -5, 0.5, 0, 20],
    invalid: 3,
  });
  assert.deepEqual(parseSparkline(" , ; \n "), { values: [], invalid: 0 });
});

test("normalizes sparkline positions, including flat, single-point, and empty series", () => {
  assert.deepEqual(normalizeSparkline([-4, 4, 0]), [
    { x: 0, y: 0 },
    { x: 0.5, y: 1 },
    { x: 1, y: 0.5 },
  ]);
  assert.deepEqual(normalizeSparkline([7, 7]), [{ x: 0, y: 0.5 }, { x: 1, y: 0.5 }]);
  assert.deepEqual(normalizeSparkline([7]), [{ x: 0.5, y: 0.5 }]);
  assert.deepEqual(normalizeSparkline([]), []);
  assert.deepEqual(normalizeSparkline([-Number.MAX_VALUE, Number.MAX_VALUE]), [
    { x: 0, y: 0 },
    { x: 1, y: 1 },
  ]);
});

test("parses ordered label and value pairs, including grouped and signed numbers", () => {
  const input = " Organic: 1,250\r\nEmail\t−45.5\nSocial, 0\nOrganic: 8\n\n: 10\nEmail:\nOther: 1,20\nNaN\nAds: 5e2";
  assert.deepEqual(parseBarData(input), {
    rows: [
      { label: "Organic", value: 1250, display: "1,250" },
      { label: "Email", value: -45.5, display: "−45.5" },
      { label: "Social", value: 0, display: "0" },
      { label: "Organic", value: 8, display: "8" },
    ],
    invalid: 5,
  });
  assert.deepEqual(parseBarData(" \n\t "), { rows: [], invalid: 0 });
});

test("normalizes bar lengths about a zero baseline for positive, negative, and mixed data", () => {
  assert.deepEqual(normalizeBarData([10, 20]), { zero: 0, ends: [0.5, 1] });
  assert.deepEqual(normalizeBarData([-10, -20]), { zero: 1, ends: [0.5, 0] });
  assert.deepEqual(normalizeBarData([-10, 0, 30]), { zero: 0.25, ends: [0, 0.25, 1] });
  assert.deepEqual(normalizeBarData([0, 0]), { zero: 0, ends: [0, 0] });
  assert.deepEqual(normalizeBarData([]), { zero: 0, ends: [] });
});

test("formats signed percentage points and drops invalid or empty input", () => {
  assert.equal(formatDeltaPercentage(" 18.407% "), "+18.41%");
  assert.equal(formatDeltaPercentage("−2.50"), "−2.5%");
  assert.equal(formatDeltaPercentage("+1,200"), "+1,200%");
  assert.equal(formatDeltaPercentage("-.001"), "0%");
  assert.equal(formatDeltaPercentage("0"), "0%");
  assert.equal(formatDeltaPercentage(""), "");
  assert.equal(formatDeltaPercentage("18%%"), "");
  assert.equal(formatDeltaPercentage("Infinity"), "");
});
