import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildChecklist,
  formatQaReport,
  getReadiness,
  readChecklistData,
  toggleCheck,
  updateChecklistData,
  upsertCustomCheck,
} from "../src/lib/yt-upload-checklist.ts";

const customCheck = { id: "custom-brand", category: "packaging", label: "Review brand colors", required: true };

test("calculates readiness from the active checks and rounds partial completion", () => {
  const entries = buildChecklist("short");
  const sample = entries.slice(0, 3);
  const checkedIds = sample.slice(0, 2).map(({ id }) => id);
  const partial = getReadiness(buildChecklist("short", [], checkedIds).slice(0, 3));

  assert.equal(getReadiness([]).percentage, 0);
  assert.equal(getReadiness(entries).percentage, 0);
  assert.equal(getReadiness(buildChecklist("short", [], ["missing-id"])).complete, 0);
  assert.equal(partial.complete, 2);
  assert.equal(partial.total, 3);
  assert.equal(partial.percentage, 67);
  assert.equal(getReadiness(buildChecklist("short", [], entries.map(({ id }) => id))).percentage, 100);
});

test("detects unchecked required steps by profile and stage", () => {
  const openIds = (profile, checkedIds = []) => getReadiness(buildChecklist(profile, [], checkedIds)).blockers.map(({ id }) => id);
  const sponsored = openIds("sponsored");

  for (const id of ["ftc-disclosure", "copyright-audio", "end-screens", "pinned-comment", "community-post"]) {
    assert.ok(sponsored.includes(id), `Sponsored Video should require ${id}`);
  }
  assert.ok(!sponsored.includes("chapters"));
  assert.ok(!openIds("long-form").includes("ftc-disclosure"));
  assert.ok(!openIds("short").includes("end-screens"));
  assert.ok(openIds("short").includes("short-framing"));

  const allPrePublishIds = buildChecklist("sponsored").filter(({ category }) => category !== "engagement").map(({ id }) => id);
  assert.deepEqual(openIds("sponsored", allPrePublishIds), ["pinned-comment", "community-post", "public-playback"]);
  assert.deepEqual(openIds("sponsored", sponsored), []);
});

test("adds, edits, and toggles custom checks independently of starter profiles", () => {
  const checks = upsertCustomCheck([], { ...customCheck, label: ` ${customCheck.label} ` });
  assert.deepEqual(checks, [customCheck]);
  assert.throws(() => upsertCustomCheck(checks, { ...customCheck, label: "  " }), /enter a name/i);

  const checkedIds = toggleCheck([], customCheck.id);
  const edited = upsertCustomCheck(checks, { ...customCheck, label: "Verify brand palette" });
  assert.equal(edited.length, 1);
  assert.equal(checks[0].label, "Review brand colors");
  assert.deepEqual(buildChecklist("short", edited, checkedIds).at(-1), { ...edited[0], done: true });

  const entries = buildChecklist("long-form", edited, toggleCheck(checkedIds, customCheck.id));
  assert.ok(getReadiness(entries).blockers.some(({ id }) => id === customCheck.id));
  assert.equal(getReadiness(buildChecklist("long-form", [], checkedIds)).complete, 0);
});

test("exports a Markdown handoff with separate stage statuses and checked and open items", () => {
  const entries = buildChecklist("sponsored", [{ ...customCheck, label: "Check [brand]*\nassets" }]);
  const report = formatQaReport({
    title: "  A [launch]\n# video  ",
    profile: "sponsored",
    entries: entries.map((entry) => ({ ...entry, done: entry.category !== "engagement" })),
    recordedAt: "2026-12-10T10:00:00.000Z",
  });

  assert.ok(report.startsWith("# YouTube QA Sign-Off\n"));
  assert.ok(report.includes("- **Video:** A \\[launch\\] \\# video\n"));
  assert.ok(report.includes("- **Profile:** Sponsored Video\n"));
  assert.ok(report.includes("- **Recorded (UTC):** 2026-12-10T10:00:00.000Z\n"));
  assert.ok(report.includes("- **Overall completion:** 80% (16/20)\n"));
  assert.ok(report.includes("- **Pre-publish:** Ready to publish\n"));
  assert.ok(report.includes("- **First hour:** 3 required checks open\n"));
  assert.ok(report.includes("- [x] Check \\[brand\\]\\* assets **(Required Blocker)**\n"));
  assert.ok(report.includes("## Post-Publish Engagement\n"));
  assert.ok(report.includes("- [ ] Publish and pin the launch comment **(Required Blocker)**\n"));
  assert.ok(report.includes("- [ ] Reply to early comments\n"));
});

test("keeps saved upload snapshots when custom channel checks change", () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  assert.deepEqual(readChecklistData(storage), { customChecks: [], logs: [] });
  const log = {
    id: "upload-1",
    title: "Channel trailer",
    profile: "long-form",
    entries: buildChecklist("long-form", [customCheck]).map((entry) => ({ ...entry, done: true })),
    recordedAt: "2026-12-10T10:00:00.000Z",
  };

  updateChecklistData(storage, () => ({ customChecks: [customCheck], logs: [log] }));
  updateChecklistData(storage, (current) => ({ ...current, customChecks: [] }));

  assert.deepEqual(readChecklistData(storage), { customChecks: [], logs: [log] });
  const [key] = values.keys();
  values.set(key, '{"customChecks":[],"logs":[null]}');
  assert.throws(() => updateChecklistData(storage, () => ({ customChecks: [], logs: [] })), /could not be read/i);
  assert.equal(values.get(key), '{"customChecks":[],"logs":[null]}');
});
