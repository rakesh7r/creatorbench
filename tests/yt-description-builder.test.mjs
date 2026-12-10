import assert from "node:assert/strict";
import { test } from "node:test";
import {
  AFFILIATE_DISCLOSURES, STARTER_PRESETS, aboveTheFoldPreview, assembleDescription,
  extractHook, isChannelPreset, serializePreset, validateDescription, validateHashtags, validateTags,
} from "../src/lib/yt-description-builder.ts";

const blocks = [
  { kind: "links", enabled: true, text: "  Subscribe → example.com\r\nResources  " },
  { kind: "sponsor", enabled: false, text: "Hidden sponsor" },
  { kind: "hook", enabled: true, text: "The hook" },
  { kind: "gear", enabled: true, text: "  " },
];

test("assembles enabled blocks in the supplied order, trims boundaries, and preserves internal lines", () => {
  assert.equal(assembleDescription(blocks), "Subscribe → example.com\nResources\n\nThe hook");
  assert.equal(assembleDescription([...blocks].reverse()), "The hook\n\nSubscribe → example.com\nResources");
  assert.equal(assembleDescription([]), "");
  assert.equal(blocks[0].text.startsWith("  "), true);
});

test("extracts two opening lines and previews desktop/mobile character and line folds", () => {
  assert.equal(extractHook(" First\nSecond\nThird "), "First\nSecond");
  for (const [device, limit] of [["desktop", 150], ["mobile", 100]]) {
    assert.deepEqual(aboveTheFoldPreview("x".repeat(limit), device), { text: "x".repeat(limit), truncated: false, limit });
    assert.deepEqual(aboveTheFoldPreview("x".repeat(limit + 1), device), { text: "x".repeat(limit), truncated: true, limit });
  }
  assert.equal(aboveTheFoldPreview("First\nSecond\nThird").text, "First\nSecond");
  assert.equal(aboveTheFoldPreview("First\nSecond\nThird").truncated, true);
  assert.equal(aboveTheFoldPreview("x".repeat(76) + "\nThird").text, "x".repeat(76));
  assert.equal(aboveTheFoldPreview("😀".repeat(151)).text, "😀".repeat(150));
  assert.equal(aboveTheFoldPreview("").truncated, false);
});

test("validates description boundaries without clipping the output", () => {
  assert.equal(validateDescription("x".repeat(5000)).valid, true);
  assert.deepEqual(validateDescription("x".repeat(5001)), { count: 5001, limit: 5000, remaining: -1, valid: false });
  assert.equal(validateDescription("😀").count, 1);
});

test("normalizes comma-separated tags and counts separators and multi-word quotation marks", () => {
  assert.deepEqual(validateTags(" , tech review, camera ,, "), {
    tags: ["tech review", "camera"], text: "tech review, camera", count: 20, limit: 500, remaining: 480, valid: true,
  });
  assert.equal(validateTags("").count, 0);
  assert.equal(validateTags("x".repeat(500)).valid, true);
  assert.equal(validateTags("x".repeat(501)).valid, false);
  assert.equal(validateTags("x".repeat(497) + ", a").valid, true);
});

test("checks hashtags across the assembled description at 3 and 15, including Unicode", () => {
  const text = (count) => Array.from({ length: count }, (_, i) => `#tag${i}`).join(" ");
  assert.equal(validateHashtags(text(3)).exceedsDisplay, false);
  assert.equal(validateHashtags(text(4)).exceedsDisplay, true);
  assert.equal(validateHashtags(text(15)).valid, true);
  assert.equal(validateHashtags(text(16)).exceedsRecommended, true);
  assert.equal(validateHashtags(text(16)).valid, false);
  assert.deepEqual(validateHashtags("#日本語 #café #tutorial").display, ["#日本語", "#café", "#tutorial"]);
  assert.equal(validateHashtags("https://example.com/#fragment").count, 0);
  assert.equal(validateHashtags(assembleDescription([{ ...blocks[0], text: "#one" }, { ...blocks[1], text: "#hidden" }])).count, 1);
});

test("starter templates and disclosure presets serialize without losing disabled blocks or order", () => {
  assert.deepEqual(STARTER_PRESETS.map((preset) => preset.name), ["Tech Review", "Tutorial", "Podcast"]);
  for (const preset of STARTER_PRESETS) {
    assert.equal(isChannelPreset(preset), true);
    assert.deepEqual(JSON.parse(serializePreset(preset, "json")), { version: 1, ...preset });
    assert.ok(serializePreset(preset, "txt").startsWith(assembleDescription(preset.blocks)));
    assert.ok(serializePreset(preset, "md").includes("## YouTube tags"));
    assert.ok(serializePreset(preset, "txt").includes(validateTags(preset.tags).text));
  }
  assert.match(AFFILIATE_DISCLOSURES.affiliate, /commission/);
  assert.match(AFFILIATE_DISCLOSURES.amazon, /Amazon Associate/);
  assert.match(AFFILIATE_DISCLOSURES.sponsored, /paid/);
  assert.equal(isChannelPreset(null), false);
  assert.equal(isChannelPreset({ ...STARTER_PRESETS[0], blocks: [null] }), false);
  assert.equal(isChannelPreset({ ...STARTER_PRESETS[0], blocks: Array(8).fill(STARTER_PRESETS[0].blocks[0]) }), false);
  assert.equal(isChannelPreset({ ...STARTER_PRESETS[0], tags: 123 }), false);
});
