"use client";

import { useId, useMemo, useState, type KeyboardEvent } from "react";
import { Copy, Download } from "lucide-react";
import { countXCharacters, X_LIMITS } from "@/lib/x-longform-formatter";
import { exportChapterSocialPack, generateChapterSocialPack, normalizeYouTubeVideoUrl } from "@/lib/yt-chapter-to-social";

const tabs = ["X Thread", "LinkedIn Post", "IG Carousel Outline", "Pinned Comment Index"] as const;
const emptyDraft = { chapterText: "", videoTitle: "", videoUrl: "", takeawayNotes: "" };
const demo = {
  videoTitle: "Big Buck Bunny",
  videoUrl: "https://youtu.be/aqz-KE-bpKQ",
  chapterText: "00:00 A quiet morning\n02:15 Trouble in the forest\n05:30 Bunny makes a plan",
  takeawayNotes: "The forest sets up the story without dialogue.\nThe rodents turn a quiet day into a conflict.\nBunny uses the forest itself to turn the tables.",
};

const field = "mt-1 w-full rounded-[4px] border border-hairline bg-canvas px-3 py-2 text-[13px] text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-butter";
const button = "inline-flex items-center gap-1.5 rounded-[4px] border font-mono text-[11.5px] hover:border-butter focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-40";
const secondary = `${button} border-hairline bg-surface px-3 py-1.5 text-ink-muted hover:text-ink`;
const primary = `${button} border-butter bg-butter px-3 py-1.5 font-semibold text-butter-ink hover:bg-butter-hover`;

export function YtChapterToSocialToolView({ onRunComplete }: { onRunComplete?: () => void }) {
  const [draft, setDraft] = useState(emptyDraft);
  const [activeTab, setActiveTab] = useState(0);
  const [status, setStatus] = useState("");
  const studioId = useId();
  const pack = useMemo(() => generateChapterSocialPack(draft), [draft]);
  const invalidUrl = Boolean(draft.videoUrl.trim() && !(pack ? pack.videoUrl : normalizeYouTubeVideoUrl(draft.videoUrl)));
  const cards = pack ? [
    pack.xThread.map((text, index) => ({ title: `Post ${index + 1} of ${pack.xThread.length}`, text })),
    [{ title: "LinkedIn breakdown", text: pack.linkedinPost }],
    pack.carouselSlides.map(({ kind, headline, body }, index) => ({
      title: `Slide ${index + 1}${kind === "cover" ? " · Cover" : kind === "cta" ? " · CTA" : ""}`,
      text: `${headline}\n\n${body}`,
    })),
    [{ title: "Pinned comment", text: pack.pinnedComment }],
  ] : [];

  function updateDraft(key: keyof typeof draft, value: string) {
    setDraft((current) => ({ ...current, [key]: value }));
    setStatus("");
  }

  function moveTab(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = tabs.length - 1;
    let next: number;
    switch (event.key) {
      case "ArrowLeft": next = index === 0 ? last : index - 1; break;
      case "ArrowRight": next = index === last ? 0 : index + 1; break;
      case "Home": next = 0; break;
      case "End": next = last; break;
      default: return;
    }
    event.preventDefault();
    setActiveTab(next);
    document.getElementById(`${studioId}-tab-${next}`)?.focus();
  }

  async function copy(text: string, title: string) {
    try {
      await navigator.clipboard.writeText(text);
      setStatus(`${title} copied.`);
      onRunComplete?.();
    } catch {
      setStatus("Clipboard access failed. Select and copy the text from the card.");
    }
  }

  function download() {
    if (!pack) return;
    const blob = new Blob([exportChapterSocialPack(pack, "md")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "youtube-chapter-social-pack.md";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus("Markdown bundle downloaded.");
    onRunComplete?.();
  }

  return (
    <div className="mx-auto w-full max-w-[1160px] space-y-5 px-5 py-7 text-ink lg:px-9">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display">YouTube Chapters-to-Threads &amp; Highlights Converter</h1>
          <p className="mt-1 text-[13px] text-ink-muted">Turn a chapter list into posts, carousel slides, and a pinned comment.</p>
        </div>
        <button
          type="button"
          className={primary}
          onClick={download}
          disabled={!pack}
        >
          <Download size={14} aria-hidden="true" /> Download .md
        </button>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section aria-label="Video chapters" className="space-y-4 rounded-[6px] border border-hairline bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Chapter source</h2>
            <button type="button" className={secondary} onClick={() => {
              setDraft(demo);
              setStatus("Demo video loaded.");
            }}>Load demo</button>
          </div>

          <label className="block text-xs font-semibold">
            Video title <span className="font-normal text-ink-muted">(optional)</span>
            <input className={field} value={draft.videoTitle} onChange={(event) => updateDraft("videoTitle", event.target.value)} />
          </label>

          <div>
            <label className="block text-xs font-semibold">
              YouTube video URL <span className="font-normal text-ink-muted">(optional)</span>
              <input
                className={field}
                inputMode="url"
                placeholder="https://youtu.be/…"
                value={draft.videoUrl}
                onChange={(event) => updateDraft("videoUrl", event.target.value)}
                aria-invalid={invalidUrl}
                aria-describedby={`${studioId}-url-help`}
              />
            </label>
            <p id={`${studioId}-url-help`} className="mt-1 text-xs text-ink-muted">
              {invalidUrl ? "Enter a YouTube video URL to add working links." : "Adds a link to each chapter’s start time."}
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold">
              YouTube chapters
              <textarea
                className={`${field} resize-y font-mono`}
                rows={7}
                placeholder={"00:00 Intro\n02:15 Key Point\n05:30 Next Steps"}
                value={draft.chapterText}
                onChange={(event) => updateDraft("chapterText", event.target.value)}
                aria-describedby={`${studioId}-chapter-help`}
              />
            </label>
            <p id={`${studioId}-chapter-help`} className="mt-1 text-xs text-ink-muted">
              Use one timestamp and title per line. {pack?.chapters.length ?? 0} chapters found.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold">
              Takeaway notes <span className="font-normal text-ink-muted">(optional)</span>
              <textarea
                className={`${field} resize-y`}
                rows={4}
                value={draft.takeawayNotes}
                onChange={(event) => updateDraft("takeawayNotes", event.target.value)}
                aria-describedby={`${studioId}-notes-help`}
              />
            </label>
            <p id={`${studioId}-notes-help`} className="mt-1 text-xs text-ink-muted">
              Use one line per chapter found, in order. Leave a blank line to skip a chapter.
            </p>
          </div>
        </section>

        <section aria-label="Output studio" className="min-w-0 space-y-3">
          <div role="tablist" aria-label="Social formats" className="flex flex-wrap gap-2">
            {tabs.map((tab, index) => (
              <button
                key={tab}
                type="button"
                id={`${studioId}-tab-${index}`}
                role="tab"
                aria-selected={activeTab === index}
                aria-controls={`${studioId}-panel-${index}`}
                tabIndex={activeTab === index ? 0 : -1}
                className={activeTab === index ? primary : secondary}
                onClick={() => setActiveTab(index)}
                onKeyDown={(event) => moveTab(event, index)}
              >{tab}</button>
            ))}
          </div>
          <p role="status" className="text-xs text-ink-muted empty:sr-only">{status}</p>
          {tabs.map((tab, index) => (
            <div
              key={tab}
              id={`${studioId}-panel-${index}`}
              role="tabpanel"
              aria-labelledby={`${studioId}-tab-${index}`}
              hidden={activeTab !== index}
              tabIndex={0}
              className="space-y-3 rounded-[6px] focus-visible:outline-2 focus-visible:outline-butter"
            >
              {activeTab === index && (!pack ? (
                <p className="rounded-[6px] border border-hairline bg-surface p-8 text-center text-[13px] text-ink-muted">
                  Paste your chapters or load the demo to see the output here.
                </p>
              ) : (
                cards[index].map(({ title, text }) => (
                  <article key={title} className="overflow-hidden rounded-[6px] border border-hairline bg-surface">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-3.5 py-2 text-[11px]">
                      <h3 className="font-mono font-semibold">{title}</h3>
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-ink-muted tabular-nums">
                          {index === 0 ? `${countXCharacters(text)}/${X_LIMITS.standard} chars` : `${Array.from(text).length} chars`}
                        </span>
                        <button
                          type="button"
                          className={`${button} border-hairline bg-canvas px-2 py-0.5 text-ink-muted hover:text-ink`}
                          aria-label={`Copy ${title}`}
                          onClick={() => void copy(text, title)}
                        >
                          <Copy size={11} aria-hidden="true" /> Copy
                        </button>
                      </div>
                    </div>
                    <p className="bg-canvas p-3.5 text-[13px] leading-[1.55] wrap-anywhere whitespace-pre-wrap">{text}</p>
                  </article>
                ))
              ))}
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
