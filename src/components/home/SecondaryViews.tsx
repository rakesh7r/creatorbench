"use client";

import { ArrowRight, Clock } from "lucide-react";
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
    <div className="mx-auto w-full max-w-[920px] space-y-5 px-5 py-7 lg:px-9">
      <div className="border-b border-hairline pb-5">
        <h1 className="text-[24px] font-bold tracking-display text-ink">
          Recent Activity
        </h1>
        <p className="mt-1 text-[13px] text-ink-muted">
          Locally tracked history of tools opened in this browser.
        </p>
      </div>

      {recentTools.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-[6px] border border-hairline bg-surface py-14 text-center">
          <Clock size={18} className="mb-2 text-ink-subtle" />
          <p className="text-[13px] text-ink-muted">
            No tools launched yet. Pick any utility from the sidebar or press ⌘K.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-[6px] border border-hairline bg-surface divide-y divide-hairline">
          {recentTools.map((tool) => (
            <button
              key={tool.id}
              type="button"
              onClick={() => onSelectTool(tool.id)}
              className="group flex w-full items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-surface-hover"
            >
              <div className="flex items-center gap-3">
                <PastelBadge
                  icon={tool.icon}
                  bg={tool.badgeBg}
                  fg={tool.badgeFg}
                  size="md"
                />
                <div>
                  <div className="text-[13.5px] font-semibold text-ink">
                    {tool.name}
                  </div>
                  <div className="text-[12px] text-ink-muted">
                    {tool.shortDesc}
                  </div>
                </div>
              </div>
              <ArrowRight
                size={14}
                className="text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
              />
            </button>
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
  const globalShortcuts = [
    { keys: "⌘ K", desc: "Open Command Palette" },
    { keys: "⌘ V", desc: "Auto-route pasted screenshot or thread draft" },
    { keys: "ESC", desc: "Close active modal or command palette" },
  ];

  return (
    <div className="mx-auto w-full max-w-[920px] space-y-6 px-5 py-7 lg:px-9">
      <div className="border-b border-hairline pb-5">
        <h1 className="text-[24px] font-bold tracking-display text-ink">
          Keyboard Shortcuts
        </h1>
        <p className="mt-1 text-[13px] text-ink-muted">
          Navigate the entire workbench without touching the mouse.
        </p>
      </div>

      <div className="overflow-hidden rounded-[6px] border border-hairline bg-surface divide-y divide-hairline">
        {globalShortcuts.map((s) => (
          <div
            key={s.keys}
            className="flex items-center justify-between px-4 py-3 text-[13px]"
          >
            <span className="text-ink">{s.desc}</span>
            <kbd className="kbd-chip rounded px-2 py-0.5 text-[11px]">
              {s.keys}
            </kbd>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-[6px] border border-hairline bg-surface divide-y divide-hairline">
        {TOOLS.filter((tool) => Boolean(tool.shortcut)).map((tool) => (
          <button
            key={tool.id}
            type="button"
            onClick={() => onSelectTool(tool.id)}
            className="flex w-full items-center justify-between px-4 py-3 text-left text-[13px] transition-colors hover:bg-surface-hover"
          >
            <span className="flex items-center gap-2.5 text-ink">
              <PastelBadge
                icon={tool.icon}
                bg={tool.badgeBg}
                fg={tool.badgeFg}
                size="sm"
              />
              <span>Open {tool.name}</span>
            </span>
            {tool.shortcut ? (
              <kbd className="kbd-chip rounded px-2 py-0.5 text-[11px]">
                ⌘ {tool.shortcut}
              </kbd>
            ) : (
              <kbd className="kbd-chip rounded px-2 py-0.5 text-[11px]">
                ⌘ K
              </kbd>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
