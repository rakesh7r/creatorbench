import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

const moduleUrl = new URL("../src/lib/yt-podcast-cover-kit.ts", import.meta.url);
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    // Next resolves these extensionless imports, and Node's TypeScript runner needs the suffix.
    if (context.parentURL === moduleUrl.href && ["./creator-canvas", "./favicon-studio"].includes(specifier)) {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
});
const { buildPodcastZip, encodePodcastPng, formatPodcastEpisodeTitle, PODCAST_LAYOUTS, PODCAST_THEMES, renderPodcastArtwork } =
  await import(moduleUrl.href).finally(() => hooks.deregister());

test("renders and encodes both PNGs at their exact export dimensions", async () => {
  const hostPhoto = { naturalWidth: 600, naturalHeight: 900 };
  const guestPhoto = { naturalWidth: 1000, naturalHeight: 720 };
  const design = { showName: "Open Mic", hook: "Start before you feel ready", episodeNumber: "24", theme: PODCAST_THEMES[0], hostPhoto, guestPhoto };
  const draws = [];
  const captions = [];
  const context = {
    scale() {},
    createLinearGradient: () => ({ addColorStop() {} }),
    fillRect() {},
    save() {},
    restore() {},
    beginPath() {},
    rect() {},
    clip() {},
    translate() {},
    drawImage(photo) { draws.push(photo); },
    measureText: (text) => ({ width: text.length * 10 }),
    fillText(text) { captions.push(text); },
  };
  const canvas = {
    getContext: () => context,
    toBlob(callback, mime) { callback(new Blob([`${this.width}x${this.height}`], { type: mime })); },
  };

  renderPodcastArtwork(canvas, "cover", design);
  const cover = await encodePodcastPng(canvas);
  assert.equal(await cover.text(), "3000x3000");
  assert.equal(cover.type, "image/png");
  assert.deepEqual(captions.splice(0), ["THE PODCAST", design.showName]);

  renderPodcastArtwork(canvas, "episode", design);
  const episode = await encodePodcastPng(canvas);
  assert.equal(await episode.text(), "1280x720");
  assert.equal(episode.type, "image/png");
  assert.deepEqual(captions, [design.showName, design.hook, "EP. 24"]);
  assert.deepEqual(draws, [hostPhoto, guestPhoto]);
});

test("formats a single-line episode title with the hook first and the episode number last", () => {
  assert.equal(formatPodcastEpisodeTitle("Start before you feel ready", "Open Mic", "24"), "Start before you feel ready | Open Mic Ep. 24");
  assert.equal(formatPodcastEpisodeTitle("  Café\n stories  ", " The  Green Room ", " 007 "), "Café stories | The Green Room Ep. 7");
  for (const episode of ["", "0", "2.5", "-1", "3e2", "9007199254740992"]) {
    assert.equal(formatPodcastEpisodeTitle("Good hook", "Open Mic", episode), "");
  }
  assert.equal(formatPodcastEpisodeTitle(" ", "Open Mic", "1"), "");
  assert.equal(formatPodcastEpisodeTitle("Good hook", "", "1"), "");
});

test("keeps the portrait, show badge, hook, and episode number out of the bottom-right duration zone", () => {
  const { width, height, durationSafeZone: zone, label, portrait, title, number } = PODCAST_LAYOUTS.episode;
  assert.ok(zone.x >= width / 2 && zone.y >= height / 2 && zone.width > 0 && zone.height > 0);
  assert.equal(zone.x + zone.width, width);
  assert.equal(zone.y + zone.height, height);
  for (const rect of [label, portrait, title, number]) {
    assert.ok(rect.x >= 0 && rect.y >= 0 && rect.width > 0 && rect.height > 0);
    assert.ok(rect.x + rect.width <= width && rect.y + rect.height <= height);
    assert.ok(rect.x + rect.width <= zone.x || rect.y + rect.height <= zone.y);
  }
});

test("packages both PNGs with distinct filenames and preserves their bytes", async () => {
  const zip = await buildPodcastZip(new Blob(["cover data"]), new Blob(["episode data"]));
  assert.equal(zip.type, "application/zip");
  const bytes = Buffer.from(await zip.arrayBuffer());
  let offset = 0;
  for (const [name, contents] of [["podcast-cover.png", "cover data"], ["episode-thumbnail.png", "episode data"]]) {
    assert.equal(bytes.readUInt32LE(offset), 0x04034b50);
    const size = bytes.readUInt32LE(offset + 18);
    const nameStart = offset + 30;
    const dataStart = nameStart + bytes.readUInt16LE(offset + 26);
    assert.equal(bytes.toString("utf8", nameStart, dataStart), name);
    assert.equal(bytes.toString("utf8", dataStart, dataStart + size), contents);
    offset = dataStart + size;
  }
  assert.equal(bytes.readUInt32LE(offset), 0x02014b50);
  assert.equal(bytes.readUInt16LE(bytes.length - 12), 2);
});
