"use client";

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
import { TOOL_CATEGORIES, TOOLS } from "@/data/tools";
import type { LocaleStrings } from "@/data/locales";
import type { NavSection, ToolId } from "@/types/workbench";
import { PastelBadge } from "@/components/ui/ToolIcon";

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
      count: TOOLS.length,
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
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {TOOL_CATEGORIES.map((category) => {
          const items = TOOLS.filter((t) => t.category === category.id);
          return (
            <div key={category.id}>
              <div className="mb-1.5 flex items-center justify-between px-2">
                <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                  {category.label}
                </span>
                <span className="tabular-nums font-mono text-[10px] text-ink-subtle">
                  {items.length}
                </span>
              </div>
              <div className="space-y-0.5">
                {items.map((tool) => {
                  const isActive = activeSection === tool.id;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => handleSelect(tool.id)}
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
          );
        })}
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
