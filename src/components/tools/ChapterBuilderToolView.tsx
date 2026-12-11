"use client";

import Image from "next/image";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  Camera, CheckCircle2, CircleAlert, Clipboard, Download, Film,
  ListVideo, Pause, Play, Plus, Trash2, Upload,
} from "lucide-react";
import {
  formatChapterCsv, formatChapterTime, formatChapterVtt, formatPodcastChapters,
  formatYouTubeDescription, parseChapterList, parseChapterTime, sortChapters,
  validateYouTubeChapters, type Chapter,
} from "@/lib/chapter-builder";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

interface ChapterRow {
  id: string;
  time: string;
  title: string;
  still?: { url: string; source: string; start: number };
}

const panel = "min-w-0 rounded-2xl border border-hairline bg-surface p-4 sm:p-5";
const field = "min-w-0 rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-butter";
const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-hairline-strong px-3 py-2 text-xs font-semibold hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";
const primary = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg bg-butter px-3 py-2 text-xs font-semibold text-butter-ink hover:bg-butter-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";

function makeRow(start: number, title: string): ChapterRow {
  return { id: crypto.randomUUID(), time: formatChapterTime(start), title };
}

function downloadFile(content: string | Blob, filename: string, mime?: string) {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type: mime }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function captureStill(source: string, time: number, signal: AbortSignal): Promise<string> {
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;

  try {
    await new Promise<void>((resolve, reject) => {
      const stop = (error?: Error) => {
        window.clearTimeout(timeout);
        signal.removeEventListener("abort", abort);
        video.onloadedmetadata = video.onloadeddata = video.onseeked = video.onerror = null;
        if (error) reject(error);
        else resolve();
      };
      const abort = () => stop(new Error("Capture cancelled."));
      const timeout = window.setTimeout(() => stop(new Error("Video frame timed out.")), 12000);
      const frameReady = () => {
        if (!video.seeking && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) stop();
      };

      video.onloadeddata = video.onseeked = frameReady;
      video.onerror = () => stop(new Error("Video frame could not be decoded."));
      video.onloadedmetadata = () => {
        if (time > 0) video.currentTime = time;
        frameReady();
      };
      signal.addEventListener("abort", abort, { once: true });
      if (signal.aborted) abort();
      else video.src = source;
    });

    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const context = canvas.getContext("2d");
    if (!context || !video.videoWidth) throw new Error("Video frame unavailable.");
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.88);
  } finally {
    video.removeAttribute("src");
    video.load();
  }
}

export function ChapterBuilderToolView({
  incomingPayload,
  shortcutsEnabled,
  onRunComplete,
}: {
  incomingPayload?: IncomingPayload | null;
  shortcutsEnabled: boolean;
  onRunComplete: () => void;
}) {
  const [rows, setRows] = useState<ChapterRow[]>([]);
  const [source, setSource] = useState<{ url: string; name: string } | null>(null);
  const [videoDuration, setVideoDuration] = useState<number | null>(null);
  const [manualDuration, setManualDuration] = useState("");
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [paste, setPaste] = useState("");
  const [intro, setIntro] = useState("");
  const [outro, setOutro] = useState("");
  const [status, setStatus] = useState("");
  const [capturing, setCapturing] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const pickerRef = useRef<HTMLInputElement>(null);
  const manualTime = useRef(0);
  const captureRef = useRef<AbortController | null>(null);

  const chapters = rows.map((row) => ({ ...row, start: parseChapterTime(row.time) }));
  const timed = chapters.filter((chapter): chapter is typeof chapter & Chapter => chapter.start !== null);
  const sorted = sortChapters(timed);
  const manualEnd = parseChapterTime(manualDuration);
  const duration = source ? videoDuration : manualEnd && manualEnd > 0 ? manualEnd : null;
  const timelineEnd = duration ?? Math.max(60, (sorted.at(-1)?.start ?? 0) + 10);
  const playhead = Math.min(time, timelineEnd);
  const canSeek = !source || videoDuration !== null;
  const issues = validateYouTubeChapters(chapters, duration);
  const segmentStarts = sorted.filter(({ start }, index) =>
    start < timelineEnd && start !== sorted[index - 1]?.start
  );
  const canCopy = Boolean(rows.length && timed.length === rows.length && timed.every(({ title }) => title.trim()));
  const canExport = canCopy && sorted.every(({ start }, index) =>
    start !== sorted[index - 1]?.start && (duration === null || start < duration)
  );
  const canVtt = canExport && duration !== null && duration - sorted[sorted.length - 1].start >= 0.001;
  const description = formatYouTubeDescription(timed, intro, outro);

  useEffect(() => {
    return () => {
      captureRef.current?.abort();
      if (source) URL.revokeObjectURL(source.url);
    };
  }, [source]);

  useEffect(() => {
    if (source || !playing) return;
    let previous = performance.now();
    let frame = 0;
    function tick(now: number) {
      const next = Math.min(timelineEnd, manualTime.current + (now - previous) / 1000);
      manualTime.current = next;
      setTime(next);
      previous = now;
      if (next < timelineEnd) frame = requestAnimationFrame(tick);
      else setPlaying(false);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, source, timelineEnd]);

  function loadVideo(file: File | null) {
    captureRef.current?.abort();
    captureRef.current = null;
    setCapturing(null);
    setPlaying(false);
    setVideoDuration(null);
    manualTime.current = 0;
    setTime(0);
    setRows((current) => current.map((row) => ({ ...row, still: undefined })));
    setSource(file ? { name: file.name, url: URL.createObjectURL(file) } : null);
    setStatus("");
  }

  useIncomingPayload(incomingPayload, ({ kind, file }) => {
    if (kind === "video" && file) loadVideo(file);
  });

  function seek(seconds: number) {
    if (!canSeek) return;
    const next = Math.max(0, Math.min(seconds, timelineEnd));
    if (videoRef.current) videoRef.current.currentTime = next;
    else manualTime.current = next;
    setTime(next);
  }

  function togglePlayback() {
    if (!canSeek) return;
    const video = videoRef.current;
    if (video) {
      if (video.paused) void video.play().catch(() => setStatus("The video could not play in this browser."));
      else video.pause();
      return;
    }
    if (!playing && playhead >= timelineEnd) seek(0);
    setPlaying(!playing);
  }

  function markChapter() {
    if (!canSeek) return;
    const at = Math.floor(videoRef.current?.currentTime ?? Math.min(manualTime.current, timelineEnd));
    if (duration !== null && at >= duration) {
      setStatus("Move the playhead before the end to mark a chapter.");
      return;
    }
    if (timed.some(({ start }) => start === at)) {
      setStatus(`A chapter already starts at ${formatChapterTime(at)}.`);
      return;
    }
    const row = makeRow(at, at === 0 ? "Intro" : `Chapter ${rows.length + 1}`);
    setRows((current) => [...current, row]);
    setStatus(`Chapter marked at ${row.time}.`);
  }

  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (!shortcutsEnabled || event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey || event.altKey ||
      (event.target instanceof HTMLElement && (event.target.isContentEditable ||
        event.target.closest("input, textarea, select, video, [role=textbox]")))) return;

    const key = event.key.toLowerCase();
    if (key === " " && !(event.target instanceof Element && event.target.closest("button, a"))) {
      event.preventDefault();
      if (!event.repeat) togglePlayback();
    } else if (key === "j" || key === "l") {
      event.preventDefault();
      seek((videoRef.current?.currentTime ?? playhead) + (key === "j" ? -5 : 5));
    } else if (key === "m" && !event.repeat) {
      event.preventDefault();
      markChapter();
    }
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onShortcut(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  function updateRow(id: string, changes: Partial<ChapterRow>) {
    setRows((current) => current.map((row) => row.id === id ? { ...row, ...changes } : row));
  }

  function autoFix() {
    const ordered = sortChapters(chapters).map<ChapterRow>(({ id, time, title, still }) => ({ id, time, title, still }));
    if (parseChapterTime(ordered[0]?.time ?? "") !== 0) ordered.unshift(makeRow(0, "Intro"));
    else ordered[0] = { ...ordered[0], time: "00:00" };
    setRows(ordered);
    setStatus("Sorted chapters and set the first timestamp to 00:00.");
  }

  function importChapters() {
    const imported = parseChapterList(paste);
    if (!imported.length) {
      setStatus("No timestamps found. Try one chapter per line using MM:SS or H:MM:SS.");
      return;
    }
    setRows((current) => [...current, ...imported.map(({ start, title }) => makeRow(start, title))]);
    setPaste("");
    setStatus(`Imported ${imported.length} ${imported.length === 1 ? "chapter" : "chapters"}.`);
  }

  async function capture(row: ChapterRow, start: number) {
    if (!source || captureRef.current) return;
    const controller = new AbortController();
    captureRef.current = controller;
    setCapturing(row.id);
    try {
      const url = await captureStill(source.url, start, controller.signal);
      if (!controller.signal.aborted) {
        updateRow(row.id, { still: { url, source: source.url, start } });
        setStatus(`Thumbnail captured at ${formatChapterTime(start)}.`);
      }
    } catch {
      if (!controller.signal.aborted) setStatus("Could not capture a frame at this timestamp.");
    } finally {
      if (captureRef.current === controller) {
        captureRef.current = null;
        setCapturing(null);
      }
    }
  }

  async function copyDescription() {
    try {
      await navigator.clipboard.writeText(description);
      setStatus("YouTube description copied.");
      onRunComplete();
    } catch {
      setStatus("Clipboard access is unavailable. Select and copy the description preview.");
    }
  }

  function exportFile(format: "vtt" | "json" | "csv") {
    if (!canExport) return;
    if (format === "vtt") {
      if (!canVtt || duration === null) return;
      downloadFile(formatChapterVtt(sorted, duration), "chapters.vtt", "text/vtt;charset=utf-8");
    } else if (format === "json") {
      downloadFile(formatPodcastChapters(sorted), "chapters.json", "application/json+chapters");
    } else {
      downloadFile(formatChapterCsv(sorted, duration), "chapter-markers.csv", "text/csv;charset=utf-8");
    }
    setStatus(`Downloaded ${format.toUpperCase()} chapters.`);
    onRunComplete();
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 text-ink sm:px-6 lg:px-8">
      <header className="flex items-start gap-3">
        <div className="rounded-xl border border-hairline bg-surface p-2.5 text-butter">
          <ListVideo size={22} aria-hidden="true" />
        </div>
        <div>
          <h1 className="tracking-display text-xl font-semibold sm:text-2xl">YouTube Chapters &amp; Timestamp Builder</h1>
          <p className="mt-1 text-sm text-ink-muted">Mark a local video or build chapters on a manual timeline.</p>
        </div>
      </header>

      <p role="status" className="empty:sr-only text-sm text-sage">{status}</p>

      <div className="grid items-start gap-5 lg:grid-cols-[1.1fr_1fr]">
        <section className={panel} aria-labelledby="chapter-timeline-heading">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 id="chapter-timeline-heading" className="font-semibold">Timeline</h2>
            <div className="flex flex-wrap gap-2">
              <button className={button} onClick={() => pickerRef.current?.click()}>
                <Upload size={14} /> {source ? "Replace video" : "Open video"}
              </button>
              {source && <button className={button} onClick={() => loadVideo(null)}>Use manual timeline</button>}
              <input
                ref={pickerRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                aria-label="Open local video"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) loadVideo(file);
                  event.target.value = "";
                }}
              />
            </div>
          </div>

          {source ? (
            <>
              <div className="overflow-hidden rounded-xl border border-hairline bg-black">
                <video
                  key={source.url}
                  ref={videoRef}
                  src={source.url}
                  aria-label={source.name}
                  playsInline
                  preload="auto"
                  className="aspect-video max-h-[50vh] w-full object-contain"
                  onDurationChange={(event) => {
                    const seconds = event.currentTarget.duration;
                    setVideoDuration(Number.isFinite(seconds) && seconds > 0 ? seconds : null);
                  }}
                  onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
                  onPlay={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                  onEnded={() => setPlaying(false)}
                  onError={() => {
                    loadVideo(null);
                    setStatus("This video could not be decoded. Try a browser-compatible codec or use the manual timeline.");
                  }}
                />
              </div>
              <p className="mt-2 truncate text-xs text-ink-muted" title={source.name}>{source.name}</p>
            </>
          ) : (
            <div
              className="bg-dot-grid flex flex-wrap items-center justify-between gap-4 rounded-xl border border-dashed border-hairline-strong bg-canvas p-4 sm:p-5"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                const file = event.dataTransfer.files[0];
                if (file && (file.type.startsWith("video/") || /\.(mp4|webm|mov)$/i.test(file.name))) loadVideo(file);
                else setStatus("Drop a local video file to load it.");
              }}
            >
              <div className="flex items-center gap-3">
                <Film className="text-butter" size={22} aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold">Manual timeline</p>
                  <p className="text-xs text-ink-muted">Drop an MP4, WebM, or MOV to sync video.</p>
                </div>
              </div>
              <label className="flex flex-col gap-1 text-xs font-medium">
                Total duration
                <input
                  className={`${field} w-32 font-mono`}
                  value={manualDuration}
                  aria-invalid={Boolean(manualDuration.trim()) && duration === null}
                  placeholder="MM:SS"
                  onChange={(event) => {
                    const next = parseChapterTime(event.target.value);
                    if (next && manualTime.current > next) {
                      manualTime.current = next;
                      setTime(next);
                    }
                    setManualDuration(event.target.value);
                  }}
                />
              </label>
            </div>
          )}

          <div className="mt-4">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium">YouTube scrubber preview</span>
              <span className="font-mono tabular-nums text-ink-muted">
                {formatChapterTime(playhead)} / {formatChapterTime(timelineEnd)}
              </span>
            </div>
            <div className="relative mt-2 flex h-5 items-stretch gap-px rounded-md bg-canvas" aria-label="Chapter segments">
              {(segmentStarts[0]?.start ?? timelineEnd) > 0 && (
                <div
                  className="shrink-0 rounded-sm bg-surface-elevated"
                  style={{ flex: (segmentStarts[0]?.start ?? timelineEnd) / timelineEnd }}
                />
              )}
              {segmentStarts.map((chapter, index) => {
                const length = (segmentStarts[index + 1]?.start ?? timelineEnd) - chapter.start;
                const label = `${formatChapterTime(chapter.start)} · ${chapter.title.trim() || "Untitled chapter"}`;
                const progress = Math.min(100, Math.max(0, (playhead - chapter.start) / length * 100));
                return (
                  <button
                    key={chapter.id}
                    type="button"
                    title={label}
                    aria-label={`Seek to ${label}`}
                    disabled={!canSeek}
                    className="min-w-0 rounded-sm bg-surface-elevated hover:brightness-125 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-butter"
                    style={{
                      flex: length / timelineEnd,
                      backgroundImage: `linear-gradient(to right, var(--accent-butter) ${progress}%, transparent ${progress}%)`,
                    }}
                    onClick={() => seek(chapter.start)}
                  />
                );
              })}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 rounded bg-ink"
                style={{ left: `${playhead / timelineEnd * 100}%` }}
              />
            </div>
            <input
              type="range"
              aria-label="Scrub timeline"
              aria-valuetext={formatChapterTime(playhead)}
              className="mt-2 w-full"
              min={0}
              max={timelineEnd}
              step="any"
              disabled={!canSeek}
              value={playhead}
              onChange={(event) => seek(Number(event.target.value))}
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button className={button} onClick={() => seek(playhead - 5)} disabled={!canSeek} aria-keyshortcuts="J">−5 sec</button>
            <button className={button} onClick={togglePlayback} disabled={!canSeek} aria-keyshortcuts="Space">
              {playing ? <Pause size={14} /> : <Play size={14} />} {playing ? "Pause" : "Play"}
            </button>
            <button className={button} onClick={() => seek(playhead + 5)} disabled={!canSeek} aria-keyshortcuts="L">+5 sec</button>
            <button className={`${primary} sm:ml-auto`} onClick={markChapter} disabled={!canSeek} aria-keyshortcuts="M">
              <Plus size={15} /> Mark chapter
            </button>
          </div>
          <p className="mt-3 text-xs text-ink-muted">
            <kbd className="kbd-chip rounded px-1">Space</kbd> play/pause
            {" · "}<kbd className="kbd-chip rounded px-1">J</kbd> / <kbd className="kbd-chip rounded px-1">L</kbd> seek
            {" · "}<kbd className="kbd-chip rounded px-1">M</kbd> mark
          </p>
        </section>

        <section className={panel} aria-labelledby="chapter-rows-heading">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 id="chapter-rows-heading" className="font-semibold">Chapters <span className="ml-1 text-xs text-ink-muted">{rows.length}</span></h2>
            <button className={button} onClick={autoFix}>Auto-Fix Sort &amp; 00:00</button>
          </div>
          <div
            aria-live="polite"
            className={`rounded-xl border p-3 text-sm ${issues.length ? "border-hairline-strong bg-canvas" : "border-sage-border bg-sage-bg text-sage"}`}
          >
            <p className="flex items-center gap-2 font-semibold">
              {issues.length ? <CircleAlert size={16} className="text-butter" /> : <CheckCircle2 size={16} />}
              {issues.length ? "YouTube chapter rules" : "Chapters meet YouTube rules"}
            </p>
            {issues.length > 0 && (
              <ul className="mt-2 list-disc space-y-1 pl-6 text-xs text-ink-muted">
                {issues.map((issue) => <li key={issue}>{issue}</li>)}
              </ul>
            )}
          </div>

          {chapters.length ? (
            <ol className="mt-4 space-y-2">
              {chapters.map((chapter, index) => {
                const { id, start, still, time, title } = chapter;
                const canJump = canSeek && start !== null && start <= timelineEnd;
                const canCapture = source && videoDuration !== null && start !== null && start < videoDuration;
                const thumbnail = still && still.source === source?.url && still.start === start ? still.url : null;
                const name = `Chapter ${index + 1}`;
                return (
                  <li key={id} className="rounded-xl border border-hairline bg-canvas p-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        className={`${button} px-2`}
                        aria-label={`Seek to ${name.toLowerCase()}`}
                        title="Seek to chapter"
                        onClick={() => { if (start !== null) seek(start); }}
                        disabled={!canJump}
                      >
                        <Play size={13} />
                      </button>
                      <input
                        className={`${field} w-[5.5rem] px-2 font-mono`}
                        aria-label={`${name} timestamp`}
                        aria-invalid={start === null}
                        placeholder="MM:SS"
                        value={time}
                        onChange={(event) => updateRow(id, { time: event.target.value })}
                        onBlur={() => { if (start !== null) updateRow(id, { time: formatChapterTime(start) }); }}
                      />
                      <input
                        className={`${field} min-w-24 flex-1`}
                        aria-label={`${name} title`}
                        placeholder={`${name} title`}
                        value={title}
                        onChange={(event) => updateRow(id, { title: event.target.value })}
                      />
                      <button
                        className={`${button} px-2`}
                        disabled={!canCapture || capturing !== null}
                        aria-label={`Capture thumbnail for ${name.toLowerCase()}`}
                        title="Capture thumbnail"
                        onClick={() => { if (start !== null) void capture(chapter, start); }}
                      >
                        <Camera size={15} />
                      </button>
                      <button
                        className={`${button} px-2`}
                        aria-label={`Delete ${name.toLowerCase()}`}
                        title="Delete chapter"
                        onClick={() => setRows((current) => current.filter((row) => row.id !== id))}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                    {capturing === id && <p className="mt-2 text-xs text-ink-muted">Capturing frame…</p>}
                    {thumbnail && (
                      <a
                        className="mt-2 inline-flex items-center gap-2 rounded-lg text-xs font-semibold text-ink-muted hover:text-ink"
                        href={thumbnail}
                        download={`chapter-${formatChapterTime(start ?? 0).replaceAll(":", "-")}.jpg`}
                      >
                        <Image src={thumbnail} alt="" width={96} height={54} unoptimized className="h-[54px] w-24 rounded-md bg-black object-contain" />
                        <Download size={14} /> Download still
                      </a>
                    )}
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="mt-4 rounded-lg border border-dashed border-hairline-strong p-4 text-sm text-ink-muted">
              Mark a chapter at the playhead or import a timestamp list below.
            </p>
          )}
        </section>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_1.4fr]">
        <section className={panel} aria-labelledby="chapter-import-heading">
          <h2 id="chapter-import-heading" className="font-semibold">Import timestamps</h2>
          <p className="mt-1 text-xs text-ink-muted">Paste one chapter per line. Imported chapters are added to the list.</p>
          <textarea
            aria-labelledby="chapter-import-heading"
            className={`${field} mt-3 min-h-32 w-full resize-y font-mono`}
            placeholder={"[0:00] Intro\n• 0:24 — Setup\nWrap-up (1:08)"}
            value={paste}
            onChange={(event) => setPaste(event.target.value)}
          />
          <button className={`${button} mt-2`} onClick={importChapters} disabled={!paste.trim()}>
            <Clipboard size={14} /> Import chapters
          </button>
        </section>

        <section className={panel} aria-labelledby="chapter-export-heading">
          <h2 id="chapter-export-heading" className="font-semibold">Description &amp; exports</h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs font-medium">
              Intro text <span className="sr-only">(optional)</span>
              <textarea className={field} rows={2} value={intro} onChange={(event) => setIntro(event.target.value)} placeholder="Optional text above chapters" />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium">
              Outro text <span className="sr-only">(optional)</span>
              <textarea className={field} rows={2} value={outro} onChange={(event) => setOutro(event.target.value)} placeholder="Optional text below chapters" />
            </label>
          </div>
          <label className="mt-3 flex flex-col gap-1 text-xs font-medium">
            YouTube description preview
            <textarea
              className={`${field} min-h-24 w-full resize-y font-mono`}
              value={description}
              readOnly
              placeholder="Your timestamp block appears here"
            />
          </label>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className={primary} onClick={() => void copyDescription()} disabled={!canCopy}>
              <Clipboard size={14} /> Copy YouTube Description Block
            </button>
            <button className={button} onClick={() => exportFile("vtt")} disabled={!canVtt}>
              <Download size={14} /> WebVTT chapters
            </button>
            <button className={button} onClick={() => exportFile("json")} disabled={!canExport}>
              <Download size={14} /> Podcast JSON
            </button>
            <button className={button} onClick={() => exportFile("csv")} disabled={!canExport}>
              <Download size={14} /> Premiere / Resolve CSV
            </button>
          </div>
          {canExport && duration === null && <p className="mt-2 text-xs text-ink-muted">Set the total duration to export WebVTT.</p>}
          <p className="mt-2 text-xs text-ink-muted">CSV uses elapsed timestamps for marker lists and CSV-compatible editing workflows.</p>
        </section>
      </div>
    </div>
  );
}
