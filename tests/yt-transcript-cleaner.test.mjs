import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanTranscript, findSoundbites, parseTranscript } from "../src/lib/yt-transcript-cleaner.ts";

test("SRT drops sequence numbers and markup while preserving exact cue times", () => {
  const source = "\uFEFF41\r\n00:00:02,010 --> 00:00:05,000\r\n<i>Hello &amp; welcome.</i>\r\n \r\n97\r\n00:00:06,500 --> 00:00:08,050\r\nA <b>short</b> line.";
  const result = cleanTranscript(parseTranscript(source));

  assert.equal(result.text, "Hello & welcome. A short line.");
  assert.equal(result.markdown, "# Transcript\n\nHello &amp; welcome. A short line.\n");
  assert.equal(result.srt, "1\n00:00:02,010 --> 00:00:05,000\nHello & welcome.\n\n2\n00:00:06,500 --> 00:00:08,050\nA short line.\n");
});

test("VTT recognizes cue IDs, optional hours and settings, and skips metadata", () => {
  const source = `WEBVTT - English captions
Kind: captions

STYLE
::cue { color: white; }

NOTE sample timing
00:00.000 --> 00:01.000
Ignore this note.

clip-intro
00:03.250 --> 00:05.500 align:start position:10%
<v Sam><c.green>Build</c> <00:04.000>an example.</v>

01:00:02.500 --> 01:00:03.250
Then share it.`;
  const entries = parseTranscript(source);

  assert.deepEqual(entries, [
    { text: "Build an example.", timing: { timestamp: "00:03.250", startMs: 3250, endMs: 5500 } },
    { text: "Then share it.", timing: { timestamp: "01:00:02.500", startMs: 3602500, endMs: 3603250 } },
  ]);
  assert.match(cleanTranscript(entries).srt, /^1\n00:00:03,250 --> 00:00:05,500/m);
});

test("YouTube copy and paste supports standalone, inline and bracketed timestamps", () => {
  const source = `0:00
Start here.
0:17Keep the first line
short.
[1:05] - Use one example.
(1:02:03) End here.`;
  const entries = parseTranscript(source);

  assert.deepEqual(entries.map(({ timing }) => timing.timestamp), ["0:00", "0:17", "1:05", "1:02:03"]);
  assert.equal(cleanTranscript(entries).text, "Start here. Keep the first line short. Use one example. End here.");
  assert.equal(cleanTranscript(entries, { stripTimestamps: false, mergeParagraphs: false }).text,
    "[0:00] Start here.\n[0:17] Keep the first line\nshort.\n[1:05] Use one example.\n[1:02:03] End here.");
  assert.match(cleanTranscript(entries).srt, /^1\n00:00:00,000 --> 00:00:17,000/);
  assert.match(cleanTranscript(entries).srt, /4\n01:02:03,000 --> 01:02:05,000\nEnd here\.$/m);
});

test("paragraph size controls regrouping after broken lines are joined", () => {
  const entries = parseTranscript("one wraps\nhere. two.\nthree? four!\nfive. six. seven.");

  assert.equal(cleanTranscript(entries, { sentencesPerParagraph: 3 }).text,
    "one wraps here. two. three?\n\nfour! five. six.\n\nseven.");
  assert.equal(cleanTranscript(entries, { sentencesPerParagraph: 6 }).text,
    "one wraps here. two. three? four! five. six.\n\nseven.");
  assert.equal(cleanTranscript(entries, { mergeParagraphs: false }).text,
    "one wraps\nhere. two.\nthree? four!\nfive. six. seven.");
});

test("sound cue removal is optional and does not extend the preceding subtitle", () => {
  const entries = parseTranscript("0:01 First line.\n0:05 [Music]\n0:10 Next [APPLAUSE] line. [Laughter]");
  const result = cleanTranscript(entries);

  assert.equal(result.text, "First line. Next line. [Laughter]");
  assert.equal(cleanTranscript(entries, { removeCues: false }).text,
    "First line. [Music] Next [APPLAUSE] line. [Laughter]");
  assert.equal(result.srt, "1\n00:00:01,000 --> 00:00:05,000\nFirst line.\n\n2\n00:00:10,000 --> 00:00:12,000\nNext line. [Laughter]\n");
});

test("section timestamps use the first remaining cue in each interval", () => {
  const entries = parseTranscript("0:00 [Music]\n0:07 First.\n1:59 Still first.\n2:05 Second.\n6:30 Fourth.");
  const result = cleanTranscript(entries, { sectionMinutes: 2 });

  assert.equal(result.text, "[0:07]\n\nFirst. Still first.\n\n[2:05]\n\nSecond.\n\n[6:30]\n\nFourth.");
  assert.match(result.markdown, /## 2:05\n\nSecond\./);
});

test("soundbite search ignores case and returns original timestamps after stripping", () => {
  const entries = cleanTranscript(parseTranscript("Intro notes.\n0:03 Show the\nPAYOFF early.\n0:09 Try one example.")).entries;
  const [match] = findSoundbites(entries, "  payoff SHOW  ");

  assert.equal(match.text, "Show the PAYOFF early.");
  assert.equal(match.timing.timestamp, "0:03");
  assert.equal(findSoundbites(entries, "notes")[0].timing, null);
  assert.deepEqual(findSoundbites(entries, "not present"), []);
  assert.deepEqual(findSoundbites(entries, " "), []);
});

test("reading and speaking estimates count words without caption timecodes", () => {
  const entries = parseTranscript(`0:02 ${"word ".repeat(220)} [Music]`);
  const result = cleanTranscript(entries, { stripTimestamps: false });
  assert.equal(result.wordCount, 220);
  assert.equal(result.readingSeconds, 60);
  assert.equal(result.speakingSeconds, 92);

  const empty = cleanTranscript(parseTranscript("0:00\n[Music]"));
  assert.equal(empty.wordCount, 0);
  assert.equal(empty.readingSeconds, 0);
  assert.equal(empty.text, "");
  assert.equal(empty.srt, "");
});
