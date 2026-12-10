import assert from "node:assert/strict";
import { test } from "node:test";
import {
  STORY_WIDTH, STORY_HEIGHT, STORY_ZONES, HIGHLIGHT_CIRCLE, HIGHLIGHT_BOUNDS,
  HIGHLIGHT_PALETTES, HIGHLIGHT_PRESETS, DEFAULT_HIGHLIGHT_THEME,
  containsRect, stickerRect, storyImageRect, createHighlightPack,
  highlightCoverSvg, highlightFilenames, createHighlightZip,
} from "../src/lib/ig-story-highlight-studio.ts";

const labels = ["About", "Reviews", "FAQ", "Shop", "BTS", "Links"];

test("defines the requested 1080×1920 story UI exclusion zones exactly", () => {
  assert.equal(STORY_WIDTH, 1080);
  assert.equal(STORY_HEIGHT, 1920);
  assert.deepEqual(STORY_ZONES.top, { x: 0, y: 0, width: 1080, height: 250 });
  assert.deepEqual(STORY_ZONES.bottom, { x: 0, y: 1600, width: 1080, height: 320 });
  assert.deepEqual(STORY_ZONES.left, { x: 0, y: 250, width: 60, height: 1350 });
  assert.deepEqual(STORY_ZONES.right, { x: 1020, y: 250, width: 60, height: 1350 });
  assert.deepEqual(STORY_ZONES.safe, { x: 60, y: 250, width: 960, height: 1350 });
  const excluded = [STORY_ZONES.top, STORY_ZONES.bottom, STORY_ZONES.left, STORY_ZONES.right];
  assert.equal(excluded.reduce((sum, zone) => sum + zone.width * zone.height, 960 * 1350), 1080 * 1920);
  assert.ok(containsRect(STORY_ZONES.safe, STORY_ZONES.sticker));
});

test("detects sticker collisions, includes exact edges and clamps to the canvas", () => {
  assert.deepEqual(stickerRect(-100, 9999), { x: 0, y: 1790, width: 420, height: 130 });
  assert.ok(containsRect(STORY_ZONES.safe, stickerRect(60, 250)));
  assert.ok(containsRect(STORY_ZONES.safe, stickerRect(600, 1470)));
  assert.ok(!containsRect(STORY_ZONES.safe, stickerRect(59, 250)));
  assert.ok(!containsRect(STORY_ZONES.safe, stickerRect(600, 1471)));
  assert.ok(containsRect(STORY_ZONES.sticker, stickerRect(330, 1200)));
  assert.ok(!containsRect(STORY_ZONES.safe, { x: NaN, y: 0, width: 10, height: 10 }));
  assert.ok(!containsRect(STORY_ZONES.safe, { x: 100, y: 500, width: -1, height: 10 }));
  assert.throws(() => stickerRect(Infinity, 100), /finite/);
});

test("center crops the preview and contains every pixel in safe-framed output", () => {
  assert.deepEqual(storyImageRect(1080, 1920), { x: 0, y: 0, width: 1080, height: 1920 });
  assert.deepEqual(storyImageRect(1920, 1080), { x: -1166.6666666666665, y: 0, width: 3413.333333333333, height: 1920 });
  for (const [width, height] of [[1080, 1920], [1920, 1080], [200, 200], [1, 10000]]) {
    const rect = storyImageRect(width, height, true);
    assert.ok(containsRect(STORY_ZONES.safe, rect));
    assert.ok(Math.abs(rect.width / rect.height - width / height) < 1e-10);
  }
  for (const [width, height] of [[0, 100], [10, -1], [NaN, 4], [5, Infinity]]) assert.throws(() => storyImageRect(width, height), /dimensions/);
});

test("centers the 620 px circular highlight bounds on the full story", () => {
  assert.deepEqual(HIGHLIGHT_CIRCLE, { cx: 540, cy: 960, radius: 310, diameter: 620 });
  assert.deepEqual(HIGHLIGHT_BOUNDS, { x: 230, y: 650, width: 620, height: 620 });
  assert.equal(HIGHLIGHT_BOUNDS.x * 2 + HIGHLIGHT_BOUNDS.width, STORY_WIDTH);
  assert.equal(HIGHLIGHT_BOUNDS.y * 2 + HIGHLIGHT_BOUNDS.height, STORY_HEIGHT);
  assert.ok(containsRect(STORY_ZONES.safe, HIGHLIGHT_BOUNDS));
  // The ring's outer radius and the icon square's corners fit inside the circle.
  assert.ok(280 + 8 / 2 < HIGHLIGHT_CIRCLE.radius);
  assert.ok(Math.hypot(130, 130) < HIGHLIGHT_CIRCLE.radius);
});

test("generates cohesive 4–10 packs with semantic presets and unique safe filenames", () => {
  for (let count = 4; count <= 10; count++) {
    const pack = createHighlightPack(HIGHLIGHT_PRESETS.slice(0, count).map((p) => p.label));
    assert.equal(pack.length, count);
    assert.deepEqual(pack.map((p) => p.preset), Array.from({ length: count }, (_, i) => i));
  }
  assert.equal(createHighlightPack(labels, "emoji")[1].symbol, "⭐");
  assert.equal(createHighlightPack(labels, "monogram")[0].symbol, "AB");
  const pack = createHighlightPack(["../Shop", "../Shop", "✨", "A/B"]);
  assert.deepEqual(highlightFilenames(pack), ["01-shop.png", "02-shop.png", "03-highlight.png", "04-a-b.png"]);
  assert.throws(() => createHighlightPack(["A"]), /4–10/);
  assert.throws(() => createHighlightPack(Array(11).fill("A")), /4–10/);
  assert.throws(() => createHighlightPack(["A", "B", " ", "D"]), /label/);
});

test("emits full-sized and crop SVGs with matching artwork, escaped text and curated colors", () => {
  const cover = { ...createHighlightPack(labels)[0], symbol: '<&"' };
  for (let palette = 0; palette < HIGHLIGHT_PALETTES.length; palette++) {
    for (const style of ["solid", "gradient", "ring"]) {
      const theme = { palette, style, symbol: "icon" };
      const svg = highlightCoverSvg(cover, theme);
      assert.match(svg, /width="1080" height="1920" viewBox="0 0 1080 1920"/);
      assert.match(svg, /<path d=/);
      assert.ok(svg.includes(HIGHLIGHT_PALETTES[palette].foreground));
      assert.equal(svg.includes('<circle cx="540"'), style === "ring");
      assert.equal(svg.includes('fill="url(#bg)"'), style === "gradient");
      const crop = highlightCoverSvg(cover, theme, true);
      assert.match(crop, /width="620" height="620" viewBox="230 650 620 620"/);
      assert.equal(svg.slice(svg.indexOf('<defs>')), crop.slice(crop.indexOf('<defs>')));
    }
  }
  const monogram = highlightCoverSvg(cover, { ...DEFAULT_HIGHLIGHT_THEME, symbol: "monogram" });
  assert.match(monogram, /&lt;&amp;&quot;/);
  assert.ok(!monogram.includes('<&"'));
  assert.throws(() => highlightCoverSvg(cover, { ...DEFAULT_HIGHLIGHT_THEME, palette: 99 }), /Invalid/);
  assert.throws(() => highlightCoverSvg({ ...cover, preset: 99 }, DEFAULT_HIGHLIGHT_THEME), /Invalid/);
});

test("renders the complete ordered PNG pack before handing it to the ZIP writer", async () => {
  const covers = createHighlightPack(labels);
  const rendered = [];
  let archived = false;
  const result = await createHighlightZip(covers, DEFAULT_HIGHLIGHT_THEME, async (svg) => {
    rendered.push(svg);
    return new Blob([svg], { type: "image/png" });
  }, async (entries) => {
    archived = true;
    assert.equal(rendered.length, 6);
    assert.deepEqual(entries.map((e) => e.filename), highlightFilenames(covers));
    for (let i = 0; i < entries.length; i++) assert.equal(await entries[i].blob.text(), highlightCoverSvg(covers[i], DEFAULT_HIGHLIGHT_THEME));
    return new Blob(["zip"], { type: "application/zip" });
  });
  assert.ok(archived);
  assert.equal(result.type, "application/zip");
  await assert.rejects(createHighlightZip(covers, DEFAULT_HIGHLIGHT_THEME, async () => { throw new Error("Encoder failed"); }, async () => { assert.fail("Do not archive an incomplete set"); }), /Encoder failed/);
  await assert.rejects(createHighlightZip([], DEFAULT_HIGHLIGHT_THEME, async () => new Blob(), async () => new Blob()), /4–10/);
});
