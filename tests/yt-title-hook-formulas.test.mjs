import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_TITLE_CONSTRAINTS, PSYCHOLOGY_TRIGGERS, TITLE_FORMULAS,
  exportTitles, interpolateTitle, lintTitle, previewTitle,
} from "../src/lib/yt-title-hook-formulas.ts";

const variables = { topic: "coffee", audience: "beginners", result: "better coffee", timeframe: "7 days", alternative: "tea" };

test("catalog contains at least 30 distinct frameworks across all six triggers", () => {
  assert.ok(TITLE_FORMULAS.length >= 30);
  assert.equal(new Set(TITLE_FORMULAS.map((item) => item.id)).size, TITLE_FORMULAS.length);
  assert.equal(new Set(TITLE_FORMULAS.map((item) => item.template)).size, TITLE_FORMULAS.length);
  for (const trigger of PSYCHOLOGY_TRIGGERS) {
    assert.ok(TITLE_FORMULAS.filter((item) => item.trigger === trigger).length >= 5);
  }
  for (const formula of TITLE_FORMULAS) {
    assert.ok(formula.psychology.length > 0);
    assert.doesNotMatch(interpolateTitle(formula.template, variables), /\{\w+\}/);
  }
});

test("interpolation replaces repeated variables literally and keeps missing fields visible", () => {
  assert.equal(interpolateTitle("{topic} for {audience} in {timeframe}", variables), "coffee for beginners in 7 days");
  assert.equal(interpolateTitle("{topic} {topic}", { topic: " $& {result} " }), "$& {result} $& {result}");
  assert.equal(interpolateTitle("{topic} {unknown} {audience}", { topic: "  cold\n brew  ", audience: " " }), "cold brew {unknown} {audience}");
  assert.equal(interpolateTitle("{constructor}", {}), "{constructor}");
});

test("negative constraints flag punctuation, caps spam and clichés without modifying titles", () => {
  const title = "SHOCKING TRUTH: YOU WON’T BELIEVE THIS — ultimate guide";
  assert.deepEqual(lintTitle(title).map((issue) => issue.rule), ["noColons", "noEmDashes", "noCaps", "noCliches"]);
  assert.deepEqual(lintTitle("The API I use for YouTube"), []);
  assert.ok(lintTitle("COFFEE!").some((issue) => issue.rule === "noCaps"));
  assert.ok(lintTitle("Coffee：my recipe").some((issue) => issue.rule === "noColons"));
  for (const phrase of ["game-changer", "mind blowing", "Unlock your potential", "This changes everything"]) {
    assert.ok(lintTitle(phrase).some((issue) => issue.rule === "noCliches"));
  }
  const disabled = Object.fromEntries(Object.keys(DEFAULT_TITLE_CONSTRAINTS).map((rule) => [rule, false]));
  assert.deepEqual(lintTitle(title, disabled), []);
  assert.deepEqual(lintTitle("coffee: notes", { ...disabled, noColons: true }).map((issue) => issue.rule), ["noColons"]);
});

test("under-60 constraint is strict and counts Unicode code points", () => {
  const constraints = { ...DEFAULT_TITLE_CONSTRAINTS, under60: true };
  assert.deepEqual(lintTitle("😀".repeat(59), constraints), []);
  assert.deepEqual(lintTitle("😀".repeat(60), constraints).map((issue) => issue.rule), ["under60"]);
});

test("mobile and desktop previews preserve boundary titles and truncate without splitting emoji", () => {
  for (const [device, limit] of [["mobile", 60], ["desktop", 70]]) {
    assert.deepEqual(previewTitle("x".repeat(limit), device), { text: "x".repeat(limit), truncated: false, count: limit, limit });
    assert.deepEqual(previewTitle("😀".repeat(limit + 1), device), { text: "😀".repeat(limit), truncated: true, count: limit + 1, limit });
  }
  assert.deepEqual(previewTitle(""), { text: "", truncated: false, count: 0, limit: 60 });
});

test("exports preserve selected title order and escape Markdown syntax", () => {
  assert.equal(exportTitles(["Coffee", "Tea"], "txt"), "Coffee\n\nTea");
  assert.equal(exportTitles(["Coffee", "Tea"], "md"), "# YouTube title shortlist\n\n- Coffee\n- Tea\n");
  assert.equal(exportTitles(["[coffee](https://example.com)"], "md"), "# YouTube title shortlist\n\n- \\[coffee\\]\\(https://example\\.com\\)\n");
  assert.equal(exportTitles([], "txt"), "");
});
