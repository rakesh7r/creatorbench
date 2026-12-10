import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildPackagingMatrix,
  buildTestBrief,
  exportTestBrief,
  inspectTitle,
  rankCombinations,
  scoreTitle,
} from "../src/lib/yt-packaging-matrix.ts";

const titles = ["How I Edited This Photo in 5 Minutes", "Before vs. After", "My Photo Editing Workflow"];
const thumbnails = [{ name: "before.jpg" }, { name: "after.png" }, { name: "close-up.webp" }];
const details = { channel: "Frame *by* Frame", views: "24K", duration: "8:42" };

test("builds the 3×3 Cartesian product with stable row and column positions", () => {
  const matrix = buildPackagingMatrix([...titles, "Ignored fourth title"], [...thumbnails, { name: "ignored.jpg" }]);
  assert.deepEqual(matrix.map(({ id }) => id), [
    "T1–I1", "T1–I2", "T1–I3",
    "T2–I1", "T2–I2", "T2–I3",
    "T3–I1", "T3–I2", "T3–I3",
  ]);
  assert.equal(matrix[5].title, titles[1]);
  assert.deepEqual(matrix[5].thumbnail, thumbnails[2]);
  assert.deepEqual(
    buildPackagingMatrix([" ", " A title "], [null, thumbnails[1]]).map(({ id, title }) => [id, title]),
    [["T2–I2", "A title"]],
  );
});

test("truncates only over 60 mobile and 70 desktop characters and preserves graphemes", () => {
  assert.equal(inspectTitle("a".repeat(60)).mobile.truncated, false);
  const onMobile = inspectTitle("a".repeat(61));
  assert.deepEqual(onMobile.mobile, { limit: 60, truncated: true, text: "a".repeat(59) + "…" });
  assert.equal(onMobile.desktop.truncated, false);
  assert.equal(inspectTitle("a".repeat(70)).desktop.truncated, false);
  assert.equal(inspectTitle("a".repeat(71)).desktop.text, "a".repeat(69) + "…");

  const emoji = "👩🏽‍💻";
  const unicode = inspectTitle("a".repeat(58) + emoji + "ab");
  assert.equal(unicode.length, 61);
  assert.equal(unicode.mobile.text, "a".repeat(58) + emoji + "…");
  assert.equal(inspectTitle("a".repeat(100)).exceedsStudioLimit, false);
  assert.equal(inspectTitle("a".repeat(101)).exceedsStudioLimit, true);
});

test("scores curiosity, clarity and clickbait risk independently", () => {
  const specific = scoreTitle("Can 3 Photo Edits Save a Dark Portrait?");
  const generic = scoreTitle("Editing a picture");
  const hype = scoreTitle("You won't believe this INSANE secret!!");
  assert.ok(specific.curiosity > generic.curiosity);
  assert.ok(specific.clarity > hype.clarity);
  assert.ok(hype.clickbaitRisk > specific.clickbaitRisk);
  assert.ok(specific.overall > hype.overall);
  assert.deepEqual(scoreTitle(" "), { curiosity: 0, clarity: 0, clickbaitRisk: 0, overall: 0 });
  for (const score of Object.values(hype)) assert.ok(score >= 0 && score <= 10);
});

test("ranks favorites first, then ratings, title score, and matrix order", () => {
  const matrix = buildPackagingMatrix(titles, thumbnails, {
    "T3–I3": { favorite: true, rating: 1 },
    "T2–I2": { rating: 5 },
    "T3–I1": { rating: 4 },
  });
  const ranked = rankCombinations(matrix).map(({ id }) => id);
  assert.deepEqual(ranked.slice(0, 5), ["T3–I3", "T2–I2", "T3–I1", "T1–I1", "T1–I2"]);
  assert.equal(matrix[0].id, "T1–I1");
});

test("exports a ranked three-variant shortlist, full matrix and Studio instructions in Markdown and JSON", () => {
  const matrix = buildPackagingMatrix(titles, thumbnails, {
    "T3–I3": { favorite: true },
    "T2–I2": { rating: 5 },
  });
  const markdown = exportTestBrief(details, matrix, "md");
  assert.match(markdown, /^# YouTube Studio Test & Compare Brief/);
  assert.ok(markdown.includes("Frame \\*by\\* Frame"));
  assert.match(markdown, /1\. \*\*T3–I3\*\* — My Photo Editing Workflow\n   - Thumbnail: close-up\.webp/);
  assert.match(markdown, /watch time share/);
  assert.equal(markdown.match(/^- \*\*T\d–I\d\*\*/gm).length, 9);

  const json = JSON.parse(exportTestBrief(details, matrix, "json"));
  assert.equal(json.status, "ready");
  assert.equal(json.mode, "Title and thumbnail");
  assert.deepEqual(json.details, details);
  assert.deepEqual(json.shortlist.map(({ id }) => id), ["T3–I3", "T2–I2", "T1–I1"]);
  assert.equal(json.ranking.length, 9);
  assert.equal(json.shortlist[0].favorite, true);
  assert.equal(json.shortlist[1].rating, 5);
  assert.ok(json.guide.startsWith("https://support.google.com/youtube/"));
});

test("keeps over-limit titles in the ranking and filters them and duplicate packages out of the shortlist", () => {
  const matrix = buildPackagingMatrix(["Keep this title", "Keep this title", "a".repeat(101)], thumbnails.slice(0, 2), {
    "T3–I1": { favorite: true },
  });
  const brief = buildTestBrief(details, matrix);
  assert.equal(brief.ranking[0].id, "T3–I1");
  assert.deepEqual(brief.shortlist.map(({ id }) => id), ["T1–I1", "T1–I2"]);
  assert.equal(brief.mode, "Thumbnail only");
  assert.equal(buildTestBrief(details, buildPackagingMatrix(titles, thumbnails.slice(0, 1))).mode, "Title only");
  const single = buildTestBrief(details, buildPackagingMatrix(titles.slice(0, 1), thumbnails.slice(0, 1)));
  assert.equal(single.status, "draft");
  assert.equal(single.mode, null);
  const demo = buildTestBrief(details, buildPackagingMatrix(titles, [{ name: "Demo", demo: true }]));
  assert.equal(demo.status, "draft");
});
