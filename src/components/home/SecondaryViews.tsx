"use client";

import { ArrowRight, Clock, Keyboard, Star } from "lucide-react";
import { getToolById, TOOLS } from "@/data/tools";
import type { ToolId } from "@/types/workbench";
import { PastelBadge } from "@/components/ui/ToolIcon";

interface RecentViewProps {
  recentIds: ToolId[];
  onSelectTool: (id: ToolId) => void;
}

export function RecentView({ recentIds, onSelectTool }: RecentViewProps) {
  const recentTools = recentIds
    .map((id) => getToolById(id))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  return (
    <div className="mx-auto w-full max-w-[960px] space-y-6 px-5 py-8 lg:px-9">
      <div>
        <h1 className="text-[28px] font-extrabold tracking-display text-ink">
          Recent tools
        </h1>
        <p className="mt-1 text-[13.5px] text-ink-muted">
          Tools you opened in this browser. Stored locally — nothing leaves your device.
        </p>
      </div>

      {recentTools.length === 0 ? (
        <div className="card-elevated bg-diag-stripes border border-hairline bg-surface px-8 py-14 text-center">
          <Clock size={22} className="mx-auto text-ink-subtle" />
          <p className="mt-3 text-[15px] font-semibold text-ink">
            Nothing here yet
          </p>
          <p className="mt-1 text-[13px] text-ink-muted">
            Open any creator tool from the sidebar or press ⌘K to jump right in.
          </p>
        </div>
      ) : (
        <div className="card-elevated divide-y divide-hairline overflow-hidden border border-hairline bg-surface">
          {recentTools.map((tool) => (
            <button
              key={tool.id}
              type="button"
              onClick={() => onSelectTool(tool.id)}
              className="group flex w-full items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-surface-elevated"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <PastelBadge
                  icon={tool.icon}
                  bg={tool.badgeBg}
                  fg={tool.badgeFg}
                  size="md"
                />
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-semibold text-ink">
                    {tool.name}
                  </div>
                  <div className="truncate text-[12px] text-ink-muted">
                    {tool.shortDesc}
                  </div>
                </div>
              </div>
              <ArrowRight
                size={15}
                className="ml-3 shrink-0 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

interface FavoritesViewProps {
  favoriteIds: ToolId[];
  onToggleFavorite: (id: ToolId) => void;
  onSelectTool: (id: ToolId) => void;
}

export function FavoritesView({
  favoriteIds,
  onToggleFavorite,
  onSelectTool,
}: FavoritesViewProps) {
  const favoriteTools = favoriteIds
    .map((id) => getToolById(id))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  return (
    <div className="mx-auto w-full max-w-[960px] space-y-6 px-5 py-8 lg:px-9">
      <div>
        <h1 className="text-[28px] font-extrabold tracking-display text-ink">
          Favorites
        </h1>
        <p className="mt-1 text-[13.5px] text-ink-muted">
          Pin your go-to creator tools with the star icon. Stored in this browser.
        </p>
      </div>

      {favoriteTools.length === 0 ? (
        <div className="card-elevated bg-diag-stripes border border-hairline bg-surface px-8 py-14 text-center">
          <Star size={22} className="mx-auto text-ink-subtle" />
          <p className="mt-3 text-[15px] font-semibold text-ink">
            Pin your favorites
          </p>
          <p className="mt-1 text-[13px] text-ink-muted">
            Tap the star on any tool to keep it one click away here and on Home.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {favoriteTools.map((tool) => (
            <div
              key={tool.id}
              onClick={() => onSelectTool(tool.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectTool(tool.id);
                }
              }}
              className="card-elevated group flex cursor-pointer items-center justify-between gap-3 border border-hairline bg-surface p-4 text-left hover:border-hairline-strong hover:bg-surface-elevated"
            >
              <div className="flex min-w-0 items-center gap-3">
                <PastelBadge
                  icon={tool.icon}
                  bg={tool.badgeBg}
                  fg={tool.badgeFg}
                  size="md"
                />
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-bold text-ink">
                    {tool.name}
                  </div>
                  <div className="truncate text-[12px] text-ink-muted">
                    {tool.shortDesc}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleFavorite(tool.id);
                }}
                aria-label={`Remove ${tool.name} from favorites`}
                className="shrink-0 rounded-[7px] p-1.5 text-butter transition-colors hover:bg-surface-hover"
              >
                <Star size={15} fill="currentColor" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface ShortcutsViewProps {
  onSelectTool: (id: ToolId) => void;
}

export function ShortcutsView({ onSelectTool }: ShortcutsViewProps) {
  const shortcutTools = TOOLS.filter((tool) => Boolean(tool.shortcut));

  const globalShortcuts = [
    { keys: ["⌘", "K"], label: "Open Command Palette (Quick Jump)" },
    { keys: ["⌘", "V"], label: "Paste screenshot or draft on Home" },
    { keys: ["ESC"], label: "Close modal or palette" },
  ];

  return (
    <div className="mx-auto w-full max-w-[960px] space-y-6 px-5 py-8 lg:px-9">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-hairline bg-surface text-ink-muted">
          <Keyboard size={16} />
        </span>
        <div>
          <h1 className="text-[28px] font-extrabold tracking-display text-ink">
            Keyboard shortcuts
          </h1>
          <p className="text-[13.5px] text-ink-muted">
            Jump straight into any creator tool without touching the mouse.
          </p>
        </div>
      </div>

      <div className="card-elevated overflow-hidden border border-hairline bg-surface">
        <div className="border-b border-hairline px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-subtle">
          Global
        </div>
        <div className="divide-y divide-hairline">
          {globalShortcuts.map((item) => (
            <div
              key={item.label}
              className="flex items-center justify-between px-4 py-3 text-[13px]"
            >
              <span className="text-ink">{item.label}</span>
              <div className="flex items-center gap-1">
                {item.keys.map((k) => (
                  <kbd
                    key={k}
                    className="kbd-chip rounded-[5px] px-1.5 py-0.5 text-[11px]"
                  >
                    {k}
                  </kbd>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="card-elevated overflow-hidden border border-hairline bg-surface">
        <div className="border-b border-hairline px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-subtle">
          Direct tool jumps
        </div>
        <div className="divide-y divide-hairline">
          {shortcutTools.map((tool) => (
            <button
              key={tool.id}
              type="button"
              onClick={() => onSelectTool(tool.id)}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-[13px] transition-colors hover:bg-surface-elevated"
            >
              <span className="flex items-center gap-2.5">
                <PastelBadge
                  icon={tool.icon}
                  bg={tool.badgeBg}
                  fg={tool.badgeFg}
                  size="sm"
                />
                <span className="font-medium text-ink">Open {tool.name}</span>
              </span>
              <span className="flex items-center gap-1">
                <kbd className="kbd-chip rounded-[5px] px-1.5 py-0.5 text-[11px]">
                  ⌘
                </kbd>
                <kbd className="kbd-chip rounded-[5px] px-1.5 py-0.5 text-[11px]">
                  {tool.shortcut}
                </kbd>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
