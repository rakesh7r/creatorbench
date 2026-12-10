import assert from "node:assert/strict";
import { test } from "node:test";
import { compile } from "tailwindcss";
import { calculateWcagContrast } from "../src/lib/palette-tools.ts";
import {
  DEFAULT_TYPE_SETTINGS,
  FONT_PAIRINGS,
  SCALE_RATIOS,
  SPECIMENS,
  formatTypeStudioTokens,
  makeTypeScale,
  renderTypeSheet,
  typeStudioStyles,
} from "../src/lib/type-studio.ts";

const { name, fonts } = FONT_PAIRINGS[0];
const settings = { ...DEFAULT_TYPE_SETTINGS, display: { weight: 800, tracking: -0.03, leading: 1.2 } };
const colors = { foreground: "#fff1e1", background: "#281916" };

test("generates seven ordered type tokens across all ratios and base-size limits", () => {
  assert.ok(FONT_PAIRINGS.length >= 8);
  for (const base of [14, 20]) {
    for (const { value } of SCALE_RATIOS) {
      const scale = makeTypeScale(base, value);
      assert.deepEqual(Object.keys(scale), ["display", "h1", "h2", "h3", "body", "caption", "mono"]);
      assert.equal(scale.body.px, base);
      assert.equal(scale.mono.rem, base / 16);
      assert.equal(scale.display.px, Number((base * value ** 4).toFixed(2)));
      assert.ok(scale.caption.px < base);
    }
  }
});

test("exports live settings as CSS properties and compiled Tailwind v4 utilities", async () => {
  const scale = makeTypeScale(16, 1.25);
  const style = typeStudioStyles(fonts, settings, scale).h1;
  assert.equal(style.fontSize, 31.25);
  assert.equal(style.letterSpacing, "-0.03em");
  const css = formatTypeStudioTokens("css", fonts, settings, scale, colors);
  assert.match(css, /^:root \{/);
  assert.ok(css.includes("--text-brand-h1: 1.95313rem;"));
  assert.ok(css.includes("--text-brand-h1--font-weight: 800;"));
  assert.ok(css.includes("--color-brand-paper: #281916;"));

  const theme = formatTypeStudioTokens("tailwind", fonts, settings, scale, colors);
  const compiler = await compile(`${theme}\n@tailwind utilities;`);
  const utilities = compiler.build(["font-brand-display", "text-brand-h1"]);
  assert.match(utilities, /\.font-brand-display\s*\{\s*font-family: var\(--font-brand-display\)/);
  assert.match(utilities, /\.text-brand-h1\s*\{[^}]*line-height:[^}]*letter-spacing:[^}]*font-weight:/);
});

test("renders all four edited specimens on one high-resolution print sheet", () => {
  const text = [];
  const fills = [];
  const context = {
    scale: (x, y) => assert.deepEqual([x, y], [3, 3]),
    measureText: (value) => ({ width: [...value].length * Number.parseFloat(context.font.split(" ")[1]) }),
    fillRect: (x, y, width, height) => fills.push({ x, y, width, height, color: context.fillStyle }),
    fillText: (value, x, y) => text.push({ value, x, y, font: context.font, tracking: context.letterSpacing }),
  };
  const canvas = { getContext: () => context };
  const copy = Object.fromEntries(SPECIMENS.map(({ id }) => [id, { title: `Custom ${id}`, detail: "" }]));
  const longCopy = "🧑‍🎨".repeat(25);
  copy.quote.detail = longCopy;
  renderTypeSheet(canvas, {
    name, fonts, settings, colors, copy,
    scale: makeTypeScale(20, 1.5),
    contrast: "12.00:1 · AA for normal text",
  });
  assert.deepEqual([canvas.width, canvas.height], [2550, 3300]);
  assert.equal(fills.filter(({ color }) => color === colors.background).length, 4);
  const cards = fills.filter(({ color }) => color === colors.background);
  cards.forEach(({ x, y, height }, index) => {
    const lines = text.filter((item) => item.x === x + 16 && item.y > y && item.y < y + height && item.font.startsWith("800 "));
    assert.ok(lines.every(({ tracking }) => tracking.startsWith("-")));
    assert.equal(lines.map(({ value }) => value).join(" "), `Custom ${SPECIMENS[index].id}`);
  });
  const wrapped = text.filter(({ value }) => value.includes("🧑"));
  assert.equal(wrapped.map(({ value }) => value).join(""), longCopy);
  assert.ok(wrapped.every(({ value, y }) => /^(🧑‍🎨)+$/u.test(value) && y < 1036));
});

test("uses the unrounded contrast ratio to determine WCAG pass levels", () => {
  assert.equal(calculateWcagContrast("#000000", "#ffffff").ratio, 21);
  assert.equal(calculateWcagContrast("#ffffff", "#ffffff").aaLarge, false);
  const nearThreshold = calculateWcagContrast("#5f7d73", "#ffffff");
  assert.equal(nearThreshold.ratio, 4.5);
  assert.equal(nearThreshold.aaNormal, false);
});
