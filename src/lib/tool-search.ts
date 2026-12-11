import {
  isDeprecatedTool,
  TOOL_CATEGORIES,
  TOOLS,
  TOP_TOOL_ID_SET,
  TOP_TOOL_IDS,
} from "@/data/tools";
import type { ToolCategoryId, ToolDefinition, ToolId } from "@/types/workbench";

const CATEGORY_LABEL_BY_ID = new Map<ToolCategoryId, string>(
  TOOL_CATEGORIES.map((category) => [category.id, category.label.toLowerCase()]),
);

const TOP_ORDER_INDEX = new Map<ToolId, number>(
  TOP_TOOL_IDS.map((id, index) => [id, index]),
);

function getToolTier(tool: ToolDefinition): number {
  if (TOP_TOOL_ID_SET.has(tool.id)) return 0;
  if (!isDeprecatedTool(tool)) return 1;
  return 2;
}

function scoreToolMatch(tool: ToolDefinition, normalizedQuery: string, tokens: string[]): number {
  const name = tool.name.toLowerCase();
  const id = tool.id.toLowerCase();
  const desc = tool.shortDesc.toLowerCase();
  const formats = tool.formats.join(" ").toLowerCase();
  const categoryLabel = CATEGORY_LABEL_BY_ID.get(tool.category) ?? "";
  const haystack = `${name} ${id} ${formats} ${categoryLabel} ${desc}`;

  for (const token of tokens) {
    if (!haystack.includes(token)) return -1;
  }

  let score = 0;
  if (name === normalizedQuery || id === normalizedQuery) {
    score += 100;
  } else if (name.startsWith(normalizedQuery) || id.startsWith(normalizedQuery)) {
    score += 70;
  } else if (name.includes(normalizedQuery)) {
    score += 50;
  }

  for (const token of tokens) {
    if (name.startsWith(token) || name.includes(` ${token}`)) {
      score += 25;
    } else if (name.includes(token) || id.includes(token)) {
      score += 15;
    } else if (formats.includes(token)) {
      score += 10;
    } else if (categoryLabel.includes(token)) {
      score += 8;
    } else if (desc.includes(token)) {
      score += 4;
    }
  }

  return score;
}

export function searchTools(
  query: string,
  tools: ToolDefinition[] = TOOLS,
): ToolDefinition[] {
  const normalized = query.trim().toLowerCase();

  if (!normalized) {
    return tools
      .filter((tool) => !isDeprecatedTool(tool))
      .sort((a, b) => {
        const tierDiff = getToolTier(a) - getToolTier(b);
        if (tierDiff !== 0) return tierDiff;
        if (tierDiff === 0 && getToolTier(a) === 0) {
          return (
            (TOP_ORDER_INDEX.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
            (TOP_ORDER_INDEX.get(b.id) ?? Number.MAX_SAFE_INTEGER)
          );
        }
        return 0;
      });
  }

  const tokens = normalized.split(/\s+/).filter(Boolean);
  const scored: Array<{ tool: ToolDefinition; tier: number; score: number; index: number }> = [];

  tools.forEach((tool, index) => {
    const score = scoreToolMatch(tool, normalized, tokens);
    if (score >= 0) {
      scored.push({
        tool,
        tier: getToolTier(tool),
        score,
        index,
      });
    }
  });

  scored.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    if (a.score !== b.score) return b.score - a.score;
    if (a.tier === 0) {
      return (
        (TOP_ORDER_INDEX.get(a.tool.id) ?? Number.MAX_SAFE_INTEGER) -
        (TOP_ORDER_INDEX.get(b.tool.id) ?? Number.MAX_SAFE_INTEGER)
      );
    }
    return a.index - b.index;
  });

  return scored.map((entry) => entry.tool);
}
