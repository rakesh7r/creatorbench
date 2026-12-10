import assert from "node:assert/strict";
import { test } from "node:test";
import {
  AUDIT_HISTORY_KEY,
  exportAuditMarkdown,
  exportAuditPrintableHtml,
  getAuditGrade,
  readAuditHistory,
  saveAuditSnapshot,
  scoreChannelAudit,
} from "../src/lib/yt-channel-audit-scorecard.ts";

const channel = { name: "Studio Nova", handle: "@studionova", niche: "Video editing", subscriberTier: "1,000–9,999" };
const auditWith = (ratings, notes = {}) => ({ channel, ratings, notes });
const strongRatings = {
  banner: 5, avatar: 5, bio: 5,
  "start-here": 5, "homepage-sections": 5, playlists: 5,
  titles: 5, thumbnails: 5, pairing: 5,
  hook: 5, pacing: 5, "retention-review": 5,
  cadence: 5, replies: 5, "community-input": 5,
  description: 5, "pinned-comment": 5, offer: 5,
};

test("aggregates six pillars using their weights and rounds after weighting", () => {
  const result = scoreChannelAudit(auditWith({ ...strongRatings, banner: 0, titles: 0, thumbnails: 0, pairing: 0 }));
  assert.equal(result.ratedCount, 18);
  assert.deepEqual(result.pillars.map(({ score }) => score), [67, 100, 0, 100, 100, 100]);
  assert.equal(result.score, 70);
  assert.equal(result.grade, "C");

  const lateRounding = scoreChannelAudit(auditWith({ banner: 0, avatar: 0, bio: 1, titles: 0, thumbnails: 0, pairing: 4 }));
  assert.equal(lateRounding.score, 19);
  assert.equal(scoreChannelAudit(auditWith(strongRatings)).score, 100);
});

test("distinguishes missing criteria from unrated criteria in the provisional score", () => {
  const empty = scoreChannelAudit(auditWith({}));
  assert.equal(empty.score, null);
  assert.equal(empty.grade, null);
  assert.deepEqual(empty.fixes, []);

  const partial = scoreChannelAudit(auditWith({ banner: 5, avatar: 0, hook: 4 }));
  assert.equal(partial.ratedCount, 3);
  assert.equal(partial.pillars[0].score, 50);
  assert.equal(partial.pillars[1].score, null);
  assert.equal(partial.score, 67);
});

test("maps score boundaries to grades from A+ to D", () => {
  const scores = [0, 69, 70, 79, 80, 89, 90, 94, 95, 100];
  assert.deepEqual(scores.map(getAuditGrade), ["D", "D", "C", "C", "B", "B", "A", "A", "A+", "A+"]);
});

test("returns the five lowest-rated high-impact fixes with pillar weight breaking ties", () => {
  const result = scoreChannelAudit(auditWith({
    avatar: 0, banner: 1, titles: 1, thumbnails: 5, hook: 0, description: 2, "start-here": 2, cadence: 3,
  }));
  assert.deepEqual(result.fixes.map(({ id }) => id), ["hook", "titles", "banner", "description", "start-here"]);

  const fewerGaps = scoreChannelAudit(auditWith({ ...strongRatings, replies: 1, offer: 2 }));
  assert.deepEqual(fewerGaps.fixes.map(({ id }) => id), ["offer", "replies"]);
  assert.deepEqual(scoreChannelAudit(auditWith(strongRatings)).fixes, []);
});

test("exports Markdown with channel details, scores, action order, and notes", () => {
  const audit = auditWith({ ...strongRatings, titles: 1, offer: 0 }, { funnel: "Check the [signup] on mobile.\n<script>example</script>" });
  const markdown = exportAuditMarkdown(audit, "2026-12-10");
  assert.match(markdown, /^# YouTube Channel Packaging & Funnel Audit\n/);
  assert.match(markdown, /- \*\*Channel:\*\* Studio Nova/);
  assert.match(markdown, /- \*\*Handle:\*\* @studionova/);
  assert.match(markdown, /- \*\*Niche:\*\* Video editing/);
  assert.match(markdown, /- \*\*Subscriber tier:\*\* 1,000–9,999/);
  assert.match(markdown, /- \*\*Report date:\*\* 2026-12-10/);
  assert.match(markdown, /Overall score:\*\* 87\/100 · Grade B/);
  assert.match(markdown, /Packaging Consistency:\*\* 73\/100 \(25% weight\)/);
  assert.match(markdown, /## Prioritized 30-Day Action Plan\n\n1\. Choose one audience-relevant offer[^\n]*\n2\. Rewrite the titles/);
  assert.ok(markdown.includes("**Notes:** Check the \\[signup\\] on mobile. \\<script\\>example\\</script\\>"));
  assert.match(markdown, /- 0\/5 · The main offer/);
});

test("printable HTML renders a print control and escapes channel text and notes", () => {
  const audit = { ...auditWith(strongRatings, { identity: "Line 1\n<img src=x onerror=alert(1)>" }), channel: { ...channel, name: "<script>example</script> & Co" } };
  const html = exportAuditPrintableHtml(audit, "2026-12-10");
  assert.match(html, /window\.print\(\)/);
  assert.match(html, /@media print/);
  assert.match(html, /100\/100 · Grade A\+/);
  assert.match(html, /&lt;script&gt;example&lt;\/script&gt; &amp; Co/);
  assert.match(html, /Line 1\n&lt;img/);
  assert.doesNotMatch(html, /<script>|<img/);
});

test("snapshots retain prior ratings and refuse to overwrite unreadable history", () => {
  const persisted = new Map();
  const storage = { getItem: (key) => persisted.get(key) ?? null, setItem: (key, value) => persisted.set(key, value) };
  const first = { id: "first", savedAt: "2026-12-01T12:00:00Z", audit: auditWith(strongRatings) };
  const second = { id: "second", savedAt: "2026-12-10T12:00:00Z", audit: auditWith({ ...strongRatings, hook: 2 }) };

  assert.deepEqual(readAuditHistory(storage), []);
  saveAuditSnapshot(storage, first);
  saveAuditSnapshot(storage, second);
  assert.deepEqual(readAuditHistory(storage), [second, first]);
  assert.equal(readAuditHistory(storage)[1].audit.ratings.hook, 5);

  const invalid = JSON.stringify([{ ...first, audit: auditWith({ ...strongRatings, hook: 6 }) }]);
  persisted.set(AUDIT_HISTORY_KEY, invalid);
  assert.throws(() => saveAuditSnapshot(storage, second), /Invalid audit history/);
  assert.equal(persisted.get(AUDIT_HISTORY_KEY), invalid);
});
