"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, LayoutGrid, Moon, Search, Sun } from "lucide-react";
import { isDeprecatedTool, TOOLS, TOP_TOOL_ID_SET } from "@/data/tools";
import { searchTools } from "@/lib/tool-search";
import type { NavSection, ThemeMode } from "@/types/workbench";
import { PastelBadge } from "@/components/ui/ToolIcon";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onSelectSection: (section: NavSection) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

interface PaletteItem {
  id: string;
  label: string;
  hint: string;
  shortcut?: string;
  tag?: "top" | "deprecated";
  badge?: { icon: (typeof TOOLS)[number]["icon"]; bg: string; fg: string };
  systemIcon?: React.ReactNode;
  action: () => void;
}

export function CommandPalette(props: CommandPaletteProps) {
  if (!props.open) return null;
  return (
    <CommandPaletteDialog
      onClose={props.onClose}
      onSelectSection={props.onSelectSection}
      theme={props.theme}
      onToggleTheme={props.onToggleTheme}
    />
  );
}

function CommandPaletteDialog({
  onClose,
  onSelectSection,
  theme,
  onToggleTheme,
}: Omit<CommandPaletteProps, "open">) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleClose = () => {
    setQuery("");
    setSelectedIndex(0);
    onClose();
  };

  const items = useMemo<PaletteItem[]>(() => {
    const matchedTools = searchTools(query);
    const toolItems: PaletteItem[] = matchedTools.map((tool) => ({
      id: tool.id,
      label: tool.name,
      hint: tool.shortDesc,
      shortcut: tool.shortcut ? `⌘${tool.shortcut}` : undefined,
      tag: isDeprecatedTool(tool)
        ? "deprecated"
        : TOP_TOOL_ID_SET.has(tool.id)
          ? "top"
          : undefined,
      badge: { icon: tool.icon, bg: tool.badgeBg, fg: tool.badgeFg },
      action: () => {
        onSelectSection(tool.id);
        setQuery("");
        setSelectedIndex(0);
        onClose();
      },
    }));

    const utilityItems: PaletteItem[] = [
      {
        id: "overview",
        label: "Workbench Home",
        hint: "Return to the 2-column overview and dropzone",
        systemIcon: <LayoutGrid size={14} className="text-ink-muted" />,
        action: () => {
          onSelectSection("overview");
          setQuery("");
          setSelectedIndex(0);
          onClose();
        },
      },
      {
        id: "toggle-theme",
        label:
          theme === "dark"
            ? "Switch to Warm Light Theme"
            : "Switch to Warm Dark Theme",
        hint: "Toggle the Neo-Swiss canvas polarity",
        systemIcon:
          theme === "dark" ? (
            <Sun size={14} className="text-ink-muted" />
          ) : (
            <Moon size={14} className="text-ink-muted" />
          ),
        action: () => {
          onToggleTheme();
          setQuery("");
          setSelectedIndex(0);
          onClose();
        },
      },
    ];

    const q = query.trim().toLowerCase();
    const filteredUtilities = q
      ? utilityItems.filter(
          (item) =>
            item.label.toLowerCase().includes(q) ||
            item.hint.toLowerCase().includes(q),
        )
      : utilityItems;

    return [...toolItems, ...filteredUtilities];
  }, [query, theme, onSelectSection, onClose, onToggleTheme]);

  useEffect(() => {
    const id = setTimeout(() => inputRef.current?.focus(), 10);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setQuery("");
        setSelectedIndex(0);
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          items.length ? (prev + 1) % items.length : 0
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          items.length ? (prev - 1 + items.length) % items.length : 0
        );
      } else if (e.key === "Enter" && items[selectedIndex]) {
        e.preventDefault();
        items[selectedIndex].action();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [items, selectedIndex, onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 px-4 pt-[14vh]">
      <div className="fixed inset-0" onClick={handleClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="relative z-10 w-full max-w-[540px] overflow-hidden rounded-[6px] border border-hairline-strong bg-surface"
      >
        <div className="flex items-center gap-2.5 border-b border-hairline px-3.5 py-3">
          <Search size={15} className="shrink-0 text-ink-muted" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Jump to a local tool or command..."
            className="w-full bg-transparent text-[14px] text-ink placeholder:text-ink-subtle outline-none"
          />
          <kbd className="kbd-chip rounded px-1.5 py-0.5 text-[10px]">ESC</kbd>
        </div>

        <div className="max-h-[340px] overflow-y-auto p-1.5">
          {items.length === 0 ? (
            <div className="px-3 py-8 text-center text-[13px] text-ink-muted">
              No local utilities match &ldquo;{query}&rdquo;.
            </div>
          ) : (
            items.map((item, idx) => {
              const active = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={item.action}
                  className={`flex w-full items-center justify-between rounded-[4px] px-2.5 py-2 text-left transition-colors ${
                    active ? "bg-surface-active text-ink" : "text-ink-muted"
                  } ${item.tag === "deprecated" ? "opacity-70" : ""}`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {item.badge ? (
                      <PastelBadge
                        icon={item.badge.icon}
                        bg={item.badge.bg}
                        fg={item.badge.fg}
                        size="sm"
                      />
                    ) : (
                      <span className="flex h-5 w-5 items-center justify-center rounded-[5px] border border-hairline bg-canvas">
                        {item.systemIcon}
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[13px] font-medium text-ink">
                          {item.label}
                        </span>
                        {item.tag === "top" && (
                          <span className="shrink-0 rounded-[3px] border border-butter/40 bg-butter/15 px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-ink">
                            Top
                          </span>
                        )}
                        {item.tag === "deprecated" && (
                          <span className="shrink-0 rounded-[3px] border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[9.5px] text-ink-subtle">
                            Deprecated
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[11px] text-ink-muted">
                        {item.hint}
                      </div>
                    </div>
                  </div>
                  <div className="ml-3 flex shrink-0 items-center gap-2">
                    {item.shortcut && (
                      <kbd className="kbd-chip rounded px-1.5 py-0.5 text-[10px]">
                        {item.shortcut}
                      </kbd>
                    )}
                    {active && <ArrowRight size={13} className="text-butter" />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-hairline bg-canvas px-3.5 py-2 text-[11px] text-ink-subtle">
          <span>All commands execute 100% locally in-memory</span>
          <span className="font-mono">↑↓ navigate · ↵ open</span>
        </div>
      </div>
    </div>
  );
}
