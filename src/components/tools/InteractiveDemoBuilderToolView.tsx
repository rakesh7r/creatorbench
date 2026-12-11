"use client";

import type { IncomingPayload } from "@/types/workbench";

export interface InteractiveDemoBuilderToolViewProps {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}

export function InteractiveDemoBuilderToolView({
  incomingPayload,
  onRunComplete,
}: InteractiveDemoBuilderToolViewProps) {
  void incomingPayload;
  void onRunComplete;

  return (
    <div className="px-9 py-12 font-mono text-[12px] text-ink-muted">
      Interactive Product Demo Builder
    </div>
  );
}

export default InteractiveDemoBuilderToolView;
