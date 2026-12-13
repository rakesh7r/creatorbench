import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CAPTION_PRESETS,
  DEFAULT_CAPTION_STYLE,
  DEMO_CAPTION_WORDS,
  chunkWordsIntoSegments,
  computeExportDimensions,
  cycleWordEmphasis,
  findActiveSegment,
  findActiveWordState,
  flattenSegmentsToWords,
  insertCaption,
  mergeSegmentWithNext,
  nudgeSegmentTiming,
  parseSubtitleToWords,
  rechunkSegments,
  renderAnimatedCaptionFrame,
  renderSafeZoneOverlay,
  serializeSegmentsToSrt,
  serializeSegmentsToVtt,
  splitSegmentAtWord,
  shiftCaptions,
  springPopScale,
  updateWordInSegments,
} from "../src/lib/auto-caption-studio.ts";

function makeWord(id, text, start, end, emphasis = "none") {
  return { id, text, start, end, emphasis };
}

function createMockCanvasContext() {
  const calls = [];
  let saveDepth = 0;
  const ctx = {
    font: "",
    textBaseline: "alphabetic",
    textAlign: "left",
    lineJoin: "miter",
    miterLimit: 10,
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    shadowColor: "transparent",
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    save() {
      saveDepth += 1;
      calls.push({ op: "save" });
    },
    restore() {
      saveDepth -= 1;
      calls.push({ op: "restore" });
    },
    translate(x, y) {
      calls.push({ op: "translate", x, y });
    },
    scale(x, y) {
      calls.push({ op: "scale", x, y });
    },
    rotate(rad) {
      calls.push({ op: "rotate", rad });
    },
    measureText(text) {
      return { width: String(text).length * 24 };
    },
    beginPath() {
      calls.push({ op: "beginPath" });
    },
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    rect(x, y, w, h) {
      calls.push({ op: "rect", x, y, w, h });
    },
    roundRect(x, y, w, h, r) {
      calls.push({ op: "roundRect", x, y, w, h, r });
    },
    clip() {
      calls.push({ op: "clip" });
    },
    fill() {
      calls.push({ op: "fill", fillStyle: ctx.fillStyle });
    },
    stroke() {
      calls.push({ op: "stroke", strokeStyle: ctx.strokeStyle });
    },
    fillRect(x, y, w, h) {
      calls.push({ op: "fillRect", x, y, w, h });
    },
    strokeRect(x, y, w, h) {
      calls.push({ op: "strokeRect", x, y, w, h });
    },
    setLineDash() {},
    fillText(text, x, y) {
      calls.push({ op: "fillText", text, x, y, fillStyle: ctx.fillStyle });
    },
    strokeText(text, x, y) {
      calls.push({ op: "strokeText", text, x, y, strokeStyle: ctx.strokeStyle });
    },
    createLinearGradient() {
      return { addColorStop() {} };
    },
    getSaveDepth: () => saveDepth,
    calls,
  };
  return ctx;
}

test("chunks words into short-form lines respecting maxWordsPerLine, pauses > 0.35s, and punctuation", () => {
  const words = [
    makeWord("w1", "Stop", 0.0, 0.3),
    makeWord("w2", "paying", 0.31, 0.65),
    makeWord("w3", "monthly.", 0.66, 1.0),
    // Natural sentence break after "monthly."
    makeWord("w4", "Run", 1.05, 1.3),
    makeWord("w5", "captions", 1.32, 1.7),
    // Pause > 0.35s before "locally"
    makeWord("w6", "locally,", 2.25, 2.7),
    makeWord("w7", "right", 2.72, 3.0),
    makeWord("w8", "inside", 3.02, 3.35),
    makeWord("w9", "your", 3.36, 3.55),
    makeWord("w10", "browser", 3.56, 3.95),
  ];

  const segments3 = chunkWordsIntoSegments(words, 3);
  assert.deepEqual(
    segments3.map((s) => s.words.map((w) => w.text)),
    [
      ["Stop", "paying", "monthly."],
      ["Run", "captions"],
      ["locally,", "right", "inside"],
      ["your", "browser"],
    ],
  );

  // Changing maxWordsPerLine to 2 re-chunks immediately from underlying words
  const segments2 = rechunkSegments(segments3, 2);
  assert.deepEqual(
    segments2.map((s) => s.words.map((w) => w.text)),
    [
      ["Stop", "paying"],
      ["monthly."],
      ["Run", "captions"],
      ["locally,", "right"],
      ["inside", "your"],
      ["browser"],
    ],
  );
  assert.equal(flattenSegmentsToWords(segments2).length, words.length);

  // Clause punctuation breaks when line already has >= 2 words
  const clauseWords = [
    makeWord("c1", "Fast", 0.0, 0.3),
    makeWord("c2", "local,", 0.32, 0.65),
    makeWord("c3", "zero", 0.66, 0.95),
    makeWord("c4", "uploads", 0.96, 1.3),
  ];
  const clauseSegments = chunkWordsIntoSegments(clauseWords, 5);
  assert.deepEqual(
    clauseSegments.map((s) => s.words.map((w) => w.text)),
    [
      ["Fast", "local,"],
      ["zero", "uploads"],
    ],
  );
});

test("re-chunking preserves inline word edits and emphasis flags", () => {
  let segments = chunkWordsIntoSegments(DEMO_CAPTION_WORDS, 3);
  const firstSeg = segments[0];
  const firstWord = firstSeg.words[0];

  segments = updateWordInSegments(segments, firstSeg.id, firstWord.id, {
    text: "NEVER",
    emphasis: "alert",
  });

  const rechunked = rechunkSegments(segments, 4);
  const flat = flattenSegmentsToWords(rechunked);
  assert.equal(flat[0].text, "NEVER");
  assert.equal(flat[0].emphasis, "alert");
  assert.equal(flat.length, DEMO_CAPTION_WORDS.length);
});

test("finds active segment/word accurately and computes smooth spring-pop interpolation", () => {
  const segments = chunkWordsIntoSegments(
    [
      makeWord("a", "Hello", 1.0, 1.4),
      makeWord("b", "creator", 1.44, 2.0),
      makeWord("c", "world!", 2.02, 2.5),
    ],
    3,
  );

  assert.equal(findActiveSegment(segments, 0.5), null);
  const active = findActiveSegment(segments, 1.5);
  assert.ok(active);

  // Mid-second word
  const stateMid = findActiveWordState(active, 1.5);
  assert.equal(stateMid.activeWordIndex, 1);
  assert.ok(stateMid.wordProgress > 0 && stateMid.wordProgress < 0.25);
  assert.ok(stateMid.popScale > 1.05 && stateMid.popScale <= 1.15);

  // Micro-gap between word 0 (ends 1.4) and word 1 (starts 1.44) holds word 0 without flicker
  const stateGap = findActiveWordState(active, 1.42);
  assert.equal(stateGap.activeWordIndex, 0);

  // Spring pop curve invariants
  assert.equal(springPopScale(0, 0.4, 1.15), 1);
  assert.equal(springPopScale(-0.1, 0.4, 1.15), 1);
  const peak = springPopScale(0.065, 0.4, 1.15);
  assert.ok(peak >= 1.14 && peak <= 1.15, `Expected peak near 1.15, got ${peak}`);
  const settled = springPopScale(0.28, 0.4, 1.15);
  assert.ok(settled > 1.02 && settled < peak, `Expected settled hold, got ${settled}`);
  assert.equal(springPopScale(0.45, 0.4, 1.15), 1);
});

test("imports SRT and VTT subtitles with proportional character-weighted word timestamps", () => {
  const srt = `\uFEFF1\r\n00:00:01,000 --> 00:00:03,000\r\n<i>Go</i> extraordinary!\r\n\r\n2\r\n00:00:03,500 --> 00:00:04,500\r\nLocal studio\r\n`;
  const srtWords = parseSubtitleToWords(srt, "clip.srt");
  assert.deepEqual(
    srtWords.map((w) => w.text),
    ["Go", "extraordinary!", "Local", "studio"],
  );
  assert.equal(srtWords[0].start, 1);
  assert.equal(srtWords[1].end, 3);
  // Longer word ("extraordinary!") receives proportionally larger share than "Go"
  const goDur = srtWords[0].end - srtWords[0].start;
  const longDur = srtWords[1].end - srtWords[1].start;
  assert.ok(longDur > goDur * 4, `Expected proportional timing: ${longDur} vs ${goDur}`);

  const vtt = [
    "WEBVTT",
    "",
    "NOTE ignore this comment block",
    "still in note",
    "",
    "STYLE",
    "::cue { color: yellow; }",
    "",
    "00:00.500 --> 00:02.000 align:center",
    "<c.highlight>Ship</c> faster today",
    "",
  ].join("\n");
  const vttWords = parseSubtitleToWords(vtt, "subs.vtt");
  assert.deepEqual(
    vttWords.map((w) => w.text),
    ["Ship", "faster", "today"],
  );
  assert.equal(vttWords[0].start, 0.5);
  assert.equal(vttWords[2].end, 2);
});

test("supports emphasis cycling, segment timing nudging, splitting, merging, and SRT/VTT serialization", () => {
  assert.equal(cycleWordEmphasis("none"), "accent");
  assert.equal(cycleWordEmphasis("accent"), "alert");
  assert.equal(cycleWordEmphasis("alert"), "none");

  const initial = chunkWordsIntoSegments(
    [
      makeWord("w1", "Zero", 0.5, 0.9),
      makeWord("w2", "uploads", 0.92, 1.4),
      makeWord("w3", "ever", 1.42, 1.9),
      makeWord("w4", "again!", 2.4, 2.9),
    ],
    4,
  );
  assert.equal(initial.length, 2);

  // Nudge first segment start -0.05s and end +0.05s
  let edited = nudgeSegmentTiming(initial, initial[0].id, "start", -0.05);
  edited = nudgeSegmentTiming(edited, edited[0].id, "end", 0.05);
  assert.equal(edited[0].start, 0.45);
  assert.equal(edited[0].end, 1.95);
  assert.equal(edited[0].words[0].start, 0.45);
  assert.equal(edited[0].words[2].end, 1.95);

  // Split first segment at word index 2 ("ever")
  const split = splitSegmentAtWord(edited, edited[0].id, 2);
  assert.equal(split.length, 3);
  assert.deepEqual(
    split.map((s) => s.words.map((w) => w.text)),
    [["Zero", "uploads"], ["ever"], ["again!"]],
  );

  // Merge segments 1 & 2 back together
  const merged = mergeSegmentWithNext(split, split[1].id);
  assert.equal(merged.length, 2);
  assert.deepEqual(
    merged.map((s) => s.words.map((w) => w.text)),
    [
      ["Zero", "uploads"],
      ["ever", "again!"],
    ],
  );

  // Serialize to accurate SRT and VTT
  const srt = serializeSegmentsToSrt(merged);
  assert.match(srt, /^1\n00:00:00,450 --> 00:00:01,\d{3}\nZero uploads\n\n2\n/);
  assert.match(srt, /ever again!\n$/);

  const vtt = serializeSegmentsToVtt(merged);
  assert.match(vtt, /^WEBVTT\n\n00:00:00\.450 --> 00:00:01\.\d{3}\nZero uploads/);
  assert.match(vtt, /ever again!\n$/);
});

test("computes even-pixel aspect-preserving export dimensions for 1080p and 720p", () => {
  assert.deepEqual(computeExportDimensions(1080, 1920, "1080p"), {
    width: 1080,
    height: 1920,
  });
  assert.deepEqual(computeExportDimensions(1080, 1920, "720p"), {
    width: 720,
    height: 1280,
  });
  assert.deepEqual(computeExportDimensions(3840, 2160, "1080p"), {
    width: 1920,
    height: 1080,
  });
  assert.deepEqual(computeExportDimensions(1080, 1080, "720p"), {
    width: 720,
    height: 720,
  });
  // Never upscales smaller footage
  assert.deepEqual(computeExportDimensions(540, 960, "1080p"), {
    width: 540,
    height: 960,
  });
});

test("renders all 5 animated caption presets and safe-zone overlay cleanly with balanced canvas state", () => {
  const segments = chunkWordsIntoSegments(DEMO_CAPTION_WORDS, 3);

  for (const preset of CAPTION_PRESETS) {
    const ctx = createMockCanvasContext();
    const style = {
      ...DEFAULT_CAPTION_STYLE,
      preset: preset.id,
      ...preset.defaults,
    };

    renderAnimatedCaptionFrame(ctx, 1080, 1920, 0.62, segments, style);
    assert.equal(
      ctx.getSaveDepth(),
      0,
      `Canvas save/restore unbalanced for preset ${preset.id}`,
    );

    const drawnTexts = ctx.calls
      .filter((c) => c.op === "fillText")
      .map((c) => c.text);
    assert.ok(
      drawnTexts.length >= 3,
      `Expected drawn words for preset ${preset.id}, got ${drawnTexts.length}`,
    );

    if (preset.id === "karaoke-sweep") {
      assert.ok(
        ctx.calls.some((c) => c.op === "clip"),
        "Expected karaoke-sweep preset to clip swept fill",
      );
    }
    if (preset.id === "submagic-pill" || preset.id === "apple-glass") {
      assert.ok(
        ctx.calls.some((c) => c.op === "roundRect"),
        `Expected ${preset.id} to draw rounded pill/backdrop`,
      );
    }
  }

  const overlayCtx = createMockCanvasContext();
  renderSafeZoneOverlay(overlayCtx, 1080, 1920);
  assert.equal(overlayCtx.getSaveDepth(), 0);
  assert.ok(overlayCtx.calls.some((c) => c.op === "strokeRect"));
});

test("manual captions fill a gap without changing neighboring cues or exceeding the requested end", () => {
  const next = insertCaption([], "Next", 1, 1.05, 3);
  const lines = insertCaption(next, "extraordinary a", 0.8, 1, 3);
  assert.deepEqual(lines.map(({ start, end }) => [start, end]), [[0.8, 1], [1, 1.05]]);
  assert.match(serializeSegmentsToSrt(lines), /00:00:01,000 --> 00:00:01,050/);
  assert.match(serializeSegmentsToVtt(lines), /00:00:01.000 --> 00:00:01.050/);
  assert.throws(() => insertCaption(lines, "Oops", 0.9, 2, 3), /overlap/);
  assert.equal(next.length, 1);
});

test("sync offset shifts word animation and subtitle times together without clipping", () => {
  const lines = insertCaption([], "Go now", 1, 2, 3);
  const shifted = shiftCaptions(lines, -0.75, 3);
  assert.equal(shifted[0].words[0].start, 0.25);
  assert.equal(shifted[0].words[1].end, 1.25);
  assert.equal(lines[0].start, 1);
  assert.match(serializeSegmentsToSrt(shifted), /00:00:00,250 --> 00:00:01,250/);
  assert.throws(() => shiftCaptions(lines, -1.1, 3), /before/);
  assert.throws(() => shiftCaptions(lines, 1.2, 3), /after/);
});
