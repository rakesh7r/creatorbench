"use client";

import {
  ChevronRight,
  Globe,
  Menu,
  Moon,
  Settings,
  Sun,
} from "lucide-react";
import { LOCALES, type LocaleStrings } from "@/data/locales";
import { getToolById, TOOL_CATEGORIES } from "@/data/tools";
import type { LocaleCode, NavSection, ThemeMode } from "@/types/workbench";
import { BuyMeACoffeeButton } from "@/components/support/BuyMeACoffee";

interface TopBarProps {
  appName: string;
  activeSection: NavSection;
  onNavigateHome: () => void;
  onOpenCommand: () => void;
  locale: LocaleCode;
  onChangeLocale: (locale: LocaleCode) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  onOpenMobileSidebar: () => void;
  strings: LocaleStrings;
}

export function TopBar({
  appName,
  activeSection,
  onNavigateHome,
  onOpenCommand,
  locale,
  onChangeLocale,
  theme,
  onToggleTheme,
  onOpenSettings,
  onOpenMobileSidebar,
  strings,
}: TopBarProps) {
  const activeTool = getToolById(activeSection);
  const activeCategory = activeTool
    ? TOOL_CATEGORIES.find((c) => c.id === activeTool.category)?.label
    : null;

  const sectionLabel =
    activeSection === "overview"
      ? strings.navOverview
      : activeSection === "recent"
        ? strings.navRecent
        : activeSection === "shortcuts"
          ? strings.navShortcuts
          : activeTool?.name ?? strings.navOverview;

  const localeKeys = Object.keys(LOCALES) as LocaleCode[];

  return (
    <header className="sticky top-0 z-30 flex h-12 shrink-0 items-center justify-between border-b border-hairline bg-canvas px-4 lg:px-6">
      {/* Left: Mobile menu + Breadcrumb + ⌘K hint */}
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          aria-label="Open navigation"
          className="rounded-[4px] border border-hairline p-1.5 text-ink-muted hover:bg-surface-hover hover:text-ink lg:hidden"
        >
          <Menu size={14} />
        </button>

        <nav
          aria-label="Breadcrumb"
          className="flex min-w-0 items-center gap-1.5 text-[12px]"
        >
          <button
            type="button"
            onClick={onNavigateHome}
            className="font-medium text-ink-muted transition-colors hover:text-ink"
          >
            {appName}
          </button>
          {activeCategory && (
            <>
              <ChevronRight size={12} className="shrink-0 text-ink-subtle" />
              <span className="hidden truncate text-ink-muted sm:inline">
                {activeCategory}
              </span>
            </>
          )}
          <ChevronRight size={12} className="shrink-0 text-ink-subtle" />
          <span className="truncate font-medium text-ink">{sectionLabel}</span>
        </nav>

        <button
          type="button"
          onClick={onOpenCommand}
          className="ml-2 hidden items-center gap-1.5 rounded-[4px] border border-hairline bg-surface px-2 py-1 text-[11px] text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink md:inline-flex"
        >
          <span>Quick jump</span>
          <kbd className="kbd-chip rounded px-1 py-0.5 text-[10px] leading-none">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Right: Language selector, Sage-green status pill, Theme toggle, Settings */}
      <div className="flex items-center gap-2">
        {/* Language selector */}
        <div className="relative flex items-center rounded-[4px] border border-hairline bg-surface px-2 py-1 text-[11px] text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink">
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

        {/* Sage-green status pill with dot */}
        <div className="hidden items-center gap-1.5 rounded-[4px] border border-sage-border bg-sage-bg px-2.5 py-1 text-[11px] font-medium text-sage sm:inline-flex">
          <span className="h-1.5 w-1.5 rounded-full bg-sage" />
          <span>{strings.statusPill}</span>
        </div>

        {/* Buy Me a Coffee support button */}
        <BuyMeACoffeeButton variant="topbar" />

        {/* Theme toggle */}
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={
            theme === "dark" ? "Switch to light theme" : "Switch to dark theme"
          }
          title={theme === "dark" ? "Warm Light" : "Warm Dark"}
          className="flex h-7 w-7 items-center justify-center rounded-[4px] border border-hairline bg-surface text-ink-muted transition-colors hover:border-hairline-strong hover:bg-surface-hover hover:text-ink"
        >
          {theme === "dark" ? <Sun size={13} /> : <Moon size={13} />}
        </button>

        {/* Settings icon */}
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open settings"
          title="Settings"
          className="flex h-7 w-7 items-center justify-center rounded-[4px] border border-hairline bg-surface text-ink-muted transition-colors hover:border-hairline-strong hover:bg-surface-hover hover:text-ink"
        >
          <Settings size={13} />
        </button>
      </div>
    </header>
  );
}
