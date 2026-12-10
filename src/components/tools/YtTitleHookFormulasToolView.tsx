"use client";

import { useState } from "react";
import { Copy, Download, Star, X } from "lucide-react";
import {
  DEFAULT_TITLE_CONSTRAINTS, PSYCHOLOGY_TRIGGERS, TITLE_CONSTRAINTS, TITLE_FORMULAS,
  exportTitles, interpolateTitle, lintTitle, previewTitle,
  type PsychologyTrigger, type TitleConstraint, type TitleVariables,
} from "@/lib/yt-title-hook-formulas";

const field = "mt-1.5 w-full min-w-0 rounded-[4px] border border-hairline bg-canvas px-3 py-2 text-[13px] text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter";
const button = "inline-flex min-h-8 items-center justify-center gap-1.5 rounded-[4px] border border-hairline bg-surface px-3 py-1.5 text-[12px] text-ink hover:border-hairline-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter disabled:opacity-40";

function CutoffPreview({ title }: { title: string }) {
  return (
    <div className="mt-3 space-y-2 border-t border-hairline pt-3">
      {(["mobile", "desktop"] as const).map((device) => {
        const preview = previewTitle(title, device);
        return (
          <div key={device}>
            <p className="font-mono text-[10px] uppercase text-ink-muted">{device} · {preview.limit} chars{preview.truncated ? " · clipped" : " · fits"}</p>
            <p className="mt-1 break-words text-[13px] leading-5 text-ink">{preview.text}{preview.truncated ? "…" : ""}</p>
          </div>
        );
      })}
    </div>
  );
}

export function YtTitleHookFormulasToolView({ onRunComplete }: { onRunComplete?: () => void }) {
  const [variables, setVariables] = useState<TitleVariables>({
    topic: "home coffee", audience: "beginners", result: "better coffee", timeframe: "7 days", alternative: "café coffee",
  });
  const [trigger, setTrigger] = useState<PsychologyTrigger | "all">("all");
  const [constraints, setConstraints] = useState({ ...DEFAULT_TITLE_CONSTRAINTS });
  const [onlyPassing, setOnlyPassing] = useState(false);
  const [shortlist, setShortlist] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  const candidates = TITLE_FORMULAS.map((formula) => {
    const title = interpolateTitle(formula.template, variables);
    return { ...formula, title, issues: lintTitle(title, constraints) };
  });
  const visible = candidates.filter((item) =>
    (trigger === "all" || item.trigger === trigger) && (!onlyPassing || item.issues.length === 0),
  );

  const toggleFavorite = (title: string) => {
    setShortlist((previous) => previous.includes(title) ? previous.filter((item) => item !== title) : [...previous, title]);
  };
  const copyShortlist = async () => {
    try {
      await navigator.clipboard.writeText(exportTitles(shortlist, "txt"));
      setStatus("Shortlist copied.");
      onRunComplete?.();
    } catch {
      setStatus("Copy failed. Select the titles in the tray and copy them manually.");
    }
  };
  const download = (format: "txt" | "md") => {
    try {
      const blob = new Blob([exportTitles(shortlist, format)], { type: format === "md" ? "text/markdown;charset=utf-8" : "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `youtube-title-shortlist.${format}`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus(`Shortlist exported as .${format}.`);
      onRunComplete?.();
    } catch {
      setStatus("Export failed. You can still select and copy the titles in the tray.");
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1180px] space-y-5 px-5 py-7 lg:px-9">
      <header className="border-b border-hairline pb-5">
        <h1 className="text-[24px] font-bold tracking-display text-ink">YouTube Outlier Title Formula &amp; Psychology Lab</h1>
        <p className="mt-1 max-w-[75ch] text-[13px] leading-5 text-ink-muted">Browse 36 title frameworks, see the psychology, and compare your favorites. Instant and offline, with no account, credits, or uploads.</p>
      </header>

      <section aria-label="Video details" className="rounded-[6px] border border-hairline bg-surface p-3.5">
        <h2 className="text-[16px] font-semibold text-ink">Start with your video</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {([
            ["topic", "Video topic", "home coffee"], ["audience", "Target audience", "beginners"],
            ["result", "Key result", "better coffee"], ["timeframe", "Timeframe", "7 days"],
            ["alternative", "Comparison or alternative", "café coffee"],
          ] as const).map(([key, label, placeholder]) => (
            <label key={key} className="text-[12px] text-ink-muted">{label}
              <input value={variables[key]} maxLength={160} placeholder={placeholder} className={field}
                onChange={(event) => setVariables((previous) => ({ ...previous, [key]: event.target.value }))} />
            </label>
          ))}
        </div>
        <p className="mt-3 text-[12px] leading-5 text-ink-muted">Titles update as you type. Empty fields leave visible placeholders. Use claims and numbers your video supports; frameworks do not guarantee views.</p>
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-12">
        <section aria-label="Formula browser" className="space-y-4 lg:col-span-8">
          <div className="rounded-[6px] border border-hairline bg-surface p-3.5">
            <label className="text-[12px] text-ink-muted">Psychology trigger
              <select className={field} value={trigger} onChange={(event) => setTrigger(event.target.value as PsychologyTrigger | "all")}>
                <option value="all">All six triggers</option>
                {PSYCHOLOGY_TRIGGERS.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <fieldset className="mt-3">
              <legend className="text-[12px] text-ink-muted">Negative constraints · flag titles without rewriting them</legend>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
                {(Object.keys(TITLE_CONSTRAINTS) as TitleConstraint[]).map((rule) => (
                  <label key={rule} className="flex items-center gap-2 text-[12px] text-ink">
                    <input type="checkbox" checked={constraints[rule]} className="accent-butter"
                      onChange={(event) => setConstraints((previous) => ({ ...previous, [rule]: event.target.checked }))} />
                    {TITLE_CONSTRAINTS[rule]}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="mt-3 flex items-center gap-2 text-[12px] text-ink">
              <input type="checkbox" checked={onlyPassing} onChange={(event) => setOnlyPassing(event.target.checked)} className="accent-butter" />
              Show only titles passing enabled constraints
            </label>
            <p className="mt-3 font-mono text-[11px] text-ink-muted" aria-live="polite">{visible.length} of {TITLE_FORMULAS.length} frameworks · previews approximate 60/70-character cutoffs</p>
          </div>
          {visible.length === 0 ? <p className="text-[13px] text-ink-muted">No titles match. Shorten the inputs or relax a constraint.</p> : null}
          <div className="grid gap-3 sm:grid-cols-2">
            {visible.map((item) => {
              const selected = shortlist.includes(item.title);
              return (
                <article key={item.id} className="min-w-0 rounded-[6px] border border-hairline bg-surface p-3.5">
                  <p className="font-mono text-[11px] text-ink-muted">{item.trigger}</p>
                  <h3 className="mt-2 break-words text-[15px] font-semibold leading-6 text-ink">{item.title}</h3>
                  <p className="mt-2 break-words font-mono text-[11px] text-ink-muted">{item.template}</p>
                  <p className="mt-2 text-[12px] leading-5 text-ink-muted">{item.psychology}</p>
                  <CutoffPreview title={item.title} />
                  <p className="mt-3 text-[11px] text-ink-muted">{previewTitle(item.title).count} chars · {item.issues.length ? `Flagged: ${item.issues.map((issue) => issue.message).join(", ")}` : "Passes enabled constraints"}</p>
                  <button type="button" aria-pressed={selected} onClick={() => toggleFavorite(item.title)} className={`${button} mt-3 ${selected ? "border-butter bg-butter/20" : ""}`}>
                    <Star size={13} fill={selected ? "currentColor" : "none"} />{selected ? "Shortlisted" : "Shortlist"}
                  </button>
                </article>
              );
            })}
          </div>
        </section>

        <aside aria-label="Title comparison tray" className="rounded-[6px] border border-hairline bg-surface p-3.5 lg:sticky lg:top-4 lg:col-span-4">
          <h2 className="text-[16px] font-semibold text-ink">Comparison tray · {shortlist.length}</h2>
          <p className="mt-1 text-[12px] leading-5 text-ink-muted">Saved titles stay fixed as you edit inputs. This shortlist lasts for this session.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={button} disabled={!shortlist.length} onClick={() => void copyShortlist()}><Copy size={13} />Copy all</button>
            {(["txt", "md"] as const).map((format) => <button key={format} type="button" className={button} disabled={!shortlist.length} onClick={() => download(format)}><Download size={13} />.{format}</button>)}
          </div>
          <p role="status" className="mt-2 min-h-4 text-[12px] text-ink-muted">{status}</p>
          {!shortlist.length ? <p className="mt-3 text-[13px] leading-5 text-ink-muted">Star a few titles to compare the opening words and mobile cutoffs here.</p> : null}
          <ol className="divide-y divide-hairline">
            {shortlist.map((title, index) => (
              <li key={title} className="py-3">
                <div className="flex items-start gap-2">
                  <p className="min-w-0 flex-1 break-words text-[13px] font-semibold leading-5 text-ink">{index + 1}. {title}</p>
                  <button type="button" className={button} aria-label={`Remove ${title}`} onClick={() => toggleFavorite(title)}><X size={13} /></button>
                </div>
                <CutoffPreview title={title} />
                <p className="mt-2 text-[11px] text-ink-muted">{lintTitle(title, constraints).map((issue) => issue.message).join(" · ") || "Passes enabled constraints"}</p>
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </div>
  );
}
