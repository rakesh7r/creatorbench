"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { Check, Copy, Star, Trash2 } from "lucide-react";
import type { IncomingPayload } from "@/types/workbench";
import {
  clearHistory,
  deleteHistoryEntry,
  formatAge,
  getStudioServerSnapshot,
  getStudioSnapshot,
  highlightHeadline,
  normalizeHeadline,
  placeInArena,
  PLATFORM_META,
  PLATFORM_ORDER,
  rankVariants,
  rememberHeadline,
  scoreHeadline,
  subscribeStudio,
  updateStudio,
  updateVariant,
  type HeadlinePlatform,
  type HeadlineScore,
  type VariantRanking,
  type WordClass,
} from "@/lib/headline-scorer";

const field =
  "w-full min-w-0 rounded-[4px] border border-hairline bg-canvas px-3 py-2 text-[13px] text-ink outline-none placeholder:text-ink-muted focus-visible:border-butter focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter";

const quietButton =
  "inline-flex min-h-8 items-center justify-center gap-1.5 rounded-[4px] border border-hairline bg-surface px-3 py-1.5 text-[12px] text-ink transition-colors hover:border-hairline-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter disabled:opacity-40";

const primaryButton =
  "inline-flex min-h-8 items-center justify-center gap-1.5 rounded-[4px] border border-butter bg-butter px-3 py-1.5 text-[12px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter disabled:opacity-40";

const CHIP: Record<WordClass, string> = {
  power: "rounded-[3px] bg-butter px-1 text-butter-ink",
  emotional: "rounded-[3px] bg-[#e7b7a4] px-1 text-[#3a1612]",
  curiosity: "rounded-[3px] bg-[#c9d7b4] px-1 text-[#1c2914]",
  uncommon: "rounded-[3px] bg-[#c5d0e2] px-1 text-[#152033]",
  weak: "rounded-[3px] px-1 text-ink-muted line-through decoration-[#b5524a]",
};

const LEGEND: { id: WordClass; label: string }[] = [
  { id: "power", label: "Power" },
  { id: "emotional", label: "Emotional" },
  { id: "curiosity", label: "Curiosity" },
  { id: "uncommon", label: "Uncommon" },
  { id: "weak", label: "Weak" },
];

function tone(score: number): string {
  if (score >= 80) return "var(--status-sage)";
  if (score >= 60) return "var(--accent-butter)";
  return "#b5524a";
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  if (parts.length === 0) return "SD";
  return parts.map((part) => part.charAt(0).toUpperCase()).join("");
}

function ScoreRing({ score }: { score: number }) {
  const radius = 46;
  const circ = 2 * Math.PI * radius;
  const dash = (Math.max(0, Math.min(100, score)) / 100) * circ;
  return (
    <div className="relative h-[116px] w-[116px] shrink-0" role="img" aria-label={`Score ${score} out of 100`}>
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <circle cx="60" cy="60" r={radius} fill="none" stroke="var(--border-hairline)" strokeWidth="8" />
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke={tone(score)}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circ - dash}`}
          className="transition-[stroke-dasharray] duration-200 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-[28px] font-semibold tabular-nums tracking-display text-ink">{score}</span>
        <span className="font-mono text-[10px] text-ink-muted">/ 100</span>
      </div>
    </div>
  );
}

function Meter({ label, score, detail }: { label: string; score: number; detail: string }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[12.5px] text-ink">{label}</span>
        <span className="font-mono text-[12px] tabular-nums text-ink-muted">{score}</span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-canvas">
        <div
          className="h-full rounded-full transition-[width] duration-200 ease-out"
          style={{ width: `${score}%`, background: tone(score) }}
        />
      </div>
      <p className="mt-1 text-[11.5px] leading-4 text-ink-muted">{detail}</p>
    </div>
  );
}

function HighlightedLine({ text }: { text: string }) {
  const tokens = highlightHeadline(text);
  if (!text) {
    return <p className="text-[14px] text-ink-muted">The highlight appears as you type.</p>;
  }
  return (
    <p className="text-[15px] leading-7 text-ink">
      {tokens.map((token, index) =>
        token.cls === "gap" || token.cls === "plain" ? (
          <span key={`${token.text}-${index}`}>{token.text}</span>
        ) : (
          <span key={`${token.text}-${index}`} className={CHIP[token.cls]}>
            {token.text}
          </span>
        ),
      )}
    </p>
  );
}

function FitChip({ label, used, limit }: { label: string; used: number; limit: number }) {
  const over = used > limit;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-[4px] border px-2 py-1 font-mono text-[11px] tabular-nums ${
        over
          ? "border-[#b5524a]/40 bg-[#b5524a]/10 text-[#b5524a]"
          : "border-sage-border bg-sage-bg text-sage"
      }`}
    >
      {label} {used}/{limit}
    </span>
  );
}

function YoutubePreview({ title, channel }: { title: string; channel: string }) {
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {[
        { label: "Desktop", limit: 60, width: "max-w-[560px]" },
        { label: "Mobile", limit: 48, width: "max-w-[300px]" },
      ].map((frame) => {
        const visible = title.slice(0, frame.limit);
        const hidden = title.slice(frame.limit);
        return (
          <div key={frame.label} className={`${frame.width} rounded-[6px] border border-hairline bg-[#0f0f0f] p-3`}>
            <p className="font-mono text-[10px] tracking-[0.04em] text-[#b6aea6]">{frame.label} · {frame.limit} characters</p>
            <p className="mt-2 text-[15px] leading-6 break-words text-white">
              <span>{visible || "Title preview"}</span>
              {hidden ? <span className="text-white/35 line-through">{hidden}</span> : null}
            </p>
            <p className="mt-2 text-[12px] text-[#b6aea6]">{channel || "Channel"} · 12K views · 2 days ago</p>
          </div>
        );
      })}
    </div>
  );
}

function InboxPreview({
  sender,
  subject,
  preheader,
}: {
  sender: string;
  subject: string;
  preheader: string;
}) {
  const from = sender || "Sender";
  const line = subject || "Subject line";
  const preview = preheader || "Preheader shows after the subject";
  return (
    <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
      <div className="min-w-0 max-w-[640px] flex-1 overflow-hidden rounded-[6px] border border-[#dadce0] bg-white text-[#202124]">
        <div className="border-b border-[#eee] px-3 py-1.5 text-[11px] text-[#5f6368]">Desktop inbox</div>
        <div className="flex items-center gap-3 px-3 py-2.5">
          <span className="h-3.5 w-3.5 shrink-0 rounded-[2px] border border-[#dadce0]" />
          <Star size={14} className="shrink-0 text-[#f4b400]" fill="currentColor" aria-hidden="true" />
          <span className="w-[128px] shrink-0 truncate text-[13px] font-semibold">{from}</span>
          <span className="min-w-0 flex-1 truncate text-[13px]">
            <span className="font-semibold">{line}</span>
            <span className="text-[#5f6368]"> — {preview}</span>
          </span>
          <span className="shrink-0 text-[11px] text-[#5f6368]">10:24 AM</span>
        </div>
      </div>
      <div className="w-[320px] max-w-full shrink-0 rounded-[24px] border border-hairline-strong bg-white p-3 text-[#202124]">
        <p className="mb-2 text-center text-[10px] text-[#5f6368]">Phone inbox</p>
        <div className="rounded-[12px] bg-[#f6f8fc] px-3 py-2">
          <div className="flex items-baseline justify-between gap-3">
            <span className="truncate text-[13px] font-semibold">{from}</span>
            <span className="shrink-0 text-[10px] text-[#5f6368]">10:24 AM</span>
          </div>
          <p className="truncate text-[13px]">{line}</p>
          <p className="truncate text-[12px] text-[#5f6368]">{preview}</p>
        </div>
      </div>
    </div>
  );
}

function SerpPreview({
  title,
  url,
  snippet,
  sender,
  pixelWidth,
}: {
  title: string;
  url: string;
  snippet: string;
  sender: string;
  pixelWidth: number;
}) {
  const over = pixelWidth > 600;
  return (
    <div className="overflow-x-auto">
      <article className="w-[632px] rounded-[6px] border border-[#dadce0] bg-white px-4 py-3">
        <div className="flex items-center gap-2 text-[13px] text-[#202124]">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#f1f3f4] text-[11px] font-semibold">
            {initials(sender)}
          </span>
          <span className="min-w-0">
            <span className="block truncate">{sender || "Site"}</span>
            <span className="block truncate text-[12px] text-[#4d5156]">{url || "site.example/blog"}</span>
          </span>
        </div>
        <h3
          className="mt-1 w-[600px] truncate text-[20px] leading-[26px] text-[#1a0dab]"
          style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
        >
          {title || "Headline"}
        </h3>
        <p
          className="mt-1 w-[600px] text-[14px] leading-5 text-[#4d5156]"
          style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
        >
          {snippet || "Add a meta description to fill the snippet under the blue title."}
        </p>
      </article>
      <p className={`mt-2 font-mono text-[11px] tabular-nums ${over ? "text-[#b5524a]" : "text-ink-muted"}`}>
        Estimated title {pixelWidth}px · 600px column {over ? "· clips" : "· fits"}
      </p>
    </div>
  );
}

function SocialPreview({ text, sender }: { text: string; sender: string }) {
  const [expanded, setExpanded] = useState(false);
  const name = sender || "Studio Desk";
  const handle = name.toLowerCase().replace(/[^a-z0-9]+/g, "") || "studio";
  const mobileFold = 125;
  const linkedInFold = 140;
  const linkedInVisible = expanded ? text : text.slice(0, linkedInFold);
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <article className="rounded-[16px] border border-[#e6ecf0] bg-white p-3 text-[#0f1419]">
        <p className="mb-2 text-[11px] text-[#536471]">X · 280 character post</p>
        <div className="flex gap-2">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e7ecf0] text-[11px] font-semibold">
            {initials(name)}
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold">
              {name} <span className="font-normal text-[#536471]">@{handle} · 1m</span>
            </p>
            <p className="mt-1 text-[14px] leading-5 break-words">
              <span>{text.slice(0, mobileFold) || "Hook preview"}</span>
              {text.length > mobileFold ? <span className="text-[#8b98a5]">{text.slice(mobileFold)}</span> : null}
            </p>
            <p className="mt-2 font-mono text-[11px] tabular-nums text-[#536471]">
              {text.length}/280
              {text.length > mobileFold ? " · gray text sits past the mobile fold" : ""}
            </p>
          </div>
        </div>
      </article>
      <article className="rounded-[8px] border border-[#e6e6e6] bg-white p-3 text-[#1d2226]">
        <p className="mb-2 text-[11px] text-[#666]">LinkedIn · see more near 140 characters</p>
        <div className="flex gap-2">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#eef3f8] text-[11px] font-semibold">
            {initials(name)}
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold">{name}</p>
            <p className="text-[11px] text-[#666]">Creator · 1m</p>
            <p className="mt-1 text-[14px] leading-5 break-words">
              {linkedInVisible || "Hook preview"}
              {!expanded && text.length > linkedInFold ? "…" : ""}
            </p>
            {text.length > linkedInFold ? (
              <button
                type="button"
                onClick={() => setExpanded((open) => !open)}
                className="mt-1 text-[13px] font-semibold text-[#0a66c2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter"
              >
                {expanded ? "see less" : "see more"}
              </button>
            ) : null}
          </div>
        </div>
      </article>
    </div>
  );
}

function ArenaCard({
  item,
  onChange,
  onUse,
}: {
  item: VariantRanking;
  onChange: (value: string) => void;
  onUse: (text: string) => void;
}) {
  const result = item.result;
  return (
    <div
      className={`flex min-w-0 flex-col gap-3 border-b border-hairline p-3 last:border-b-0 md:border-r md:[&:nth-child(2n)]:border-r-0 md:[&:nth-last-child(-n+2)]:border-b-0 xl:border-b-0 xl:border-r xl:[&:nth-child(2n)]:border-r xl:last:border-r-0 ${
        item.winner ? "bg-butter/10" : ""
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[12px] text-ink-muted">
          {item.label}
          {item.rank ? ` · rank ${item.rank}` : ""}
        </span>
        {item.winner ? (
          <button type="button" onClick={() => onUse(result?.text ?? item.text)} className={primaryButton}>
            Winner
          </button>
        ) : result ? (
          <button type="button" onClick={() => onUse(result.text)} className={quietButton}>
            Use
          </button>
        ) : null}
      </div>
      <textarea
        aria-label={`Variant ${item.label}`}
        value={item.text}
        maxLength={400}
        rows={4}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Add a variant"
        className={`${field} min-h-[96px] resize-y`}
      />
      {result ? (
        <>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono text-[22px] font-semibold tabular-nums text-ink">{result.overall}</span>
            <span className="text-[12px] text-ink-muted">
              {item.behind > 0 ? `${item.behind} behind` : item.winner ? "Leads the arena" : result.band}
            </span>
          </div>
          <div className="space-y-1.5">
            {(
              [
                ["Clarity", result.clarity.score],
                ["Emotion", result.balance.score],
                ["Length", result.length.score],
                ["Curiosity", result.curiosity.score],
                ["Sentiment", result.sentiment.score],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="flex items-center gap-2">
                <span className="w-16 shrink-0 text-[11px] text-ink-muted">{label}</span>
                <span className="h-1 flex-1 overflow-hidden rounded-full bg-canvas">
                  <span className="block h-full rounded-full" style={{ width: `${value}%`, background: tone(value) }} />
                </span>
              </div>
            ))}
          </div>
          <p className="text-[12px] leading-5 text-ink">{result.suggestions[0]}</p>
        </>
      ) : (
        <p className="text-[12px] leading-5 text-ink-muted">Empty slots stay out of the ranking.</p>
      )}
    </div>
  );
}

function PlatformPreview({
  platform,
  result,
  sender,
  preheader,
  siteUrl,
  snippet,
}: {
  platform: HeadlinePlatform;
  result: HeadlineScore;
  sender: string;
  preheader: string;
  siteUrl: string;
  snippet: string;
}) {
  if (platform === "youtube") return <YoutubePreview title={result.text} channel={sender} />;
  if (platform === "newsletter") {
    return <InboxPreview sender={sender} subject={result.text} preheader={preheader} />;
  }
  if (platform === "serp") {
    return (
      <SerpPreview
        title={result.text}
        url={siteUrl}
        snippet={snippet}
        sender={sender}
        pixelWidth={result.pixelWidth}
      />
    );
  }
  return <SocialPreview text={result.text} sender={sender} />;
}

export function HeadlineScorerToolView({
  incomingPayload = null,
  onRunComplete,
}: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}) {
  const studio = useSyncExternalStore(subscribeStudio, getStudioSnapshot, getStudioServerSnapshot);
  const pasted =
    incomingPayload?.kind === "text" && incomingPayload.text ? incomingPayload.text : null;
  const [draftOverride, setDraftOverride] = useState<string | null>(pasted);
  const [status, setStatus] = useState("");

  const headline = draftOverride ?? studio.headline;
  const meta = PLATFORM_META[studio.platform];
  const result = useMemo(
    () =>
      scoreHeadline({
        text: headline,
        platform: studio.platform,
        preheader: studio.preheader,
        snippet: studio.snippet,
      }),
    [headline, studio.platform, studio.preheader, studio.snippet],
  );
  const ranked = useMemo(
    () => rankVariants(studio.variants, studio.platform, studio.preheader, studio.snippet),
    [studio.variants, studio.platform, studio.preheader, studio.snippet],
  );

  const flash = (message: string) => {
    setStatus(message);
    window.setTimeout(() => setStatus(""), 1600);
  };

  const commitHeadline = (value: string) => {
    setDraftOverride(null);
    updateStudio({ headline: value });
  };

  const handleCopy = async () => {
    if (!result.text) return;
    try {
      await navigator.clipboard.writeText(result.text);
      flash("Copied");
      onRunComplete?.();
    } catch {
      flash("Copy failed. Select the line and copy it manually.");
    }
  };

  const handleSave = () => {
    const saved = rememberHeadline(headline, studio.platform, studio.preheader);
    if (!saved) return;
    setDraftOverride(null);
    flash("Saved on this device");
    onRunComplete?.();
  };

  const handleAdd = () => {
    const slot = placeInArena(headline, studio.platform, studio.preheader);
    if (slot < 0) return;
    flash(`Added to variant ${"ABCD"[slot] ?? "A"}`);
  };

  const loadVariant = (text: string) => {
    setDraftOverride(null);
    updateStudio({ headline: normalizeHeadline(text) });
    flash("Loaded into the editor");
    onRunComplete?.();
  };

  return (
    <div className="mx-auto w-full max-w-[1180px] space-y-5 px-5 py-7 lg:px-9">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div className="max-w-[640px]">
          <h1 className="text-[24px] font-bold tracking-display text-ink">Headline &amp; Hook Scorer Studio</h1>
          <p className="mt-1 text-[13px] leading-5 text-ink-muted">
            Score a title before you publish it. Clarity, feeling, length, curiosity, and sentiment stay on this device.
          </p>
        </div>
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Platform">
          {PLATFORM_ORDER.map((id) => {
            const active = studio.platform === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => updateStudio({ platform: id })}
                className={`rounded-[4px] border px-3 py-1.5 font-mono text-[11.5px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter ${
                  active
                    ? "border-butter bg-butter font-semibold text-butter-ink"
                    : "border-hairline bg-surface text-ink-muted hover:text-ink"
                }`}
              >
                {PLATFORM_META[id].label}
              </button>
            );
          })}
        </div>
      </div>

      <p className="text-[13px] text-ink-muted">{meta.blurb}</p>

      <div className="grid items-start gap-4 lg:grid-cols-12">
        <section className="space-y-4 lg:col-span-7" aria-label="Headline editor">
          <div className="rounded-[6px] border border-hairline bg-surface p-3.5">
            <label htmlFor="headline-draft" className="text-[12px] text-ink-muted">
              Headline
            </label>
            <textarea
              id="headline-draft"
              value={headline}
              maxLength={400}
              rows={3}
              onChange={(event) => commitHeadline(event.target.value)}
              placeholder="Write the line a stranger sees first"
              className={`${field} mt-2 min-h-[88px] resize-y`}
            />
            <div className="mt-3 flex flex-wrap gap-2">
              <FitChip label={meta.desktopLabel} used={result.length.chars} limit={meta.desktopChars} />
              {meta.mobileChars !== meta.desktopChars ? (
                <FitChip label={meta.mobileLabel} used={result.length.chars} limit={meta.mobileChars} />
              ) : (
                <FitChip label="Pixels" used={result.pixelWidth} limit={meta.pixelBudget} />
              )}
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {studio.platform !== "serp" ? (
                <label className="block text-[12px] text-ink-muted">
                  {studio.platform === "youtube" ? "Channel" : "From"}
                  <input
                    value={studio.sender}
                    maxLength={48}
                    onChange={(event) => updateStudio({ sender: event.target.value })}
                    className={`${field} mt-1.5`}
                  />
                </label>
              ) : (
                <label className="block text-[12px] text-ink-muted">
                  Result URL
                  <input
                    value={studio.siteUrl}
                    maxLength={96}
                    onChange={(event) => updateStudio({ siteUrl: event.target.value })}
                    className={`${field} mt-1.5`}
                  />
                </label>
              )}
              {studio.platform === "newsletter" ? (
                <label className="block text-[12px] text-ink-muted">
                  Preheader
                  <input
                    value={studio.preheader}
                    maxLength={180}
                    onChange={(event) => updateStudio({ preheader: event.target.value })}
                    placeholder="The gray text after the subject"
                    className={`${field} mt-1.5`}
                  />
                </label>
              ) : null}
              {studio.platform === "serp" ? (
                <label className="block text-[12px] text-ink-muted sm:col-span-2">
                  Meta description
                  <textarea
                    value={studio.snippet}
                    maxLength={320}
                    rows={2}
                    onChange={(event) => updateStudio({ snippet: event.target.value })}
                    className={`${field} mt-1.5 resize-y`}
                  />
                </label>
              ) : null}
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={handleSave} disabled={!result.text} className={primaryButton}>
                {status === "Saved on this device" ? <Check size={13} /> : null}
                Save
              </button>
              <button type="button" onClick={() => void handleCopy()} disabled={!result.text} className={quietButton}>
                {status === "Copied" ? <Check size={13} className="text-sage" /> : <Copy size={13} />}
                {status === "Copied" ? "Copied" : "Copy"}
              </button>
              <button type="button" onClick={handleAdd} disabled={!result.text} className={quietButton}>
                Add to arena
              </button>
              <button
                type="button"
                onClick={() => commitHeadline(meta.sample)}
                className={quietButton}
              >
                Load sample
              </button>
            </div>
            <p className="mt-2 min-h-4 text-[12px] text-sage" aria-live="polite">
              {status}
            </p>
          </div>

          <div className="rounded-[6px] border border-hairline bg-surface p-3.5">
            <h2 className="text-[14px] font-semibold text-ink">Word balance</h2>
            <div className="mt-2">
              <HighlightedLine text={result.text} />
            </div>
            <ul className="mt-3 flex flex-wrap gap-2">
              {LEGEND.map((item) => (
                <li key={item.id} className="inline-flex items-center gap-1.5 text-[12px] text-ink-muted">
                  <span className={CHIP[item.id]}>{item.label}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="rounded-[6px] border border-hairline bg-surface p-3.5 lg:sticky lg:top-4 lg:col-span-5" aria-label="Score">
          <div className="flex items-center gap-4">
            <ScoreRing score={result.overall} />
            <div className="min-w-0">
              <h2 className="text-[18px] font-semibold tracking-display text-ink">{result.band}</h2>
              <p className="mt-1 text-[13px] leading-5 text-ink-muted">{result.bandHint}</p>
              <p className="mt-2 font-mono text-[11px] text-ink-muted">
                Weights 22 clarity · 24 emotion · 22 length · 18 curiosity · 14 sentiment
              </p>
            </div>
          </div>
          <div className="mt-4 space-y-3">
            <Meter label="Clarity and reading grade" score={result.clarity.score} detail={result.clarity.detail} />
            <Meter label="Emotional and power words" score={result.balance.score} detail={result.balance.detail} />
            <Meter label="Length and pixel fit" score={result.length.score} detail={result.length.detail} />
            <Meter label="Curiosity and specificity" score={result.curiosity.score} detail={result.curiosity.detail} />
            <Meter label="Sentiment" score={result.sentiment.score} detail={result.sentiment.detail} />
          </div>
          <div className="mt-4 border-t border-hairline pt-3">
            <h3 className="text-[13px] font-semibold text-ink">What to change</h3>
            <ol className="mt-2 space-y-2">
              {result.suggestions.map((suggestion) => (
                <li key={suggestion} className="text-[13px] leading-5 text-ink">
                  {suggestion}
                </li>
              ))}
            </ol>
          </div>
        </section>
      </div>

      <section className="rounded-[6px] border border-hairline bg-surface p-3.5" aria-label="Platform preview">
        <h2 className="text-[16px] font-semibold text-ink">{meta.label} preview</h2>
        <div className="mt-3">
          <PlatformPreview
            platform={studio.platform}
            result={result}
            sender={studio.sender}
            preheader={studio.preheader}
            siteUrl={studio.siteUrl}
            snippet={studio.snippet}
          />
        </div>
      </section>

      <section className="overflow-hidden rounded-[6px] border border-hairline bg-surface" aria-label="A/B headline arena">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-hairline px-3.5 py-3">
          <div>
            <h2 className="text-[16px] font-semibold text-ink">A/B headline arena</h2>
            <p className="mt-1 max-w-[62ch] text-[13px] leading-5 text-ink-muted">
              Four variants, same platform. The Winner badge is one click: it loads that line into the editor.
            </p>
          </div>
          <p className="font-mono text-[12px] text-ink-muted">
            {ranked.filter((item) => item.result).length} scored
          </p>
        </div>
        <div className="grid md:grid-cols-2 xl:grid-cols-4">
          {ranked.map((item) => (
            <ArenaCard
              key={item.label}
              item={item}
              onChange={(value) => updateVariant(item.slot, value)}
              onUse={loadVariant}
            />
          ))}
        </div>
      </section>

      <section className="rounded-[6px] border border-hairline bg-surface p-3.5" aria-label="Saved headlines">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[16px] font-semibold text-ink">Saved on this device</h2>
          <button
            type="button"
            onClick={() => clearHistory()}
            disabled={studio.history.length === 0}
            className={quietButton}
          >
            Clear history
          </button>
        </div>
        {studio.history.length === 0 ? (
          <p className="mt-3 max-w-[62ch] text-[13px] leading-5 text-ink-muted">
            Save a headline and it stays in this browser. Reload the studio and the list is still here. Nothing is uploaded.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-hairline">
            {studio.history.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-center gap-3 py-2.5">
                <span className="w-10 font-mono text-[16px] font-semibold tabular-nums text-ink">{entry.score}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] text-ink">{entry.headline}</p>
                  <p className="text-[11.5px] text-ink-muted">
                    {PLATFORM_META[entry.platform].label} · {formatAge(entry.savedAt)}
                  </p>
                </div>
                <button type="button" onClick={() => loadVariant(entry.headline)} className={quietButton}>
                  Use
                </button>
                <button
                  type="button"
                  onClick={() => deleteHistoryEntry(entry.id)}
                  className={quietButton}
                  aria-label={`Delete ${entry.headline}`}
                >
                  <Trash2 size={13} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
