import assert from "node:assert/strict";
import { test } from "node:test";
import {
  X_BANNER_HEIGHT, X_BANNER_PRESETS, X_BANNER_SAFE_ZONES, X_BANNER_WIDTH,
  encodeXBanner, parseXProfileLink, renderXBanner, scoreXProfileFunnel, validateXBio,
} from "../src/lib/x-profile-banner-simulator.ts";

test("desktop and mobile avatar guides overlap the bottom-left of a 1500 × 500 header", () => {
  assert.deepEqual([X_BANNER_WIDTH, X_BANNER_HEIGHT], [1500, 500]);
  assert.equal(X_BANNER_SAFE_ZONES.desktop.crop, 0);
  assert.equal(X_BANNER_SAFE_ZONES.mobile.crop, 60);

  for (const [device, { avatar, crop }] of Object.entries(X_BANNER_SAFE_ZONES)) {
    assert.equal(avatar.y, X_BANNER_HEIGHT - crop);
    assert.ok(avatar.x - avatar.radius >= 0);
    assert.ok(avatar.x + avatar.radius < X_BANNER_WIDTH / 3);
    assert.ok(avatar.y - avatar.radius > crop);
    assert.ok(avatar.y + avatar.radius > X_BANNER_HEIGHT);

    const arcs = [];
    const fills = [];
    const ctx = {
      save() {}, restore() {}, beginPath() {}, fill() {}, stroke() {},
      moveTo() {}, lineTo() {}, setLineDash() {}, roundRect() {}, fillText() {},
      measureText: () => ({ width: 380 }),
      arc: (...args) => arcs.push(args),
      fillRect: (...args) => fills.push(args),
    };
    renderXBanner(ctx, X_BANNER_PRESETS[3], undefined, device);
    assert.deepEqual(arcs, [[avatar.x, avatar.y, avatar.radius, 0, Math.PI * 2]]);
    assert.deepEqual(fills, [[0, 0, 1500, 500], [0, 0, 1500, 60], [0, 440, 1500, 60]]);

    renderXBanner(ctx, X_BANNER_PRESETS[3]);
    assert.equal(arcs.length, 1);
    assert.deepEqual(fills.at(-1), [0, 0, 1500, 500]);
  }
});

test("bio counts normalized Unicode code points and flags characters beyond 160", () => {
  assert.deepEqual(validateXBio(""), { length: 0, remaining: 160, valid: true });
  assert.deepEqual(validateXBio("x".repeat(159)), { length: 159, remaining: 1, valid: true });
  assert.deepEqual(validateXBio("x".repeat(159) + "🚀"), { length: 160, remaining: 0, valid: true });
  assert.deepEqual(validateXBio("e\u0301".repeat(161)), { length: 161, remaining: -1, valid: false });
  assert.equal(validateXBio("one\ntwo ").length, 8);
});

const completeProfile = {
  displayName: "Alex Rivera",
  handle: "@alexbuilds",
  hasAvatar: true,
  headline: "Build smaller. Ship sooner.",
  cta: "Read the checklist below",
  bio: "I build small tools.",
  link: "example.com/launch",
  pinnedPost: "Here are five decisions to make before shipping.",
};

test("the funnel scores each ready field and leaves incomplete or invalid inputs unchecked", () => {
  const complete = scoreXProfileFunnel(completeProfile);
  assert.equal(complete.total, 7);
  assert.equal(complete.score, 7);

  const incomplete = scoreXProfileFunnel({
    ...completeProfile,
    handle: "alex builds",
    hasAvatar: false,
    headline: " ",
    bio: "x".repeat(161),
    link: "javascript://example.com",
    pinnedPost: "\n ",
  });
  assert.equal(incomplete.score, 1);
  assert.deepEqual(incomplete.checks.filter(({ ready }) => ready).map(({ label }) => label), [
    "Banner call to action",
  ]);
  assert.equal(scoreXProfileFunnel({ ...completeProfile, bio: " " }).score, 6);
  assert.equal(scoreXProfileFunnel({ ...completeProfile, cta: "" }).score, 6);
});

test("profile links normalize a bare hostname and reject malformed or unsafe URLs", () => {
  assert.equal(parseXProfileLink(" example.com/launch ")?.href, "https://example.com/launch");
  assert.equal(parseXProfileLink("https://example.com/launch")?.href, "https://example.com/launch");
  for (const invalid of ["", "launch", "https://", "javascript://example.com", "https://user@example.com", "https://exa mple.com"]) {
    assert.equal(parseXProfileLink(invalid), null, invalid);
  }
});

test("export encodes PNG or JPG only for a full-size banner", async () => {
  const canvas = {
    width: 1500,
    height: 500,
    toBlob: (callback, type) => callback(new Blob(["banner"], { type })),
  };
  assert.equal((await encodeXBanner(canvas)).type, "image/png");
  assert.equal((await encodeXBanner(canvas, "image/jpeg")).type, "image/jpeg");
  await assert.rejects(encodeXBanner({ ...canvas, width: 750 }), /1500 × 500/);
  await assert.rejects(encodeXBanner({ ...canvas, toBlob: (callback) => callback(null) }), /could not export/);
});
