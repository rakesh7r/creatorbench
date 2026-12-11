"use client";

import type { IncomingPayload } from "@/types/workbench";

export interface PdfEditorStudioToolViewProps {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}

export function PdfEditorStudioToolView({
  incomingPayload,
  onRunComplete,
}: PdfEditorStudioToolViewProps) {
  void incomingPayload;
  void onRunComplete;

  return (
    <div className="px-9 py-12 font-mono text-[12px] text-ink-muted">
      PDF Editor, Sign &amp; True-Redact Studio
    </div>
  );
}

export default PdfEditorStudioToolView;
