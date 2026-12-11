import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ACTIVE_TOOLS,
  getToolsForCategory,
  isDeprecatedTool,
  TOOL_CATEGORIES,
  TOOLS,
  TOP_TOOL_IDS,
} from "../src/data/tools.ts";

test("places Top first and Templates & Overlays + Deprecated at the bottom", () => {
  assert.equal(TOOL_CATEGORIES[0]?.id, "top");
  assert.equal(TOOL_CATEGORIES[0]?.label, "Top");

  const last = TOOL_CATEGORIES.at(-1);
  const secondToLast = TOOL_CATEGORIES.at(-2);
  assert.equal(secondToLast?.id, "templates-overlays");
  assert.equal(last?.id, "deprecated");
  assert.equal(last?.label, "Deprecated");
});

test("has no empty categories", () => {
  for (const category of TOOL_CATEGORIES) {
    const tools = getToolsForCategory(category.id);
    assert.ok(
      tools.length > 0,
      `Expected category ${category.id} to have at least one tool`,
    );
  }
});

test("resolves all curated top tools in order with no duplicates or deprecated entries", () => {
  const uniqueIds = new Set(TOP_TOOL_IDS);
  assert.equal(uniqueIds.size, TOP_TOOL_IDS.length);

  const topTools = getToolsForCategory("top");
  assert.equal(topTools.length, TOP_TOOL_IDS.length);
  assert.deepEqual(
    topTools.map((tool) => tool.id),
    [...TOP_TOOL_IDS],
  );
  for (const tool of topTools) {
    assert.equal(
      isDeprecatedTool(tool),
      false,
      `Expected top tool ${tool.id} not to be deprecated`,
    );
  }
});

test("preserves domain categories while curating top tools and excluding deprecated from featured", () => {
  const featuredTools = TOOLS.filter((tool) => tool.featured);
  const topIds = new Set(getToolsForCategory("top").map((tool) => tool.id));

  for (const tool of featuredTools) {
    assert.ok(topIds.has(tool.id), `Expected featured tool ${tool.id} in top`);
    assert.notEqual(tool.category, "top");
    assert.notEqual(tool.category, "deprecated");
    const domainTools = getToolsForCategory(tool.category);
    assert.ok(
      domainTools.some((entry) => entry.id === tool.id),
      `Expected ${tool.id} to remain in its domain category ${tool.category}`,
    );
  }

  const deprecatedCount = getToolsForCategory("deprecated").length;
  assert.equal(ACTIVE_TOOLS.length + deprecatedCount, TOOLS.length);
});
