import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createShot, formatCallSheetCsv, formatCallSheetHtml, formatCallSheetMarkdown,
  parseShotScript, STARTER_SCRIPTS, summarizeShots,
} from "../src/lib/yt-broll-shotlist-planner.ts";

test("splits rough dialogue and pairs inline or following cues with their spoken lines", () => {
  const shots = parseShotScript([
    "Here's the setup.",
    "A-roll: Open the first tab. [Screen Recording: Highlight the menu]",
    "The next step takes five seconds.",
    "b-roll: Overhead of the desk",
    "[Graphic] Step 2 title",
    "",
    "[Stock: City at sunrise]",
  ].join("\r\n"));

  assert.deepEqual(shots, [
    createShot({ spokenLine: "Here's the setup.", durationSeconds: 2 }),
    createShot({ spokenLine: "Open the first tab.", visual: "Highlight the menu", shotType: "Screen Rec", durationSeconds: 2 }),
    createShot({ spokenLine: "The next step takes five seconds.", visual: "Overhead of the desk", shotType: "B-Roll", durationSeconds: 3 }),
    createShot({ visual: "Step 2 title", shotType: "Graphic", durationSeconds: 5 }),
    createShot({ visual: "City at sunrise", shotType: "Stock", durationSeconds: 5 }),
  ]);
});

test("keeps extra cues, ignores empty input, and parses all three starters", () => {
  assert.deepEqual(parseShotScript(" \r\n\t\n[B-Roll: ]"), []);
  assert.deepEqual(parseShotScript("Good morning. [B-Roll: Window] [Graphic: 7 AM]\n\nStock: The sunrise"), [
    createShot({ spokenLine: "Good morning.", visual: "Window", shotType: "B-Roll", durationSeconds: 1 }),
    createShot({ visual: "7 AM", shotType: "Graphic", durationSeconds: 5 }),
    createShot({ visual: "The sunrise", shotType: "Stock", durationSeconds: 5 }),
  ]);
  for (const script of Object.values(STARTER_SCRIPTS)) {
    const shots = parseShotScript(script);
    assert.ok(shots.length >= 3);
    assert.ok(shots.some(({ spokenLine, visual }) => spokenLine && visual));
  }
});

test("adds durations and counts edited shots toward shoot progress", () => {
  assert.deepEqual(summarizeShots([
    createShot({ durationSeconds: 6.5 }),
    createShot({ durationSeconds: 12, status: "Captured" }),
    createShot({ durationSeconds: 4.25, status: "Edited" }),
  ]), {
    total: 3, runtimeSeconds: 22.75, counts: { "To Shoot": 1, Captured: 1, Edited: 1 }, shotPercent: 67,
  });
  assert.deepEqual(summarizeShots([]), {
    total: 0, runtimeSeconds: 0, counts: { "To Shoot": 0, Captured: 0, Edited: 0 }, shotPercent: 0,
  });
});

const entries = [{
  number: 4,
  shot: createShot({
    spokenLine: 'Say "hello", then pause.\nResume here.',
    visual: "Keyboard | close-up <detail>",
    shotType: "B-Roll",
    cameraAngle: "Overhead",
    props: " =not-a-formula",
    durationSeconds: 7.5,
    status: "Captured",
    reference: { name: "setup.webp", src: "data:image/webp;base64,QUJD" },
  }),
}];

test("exports CSV with the original shot number and properly escaped cells", () => {
  assert.equal(formatCallSheetCsv(entries), [
    "Shot,A-Roll (spoken line),B-Roll (visual),Shot type,Camera angle,Props,Duration (s),Status,Reference image",
    `"4","Say ""hello"", then pause.\nResume here.","Keyboard | close-up <detail>","B-Roll","Overhead","' =not-a-formula","7.5","Captured","setup.webp"`,
    "",
  ].join("\r\n"));
});

test("exports a Markdown call sheet with a summary and intact table cells", () => {
  const markdown = formatCallSheetMarkdown(entries);
  assert.ok(markdown.startsWith("# Call Sheet\n\n1 shot · 7.5 s runtime · 100% shot"));
  assert.ok(markdown.includes("| A-Roll (spoken line) | B-Roll (visual) |"));
  assert.ok(markdown.includes("| 4 | Say &quot;hello&quot;, then pause.<br>Resume here. | Keyboard \\| close-up &lt;detail&gt; | B-Roll | Overhead |  =not-a-formula | 7.5 | Captured | setup.webp |"));
});

test("exports printable HTML with local references and escapes shot text", () => {
  const html = formatCallSheetHtml(entries);
  assert.ok(html.includes("<title>Call Sheet</title>"));
  assert.ok(html.includes("<td>4</td>"));
  assert.ok(html.includes("Keyboard | close-up &lt;detail&gt;"));
  assert.ok(html.includes('<img src="data:image/webp;base64,QUJD" alt="">setup.webp'));
  const invalidReference = createShot({ reference: { name: "bad.png", src: "https://example.com/bad.png" } });
  assert.ok(!formatCallSheetHtml([{ number: 1, shot: invalidReference }]).includes("<img"));
});
