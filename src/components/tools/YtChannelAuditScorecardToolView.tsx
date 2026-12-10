"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Download, Printer, Save } from "lucide-react";
import {
  AUDIT_CRITERIA_COUNT,
  AUDIT_PILLARS,
  exportAuditMarkdown,
  exportAuditPrintableHtml,
  readAuditHistory,
  saveAuditSnapshot,
  scoreChannelAudit,
  type AuditRating,
  type AuditSnapshot,
  type ChannelAudit,
} from "@/lib/yt-channel-audit-scorecard";

const emptyAudit: ChannelAudit = {
  channel: { name: "", handle: "", niche: "", subscriberTier: "" },
  ratings: {},
  notes: {},
};
const ratings: AuditRating[] = [0, 1, 2, 3, 4, 5];
const subscriberTiers = ["Under 1,000", "1,000–9,999", "10,000–99,999", "100,000–999,999", "1,000,000+"];
const panel = "min-w-0 rounded-[6px] border border-hairline bg-surface p-4 sm:p-5";
const field = "block min-w-0 w-full rounded-[5px] border border-hairline bg-canvas px-3 py-2 text-[13px] text-ink focus-visible:outline-2 focus-visible:outline-butter";
const action = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-[5px] px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";
const secondary = `${action} border border-hairline bg-surface text-ink hover:bg-surface-hover`;
const primary = `${action} bg-butter text-butter-ink hover:bg-butter-hover`;

export function YtChannelAuditScorecardToolView({ onRunComplete }: { onRunComplete?: () => void }) {
  const [audit, setAudit] = useState(emptyAudit);
  const [history, setHistory] = useState<AuditSnapshot[]>([]);
  const [historyReady, setHistoryReady] = useState(false);
  const [historyError, setHistoryError] = useState(false);
  const [status, setStatus] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        setHistory(readAuditHistory(window.localStorage));
        setHistoryReady(true);
      } catch {
        setHistoryError(true);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const result = scoreChannelAudit(audit);
  const complete = result.ratedCount === AUDIT_CRITERIA_COUNT;
  const canExport = complete && Boolean(audit.channel.name.trim());

  function updateChannel(key: keyof ChannelAudit["channel"], value: string) {
    setAudit((current) => ({ ...current, channel: { ...current.channel, [key]: value } }));
  }

  function saveSnapshot() {
    try {
      const snapshot = { id: crypto.randomUUID(), savedAt: new Date().toISOString(), audit };
      setHistory(saveAuditSnapshot(window.localStorage, snapshot));
    } catch {
      setStatus("Could not save this audit to browser storage. You can still export the report.");
      return;
    }
    setStatus("Audit snapshot saved on this device.");
    onRunComplete?.();
  }

  function downloadMarkdown() {
    const date = new Date().toISOString().slice(0, 10);
    const blob = new Blob([exportAuditMarkdown(audit, date)], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const slug = audit.channel.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const link = document.createElement("a");
    link.href = url;
    link.download = `${slug || "youtube"}-channel-audit-${date}.md`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus("Markdown report downloaded.");
    onRunComplete?.();
  }

  function openPrintReport() {
    const popup = window.open("", "_blank");
    if (!popup) {
      setStatus("Allow pop-ups to open the printable report.");
      return;
    }
    const date = new Date().toISOString().slice(0, 10);
    popup.opener = null;
    popup.document.write(exportAuditPrintableHtml(audit, date));
    popup.document.close();
    popup.focus();
    popup.print();
    setStatus("Printable report opened. Choose Save as PDF in the print dialog.");
    onRunComplete?.();
  }

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-6 px-5 py-7 text-ink lg:px-9">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display">YouTube Channel Packaging &amp; Funnel Audit Scorecard</h1>
          <p className="mt-1 text-[13px] text-ink-muted">Review your channel and turn the biggest gaps into a 30-day action plan.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={secondary} disabled={!canExport || !historyReady} onClick={saveSnapshot}>
            <Save size={14} aria-hidden="true" /> Save snapshot
          </button>
          <button type="button" className={secondary} disabled={!canExport} onClick={downloadMarkdown}>
            <Download size={14} aria-hidden="true" /> Export Markdown
          </button>
          <button type="button" className={primary} disabled={!canExport} onClick={openPrintReport}>
            <Printer size={14} aria-hidden="true" /> Print / Save PDF
          </button>
        </div>
        {!canExport && <p className="w-full text-xs text-ink-muted">Enter a channel name and rate all {AUDIT_CRITERIA_COUNT} items to save or export.</p>}
        <p role="status" className={status ? "w-full text-xs text-ink-muted" : "sr-only"}>{status}</p>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-4 lg:col-span-7">
          <section className={panel} aria-label="Channel details">
            <h2 className="text-sm font-semibold">Channel details</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs font-medium">Channel name
                <input className={field} value={audit.channel.name} onChange={(event) => updateChannel("name", event.target.value)} />
              </label>
              <label className="space-y-1 text-xs font-medium">Handle
                <input className={field} placeholder="@channel" value={audit.channel.handle} onChange={(event) => updateChannel("handle", event.target.value)} />
              </label>
              <label className="space-y-1 text-xs font-medium">Niche
                <input className={field} value={audit.channel.niche} onChange={(event) => updateChannel("niche", event.target.value)} />
              </label>
              <label className="space-y-1 text-xs font-medium">Subscriber tier
                <select className={field} value={audit.channel.subscriberTier} onChange={(event) => updateChannel("subscriberTier", event.target.value)}>
                  <option value="">Select a tier</option>
                  {subscriberTiers.map((tier) => <option key={tier}>{tier}</option>)}
                </select>
              </label>
            </div>
          </section>

          <section className="space-y-3" aria-label="Audit checklist">
            <div>
              <h2 className="text-sm font-semibold">Audit checklist</h2>
              <p className="mt-1 text-xs text-ink-muted">Use recent uploads and the channel homepage. Rate each item from 0 (missing) to 5 (consistently strong).</p>
            </div>
            {AUDIT_PILLARS.map(({ id, label, criteria }, index) => (
              <details key={id} open={index === 0} className="group rounded-[6px] border border-hairline bg-surface">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-butter [&::-webkit-details-marker]:hidden">
                  <span>{label}</span>
                  <span className="flex shrink-0 items-center gap-2 text-xs font-normal text-ink-muted">
                    {criteria.filter((item) => audit.ratings[item.id] !== undefined).length}/{criteria.length} rated
                    <ChevronDown size={15} aria-hidden="true" className="group-open:rotate-180" />
                  </span>
                </summary>
                <div className="space-y-3 border-t border-hairline p-4">
                  {criteria.map((item) => (
                    <label key={item.id} className="grid items-center gap-2 text-[13px] sm:grid-cols-[minmax(0,1fr)_8rem]">
                      <span>{item.label}</span>
                      <select className={field} value={audit.ratings[item.id] ?? ""} onChange={(event) => {
                        const selected = ratings.find((rating) => String(rating) === event.target.value);
                        setAudit((current) => ({ ...current, ratings: { ...current.ratings, [item.id]: selected } }));
                      }}>
                        <option value="">Not rated</option>
                        {ratings.map((rating) => <option key={rating} value={rating}>{rating === 0 ? "0 · Missing" : rating === 5 ? "5 · Strong" : rating}</option>)}
                      </select>
                    </label>
                  ))}
                  <label className="block space-y-1 text-xs font-medium text-ink-muted">
                    Notes (optional)<span className="sr-only"> for {label}</span>
                    <textarea className={`${field} resize-y`} rows={2} value={audit.notes[id] ?? ""} onChange={(event) => {
                      const notes = event.target.value;
                      setAudit((current) => ({ ...current, notes: { ...current.notes, [id]: notes } }));
                    }} />
                  </label>
                </div>
              </details>
            ))}
          </section>
        </div>

        <div className="min-w-0 space-y-4 lg:col-span-5">
          <section className={panel} aria-label="Channel Scorecard Dashboard">
            <h2 className="text-sm font-semibold">Channel Scorecard Dashboard</h2>
            <div className="my-4 flex items-center justify-between gap-3 border-b border-hairline pb-4">
              <div>
                <p className="text-xs text-ink-muted">{complete ? "Overall score" : "Provisional score"}</p>
                <p className="mt-1 text-3xl font-bold tracking-display tabular-nums">
                  {result.score ?? "—"}<span className="ml-1 text-sm font-normal text-ink-muted">/ 100</span>
                </p>
              </div>
              {result.grade && <span className="rounded-[5px] bg-butter px-3 py-2 text-sm font-semibold text-butter-ink">Grade {result.grade}</span>}
            </div>
            <p className="mb-4 text-xs text-ink-muted">{result.ratedCount}/{AUDIT_CRITERIA_COUNT} rated{!complete && " · Unrated items are excluded"}</p>
            <ul className="space-y-3">
              {result.pillars.map(({ id, label, score, weight }) => (
                <li key={id} className="space-y-1.5">
                  <div className="flex justify-between gap-3 text-xs">
                    <span className="font-medium">{label}</span>
                    <span className="shrink-0 tabular-nums text-ink-muted">{score === null ? "Not rated" : `${score}/100`}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-canvas ring-1 ring-inset ring-hairline" aria-hidden="true">
                    <div className="h-full rounded-full bg-butter" style={{ width: `${score ?? 0}%` }} />
                  </div>
                  <p className="text-[11px] text-ink-muted">{weight}% of final score</p>
                </li>
              ))}
            </ul>
          </section>

          <section className={panel} aria-label="Prioritized 30-Day Action Plan">
            <h2 className="text-sm font-semibold">Prioritized 30-Day Action Plan</h2>
            {result.fixes.length ? (
              <ol className="mt-2 divide-y divide-hairline">
                {result.fixes.map(({ id, pillar, impact, rating, fix }, index) => (
                  <li key={id} className="flex gap-3 py-3">
                    <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-[5px] bg-butter text-xs font-semibold text-butter-ink">{index + 1}</span>
                    <div className="space-y-1">
                      <p className="text-[13px] font-medium">{fix}</p>
                      <p className="text-xs text-ink-muted">{pillar} · {impact} impact · {rating}/5</p>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-2 text-xs text-ink-muted">{result.ratedCount ? "No fixes identified from the ratings entered." : "Rate checklist items to see up to five fixes."}</p>
            )}
          </section>

          <section className={panel} aria-label="Audit history">
            <h2 className="text-sm font-semibold">Audit history</h2>
            {history.length ? (
              <ul className="mt-2 divide-y divide-hairline">
                {history.map((snapshot) => {
                  const saved = scoreChannelAudit(snapshot.audit);
                  const date = new Date(snapshot.savedAt).toLocaleString();
                  const { name, handle } = snapshot.audit.channel;
                  return (
                    <li key={snapshot.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                      <div className="min-w-0 wrap-anywhere">
                        <p className="text-[13px] font-semibold">{name}{handle.trim() && <span className="ml-2 text-xs font-normal text-ink-muted">{handle}</span>}</p>
                        <p className="text-xs tabular-nums text-ink-muted"><time dateTime={snapshot.savedAt}>{date}</time> · {saved.score}/100 · {saved.grade}</p>
                      </div>
                      <button type="button" className={secondary} aria-label={`Load ${name} audit from ${date}`} onClick={() => {
                        setAudit(snapshot.audit);
                        setStatus(`Loaded the audit for ${name} from ${date}.`);
                      }}>Load</button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-ink-muted">{historyError ? "Saved audits could not be read. Report exports are still available." : historyReady ? "Save a snapshot to compare scores over time on this device." : "Loading saved audits…"}</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
