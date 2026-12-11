import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getToolsForCategory,
  TOOL_CATEGORIES,
  TOOLS,
  TOP_TOOL_IDS,
} from "../src/data/tools.ts";

test("places Top as the first tool category", () => {
  assert.equal(TOOL_CATEGORIES[0]?.id, "top");
  assert.equal(TOOL_CATEGORIES[0]?.label, "Top");
});

test("resolves all curated top tools in order with no duplicates", () => {
  const uniqueIds = new Set(TOP_TOOL_IDS);
  assert.equal(uniqueIds.size, TOP_TOOL_IDS.length);

  const topTools = getToolsForCategory("top");
  assert.equal(topTools.length, TOP_TOOL_IDS.length);
  assert.deepEqual(
    topTools.map((tool) => tool.id),
    [...TOP_TOOL_IDS],
  );
});

test("preserves domain categories while curating top tools", () => {
  const featuredTools = TOOLS.filter((tool) => tool.featured);
  const topIds = new Set(getToolsForCategory("top").map((tool) => tool.id));

  for (const tool of featuredTools) {
    assert.ok(topIds.has(tool.id), `Expected featured tool ${tool.id} in top`);
    assert.notEqual(tool.category, "top");
    const domainTools = getToolsForCategory(tool.category);
    assert.ok(
      domainTools.some((entry) => entry.id === tool.id),
      `Expected ${tool.id} to remain in its domain category ${tool.category}`,
    );
  }
});
