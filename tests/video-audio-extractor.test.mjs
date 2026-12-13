import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildExtractAudioArgs,
  buildMuteVideoArgs,
  buildSwapAudioArgs,
  clampTrim,
  mediaExtension,
} from "../src/lib/video-audio-extractor.ts";

test("extracts the first audio stream as 16-bit PCM at 48 kHz", () => {
  assert.deepEqual(buildExtractAudioArgs("input.mov", "audio.wav", { format: "wav" }), [
    "-abort_on", "empty_output", "-i", "input.mov", "-map", "0:a:0", "-vn", "-c:a", "pcm_s16le", "-ar", "48000", "audio.wav",
  ]);
});

test("extracts a trimmed MP3 at either supported bitrate", () => {
  for (const bitrate of [192, 320]) {
    assert.deepEqual(buildExtractAudioArgs("input.webm", "audio.mp3", { format: "mp3", bitrate }, {
      start: 1.1,
      end: 3.2,
    }), [
      "-abort_on", "empty_output", "-i", "input.webm", "-ss", "1.1", "-t", "2.1", "-map", "0:a:0", "-vn",
      "-c:a", "libmp3lame", "-b:a", `${bitrate}k`, "audio.mp3",
    ]);
  }
});

test("rejects empty, reversed, non-finite, and negative trim ranges", () => {
  for (const trim of [
    { start: 2, end: 2 }, { start: 5, end: 2 }, { start: NaN, end: 2 },
    { start: 2, end: Infinity }, { start: -1, end: 4 },
  ]) {
    assert.throws(() => buildExtractAudioArgs("input.mp4", "audio.wav", { format: "wav" }, trim), /trim end/);
  }
});

test("clamps trim to the source and adjusts the edited edge at crossings", () => {
  assert.deepEqual(clampTrim({ start: -2, end: 99 }, 10), { start: 0, end: 10 });
  assert.deepEqual(clampTrim({ start: 3, end: 2 }, 10, "start"), { start: 1.99, end: 2 });
  assert.deepEqual(clampTrim({ start: 3, end: 2 }, 10, "end"), { start: 3, end: 3.01 });
  assert.deepEqual(clampTrim({ start: 2, end: 0 }, 0.005), { start: 0, end: 0.005 });
  assert.deepEqual(clampTrim({ start: NaN, end: Infinity }, 10), { start: 0, end: 10 });
  assert.deepEqual(clampTrim({ start: 1, end: 2 }, Infinity), { start: 0, end: 0 });
});

test("mutes video by copying its video stream and stripping audio", () => {
  assert.deepEqual(buildMuteVideoArgs("input.webm", "muted.webm"), [
    "-i", "input.webm", "-map", "0:V:0", "-an", "-c:v", "copy", "muted.webm",
  ]);
});

test("replaces the original track with the adjusted voiceover and exports a short MP4", () => {
  const args = buildSwapAudioArgs("input.webm", "voice.m4a", "out.mp4", { mode: "replace", voiceoverVolume: 75 });
  assert.deepEqual(args.slice(0, 10), [
    "-i", "input.webm", "-i", "voice.m4a", "-map", "0:V:0", "-map", "1:a:0", "-af", "volume=0.75",
  ]);
  assert.equal(args[args.indexOf("-c:v") + 1], "libx264");
  assert.equal(args[args.indexOf("-c:a") + 1], "aac");
  assert.deepEqual(args.slice(-4), ["-shortest", "-movflags", "+faststart", "out.mp4"]);
});

test("mixes both gains with a limiter and uses the voiceover duration for the mix", () => {
  const args = buildSwapAudioArgs("input.mp4", "voice.wav", "out.mp4", {
    mode: "mix", originalVolume: 35, voiceoverVolume: 110, duration: 1.35,
  });
  const filter = args.indexOf("-filter_complex");
  assert.match(args[filter + 1], /^\[1:a:0\]volume=1\[voice\];\[0:a:0\]volume=0\.35\[original\];/);
  assert.match(args[filter + 1], /\[voice\]\[original\]amix=inputs=2:duration=first:normalize=0,alimiter=.*\[mix\]$/);
  assert.deepEqual(args.slice(filter + 2, filter + 4), ["-map", "[mix]"]);
  assert.equal(args[args.indexOf("-t") + 1], "1.35");
  assert.ok(args.includes("-shortest"));
  assert.throws(() => buildSwapAudioArgs("input.mp4", "voice.mp3", "out.mp4", {
    mode: "replace", voiceoverVolume: NaN,
  }), /volume between/);
});

test("recognizes accepted extensions and MIME aliases and rejects empty or unrelated files", () => {
  assert.equal(mediaExtension({ name: "Clip.MOV", type: "", size: 1 }, "video"), "mov");
  assert.equal(mediaExtension({ name: "Voiceover", type: "audio/mp4", size: 1 }, "audio"), "m4a");
  assert.equal(mediaExtension({ name: "Clip.MP4", type: "video/mp4", size: 0 }, "video"), undefined);
  assert.equal(mediaExtension({ name: "Cover.JPG", type: "image/jpeg", size: 1 }, "audio"), undefined);
});

test("delays narration and keeps the full video after a short voiceover ends", () => {
  const args = buildSwapAudioArgs("clip.mp4", "voice.wav", "out.mp4", {
    mode: "mix", originalVolume: 25, voiceoverVolume: 80, delaySec: 1.25,
    duration: 12, keepVideo: true,
  });
  const filter = args[args.indexOf("-filter_complex") + 1];
  assert.match(filter, /volume=0.8,adelay=1250:all=1,apad\[voice\]/);
  assert.equal(args[args.indexOf("-t") + 1], "12");
  assert.throws(() => buildSwapAudioArgs("clip.mp4", "voice.wav", "out.mp4", {
    mode: "replace", voiceoverVolume: 100, delaySec: 12, duration: 12, keepVideo: true,
  }), /before the end/);
});
