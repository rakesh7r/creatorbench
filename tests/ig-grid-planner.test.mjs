import assert from "node:assert/strict";
import { test } from "node:test";
import {
  coverCrop,
  deserializeGridProject,
  dominantGridColor,
  EMPTY_GRID,
  GRID_ASPECTS,
  gridHarmony,
  moveGridPost,
  reorderGridPosts,
  serializeGridProject,
  sortGridPosts,
  toggleGridPin,
} from "../src/lib/ig-grid-planner.ts";

const post = (id, pinned = false) => ({
  id,
  name: `Cover ${id}`,
  image: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jC4kAAAAASUVORK5CYII=",
  color: "#d09070",
  type: "photo",
  pinned,
  focalY: 50,
});
const ids = (posts) => posts.map(({ id }) => id);

test("sorts pins to the front in stable order and clears overflow pin flags", () => {
  const posts = [post("a"), post("b", true), post("c"), post("d", true), post("e", true), post("f", true)];
  const sorted = sortGridPosts(posts);
  assert.deepEqual(ids(sorted), ["b", "d", "e", "a", "c", "f"]);
  assert.deepEqual(ids(sorted.filter(({ pinned }) => pinned)), ["b", "d", "e"]);
  assert.equal(posts[5].pinned, true);

  assert.strictEqual(toggleGridPin(sorted, "a"), sorted);
  assert.strictEqual(toggleGridPin(sorted, "missing"), sorted);
  const unpinned = toggleGridPin(sorted, "d");
  assert.deepEqual(ids(unpinned), ["b", "e", "d", "a", "c", "f"]);
  const repinned = toggleGridPin(unpinned, "c");
  assert.deepEqual(ids(repinned), ["b", "e", "c", "d", "a", "f"]);
});

test("drops a post at its target index in either direction and respects pin groups", () => {
  const posts = [post("a", true), post("b", true), post("c"), post("d"), post("e")];
  assert.deepEqual(ids(reorderGridPosts(posts, "c", "e")), ["a", "b", "d", "e", "c"]);
  assert.deepEqual(ids(reorderGridPosts(posts, "e", "c")), ["a", "b", "e", "c", "d"]);
  assert.deepEqual(ids(reorderGridPosts(posts, "b", "a")), ["b", "a", "c", "d", "e"]);
  assert.strictEqual(reorderGridPosts(posts, "c", "b"), posts);
  assert.strictEqual(reorderGridPosts(posts, "missing", "a"), posts);
  assert.strictEqual(reorderGridPosts(posts, "c", "c"), posts);
  assert.deepEqual(ids(moveGridPost(posts, "d", -1)), ["a", "b", "d", "c", "e"]);
  assert.deepEqual(ids(moveGridPost(posts, "d", 1)), ["a", "b", "c", "e", "d"]);
  assert.strictEqual(moveGridPost(posts, "c", -1), posts);
  assert.strictEqual(moveGridPost(posts, "e", 1), posts);
  assert.deepEqual(ids(posts), ["a", "b", "c", "d", "e"]);
});

test("uses 3:4 portrait and 1:1 square with matching centered and focal cover crops", () => {
  assert.deepEqual(GRID_ASPECTS, { "3:4": { width: 3, height: 4 }, "1:1": { width: 1, height: 1 } });
  assert.equal(EMPTY_GRID.aspect, "3:4");
  assert.deepEqual(coverCrop(900, 1600, 3 / 4), { x: 0, y: 200, width: 900, height: 1200 });
  assert.deepEqual(coverCrop(900, 1600, 1, 75), { x: 0, y: 525, width: 900, height: 900 });
  assert.deepEqual(coverCrop(1600, 900, 1, 100), { x: 350, y: 0, width: 900, height: 900 });
  assert.equal(coverCrop(900, 1600, 1, -10).y, 0);
  assert.equal(coverCrop(900, 1600, 1, 110).y, 700);
});

test("samples the dominant opaque color and scores only the first nine swatches", () => {
  assert.equal(dominantGridColor(new Uint8ClampedArray([
    200, 100, 80, 255, 208, 104, 88, 255, 220, 220, 220, 0, 12, 16, 20, 255,
  ])), "#cc6654");
  assert.equal(dominantGridColor([12, 16, 20, 0]), "#808080");
  const black = { ...post("a"), color: "#000000" };
  const white = { ...post("b"), color: "#ffffff" };
  assert.deepEqual(gridHarmony([black]), { colors: ["#000000"], score: null });
  assert.equal(gridHarmony([black, white]).score, 0);
  const nine = Array.from({ length: 9 }, (_, i) => ({ ...black, id: String(i) }));
  assert.deepEqual(gridHarmony([...nine, white]), { colors: Array(9).fill("#000000"), score: 100 });
});

test("round-trips self-contained JSON for backup and browser storage", () => {
  const reel = { ...post("1", true), type: "reel", focalY: 78 };
  const grid = {
    aspect: "1:1",
    theme: "dark",
    profile: { ...EMPTY_GRID.profile, handle: "dune", bio: "First line\nSecond line", followers: "1.2K", avatar: reel.image },
    posts: [reel, post("2")],
  };
  const serialized = serializeGridProject(grid);
  assert.equal(JSON.parse(serialized).version, 1);
  assert.deepEqual(deserializeGridProject(serialized), grid);
  assert.deepEqual(deserializeGridProject(serializeGridProject(EMPTY_GRID)), EMPTY_GRID);

  const oversizedPinSet = { ...grid, posts: [post("0"), ...["1", "2", "3", "4"].map((id) => post(id, true))] };
  const restored = deserializeGridProject(serializeGridProject(oversizedPinSet));
  assert.deepEqual(ids(restored.posts), ["1", "2", "3", "0", "4"]);
  assert.equal(restored.posts[4].pinned, false);
});

test("rejects malformed backups, duplicate IDs, and external image sources", () => {
  const valid = JSON.parse(serializeGridProject({ ...EMPTY_GRID, posts: [post("1")] }));
  const invalid = [
    "{",
    "null",
    JSON.stringify({ ...valid, version: 2 }),
    JSON.stringify({ ...valid, aspect: "4:5" }),
    JSON.stringify({ ...valid, profile: { ...valid.profile, avatar: "https://example.com/avatar.png" } }),
    JSON.stringify({ ...valid, posts: [post("1"), post("1")] }),
    JSON.stringify({ ...valid, posts: [{ ...post("1"), image: "https://example.com/cover.png" }] }),
    JSON.stringify({ ...valid, posts: [{ ...post("1"), focalY: 101 }] }),
  ];
  for (const raw of invalid) assert.equal(deserializeGridProject(raw), null);
});
