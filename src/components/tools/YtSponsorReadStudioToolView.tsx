"use client";

import { useEffect, useId, useState } from "react";
import { Check, CircleAlert, Copy, Download, Pause, Play, RotateCcw } from "lucide-react";
import { formatClock } from "@/lib/teleprompter";
import {
  BRIDGE_STARTERS,
  buildSponsorDescription,
  buildSponsorMarkdown,
  buildSponsorScript,
  checkSponsorRead,
  classifySponsorPacing,
  DEFAULT_WPM,
  estimateSponsorRead,
  isChapterTimestamp,
  PACING_TARGET,
  SPONSOR_BEATS,
  type SponsorBeats,
  type SponsorDetails,
} from "@/lib/yt-sponsor-read-studio";

const panel = "space-y-3 rounded-[6px] border border-hairline bg-surface p-4";
const field = "w-full rounded-[5px] border border-hairline bg-canvas px-3 py-2 text-[13px] leading-relaxed text-ink outline-none focus:border-butter";
const label = "block space-y-1.5 text-[12px] font-medium text-ink";
const button = "inline-flex items-center gap-1.5 rounded-[5px] border border-hairline bg-surface px-3 py-2 text-[12px] font-medium text-ink hover:border-hairline-strong disabled:opacity-40";
const primaryButton = "inline-flex items-center gap-1.5 rounded-[5px] bg-butter px-3 py-2 text-[12px] font-semibold text-butter-ink hover:bg-butter-hover disabled:opacity-40";
const amber = "text-amber-300 [[data-theme=light]_&]:text-amber-800";
const pacingLabel = { short: "Below target", "on-target": "On target", long: "Above target" };
const disclosureLabel = {
  opening: "FTC disclosure wording found in the segue",
  later: "Move the disclosure to the opening segue",
  missing: "Add a spoken FTC disclosure",
};

function CheckRow({ present, text }: { present: boolean; text: string }) {
  const Icon = present ? Check : CircleAlert;
  return (
    <li className={"flex items-start gap-2 break-words text-[12px] " + (present ? "text-sage" : amber)}>
      <Icon aria-hidden="true" size={15} className="mt-0.5 shrink-0" />
      <span className="min-w-0">
        <span className="sr-only">{present ? "Found: " : "Needs review: "}</span>
        {text}
      </span>
    </li>
  );
}

function Rehearsal({ script }: { script: string }) {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const running = startedAt !== null;
  const band = classifySponsorPacing(elapsedMs / 1000);

  useEffect(() => {
    if (startedAt === null) return;
    const timer = window.setInterval(() => setElapsedMs(performance.now() - startedAt), 100);
    return () => window.clearInterval(timer);
  }, [startedAt]);

  function toggleTimer() {
    if (startedAt === null) {
      setStartedAt(performance.now() - elapsedMs);
    } else {
      setElapsedMs(performance.now() - startedAt);
      setStartedAt(null);
    }
  }

  return (
    <section className={panel}>
      <h2 className="text-[13px] font-semibold text-ink">Rehearsal stopwatch</h2>
      <div className="flex flex-wrap items-center gap-2">
        <span role="timer" aria-label="Rehearsal elapsed time" className="mr-1 font-mono text-[22px] font-semibold tabular-nums text-ink">
          {formatClock(Math.floor(elapsedMs / 1000))}
        </span>
        <button type="button" className={primaryButton} onClick={toggleTimer} disabled={!running && !script}>
          {running ? <Pause size={13} /> : <Play size={13} />}
          {running ? "Pause" : elapsedMs > 0 ? "Resume" : "Start rehearsal"}
        </button>
        <button
          type="button"
          className={button}
          disabled={!running && elapsedMs === 0}
          onClick={() => {
            setStartedAt(null);
            setElapsedMs(0);
          }}
        >
          <RotateCcw size={13} /> Reset
        </button>
        {elapsedMs > 0 && (
          <span className={"text-[12px] " + (band === "on-target" ? "text-sage" : "text-ink-muted")}>
            {pacingLabel[band]}
          </span>
        )}
      </div>
      {(running || elapsedMs > 0) && (
        <div className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-[5px] border border-hairline bg-canvas p-4 text-[16px] leading-relaxed text-ink">
          {script}
        </div>
      )}
    </section>
  );
}

export function YtSponsorReadStudioToolView({ onRunComplete }: { onRunComplete?: () => void }) {
  const [beats, setBeats] = useState<SponsorBeats>({ bridge: "", proof: "", points: "", offer: "" });
  const [details, setDetails] = useState<SponsorDetails>({ brand: "", url: "", promoCode: "", chapterTimestamp: "" });
  const [brief, setBrief] = useState("");
  const [wpm, setWpm] = useState(DEFAULT_WPM);
  const [status, setStatus] = useState("");
  const chapterHelpId = useId();
  const script = buildSponsorScript(beats);
  const { seconds, words, band } = estimateSponsorRead(script, wpm);
  const { checks, disclosure } = checkSponsorRead(beats, brief, details.promoCode);
  const description = buildSponsorDescription(details);
  const badTimestamp = Boolean(details.chapterTimestamp.trim()) && !isChapterTimestamp(details.chapterTimestamp);
  const gaugeMax = 90;

  function appendBridge(text: string) {
    setBeats((current) => ({
      ...current,
      bridge: [current.bridge.trimEnd(), text].filter(Boolean).join("\n"),
    }));
  }

  async function exportDraft(kind: "script" | "description" | "markdown") {
    setStatus("");
    try {
      if (kind === "markdown") {
        const blob = new Blob([buildSponsorMarkdown(beats, details)], { type: "text/markdown;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "sponsor-read.md";
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setStatus("Markdown downloaded.");
      } else {
        await navigator.clipboard.writeText(kind === "script" ? script : description);
        setStatus(kind === "script" ? "Script copied." : "YouTube description copied.");
      }
    } catch {
      setStatus(kind === "markdown" ? "Download failed. Please try again." : "Clipboard unavailable. Select and copy the text directly.");
      return;
    }
    onRunComplete?.();
  }

  return (
    <div className="mx-auto w-full max-w-[1160px] space-y-5 px-5 py-7 lg:px-9">
      <header className="border-b border-hairline pb-5">
        <h1 className="text-[24px] font-bold tracking-display text-ink">Sponsor Integration Script, Timer &amp; Mid-Roll Segue Studio</h1>
        <p className="mt-1 text-[13px] text-ink-muted">Write a sponsor read that fits your video, check the brand brief, and time a live rehearsal.</p>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-5">
          <section className={panel}>
            <h2 className="text-[13px] font-semibold text-ink">Script builder</h2>
            <div className="flex flex-wrap items-end gap-2">
              <label className={label + " min-w-0 flex-1"}>
                <span>Add a bridge starter</span>
                <select
                  className={field}
                  defaultValue=""
                  onChange={(event) => {
                    const starter = BRIDGE_STARTERS.find(({ label }) => label === event.currentTarget.value);
                    if (starter) appendBridge(starter.text);
                    event.currentTarget.value = "";
                  }}
                >
                  <option value="" disabled>Choose a segue…</option>
                  {BRIDGE_STARTERS.map(({ label }) => <option key={label}>{label}</option>)}
                </select>
              </label>
              <button type="button" className={button} onClick={() => appendBridge("This segment is sponsored by " + (details.brand.trim() || "[brand]") + ".")}>
                Add disclosure
              </button>
            </div>
            {SPONSOR_BEATS.map(({ id, label: beatLabel, prompt }) => (
              <label key={id} className={label}>
                <span>{beatLabel}</span>
                <textarea
                  className={field}
                  rows={3}
                  value={beats[id]}
                  placeholder={prompt}
                  onChange={(event) => setBeats({ ...beats, [id]: event.target.value })}
                />
              </label>
            ))}
            <p className="text-[11px] text-ink-muted">Replace bracketed placeholders before rehearsal. Timing and checks skip text in brackets.</p>
          </section>
          <Rehearsal script={script} />
        </div>

        <aside className="min-w-0 space-y-5">
          <section className={panel}>
            <h2 className="text-[13px] font-semibold text-ink">45–60s Pacing Gauge</h2>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-mono text-[22px] font-semibold tabular-nums text-ink">{seconds.toFixed(1)}s</p>
              <p className={"text-[12px] font-medium " + (band === "on-target" ? "text-sage" : "text-ink-muted")}>
                {words ? pacingLabel[band] : "Add script text"} · {words} words
              </p>
            </div>
            <div className="relative h-2 rounded-full bg-canvas" aria-hidden="true">
              <span
                className="absolute inset-y-0 rounded-full bg-sage/40"
                style={{ left: PACING_TARGET.min / gaugeMax * 100 + "%", width: (PACING_TARGET.max - PACING_TARGET.min) / gaugeMax * 100 + "%" }}
              />
              <span
                className="absolute -top-0.5 h-3 w-1 -translate-x-1/2 rounded-full bg-butter"
                style={{ left: Math.min(seconds / gaugeMax, 1) * 100 + "%" }}
              />
            </div>
            <div className="flex justify-between text-[11px] text-ink-muted" aria-hidden="true">
              <span>0s</span><span>45–60s target</span><span>90s+</span>
            </div>
            <label className={label}>
              <span>Speaking pace · {wpm} WPM</span>
              <input
                className="block w-full accent-butter"
                type="range"
                min={70}
                max={240}
                step={5}
                value={wpm}
                onChange={(event) => setWpm(Number(event.target.value))}
              />
            </label>
          </section>

          <section className={panel}>
            <h2 className="text-[13px] font-semibold text-ink">Sponsor brief</h2>
            <label className={label}>
              <span>Brand name</span>
              <input className={field} value={details.brand} onChange={(event) => setDetails({ ...details, brand: event.target.value })} />
            </label>
            <label className={label}>
              <span>Required talking points · one phrase per line</span>
              <textarea
                className={field}
                rows={4}
                placeholder={"Offline access\n30-day trial"}
                value={brief}
                onChange={(event) => setBrief(event.target.value)}
              />
            </label>
            <label className={label}>
              <span>Promo code</span>
              <input className={field} value={details.promoCode} onChange={(event) => setDetails({ ...details, promoCode: event.target.value })} />
            </label>
            <ul className="space-y-2 border-t border-hairline pt-3">
              <CheckRow present={disclosure === "opening"} text={disclosureLabel[disclosure]} />
              {checks.map(({ label, present }, index) => <CheckRow key={index} present={present} text={label} />)}
            </ul>
            <p className="text-[11px] text-ink-muted">
              Check the final video for a clear disclosure alongside the endorsement.{" "}
              <a className="underline" href="https://www.ftc.gov/business-guidance/resources/disclosures-101-social-media-influencers" target="_blank" rel="noreferrer">FTC guidance</a>
            </p>
          </section>

          <section className={panel}>
            <h2 className="text-[13px] font-semibold text-ink">YouTube description</h2>
            <label className={label}>
              <span>Sponsor link</span>
              <input type="url" className={field} placeholder="https://example.com/offer" value={details.url} onChange={(event) => setDetails({ ...details, url: event.target.value })} />
            </label>
            <label className={label}>
              <span>Sponsor chapter timestamp (optional)</span>
              <input
                className={field}
                placeholder="02:15"
                value={details.chapterTimestamp}
                aria-invalid={badTimestamp}
                aria-describedby={badTimestamp ? chapterHelpId : undefined}
                onChange={(event) => setDetails({ ...details, chapterTimestamp: event.target.value })}
              />
            </label>
            {badTimestamp && <p id={chapterHelpId} className={"text-[11px] " + amber}>Enter a timestamp like 02:15 or 1:02:15.</p>}
            {description ? (
              <pre className="whitespace-pre-wrap break-words rounded-[5px] border border-hairline bg-canvas p-3 font-mono text-[12px] leading-relaxed text-ink">{description}</pre>
            ) : (
              <p className="text-[11px] text-ink-muted">Enter the brand name to create the sponsor block.</p>
            )}
          </section>
        </aside>
      </div>

      <footer className="flex flex-wrap items-center gap-2 border-t border-hairline pt-4">
        <button type="button" className={primaryButton} disabled={!script} onClick={() => exportDraft("script")}>
          <Copy size={13} /> Copy Script
        </button>
        <button type="button" className={button} disabled={!description || badTimestamp} onClick={() => exportDraft("description")}>
          <Copy size={13} /> Copy YouTube Description Sponsor Block
        </button>
        <button type="button" className={button} disabled={(!script && !description) || badTimestamp} onClick={() => exportDraft("markdown")}>
          <Download size={13} /> Download .md
        </button>
        <p role="status" className="text-[12px] text-ink-muted">{status}</p>
      </footer>
    </div>
  );
}
