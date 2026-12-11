"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronRight,
  GitBranch,
  Globe,
  Menu,
  Moon,
  PanelLeftOpen,
  Settings,
  Star,
  Sun,
} from "lucide-react";
import { LOCALES, type LocaleStrings } from "@/data/locales";
import { getCategoryMeta } from "@/data/category-meta";
import {
  getToolById,
  getToolsForCategory,
  TOOL_CATEGORIES,
} from "@/data/tools";
import {
  parseCategorySection,
  toCategorySection,
  type LocaleCode,
  type NavSection,
  type ThemeMode,
  type ToolId,
} from "@/types/workbench";
import { BuyMeACoffeeButton } from "@/components/support/BuyMeACoffee";
import { PastelBadge, ToolIcon } from "@/components/ui/ToolIcon";

interface TopBarProps {
  appName: string;
  activeSection: NavSection;
  onNavigateHome: () => void;
  onSelectSection: (section: NavSection) => void;
  onOpenCommand: () => void;
  locale: LocaleCode;
  onChangeLocale: (locale: LocaleCode) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  onOpenMobileSidebar: () => void;
  desktopSidebarCollapsed: boolean;
  onExpandDesktopSidebar: () => void;
  isFavoriteActiveTool: boolean;
  onToggleFavoriteTool: (toolId: ToolId) => void;
  strings: LocaleStrings;
}

export function TopBar({
  appName,
  activeSection,
  onNavigateHome,
  onSelectSection,
  onOpenCommand,
  locale,
  onChangeLocale,
  theme,
  onToggleTheme,
  onOpenSettings,
  onOpenMobileSidebar,
  desktopSidebarCollapsed,
  onExpandDesktopSidebar,
  isFavoriteActiveTool,
  onToggleFavoriteTool,
  strings,
}: TopBarProps) {
  const [relatedOpen, setRelatedOpen] = useState(false);
  const relatedRef = useRef<HTMLDivElement>(null);

  const activeTool = getToolById(activeSection);
  const activeCategoryHubId = parseCategorySection(activeSection);
  const activeCategoryObj = activeTool
    ? TOOL_CATEGORIES.find((c) => c.id === activeTool.category) ?? null
    : activeCategoryHubId
      ? TOOL_CATEGORIES.find((c) => c.id === activeCategoryHubId) ?? null
      : null;

  const activeCategoryMeta = activeCategoryObj
    ? getCategoryMeta(activeCategoryObj.id)
    : null;

  const relatedTools = useMemo(() => {
    if (!activeTool) return [];
    return getToolsForCategory(activeTool.category)
      .filter((t) => t.id !== activeTool.id)
      .slice(0, 6);
  }, [activeTool]);

  useEffect(() => {
    if (!relatedOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (relatedRef.current && !relatedRef.current.contains(e.target as Node)) {
        setRelatedOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setRelatedOpen(false);
    };
    window.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [relatedOpen]);

  const sectionLabel =
    activeSection === "overview"
      ? strings.navOverview
      : activeSection === "recent"
        ? strings.navRecent
        : activeSection === "favorites"
          ? strings.navFavorites
          : activeSection === "shortcuts"
            ? strings.navShortcuts
            : activeTool?.name ?? activeCategoryObj?.label ?? strings.navOverview;

  const localeKeys = Object.keys(LOCALES) as LocaleCode[];

  return (
    <header className="sticky top-0 z-30 flex h-13 shrink-0 items-center justify-between border-b border-hairline bg-canvas/95 px-4 backdrop-blur-sm lg:px-6">
      {/* Left: Mobile menu / Desktop expand + Context Header */}
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          aria-label="Open navigation"
          className="rounded-[7px] border border-hairline p-1.5 text-ink-muted hover:bg-surface-hover hover:text-ink lg:hidden"
        >
          <Menu size={14} />
        </button>

        {desktopSidebarCollapsed && (
          <button
            type="button"
            onClick={onExpandDesktopSidebar}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="hidden rounded-[7px] border border-hairline p-1.5 text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink lg:inline-flex"
          >
            <PanelLeftOpen size={14} />
          </button>
        )}

        {activeTool && activeCategoryObj && activeCategoryMeta ? (
          <div className="flex min-w-0 items-center gap-3">
            <span
              style={{
                backgroundColor: activeCategoryMeta.pastelBg,
                color: activeCategoryMeta.pastelFg,
              }}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px]"
            >
              <ToolIcon name={activeTool.icon} size={16} />
            </span>

            <div className="min-w-0 leading-tight">
              <button
                type="button"
                onClick={() =>
                  onSelectSection(toCategorySection(activeCategoryObj.id))
                }
                className="block truncate text-[11px] font-medium text-ink-muted transition-colors hover:text-ink"
              >
                {activeCategoryObj.label}
              </button>
              <div className="truncate text-[14px] font-bold tracking-display text-ink">
                {activeTool.name}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onToggleFavoriteTool(activeTool.id)}
              aria-label={
                isFavoriteActiveTool
                  ? "Remove from favorites"
                  : "Pin to favorites"
              }
              title={
                isFavoriteActiveTool
                  ? "Remove from favorites"
                  : "Pin to favorites"
              }
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] border transition-colors ${
                isFavoriteActiveTool
                  ? "border-butter/50 bg-butter/15 text-butter"
                  : "border-transparent text-ink-muted hover:border-hairline hover:bg-surface-hover hover:text-ink"
              }`}
            >
              <Star
                size={14}
                fill={isFavoriteActiveTool ? "currentColor" : "none"}
              />
            </button>

            {relatedTools.length > 0 && (
              <div ref={relatedRef} className="relative hidden sm:block">
                <button
                  type="button"
                  onClick={() => setRelatedOpen((prev) => !prev)}
                  aria-expanded={relatedOpen}
                  className="inline-flex items-center gap-1.5 rounded-[7px] px-2 py-1 text-[12px] font-medium text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
                >
                  <GitBranch size={13} />
                  <span>Related</span>
                </button>

                {relatedOpen && (
                  <div className="card-elevated absolute left-0 top-full z-40 mt-2 w-64 border border-hairline bg-surface p-1.5">
                    <div className="px-2.5 py-1.5 text-[10px] font-medium uppercase tracking-wider text-ink-subtle">
                      More in {activeCategoryObj.label}
                    </div>
                    <div className="space-y-0.5">
                      {relatedTools.map((tool) => (
                        <button
                          key={tool.id}
                          type="button"
                          onClick={() => {
                            setRelatedOpen(false);
                            onSelectSection(tool.id);
                          }}
                          className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-1.5 text-left text-[12.5px] text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
                        >
                          <PastelBadge
                            icon={tool.icon}
                            bg={tool.badgeBg}
                            fg={tool.badgeFg}
                            size="sm"
                          />
                          <span className="truncate font-medium">
                            {tool.name}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : activeCategoryObj && activeCategoryMeta ? (
          <nav
            aria-label="Category breadcrumb"
            className="flex min-w-0 items-center gap-2.5 text-[12.5px]"
          >
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center gap-1.5 font-medium text-ink-muted transition-colors hover:text-ink"
            >
              <ArrowLeft size={13} />
              <span>{strings.navOverview}</span>
            </button>
            <span className="text-hairline-strong">|</span>
            <span className="font-mono text-[11px] text-ink-subtle">
              {activeCategoryMeta.index} / {TOOL_CATEGORIES.length}
            </span>
            <span className="text-ink-subtle">·</span>
            <span className="truncate font-semibold text-ink">
              {activeCategoryObj.label}
            </span>
          </nav>
        ) : (
          <>
            <nav
              aria-label="Breadcrumb"
              className="flex min-w-0 items-center gap-1.5 text-[12.5px]"
            >
              <button
                type="button"
                onClick={onNavigateHome}
                className="font-medium text-ink-muted transition-colors hover:text-ink"
              >
                {appName}
              </button>
              <ChevronRight size={12} className="shrink-0 text-ink-subtle" />
              <span className="truncate font-semibold text-ink">
                {sectionLabel}
              </span>
            </nav>

            <button
              type="button"
              onClick={onOpenCommand}
              className="ml-2 hidden items-center gap-1.5 rounded-[8px] border border-hairline bg-surface px-2.5 py-1 text-[11.5px] text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink md:inline-flex"
            >
              <span>Search</span>
              <kbd className="kbd-chip rounded-[4px] px-1.5 py-0.5 text-[10px] leading-none">
                ⌘K
              </kbd>
            </button>
          </>
        )}
      </div>

      {/* Right: Language selector, Local pill, BuyMeACoffee, Theme toggle, Settings */}
      <div className="flex items-center gap-2">
        {!activeTool && (
          <div className="relative flex items-center rounded-[8px] border border-hairline bg-surface px-2 py-1 text-[11px] text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink">
            <Globe size={12} className="mr-1.5 shrink-0 text-ink-subtle" />
            <select
              aria-label="Select language"
              value={locale}
              onChange={(e) => onChangeLocale(e.target.value as LocaleCode)}
              className="cursor-pointer appearance-none bg-transparent pr-1 font-mono text-[11px] text-ink outline-none"
            >
              {localeKeys.map((code) => (
                <option
                  key={code}
                  value={code}
                  className="bg-surface text-ink"
                >
                  {LOCALES[code].label}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Sage-green Local status pill */}
        <div className="hidden items-center gap-1.5 rounded-[8px] border border-sage-border bg-sage-bg px-2.5 py-1 text-[11.5px] font-semibold text-sage sm:inline-flex">
          <span className="h-1.5 w-1.5 rounded-full bg-sage" />
          <span>{activeTool ? "Local" : strings.statusPill}</span>
        </div>

        {!activeTool && <BuyMeACoffeeButton variant="topbar" />}

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={
            theme === "dark" ? "Switch to light theme" : "Switch to dark theme"
          }
          title={theme === "dark" ? "Warm Light" : "Warm Dark"}
          className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-hairline bg-surface text-ink-muted transition-colors hover:border-hairline-strong hover:bg-surface-hover hover:text-ink"
        >
          {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open settings"
          title="Settings"
          className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-hairline bg-surface text-ink-muted transition-colors hover:border-hairline-strong hover:bg-surface-hover hover:text-ink"
        >
          <Settings size={14} />
        </button>
      </div>
    </header>
  );
}
