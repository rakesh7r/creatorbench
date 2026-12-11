"use client";

import { useMemo, useRef, useState } from "react";
import { Copy, Download, Search, Upload } from "lucide-react";
import { cleanTranscript, findSoundbites, parseTranscript } from "@/lib/yt-transcript-cleaner";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

const DEMO = `0:00
[Music]
0:05
A strong hook makes a clear promise.
Give the viewer a reason
0:12
to stay for the next thirty seconds. Show the payoff early.
0:21
Cut any line that repeats the promise. Use an example to make the idea stick.
1:04
When you find a soundbite, save its timestamp for your edit. [Applause]
2:08
Read your closing line aloud. End with one next step.`;

const panel = "min-w-0 overflow-hidden rounded-[6px] border border-hairline bg-surface";
const panelHeader = "flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-3.5 py-2.5";
const field = "rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-ink focus-visible:outline-2 focus-visible:outline-butter";
const buttonBase = "inline-flex min-h-8 items-center justify-center gap-1.5 rounded-[4px] border px-3 py-1.5 font-mono text-[11.5px] focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-40";
const button = `${buttonBase} border-hairline text-ink hover:border-butter`;
const primaryButton = `${buttonBase} border-butter bg-butter text-butter-ink hover:bg-butter-hover`;
const editor = "block h-64 w-full resize-y bg-canvas p-4 text-[13.5px] leading-[1.65] text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-butter";
const timeLink = "inline-flex rounded-[4px] border border-hairline bg-canvas px-2 py-1 font-mono text-xs text-ink hover:border-butter focus-visible:outline-2 focus-visible:outline-butter";

function getYouTubeId(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    let id: string | null = null;
    if (url.hostname === "youtu.be") {
      id = url.pathname.split("/")[1];
    } else if (["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname)) {
      id = url.pathname === "/watch"
        ? url.searchParams.get("v")
        : (/^\/(?:shorts|live)\/([^/]+)/.exec(url.pathname)?.[1] ?? null);
    }
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

function formatDuration(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function YtTranscriptCleanerToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}) {
  const [raw, setRaw] = useState("");
  const [stripTimestamps, setStripTimestamps] = useState(true);
  const [removeCues, setRemoveCues] = useState(true);
  const [mergeParagraphs, setMergeParagraphs] = useState(true);
  const [sentencesPerParagraph, setSentencesPerParagraph] = useState(4);
  const [keepSections, setKeepSections] = useState(false);
  const [sectionMinutes, setSectionMinutes] = useState("2");
  const [query, setQuery] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [status, setStatus] = useState("");
  const sourceRevision = useRef(0);

  const parsed = useMemo(() => parseTranscript(raw), [raw]);
  const result = useMemo(() => cleanTranscript(parsed, {
    stripTimestamps,
    removeCues,
    mergeParagraphs,
    sentencesPerParagraph,
    sectionMinutes: keepSections ? Number(sectionMinutes) : 0,
  }), [parsed, stripTimestamps, removeCues, mergeParagraphs, sentencesPerParagraph, keepSections, sectionMinutes]);
  const matches = useMemo(() => findSoundbites(result.entries, query), [result.entries, query]);
  const videoId = getYouTubeId(videoUrl.trim());

  function loadText(text: string, message = "") {
    sourceRevision.current += 1;
    setRaw(text);
    setStatus(message);
  }

  async function upload(file: File) {
    const revision = ++sourceRevision.current;
    if (!/\.(?:srt|vtt|txt)$/i.test(file.name)) {
      setStatus("Choose an .srt, .vtt, or .txt file.");
      return;
    }

    try {
      const text = await file.text();
      if (revision === sourceRevision.current) loadText(text, `Loaded ${file.name}.`);
    } catch {
      if (revision === sourceRevision.current) setStatus("Could not read this file. Try uploading it again.");
    }
  }

  useIncomingPayload(incomingPayload, ({ kind, file, text }) => {
    if (kind !== "text" && kind !== "subtitle") return;
    if (text !== undefined) loadText(text, file ? `Loaded ${file.name}.` : undefined);
    else if (file) void upload(file);
  });

  async function copy(text: string, isTranscript: boolean) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      setStatus("Could not access the clipboard. Select and copy the text manually.");
      return;
    }
    setStatus(isTranscript ? "Clean text copied." : "Timestamp copied.");
    if (isTranscript) onRunComplete?.();
  }

  function download(extension: "txt" | "md" | "srt") {
    const content = extension === "md" ? result.markdown : extension === "srt" ? result.srt : result.text;
    const type = extension === "md" ? "text/markdown" : "text/plain";
    const url = URL.createObjectURL(new Blob([content], { type: `${type};charset=utf-8` }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `clean-transcript.${extension}`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus(`Downloaded clean-transcript.${extension}.`);
    onRunComplete?.();
  }

  return (
    <div className="mx-auto w-full max-w-[1160px] space-y-5 px-5 py-7 text-ink lg:px-9">
      <header className="border-b border-hairline pb-5">
        <h1 className="text-[24px] font-bold tracking-display">YouTube Transcript &amp; SRT Cleaner</h1>
        <p className="mt-1 text-[13px] text-ink-muted">Clean pasted YouTube transcripts or subtitle files in your browser.</p>
      </header>

      <fieldset className="rounded-[6px] border border-hairline bg-surface px-3.5 pb-3.5">
        <legend className="px-1 text-[10.5px] uppercase tracking-[0.06em] text-ink-subtle">Cleanup options</legend>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 pt-1 text-[13px]">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={stripTimestamps} onChange={(event) => setStripTimestamps(event.target.checked)} className="accent-butter" />
            Strip timestamps
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={removeCues} onChange={(event) => setRemoveCues(event.target.checked)} className="accent-butter" />
            Remove [Music] / [Applause] tags
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={mergeParagraphs} onChange={(event) => setMergeParagraphs(event.target.checked)} className="accent-butter" />
              Merge into paragraphs
            </label>
            <label className="flex items-center gap-1.5 text-ink-muted">
              <select value={sentencesPerParagraph} disabled={!mergeParagraphs} onChange={(event) => setSentencesPerParagraph(Number(event.target.value))} className={`${field} w-auto disabled:opacity-40`}>
                {[3, 4, 5, 6].map((size) => <option key={size}>{size}</option>)}
              </select>
              sentences per paragraph
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={stripTimestamps && keepSections} disabled={!stripTimestamps} onChange={(event) => setKeepSections(event.target.checked)} className="accent-butter" />
              Keep section timestamps
            </label>
            <label className="flex items-center gap-1.5 text-ink-muted">
              Every
              <input type="number" min={1} value={sectionMinutes} disabled={!keepSections || !stripTimestamps} onChange={(event) => setSectionMinutes(event.target.value)} className={`${field} w-16 font-mono disabled:opacity-40`} />
              minutes
            </label>
          </div>
        </div>
      </fieldset>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section className={panel} aria-label="Transcript input">
          <div className={panelHeader}>
            <h2 className="text-[13px] font-semibold">Source transcript</h2>
            <div className="flex flex-wrap gap-2">
              <label className="cursor-pointer">
                <input
                  type="file"
                  accept=".srt,.vtt,.txt"
                  className="peer sr-only"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void upload(file);
                  }}
                />
                <span className={`${button} peer-focus-visible:outline-2 peer-focus-visible:outline-butter`}>
                  <Upload size={12} aria-hidden="true" /> Upload transcript
                </span>
              </label>
              <button type="button" className={button} onClick={() => loadText(DEMO)}>Load demo</button>
            </div>
          </div>
          <textarea aria-label="Source transcript" className={editor} value={raw} onChange={(event) => loadText(event.target.value)} placeholder="Paste a YouTube transcript or upload an .srt, .vtt, or .txt file." />
        </section>

        <section className={panel} aria-label="Clean transcript output">
          <div className={panelHeader}>
            <h2 className="text-[13px] font-semibold">Clean transcript</h2>
            <button type="button" className={primaryButton} disabled={!result.text} onClick={() => void copy(result.text, true)}>
              <Copy size={12} aria-hidden="true" /> Copy clean text
            </button>
          </div>
          <textarea aria-label="Clean transcript" readOnly className={editor} value={result.text} placeholder="Clean text will appear here." />
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline px-3.5 py-2.5">
            <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums text-ink-muted">
              <span>{result.wordCount.toLocaleString("en")} words</span>
              <span title="220 words per minute">{formatDuration(result.readingSeconds)} read</span>
              <span title="145 words per minute">{formatDuration(result.speakingSeconds)} speaking</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Download size={13} className="text-ink-muted" aria-hidden="true" />
              {(["txt", "md", "srt"] as const).map((extension) => (
                <button key={extension} type="button" className={button} aria-label={`Download .${extension}`} disabled={!(extension === "srt" ? result.srt : result.text)} onClick={() => download(extension)}>
                  .{extension}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>

      <p role="status" className="min-h-4 text-xs text-ink-muted">{status}</p>

      <section className={`${panel} space-y-3 p-3.5`} aria-label="Quote and soundbite finder">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><Search size={15} aria-hidden="true" /> Quote &amp; Soundbite Finder</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1 text-[13px]">
            <span>Search keywords</span>
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="e.g. strong hook" className={`${field} w-full`} />
          </label>
          <label className="block space-y-1 text-[13px]">
            <span>YouTube video URL (optional)</span>
            <input type="url" value={videoUrl} onChange={(event) => setVideoUrl(event.target.value)} placeholder="https://www.youtube.com/watch?v=…" className={`${field} w-full`} />
          </label>
        </div>
        <p className="text-xs text-ink-muted">
          {videoId
            ? "Click a timestamp to open that moment on YouTube."
            : videoUrl.trim()
              ? "Enter a valid YouTube video URL to open clips. Click a timestamp to copy it."
              : "Click a timestamp to copy it, or add a video URL to open that moment on YouTube."}
        </p>
        {query.trim() && (
          <div>
            <p role="status" className="text-xs text-ink-muted">{matches.length ? `${matches.length} ${matches.length === 1 ? "match" : "matches"}` : "No matching quotes."}</p>
            {matches.length > 0 && (
              <ul className="mt-2 max-h-80 divide-y divide-hairline overflow-y-auto rounded-[4px] border border-hairline">
                {matches.map(({ text, timing }, index) => (
                  <li key={index} className="flex items-start gap-3 px-3 py-2 text-[13px]">
                    {timing && (videoId ? (
                      <a href={`https://www.youtube.com/watch?v=${videoId}&t=${Math.floor(timing.startMs / 1000)}s`} target="_blank" rel="noreferrer" className={timeLink} aria-label={`Open video at ${timing.timestamp} in a new tab`}>{timing.timestamp}</a>
                    ) : (
                      <button type="button" className={timeLink} aria-label={`Copy timestamp ${timing.timestamp}`} onClick={() => void copy(timing.timestamp, false)}>{timing.timestamp}</button>
                    ))}
                    <p className="min-w-0 wrap-break-word pt-1">{text}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
