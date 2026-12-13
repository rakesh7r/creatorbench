import assert from "node:assert/strict";
import { test } from "node:test";
import {
  categoryHref,
  parseWorkbenchPathname,
  pathnameToSection,
  sectionToHref,
  toolHref,
} from "../src/lib/routes.ts";
import { getToolById, TOOL_CATEGORIES, TOOLS } from "../src/data/tools.ts";

const isValidTool = (id) => Boolean(getToolById(id));
const categoryIds = new Set(TOOL_CATEGORIES.map((c) => c.id));
const isValidCategory = (id) => categoryIds.has(id);

test("maps core sections to expected URLs and back", () => {
  assert.equal(sectionToHref("overview"), "/home");
  assert.equal(sectionToHref("recent"), "/recent");
  assert.equal(sectionToHref("favorites"), "/favorites");
  assert.equal(sectionToHref("shortcuts"), "/shortcuts");

  assert.equal(pathnameToSection("/home", isValidTool, isValidCategory), "overview");
  assert.equal(pathnameToSection("/recent", isValidTool, isValidCategory), "recent");
  assert.equal(pathnameToSection("/favorites/", isValidTool, isValidCategory), "favorites");
  assert.equal(pathnameToSection("/shortcuts?ref=1", isValidTool, isValidCategory), "shortcuts");
});

test("round-trips every registered tool route", () => {
  for (const tool of TOOLS) {
    const href = toolHref(tool.id);
    assert.equal(href, `/tools/${tool.id}`);
    assert.equal(sectionToHref(tool.id), href);
    assert.equal(
      pathnameToSection(href, isValidTool, isValidCategory),
      tool.id,
      `Expected ${href} to resolve back to ${tool.id}`
    );
  }
});

test("round-trips every registered category route", () => {
  for (const category of TOOL_CATEGORIES) {
    const href = categoryHref(category.id);
    assert.equal(href, `/category/${category.id}`);
    assert.equal(sectionToHref(`category:${category.id}`), href);
    assert.equal(
      pathnameToSection(href, isValidTool, isValidCategory),
      `category:${category.id}`
    );
  }
});

test("rejects unknown tools, unknown categories, and nested unknown paths", () => {
  assert.equal(pathnameToSection("/tools/does-not-exist", isValidTool, isValidCategory), null);
  assert.equal(pathnameToSection("/category/does-not-exist", isValidTool, isValidCategory), null);
  assert.equal(pathnameToSection("/tools/beautifier/extra", isValidTool, isValidCategory), null);
  assert.equal(parseWorkbenchPathname("/unknown"), null);
});
