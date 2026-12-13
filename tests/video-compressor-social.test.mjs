import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildCompressionArgs,
  computeTargetVideoBitrateKbps,
  formatSizeSavings,
  getCompressionPlan,
  SOCIAL_COMPRESSION_PRESETS,
} from "../src/lib/video-compressor-social.ts";

test("bitrate budgets decimal MB, overhead, audio and whole kbps", () => {
  assert.equal(computeTargetVideoBitrateKbps(10, 60, 96), 1170);
  assert.equal(computeTargetVideoBitrateKbps(10, 60, 0), 1266);
  assert.equal(computeTargetVideoBitrateKbps(25.5, 100, 128), 1810);
});

test("bitrate clamps to both encoder limits and rejects invalid budgets", () => {
  assert.equal(computeTargetVideoBitrateKbps(1, 600, 128), 100);
  assert.equal(computeTargetVideoBitrateKbps(512, 1, 0), 20_000);
  assert.throws(() => computeTargetVideoBitrateKbps(10, 0, 96), RangeError);
  assert.throws(() => computeTargetVideoBitrateKbps(Infinity, 60, 96), RangeError);
  assert.throws(() => computeTargetVideoBitrateKbps(10, 60, -1), RangeError);
});

test("estimates respect the preset bitrate ceiling and source size", () => {
  const x = getCompressionPlan("x", 25, 60, 100_000_000, 128);
  assert.equal(x.videoKbps, 8_000);
  assert.equal(x.maxBytes, 512_000_000);
  assert.equal(x.estimatedBytes, 64_168_422);

  const discord = getCompressionPlan("discord", 25, 60, 100_000_000, 96);
  assert.equal(discord.maxBytes, 10_000_000);
  assert.ok(discord.estimatedBytes <= discord.maxBytes);

  const custom = getCompressionPlan("custom", 12.5, 60, 6_000_000, 128);
  assert.equal(custom.maxBytes, 12_500_000);
  assert.ok(custom.estimatedBytes <= 6_000_000);
  assert.equal(getCompressionPlan("custom", 0, 60, 6_000_000, 128), null);
});

const option = (args, flag) => args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined;
const defaults = { input: "local.mov", output: "compressed.mp4", videoKbps: 1600 };

for (const [presetId, audio, fps, maxFps, downscale] of [
  ["discord", "96k", undefined, undefined, false],
  ["x", "128k", undefined, "60", true],
  ["instagram", "128k", "30", undefined, true],
  ["tiktok", "128k", "60", undefined, true],
  ["custom", "128k", undefined, undefined, false],
]) {
  test(`${SOCIAL_COMPRESSION_PRESETS[presetId].label} generates compatible MP4 args`, () => {
    const args = buildCompressionArgs({ ...defaults, presetId });
    assert.deepEqual(args.slice(0, 4), ["-i", "local.mov", "-map", "0:V:0"]);
    assert.equal(option(args, "-c:v"), "libx264");
    assert.equal(option(args, "-pix_fmt"), "yuv420p");
    assert.equal(option(args, "-b:v"), "1600k");
    assert.equal(option(args, "-maxrate"), "1600k");
    assert.equal(option(args, "-c:a"), "aac");
    assert.equal(option(args, "-b:a"), audio);
    assert.ok(args.includes("0:a:0?"));
    assert.equal(option(args, "-r"), fps);
    assert.equal(option(args, "-fpsmax"), maxFps);
    const filter = option(args, "-vf");
    if (downscale) {
      assert.match(filter, /min\(iw,if\(gte\(iw,ih\),1920,1080\)\)/);
      assert.match(filter, /min\(ih,if\(gte\(iw,ih\),1080,1920\)\)/);
      assert.match(filter, /force_divisible_by=2/);
    } else {
      assert.equal(filter, "pad=ceil(iw/2)*2:ceil(ih/2)*2");
    }
    assert.deepEqual(args.slice(-3), ["-movflags", "+faststart", "compressed.mp4"]);
  });
}

test("resolution and audio overrides retain the platform frame rate", () => {
  const args = buildCompressionArgs({ ...defaults, presetId: "tiktok", resolution: "720p", audioKbps: 0 });
  assert.match(option(args, "-vf"), /1280,720/);
  assert.equal(option(args, "-r"), "60");
  assert.ok(args.includes("-an"));
  assert.ok(!args.includes("-c:a"));
  assert.ok(!args.includes("0:a:0?"));

  const original = buildCompressionArgs({ ...defaults, presetId: "instagram", resolution: "original", audioKbps: 96 });
  assert.match(option(original, "-vf"), /^pad=/);
  assert.equal(option(original, "-b:a"), "96k");
});

test("savings label handles precise reductions, growth, and zero", () => {
  assert.equal(formatSizeSavings(1_000, 665), "33.5% smaller");
  assert.equal(formatSizeSavings(1_000, 1_125), "12.5% larger");
  assert.equal(formatSizeSavings(1_000, 1_000), "0% change");
  assert.equal(formatSizeSavings(10_000, 10_001), "0% change");
  assert.equal(formatSizeSavings(1_000, 0), "100% smaller");
  assert.equal(formatSizeSavings(0, 0), "—");
});

test("a compact encode can cap motion and fit portrait or landscape 480p", () => {
  const args = buildCompressionArgs({ ...defaults, presetId: "tiktok", resolution: "480p", frameRate: 24 });
  assert.match(option(args, "-vf"), /854,480/);
  assert.equal(option(args, "-fpsmax"), "24");
  assert.ok(!args.includes("-r"));
});

test("a percentage target enforces savings even when the original is below a platform cap", () => {
  const plan = getCompressionPlan("discord", 25, 10, 4_000_000, 96, 50);
  assert.equal(plan.maxBytes, 2_000_000);
  assert.ok(plan.estimatedBytes <= plan.maxBytes);
  assert.equal(getCompressionPlan("discord", 25, 60, 100_000_000, 96, 50).maxBytes, 10_000_000);
});
