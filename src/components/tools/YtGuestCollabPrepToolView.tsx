"use client";

import { Copy, Download, Printer, Save, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import {
  createShowPreset,
  DEFAULT_GUEST_COLLAB_PREP,
  generateGuestBriefMarkdown,
  generateGuestInviteEmail,
  generatePrintableGuestBriefHtml,
  getTalkingQuestions,
  parseShowPresets,
  serializeShowPresets,
  SHOW_PRESETS_KEY,
  TECH_CHECKLIST,
  type GuestCollabPrep,
  type ShowPreset,
} from "@/lib/yt-guest-collab-prep";

const panel = "min-w-0 space-y-3 rounded-[6px] border border-hairline bg-surface p-4";
const heading = "border-b border-hairline pb-2 font-mono text-[11px] uppercase tracking-[0.06em] text-ink-subtle";
const labelClass = "block min-w-0 space-y-1.5 text-[12px] font-medium text-ink-muted";
const field = "block w-full min-w-0 rounded-[4px] border border-hairline bg-canvas px-2.5 py-2 text-[13px] text-ink placeholder:text-ink-subtle focus-visible:outline-2 focus-visible:outline-butter";
const button = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-[5px] border border-hairline bg-surface px-3 py-2 text-[12px] font-medium text-ink hover:border-hairline-strong hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";
const primaryButton = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-[5px] bg-butter px-3.5 py-2 text-[12px] font-semibold text-butter-ink hover:bg-butter-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";
const techItems = Object.keys(TECH_CHECKLIST) as (keyof typeof TECH_CHECKLIST)[];

export function YtGuestCollabPrepToolView({ onRunComplete }: { onRunComplete?: () => void }) {
  const [brief, setBrief] = useState(DEFAULT_GUEST_COLLAB_PREP);
  const [presets, setPresets] = useState<ShowPreset[]>([]);
  const [selectedPreset, setSelectedPreset] = useState("");
  const [status, setStatus] = useState("");
  const [manualCopy, setManualCopy] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        setPresets(parseShowPresets(localStorage.getItem(SHOW_PRESETS_KEY)));
      } catch {
        setStatus("Show presets are unavailable in this browser.");
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const printHtml = generatePrintableGuestBriefHtml(brief);
  const questionCount = getTalkingQuestions(brief.questions).length;
  const validQuestions = questionCount >= 5 && questionCount <= 8;

  function update<Key extends keyof GuestCollabPrep>(key: Key, value: GuestCollabPrep[Key]) {
    setBrief((current) => ({ ...current, [key]: value }));
  }

  function loadPreset(name: string) {
    setSelectedPreset(name);
    const preset = presets.find((item) => item.showName === name);
    if (preset) {
      setBrief((current) => ({ ...current, ...preset }));
      setStatus(`Loaded the ${name} show preset.`);
    }
  }

  function savePreset() {
    const preset = createShowPreset(brief);
    if (!preset.showName) return;
    try {
      const saved = parseShowPresets(localStorage.getItem(SHOW_PRESETS_KEY));
      const next = [...saved.filter((item) => item.showName !== preset.showName), preset];
      localStorage.setItem(SHOW_PRESETS_KEY, serializeShowPresets(next));
      setPresets(next);
      setSelectedPreset(preset.showName);
      setStatus(`Saved the ${preset.showName} show preset on this device.`);
    } catch {
      setStatus("Could not save the show preset. Browser storage may be full or unavailable.");
    }
  }

  function removePreset() {
    try {
      const saved = parseShowPresets(localStorage.getItem(SHOW_PRESETS_KEY));
      const next = saved.filter((item) => item.showName !== selectedPreset);
      localStorage.setItem(SHOW_PRESETS_KEY, serializeShowPresets(next));
      setPresets(next);
      setSelectedPreset("");
      setStatus(`Removed the ${selectedPreset} show preset.`);
    } catch {
      setStatus("Could not remove the show preset. Browser storage is unavailable.");
    }
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(generateGuestInviteEmail(brief));
    } catch {
      setManualCopy(true);
      setStatus("Clipboard access is unavailable. Copy the invite text below.");
      return;
    }
    setManualCopy(false);
    setStatus("Guest invite email copied.");
    onRunComplete?.();
  }

  function downloadBrief() {
    const blob = new Blob([generateGuestBriefMarkdown(brief)], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "guest-brief.md";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus("Markdown guest brief downloaded.");
    onRunComplete?.();
  }

  function printBrief() {
    const popup = window.open("", "_blank");
    if (!popup) {
      setStatus("Allow pop-ups to open the printable guest brief.");
      return;
    }
    popup.opener = null;
    popup.document.write(printHtml);
    popup.document.close();
    popup.focus();
    popup.print();
    setStatus("Guest brief opened for printing.");
    onRunComplete?.();
  }

  function input(
    key: Exclude<keyof GuestCollabPrep, "techChecklist">,
    label: string,
    placeholder: string,
    maxLength: number | undefined,
    type = "text",
  ) {
    return (
      <label className={labelClass}>
        <span>{label}</span>
        <input
          className={field}
          type={type}
          value={brief[key]}
          onChange={(event) => update(key, event.target.value)}
          maxLength={maxLength}
          placeholder={placeholder}
        />
      </label>
    );
  }

  function notes(key: "guestBio" | "episodeAngle" | "deliverables" | "promoPolicy", label: string, placeholder: string) {
    return (
      <label className={labelClass}>
        <span>{label}</span>
        <textarea
          className={field}
          rows={2}
          maxLength={180}
          value={brief[key]}
          onChange={(event) => update(key, event.target.value)}
          placeholder={placeholder}
        />
      </label>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-6 px-5 py-7 lg:px-9">
      <header className="space-y-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">
            Podcast Guest &amp; Collab Prep Sheet Generator
          </h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            Prepare a guest brief, reuse your show setup, and share an invite before recording.
          </p>
        </div>
        <div className="flex flex-wrap gap-2" aria-label="Export guest brief" role="group">
          <button type="button" className={button} disabled={!validQuestions} onClick={copyInvite}>
            <Copy aria-hidden size={13} /> Copy Guest Invite Email
          </button>
          <button type="button" className={button} disabled={!validQuestions} onClick={downloadBrief}>
            <Download aria-hidden size={13} /> Download Markdown Brief
          </button>
          <button type="button" className={primaryButton} disabled={!validQuestions} onClick={printBrief}>
            <Printer aria-hidden size={13} /> Print / Save PDF
          </button>
        </div>
        <p className="text-[12px] text-ink-muted empty:hidden" role="status">
          {status}
        </p>
        {!validQuestions && <p className="text-[12px] text-ink-muted">Add 5–8 talking points to enable exports.</p>}
        {manualCopy && validQuestions && (
          <label className={labelClass}>
            <span>Guest invite email</span>
            <textarea className={field} rows={6} readOnly value={generateGuestInviteEmail(brief)} />
          </label>
        )}
      </header>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-4 lg:col-span-5">
          <section className={panel}>
            <h2 className={heading}>Show Details</h2>
            <div className="flex flex-wrap items-end gap-2">
              <label className={`${labelClass} flex-1`}>
                <span>Show presets</span>
                <select className={field} value={selectedPreset} onChange={(event) => loadPreset(event.target.value)}>
                  <option value="">Choose a saved show</option>
                  {presets.map((preset) => <option key={preset.showName}>{preset.showName}</option>)}
                </select>
              </label>
              <button type="button" className={button} disabled={!brief.showName.trim()} onClick={savePreset}>
                <Save aria-hidden size={13} /> Save preset
              </button>
              <button
                type="button"
                className={button}
                aria-label="Remove selected show preset"
                title="Remove selected show preset"
                disabled={!selectedPreset}
                onClick={removePreset}
              >
                <Trash2 aria-hidden size={13} />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {input("showName", "Show name", "The Creative Exchange", 80)}
              {input("hostName", "Host name", "Morgan Lee", 80)}
              {input("recordingAt", "Recording date and time", "", undefined, "datetime-local")}
              {input("timezone", "Time zone", "e.g. America/New_York", 40)}
            </div>
            {input("recordingLink", "Recording link", "https://…", 500, "url")}
          </section>

          <section className={panel}>
            <h2 className={heading}>Guest Bio &amp; Episode Angle</h2>
            {input("guestName", "Guest name", "Alex Rivera", 80)}
            {notes("guestBio", "Short bio", "How should the guest be introduced?")}
            {notes("episodeAngle", "Episode angle", "What will listeners take away?")}
          </section>

          <section className={panel}>
            <h2 className={heading}>Talking Points &amp; Questions</h2>
            <label className={labelClass}>
              <span className="flex flex-wrap justify-between gap-2">
                <span>5–8 items, one per line</span>
                <span className={validQuestions ? "font-mono text-sage" : "font-mono text-ink-muted"}>
                  {questionCount} items
                </span>
              </span>
              <textarea
                className={field}
                rows={7}
                maxLength={800}
                value={brief.questions}
                onChange={(event) => update("questions", event.target.value)}
              />
            </label>
          </section>

          <section className={panel}>
            <h2 className={heading}>Tech Checklist</h2>
            <p className="text-[12px] text-ink-muted">Choose the instructions to include in the guest brief.</p>
            {techItems.map((item) => {
              const checked = brief.techChecklist.includes(item);
              return (
                <label key={item} className="flex items-start gap-2 text-[13px] text-ink">
                  <input
                    type="checkbox"
                    checked={checked}
                    className="mt-0.5 accent-butter"
                    onChange={() => update("techChecklist", techItems.filter(
                      (key) => key === item ? !checked : brief.techChecklist.includes(key),
                    ))}
                  />
                  {TECH_CHECKLIST[item]}
                </label>
              );
            })}
          </section>

          <section className={panel}>
            <h2 className={heading}>Deliverables &amp; Promo</h2>
            {notes("deliverables", "Guest deliverables", "e.g. Send a headshot and preferred links before recording.")}
            {notes("promoPolicy", "Promo and clip policy", "e.g. We’ll share launch links and clips for approval.")}
          </section>
        </div>

        <section className="min-w-0 rounded-[6px] border border-hairline bg-surface bg-dot-grid p-4 lg:sticky lg:top-6 lg:col-span-7">
          <h2 className="mb-3 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.06em] text-ink-subtle">
            <span className="h-1.5 w-1.5 rounded-full bg-sage" />
            Live Guest Brief Preview
          </h2>
          <iframe
            title="Live printable guest brief"
            srcDoc={printHtml}
            sandbox="allow-popups allow-popups-to-escape-sandbox"
            className="block aspect-[8.5/11] min-h-[28rem] w-full rounded-[5px] border border-hairline-strong bg-white shadow-lg"
          />
        </section>
      </div>
    </div>
  );
}
