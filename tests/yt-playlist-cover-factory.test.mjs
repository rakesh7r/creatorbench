import assert from "node:assert/strict";
import { test } from "node:test";
import {
  COVER_WIDTH,
  COVER_HEIGHT,
  DEFAULT_TEMPLATE,
  badgeText,
  buildCoverZip,
  coverFilenames,
  coverNumber,
  createCoverItems,
  playlistSafeZones,
  resizeCoverItems,
  sanitizeFilename,
} from "../src/lib/yt-playlist-cover-factory.ts";

test("reserves the right 36% of a 1280 × 720 cover and pads text inside the clear area", () => {
  assert.equal(COVER_WIDTH, 1280);
  assert.equal(COVER_HEIGHT, 720);
  const { clear, bar, text } = playlistSafeZones();
  assert.deepEqual(clear, { x: 0, y: 0, width: 819, height: 720 });
  assert.deepEqual(bar, { x: 819, y: 0, width: 461, height: 720 });
  assert.ok(Math.abs(clear.width / COVER_WIDTH - 0.64) < 0.001);
  assert.ok(text.x > clear.x && text.x + text.width < bar.x);
  assert.ok(text.y > clear.y && text.y + text.height < clear.height);
});

test("numbers a 2–12 cover batch in order and preserves existing edits on resize", () => {
  const items = createCoverItems(["Intro", "The setup"]);
  items[0] = { ...items[0], title: "Edited intro", count: 9 };
  const resized = resizeCoverItems(items, 20);
  assert.equal(resized.length, 12);
  assert.deepEqual(resized.slice(0, 2), items);
  assert.deepEqual(resizeCoverItems(resized, 1), items);
  assert.equal(resized[2].count, 3);
  assert.equal(resized[11].count, 12);
  assert.equal(coverNumber(0, resized.length), "01");
  assert.equal(coverNumber(11, resized.length), "12");
  assert.equal(badgeText(items[0], DEFAULT_TEMPLATE), "Episode 9");
  assert.equal(badgeText({ ...items[0], count: 1 }, { ...DEFAULT_TEMPLATE, badgeLabel: "Videos" }), "1 Video");
  assert.equal(badgeText({ ...items[0], count: 0 }, DEFAULT_TEMPLATE), "");
});

test("sanitizes title and series slugs and keeps duplicate titles unique by position", () => {
  const items = createCoverItems(["../Café: Setup / A?", "../Café: Setup / A?", "🌿"]);
  assert.deepEqual(coverFilenames(items, "Résumé & Demo"), [
    "01-resume-demo-cafe-setup-a.png",
    "02-resume-demo-cafe-setup-a.png",
    "03-resume-demo-cover-3.png",
  ]);
  assert.equal(sanitizeFilename("a".repeat(100)).length, 60);
  assert.equal(sanitizeFilename(".." + "/".repeat(80)), "cover");
});

test("the ZIP builder renders and archives covers in batch order", async () => {
  const items = createCoverItems(["Zebras", "Apples"]);
  const template = { ...DEFAULT_TEMPLATE, seriesName: "" };
  const rendered = [];
  const zip = new Blob([], { type: "application/zip" });
  const result = await buildCoverZip(items, template, async (item, index) => {
    rendered.push([item.title, index]);
    return new Blob([item.title], { type: "image/png" });
  }, async (entries) => {
    assert.deepEqual(entries.map(({ filename }) => filename), ["01-zebras.png", "02-apples.png"]);
    assert.deepEqual(await Promise.all(entries.map(({ blob }) => blob.text())), ["Zebras", "Apples"]);
    return zip;
  });
  assert.equal(result, zip);
  assert.deepEqual(rendered, [["Zebras", 0], ["Apples", 1]]);
  await assert.rejects(buildCoverZip([], template), /Choose 2–12 covers/);
});
