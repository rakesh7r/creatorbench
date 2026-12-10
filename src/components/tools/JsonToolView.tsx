"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Minimize2, Sparkles, Trash2 } from "lucide-react";
import { formatJsonString } from "@/lib/dev-tools";
import { formatBytes } from "@/lib/image-processor";
import type { IncomingPayload } from "@/types/workbench";

const DEFAULT_SAMPLE = `{
  "app": "LocalKit",
  "mode": "browser-only",
  "uploads": 0,
  "features": ["image-optimizer", "json-workbench", "jwt-inspector"]
}`;

interface JsonToolViewProps {
  incomingPayload: IncomingPayload | null;
  onRunComplete: () => void;
}

export function JsonToolView({
  incomingPayload,
  onRunComplete,
}: JsonToolViewProps) {
  const [input, setInput] = useState(DEFAULT_SAMPLE);
  const [indent, setIndent] = useState<number | "minify">(2);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (incomingPayload?.kind === "text" && incomingPayload.text) {
      setInput(incomingPayload.text);
      onRunComplete();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingPayload]);

  const result = useMemo(
    () => formatJsonString(input, indent),
    [input, indent]
  );

  const handleCopy = async () => {
    if (!result.ok || !result.output) return;
    await navigator.clipboard.writeText(result.output);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="mx-auto w-full max-w-[1120px] space-y-5 px-5 py-7 lg:px-9">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">
            JSON Workbench
          </h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            Validate, format, and minify JSON locally. Safe for API secrets and
            production payloads.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIndent(2)}
            className={`inline-flex items-center gap-1.5 rounded-[7px] border px-3 py-1.5 text-[12px] font-medium transition-colors ${
              indent === 2
                ? "border-butter bg-butter text-butter-ink"
                : "border-hairline bg-surface text-ink-muted hover:text-ink"
            }`}
          >
            <Sparkles size={12} />
            <span>2 spaces</span>
          </button>
          <button
            type="button"
            onClick={() => setIndent(4)}
            className={`rounded-[7px] border px-3 py-1.5 text-[12px] font-medium transition-colors ${
              indent === 4
                ? "border-butter bg-butter text-butter-ink"
                : "border-hairline bg-surface text-ink-muted hover:text-ink"
            }`}
          >
            4 spaces
          </button>
          <button
            type="button"
            onClick={() => setIndent("minify")}
            className={`inline-flex items-center gap-1.5 rounded-[7px] border px-3 py-1.5 text-[12px] font-medium transition-colors ${
              indent === "minify"
                ? "border-butter bg-butter text-butter-ink"
                : "border-hairline bg-surface text-ink-muted hover:text-ink"
            }`}
          >
            <Minimize2 size={12} />
            <span>Minify</span>
          </button>
          <button
            type="button"
            onClick={() => setInput("")}
            className="inline-flex items-center gap-1 rounded-[7px] border border-hairline bg-surface px-2.5 py-1.5 text-[12px] text-ink-muted hover:text-ink"
          >
            <Trash2 size={12} />
            <span>Clear</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Raw Input */}
        <div className="flex flex-col overflow-hidden rounded-[10px] border border-hairline bg-surface">
          <div className="flex items-center justify-between border-b border-hairline px-3.5 py-2 text-[11px] text-ink-muted">
            <span className="font-mono">INPUT</span>
            <span className="tabular-nums font-mono">
              {input.length} chars
            </span>
          </div>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            spellCheck={false}
            placeholder="Paste raw JSON here..."
            className="h-[380px] w-full resize-none bg-canvas p-4 font-mono text-[12.5px] leading-[1.6] text-ink outline-none"
          />
        </div>

        {/* Formatted Output */}
        <div className="flex flex-col overflow-hidden rounded-[10px] border border-hairline bg-surface">
          <div className="flex items-center justify-between border-b border-hairline px-3.5 py-2 text-[11px]">
            <div className="flex items-center gap-2">
              <span className="font-mono text-ink-muted">OUTPUT</span>
              {result.ok ? (
                <span className="rounded-full border border-sage-border bg-sage-bg px-2 py-0.5 font-mono text-[10px] text-sage">
                  Valid · {result.keyCount ?? 0} keys ·{" "}
                  {formatBytes(result.byteSize ?? 0)}
                </span>
              ) : (
                <span className="rounded-full border border-red-400/30 bg-red-500/10 px-2 py-0.5 font-mono text-[10px] text-red-300">
                  Syntax Error
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={!result.ok || !result.output}
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded border border-hairline bg-canvas px-2 py-0.5 font-mono text-[11px] text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink disabled:opacity-40"
            >
              {copied ? <Check size={11} className="text-sage" /> : <Copy size={11} />}
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>
          </div>

          {result.ok ? (
            <pre className="h-[380px] overflow-auto bg-canvas p-4 font-mono text-[12.5px] leading-[1.6] text-ink">
              {result.output || (
                <span className="text-ink-subtle">Formatted output appears here...</span>
              )}
            </pre>
          ) : (
            <div className="h-[380px] bg-canvas p-4 font-mono text-[12.5px] text-red-300">
              {result.error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
