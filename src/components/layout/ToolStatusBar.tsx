"use client";

import type { ToolDefinition } from "@/types/workbench";
import { XContactLink } from "@/components/support/XContactLink";

interface ToolStatusBarProps {
  tool: ToolDefinition;
}

export function ToolStatusBar({ tool }: ToolStatusBarProps) {
  return (
    <footer className="flex h-8 shrink-0 items-center justify-between border-t border-hairline bg-canvas px-4 text-[11px] text-ink-subtle lg:px-6">
      <span className="flex min-w-0 items-center gap-2 truncate">
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-sage" />
        <span className="truncate">{tool.shortDesc}</span>
      </span>
      <div className="ml-4 flex shrink-0 items-center gap-2.5 text-[10.5px]">
        <span className="hidden font-mono sm:inline">
          Runs in this browser · nothing uploaded
        </span>
        <span className="hidden text-hairline-strong sm:inline">·</span>
        <XContactLink variant="inline" label="Queries or complaints?" />
      </div>
    </footer>
  );
}
