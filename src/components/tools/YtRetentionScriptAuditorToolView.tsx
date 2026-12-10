"use client";

import { useMemo, useRef, useState } from "react";
import { analyzeScript, DEFAULT_FILLERS, exportCueSheetHtml, exportCueSheetMarkdown, formatScriptTime, type ScriptMode } from "@/lib/yt-retention-script-auditor";

const field = "w-full rounded-[4px] border border-hairline bg-canvas px-3 py-2 text-[13px] text-ink outline-none focus-visible:outline-2 focus-visible:outline-butter";
const button = "rounded-[4px] border border-hairline bg-surface px-3 py-2 text-[12px] text-ink hover:border-hairline-strong focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-40";
const templates = [
  { name: "YouTube Long-Form Tech Video", mode: "long" as ScriptMode, text: "Why does your laptop slow down when you need it most? I'll show you three fixes that save hours without buying a new computer.\n[B-ROLL: Slow laptop beside a ticking clock]\nFirst, open your activity monitor and sort by memory usage. Stop the apps you no longer need.\n[GRAPHIC: Memory usage before and after]\nNext, check your startup apps. Each unnecessary app adds work before you even begin.\n[CUT]\nFinally, test the same project again. Compare the time and see which change made the biggest difference.\n[SFX: Timer chime]\nTry these steps today and tell me which one helped most." },
  { name: "60s Viral Short/Reel", mode: "short" as ScriptMode, text: "Stop wasting time on this mistake.\n[CUT]\nYou open your phone to check one message, then lose twenty minutes scrolling. Here's how to fix it.\n[GRAPHIC: Turn off nonessential notifications]\nFirst, turn off notifications for apps that do not need your attention right now. Keep calls and messages from the people who matter.\n[B-ROLL: Moving social apps off the home screen]\nNext, move distracting apps away from your home screen. Make the useful tools easy to reach instead.\n[CUT]\nFinally, choose one specific time to check your feeds. Set a timer and close them when it rings.\n[SFX: Timer]\nTry this for one day. Notice how often you reach for your phone without a reason. That small pause is the habit you want to build.\n[GRAPHIC: Save this checklist]\nSave this checklist and start with just one change today." },
  { name: "Product Review", mode: "long" as ScriptMode, text: "This microphone costs half as much, but can you hear the difference? I'll show you where it wins and the mistake that could waste your money.\n[B-ROLL: Both microphones on a desk]\nListen to the same sentence recorded at the same distance.\n[SFX: Audio comparison]\nThe budget model sounds clear in a quiet room, but picks up more keyboard noise.\n[GRAPHIC: Price, noise, and voice clarity]\nIf you record at a desk, save your money. If you travel, test the background noise before buying.\n[CUT]\nChoose based on your recording space, not just the price." },
];

export function YtRetentionScriptAuditorToolView({ onRunComplete }: { onRunComplete?: () => void }) {
  const [script, setScript] = useState(templates[0].text);
  const [mode, setMode] = useState<ScriptMode>("long");
  const [wpm, setWpm] = useState(150);
  const [fillers, setFillers] = useState(DEFAULT_FILLERS.join(", "));
  const [status, setStatus] = useState("");
  const editor = useRef<HTMLTextAreaElement>(null);
  const audit = useMemo(() => analyzeScript(script, { mode, wpm, fillers: fillers.split(",") }), [script, mode, wpm, fillers]);
  function insertCue(type: string) {
    const start = editor.current?.selectionStart ?? script.length;
    const end = editor.current?.selectionEnd ?? start;
    const cue = type === "CUT" ? "[CUT]" : `[${type}: describe cue]`;
    setScript(script.slice(0, start) + cue + script.slice(end));
    requestAnimationFrame(() => { editor.current?.focus(); editor.current?.setSelectionRange(start + cue.length, start + cue.length); });
  }
  async function exportSheet(kind: "copy" | "download" | "print") {
    setStatus("");
    try {
      if (kind === "copy") await navigator.clipboard.writeText(exportCueSheetMarkdown(audit));
      else if (kind === "download") {
        const url = URL.createObjectURL(new Blob([exportCueSheetMarkdown(audit)], { type: "text/markdown;charset=utf-8" }));
        const link = document.createElement("a"); link.href = url; link.download = "production-cue-sheet.md"; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        const popup = window.open("", "_blank");
        if (!popup) throw new Error("Allow popups to open the printable cue sheet.");
        popup.document.write(exportCueSheetHtml(audit)); popup.document.close();
        popup.focus(); popup.print();
      }
      setStatus(kind === "copy" ? "Cue sheet copied." : kind === "download" ? "Cue sheet downloaded." : "Printable cue sheet opened.");
      onRunComplete?.();
    } catch (error) { setStatus(error instanceof Error ? error.message : "Export failed. Please try again."); }
  }
  return <div className="mx-auto w-full max-w-[1160px] space-y-5 px-5 py-7 lg:px-9">
    <header className="border-b border-hairline pb-5">
      <h1 className="text-[24px] font-bold tracking-display text-ink">Video Script Pacing, Hook &amp; Retention Auditor</h1>
      <p className="mt-1 text-[13px] text-ink-muted">Tighten the opening, plan visual changes, and take a clean cue sheet to your shoot. 100% local.</p>
    </header>
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="space-y-2 text-[12px] text-ink">Format<select className={field} value={mode} onChange={e => setMode(e.target.value as ScriptMode)}><option value="long">YouTube Long-form</option><option value="short">Short / Reel</option></select></label>
      <label className="space-y-2 text-[12px] text-ink">Speaking pace · {wpm} WPM<input className="block w-full accent-butter" type="range" min={110} max={210} value={wpm} onChange={e => setWpm(Number(e.target.value))} /></label>
      <label className="space-y-2 text-[12px] text-ink">Filler words (comma separated)<input className={field} value={fillers} onChange={e => setFillers(e.target.value)} /></label>
    </div>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      {[["Retention readiness", `${audit.score}/100`], ["Estimated runtime", formatScriptTime(audit.duration)], [`First-${audit.hookWindow}s hook`, audit.hookVerdict], ["Filler words", String(audit.fillerCount)], ["Longest talking block", formatScriptTime(audit.longestBlock)]].map(([label, value]) => <div key={label} className="rounded-[5px] border border-hairline bg-surface p-3"><div className="text-[11px] text-ink-muted">{label}</div><div className="mt-1 text-[16px] font-semibold text-ink">{value}</div></div>)}
    </div>
    <p className="text-[11px] text-ink-muted">Heuristic readiness, not predicted views. Timing excludes cues, pauses, and footage duration. SFX counts as an audio interrupt.</p>
    <section className="space-y-3 rounded-[5px] border border-hairline bg-surface p-4" aria-label="Retention timeline">
      <div className="flex justify-between text-[12px] text-ink"><strong>Retention timeline</strong><span>{audit.wordCount} spoken words · {audit.cues.length} cues</span></div>
      <div className="relative h-10 overflow-hidden rounded bg-canvas" role="img" aria-label={`${audit.risks.length} blocks exceed ${audit.gapLimit} seconds. ${audit.cues.length} cue markers.`}>
        {audit.sections.map((s, i) => <div key={i} className="absolute inset-y-0 border-r border-hairline bg-butter/20" style={{ left: `${s.start / (audit.duration || 1) * 100}%`, width: `${(s.end - s.start) / (audit.duration || 1) * 100}%` }} />)}
        {audit.risks.map((r, i) => <div key={i} title={`${formatScriptTime(r.start)}–${formatScriptTime(r.end)}: ${Math.round(r.duration)}s without an interrupt`} className={`absolute inset-y-0 ${r.duration > audit.gapLimit * 2 ? "bg-red-500/50" : "bg-amber-500/50"}`} style={{ left: `${r.start / audit.duration * 100}%`, width: `${r.duration / audit.duration * 100}%` }} />)}
        {audit.cues.map((c, i) => <span key={i} title={`${formatScriptTime(c.seconds)} ${c.type}: ${c.description}`} className="absolute inset-y-0 w-1 bg-ink" style={{ left: `calc(${c.seconds / (audit.duration || 1) * 100}% - 2px)` }} />)}
      </div>
      <p className="text-[11px] text-ink-muted">Butter: script sections · Dark markers: cues · Amber: &gt;{audit.gapLimit}s · Red: &gt;{audit.gapLimit * 2}s without an interrupt</p>
      {audit.risks.map((r, i) => <p key={i} className="text-[12px] text-ink">{formatScriptTime(r.start)}–{formatScriptTime(r.end)}: add an interrupt ({Math.round(r.duration)}s block).</p>)}
    </section>
    <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
      <section className="space-y-3 rounded-[5px] border border-hairline bg-surface p-4">
        <label className="block text-[12px] text-ink">Starter templates<select className={`${field} mt-2`} defaultValue="" onChange={e => { const t = templates[Number(e.target.value)]; if (t) { setScript(t.text); setMode(t.mode); } e.target.value = ""; }}><option value="" disabled>Replace script with a template…</option>{templates.map((t, i) => <option key={t.name} value={i}>{t.name}</option>)}</select></label>
        <div className="flex flex-wrap gap-2">{["B-ROLL", "GRAPHIC", "CUT", "SFX"].map(type => <button key={type} type="button" className={button} onClick={() => insertCue(type)}>+ [{type}]</button>)}</div>
        <label className="block text-[12px] font-semibold text-ink" htmlFor="retention-script">Script editor</label>
        <textarea id="retention-script" ref={editor} className={`${field} min-h-[380px] font-mono leading-relaxed`} value={script} onChange={e => setScript(e.target.value)} placeholder="Paste your script and add [B-ROLL: detail], [CUT], [GRAPHIC: detail], or [SFX: detail]." />
      </section>
      <aside className="space-y-4 rounded-[5px] border border-hairline bg-surface p-4 text-[13px] text-ink">
        <h2 className="font-semibold">Actionable fixes</h2>
        <ul className="list-disc space-y-2 pl-4">{(audit.suggestions.length ? audit.suggestions : ["Ready for a read-through. Check delivery and cue timing aloud."]).map(s => <li key={s}>{s}</li>)}</ul>
        <h2 className="font-semibold">Hook preview · first {audit.hookWindow}s</h2><p className="rounded bg-canvas p-3">{audit.hookText || "Your opening will appear here."}</p>
        <p className="text-ink-muted">Opening sentence: {audit.openingSeconds.toFixed(1)}s. Signals: {Object.entries(audit.signals).filter(([, present]) => present).map(([name]) => name).join(", ") || "none detected"}.</p>
        <h2 className="font-semibold">Filler &amp; ramble review</h2><p>{audit.fillers.filter(f => f.count).map(f => `${f.term}: ${f.count}`).join(" · ") || "No configured fillers found."}</p>
        {audit.longSentences.map((s, i) => <p key={i} className="rounded border border-hairline bg-canvas p-2"><mark className="bg-butter text-butter-ink">{s.words} words</mark> {s.text}</p>)}
      </aside>
    </div>
    <footer className="flex flex-wrap items-center gap-2">
      <button disabled={!audit.wordCount} className="rounded-[4px] bg-butter px-3 py-2 text-[12px] font-semibold text-butter-ink disabled:opacity-40" onClick={() => exportSheet("copy")}>Copy Cue Sheet (Markdown)</button>
      <button disabled={!audit.wordCount} className={button} onClick={() => exportSheet("download")}>Download .md</button>
      <button disabled={!audit.wordCount} className={button} onClick={() => exportSheet("print")}>Print / Save PDF</button>
      <p role="status" className="text-[12px] text-ink-muted">{status}</p>
    </footer>
  </div>;
}
