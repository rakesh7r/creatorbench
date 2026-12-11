"use client";

import { ArrowRight, ChevronRight } from "lucide-react";
import { getCategoryMeta } from "@/data/category-meta";
import {
  toCategorySection,
  type NavSection,
  type ToolCategory,
  type ToolDefinition,
  type ToolId,
} from "@/types/workbench";
import { ToolIcon } from "@/components/ui/ToolIcon";

const SIDEBAR_PREVIEW_LIMIT = 3;

interface SidebarCategoryGroupProps {
  category: ToolCategory;
  tools: ToolDefinition[];
  isExpanded: boolean;
  activeSection: NavSection;
  muted?: boolean;
  onToggle: (categoryId: ToolCategory["id"]) => void;
  onSelectTool: (toolId: ToolId) => void;
  onSelectCategory: (categoryId: ToolCategory["id"]) => void;
}

export function SidebarCategoryGroup({
  category,
  tools,
  isExpanded,
  activeSection,
  muted = false,
  onToggle,
  onSelectTool,
  onSelectCategory,
}: SidebarCategoryGroupProps) {
  const panelId = `sidebar-category-${category.id}`;
  const meta = getCategoryMeta(category.id);
  const categorySection = toCategorySection(category.id);
  const isCategoryHubActive = activeSection === categorySection;
  const activeTool = tools.find((tool) => tool.id === activeSection) ?? null;
  const isHeaderHighlighted = isExpanded || isCategoryHubActive;

  // Show up to 3 tools; if the active tool is further down, swap it into slot 3 so it stays visible.
  const previewTools = (() => {
    const slice = tools.slice(0, SIDEBAR_PREVIEW_LIMIT);
    if (activeTool && !slice.some((t) => t.id === activeTool.id)) {
      return [...slice.slice(0, SIDEBAR_PREVIEW_LIMIT - 1), activeTool];
    }
    return slice;
  })();

  return (
    <div className={muted ? "opacity-75" : undefined}>
      <button
        type="button"
        onClick={() => onToggle(category.id)}
        aria-expanded={isExpanded}
        aria-controls={panelId}
        style={
          isHeaderHighlighted
            ? { backgroundColor: meta.pastelBg, color: meta.pastelFg }
            : undefined
        }
        className={`group flex w-full items-center justify-between rounded-[8px] px-2 py-1.5 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-butter/60 ${
          isHeaderHighlighted
            ? "font-semibold"
            : "text-ink-muted hover:bg-surface-hover hover:text-ink"
        }`}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span
            style={
              isHeaderHighlighted
                ? { backgroundColor: "rgba(17, 15, 14, 0.14)", color: meta.pastelFg }
                : { backgroundColor: meta.pastelBg, color: meta.pastelFg }
            }
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px]"
          >
            <ToolIcon name={meta.icon} size={12} />
          </span>
          <span className="truncate text-[13px]">{category.label}</span>
          {activeTool && !isExpanded && (
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-butter"
              aria-hidden="true"
            />
          )}
        </span>

        <span className="ml-2 flex shrink-0 items-center gap-1.5">
          <span
            className={`tabular-nums font-mono text-[11px] ${
              isHeaderHighlighted
                ? "opacity-80"
                : "text-ink-subtle group-hover:text-ink-muted"
            }`}
          >
            {tools.length}
          </span>
          <ChevronRight
            size={12}
            strokeWidth={2}
            className={`transition-transform duration-150 ${
              isExpanded ? "rotate-90" : ""
            } ${isHeaderHighlighted ? "opacity-80" : "text-ink-subtle"}`}
          />
        </span>
      </button>

      <div
        id={panelId}
        className={`grid transition-[grid-template-rows,opacity] duration-150 ease-out ${
          isExpanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <div className="overflow-hidden">
          <div className="mt-1 ml-3 space-y-0.5 border-l border-hairline pl-2.5">
            {previewTools.map((tool) => {
              const isActive = activeSection === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  tabIndex={isExpanded ? 0 : -1}
                  onClick={() => onSelectTool(tool.id)}
                  className={`flex w-full items-center justify-between rounded-[7px] px-2.5 py-1.5 text-left text-[12.5px] transition-colors ${
                    isActive
                      ? "bg-pill-bg font-semibold text-pill-ink"
                      : "text-ink-muted hover:bg-surface-hover hover:text-ink"
                  }`}
                >
                  <span className="truncate">{tool.name}</span>
                </button>
              );
            })}

            <button
              type="button"
              tabIndex={isExpanded ? 0 : -1}
              onClick={() => onSelectCategory(category.id)}
              className={`group flex w-full items-center gap-1 rounded-[7px] px-2.5 py-1.5 text-left text-[12px] font-medium transition-colors ${
                isCategoryHubActive
                  ? "bg-surface-active text-ink"
                  : "text-ink-subtle hover:bg-surface-hover hover:text-ink"
              }`}
            >
              <span>All {tools.length}</span>
              <ArrowRight
                size={11}
                className="transition-transform duration-150 group-hover:translate-x-0.5"
              />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
