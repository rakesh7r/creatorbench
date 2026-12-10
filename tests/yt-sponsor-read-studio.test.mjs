import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildSponsorDescription,
  buildSponsorMarkdown,
  buildSponsorScript,
  checkSponsorRead,
  estimateSponsorRead,
  isChapterTimestamp,
} from "../src/lib/yt-sponsor-read-studio.ts";

const draft = { bridge: "", proof: "", points: "", offer: "" };
const sponsor = { brand: "Acme", url: "", promoCode: "", chapterTimestamp: "" };
const words = (count) => Array(count).fill("word").join(" ");

test("pacing excludes stage cues and includes both ends of the 45–60s band", () => {
  const script = words(150) + " [B-ROLL: show the checkout screen] …";
  assert.deepEqual(estimateSponsorRead(script, 200), { words: 150, seconds: 45, band: "on-target" });
  assert.deepEqual(estimateSponsorRead(script, 150), { words: 150, seconds: 60, band: "on-target" });
  assert.equal(estimateSponsorRead(script, 201).band, "short");
  assert.equal(estimateSponsorRead(script, 149).band, "long");
  assert.deepEqual(estimateSponsorRead(" [PAUSE]", 150), { words: 0, seconds: 0, band: "short" });
  assert.equal(estimateSponsorRead(script, 0).seconds, 60);
});

test("talking points match whole phrases across the beats and ignore bracketed cues", () => {
  const beats = {
    ...draft,
    proof: "I kept my notes offline.",
    points: "It includes a 30-day trial and no recurring fees. [Mention extra storage here]",
  };
  assert.deepEqual(
    checkSponsorRead(beats, "• 30 DAY trial\r\n\nNO RECURRING FEES\nline\nextra storage\nnotes offline it", "").checks,
    [
      { label: "30 DAY trial", present: true },
      { label: "NO RECURRING FEES", present: true },
      { label: "line", present: false },
      { label: "extra storage", present: false },
      { label: "notes offline it", present: false },
    ]
  );
});

test("promo codes preserve punctuation and reject partial matches", () => {
  const beats = { ...draft, offer: "Use code save-20+." };
  assert.deepEqual(checkSponsorRead(beats, "", " SAVE-20+ ").checks, [{ label: "Promo code SAVE-20+", present: true }]);
  assert.equal(checkSponsorRead({ ...draft, offer: "PROMO-SAVE-20" }, "", "SAVE-20").checks[0].present, false);
  assert.equal(checkSponsorRead({ ...draft, offer: "SAVE-20++" }, "", "SAVE-20+").checks[0].present, false);
  assert.equal(checkSponsorRead({ ...draft, offer: "SAVE 20" }, "", "SAVE-20").checks[0].present, false);
  assert.equal(checkSponsorRead({ ...draft, offer: "[promo code SAVE-20]" }, "", "SAVE-20").checks[0].present, false);
});

test("the disclosure check identifies explicit wording and flags late or unspoken disclosures", () => {
  for (const bridge of [
    "Before we get to the demo, a quick pause. This segment is sponsored by Acme.",
    "Thanks to Acme for sponsoring this video!",
    "This video is paid for by Acme.",
  ]) {
    assert.equal(checkSponsorRead({ ...draft, bridge }, "", "").disclosure, "opening");
  }
  assert.equal(checkSponsorRead({ ...draft, offer: "This is an ad for Acme." }, "", "").disclosure, "later");
  for (const bridge of [
    "A quick thanks to my friends at Acme.",
    "This video isn't sponsored by Acme.",
    "[This video is sponsored by Acme]",
    "This segment is sponsored by [brand].",
  ]) {
    assert.equal(checkSponsorRead({ ...draft, bridge }, "", "").disclosure, "missing");
  }
});

test("exports preserve narrative order and supply the sponsor block and chapter line", () => {
  const beats = { offer: "Use LOCAL20. ", points: "It works offline.", bridge: " This segment is sponsored by Acme.", proof: "I used it on the train." };
  const details = { ...sponsor, url: " https://example.com/offer ", promoCode: "LOCAL20", chapterTimestamp: " 2:15 " };
  const script = "This segment is sponsored by Acme.\n\nI used it on the train.\n\nIt works offline.\n\nUse LOCAL20.";
  const description = "This video is sponsored by Acme.\nVisit https://example.com/offer\nUse code LOCAL20.\n\n2:15 Sponsor — Acme";
  assert.equal(buildSponsorScript(beats), script);
  assert.equal(buildSponsorDescription(details), description);
  assert.equal(buildSponsorMarkdown(beats, details), "# Sponsor read\n\n## Script\n\n" + script + "\n\n## YouTube description\n\n" + description + "\n");
});

test("optional description fields omit empty lines and invalid chapter timestamps", () => {
  assert.equal(buildSponsorScript({ ...draft, bridge: "  ", offer: "Try Acme." }), "Try Acme.");
  assert.equal(buildSponsorDescription({ ...sponsor, brand: " " }), "");
  assert.equal(buildSponsorDescription({ ...sponsor, chapterTimestamp: "02:99" }), "This video is sponsored by Acme.");
  assert.equal(isChapterTimestamp("1:02:15"), true);
  assert.equal(isChapterTimestamp("2:5"), false);
});
