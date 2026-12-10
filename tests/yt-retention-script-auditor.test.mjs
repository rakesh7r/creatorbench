import assert from "node:assert/strict";
import { test } from "node:test";
import { analyzeScript, exportCueSheetHtml, exportCueSheetMarkdown } from "../src/lib/yt-retention-script-auditor.ts";
const speech = n => Array(n).fill("word").join(" ");
test("WPM timing excludes cue text, clamps inputs, and handles empty scripts", () => {
  assert.equal(analyzeScript(speech(150)).duration, 60);
  assert.equal(analyzeScript(`${speech(150)} [B-ROLL: many extra words]`, { wpm: 200 }).duration, 45);
  assert.equal(analyzeScript("test", { wpm: 0 }).wpm, 110);
  assert.equal(analyzeScript("test", { wpm: Infinity }).wpm, 150);
  assert.equal(analyzeScript("test", { wpm: 500 }).wpm, 210);
  assert.equal(analyzeScript("[CUT]").score, 0);
});
test("opening detects throat clearing, signals, and Shorts window", () => {
  assert.equal(analyzeScript("Hey guys welcome back to my channel.").throatClearing, true);
  const strong = analyzeScript("Why waste money? I'll show you how to fix this mistake.");
  assert.equal(strong.throatClearing, false);
  assert.deepEqual(strong.signals, { curiosity: true, stakes: true, payoff: true });
  assert.ok(strong.score > analyzeScript("Hey guys welcome back to my channel.").score);
  const short = analyzeScript(speech(50), { mode: "short" });
  assert.equal(short.hookWindow, 5);
  assert.equal(short.hookText.split(" ").length, 12);
  assert.equal(short.longSentences.length, 1);
});
test("custom filler counts respect token boundaries and ignore cue content", () => {
  const audit = analyzeScript("Um, umbrella. You know, um! [SFX: um] actually.", { fillers: ["um", "you know", "UM", ""] });
  assert.equal(audit.fillerCount, 3);
  assert.deepEqual(audit.fillers, [{ term: "um", count: 2 }, { term: "you know", count: 1 }]);
});
test("interrupt gaps include leading and trailing blocks and mode thresholds", () => {
  const audit = analyzeScript(`${speech(80)}[CUT]${speech(100)}`);
  assert.equal(audit.cues[0].seconds, 32);
  assert.equal(audit.longestBlock, 40);
  assert.equal(audit.risks.length, 2);
  assert.equal(analyzeScript(speech(75)).risks.length, 0);
  assert.equal(analyzeScript(speech(21), { mode: "short" }).risks.length, 1);
  assert.equal(analyzeScript(`${speech(20)}[SFX: ding]${speech(20)}`, { mode: "short" }).risks.length, 0);
});
test("cue sheets contain timed speech and all cue types, and escape HTML", () => {
  const audit = analyzeScript('Hello. [B-ROLL: <script>alert("x")</script>] [CUT] [GRAPHIC: Chart] [SFX: Bell]');
  const md = exportCueSheetMarkdown(audit);
  assert.match(md, /150 WPM/);
  assert.match(md, /VOICE: Hello/);
  for (const type of ["B-ROLL", "CUT", "GRAPHIC", "SFX"]) assert.ok(md.includes(`[${type}`));
  const html = exportCueSheetHtml(audit);
  assert.ok(!html.includes('<script>'));
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /window.print/);
});
