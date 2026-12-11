import assert from "node:assert/strict";
import { test } from "node:test";
import {
  calendarDays,
  formatPlannerBackup,
  formatPlannerCsv,
  getPlannerMetrics,
  importPieces,
  localDateKey,
  movePiece,
  parsePlannerBackup,
  parseSponsorAmount,
  removePiece,
  savePiece,
  seedChecklist,
} from "../src/lib/launch-planner.ts";

const piece = {
  id: "video",
  title: 'A launch, with "quotes"',
  platform: "YouTube",
  stage: "Editing",
  publishDate: "2028-02-29",
  sponsorCents: 12345,
  checklist: [{ label: "Hook scripted", done: true }],
};

test("round-trips a complete backup and rejects malformed dates and duplicate IDs", () => {
  assert.deepEqual(parsePlannerBackup(formatPlannerBackup([piece])), [piece]);
  assert.throws(() => parsePlannerBackup(formatPlannerBackup([{ ...piece, publishDate: "2027-02-29" }])), /position 1/);
  assert.throws(() => parsePlannerBackup(formatPlannerBackup([piece, piece])), /position 2/);
  assert.throws(() => parsePlannerBackup(formatPlannerBackup([{ ...piece, sponsorCents: 1.25 }])), /position 1/);
  assert.throws(() => parsePlannerBackup('{"version":2,"pieces":[]}'), /version 1/);
});

test("exports escaped CSV with checklist state and stores money in whole cents", () => {
  const csv = formatPlannerCsv([piece, { ...piece, title: " =1+1" }]);
  assert.ok(csv.includes('"A launch, with ""quotes""","YouTube","Editing","2028-02-29","123.45","[x] Hook scripted"'));
  assert.ok(csv.includes(`"' =1+1"`));
  assert.equal(parseSponsorAmount("7.10"), 710);
  assert.equal(parseSponsorAmount(".05"), 5);
  assert.equal(parseSponsorAmount(""), null);
  assert.throws(() => parseSponsorAmount("-1"), /non-negative/);
  assert.throws(() => parseSponsorAmount("0.001"), /two decimal places/);
  assert.equal(seedChecklist("YouTube").length, 5);
  assert.notDeepEqual(seedChecklist("YouTube"), seedChecklist("Newsletter"));
});

test("builds complete Monday-first weeks and counts unpublished dates in the current month", () => {
  const days = calendarDays(new Date(2028, 1, 29)).map(localDateKey);
  assert.equal(days.length % 7, 0);
  assert.equal(days[0], "2028-01-31");
  assert.equal(days.at(-1), "2028-03-05");
  assert.ok(days.includes(piece.publishDate));

  assert.deepEqual(getPlannerMetrics([
    piece,
    { ...piece, stage: "Published" },
    { ...piece, stage: "Idea", publishDate: "2028-03-01", sponsorCents: null },
    { ...piece, stage: "Scripting", publishDate: "", sponsorCents: 55 },
  ], "2028-02"), { inProduction: 2, scheduled: 1, published: 1, sponsorCents: 24745n });
});

test("persists edits, merges by ID, and leaves saved state intact if storage rejects a write", () => {
  const browser = new EventTarget();
  let raw = null;
  let failWrite = false;
  let changes = 0;
  browser.localStorage = {
    getItem: () => raw,
    setItem: (_key, value) => {
      if (failWrite) throw new Error("Quota exceeded");
      raw = value;
    },
  };
  browser.addEventListener("creatorbench:launch-planner-change", () => changes++);
  globalThis.window = browser;
  try {
    savePiece(piece, true);
    movePiece(piece.id, "Published");
    const imported = { ...piece, id: "newsletter", platform: "Newsletter" };
    assert.equal(importPieces([piece, imported]), 1);
    assert.equal(importPieces([piece, imported]), 0);
    assert.deepEqual(parsePlannerBackup(raw), [{ ...piece, stage: "Published" }, imported]);

    failWrite = true;
    assert.throws(() => removePiece(piece.id), /browser storage/);
    assert.equal(changes, 3);
    failWrite = false;
    removePiece(piece.id);
    assert.deepEqual(parsePlannerBackup(raw), [imported]);
    assert.equal(changes, 4);
  } finally {
    delete globalThis.window;
  }
});
