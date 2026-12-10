import assert from "node:assert/strict";
import { test } from "node:test";
import {
  analyzeKeywordAlignment,
  cleanTags,
  countTagCharacters,
  exportTags,
  formatStudioTags,
  parseTagPacks,
  serializeTagPacks,
  trimTagsToFit,
} from "../src/lib/yt-tag-keyword-organizer.ts";

test("cleans pasted tags and merging preserves the spelling and order of the first occurrence", () => {
  const tags = cleanTags(' Tutorial, "Camera   Setup"\r\nGear\n,tutorial, ,"" ');
  assert.deepEqual(tags, ["Tutorial", "Camera Setup", "Gear"]);
  assert.deepEqual(cleanTags([...tags, "camera setup", "GEAR", "Lighting"]), [
    "Tutorial", "Camera Setup", "Gear", "Lighting",
  ]);
  assert.equal(formatStudioTags(tags), "Tutorial,Camera Setup,Gear");
  assert.deepEqual(cleanTags(formatStudioTags(tags)), tags);
});

test("counts separators and implicit phrase quotes at the exact 500-character boundary", () => {
  const startingTags = ["a", "b", "c", "d"].map((letter) => letter.repeat(99));
  const phrase = `${"e".repeat(96)} f`;
  const exact = [...startingTags, phrase];
  const over = [...startingTags, `${phrase}f`];

  assert.equal(countTagCharacters([]), 0);
  assert.equal(countTagCharacters('go,"🎥 guide",GO'), 12);
  assert.equal(countTagCharacters(exact), 500);
  assert.equal(countTagCharacters(over), 501);
  assert.deepEqual(trimTagsToFit(exact), exact);
  assert.deepEqual(trimTagsToFit([...over, phrase, "extra"]), exact);
  assert.deepEqual(trimTagsToFit(["z".repeat(501)]), []);
});

test("scores distinct complete phrases in the title or first two lines of the description", () => {
  const alignment = analyzeKeywordAlignment(
    ["C++", "camera setup", "lens", "CAMERA SETUP", "cat", "lighting", "studio lights"],
    "C++ tutorial: Lens catalog from the studio",
    "Lights on for this CAMERA setup.\r\nHere's a lens comparison.\r\nLighting tips are below.",
  );

  assert.deepEqual(alignment, {
    keywords: [
      { tag: "C++", inTitle: true, inDescription: false },
      { tag: "camera setup", inTitle: false, inDescription: true },
      { tag: "lens", inTitle: true, inDescription: true },
      { tag: "cat", inTitle: false, inDescription: false },
      { tag: "lighting", inTitle: false, inDescription: false },
      { tag: "studio lights", inTitle: false, inDescription: false },
    ],
    aligned: 3,
    score: 50,
  });
  assert.equal(analyzeKeywordAlignment([], "", "").score, 0);
  assert.equal(analyzeKeywordAlignment(["café"], "CAFE\u0301", "").score, 100);
});

test("exports tags as escaped CSV and preserves the original text in JSON", () => {
  const tags = ['Lens "Test"', "lens \"test\"", "=2+2", "Camera Setup"];
  assert.equal(exportTags(tags, "csv"), 'Tag\r\n"Lens ""Test"""\r\n"\'=2+2"\r\n"Camera Setup"');
  assert.deepEqual(JSON.parse(exportTags(tags, "json")), {
    tags: ['Lens "Test"', "=2+2", "Camera Setup"],
  });
});

test("round-trips named topic packs and recovers usable packs from invalid stored entries", () => {
  const packs = [
    { name: "Gear Reviews", tags: ["camera setup", "Lens"] },
    { name: "Tutorial Series", tags: ["how to", "setup"] },
  ];
  assert.deepEqual(parseTagPacks(serializeTagPacks(packs)), packs);
  assert.deepEqual(parseTagPacks(JSON.stringify([
    null,
    { name: "broken", tags: true },
    { name: " Gear Reviews ", tags: ["camera setup", "Lens", 1, "LENS"] },
    { name: "GEAR REVIEWS", tags: ["duplicate pack name"] },
    packs[1],
  ])), packs);
  assert.deepEqual(parseTagPacks(null), []);
  assert.deepEqual(parseTagPacks("{invalid"), []);
});
