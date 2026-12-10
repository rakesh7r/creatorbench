"use client";

import { useMemo, useState } from "react";
import { Check, Clock, Copy, Mic } from "lucide-react";
import {
  analyzeCopyMetrics,
  splitIntoThread,
  type NumberingStyle,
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
  const [draft, setDraft] = useState(() =>
    incomingPayload?.kind === "text" && incomingPayload.text
      ? incomingPayload.text
      : DEFAULT_DRAFT
  );
  const [platform, setPlatform] = useState<SocialPlatform>("x");
  const [numberingStyle, setNumberingStyle] = useState<NumberingStyle>("slash");
  const [customLimit, setCustomLimit] = useState<number>(0);
  const [ctaFooter, setCtaFooter] = useState("");
  const [wpm, setWpm] = useState(145);
  const [copiedIdx, setCopiedIdx] = useState<number | "all" | null>(null);

  const chunks = useMemo(
    () =>
      splitIntoThread(draft, platform, numberingStyle, {
        customLimit: customLimit >= 80 ? customLimit : undefined,
        ctaFooter,
      }),
    [draft, platform, numberingStyle, customLimit, ctaFooter]
  );

  const metrics = useMemo(() => analyzeCopyMetrics(draft, wpm), [draft, wpm]);

  const handleCopyChunk = async (idx: number, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    onRunComplete();
    setTimeout(() => setCopiedIdx(null), 1500);
  };

  const handleCopyAll = async () => {
    if (chunks.length === 0) return;
    const joined = chunks.map((c) => c.text).join("\n\n---\n\n");
    await navigator.clipboard.writeText(joined);
    setCopiedIdx("all");
    onRunComplete();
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
            Split drafts with custom character limits, numbering styles, auto-CTA
            footers, and custom WPM speaking-time estimates.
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
              onClick={() => {
                setPlatform(p.id);
                setCustomLimit(0);
              }}
              className={`rounded-[4px] border px-3 py-1.5 font-mono text-[11.5px] transition-colors ${
                platform === p.id && customLimit === 0
                  ? "border-butter bg-butter font-semibold text-butter-ink"
                  : "border-hairline bg-surface text-ink-muted hover:text-ink"
              }`}
            >
              {p.label}
            </button>
          ))}

          <button
            type="button"
            onClick={handleCopyAll}
            disabled={chunks.length === 0}
            className="inline-flex items-center gap-1.5 rounded-[4px] border border-hairline bg-surface px-3 py-1.5 font-mono text-[11.5px] text-ink hover:border-butter disabled:opacity-40"
          >
            {copiedIdx === "all" ? (
              <Check size={12} className="text-sage" />
            ) : (
              <Copy size={12} />
            )}
            <span>{copiedIdx === "all" ? "Copied All" : "Copy All"}</span>
          </button>
        </div>
      </div>

      {/* Customization Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-[6px] border border-hairline bg-surface p-3.5 md:grid-cols-12">
        <div className="md:col-span-4 space-y-1">
          <span className="text-[10.5px] uppercase tracking-[0.06em] text-ink-subtle">
            Numbering Style
          </span>
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                { id: "slash", label: "1/N" },
                { id: "dot", label: "1." },
                { id: "thread", label: "🧵" },
                { id: "none", label: "Off" },
              ] as const
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setNumberingStyle(st.id)}
                className={`rounded-[4px] border py-1 font-mono text-[11px] ${
                  numberingStyle === st.id
                    ? "border-butter bg-butter font-semibold text-butter-ink"
                    : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        <div className="md:col-span-2 space-y-1">
          <label className="block text-[10.5px] uppercase tracking-[0.06em] text-ink-subtle">
            Custom Limit
          </label>
          <input
            type="number"
            min={0}
            max={4000}
            step={20}
            value={customLimit}
            onChange={(e) => setCustomLimit(Number(e.target.value) || 0)}
            placeholder="Auto"
            className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1 font-mono text-[12px] text-ink outline-none focus:border-butter"
          />
        </div>

        <div className="md:col-span-2 space-y-1">
          <label className="block text-[10.5px] uppercase tracking-[0.06em] text-ink-subtle">
            Voice WPM
          </label>
          <input
            type="number"
            min={70}
            max={240}
            step={5}
            value={wpm}
            onChange={(e) => setWpm(Number(e.target.value) || 145)}
            className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1 font-mono text-[12px] text-ink outline-none focus:border-butter"
          />
        </div>

        <div className="md:col-span-4 space-y-1">
          <label className="block text-[10.5px] uppercase tracking-[0.06em] text-ink-subtle">
            Auto-CTA Footer (Final Post)
          </label>
          <input
            type="text"
            value={ctaFooter}
            onChange={(e) => setCtaFooter(e.target.value)}
            placeholder="Follow @handle for weekly creator systems →"
            className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1 text-[12px] text-ink outline-none focus:border-butter"
          />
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
            <span>Voiceover ({wpm} wpm)</span>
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
