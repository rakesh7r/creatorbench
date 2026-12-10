import assert from "node:assert/strict";
import { test } from "node:test";
import { analyzeHookPacing, exportHookChecklist, formatHookTime } from "../src/lib/hook-retention-timer.ts";

const marks = (...times) => times.map((time) => ({ time, note: "" }));

test("hook window includes 3s, excludes opening boundary and changes beyond 3s", () => {
  const input = marks(3.001, 3, 1.5, 0, 1.5, 10, -1, NaN, Infinity);
  const report = analyzeHookPacing(10, input);
  assert.deepEqual(report.hookWindow, { start: 0, end: 3, cutCount: 2 });
  assert.deepEqual(report.cuts.map((cut) => cut.time), [1.5, 3, 3.001]);
  assert.equal(input[0].time, 3.001, "does not mutate input");
  assert.deepEqual(analyzeHookPacing(2, marks(1, 2)).hookWindow, { start: 0, end: 2, cutCount: 1 });
});

test("ASL includes opening/closing shots; CPM counts changes rather than shots", () => {
  const report = analyzeHookPacing(12, marks(2, 5, 8));
  assert.equal(report.averageShotLength, 3);
  assert.equal(report.cutsPerMinute, 15);
  assert.deepEqual(report.longestStaticStretch, { start: 8, end: 12, duration: 4 });
  assert.deepEqual(report.slowStretches, []);
});

test("flags strictly greater than 4s gaps including leading and trailing stretches", () => {
  const report = analyzeHookPacing(16, marks(5, 8));
  assert.deepEqual(report.slowStretches, [
    { start: 0, end: 5, duration: 5 },
    { start: 8, end: 16, duration: 8 },
  ]);
  assert.deepEqual(report.longestStaticStretch, { start: 8, end: 16, duration: 8 });
  assert.match(report.checklist.map((item) => item.text).join(" "), /00:08.00–00:16.00/);
  const noCuts = analyzeHookPacing(9, []);
  assert.equal(noCuts.averageShotLength, 9);
  assert.equal(noCuts.cutsPerMinute, 0);
  assert.deepEqual(noCuts.longestStaticStretch, { start: 0, end: 9, duration: 9 });
});

test("validates duration and produces bounded heuristic scores and useful tips", () => {
  for (const value of [0, -1, NaN, Infinity]) assert.throws(() => analyzeHookPacing(value, []), RangeError);
  const brisk = analyzeHookPacing(6, marks(1, 2, 3, 4, 5));
  assert.equal(brisk.score, 100);
  assert.equal(brisk.grade, "Brisk");
  assert.match(brisk.checklist[0].text, /readable/);
  const slow = analyzeHookPacing(30, []);
  assert.equal(slow.grade, "Needs tightening");
  assert.match(slow.checklist[0].text, /first 1.5s/);
  for (const report of [brisk, slow, analyzeHookPacing(0.01, [])]) {
    assert.ok(report.score >= 0 && report.score <= 100);
    assert.ok(Number.isFinite(report.averageShotLength));
  }
});

test("exports timestamped Markdown and structured JSON with notes and tightening ranges", () => {
  const report = analyzeHookPacing(12, [{ time: 2, note: "Text pop" }, { time: 2, note: "Zoom" }, { time: 7, note: "Trim\n*pause*" }]);
  const json = JSON.parse(exportHookChecklist(report, "json"));
  assert.deepEqual(json, report);
  assert.equal(json.cuts[0].note, "Text pop; Zoom");
  assert.equal(json.slowStretches.length, 2);
  const markdown = exportHookChecklist(report, "markdown");
  assert.match(markdown, /# Hook & Cut-Pacing Edit Checklist/);
  assert.match(markdown, /First 3.00s cuts: 1/);
  assert.match(markdown, /Average shot length: 4.00s/);
  assert.match(markdown, /Cuts per minute: 10.00/);
  assert.match(markdown, /- \[ \] 00:02.00 — Review 00:02.00–00:07.00/);
  assert.ok(markdown.includes("Trim \\*pause\\*"));
  assert.equal(formatHookTime(59.999), "01:00.00");
  assert.equal(formatHookTime(65.05), "01:05.05");
});
