import assert from "node:assert/strict";
import { test } from "node:test";
import {
  X_LIMITS, addBreathingRoom, analyzeXScannability, countXCharacters,
  formatXBullets, splitXFold, stripTrailingSpaces,
} from "../src/lib/x-longform-formatter.ts";

test("uses 280 / 25,000 limits and 23 characters per URL regardless of length", () => {
  assert.deepEqual(X_LIMITS, { standard: 280, premium: 25_000 });
  for (const url of ["https://x.com", "http://example.com", `https://example.com/${"path/".repeat(70)}`, "example.com", "www.example.com", "example.technology", "example.design?ref=1"]) {
    assert.equal(countXCharacters(url), 23, url);
    assert.equal(countXCharacters(`See ${url} now`), 31);
  }
  assert.equal(countXCharacters("https://x.com https://example.com"), 47);
  assert.equal(countXCharacters("See (https://example.com/path)."), 30);
  assert.equal(countXCharacters("https://example.com/wiki/Test_(thing)"), 23);
  assert.equal(countXCharacters("a@example.com"), 13);
  assert.equal(countXCharacters("#hello @you"), 11);
});

test("weights CJK and complete emoji sequences and normalizes composed accents", () => {
  assert.equal(countXCharacters("Hello"), 5);
  assert.equal(countXCharacters("你好"), 4);
  assert.equal(countXCharacters("👨‍👩‍👧‍👦 👍🏽 🇮🇳 1️⃣"), 11);
  assert.equal(countXCharacters("cafe\u0301"), 4);
  assert.equal(countXCharacters(""), 0);
});

test("fold fits short text and splits at five estimated lines, retaining every character", () => {
  assert.deepEqual(splitXFold("short"), { visible: "short", hidden: "", cutoff: 5, hasFold: false });
  const text = "one\ntwo\nthree\nfour\nfive\nsix";
  const fold = splitXFold(text);
  assert.equal(fold.visible, "one\ntwo\nthree\nfour\nfive");
  assert.equal(fold.hidden, "\nsix");
  assert.equal(fold.visible + fold.hidden, text);
  assert.equal(splitXFold("a\n\nb\n\nc").hasFold, false);
  assert.equal(splitXFold("a\n\nb\n\nc\n").hasFold, true);
  assert.equal(splitXFold("").hasFold, false);
});

test("fold respects wrapped lines, weighted characters, graphemes and atomic URLs", () => {
  assert.equal(splitXFold("a".repeat(260)).hasFold, false);
  assert.equal(splitXFold("a".repeat(261)).cutoff, 260);
  assert.equal(splitXFold("你".repeat(141)).cutoff, 140);
  const emoji = "👨‍👩‍👧‍👦";
  const folded = splitXFold(emoji.repeat(141));
  assert.equal(folded.visible, emoji.repeat(140));
  const url = `https://example.com/${"a".repeat(280)}`;
  const text = `A hook\n\n${url}`;
  assert.equal(splitXFold(text).visible, "A hook\n\n");
  assert.equal(splitXFold(text).hidden, url);
  const words = "word ".repeat(80);
  const fold = splitXFold(words);
  assert.equal(fold.visible + fold.hidden, words);
  assert.ok(!fold.visible.endsWith("wor"));
});

test("analyzes average paragraph size, whitespace, walls of text and hook punchiness", () => {
  const wall = "x".repeat(209);
  const metrics = analyzeXScannability(`A short hook\n\n${wall}`);
  assert.equal(metrics.paragraphCount, 2);
  assert.equal(metrics.averageParagraphLength, 111);
  assert.deepEqual(metrics.wallParagraphs, [{ paragraph: 2, lines: 5 }]);
  assert.ok(metrics.whitespaceRatio > 0 && metrics.whitespaceRatio < 1);
  assert.equal(metrics.hookScore, 100);
  assert.equal(analyzeXScannability("a".repeat(208)).wallParagraphs.length, 0);
  assert.equal(analyzeXScannability("a\nb\nc\nd\ne").wallParagraphs.length, 1);
  assert.ok(analyzeXScannability("word ".repeat(40)).hookScore < metrics.hookScore);
  assert.equal(analyzeXScannability("").score, 0);
  assert.equal(analyzeXScannability("  \n ").hookScore, 0);
});

test("formats bullets without rewriting inline hyphens and strips trailing spaces", () => {
  const text = "Intro - keep this\n- one  \n* two\n1. three\n2) four\n• five\n→ six";
  const expected = "Intro - keep this\n→ one\n→ two\n→ three\n→ four\n→ five\n→ six";
  assert.equal(formatXBullets(text), expected);
  assert.equal(formatXBullets(expected), expected);
  assert.equal(formatXBullets("- one", "dot"), "• one");
  assert.equal(stripTrailingSpaces("  keep indent \t\nnext \n"), "  keep indent\nnext\n");
});

test("breathing room splits dense paragraphs at sentences without losing text", () => {
  const sentence = "This is a complete sentence about shipping useful things to real people.";
  const text = Array(8).fill(sentence).join(" ");
  const spaced = addBreathingRoom(text);
  assert.ok(spaced.includes("\n\n"));
  assert.equal(spaced.replace(/\s+/g, " "), text);
  assert.equal(addBreathingRoom(spaced), spaced);
  assert.equal(addBreathingRoom("Short.\n\nAlready spaced."), "Short.\n\nAlready spaced.");
  assert.equal(addBreathingRoom(""), "");
  assert.ok(addBreathingRoom("long unpunctuated paragraph ".repeat(30)).includes("\n\n"));
  const punctuation = `${text} !!!`;
  assert.equal(addBreathingRoom(punctuation).replace(/\s+/g, " "), punctuation);
});
