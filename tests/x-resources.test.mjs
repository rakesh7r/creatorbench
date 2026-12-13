import assert from "node:assert/strict";
import { test } from "node:test";
import { FEATURED_X_POST_URL, X_RESOURCES } from "../src/data/x-resources.ts";
import {
  isExternalHref,
  parseXPostUrl,
  resolveXPostResource,
} from "../src/lib/x-resources.ts";
import {
  clearSavedXUnlocks,
  EMPTY_X_UNLOCKS,
  readSavedXUnlocks,
  saveXUnlock,
  X_UNLOCKS_STORAGE_KEY,
} from "../src/lib/x-resource-storage.ts";
import { isStandaloneRoute } from "../src/lib/routes.ts";

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => {
      store.set(key, String(value));
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

const SAMPLE_RESOURCES = [
  {
    statusId: "1890123456789012345",
    title: "Screenshot Beautifier",
    description: "Frame product screenshots locally.",
    href: "/tools/screenshot-beautifier",
    ctaLabel: "Launch tool",
    badge: "Free Tool",
  },
];

test("parseXPostUrl parses x.com, twitter.com, mobile, query params, and missing protocol", () => {
  const withQuery = parseXPostUrl(
    "https://x.com/rakesh7r/status/1890123456789012345?s=20&t=xyz"
  );
  assert.deepEqual(withQuery, {
    ok: true,
    statusId: "1890123456789012345",
    handle: "rakesh7r",
    canonicalUrl: "https://x.com/rakesh7r/status/1890123456789012345",
  });

  const twitterMobile = parseXPostUrl(
    "mobile.twitter.com/Rakesh7r/status/1890123456789012345/photo/1"
  );
  assert.deepEqual(twitterMobile, {
    ok: true,
    statusId: "1890123456789012345",
    handle: "Rakesh7r",
    canonicalUrl: "https://x.com/Rakesh7r/status/1890123456789012345",
  });

  const webShort = parseXPostUrl(
    "https://x.com/i/web/status/1890123456789012345"
  );
  assert.deepEqual(webShort, {
    ok: true,
    statusId: "1890123456789012345",
    handle: null,
    canonicalUrl: "https://x.com/i/status/1890123456789012345",
  });
});

test("parseXPostUrl rejects empty, non-X, and non-post URLs", () => {
  assert.deepEqual(parseXPostUrl("   "), { ok: false, error: "empty" });
  assert.deepEqual(parseXPostUrl("https://example.com/rakesh7r/status/123"), {
    ok: false,
    error: "not_x_post",
  });
  assert.deepEqual(parseXPostUrl("https://x.com/rakesh7r"), {
    ok: false,
    error: "not_x_post",
  });
});

test("resolveXPostResource matches registered featured post URL with query params", () => {
  const result = resolveXPostResource(
    "https://x.com/rakesh7r/status/2132133932762382355?a=LJHjm2nqoJsUxEsTRU4",
    {
      expectedHandle: "rakesh7r",
      resources: X_RESOURCES,
    }
  );
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.statusId, "2132133932762382355");
    assert.equal(result.canonicalUrl, FEATURED_X_POST_URL);
    assert.equal(result.resource.href, "/");
  }
});

test("resolveXPostResource matches mapped posts and enforces expected handle", () => {
  const matched = resolveXPostResource(
    "https://x.com/Rakesh7r/status/1890123456789012345?s=46",
    {
      expectedHandle: "rakesh7r",
      resources: SAMPLE_RESOURCES,
    }
  );
  assert.equal(matched.ok, true);
  if (matched.ok) {
    assert.equal(matched.resource.href, "/tools/screenshot-beautifier");
    assert.equal(matched.statusId, "1890123456789012345");
  }

  const shortMatched = resolveXPostResource(
    "https://x.com/i/status/1890123456789012345",
    {
      expectedHandle: "rakesh7r",
      resources: SAMPLE_RESOURCES,
    }
  );
  assert.equal(shortMatched.ok, true);

  const wrongHandle = resolveXPostResource(
    "https://x.com/someoneelse/status/1890123456789012345",
    {
      expectedHandle: "rakesh7r",
      resources: SAMPLE_RESOURCES,
    }
  );
  assert.equal(wrongHandle.ok, false);
  if (!wrongHandle.ok) {
    assert.equal(wrongHandle.reason, "wrong_handle");
  }

  const notFound = resolveXPostResource(
    "https://x.com/rakesh7r/status/9999999999999999999",
    {
      expectedHandle: "rakesh7r",
      resources: SAMPLE_RESOURCES,
    }
  );
  assert.equal(notFound.ok, false);
  if (!notFound.ok) {
    assert.equal(notFound.reason, "not_found");
  }
});

test("x-resource-storage saves, deduplicates, recovers from corrupt JSON, and clears", () => {
  const storage = createMemoryStorage();
  assert.deepEqual(readSavedXUnlocks(storage), EMPTY_X_UNLOCKS);

  const first = saveXUnlock(
    "2132133932762382355",
    "https://x.com/rakesh7r/status/2132133932762382355",
    storage
  );
  assert.deepEqual(first, {
    lastStatusId: "2132133932762382355",
    lastUrl: "https://x.com/rakesh7r/status/2132133932762382355",
    unlockedIds: ["2132133932762382355"],
  });
  assert.deepEqual(readSavedXUnlocks(storage), first);

  const second = saveXUnlock(
    "1890123456789012345",
    "https://x.com/rakesh7r/status/1890123456789012345",
    storage
  );
  assert.deepEqual(second.unlockedIds, [
    "1890123456789012345",
    "2132133932762382355",
  ]);

  const reUnlocked = saveXUnlock(
    "2132133932762382355",
    "https://x.com/rakesh7r/status/2132133932762382355",
    storage
  );
  assert.deepEqual(reUnlocked.unlockedIds, [
    "2132133932762382355",
    "1890123456789012345",
  ]);

  storage.setItem(X_UNLOCKS_STORAGE_KEY, "{not-valid-json");
  assert.deepEqual(readSavedXUnlocks(storage), EMPTY_X_UNLOCKS);

  saveXUnlock("2132133932762382355", FEATURED_X_POST_URL, storage);
  clearSavedXUnlocks(storage);
  assert.deepEqual(readSavedXUnlocks(storage), EMPTY_X_UNLOCKS);
});

test("isExternalHref and isStandaloneRoute behave as expected", () => {
  assert.equal(isExternalHref("https://example.com/file"), true);
  assert.equal(isExternalHref("/tools/screenshot-beautifier"), false);

  assert.equal(isStandaloneRoute("/x"), true);
  assert.equal(isStandaloneRoute("/x/"), true);
  assert.equal(isStandaloneRoute("/"), false);
  assert.equal(isStandaloneRoute("/tools/screenshot-beautifier"), false);
});
