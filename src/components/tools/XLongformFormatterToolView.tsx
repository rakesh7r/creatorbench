"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownToLine, Check, Copy, Feather, MessageCircle, Repeat2, Heart, Bookmark } from "lucide-react";
import {
  X_LIMITS, addBreathingRoom, analyzeXScannability, countXCharacters,
  formatXBullets, splitXFold, stripTrailingSpaces, type XPostMode,
} from "@/lib/x-longform-formatter";

const STORAGE_KEY = "creatorbench:x-longform-formatter:v1";
const templates = {
  "Build-in-Public Breakdown": "I shipped [milestone] in [time]. Here’s what actually moved the needle.\n\nThe goal: [goal]\n\n- What worked: [lesson]\n- What failed: [mistake]\n- What I’m changing: [next step]\n\nThe numbers: [results]\n\nWhat would you try next?",
  "Contrarian Take": "Unpopular opinion: [common advice] is holding you back.\n\nEveryone says [conventional wisdom].\n\nBut when I tried [alternative], [result].\n\n- The evidence: [example]\n- The tradeoff: [cost]\n- The better approach: [action]\n\nWhere do you disagree?",
  "Case Study": "From [starting point] to [result] in [time].\n\nHere’s the breakdown.\n\nThe problem: [context]\n\nWhat we changed:\n- [Step one]\n- [Step two]\n- [Step three]\n\nThe result: [specific numbers]\n\nThe lesson I’d take into the next project: [lesson]",
  "Launch Post": "Meet [product]: a simpler way to [outcome].\n\nI built it because [problem].\n\nWith [product], you can:\n- [Benefit one]\n- [Benefit two]\n- [Benefit three]\n\nMade for [audience].\n\nTry it: [link]\n\nI’d love your feedback on [specific question].",
};
const panel = "min-w-0 rounded-2xl border border-hairline bg-surface p-4 sm:p-5";
const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-hairline-strong px-3 py-2 text-xs font-semibold hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";
const primary = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg bg-butter px-3 py-2 text-xs font-semibold text-butter-ink hover:bg-butter-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";

export function XLongformFormatterToolView({ onRunComplete }: { onRunComplete?: () => void }) {
  const [draft, setDraft] = useState("");
  const [mode, setMode] = useState<XPostMode>("premium");
  const [lightsOut, setLightsOut] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [focus, setFocus] = useState(false);
  const [ready, setReady] = useState(false);
  const [saveStatus, setSaveStatus] = useState("Loading local draft…");
  const [status, setStatus] = useState("");
  const [copied, setCopied] = useState(false);
  const edited = useRef(false);
  const count = useMemo(() => countXCharacters(draft), [draft]);
  const fold = useMemo(() => splitXFold(draft), [draft]);
  const metrics = useMemo(() => analyzeXScannability(draft), [draft]);
  const limit = X_LIMITS[mode];

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw !== null) {
          const saved: unknown = JSON.parse(raw);
          if (!saved || typeof saved !== "object" || !("draft" in saved) || typeof saved.draft !== "string") throw new Error("Invalid draft");
          setDraft(saved.draft);
          if ("mode" in saved && (saved.mode === "standard" || saved.mode === "premium")) setMode(saved.mode);
        }
        setSaveStatus(raw === null ? "Drafts save on this device" : "Local draft restored");
      } catch {
        setSaveStatus("Could not restore local draft. Copy or export to keep your work.");
      }
      setReady(true);
    }, 0);
    return () => window.clearTimeout(timeout);
  }, []);

  useEffect(() => {
    if (!ready || !edited.current) return;
    const timeout = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ draft, mode }));
        setSaveStatus("Saved on this device");
      } catch {
        setSaveStatus("Auto-save unavailable. Copy or export to keep your work.");
      }
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [draft, mode, ready]);

  function updateDraft(value: string) {
    edited.current = true;
    setDraft(value);
    setExpanded(false);
    setCopied(false);
    setStatus("");
    setSaveStatus("Saving…");
  }

  async function copyPost() {
    try {
      await navigator.clipboard.writeText(stripTrailingSpaces(draft));
      setCopied(true);
      setStatus("Post copied.");
      onRunComplete?.();
    } catch {
      setStatus("Clipboard unavailable. Select your draft to copy it, or export a file.");
    }
  }

  function exportPost(extension: "txt" | "md") {
    const url = URL.createObjectURL(new Blob([stripTrailingSpaces(draft)], { type: extension === "md" ? "text/markdown;charset=utf-8" : "text/plain;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `x-post.${extension}`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus(`Exported x-post.${extension}.`);
    onRunComplete?.();
  }

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-5 px-5 py-7 text-ink lg:px-9">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-display">X Long-Form &amp; Hook-Fold Previewer</h1>
          <p className="mt-1 text-[13px] text-ink-muted">Make the opening count. Write, polish, and export entirely on your device.</p>
        </div>
        <button type="button" className={button} aria-pressed={focus} onClick={() => setFocus(!focus)}><Feather size={14} /> {focus ? "Show preview & metrics" : "Focus writing"}</button>
      </header>

      <div className={`grid items-start gap-5 ${focus ? "mx-auto max-w-3xl" : "lg:grid-cols-2"}`}>
        <section className={panel} aria-labelledby="x-draft-heading">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 id="x-draft-heading" className="font-semibold">Your draft</h2>
            <label className="text-xs text-ink-muted">Post mode
              <select className="ml-2 rounded-lg border border-hairline-strong bg-canvas px-2 py-2 text-ink" value={mode} disabled={!ready} onChange={(event) => { edited.current = true; setMode(event.target.value as XPostMode); setSaveStatus("Saving…"); }}>
                <option value="standard">Standard · 280</option>
                <option value="premium">X Premium · 25,000</option>
              </select>
            </label>
          </div>
          <label className="mb-3 flex flex-col gap-1 text-xs text-ink-muted">Starter template (replaces draft)
            <select className="rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-ink" value="" disabled={!ready} onChange={(event) => {
              const template = templates[event.target.value as keyof typeof templates];
              if (template && (!draft.trim() || window.confirm("Replace your current draft with this template?"))) updateDraft(template);
            }}>
              <option value="">Choose a starting point…</option>
              {Object.keys(templates).map((name) => <option key={name}>{name}</option>)}
            </select>
          </label>
          <textarea
            aria-label="X post draft" aria-describedby="x-character-count x-save-status" disabled={!ready}
            value={draft} onChange={(event) => updateDraft(event.target.value)}
            placeholder="Write a hook that makes someone stop scrolling…"
            className={`w-full resize-y rounded-xl border border-hairline bg-canvas p-4 text-[15px] leading-7 placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-butter ${focus ? "min-h-[65vh]" : "min-h-[420px]"}`}
          />
          <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs">
            <span id="x-character-count" className={`font-mono ${count > limit ? "text-red-500" : "text-ink-muted"}`}>{count.toLocaleString()} / {limit.toLocaleString()} weighted characters · {count > limit ? `${(count - limit).toLocaleString()} over limit` : `${(limit - count).toLocaleString()} remaining`}</span>
            <span id="x-save-status" className="text-ink-muted" role="status">{saveStatus}</span>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className={button} disabled={!draft} onClick={() => updateDraft(addBreathingRoom(draft))}>Add Breathing Room</button>
            <button type="button" className={button} disabled={!draft} onClick={() => updateDraft(formatXBullets(draft))}>Format Bullets →</button>
            <button type="button" className={button} disabled={!draft} onClick={() => updateDraft(formatXBullets(draft, "dot"))}>Bullets •</button>
            <button type="button" className={button} disabled={!draft} onClick={() => updateDraft(stripTrailingSpaces(draft))}>Trim trailing spaces</button>
          </div>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-hairline pt-4">
            <button type="button" className={primary} disabled={!draft.trim()} onClick={() => void copyPost()}>{copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy Post"}</button>
            <button type="button" className={button} disabled={!draft.trim()} onClick={() => exportPost("txt")}><ArrowDownToLine size={14} /> .txt</button>
            <button type="button" className={button} disabled={!draft.trim()} onClick={() => exportPost("md")}><ArrowDownToLine size={14} /> .md</button>
          </div>
          <p role="status" className="mt-2 min-h-4 text-xs text-ink-muted">{status}</p>
        </section>

        {!focus && <div className="min-w-0 space-y-5">
          <section className={panel} aria-labelledby="x-preview-heading">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 id="x-preview-heading" className="font-semibold">X Timeline Feed Preview</h2>
              <button type="button" className={button} aria-pressed={lightsOut} onClick={() => setLightsOut(!lightsOut)}>{lightsOut ? "Lights Out" : "Light"}</button>
            </div>
            <article className={`mx-auto max-w-[440px] overflow-hidden rounded-xl border p-4 ${lightsOut ? "border-[#2f3336] bg-black text-[#e7e9ea]" : "border-[#cfd9de] bg-white text-[#0f1419]"}`}>
              <div className="flex gap-3">
                <div aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#f7df7c] font-bold text-[#27230b]">Y</div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold">Your name <span className="font-normal opacity-60">@you · now</span></p>
                  <div id="x-feed-text" className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-[22px] [overflow-wrap:anywhere]">{draft ? (expanded ? draft : fold.visible) : "Your next great post starts here."}</div>
                  {fold.hasFold && <button type="button" aria-expanded={expanded} aria-controls="x-feed-text" className="mt-1 text-sm text-[#1d9bf0] hover:underline focus-visible:outline-2" onClick={() => setExpanded(!expanded)}>{expanded ? "Show less" : "Show more"}</button>}
                  <div aria-hidden="true" className="mt-4 flex justify-between opacity-50"><MessageCircle size={16} /><Repeat2 size={16} /><Heart size={16} /><Bookmark size={16} /><ArrowDownToLine size={16} /></div>
                </div>
              </div>
            </article>
            <p className="mt-3 text-xs leading-5 text-ink-muted">Estimated fold: first 280 weighted characters or 5 lines at 52 characters per line. Actual X wrapping varies by device and font. {fold.hasFold ? `${countXCharacters(fold.visible)} weighted characters above the fold.` : "This draft fits above the estimated fold."}</p>
          </section>

          <section className={panel} aria-labelledby="x-scannability-heading">
            <div className="flex items-center justify-between gap-2"><h2 id="x-scannability-heading" className="font-semibold">Scannability Meter</h2><span className="font-mono text-sm">{metrics.score}/100</span></div>
            <meter className="mt-3 h-3 w-full accent-sage" aria-label="Scannability score" min={0} max={100} value={metrics.score} />
            <dl className="mt-4 grid grid-cols-2 gap-4 text-xs">
              <div><dt className="text-ink-muted">Average paragraph</dt><dd className="mt-1 font-mono text-sm">{metrics.averageParagraphLength} characters</dd></div>
              <div><dt className="text-ink-muted">Whitespace ratio</dt><dd className="mt-1 font-mono text-sm">{Math.round(metrics.whitespaceRatio * 100)}%</dd></div>
              <div><dt className="text-ink-muted">Hook punchiness</dt><dd className="mt-1 font-mono text-sm">{metrics.hookScore}/100</dd></div>
              <div><dt className="text-ink-muted">Paragraphs</dt><dd className="mt-1 font-mono text-sm">{metrics.paragraphCount}</dd></div>
            </dl>
            <p className="mt-4 text-xs leading-5 text-ink-muted">Heuristic scores favor shorter opening lines and paragraphs under 5 estimated lines. Whitespace includes spaces and line breaks.</p>
            {metrics.wallParagraphs.length > 0 && <ul className="mt-3 space-y-1 rounded-lg border border-hairline-strong bg-canvas p-3 text-xs text-ink-muted">{metrics.wallParagraphs.map((warning) => <li key={warning.paragraph}>Paragraph {warning.paragraph}: ~{warning.lines} lines. Break up this wall of text.</li>)}</ul>}
          </section>
        </div>}
      </div>
    </div>
  );
}
