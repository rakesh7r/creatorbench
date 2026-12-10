"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import { computeLineDiff } from "@/lib/dev-tools";
import type { IncomingPayload } from "@/types/workbench";

const LEFT_SAMPLE = `NEXT_PUBLIC_APP_NAME=LocalKit
NEXT_PUBLIC_DEFAULT_LOCALE=en
NEXT_PUBLIC_ENABLE_ANALYTICS=false
CACHE_MODE=memory`;

const RIGHT_SAMPLE = `NEXT_PUBLIC_APP_NAME=LocalKit
NEXT_PUBLIC_DEFAULT_LOCALE=de
NEXT_PUBLIC_ENABLE_ANALYTICS=false
CACHE_MODE=indexeddb
OFFLINE_PWA=true`;

interface DiffToolViewProps {
  incomingPayload: IncomingPayload | null;
}

export function DiffToolView({ incomingPayload }: DiffToolViewProps) {
  const [left, setLeft] = useState(LEFT_SAMPLE);
  const [right, setRight] = useState(RIGHT_SAMPLE);

  useEffect(() => {
    if (incomingPayload?.kind === "text" && incomingPayload.text) {
      setRight(incomingPayload.text);
    }
  }, [incomingPayload]);

  const diff = useMemo(() => computeLineDiff(left, right), [left, right]);

  const addedCount = diff.filter((d) => d.type === "added").length;
  const removedCount = diff.filter((d) => d.type === "removed").length;

  return (
    <div className="mx-auto w-full max-w-[1120px] space-y-5 px-5 py-7 lg:px-9">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">
            Line Diff Studio
          </h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            Compare environment files, JSON configs, or code snippets offline
            with instant line-by-line highlights.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="tabular-nums rounded-full border border-sage-border bg-sage-bg px-2.5 py-0.5 font-mono text-[11px] text-sage">
            +{addedCount} added
          </span>
          <span className="tabular-nums rounded-full border border-red-400/30 bg-red-500/10 px-2.5 py-0.5 font-mono text-[11px] text-red-300">
            -{removedCount} removed
          </span>
          <button
            type="button"
            onClick={() => {
              setLeft(right);
              setRight(left);
            }}
            className="inline-flex items-center gap-1.5 rounded-[7px] border border-hairline bg-surface px-3 py-1.5 text-[12px] text-ink-muted hover:border-hairline-strong hover:text-ink"
          >
            <ArrowLeftRight size={12} />
            <span>Swap</span>
          </button>
        </div>
      </div>

      {/* Inputs */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="overflow-hidden rounded-[10px] border border-hairline bg-surface">
          <div className="border-b border-hairline px-3.5 py-2 font-mono text-[11px] text-ink-muted">
            ORIGINAL
          </div>
          <textarea
            value={left}
            onChange={(e) => setLeft(e.target.value)}
            spellCheck={false}
            className="h-44 w-full resize-none bg-canvas p-3.5 font-mono text-[12px] leading-[1.6] text-ink outline-none"
          />
        </div>

        <div className="overflow-hidden rounded-[10px] border border-hairline bg-surface">
          <div className="border-b border-hairline px-3.5 py-2 font-mono text-[11px] text-ink-muted">
            MODIFIED
          </div>
          <textarea
            value={right}
            onChange={(e) => setRight(e.target.value)}
            spellCheck={false}
            className="h-44 w-full resize-none bg-canvas p-3.5 font-mono text-[12px] leading-[1.6] text-ink outline-none"
          />
        </div>
      </div>

      {/* Unified Diff Output */}
      <div className="overflow-hidden rounded-[10px] border border-hairline bg-surface">
        <div className="border-b border-hairline px-3.5 py-2 font-mono text-[11px] text-ink-muted">
          UNIFIED DIFF
        </div>
        <div className="divide-y divide-hairline/40 bg-canvas font-mono text-[12px]">
          {diff.map((line, idx) => {
            const rowStyle =
              line.type === "added"
                ? "bg-[#A8D5BA]/10 text-sage"
                : line.type === "removed"
                  ? "bg-red-500/10 text-red-300"
                  : "text-ink-muted";
            const prefix =
              line.type === "added"
                ? "+"
                : line.type === "removed"
                  ? "-"
                  : " ";

            return (
              <div key={idx} className={`flex items-start px-3 py-1 ${rowStyle}`}>
                <span className="w-8 shrink-0 select-none text-right pr-2 tabular-nums text-[11px] opacity-50">
                  {line.leftNum ?? ""}
                </span>
                <span className="w-8 shrink-0 select-none text-right pr-3 tabular-nums text-[11px] opacity-50">
                  {line.rightNum ?? ""}
                </span>
                <span className="w-4 shrink-0 select-none font-bold">
                  {prefix}
                </span>
                <span className="whitespace-pre-wrap break-all">
                  {line.content || " "}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
