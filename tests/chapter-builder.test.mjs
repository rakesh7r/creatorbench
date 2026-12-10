import assert from "node:assert/strict";
import { test } from "node:test";
import {
  formatChapterCsv,
  formatChapterVtt,
  formatPodcastChapters,
  formatYouTubeDescription,
  parseChapterList,
  parseChapterTime,
  sortChapters,
  validateYouTubeChapters,
} from "../src/lib/chapter-builder.ts";

const chapters = [
  { start: 0, title: "Intro" },
  { start: 10, title: 'Tools, "tips" & <examples>' },
  { start: 25, title: "Wrap-up" },
];

test("imports mixed timestamp styles and rejects invalid minute or second parts", () => {
  assert.deepEqual(parseChapterList([
    "My video description",
    "- [0:00] Intro",
    '2. 0:10 — Tools, "tips" & <examples>',
    "Wrap-up (00:00:25.900)",
    "00:79 invalid",
  ].join("\n")), chapters);
  assert.equal(parseChapterTime("1:01:01"), 3661);
  assert.equal(parseChapterTime("60:00"), 3600);
  assert.equal(parseChapterTime("1:60:00"), null);
});

test("checks ordering, titles, and the last chapter against the actual duration", () => {
  assert.deepEqual(validateYouTubeChapters(chapters, 35), []);
  assert.match(validateYouTubeChapters(chapters, 34.999).join(" "), /10 seconds/);
  assert.match(validateYouTubeChapters(chapters, null).join(" "), /total duration/);
  assert.match(validateYouTubeChapters(chapters, 25).join(" "), /before the end/);

  const unsorted = [chapters[1], chapters[0], { start: 10, title: " " }, { start: null, title: "Draft" }];
  const issues = validateYouTubeChapters(unsorted, 35).join(" ");
  for (const rule of [/00:00/, /a title/, /valid timestamp/, /strictly ascending/]) {
    assert.match(issues, rule);
  }
  assert.match(validateYouTubeChapters([chapters[0]], 35).join(" "), /at least 3/);
  assert.deepEqual(sortChapters(unsorted).map(({ start }) => start), [0, 10, 10, null]);
  assert.equal(unsorted[0].start, 10);
});

test("exports description templates, WebVTT ranges, podcast chapter starts, and escaped CSV", () => {
  assert.equal(formatYouTubeDescription(chapters, "Welcome", "Thanks"), [
    "Welcome", "", "00:00 Intro", '00:10 Tools, "tips" & <examples>', "00:25 Wrap-up", "", "Thanks",
  ].join("\n"));
  const vtt = formatChapterVtt(chapters, 37.25);
  assert.match(vtt, /^WEBVTT\n\n00:00:00\.000 --> 00:00:10\.000\nIntro/);
  assert.match(vtt, /&amp; &lt;examples&gt;/);
  assert.match(vtt, /00:00:25\.000 --> 00:00:37\.250/);
  assert.deepEqual(JSON.parse(formatPodcastChapters(chapters)), {
    version: "1.2.0",
    chapters: chapters.map(({ start, title }) => ({ startTime: start, title })),
  });

  const csv = formatChapterCsv(chapters, null);
  assert.ok(csv.includes('"Tools, ""tips"" & <examples>",,00:00:10.000,00:00:25.000,00:00:15.000,Chapter'));
  assert.ok(csv.includes('"Wrap-up",,00:00:25.000,00:00:25.000,00:00:00.000,Chapter'));
  assert.ok(formatChapterCsv([{ start: 0, title: "=1+1" }], 10).includes('"\'=1+1"'));
});
