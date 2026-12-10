import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

const moduleUrl = new URL("../src/lib/x-media-grid-composer.ts", import.meta.url);
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    // Node's native TypeScript runner requires the extension that Next resolves for us.
    return nextResolve(
      context.parentURL === moduleUrl.href && specifier === "./favicon-studio"
        ? "./favicon-studio.ts"
        : specifier,
      context,
    );
  },
});
const { buildMediaGridZip, getMediaCrop, getMediaGrid, mediaSlotFilename, MAX_MEDIA_ZOOM } =
  await import(moduleUrl.href).finally(() => hooks.deregister());

test("single image defaults to 16:9 and natural mode stays between 3:4 and 2:1", () => {
  assert.deepEqual(getMediaGrid(1).ratios, [16 / 9]);
  assert.deepEqual(getMediaGrid(1, 0.9).ratios, [0.9]);
  assert.deepEqual(getMediaGrid(1, 1 / 2).ratios, [3 / 4]);
  assert.deepEqual(getMediaGrid(1, 3).ratios, [2]);
});

test("two images are side by side in 7:8 slots", () => {
  assert.deepEqual(getMediaGrid(2), { ratios: [7 / 8, 7 / 8], columns: [1, 1], rows: 1 });
});

test("three images have a tall left slot and two stacked 16:9 slots", () => {
  const { ratios, columns, rows } = getMediaGrid(3);
  assert.deepEqual(ratios, [7 / 8, 16 / 9, 16 / 9]);
  assert.deepEqual(columns, [7 / 8, 8 / 9]);
  assert.equal(rows, 2);
});

test("four images form a 2×2 grid of 16:9 slots", () => {
  assert.deepEqual(getMediaGrid(4), { ratios: Array(4).fill(16 / 9), columns: [1, 1], rows: 2 });
});

test("focal coordinates center the crop where possible and clamp at source edges", () => {
  const source = { width: 1600, height: 900 };
  assert.deepEqual(getMediaCrop(source, 1, { x: 0.4, y: 0.6, zoom: 2 }), {
    x: 415, y: 315, width: 450, height: 450,
  });
  assert.deepEqual(getMediaCrop(source, 1, { x: -1, y: 2, zoom: 2 }), {
    x: 0, y: 450, width: 450, height: 450,
  });
  assert.deepEqual(getMediaCrop(source, 1, { x: 2, y: -1, zoom: 0 }), {
    x: 700, y: 0, width: 900, height: 900,
  });
  assert.deepEqual(getMediaCrop(source, 1, { x: 1, y: 1, zoom: Infinity }), {
    x: 1600 - 900 / MAX_MEDIA_ZOOM, y: 900 - 900 / MAX_MEDIA_ZOOM,
    width: 900 / MAX_MEDIA_ZOOM, height: 900 / MAX_MEDIA_ZOOM,
  });
});

test("individual downloads and ZIP entries use the same slot numbers and formats", async () => {
  const payloads = ["first", "second", "third", "fourth"];
  for (const format of ["png", "jpg"]) {
    const archive = await buildMediaGridZip(payloads.map((payload) => new Blob([payload])), format);
    const bytes = Buffer.from(await archive.arrayBuffer());
    assert.equal(archive.type, "application/zip");

    let offset = 0;
    for (const [index, payload] of payloads.entries()) {
      const filename = `x-slot-${index + 1}.${format}`;
      assert.equal(mediaSlotFilename(index, format), filename);
      assert.equal(bytes.readUInt32LE(offset), 0x04034b50);
      const size = bytes.readUInt32LE(offset + 18);
      const nameLength = bytes.readUInt16LE(offset + 26);
      const nameStart = offset + 30;
      const dataStart = nameStart + nameLength;
      assert.equal(bytes.toString("utf8", nameStart, dataStart), filename);
      assert.equal(bytes.toString("utf8", dataStart, dataStart + size), payload);
      offset = dataStart + size;
    }
    assert.equal(bytes.readUInt32LE(offset), 0x02014b50);
    assert.equal(bytes.readUInt16LE(bytes.length - 12), payloads.length);
  }
});
