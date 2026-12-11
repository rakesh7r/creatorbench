"use client";

import type { IncomingPayload } from "@/types/workbench";

export interface AiVoiceoverStudioToolViewProps {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}

export function AiVoiceoverStudioToolView({
  incomingPayload,
  onRunComplete,
}: AiVoiceoverStudioToolViewProps) {
  void incomingPayload;
  void onRunComplete;

  return (
    <div className="px-9 py-12 font-mono text-[12px] text-ink-muted">
      AI Voiceover &amp; Local TTS Studio
    </div>
  );
}

export default AiVoiceoverStudioToolView;
