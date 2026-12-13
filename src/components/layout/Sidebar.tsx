"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  Clock,
  Command,
  Home,
  Keyboard,
  PanelLeftClose,
  Plus,
  Search,
  Star,
  X,
} from "lucide-react";
import {
  ACTIVE_TOOLS,
  getToolById,
  getToolsForCategory,
  TOOL_CATEGORIES,
} from "@/data/tools";
import type { LocaleStrings } from "@/data/locales";
import {
  parseCategorySection,
  type NavSection,
  type ToolCategoryId,
  type ToolDefinition,
} from "@/types/workbench";
import { sectionToHref } from "@/lib/routes";
import {
  expandSidebarCategory,
  getExpandedCategoriesServerSnapshot,
  getExpandedCategoriesSnapshot,
  subscribeExpandedCategories,
  toggleSidebarCategory,
} from "@/lib/sidebar-categories";
import { SidebarCategoryGroup } from "@/components/layout/SidebarCategoryGroup";
import { BuyMeACoffeeButton } from "@/components/support/BuyMeACoffee";
import { XContactLink } from "@/components/support/XContactLink";
import { AppLogo } from "@/components/ui/AppLogo";

interface SidebarProps {
  appName: string;
  activeSection: NavSection;
  onOpenCommand: () => void;
  recentCount: number;
  favoriteCount: number;
  strings: LocaleStrings;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  desktopCollapsed: boolean;
  onToggleDesktopCollapse: () => void;
}

export function Sidebar({
  appName,
  activeSection,
  onOpenCommand,
  recentCount,
  favoriteCount,
  strings,
  mobileOpen,
  onCloseMobile,
  desktopCollapsed,
  onToggleDesktopCollapse,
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
      return;
    }
    const categoryId = parseCategorySection(activeSection);
    if (categoryId) {
      expandSidebarCategory(categoryId);
    }
  }, [activeSection]);

  const primaryNav: Array<{
    id: NavSection;
    label: string;
    icon: React.ReactNode;
    count?: number;
  }> = [
    {
      id: "overview",
      label: strings.navOverview,
      icon: <Home size={14} strokeWidth={1.9} />,
    },
    {
      id: "recent",
      label: strings.navRecent,
      icon: <Clock size={14} strokeWidth={1.9} />,
      count: recentCount,
    },
    {
      id: "favorites",
      label: strings.navFavorites,
      icon: <Star size={14} strokeWidth={1.9} />,
      count: favoriteCount,
    },
    {
      id: "shortcuts",
      label: strings.navShortcuts,
      icon: <Keyboard size={14} strokeWidth={1.9} />,
      count: ACTIVE_TOOLS.length,
    },
  ];

  const content = (
    <aside className="flex h-full w-[248px] shrink-0 flex-col border-r border-hairline bg-canvas select-none">
      {/* Brand header */}
      <div className="flex h-12 items-center justify-between border-b border-hairline px-3.5">
        <Link
          href="/home"
          onClick={onCloseMobile}
          className="group flex items-center gap-2.5 text-left transition-opacity hover:opacity-90"
        >
          <AppLogo
            size={24}
            className="transition-transform duration-150 group-hover:scale-[1.04]"
          />
          <span className="text-[14px] font-bold tracking-display text-ink">
            {appName}
          </span>
        </Link>

        <button
          type="button"
          onClick={onToggleDesktopCollapse}
          aria-label="Collapse sidebar"
          title="Collapse sidebar"
          className="hidden rounded-[6px] p-1 text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink lg:inline-flex"
        >
          <PanelLeftClose size={15} />
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close sidebar"
          className="rounded-[6px] p-1 text-ink-muted hover:bg-surface-hover hover:text-ink lg:hidden"
        >
          <X size={15} />
        </button>
      </div>

      {/* ⌘K Search Input Trigger */}
      <div className="px-3 pt-3 pb-2">
        <button
          type="button"
          onClick={onOpenCommand}
          className="flex w-full items-center justify-between rounded-[9px] border border-hairline bg-surface px-3 py-2 text-[12.5px] text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink"
        >
          <span className="flex items-center gap-2 truncate">
            <Search size={13} strokeWidth={1.9} className="shrink-0" />
            <span className="truncate">{strings.searchPlaceholder}</span>
          </span>
          <kbd className="kbd-chip shrink-0 rounded-[4px] px-1.5 py-0.5 text-[10px] leading-none">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Primary Navigation */}
      <nav aria-label="Primary" className="space-y-0.5 px-3 pb-3">
        {primaryNav.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <Link
              key={item.id}
              href={sectionToHref(item.id)}
              onClick={onCloseMobile}
              className={`flex w-full items-center justify-between rounded-[9px] px-2.5 py-2 text-[13px] font-medium transition-colors ${
                isActive
                  ? "bg-pill-bg font-semibold text-pill-ink"
                  : "text-ink-muted hover:bg-surface-hover hover:text-ink"
              }`}
            >
              <span className="flex items-center gap-2.5">
                {item.icon}
                <span>{item.label}</span>
              </span>
              {typeof item.count === "number" && item.count > 0 && (
                <span
                  className={`tabular-nums font-mono text-[11px] ${
                    isActive ? "text-pill-ink/70" : "text-ink-subtle"
                  }`}
                >
                  {item.count}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="mx-3 border-t border-hairline" />

      {/* Scrollable Categorized Tools */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
        <div className="px-2 pb-1 text-[11px] font-medium text-ink-subtle">
          Tools
        </div>
        {TOOL_CATEGORIES.map((category) => (
          <div key={category.id}>
            {category.id === "deprecated" && (
              <div className="my-2.5 border-t border-hairline" />
            )}
            <SidebarCategoryGroup
              category={category}
              tools={toolsByCategory.get(category.id) ?? []}
              isExpanded={expandedCategories[category.id]}
              activeSection={activeSection}
              muted={category.id === "deprecated"}
              onToggle={toggleSidebarCategory}
              onNavigate={onCloseMobile}
            />
          </div>
        ))}
      </div>

      {/* Pinned CTA + Minimal Footer */}
      <div className="border-t border-hairline p-3 space-y-2.5">
        <Link
          href="/home"
          onClick={onCloseMobile}
          className="flex w-full items-center justify-center gap-1.5 rounded-[9px] bg-butter px-3 py-2 text-[13px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover active:scale-[0.99]"
        >
          <Plus size={14} strokeWidth={2.2} />
          <span>{strings.sidebarCta}</span>
        </Link>

        <BuyMeACoffeeButton variant="sidebar" />
        <XContactLink variant="sidebar" />

        <div className="flex items-center justify-between px-1 text-[11px] text-ink-subtle">
          <Link
            href="/shortcuts"
            onClick={onCloseMobile}
            className="flex items-center gap-1 transition-colors hover:text-ink"
          >
            <Command size={11} />
            <span>Shortcuts</span>
          </Link>
          <span className="text-hairline-strong">·</span>
          <span className="font-mono text-[10px]">MIT · Offline</span>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      {!desktopCollapsed && (
        <div className="hidden lg:block lg:h-screen lg:sticky lg:top-0">
          {content}
        </div>
      )}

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
