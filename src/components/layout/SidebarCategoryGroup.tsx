"use client";

import { ChevronRight } from "lucide-react";
import type { NavSection, ToolCategory, ToolDefinition, ToolId } from "@/types/workbench";
import { PastelBadge } from "@/components/ui/ToolIcon";

interface SidebarCategoryGroupProps {
  category: ToolCategory;
  tools: ToolDefinition[];
  isExpanded: boolean;
  activeSection: NavSection;
  toolCounts: Record<ToolId, number>;
  muted?: boolean;
  onToggle: (categoryId: ToolCategory["id"]) => void;
  onSelectTool: (toolId: ToolId) => void;
}

export function SidebarCategoryGroup({
  category,
  tools,
  isExpanded,
  activeSection,
  toolCounts,
  muted = false,
  onToggle,
  onSelectTool,
}: SidebarCategoryGroupProps) {
  const panelId = `sidebar-category-${category.id}`;
  const hasActiveTool = tools.some((tool) => tool.id === activeSection);

  return (
    <div className={muted ? "opacity-75" : undefined}>
      <button
        type="button"
        onClick={() => onToggle(category.id)}
        aria-expanded={isExpanded}
        aria-controls={panelId}
        className={`group flex w-full items-center justify-between rounded-[5px] px-2 py-1.5 text-left transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-butter/60 ${
          hasActiveTool && !isExpanded ? "text-ink" : "text-ink-subtle hover:text-ink"
        }`}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <ChevronRight
            size={12}
            strokeWidth={2}
            className={`shrink-0 transition-transform duration-150 ${
              isExpanded ? "rotate-90 text-ink-muted" : "text-ink-subtle group-hover:text-ink-muted"
            }`}
          />
          <span className="truncate text-[11px] font-medium uppercase tracking-[0.06em]">
            {category.label}
          </span>
          {hasActiveTool && !isExpanded && (
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-butter"
              aria-hidden="true"
            />
          )}
        </span>
        <span className="ml-2 shrink-0 tabular-nums font-mono text-[10px] text-ink-subtle group-hover:text-ink-muted">
          {tools.length}
        </span>
      </button>

      <div
        id={panelId}
        className={`grid transition-[grid-template-rows,opacity] duration-150 ease-out ${
          isExpanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <div className="overflow-hidden">
          <div className="mt-1 space-y-0.5 pl-1">
            {tools.map((tool) => {
              const isActive = activeSection === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  tabIndex={isExpanded ? 0 : -1}
                  onClick={() => onSelectTool(tool.id)}
                  className={`group flex w-full items-center justify-between rounded-[5px] px-2 py-1.5 text-left text-[13px] transition-colors ${
                    isActive
                      ? "bg-surface-active text-ink font-medium"
                      : "text-ink-muted hover:bg-surface-hover hover:text-ink"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <PastelBadge
                      icon={tool.icon}
                      bg={tool.badgeBg}
                      fg={tool.badgeFg}
                      size="sm"
                    />
                    <span className="truncate">{tool.name}</span>
                  </span>
                  <span className="ml-2 shrink-0 tabular-nums font-mono text-[11px] text-ink-subtle group-hover:text-ink-muted">
                    {toolCounts[tool.id] ?? tool.runsCount}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
