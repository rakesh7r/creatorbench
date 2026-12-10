import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildPinnedComment,
  initialCommentFields,
  loadCommentPresets,
  parseCommentTimestamps,
  PINNED_COMMENT_VAULT_KEY,
  previewPinnedCommentFold,
  saveCommentPresets,
} from "../src/lib/yt-pinned-comment-kit.ts";

test("the four-line fold has different mobile and desktop budgets and keeps emoji intact", () => {
  for (const [device, limit] of [["mobile", 144], ["desktop", 240]]) {
    const text = "😀".repeat(limit);
    assert.deepEqual(previewPinnedCommentFold(text, device), { text, truncated: false });
    assert.deepEqual(previewPinnedCommentFold(`${text}😀`, device), { text, truncated: true });
  }
  assert.deepEqual(previewPinnedCommentFold(" \n ", "mobile"), { text: "", truncated: false });
});

test("word wraps and explicit breaks both consume preview lines", () => {
  const text = `${"x".repeat(34)} 0:42\r\n\r\nWatch next\r\nhttps://example.com`;
  assert.deepEqual(previewPinnedCommentFold(text, "mobile"), {
    text: `${"x".repeat(34)} 0:42\n\nWatch next`,
    truncated: true,
  });
  assert.deepEqual(previewPinnedCommentFold(text, "desktop"), {
    text: text.replaceAll("\r\n", "\n"),
    truncated: false,
  });
  assert.deepEqual(previewPinnedCommentFold("A\nB\nC\nD\n1:23", "desktop"), {
    text: "A\nB\nC\nD",
    truncated: true,
  });
});

test("frameworks interpolate creator fields and leave incomplete lines out of the preview", () => {
  assert.equal(buildPinnedComment("debate", { question: " A or B? ", prompt: " Tell me why. " }), "A or B?\nTell me why.");
  assert.equal(buildPinnedComment("binge", {
    hook: "Try it yourself", title: "  The $5 setup  ", link: "https://youtu.be/example",
  }), "Try it yourself\nWatch next → The $5 setup\nhttps://youtu.be/example");
  assert.equal(buildPinnedComment("resource", { resource: "the worksheet", link: "https://example.com/worksheet", benefit: " " }),
    "Get the worksheet → https://example.com/worksheet");
  assert.equal(buildPinnedComment("resource", { resource: "the worksheet", link: " " }), "");
  assert.equal(buildPinnedComment("affiliate", { gear: "My mic", link: "https://example.com/mic", disclosure: "Affiliate link." }),
    "My mic\nAffiliate link.\nhttps://example.com/mic");
  assert.equal(buildPinnedComment("timestamps", { intro: "Highlights", highlights: "0:12 Intro\r\n 2:04 Demo ", prompt: "" }),
    "Highlights\n0:12 Intro\n 2:04 Demo");
});

test("timestamp parsing returns exact spans and seconds without matching invalid times or URLs", () => {
  const text = "Go to (0:42), 13:05 or 1:02:03. Skip 1:60, 1:60:03, 1:23.45, a2:30, and https://example.com/?t=2:30.";
  const timestamps = parseCommentTimestamps(text);
  assert.deepEqual(timestamps.map(({ text, seconds }) => [text, seconds]), [["0:42", 42], ["13:05", 785], ["1:02:03", 3723]]);
  for (const { text: stamp, index } of timestamps) assert.equal(text.slice(index, index + stamp.length), stamp);
  assert.deepEqual(parseCommentTimestamps("No timestamps"), []);
});

test("vault round-trips templates and supports removing a preset across reads", () => {
  const memory = new Map();
  const storage = {
    getItem: (key) => memory.get(key) ?? null,
    setItem: (key, value) => memory.set(key, value),
  };
  const first = { id: "first", name: "Weekly picks", handle: "@studio", template: "debate", fields: initialCommentFields("debate") };
  const second = { id: "second", name: "Highlights", handle: "@studio", template: "timestamps", fields: initialCommentFields("timestamps") };
  assert.deepEqual(loadCommentPresets(storage), []);
  saveCommentPresets(storage, [first, second]);
  assert.deepEqual(loadCommentPresets(storage), [first, second]);
  assert.ok(memory.has(PINNED_COMMENT_VAULT_KEY));
  saveCommentPresets(storage, loadCommentPresets(storage).filter(({ id }) => id !== first.id));
  assert.deepEqual(loadCommentPresets(storage), [second]);
});

test("vault reads surface invalid or unavailable storage so it cannot be mistaken for an empty vault", () => {
  const preset = { id: "first", name: "Weekly picks", handle: "@studio", template: "debate", fields: initialCommentFields("debate") };
  for (const raw of [
    "broken",
    "{}",
    JSON.stringify([preset, preset]),
    JSON.stringify([{ ...preset, template: "constructor" }]),
    JSON.stringify([{ ...preset, fields: { question: 42, prompt: "" } }]),
  ]) {
    assert.throws(() => loadCommentPresets({ getItem: () => raw }));
  }
  assert.throws(() => loadCommentPresets({ getItem: () => { throw new Error("Storage unavailable"); } }), /Storage unavailable/);
  assert.throws(() => saveCommentPresets({ setItem: () => { throw new Error("Storage full"); } }, [preset]), /Storage full/);
});
