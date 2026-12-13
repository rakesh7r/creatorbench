import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CAMERA_PRESETS,
  DEFAULT_STUDIO_PRESET_STATE,
  DEVICE_HARDWARE_SPECS,
  STUDIO_MESH_BACKDROPS,
  applyEasing,
  buildDeviceModelMatrix,
  buildPresetKeyframes,
  clampDurationSec,
  computeViewProjectionMatrix,
  easeInOutCubic,
  easeLinear,
  easeOutExpo,
  evaluateCameraAtTime,
  evaluateOverlayAnimation,
  getAspectExportDimensions,
  getDeviceFinishes,
  getStillExportDimensions,
  mat4Identity,
  mat4Multiply,
  mat4RotateY,
  mat4Translate,
  parseStudioPreset,
  projectPoint3D,
  resolveDeviceFinish,
  resolveOverlayTextTone,
  serializeStudioPreset,
  screenTimeAt,
  springSmooth,
} from "../src/lib/device-mockup-3d-video.ts";

function approxEqual(actual, expected, tolerance = 1e-4, message) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    message ?? `Expected ${actual} to be within ${tolerance} of ${expected}`,
  );
}

test("easing curves satisfy exact boundary conditions, clamping, and expected motion profiles", () => {
  const easings = [
    ["linear", easeLinear],
    ["easeInOutCubic", easeInOutCubic],
    ["easeOutExpo", easeOutExpo],
    ["springSmooth", springSmooth],
  ];

  for (const [name, fn] of easings) {
    approxEqual(fn(0), 0, 1e-6, `${name}(0) must equal 0`);
    approxEqual(fn(1), 1, 1e-6, `${name}(1) must equal 1`);
    approxEqual(fn(-0.5), 0, 1e-6, `${name} must clamp negative t to 0`);
    approxEqual(fn(1.5), 1, 1e-6, `${name} must clamp t > 1 to 1`);
    assert.ok(Number.isFinite(fn(0.5)), `${name}(0.5) must be finite`);
    approxEqual(applyEasing(0.35, name), fn(0.35), 1e-9);
  }

  // easeInOutCubic is symmetric around 0.5
  approxEqual(easeInOutCubic(0.5), 0.5, 1e-6);
  approxEqual(easeInOutCubic(0.25) + easeInOutCubic(0.75), 1, 1e-6);

  // easeOutExpo accelerates quickly in the first half
  assert.ok(easeOutExpo(0.25) > 0.8);
  assert.ok(easeOutExpo(0.5) > 0.96);

  // springSmooth settles smoothly without wild oscillation
  assert.ok(springSmooth(0.2) > 0.25);
  assert.ok(springSmooth(0.5) > 0.85 && springSmooth(0.5) < 1.12);
});

test("evaluateCameraAtTime interpolates multi-keyframe poses with easing, sorting, and clamping", () => {
  const poseA = {
    rotX: 20,
    rotY: -40,
    rotZ: -6,
    scale: 0.8,
    posX: -0.1,
    posY: -0.05,
    lightSweep: -1,
  };
  const poseB = {
    rotX: 0,
    rotY: 0,
    rotZ: 0,
    scale: 1.0,
    posX: 0,
    posY: 0,
    lightSweep: 0,
  };
  const poseC = {
    rotX: -10,
    rotY: 30,
    rotZ: 4,
    scale: 1.2,
    posX: 0.1,
    posY: 0.05,
    lightSweep: 1,
  };

  // Deliberately unsorted keyframes
  const keyframes = [
    { timeSec: 4, pose: poseC, easing: "linear" },
    { timeSec: 0, pose: poseA, easing: "linear" },
    { timeSec: 2, pose: poseB, easing: "easeInOutCubic" },
  ];

  // Clamping before start and after end
  assert.deepEqual(evaluateCameraAtTime(keyframes, -2), poseA);
  assert.deepEqual(evaluateCameraAtTime(keyframes, 0), poseA);
  assert.deepEqual(evaluateCameraAtTime(keyframes, 2), poseB);
  assert.deepEqual(evaluateCameraAtTime(keyframes, 4), poseC);
  assert.deepEqual(evaluateCameraAtTime(keyframes, 9.5), poseC);

  // Midpoint of first segment (easeInOutCubic(0.5) === 0.5)
  const midFirst = evaluateCameraAtTime(keyframes, 1);
  approxEqual(midFirst.rotX, 10);
  approxEqual(midFirst.rotY, -20);
  approxEqual(midFirst.rotZ, -3);
  approxEqual(midFirst.scale, 0.9);
  approxEqual(midFirst.posX, -0.05);
  approxEqual(midFirst.posY, -0.025);
  approxEqual(midFirst.lightSweep, -0.5);

  // Quarter point of second segment (linear(0.25) === 0.25)
  const qSecond = evaluateCameraAtTime(keyframes, 2.5);
  approxEqual(qSecond.rotX, -2.5);
  approxEqual(qSecond.rotY, 7.5);
  approxEqual(qSecond.scale, 1.05);
  approxEqual(qSecond.lightSweep, 0.25);

  // Duplicate timestamps and empty/single arrays never produce NaN
  const dup = evaluateCameraAtTime(
    [
      { timeSec: 1, pose: poseA, easing: "linear" },
      { timeSec: 1, pose: poseB, easing: "linear" },
    ],
    1,
  );
  assert.ok(Number.isFinite(dup.rotY));
  assert.ok(Number.isFinite(evaluateCameraAtTime([], 1).scale));
  assert.deepEqual(
    evaluateCameraAtTime([{ timeSec: 2, pose: poseC, easing: "linear" }], 0),
    poseC,
  );
});

test("all 7 signature camera presets + custom preset are structurally valid and build timed keyframes", () => {
  const expectedIds = [
    "apple-keynote-reveal",
    "hero-orbit-pan",
    "floating-levitate",
    "dramatic-spin-in",
    "feature-zoom-in",
    "isometric-glide",
    "editorial-tilt",
    "custom",
  ];
  assert.deepEqual(
    CAMERA_PRESETS.map((p) => p.id),
    expectedIds,
  );

  for (const preset of CAMERA_PRESETS) {
    assert.ok(preset.label.length > 0);
    assert.ok(preset.keyframes.length >= 2);
    assert.equal(preset.keyframes[0].t, 0);
    assert.equal(preset.keyframes[preset.keyframes.length - 1].t, 1);

    let prevT = -1;
    for (const kf of preset.keyframes) {
      assert.ok(kf.t >= prevT && kf.t <= 1);
      prevT = kf.t;
      for (const value of Object.values(kf.pose)) {
        assert.ok(Number.isFinite(value), `${preset.id} has non-finite pose value`);
      }
      assert.ok(kf.pose.scale > 0.3 && kf.pose.scale < 2.5);
    }

    const timed = buildPresetKeyframes(preset.id, 8);
    assert.equal(timed[0].timeSec, 0);
    approxEqual(timed[timed.length - 1].timeSec, 8);
    const sampled = evaluateCameraAtTime(timed, 4);
    assert.ok(Number.isFinite(sampled.rotY) && Number.isFinite(sampled.scale));
  }

  // Floating Levitate must seamlessly loop (start pose === end pose)
  const levitate = buildPresetKeyframes("floating-levitate", 6);
  assert.deepEqual(
    evaluateCameraAtTime(levitate, 0),
    evaluateCameraAtTime(levitate, 6),
  );

  // Dramatic Spin-In should perform at least a 180-degree yaw rotation
  const spin = buildPresetKeyframes("dramatic-spin-in", 5);
  const spinStart = evaluateCameraAtTime(spin, 0);
  const spinEnd = evaluateCameraAtTime(spin, 5);
  assert.ok(Math.abs(spinEnd.rotY - spinStart.rotY) >= 180);
});

test("3D matrix math and perspective projection behave accurately", () => {
  const id = mat4Identity();
  const translated = mat4Translate(2, -3, 4);
  const product = mat4Multiply(id, translated);
  approxEqual(product[12], 2);
  approxEqual(product[13], -3);
  approxEqual(product[14], 4);

  // Rotate 90deg around Y: +Z axis rotates toward +X
  const ry90 = mat4RotateY(90);
  approxEqual(ry90[8], 1, 1e-5);
  approxEqual(ry90[10], 0, 1e-5);

  const width = 1920;
  const height = 1080;
  const viewProj = computeViewProjectionMatrix(width, height, 34, 5.4);
  const model = buildDeviceModelMatrix({
    rotX: 0,
    rotY: 0,
    rotZ: 0,
    scale: 1,
    posX: 0,
    posY: 0,
    lightSweep: 0,
  });
  const mvp = mat4Multiply(viewProj, model);

  const center = projectPoint3D([0, 0, 0], mvp, width, height);
  approxEqual(center.x, width / 2, 1e-3);
  approxEqual(center.y, height / 2, 1e-3);
  assert.ok(center.w > 0);

  const rightPoint = projectPoint3D([1, 0, 0], mvp, width, height);
  assert.ok(rightPoint.x > center.x, "+X must project right of center");
  approxEqual(rightPoint.y, center.y, 1e-3);

  const topPoint = projectPoint3D([0, 1, 0], mvp, width, height);
  assert.ok(topPoint.y < center.y, "+Y must project above center (smaller canvas Y)");

  const closerPoint = projectPoint3D([0, 0, 0.5], mvp, width, height);
  const fartherPoint = projectPoint3D([0, 0, -0.5], mvp, width, height);
  assert.ok(
    closerPoint.ndcZ < fartherPoint.ndcZ,
    "Closer +Z point should have smaller ndcZ than farther -Z point",
  );
});

test("aspect-ratio video & still export dimensions and duration clamping are exact", () => {
  assert.deepEqual(getAspectExportDimensions("16:9"), { width: 1920, height: 1080 });
  assert.deepEqual(getAspectExportDimensions("9:16"), { width: 1080, height: 1920 });
  assert.deepEqual(getAspectExportDimensions("1:1"), { width: 1080, height: 1080 });
  assert.deepEqual(getAspectExportDimensions("4:5"), { width: 1080, height: 1350 });

  for (const aspect of ["16:9", "9:16", "1:1", "4:5"]) {
    const still2k = getStillExportDimensions(aspect, "2k");
    const still4k = getStillExportDimensions(aspect, "4k");
    assert.equal(still2k.width % 2, 0);
    assert.equal(still2k.height % 2, 0);
    assert.equal(still4k.width % 2, 0);
    assert.equal(still4k.height % 2, 0);
    assert.ok(still4k.width > still2k.width);
    assert.ok(still4k.height > still2k.height);
  }

  assert.deepEqual(getStillExportDimensions("16:9", "4k"), {
    width: 3840,
    height: 2160,
  });

  // Duration clamping
  assert.equal(clampDurationSec(1.2, false), 3);
  assert.equal(clampDurationSec(12.34, false), 12.3);
  assert.equal(clampDurationSec(25, false), 15);
  assert.equal(clampDurationSec(24.5, true), 24.5);
  assert.equal(clampDurationSec(45, true), 30);
});

test("device hardware specs, finish resolution, and launch overlay helpers work cleanly", () => {
  assert.equal(Object.keys(DEVICE_HARDWARE_SPECS).length, 4);
  assert.equal(getDeviceFinishes("iphone-16-pro").length, 4);
  assert.equal(getDeviceFinishes("macbook-pro").length, 2);

  // Switching from iPhone Black Titanium to MacBook Pro maps cleanly to Space Black
  assert.equal(
    resolveDeviceFinish("macbook-pro", "black-titanium"),
    "space-black",
  );
  // Switching from MacBook Space Black to iPhone maps cleanly to Black Titanium
  assert.equal(
    resolveDeviceFinish("iphone-16-pro", "space-black"),
    "black-titanium",
  );
  // Incompatible finish falls back to default finish
  assert.equal(
    resolveDeviceFinish("ipad-pro", "desert-titanium"),
    "space-black",
  );

  // Overlay animation timing
  const before = evaluateOverlayAnimation(0.1, 6, 0.3);
  assert.equal(before.opacity, 0);
  const settled = evaluateOverlayAnimation(2.0, 6, 0.3);
  approxEqual(settled.opacity, 1, 1e-2);
  approxEqual(settled.translateYNorm, 0, 1e-2);

  // Auto text tone detection
  assert.equal(
    resolveOverlayTextTone("auto", "mesh", "champagne-silk", "#000000"),
    "dark",
  );
  assert.equal(
    resolveOverlayTextTone("auto", "mesh", "obsidian-ember", "#000000"),
    "light",
  );
  assert.equal(
    resolveOverlayTextTone("auto", "solid", "obsidian-ember", "#F5F3EF"),
    "dark",
  );
  assert.ok(STUDIO_MESH_BACKDROPS.length >= 6);
});

test("JSON preset serialization round-trips cleanly and sanitizes malformed/out-of-range inputs", () => {
  const customState = {
    ...DEFAULT_STUDIO_PRESET_STATE,
    device: "macbook-pro",
    finish: "silver",
    aspect: "4:5",
    presetId: "custom",
    durationSec: 9.5,
    fps: 30,
    quality: "balanced",
    customEasing: "springSmooth",
    backdropMode: "solid",
    solidColor: "#111622",
    shadowSoftness: 0.85,
    sheenIntensity: 0.45,
    filmGrain: 0.22,
    screenFit: "contain",
    browserUrl: "demo.creatorbench.app",
    overlay: {
      enabled: true,
      kicker: "LAUNCH DAY",
      headline: "Meet Studio 3D",
      subtitle: "Zero watermarks.",
      position: "bottom",
      tone: "light",
      revealDelaySec: 0.4,
    },
  };

  const json = serializeStudioPreset(customState);
  const parsed = parseStudioPreset(json);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.deepEqual(parsed.state, customState);
  }

  // Invalid JSON or non-object rejected cleanly
  assert.equal(parseStudioPreset("{not-valid-json").ok, false);
  assert.equal(parseStudioPreset("[]").ok, false);

  // Out-of-range values & mismatched device/finish sanitized safely
  const messy = parseStudioPreset(
    JSON.stringify({
      device: "macbook-pro",
      finish: "desert-titanium", // Not valid for MacBook Pro
      durationSec: 999,
      shadowSoftness: 42,
      solidColor: "not-a-hex",
      customPoses: [{ rotX: 999, scale: -5 }],
    }),
  );
  assert.equal(messy.ok, true);
  if (messy.ok) {
    assert.equal(messy.state.finish, "space-black");
    assert.equal(messy.state.durationSec, 30);
    assert.equal(messy.state.shadowSoftness, 1);
    assert.equal(messy.state.solidColor, DEFAULT_STUDIO_PRESET_STATE.solidColor);
    assert.equal(messy.state.customPoses[0].rotX, 85);
    assert.equal(messy.state.customPoses[0].scale, 0.45);
  }
});

test("screen playback loops only the selected portion or holds its final frame", () => {
  const state = { ...DEFAULT_STUDIO_PRESET_STATE, screenStartSec: 2 };
  assert.equal(screenTimeAt(state, 0, 5), 2);
  assert.equal(screenTimeAt(state, 3.5, 5), 2.5);
  const held = screenTimeAt({ ...state, holdScreenEnd: true }, 3.5, 5);
  assert.ok(held > 4.95 && held < 5);
  assert.equal(screenTimeAt(state, 1, 0), 0);
  assert.equal(screenTimeAt(state, 1, NaN), 0);
});
