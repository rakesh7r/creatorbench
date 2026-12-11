import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clearFavoriteTools,
  getFavoritesServerSnapshot,
  getFavoritesSnapshot,
  isFavoriteTool,
  toggleFavoriteTool,
} from "../src/lib/tool-favorites.ts";

function installMockWindow() {
  const store = new Map();
  const listeners = new Map();
  const mockWindow = {
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
    addEventListener: (type, fn) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener: (type, fn) => {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent: (evt) => {
      for (const fn of listeners.get(evt.type) ?? []) fn(evt);
      return true;
    },
  };
  globalThis.window = mockWindow;
  return () => {
    delete globalThis.window;
  };
}

test("server snapshot is always empty array", () => {
  assert.deepEqual(getFavoritesServerSnapshot(), []);
});

test("toggles, deduplicates, persists, and clears favorite tools", () => {
  const cleanup = installMockWindow();
  try {
    clearFavoriteTools();
    assert.deepEqual(getFavoritesSnapshot(), []);

    toggleFavoriteTool("beautifier");
    assert.deepEqual(getFavoritesSnapshot(), ["beautifier"]);
    assert.equal(isFavoriteTool("beautifier"), true);

    toggleFavoriteTool("auto-caption-studio");
    assert.deepEqual(getFavoritesSnapshot(), ["auto-caption-studio", "beautifier"]);

    // Reference stability for useSyncExternalStore
    const snapA = getFavoritesSnapshot();
    const snapB = getFavoritesSnapshot();
    assert.equal(snapA, snapB);

    // Toggle off
    toggleFavoriteTool("beautifier");
    assert.deepEqual(getFavoritesSnapshot(), ["auto-caption-studio"]);
    assert.equal(isFavoriteTool("beautifier"), false);

    clearFavoriteTools();
    assert.deepEqual(getFavoritesSnapshot(), []);
  } finally {
    cleanup();
  }
});
