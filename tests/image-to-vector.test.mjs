import assert from "node:assert/strict";
import { test } from "node:test";
import { trace } from "@pixagram/vtracer";
import { traceSize, paintPaths, readPaths, vectorSvg } from "../src/lib/image-to-vector/index.ts";

test("a raster with separated marks yields editable paths and no background", async () => {
  const data = new Uint8Array(64 * 32 * 4);
  for (let y = 8; y < 24; y++) {
    for (let x = 8; x < 56; x++) {
      if (x < 24 || x >= 40) data.set([10, 20, 30, 255], (y * 64 + x) * 4);
    }
  }
  const paths = readPaths(await trace({ data, width: 64, height: 32 }));
  assert.deepEqual(paths.map(path => path.fill), ["#0a141e", "#0a141e"]);
  assert.match(paths[0].d, /^M.*[Cc].*Z$/);
  assert.notEqual(paths[0].d, paths[1].d);
});

test("a path override takes precedence over recoloring its entire swatch", () => {
  const paths = [
    { fill: "#336699", d: "M0,0L10,0L0,10Z" },
    { fill: "#336699", d: "M20,0L30,0L20,10Z" },
    { fill: "#ffcc00", d: "M40,0L50,0L40,10Z" },
  ];
  const painted = paintPaths(paths, { "#336699": "#993333" }, { 1: "#ffffff" });
  assert.deepEqual(painted.map(path => path.fill), ["#993333", "#ffffff", "#ffcc00"]);
  assert.equal(paths[1].fill, "#336699");
  assert.equal(painted[1].d, "M20,0L30,0L20,10Z");
});

test("standalone output contains only the editable solid-fill geometry", () => {
  const paths = readPaths('<svg><script>alert(1)</script><path d="M0,0L10,0L0,10Z" fill="#112233"/><image href="bad"/></svg>');
  const svg = vectorSvg(32, 16, paths);
  assert.match(svg, /viewBox="0 0 32 16"/);
  assert.match(svg, /<path d="M0,0L10,0L0,10Z" fill="#112233"\/>/);
  assert.doesNotMatch(svg, /script|image|href/);
  assert.throws(() => vectorSvg(32, 16, [{ ...paths[0], fill: 'url(bad)' }]));
  assert.throws(() => vectorSvg(32, 16, [{ ...paths[0], d: 'M0,0" onload="bad' }]));
  assert.throws(() => vectorSvg(32, 16, []));
});

test("tracing fits a 1536 px edge, preserves smaller rasters and rejects oversized sources", () => {
  assert.deepEqual(traceSize(64, 32), { width: 64, height: 32 });
  assert.deepEqual(traceSize(3000, 4000), { width: 1152, height: 1536 });
  assert.deepEqual(traceSize(6000, 1), { width: 1536, height: 1 });
  assert.throws(() => traceSize(9000, 9000), /megapixel/);
});
