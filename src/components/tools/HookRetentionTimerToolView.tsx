"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Clipboard, Download, Film, Pause, Play, Scissors, Trash2, Upload } from "lucide-react";
import { analyzeHookPacing, exportHookChecklist, formatHookTime, type HookCut } from "@/lib/hook-retention-timer";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

const panel = "min-w-0 rounded-2xl border border-hairline bg-surface p-4 sm:p-5";
const field = "min-w-0 rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-butter";
const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-hairline-strong px-3 py-2 text-xs font-semibold hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";
const primary = `${button} bg-butter text-butter-ink hover:bg-butter-hover`;

export function HookRetentionTimerToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}) {
  const [source, setSource] = useState<{ url: string; name: string } | null>(null);
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loopHook, setLoopHook] = useState(false);
  const [cuts, setCuts] = useState<HookCut[]>([]);
  const [note, setNote] = useState("");
  const [format, setFormat] = useState<"markdown" | "json">("markdown");
  const [status, setStatus] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const pickerRef = useRef<HTMLInputElement>(null);
  const report = duration > 0 ? analyzeHookPacing(duration, cuts) : null;
  const hookEnd = Math.min(3, duration);
  const output = report ? exportHookChecklist(report, format) : "";

  useEffect(() => {
    if (!source) return;
    return () => URL.revokeObjectURL(source.url);
  }, [source]);

  // Check on animation frames so hook looping isn't limited by sparse timeupdate events.
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const update = () => {
      const video = videoRef.current;
      if (video) {
        if (loopHook && hookEnd > 0 && video.currentTime >= hookEnd) video.currentTime = 0;
        setTime(video.currentTime);
      }
      frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [playing, loopHook, hookEnd]);

  function loadVideo(file: File) {
    if (!/\.(mp4|webm|mov)$/i.test(file.name) && !["video/mp4", "video/webm", "video/quicktime"].includes(file.type)) {
      setStatus("Choose an MP4, WebM, or MOV video.");
      return;
    }
    videoRef.current?.pause();
    setSource({ url: URL.createObjectURL(file), name: file.name });
    setDuration(0);
    setTime(0);
    setCuts([]);
    setNote("");
    setPlaying(false);
    setLoopHook(false);
    setStatus("Video stays on your device. Mark each visual change as you watch.");
  }

  useIncomingPayload(incomingPayload, ({ kind, file }) => {
    if (kind === "video" && file) loadVideo(file);
  });

  function seek(next: number) {
    const video = videoRef.current;
    if (!video || !duration) return;
    video.currentTime = Math.max(0, Math.min(loopHook ? hookEnd : duration, next));
    setTime(video.currentTime);
  }

  async function play() {
    const video = videoRef.current;
    if (!video || !duration) return;
    if (!video.paused) video.pause();
    else {
      if (video.ended || (loopHook && video.currentTime >= hookEnd)) seek(0);
      try { await video.play(); }
      catch { setStatus("Playback could not start. Try another browser-compatible video."); }
    }
  }

  function markCut() {
    const current = Math.round((videoRef.current?.currentTime ?? 0) * 1000) / 1000;
    if (!duration || current <= 0 || current >= duration) {
      setStatus("Mark a visual change after the opening frame and before the video ends.");
      return;
    }
    setCuts((previous) => {
      if (previous.some((cut) => cut.time === current)) return previous;
      return [...previous, { time: current, note: note.trim() }].sort((a, b) => a.time - b.time);
    });
    setNote("");
    setStatus(`Visual change marked at ${formatHookTime(current)}.`);
  }

  const handleShortcut = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target;
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || !duration
      || (target instanceof HTMLElement && (target.isContentEditable || target.closest("input, textarea, select, video")
        || (event.code === "Space" && target.closest("button, a"))))) return;
    if (event.code === "Space" || event.key.toLowerCase() === "c") {
      event.preventDefault();
      markCut();
    }
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleShortcut(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(output);
      setStatus("Edit checklist copied.");
      onRunComplete?.();
    } catch { setStatus("Clipboard unavailable. Copy the report preview or download it."); }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([output], { type: format === "json" ? "application/json" : "text/markdown;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `hook-retention-checklist.${format === "json" ? "json" : "md"}`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus("Edit checklist downloaded.");
    onRunComplete?.();
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 text-ink sm:px-6 lg:px-8">
      <header className="flex items-start gap-3">
        <div className="rounded-xl border border-hairline bg-surface p-2.5 text-butter"><Scissors size={22} aria-hidden="true" /></div>
        <div><h1 className="tracking-display text-xl font-semibold sm:text-2xl">3-Second Hook &amp; Cut-Pacing Analyzer</h1>
          <p className="mt-1 text-sm text-ink-muted">Review a local draft and mark cuts, B-roll, text pops, or zooms. Zero uploads.</p></div>
      </header>
      <p role="status" className="empty:sr-only text-sm text-ink-muted">{status}</p>
      <div className="grid items-start gap-5 lg:grid-cols-[1.2fr_1fr]">
        <section className={panel} aria-labelledby="hook-video-heading">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 id="hook-video-heading" className="font-semibold">Draft video</h2>
            <button className={button} onClick={() => pickerRef.current?.click()}><Upload size={14} />{source ? "Replace video" : "Open video"}</button>
            <input ref={pickerRef} type="file" hidden accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov" aria-label="Open local video"
              onChange={(event) => { const file = event.target.files?.[0]; if (file) loadVideo(file); event.target.value = ""; }} />
          </div>
          {source ? <>
            <video key={source.url} ref={videoRef} src={source.url} playsInline preload="auto" aria-label={source.name}
              className="max-h-[50vh] min-h-48 w-full rounded-xl bg-black object-contain"
              onLoadedMetadata={(event) => {
                const value = event.currentTarget.duration;
                if (Number.isFinite(value) && value > 0) setDuration(value);
                else setStatus("This file has no usable duration. Try another video.");
              }}
              onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
              onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
              onEnded={() => {
                setPlaying(false);
                if (loopHook) { seek(0); void play(); }
              }}
              onError={() => { setDuration(0); setPlaying(false); setStatus("Could not decode this video. MOV support depends on your browser and codec; try MP4 or WebM."); }} />
            <p className="mt-2 truncate text-xs text-ink-muted" title={source.name}>{source.name}</p>
          </> : <div className="flex min-h-48 items-center justify-center gap-3 rounded-xl border border-dashed border-hairline-strong bg-canvas p-5 text-sm text-ink-muted"
            onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const file = event.dataTransfer.files[0]; if (file) loadVideo(file); }}>
            <Film size={22} aria-hidden="true" />Open or drop an MP4, WebM, or MOV.
          </div>}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button className={button} disabled={!duration} onClick={() => { videoRef.current?.pause(); seek(time - 0.05); }}>−0.05s</button>
            <button className={button} disabled={!duration} onClick={() => void play()}>{playing ? <Pause size={14} /> : <Play size={14} />}{playing ? "Pause" : "Play"}</button>
            <button className={button} disabled={!duration} onClick={() => { videoRef.current?.pause(); seek(time + 0.05); }}>+0.05s</button>
            <span className="font-mono text-xs text-ink-muted">{formatHookTime(time)} / {formatHookTime(duration)}</span>
          </div>
          <p className="mt-2 text-xs text-ink-muted">Step by 0.05s for close inspection (not codec frame boundaries).</p>
          <div className="mt-4 rounded-xl border border-hairline bg-canvas p-3">
            <h3 className="text-sm font-semibold text-butter">0–3s Hook Window</h3>
            <input type="range" min={0} max={hookEnd || 3} step={0.01} value={Math.min(time, hookEnd)} disabled={!duration}
              aria-label="Scrub 0–3 second hook window" className="mt-3 w-full accent-butter" onChange={(event) => seek(Number(event.target.value))} />
            <label className="mt-2 flex items-center gap-2 text-xs"><input type="checkbox" checked={loopHook} disabled={!duration}
              onChange={(event) => { setLoopHook(event.target.checked); if (event.target.checked) seek(0); }} />Loop first {hookEnd ? hookEnd.toFixed(2) : "3"} seconds</label>
          </div>
          <label className="mt-4 flex flex-col gap-1 text-xs font-medium">Note for next mark
            <input className={field} value={note} onChange={(event) => setNote(event.target.value)} placeholder="B-roll switch, text pop, camera zoom…" /></label>
          <button className={`${primary} mt-3 w-full`} disabled={!duration} onClick={markCut} aria-keyshortcuts="C Space"><Scissors size={15} />Mark Cut / Visual Change</button>
          <p className="mt-2 text-xs text-ink-muted">C / Space marks a change while watching. Shortcuts pause while editing or using controls.</p>
        </section>

        <section className={panel} aria-labelledby="hook-score-heading">
          <h2 id="hook-score-heading" className="font-semibold">Pacing scorecard</h2>
          <p className="mt-2 text-sm text-ink-muted">{report ? `${report.score}/100 · ${report.grade}` : "Load a video to begin."}</p>
          <p className="mt-1 text-xs text-ink-muted">Editorial heuristic based on your manual marks, not a retention prediction. Unmarked changes appear static.</p>
          <dl className="mt-4 grid grid-cols-2 gap-3">
            {[["First-3s Cuts", report?.hookWindow.cutCount], ["Avg Shot Length", report ? `${report.averageShotLength.toFixed(2)}s` : null],
              ["Cuts/Min", report?.cutsPerMinute.toFixed(1)], ["Longest Static Gap", report ? `${report.longestStaticStretch.duration.toFixed(2)}s` : null]].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-hairline bg-canvas p-3"><dt className="text-xs text-ink-muted">{label}</dt><dd className="mt-1 text-xl font-semibold">{value ?? "—"}</dd></div>
            ))}
          </dl>
          <h3 className="mt-5 text-sm font-semibold">Actionable tightening tips</h3>
          <ul className="mt-2 space-y-2 text-sm text-ink-muted">{report?.checklist.map((item, i) => <li key={i}>
            <button className="mr-2 font-mono text-xs text-butter underline" onClick={() => { setLoopHook(false); if (videoRef.current) { videoRef.current.currentTime = item.time; setTime(item.time); } }}>{formatHookTime(item.time)}</button>{item.text}
          </li>)}</ul>
          {report && <p className="mt-4 text-xs text-ink-muted">ASL = duration ÷ (cuts + 1). CPM = cuts ÷ minutes. Score weights: early changes 40%, ASL 30%, avoiding &gt;4s gaps 30%. Opening/end marks do not count as cuts.</p>}
        </section>
      </div>

      <section className={panel} aria-labelledby="hook-timeline-heading">
        <h2 id="hook-timeline-heading" className="font-semibold">Visual pacing timeline</h2>
        <p className="mt-1 text-xs text-ink-muted">Butter: hook zone · Amber: &gt;4s without a marked change · Red: &gt;8s. Disable hook loop to scrub the full draft.</p>
        <div className="relative mt-4 h-10 overflow-hidden rounded-lg border border-hairline bg-canvas">
          {duration > 0 && <>
            <div className="absolute inset-y-0 left-0 bg-butter/40" style={{ width: `${hookEnd / duration * 100}%` }} />
            {report?.slowStretches.map((gap) => <div key={gap.start} title={`${formatHookTime(gap.start)}–${formatHookTime(gap.end)}: ${gap.duration.toFixed(2)}s static`}
              className={`absolute inset-y-0 border-x ${gap.duration > 8 ? "border-red-500 bg-red-500/40" : "border-amber-500 bg-amber-500/40"}`}
              style={{ left: `${gap.start / duration * 100}%`, width: `${gap.duration / duration * 100}%` }} />)}
            {cuts.map((cut) => <button key={cut.time} aria-label={`Seek to cut ${formatHookTime(cut.time)}`} title={cut.note || "Visual change"}
              className="absolute inset-y-0 z-10 w-2 -translate-x-1/2 border-x border-canvas bg-ink focus-visible:outline-2 focus-visible:outline-butter"
              style={{ left: `${cut.time / duration * 100}%` }} onClick={() => seek(cut.time)} />)}
            <span className="pointer-events-none absolute inset-y-0 z-20 w-0.5 bg-butter" style={{ left: `${time / duration * 100}%` }} />
          </>}
        </div>
        <input type="range" min={0} max={duration || 1} step={0.01} value={time} disabled={!duration} className="mt-2 w-full" aria-label="Scrub full pacing timeline" onChange={(event) => seek(Number(event.target.value))} />
        <ol className="mt-4 max-h-72 space-y-2 overflow-y-auto">
          {cuts.map((cut, index) => <li key={cut.time} className="flex items-center gap-2 rounded-lg border border-hairline bg-canvas p-2">
            <button className={button} onClick={() => seek(cut.time)}>{formatHookTime(cut.time)}</button>
            <input className={`${field} flex-1`} aria-label={`Cut ${index + 1} note`} placeholder="Visual change note" value={cut.note}
              onChange={(event) => setCuts((current) => current.map((item) => item.time === cut.time ? { ...item, note: event.target.value } : item))} />
            <button className={button} aria-label={`Delete cut ${index + 1}`} onClick={() => setCuts((current) => current.filter((item) => item.time !== cut.time))}><Trash2 size={14} /></button>
          </li>)}
        </ol>
        {!cuts.length && <p className="mt-3 text-sm text-ink-muted">No cuts marked yet. Watch the whole draft for a complete pacing report.</p>}
      </section>

      <section className={panel} aria-labelledby="hook-export-heading">
        <h2 id="hook-export-heading" className="font-semibold">Edit checklist</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <select className={field} aria-label="Checklist export format" value={format} onChange={(event) => setFormat(event.target.value as "markdown" | "json")}><option value="markdown">Markdown</option><option value="json">JSON</option></select>
          <button className={primary} disabled={!report} onClick={() => void copy()}><Clipboard size={14} />Copy checklist</button>
          <button className={button} disabled={!report} onClick={download}><Download size={14} />Download checklist</button>
        </div>
        <textarea className={`${field} mt-3 min-h-48 w-full font-mono text-xs`} readOnly value={output} aria-label="Edit checklist preview" placeholder="Your timestamped report appears here." />
      </section>
    </div>
  );
}
