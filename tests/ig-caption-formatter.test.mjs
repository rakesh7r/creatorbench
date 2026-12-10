import assert from "node:assert/strict";
import { test } from "node:test";
import {
  analyzeIgCaption, appendHashtags, BRAILLE_BLANK, calculateIgFold,
  countCaptionCharacters, formatIgCaption, parseHashtagVault, uniqueHashtags,
} from "../src/lib/ig-caption-formatter.ts";

test("Feed and Reels use separate character budgets without splitting emoji", () => {
  const caption = "😀".repeat(150);
  for (const [mode, budget] of [["feed", 125], ["reels", 55]]) {
    const fold = calculateIgFold(caption, mode);
    assert.equal(countCaptionCharacters(fold.visible), budget);
    assert.equal(fold.visible + fold.hidden, caption);
    assert.equal(fold.truncated, true);
    assert.equal(calculateIgFold("x".repeat(budget), mode).truncated, false);
  }
  assert.equal(calculateIgFold("short", "feed").visible, "short");
  assert.equal(calculateIgFold("", "reels").truncated, false);
});

test("explicit newlines and simulated wrapping consume mobile lines", () => {
  assert.equal(calculateIgFold("Hook\nDetail\nCTA", "feed").visible, "Hook\nDetail");
  assert.equal(calculateIgFold("Hook\nDetail", "reels").visible, "Hook");
  assert.equal(calculateIgFold("x".repeat(64) + "\nCTA", "feed").visible, "x".repeat(64));
  assert.equal(calculateIgFold("Hook\r\nDetail", "reels").hidden, "\nDetail");
});

test("paragraph formatting normalizes newlines, preserves blank lines, and is idempotent", () => {
  const expected = `Hook\n${BRAILLE_BLANK}\n${BRAILLE_BLANK}\nBody\nCTA`;
  assert.equal(formatIgCaption("\r\nHook  \r\n \r\n\t\r\nBody\rCTA\n"), expected);
  assert.equal(formatIgCaption(expected), expected);
  assert.equal(formatIgCaption(expected, false), "Hook\n\n\nBody\nCTA");
  assert.equal(formatIgCaption("\n \n"), "");
});

test("hashtags deduplicate case-insensitively, support Unicode, and skip both blocks", () => {
  assert.deepEqual(uniqueHashtags("#Design #design #café #CAFÉ #日本語 #tag_2"), ["#Design", "#café", "#日本語", "#tag_2"]);
  assert.equal(appendHashtags("Hook\n\n#Design", ["#design", "#New", "#NEW", "#Other"], "#other"), "Hook\n\n#Design\n\n#New");
  assert.equal(appendHashtags("Hook #Design", ["#design"]), "Hook #Design");
  assert.deepEqual(uniqueHashtags("word#invalid ##invalid #valid!"), ["#valid"]);
  assert.deepEqual(analyzeIgCaption("#Design #design").duplicates, ["#design"]);
});

test("health counts formatted Unicode code points, mentions, and boundary limits", () => {
  assert.equal(countCaptionCharacters(`A😀\n${BRAILLE_BLANK}`), 4);
  assert.equal(analyzeIgCaption("x".repeat(2200)).valid, true);
  assert.equal(analyzeIgCaption("x".repeat(2201)).valid, false);
  assert.equal(analyzeIgCaption("x".repeat(2201)).remaining, -1);
  assert.equal(analyzeIgCaption("Hi @maker.one and @studio_2 email@site.com").mentions, 2);
  assert.equal(analyzeIgCaption("#one #two #three").warnings.length, 0);
  assert.match(analyzeIgCaption("#one").warnings.join(" "), /3–5/);
  assert.equal(analyzeIgCaption(Array.from({ length: 30 }, (_, i) => `#tag${i}`).join(" ")).valid, true);
  assert.equal(analyzeIgCaption(Array.from({ length: 31 }, (_, i) => `#tag${i}`).join(" ")).valid, false);
  assert.equal(analyzeIgCaption(formatIgCaption("a\n\nb")).characters, 5);
});

test("vault round-trips edits and deletion, validates storage, and keeps starters independent", () => {
  const starters = parseHashtagVault(null);
  starters[0].tags.push("#custom");
  assert.ok(!parseHashtagVault(null)[0].tags.includes("#custom"));
  const group = { id: "custom", name: "Niche", tags: ["#One", "#one", "#Two"] };
  assert.deepEqual(parseHashtagVault(JSON.stringify([group])), [{ ...group, tags: ["#One", "#Two"] }]);
  assert.deepEqual(parseHashtagVault("[]"), []);
  for (const raw of ["broken", "{}", '[{"id":"a"}]', JSON.stringify([group, group]), JSON.stringify([{ ...group, tags: ["not a tag"] }])]) {
    assert.throws(() => parseHashtagVault(raw));
  }
});
