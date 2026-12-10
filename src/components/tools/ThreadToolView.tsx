"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Clock, Copy, Mic } from "lucide-react";
import {
  analyzeCopyMetrics,
  splitIntoThread,
  type SocialPlatform,
} from "@/lib/thread-tools";
import type { IncomingPayload } from "@/types/workbench";

const DEFAULT_DRAFT = `Most creators waste 45 minutes a day bouncing between ad-heavy web tools just to crop a thumbnail, frame a screenshot, or format a thread.

Here is the local-first workflow I switched to this year:

1. Frame screenshots directly in Canvas — zero watermarks, instant 16:9 PNG export.

2. Resize one master graphic into YouTube, Reels, and OG cards in 10 seconds.

3. Keep unreleased drafts and raw assets 100% offline in your browser tab.

Try pasting your next script or thread right here — everything stays on your device.`;

interface ThreadToolViewProps {
  incomingPayload: IncomingPayload | null;
  onRunComplete: () => void;
}

export function ThreadToolView({
  incomingPayload,
  onRunComplete,
}: ThreadToolViewProps) {
  const [draft, setDraft] = useState(DEFAULT_DRAFT);
  const [platform, setPlatform] = useState<SocialPlatform>("x");
  const [addNumbering, setAddNumbering] = useState(true);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  useEffect(() => {
    if (incomingPayload?.kind === "text" && incomingPayload.text) {
      setDraft(incomingPayload.text);
      onRunComplete();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingPayload]);

  const chunks = useMemo(
    () => splitIntoThread(draft, platform, addNumbering),
    [draft, platform, addNumbering]
  );

  const metrics = useMemo(() => analyzeCopyMetrics(draft), [draft]);

  const handleCopyChunk = async (idx: number, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1500);
  };

  return (
    <div className="mx-auto w-full max-w-[1160px] space-y-5 px-5 py-7 lg:px-9">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">
            Thread &amp; Hook Splitter
          </h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            Split long-form ideas into X or Threads posts, check LinkedIn
            &ldquo;see more&rdquo; hooks, and time your voiceover script.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "x", label: "X (280)" },
              { id: "threads", label: "Threads (500)" },
              { id: "linkedin", label: "LinkedIn" },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPlatform(p.id)}
              className={`rounded-[4px] border px-3 py-1.5 font-mono text-[11.5px] transition-colors ${
                platform === p.id
                  ? "border-butter bg-butter font-semibold text-butter-ink"
                  : "border-hairline bg-surface text-ink-muted hover:text-ink"
              }`}
            >
              {p.label}
            </button>
          ))}

          <label className="ml-1 inline-flex cursor-pointer items-center gap-1.5 rounded-[4px] border border-hairline bg-surface px-2.5 py-1.5 text-[11.5px] text-ink-muted">
            <input
              type="checkbox"
              checked={addNumbering}
              onChange={(e) => setAddNumbering(e.target.checked)}
              className="h-3.5 w-3.5"
            />
            <span>1/N</span>
          </label>
        </div>
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-[5px] border border-hairline bg-surface px-3.5 py-2.5">
          <div className="text-[10.5px] uppercase tracking-[0.06em] text-ink-subtle">
            Words / Chars
          </div>
          <div className="mt-0.5 tabular-nums font-mono text-[14px] font-semibold text-ink">
            {metrics.words} / {metrics.chars}
          </div>
        </div>
        <div className="rounded-[5px] border border-hairline bg-surface px-3.5 py-2.5">
          <div className="text-[10.5px] uppercase tracking-[0.06em] text-ink-subtle">
            Thread Posts
          </div>
          <div className="mt-0.5 tabular-nums font-mono text-[14px] font-semibold text-butter">
            {chunks.length}
          </div>
        </div>
        <div className="rounded-[5px] border border-hairline bg-surface px-3.5 py-2.5">
          <div className="flex items-center gap-1 text-[10.5px] uppercase tracking-[0.06em] text-ink-subtle">
            <Clock size={11} />
            <span>Read Time</span>
          </div>
          <div className="mt-0.5 tabular-nums font-mono text-[14px] font-semibold text-ink">
            ~{metrics.readSeconds}s
          </div>
        </div>
        <div className="rounded-[5px] border border-hairline bg-surface px-3.5 py-2.5">
          <div className="flex items-center gap-1 text-[10.5px] uppercase tracking-[0.06em] text-ink-subtle">
            <Mic size={11} />
            <span>Voiceover Pace</span>
          </div>
          <div className="mt-0.5 tabular-nums font-mono text-[14px] font-semibold text-sage">
            ~{metrics.speakSeconds}s
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Draft Editor + LinkedIn Hook Fold */}
        <div className="space-y-4 lg:col-span-6">
          <div className="overflow-hidden rounded-[6px] border border-hairline bg-surface">
            <div className="flex items-center justify-between border-b border-hairline px-3.5 py-2 font-mono text-[11px] text-ink-muted">
              <span>DRAFT (blank line or --- starts a new post)</span>
              <button
                type="button"
                onClick={() => setDraft("")}
                className="hover:text-ink"
              >
                Clear
              </button>
            </div>
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Write or paste your thread, script, or LinkedIn post..."
              className="h-[340px] w-full resize-none bg-canvas p-4 text-[13.5px] leading-[1.65] text-ink outline-none"
            />
          </div>

          <div className="rounded-[6px] border border-hairline bg-surface p-4">
            <div className="mb-1.5 flex items-center justify-between text-[11px]">
              <span className="font-mono uppercase tracking-[0.05em] text-ink-subtle">
                Above-the-fold Hook Preview (210 chars)
              </span>
              <span className="font-mono text-sage">
                {metrics.exceedsLinkedInFold ? "Fold triggered" : "Fits above fold"}
              </span>
            </div>
            <p className="text-[12.5px] leading-[1.55] text-ink-muted whitespace-pre-line">
              {metrics.hookPreview || "Your opening hook preview appears here."}
            </p>
          </div>
        </div>

        {/* Split Posts */}
        <div className="space-y-3 lg:col-span-6">
          {chunks.length === 0 ? (
            <div className="rounded-[6px] border border-hairline bg-surface p-8 text-center text-[13px] text-ink-muted">
              Start typing on the left to generate ready-to-post chunks.
            </div>
          ) : (
            chunks.map((chunk) => (
              <div
                key={chunk.index}
                className="overflow-hidden rounded-[6px] border border-hairline bg-surface"
              >
                <div className="flex items-center justify-between border-b border-hairline px-3.5 py-2 text-[11px]">
                  <span className="font-mono font-semibold text-ink">
                    Post {chunk.index} of {chunk.total}
                  </span>
                  <div className="flex items-center gap-2.5">
                    <span className="tabular-nums font-mono text-ink-muted">
                      {chunk.charCount}/{chunk.limit}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyChunk(chunk.index, chunk.text)}
                      className="inline-flex items-center gap-1 rounded-[3px] border border-hairline bg-canvas px-2 py-0.5 font-mono text-[10.5px] text-ink-muted hover:border-hairline-strong hover:text-ink"
                    >
                      {copiedIdx === chunk.index ? (
                        <Check size={11} className="text-sage" />
                      ) : (
                        <Copy size={11} />
                      )}
                      <span>{copiedIdx === chunk.index ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                </div>
                <div className="whitespace-pre-wrap bg-canvas p-3.5 text-[13px] leading-[1.55] text-ink">
                  {chunk.text}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
