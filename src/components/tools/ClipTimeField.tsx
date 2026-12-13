"use client";

import { useState } from "react";

/** Commit once on blur so typing a decimal never scrubs through partial values. */
export function ClipTimeField({ label, seconds, onCommit }: {
  label: string;
  seconds: number;
  onCommit: (seconds: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
      {label}
      <input type="number" min={0} step="0.001" aria-label={label + " in seconds"}
        className="w-24 min-w-0 rounded-md border border-hairline-strong bg-canvas px-2 py-1.5 font-mono text-ink"
        value={draft ?? Number(seconds.toFixed(3))}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") setDraft(null);
        }}
        onBlur={(event) => {
          const value = event.currentTarget.valueAsNumber;
          if (draft !== null && Number.isFinite(value)) onCommit(Math.max(0, value));
          setDraft(null);
        }} />
      s
    </label>
  );
}
