"use client";

import type { ToolDefinition } from "@/types/workbench";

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
      <span className="ml-4 hidden shrink-0 font-mono text-[10.5px] sm:inline">
        Runs in this browser · nothing uploaded
      </span>
    </footer>
  );
}
