import assert from "node:assert/strict";
import { test } from "node:test";
import { TOOL_CATEGORIES } from "../src/data/tools.ts";
import { CATEGORY_META, getCategoryMeta } from "../src/data/category-meta.ts";
import {
  isCategorySection,
  parseCategorySection,
  toCategorySection,
} from "../src/types/workbench.ts";

test("provides complete metadata for every ToolCategoryId", () => {
  for (const category of TOOL_CATEGORIES) {
    const meta = getCategoryMeta(category.id);
    assert.ok(meta, `Missing metadata for ${category.id}`);
    assert.match(meta.index, /^\d{2}$/);
    assert.ok(meta.icon.length > 0);
    assert.match(meta.pastelBg, /^#[0-9a-fA-F]{6}$/);
    assert.match(meta.pastelFg, /^#[0-9a-fA-F]{6}$/);
    assert.ok(meta.tintBg.startsWith("rgba("));
    assert.ok(meta.description.length > 10);
  }
  assert.equal(Object.keys(CATEGORY_META).length, TOOL_CATEGORIES.length);
});

test("category section helpers round-trip cleanly", () => {
  const section = toCategorySection("image-design");
  assert.equal(section, "category:image-design");
  assert.equal(isCategorySection(section), true);
  assert.equal(parseCategorySection(section), "image-design");
  assert.equal(isCategorySection("overview"), false);
  assert.equal(parseCategorySection("favorites"), null);
});
