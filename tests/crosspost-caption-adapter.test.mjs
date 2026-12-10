import assert from "node:assert/strict";
import { test } from "node:test";
import {
  adaptCrosspostBrief, countXCharacters, CROSSPOST_PLATFORMS, crosspostPlatformText,
  exportCrosspostBundle, normalizeHashtags, validateCrosspostDrafts,
} from "../src/lib/crosspost-caption-adapter.ts";

const brief = {
  topic: "Better creator audio", hook: "Your microphone is fine. Try these fixes.",
  keyPoints: ["Move closer to your microphone", "Record room tone", "Check your levels"],
  cta: "Watch the tutorial and save this tip.", link: "https://example.com/tutorial",
  hashtags: ["#AudioTips", "CreatorEducation", "Recording", "Microphones", "Tutorial"],
};

test("adapts a single brief into deterministic platform-native drafts without mutating it", () => {
  const snapshot = JSON.stringify(brief);
  const result = adaptCrosspostBrief(brief);
  const { drafts } = result;
  assert.deepEqual(result, adaptCrosspostBrief(brief));
  assert.equal(JSON.stringify(brief), snapshot);
  assert.equal(drafts.youtube.title, brief.hook);
  assert.match(drafts.youtube.description, /IN THIS VIDEO\n• Move closer/);
  assert.ok(drafts.youtube.description.includes(brief.link));
  assert.equal(drafts.youtube.tags.split(", ").length, 5);
  assert.ok(drafts.instagram.caption.startsWith(brief.hook + "\n\n"));
  assert.match(drafts.instagram.caption, /bio for a tappable link/);
  assert.equal((drafts.instagram.caption.match(/#/g) ?? []).length, 5);
  assert.match(drafts.tiktok.caption, /1\. Move closer/);
  assert.equal((drafts.tiktok.caption.match(/#/g) ?? []).length, 4);
  assert.ok(!drafts.x.post.includes(brief.link));
  assert.ok(drafts.x.reply.includes(brief.cta));
  assert.ok(drafts.x.reply.endsWith(brief.link));
  for (const result of Object.values(validateCrosspostDrafts(drafts))) assert.deepEqual(result.warnings, []);
});

test("enforces every generated limit with long inputs, retaining focused hashtag footers", () => {
  const long = { ...brief, hook: "🎬".repeat(200), keyPoints: ["Useful details ".repeat(800)], cta: "Follow along ".repeat(100) };
  const { drafts, warnings } = adaptCrosspostBrief(long);
  const validation = validateCrosspostDrafts(drafts);
  for (const platform of CROSSPOST_PLATFORMS) {
    for (const gauge of validation[platform].gauges) assert.ok(gauge.count <= gauge.limit, `${platform}: ${gauge.label}`);
    assert.deepEqual(validation[platform].warnings, []);
    assert.ok(warnings.some((warning) => warning.startsWith(platform === "x" ? "X" : platform === "youtube" ? "YouTube" : platform === "instagram" ? "Instagram" : "TikTok")));
  }
  assert.equal((drafts.instagram.caption.match(/#/g) ?? []).length, 5);
  assert.equal((drafts.tiktok.caption.match(/#/g) ?? []).length, 4);
  assert.ok(drafts.x.reply.endsWith(brief.link));
  assert.ok(!/[\uD800-\uDBFF]$/.test(drafts.youtube.title));
});

test("live validation reports manual over-limit edits on all four platforms without modifying them", () => {
  const { drafts } = adaptCrosspostBrief(brief);
  drafts.youtube.title = "a".repeat(101);
  drafts.youtube.description = "b".repeat(5001);
  drafts.instagram.caption = "c".repeat(2201);
  drafts.tiktok.hook = "d".repeat(121);
  drafts.tiktok.caption = "e".repeat(4001);
  drafts.x.post = "f".repeat(281) + " https://example.com";
  drafts.x.reply = "g".repeat(281);
  const before = JSON.stringify(drafts);
  const validation = validateCrosspostDrafts(drafts);
  assert.equal(JSON.stringify(drafts), before);
  for (const platform of CROSSPOST_PLATFORMS) assert.match(validation[platform].warnings.join(" "), /over the/);
  assert.equal(validation.youtube.gauges[0].count, 101);
  assert.match(validation.instagram.warnings.join(" "), /5 focused hashtags/);
  assert.match(validation.tiktok.warnings.join(" "), /3–5/);
  assert.match(validation.x.warnings.join(" "), /Move the link/);
});

test("accepts exact boundaries and counts X URLs and non-ASCII text conservatively", () => {
  const { drafts } = adaptCrosspostBrief(brief);
  drafts.youtube.title = "a".repeat(100);
  drafts.youtube.description = "a".repeat(5000);
  drafts.instagram.caption = "a".repeat(2200);
  drafts.tiktok.hook = "a".repeat(120);
  drafts.tiktok.caption = "a".repeat(3878);
  drafts.x.post = "a".repeat(280);
  drafts.x.reply = "a".repeat(256) + " https://example.com/very-long-path";
  for (const result of Object.values(validateCrosspostDrafts(drafts))) assert.ok(!result.warnings.some((warning) => warning.includes("over the")));
  assert.equal(countXCharacters(drafts.x.reply), 280);
  assert.equal(countXCharacters("界🎬"), 4);
  assert.equal(countXCharacters("hello"), 5);
});

test("handles blank briefs, normalizes duplicate hashtags, and keeps URLs out of X hook text", () => {
  const empty = { topic: "", hook: "", keyPoints: [], cta: "", link: "", hashtags: [] };
  const { drafts } = adaptCrosspostBrief(empty);
  assert.ok(drafts.youtube.title);
  assert.equal(drafts.x.reply, "");
  assert.deepEqual(normalizeHashtags(["#AudioTips", "audiotips", "#音声", "Creator Tools", "!!!"]), ["audiotips", "音声", "creator", "tools"]);
  for (const result of Object.values(validateCrosspostDrafts(drafts))) assert.deepEqual(result.warnings, []);
  const withLinks = adaptCrosspostBrief({ ...brief, hook: "Watch https://example.com now", keyPoints: ["Try www.example.com"], cta: "Join https://example.com" });
  assert.doesNotMatch(withLinks.drafts.x.post, /https?:|www\./);
});

test("exports the full brief, current independent edits, and validation in Markdown and JSON", () => {
  const { drafts, warnings } = adaptCrosspostBrief(brief);
  drafts.instagram.caption = "My independent Instagram edit #audio";
  drafts.x.reply = "Manual CTA\nhttps://example.com/new";
  const json = JSON.parse(exportCrosspostBundle(brief, drafts, "json", warnings));
  assert.equal(json.version, 1);
  assert.deepEqual(json.brief, brief);
  assert.deepEqual(json.drafts, drafts);
  assert.deepEqual(json.validation, validateCrosspostDrafts(drafts));
  const md = exportCrosspostBundle(brief, drafts, "md", ["Review shortened text."]);
  for (const heading of ["Single Source Brief", "YouTube", "Instagram", "TikTok", "X", "Review notes"]) assert.ok(md.includes(`## ${heading}\n`));
  for (const platform of CROSSPOST_PLATFORMS) assert.ok(md.includes(crosspostPlatformText(drafts, platform)));
  assert.match(md, /REPLY \(publish separately\):/);
  assert.match(md, /Review shortened text/);
  assert.match(md, /5 focused hashtags/);
});


test("invalid links are reported and omitted without producing an over-limit reply", () => {
  for (const link of ["not-a-url".repeat(100), "https:" + "a".repeat(500), "javascript:alert(1)", "https://", "https://example.com/a b"]) {
    const { drafts, warnings } = adaptCrosspostBrief({ ...brief, link });
    assert.match(warnings.join(" "), /Link omitted/);
    assert.equal(drafts.x.reply, "");
    assert.ok(!drafts.youtube.description.includes(link));
    for (const result of Object.values(validateCrosspostDrafts(drafts))) assert.ok(result.gauges.every(({ count, limit }) => count <= limit));
  }
});
