import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BREATH_SEC,
  DEMO_DURATION_SEC,
  DEMO_WORDS,
  DEFAULT_FILLER_PHRASES,
  buildCleanTranscript,
  buildFfmpegConcatDemuxerArgs,
  buildFfmpegConcatList,
  buildFfmpegCutPlan,
  buildFfmpegSingleSegmentPlan,
  buildRemappedSubtitles,
  buildTokens,
  commitHistory,
  compileKeepRanges,
  countCuts,
  countFillers,
  countLongSilences,
  correctTranscriptWord,
  createHistory,
  detectFillerFlags,
  detectMediaKind,
  detectSilentRanges,
  findActiveTokenIndex,
  formatCmx3600Edl,
  framesToTimecode,
  insertSilenceTokens,
  mapEditedToSource,
  mapSourceToEdited,
  normalizeWord,
  parseCustomFillers,
  parseFfmpegTime,
  redoHistory,
  refineWordsWithSilence,
  removeAllFillers,
  resolvePlaybackSkip,
  restoreAllCuts,
  selectRange,
  setTokensDeleted,
  shortenSilences,
  tagFillers,
  toggleTokensDeleted,
  undoHistory,
} from "../src/lib/text-video-editor.ts";

test("detects single-word, elongated, multi-word, and custom fillers while respecting contextual blockers", () => {
  const words = [
    "Hey,",
    "ummm,",
    "I",
    "mean,",
    "you",
    "know,",
    "it",
    "is",
    "basically",
    "kind",
    "of",
    "cool.",
    "Do",
    "you",
    "know",
    "what",
    "kind",
    "of",
    "camera",
    "literally",
    "works?",
  ];
  const normalized = words.map(normalizeWord);
  const flags = detectFillerFlags(normalized, DEFAULT_FILLER_PHRASES);

  const flaggedWords = words.filter((_, i) => flags[i]);
  assert.deepEqual(flaggedWords, [
    "ummm,",
    "I",
    "mean,",
    "you",
    "know,",
    "basically",
    "kind",
    "of",
    "literally",
  ]);

  // "Do you know" and "what kind of" must NOT be flagged as fillers
  assert.equal(flags[13], false); // "you" in "Do you know"
  assert.equal(flags[14], false); // "know" in "Do you know"
  assert.equal(flags[16], false); // "kind" in "what kind of"
  assert.equal(flags[17], false); // "of" in "what kind of"

  // Custom single- and multi-word fillers
  const custom = parseCustomFillers("actually, so yeah; right!");
  assert.deepEqual(custom, ["actually", "so yeah", "right"]);

  const customTokens = buildTokens(
    [
      { text: "So", start: 0.0, end: 0.2 },
      { text: "yeah,", start: 0.22, end: 0.5 },
      { text: "actually", start: 0.52, end: 0.9 },
      { text: "it", start: 0.92, end: 1.05 },
      { text: "works.", start: 1.06, end: 1.4 },
    ],
    {
      duration: 1.5,
      fillers: [...DEFAULT_FILLER_PHRASES, ...custom],
    },
  );
  const fillerTexts = customTokens.filter((t) => t.isFiller).map((t) => t.text);
  assert.deepEqual(fillerTexts, ["So", "yeah,", "actually"]);
});

test("silence chips break multi-word filler adjacency and update cleanly across thresholds", () => {
  // Gap of 1.1s between "you" and "know" should prevent tagging "you know" as one phrase
  const words = [
    { text: "Hello", start: 0.0, end: 0.4 },
    { text: "you", start: 0.45, end: 0.7 },
    { text: "know", start: 1.8, end: 2.1 },
    { text: "world.", start: 3.7, end: 4.1 },
  ];

  const at06 = buildTokens(words, { duration: 4.5, silenceThreshold: 0.6 });
  const silences06 = at06.filter((t) => t.kind === "silence");
  assert.equal(silences06.length, 2); // 0.7..1.8 (1.1s) and 2.1..3.7 (1.6s)
  assert.equal(silences06[0].text, "1.1s");
  assert.equal(silences06[1].text, "1.6s");
  assert.equal(countFillers(at06, false), 0);

  // Mark the 1.6s silence cut, then increase threshold to 1.5s: 1.1s chip disappears, 1.6s cut survives
  const marked = setTokensDeleted(at06, [silences06[1].id], true);
  const at15 = tagFillers(insertSilenceTokens(marked, 1.5, 4.5));
  const silences15 = at15.filter((t) => t.kind === "silence");
  assert.equal(silences15.length, 1);
  assert.equal(silences15[0].text, "1.6s");
  assert.equal(silences15[0].deleted, true);
});

test("detects silent ranges from PCM audio and refines stretched word boundaries", () => {
  const sampleRate = 16000;
  const totalSec = 3.0;
  const pcm = new Float32Array(sampleRate * totalSec);

  // Speech burst 1: 0.2s .. 0.8s; dead air: 0.8s .. 2.0s; speech burst 2: 2.0s .. 2.6s
  for (let i = Math.floor(0.2 * sampleRate); i < Math.floor(0.8 * sampleRate); i += 1) {
    pcm[i] = 0.25 * Math.sin((2 * Math.PI * 300 * i) / sampleRate);
  }
  for (let i = Math.floor(2.0 * sampleRate); i < Math.floor(2.6 * sampleRate); i += 1) {
    pcm[i] = 0.25 * Math.sin((2 * Math.PI * 350 * i) / sampleRate);
  }

  const silent = detectSilentRanges(pcm, sampleRate, { minSilenceSec: 0.2 });
  assert.ok(silent.some((r) => r.start <= 0.85 && r.end >= 1.95));

  // Whisper often stretches word 1 right into the pause (0.2..1.9)
  const stretched = [
    { text: "Hello", start: 0.0, end: 1.9 },
    { text: "there", start: 1.9, end: 2.9 },
  ];
  const refined = refineWordsWithSilence(stretched, silent);
  assert.ok(refined[0].start >= 0.18 && refined[0].start <= 0.22);
  assert.ok(refined[0].end >= 0.78 && refined[0].end <= 0.84);
  assert.ok(refined[1].start >= 1.96 && refined[1].start <= 2.04);
  assert.ok(refined[1].end >= 2.58 && refined[1].end <= 2.64);
});

test("compileKeepRanges protects adjacent syllables with ±0.03s guard, merges contiguous cuts, collapses micro-gaps, and trims silences to 0.25s breath", () => {
  const tokens = buildTokens(
    [
      { text: "We", start: 0.0, end: 0.5 },
      { text: "um", start: 0.51, end: 1.0 },
      { text: "ship", start: 1.01, end: 1.6 },
      { text: "fast.", start: 3.0, end: 3.6 },
    ],
    { duration: 4.0, silenceThreshold: 0.6 },
  );

  // Remove fillers + shorten pauses > 0.6s to 0.25s breath
  let edited = removeAllFillers(tokens);
  edited = shortenSilences(edited, 0.6, BREATH_SEC);

  const compiled = compileKeepRanges(edited, 4.0);
  // Word "We" ends 0.50 -> +0.03 guard => cut starts at 0.53
  // Word "ship" starts 1.01 -> -0.03 guard => cut ends at 0.98
  assert.equal(compiled.cuts[0].start, 0.53);
  assert.equal(compiled.cuts[0].end, 0.98);

  // Silence 1.60..3.00 (1.40s) shortened to 0.25s breath (0.125s each side):
  // cut should be [1.725, 2.875]
  assert.equal(compiled.cuts[1].start, 1.725);
  assert.equal(compiled.cuts[1].end, 2.875);

  // Keep ranges complement cuts cleanly
  assert.deepEqual(compiled.keep, [
    { start: 0, end: 0.53 },
    { start: 0.98, end: 1.725 },
    { start: 2.875, end: 4 },
  ]);
  assert.equal(compiled.originalDuration, 4);
  assert.equal(compiled.editedDuration, 2.4);
  assert.equal(compiled.savedSec, 1.6);
  assert.equal(compiled.savedPct, 40);

  // Micro-gap < 0.08s: cutting a tiny 0.06s word should collapse to zero cuts
  const tinyTokens = buildTokens(
    [
      { text: "Go", start: 0.0, end: 0.5 },
      { text: "uh", start: 0.5, end: 0.56 },
      { text: "now", start: 0.56, end: 1.2 },
    ],
    { duration: 1.2 },
  );
  const tinyCompiled = compileKeepRanges(removeAllFillers(tinyTokens), 1.2);
  assert.equal(tinyCompiled.cuts.length, 0);
  assert.deepEqual(tinyCompiled.keep, [{ start: 0, end: 1.2 }]);
});

test("supports range selection, undo/redo history, restore all, and active token lookup", () => {
  const initial = buildTokens(DEMO_WORDS, {
    duration: DEMO_DURATION_SEC,
    silenceThreshold: 0.6,
  });
  let history = createHistory(initial);

  assert.ok(countFillers(history.present, true) >= 5);
  assert.ok(countLongSilences(history.present, 0.6) >= 2);

  // Select range and cut
  const rangeIds = selectRange(history.present, history.present[0].id, history.present[2].id);
  assert.equal(rangeIds.length, 3);
  history = commitHistory(history, toggleTokensDeleted(history.present, rangeIds));
  assert.equal(countCuts(history.present), 3);

  // Undo restores
  history = undoHistory(history);
  assert.equal(countCuts(history.present), 0);

  // Redo reapplies
  history = redoHistory(history);
  assert.equal(countCuts(history.present), 3);

  // Restore all cuts clears everything
  history = commitHistory(history, restoreAllCuts(history.present));
  assert.equal(countCuts(history.present), 0);

  // Active token lookup
  const idx = findActiveTokenIndex(history.present, 0.5);
  assert.ok(idx >= 0);
  assert.equal(history.present[idx].text, "Hey");
});

test("maps timestamps accurately between source and edited timelines and resolves gapless playback skips", () => {
  const keep = [
    { start: 0, end: 2.0 },
    { start: 3.5, end: 6.0 },
    { start: 8.0, end: 10.0 },
  ];

  assert.equal(mapSourceToEdited(1.2, keep), 1.2);
  // Inside cut [2.0, 3.5] snaps to edited 2.0
  assert.equal(mapSourceToEdited(2.8, keep), 2.0);
  assert.equal(mapSourceToEdited(4.5, keep), 3.0);
  assert.equal(mapSourceToEdited(9.0, keep), 5.5);

  assert.equal(mapEditedToSource(0.5, keep), 0.5);
  assert.equal(mapEditedToSource(3.0, keep), 4.5);
  assert.equal(mapEditedToSource(5.5, keep), 9.0);

  // Playback skip behavior
  assert.deepEqual(resolvePlaybackSkip(1.0, keep), { action: "none" });
  assert.deepEqual(resolvePlaybackSkip(1.995, keep), { action: "seek", to: 3.5 });
  assert.deepEqual(resolvePlaybackSkip(2.5, keep), { action: "seek", to: 3.5 });
  assert.deepEqual(resolvePlaybackSkip(10.0, keep), { action: "end" });
});

test("remaps SRT/VTT subtitle timestamps and formats clean Markdown/plain transcripts after cuts", () => {
  const tokens = buildTokens(
    [
      { text: "Hey", start: 0.0, end: 0.4 },
      { text: "um,", start: 0.5, end: 1.5 },
      { text: "welcome", start: 1.6, end: 2.2 },
      { text: "back.", start: 2.25, end: 2.8 },
      { text: "now", start: 4.5, end: 4.9 },
      { text: "ship.", start: 4.95, end: 5.5 },
    ],
    { duration: 5.6, silenceThreshold: 0.6 },
  );

  // Cut "um," (0.5..1.5) and fully cut the 1.7s pause (2.8..4.5)
  let edited = removeAllFillers(tokens);
  const pause = edited.find((t) => t.kind === "silence");
  assert.ok(pause);
  edited = setTokensDeleted(edited, [pause.id], true);

  const compiled = compileKeepRanges(edited, 5.6);
  const srt = buildRemappedSubtitles(edited, compiled.keep, "srt");
  const vtt = buildRemappedSubtitles(edited, compiled.keep, "vtt");

  // "um," must be gone from subtitles
  assert.equal(srt.includes("um"), false);
  assert.match(srt, /^1\n00:00:00,000 --> 00:00:01,\d{3}\nHey welcome back\.\n/);
  // Second sentence ("now ship.") originally at 4.5s must now start around ~1.8s in edited timeline
  assert.match(srt, /\n2\n00:00:01,\d{3} --> 00:00:02,\d{3}\nnow ship\.\n$/);
  assert.match(vtt, /^WEBVTT\n\n00:00:00\.000 --> 00:00:01\.\d{3}\nHey welcome back\./);

  // Clean transcripts remove deleted fillers and capitalize orphaned sentence starts
  const txt = buildCleanTranscript(edited, { format: "txt" });
  assert.equal(txt, "Hey welcome back.\n\nNow ship.\n");

  const md = buildCleanTranscript(edited, {
    format: "md",
    title: "Studio Demo",
    compiled,
  });
  assert.match(md, /^# Studio Demo\n\n>/);
  assert.match(md, /\*\*\[0:00\]\*\* Hey welcome back\./);
  assert.match(md, /\*\*\[0:01\]\*\* Now ship\./);
});

test("builds accurate FFmpeg filter_complex trim+concat args for video, video-only, WAV, and MP3", () => {
  const keep = [
    { start: 0.0, end: 2.5 },
    { start: 4.0, end: 7.25 },
  ];

  // Video + Audio MP4
  const mp4Plan = buildFfmpegCutPlan({
    inputName: "in.mp4",
    outputName: "out.mp4",
    keep,
    mediaKind: "video",
    hasAudio: true,
  });
  assert.ok(
    mp4Plan.filterComplex.includes(
      "[0:v]trim=start=0.000:end=2.500,setpts=PTS-STARTPTS,format=yuv420p[v0]",
    ),
  );
  assert.ok(mp4Plan.filterComplex.includes("[0:a]atrim=start=0.000:end=2.500,asetpts=PTS-STARTPTS"));
  assert.ok(mp4Plan.filterComplex.includes("afade=t=out"));
  assert.ok(mp4Plan.filterComplex.includes("afade=t=in"));
  assert.ok(mp4Plan.filterComplex.includes("[v0][a0][v1][a1]concat=n=2:v=1:a=1[outv][outa]"));
  assert.ok(mp4Plan.args.includes("-c:v"));
  assert.ok(mp4Plan.args.includes("libx264"));
  assert.ok(mp4Plan.args.includes("+faststart"));

  // Video without audio
  const videoOnlyPlan = buildFfmpegCutPlan({
    inputName: "silent.mp4",
    outputName: "out.mp4",
    keep,
    mediaKind: "video",
    hasAudio: false,
  });
  assert.ok(videoOnlyPlan.filterComplex.includes("concat=n=2:v=1:a=0[outv]"));
  assert.ok(videoOnlyPlan.args.includes("-an"));

  // Audio WAV & MP3
  const wavPlan = buildFfmpegCutPlan({
    inputName: "pod.m4a",
    outputName: "out.wav",
    keep,
    mediaKind: "audio",
    hasAudio: true,
    audioFormat: "wav",
  });
  assert.ok(wavPlan.filterComplex.includes("[a0][a1]concat=n=2:v=0:a=1[outa]"));
  assert.ok(wavPlan.args.includes("pcm_s16le"));

  const mp3Plan = buildFfmpegCutPlan({
    inputName: "pod.wav",
    outputName: "out.mp3",
    keep,
    mediaKind: "audio",
    hasAudio: true,
    audioFormat: "mp3",
  });
  assert.ok(mp3Plan.args.includes("libmp3lame"));

  // Progress log parser & media kind detector
  assert.equal(parseFfmpegTime("frame=  120 fps= 45 time=00:01:12.45 bitrate=1200kbits/s"), 72.45);
  assert.equal(parseFfmpegTime("no timestamp here"), null);
  assert.equal(detectMediaKind("clip.mov", ""), "video");
  assert.equal(detectMediaKind("podcast.m4a", ""), "audio");
  assert.equal(detectMediaKind("notes.pdf", "application/pdf"), null);
});

test("builds single-segment FFmpeg args and concat demuxer helpers for chunked export", () => {
  const segmentArgs = buildFfmpegSingleSegmentPlan({
    inputName: "in.webm",
    outputName: "seg0.mp4",
    range: { start: 1.25, end: 4.75 },
    mediaKind: "video",
    hasAudio: true,
  });
  assert.ok(
    segmentArgs.some((arg) =>
      String(arg).includes("trim=start=1.250:end=4.750"),
    ),
  );
  assert.ok(segmentArgs.includes("seg0.mp4"));
  assert.deepEqual(buildFfmpegConcatList(["a.mp4", "b.mp4"]), "file 'a.mp4'\nfile 'b.mp4'");
  assert.ok(
    buildFfmpegConcatDemuxerArgs("list.txt", "out.mp4", "video").includes(
      "+faststart",
    ),
  );
});

test("formats CMX 3600 EDL with accurate non-drop frame timecodes and continuous record offsets", () => {
  assert.equal(framesToTimecode(0, 30), "00:00:00:00");
  assert.equal(framesToTimecode(30 * 65 + 15, 30), "00:01:05:15");

  const keep = [
    { start: 0.0, end: 2.0 },
    { start: 3.5, end: 6.0 },
  ];
  const edl = formatCmx3600Edl(keep, {
    title: "Creator Cut",
    clipName: "talking-head.mp4",
    fps: 30,
    mediaKind: "video",
  });

  assert.match(edl, /^TITLE: Creator Cut\r\nFCM: NON-DROP FRAME\r\n/);
  assert.match(
    edl,
    /001  AX       AA\/V  C        00:00:00:00 00:00:02:00 00:00:00:00 00:00:02:00/,
  );
  assert.match(
    edl,
    /002  AX       AA\/V  C        00:00:03:15 00:00:06:00 00:00:02:00 00:00:04:15/,
  );
  assert.match(edl, /\* FROM CLIP NAME: talking-head\.mp4/);

  const audioEdl = formatCmx3600Edl(keep, {
    clipName: "episode.wav",
    fps: 24,
    mediaKind: "audio",
  });
  assert.match(audioEdl, /001  AX       AA    C        00:00:00:00 00:00:02:00/);

  assert.throws(() => formatCmx3600Edl([], { clipName: "empty.mp4" }));
});

test("correcting a transcription preserves edits and timings while refreshing filler highlights", () => {
  const original = buildTokens([
    { text: "Um", start: 0, end: 0.4 }, { text: "everyone", start: 0.4, end: 1 },
  ]);
  const cut = removeAllFillers(original);
  const corrected = correctTranscriptWord(cut, cut[0].id, "  Hello!  ");
  assert.deepEqual(corrected[0], { ...cut[0], text: "Hello!", isFiller: false });
  assert.equal(cut[0].text, "Um");
  assert.equal(correctTranscriptWord(cut, cut[0].id, " "), cut);
});
