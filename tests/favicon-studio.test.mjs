import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildFaviconZip,
  encodeIco,
  FAVICON_PNGS,
  faviconIntegration,
  validIconText,
} from "../src/lib/favicon-studio.ts";

test("accepts accented monograms and one complete emoji", () => {
  assert.equal(validIconText(" A\u0301BC "), "ÁBC");
  assert.equal(validIconText("字文"), "字文");
  for (const emoji of ["👩🏽‍💻", "🇮🇳", "1️⃣"]) {
    assert.equal(validIconText(emoji), emoji);
  }
  for (const invalid of ["", "FOUR", "A B", "A😊", "😊😊", "1"]) {
    assert.equal(validIconText(invalid), "");
  }
});

test("writes ICO entries with the correct PNG offsets and lengths", async () => {
  const first = new Uint8Array([137, 80, 78, 71, 16]);
  const second = new Uint8Array([137, 80, 78, 71, 32, 0]);
  const ico = await encodeIco([
    { size: 16, png: new Blob([first]) },
    { size: 32, png: new Blob([second]) },
  ]).arrayBuffer();
  const view = new DataView(ico);
  assert.equal(view.getUint16(0, true), 0);
  assert.equal(view.getUint16(2, true), 1);
  assert.equal(view.getUint16(4, true), 2);
  for (const [entry, size, offset, payload] of [[6, 16, 38, first], [22, 32, 43, second]]) {
    assert.equal(view.getUint8(entry), size);
    assert.equal(view.getUint8(entry + 1), size);
    assert.equal(view.getUint16(entry + 6, true), 32);
    assert.equal(view.getUint32(entry + 8, true), payload.length);
    assert.equal(view.getUint32(entry + 12, true), offset);
    assert.deepEqual(new Uint8Array(ico, offset, payload.length), payload);
  }
});

test("stores ZIP files with valid directory offsets, UTF-8 names, and CRCs", async () => {
  const zip = await buildFaviconZip([
    { name: "é.txt", blob: new Blob(["123456789"]) },
    { name: "empty", blob: new Blob() },
  ]).then((blob) => blob.arrayBuffer());
  const view = new DataView(zip);
  const end = zip.byteLength - 22;
  const central = view.getUint32(end + 16, true);
  assert.equal(view.getUint32(end, true), 0x06054b50);
  assert.equal(view.getUint16(end + 10, true), 2);
  assert.equal(central + view.getUint32(end + 12, true), end);

  const decoder = new TextDecoder();
  let directory = central;
  for (const [name, contents, crc] of [["é.txt", "123456789", 0xcbf43926], ["empty", "", 0]]) {
    assert.equal(view.getUint32(directory, true), 0x02014b50);
    assert.equal(view.getUint16(directory + 8, true), 0x0800);
    assert.equal(view.getUint16(directory + 10, true), 0);
    assert.equal(view.getUint32(directory + 16, true), crc);
    const nameSize = view.getUint16(directory + 28, true);
    const local = view.getUint32(directory + 42, true);
    assert.equal(view.getUint32(local, true), 0x04034b50);
    assert.equal(view.getUint32(local + 14, true), crc);
    assert.equal(view.getUint32(local + 18, true), contents.length);
    assert.equal(decoder.decode(new Uint8Array(zip, directory + 46, nameSize)), name);
    assert.equal(decoder.decode(new Uint8Array(zip, local + 30, nameSize)), name);
    assert.equal(decoder.decode(new Uint8Array(zip, local + 30 + nameSize, contents.length)), contents);
    directory += 46 + nameSize;
  }
  assert.equal(directory, end);
});

test("generates escaped HTML, Next.js viewport metadata, and matching manifest icons", () => {
  const snippets = faviconIntegration('Ada & "Co" <App>', "#123456");
  const manifest = JSON.parse(snippets.manifest);
  assert.equal(manifest.name, 'Ada & "Co" <App>');
  assert.equal(manifest.theme_color, "#123456");
  assert.deepEqual(manifest.icons.map(({ purpose }) => purpose), ["any", "any", "maskable"]);
  for (const { src, sizes, purpose } of manifest.icons) {
    const asset = FAVICON_PNGS.find(({ name }) => src === `/${name}`);
    assert.equal(sizes, `${asset.size}x${asset.size}`);
    assert.equal(purpose, asset.purpose);
  }

  assert.match(snippets.html, /Ada &amp; &quot;Co&quot; &lt;App&gt;/);
  assert.match(snippets.html, /favicon-64x64\.png/);
  assert.ok(snippets.next.includes(JSON.stringify(manifest.name)));
  assert.match(snippets.next, /export const viewport: Viewport = \{\s*themeColor: "#123456"/);
});
