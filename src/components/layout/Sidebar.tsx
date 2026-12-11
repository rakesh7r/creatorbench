"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import {
  Clock,
  Command,
  Keyboard,
  LayoutGrid,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import {
  ACTIVE_TOOLS,
  getToolById,
  getToolsForCategory,
  TOOL_CATEGORIES,
} from "@/data/tools";
import type { LocaleStrings } from "@/data/locales";
import type { NavSection, ToolCategoryId, ToolDefinition, ToolId } from "@/types/workbench";
import {
  expandSidebarCategory,
  getExpandedCategoriesServerSnapshot,
  getExpandedCategoriesSnapshot,
  subscribeExpandedCategories,
  toggleSidebarCategory,
} from "@/lib/sidebar-categories";
import { SidebarCategoryGroup } from "@/components/layout/SidebarCategoryGroup";
import { BuyMeACoffeeButton } from "@/components/support/BuyMeACoffee";

interface SidebarProps {
  appName: string;
  activeSection: NavSection;
  onSelect: (section: NavSection) => void;
  onOpenCommand: () => void;
  onQuickDrop: () => void;
  toolCounts: Record<ToolId, number>;
  recentCount: number;
  strings: LocaleStrings;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  appName,
  activeSection,
  onSelect,
  onOpenCommand,
  onQuickDrop,
  toolCounts,
  recentCount,
  strings,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const expandedCategories = useSyncExternalStore(
    subscribeExpandedCategories,
    getExpandedCategoriesSnapshot,
    getExpandedCategoriesServerSnapshot
  );

  const toolsByCategory = useMemo(() => {
    const grouped = new Map<ToolCategoryId, ToolDefinition[]>();
    for (const category of TOOL_CATEGORIES) {
      grouped.set(category.id, getToolsForCategory(category.id));
    }
    return grouped;
  }, []);

  useEffect(() => {
    const activeTool = getToolById(activeSection);
    if (activeTool) {
      expandSidebarCategory(activeTool.category);
    }
  }, [activeSection]);

  const handleSelect = (section: NavSection) => {
    onSelect(section);
    onCloseMobile();
  };

  const primaryNav: Array<{
    id: NavSection;
    label: string;
    icon: React.ReactNode;
    count?: number;
  }> = [
    {
      id: "overview",
      label: strings.navOverview,
      icon: <LayoutGrid size={14} strokeWidth={1.8} />,
    },
    {
      id: "recent",
      label: strings.navRecent,
      icon: <Clock size={14} strokeWidth={1.8} />,
      count: recentCount,
    },
    {
      id: "shortcuts",
      label: strings.navShortcuts,
      icon: <Keyboard size={14} strokeWidth={1.8} />,
      count: ACTIVE_TOOLS.length,
    },
  ];

  const content = (
    <aside className="flex h-full w-[240px] shrink-0 flex-col border-r border-hairline bg-canvas select-none">
      {/* Brand header */}
      <div className="flex h-12 items-center justify-between border-b border-hairline px-3.5">
        <button
          type="button"
          onClick={() => handleSelect("overview")}
          className="flex items-center gap-2 text-left transition-opacity hover:opacity-85"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-[4px] bg-butter text-butter-ink">
            <Sparkles size={13} strokeWidth={2.2} />
          </span>
          <span className="text-[14px] font-semibold tracking-display text-ink">
            {appName}
          </span>
          <span className="rounded border border-hairline px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
            v1.0
          </span>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close sidebar"
          className="rounded p-1 text-ink-muted hover:bg-surface-hover hover:text-ink lg:hidden"
        >
          <X size={15} />
        </button>
      </div>

      {/* ⌘K Search Input Trigger */}
      <div className="px-3 pt-3 pb-2">
        <button
          type="button"
          onClick={onOpenCommand}
          className="flex w-full items-center justify-between rounded-[5px] border border-hairline bg-surface px-2.5 py-1.5 text-[12px] text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink"
        >
          <span className="flex items-center gap-2">
            <Search size={13} strokeWidth={1.8} />
            <span>{strings.searchPlaceholder}</span>
          </span>
          <kbd className="kbd-chip rounded px-1.5 py-0.5 text-[10px] leading-none">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Primary Navigation */}
      <nav aria-label="Primary" className="space-y-0.5 px-3 pb-3">
        {primaryNav.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`flex w-full items-center justify-between rounded-[5px] px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
                isActive
                  ? "bg-pill-bg text-pill-ink"
                  : "text-ink-muted hover:bg-surface-hover hover:text-ink"
              }`}
            >
              <span className="flex items-center gap-2">
                {item.icon}
                <span>{item.label}</span>
              </span>
              {typeof item.count === "number" && (
                <span
                  className={`tabular-nums text-[11px] ${
                    isActive ? "text-pill-ink/70" : "text-ink-subtle"
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="mx-3 border-t border-hairline" />

      {/* Scrollable Categorized Tools */}
      <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-1">
        {TOOL_CATEGORIES.map((category) => (
          <div key={category.id}>
            {category.id === "deprecated" && (
              <div className="my-2 border-t border-hairline" />
            )}
            <SidebarCategoryGroup
              category={category}
              tools={toolsByCategory.get(category.id) ?? []}
              isExpanded={expandedCategories[category.id]}
              activeSection={activeSection}
              toolCounts={toolCounts}
              muted={category.id === "deprecated"}
              onToggle={toggleSidebarCategory}
              onSelectTool={handleSelect}
            />
          </div>
        ))}
      </div>

      {/* Pinned Warm-Yellow CTA + Minimal Footer */}
      <div className="border-t border-hairline p-3 space-y-2.5">
        <button
          type="button"
          onClick={() => {
            onQuickDrop();
            onCloseMobile();
          }}
          className="flex w-full items-center justify-center gap-1.5 rounded-[5px] bg-butter px-3 py-2 text-[13px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover active:scale-[0.99]"
        >
          <Plus size={14} strokeWidth={2.2} />
          <span>{strings.sidebarCta}</span>
        </button>

        <BuyMeACoffeeButton variant="sidebar" />

        <div className="flex items-center justify-between px-1 text-[11px] text-ink-subtle">
          <button
            type="button"
            onClick={() => handleSelect("shortcuts")}
            className="flex items-center gap-1 transition-colors hover:text-ink"
          >
            <Command size={11} />
            <span>Shortcuts</span>
          </button>
          <span className="text-hairline-strong">·</span>
          <span className="font-mono text-[10px]">MIT · Offline</span>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <div className="hidden lg:block lg:h-screen lg:sticky lg:top-0">
        {content}
      </div>

      {/* Mobile slide-over */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
