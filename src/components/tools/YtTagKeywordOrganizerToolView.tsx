"use client";

import { useEffect, useState } from "react";
import { Copy, Download, Plus, Tags, Trash2, X } from "lucide-react";
import {
  analyzeKeywordAlignment,
  cleanTags,
  countTagCharacters,
  exportTags,
  formatStudioTags,
  parseTagPacks,
  serializeTagPacks,
  TAG_PACKS_STORAGE_KEY,
  trimTagsToFit,
  YOUTUBE_TAG_LIMIT,
  type TagPack,
} from "@/lib/yt-tag-keyword-organizer";

const panel = "min-w-0 rounded-2xl border border-hairline bg-surface p-4 sm:p-5";
const field = "min-w-0 w-full rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-butter";
const button = "inline-flex min-h-9 shrink-0 items-center justify-center gap-2 rounded-lg border border-hairline-strong px-3 py-2 text-xs font-semibold hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";
const primary = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg bg-butter px-3 py-2 text-xs font-semibold text-butter-ink hover:bg-butter-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";

export function YtTagKeywordOrganizerToolView({ onRunComplete }: { onRunComplete?: () => void }) {
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [packName, setPackName] = useState("");
  const [packs, setPacks] = useState<TagPack[]>([]);
  const [status, setStatus] = useState("");

  useEffect(() => {
    function loadPacks() {
      try {
        setPacks(parseTagPacks(localStorage.getItem(TAG_PACKS_STORAGE_KEY)));
      } catch {
        setStatus("Could not read channel tag packs from this browser.");
      }
    }
    function syncPacks(event: StorageEvent) {
      if (event.key === TAG_PACKS_STORAGE_KEY || event.key === null) loadPacks();
    }
    const timer = window.setTimeout(loadPacks, 0);
    window.addEventListener("storage", syncPacks);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("storage", syncPacks);
    };
  }, []);

  const videoTags = cleanTags([...tags, tagInput]);
  const count = countTagCharacters(videoTags);
  const overLimit = count > YOUTUBE_TAG_LIMIT;
  const gaugeColor = overLimit ? "bg-red-500" : count > 450 ? "bg-amber-500" : "bg-sage";
  const studioTags = formatStudioTags(videoTags);
  const { keywords, aligned, score } = analyzeKeywordAlignment(videoTags, title, description);

  function addTags() {
    setTags(videoTags);
    setTagInput("");
  }

  function trimTags() {
    const trimmed = trimTagsToFit(videoTags);
    const removed = videoTags.length - trimmed.length;
    setTags(trimmed);
    setTagInput("");
    setStatus(`Removed ${removed} ${removed === 1 ? "tag" : "tags"} to fit YouTube’s limit.`);
  }

  function savePack() {
    const name = packName.trim().normalize();
    try {
      const current = parseTagPacks(localStorage.getItem(TAG_PACKS_STORAGE_KEY));
      if (current.some((pack) => pack.name.toLowerCase() === name.toLowerCase())) {
        setStatus("A pack with that name already exists. Choose another name.");
        return;
      }
      const next = [...current, { name, tags: videoTags }];
      localStorage.setItem(TAG_PACKS_STORAGE_KEY, serializeTagPacks(next));
      setPacks(next);
      setPackName("");
      setStatus(`Saved ${name} in this browser.`);
    } catch {
      setStatus("Could not save the tag pack in this browser.");
    }
  }

  function mergePack(pack: TagPack) {
    const next = cleanTags([...videoTags, ...pack.tags]);
    setTags(next);
    setTagInput("");
    setStatus(next.length === videoTags.length ? `All tags from ${pack.name} are already in this video.` : `Merged ${pack.name} into this video.`);
  }

  function removePack(name: string) {
    try {
      const current = parseTagPacks(localStorage.getItem(TAG_PACKS_STORAGE_KEY));
      const next = current.filter((pack) => pack.name !== name);
      localStorage.setItem(TAG_PACKS_STORAGE_KEY, serializeTagPacks(next));
      setPacks(next);
      setStatus(`Deleted ${name}.`);
    } catch {
      setStatus("Could not delete the tag pack in this browser.");
    }
  }

  async function copyTags() {
    try {
      await navigator.clipboard.writeText(studioTags);
    } catch {
      setStatus("Clipboard access is unavailable. Select and copy from the YouTube Studio field.");
      return;
    }
    setStatus("Copied tags for YouTube Studio.");
    onRunComplete?.();
  }

  function downloadTags(format: "csv" | "json") {
    const mime = format === "csv" ? "text/csv;charset=utf-8" : "application/json";
    const url = URL.createObjectURL(new Blob([exportTags(videoTags, format)], { type: mime }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `youtube-tags.${format}`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus(`Exported YouTube tags as ${format.toUpperCase()}.`);
    onRunComplete?.();
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 text-ink sm:px-6 lg:px-8">
      <header className="flex items-start gap-3">
        <div className="rounded-xl border border-hairline bg-surface p-2.5 text-butter">
          <Tags size={22} aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h1 className="tracking-display text-xl font-semibold sm:text-2xl">YouTube Tag, Keyword &amp; Topic Cluster Organizer</h1>
          <p className="mt-1 text-sm text-ink-muted">Build a tag list for YouTube Studio, check it against your video copy, and save tags you reuse.</p>
        </div>
      </header>

      <p role="status" className="text-sm text-ink empty:sr-only">{status}</p>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <section className={panel} aria-labelledby="yt-tags-heading">
          <h2 id="yt-tags-heading" className="font-semibold">Video tags</h2>
          <form className="mt-4" onSubmit={(event) => { event.preventDefault(); addTags(); }}>
            <label htmlFor="yt-tag-input" className="text-xs font-medium">Add tags</label>
            <div className="mt-1.5 flex flex-wrap items-start gap-2 sm:flex-nowrap">
              <textarea
                id="yt-tag-input"
                className={field}
                rows={2}
                placeholder="Separate tags with commas or new lines"
                value={tagInput}
                onChange={(event) => setTagInput(event.target.value)}
              />
              <button type="submit" className={button} disabled={!tagInput.trim()}>
                <Plus size={14} aria-hidden="true" /> Add tags
              </button>
            </div>
          </form>

          {tags.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Current video tags">
              {tags.map((tag) => (
                <li key={tag} className="inline-flex max-w-full items-center gap-1 rounded-full border border-hairline bg-canvas py-0.5 pr-1 pl-3 text-xs">
                  <span className="min-w-0 wrap-anywhere">{tag}</span>
                  <button
                    type="button"
                    className="grid size-7 shrink-0 place-items-center rounded-full text-ink-muted hover:bg-surface-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-butter"
                    aria-label={`Remove tag ${tag}`}
                    onClick={() => setTags(tags.filter((item) => item !== tag))}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-5 rounded-xl border border-hairline bg-canvas p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span id="yt-tag-limit-label" className="font-semibold">YouTube character limit</span>
              <span className="font-mono">{count} / {YOUTUBE_TAG_LIMIT}</span>
            </div>
            <div
              className="mt-2 h-2 overflow-hidden rounded-full bg-surface-elevated"
              role="meter"
              aria-labelledby="yt-tag-limit-label"
              aria-valuemin={0}
              aria-valuemax={YOUTUBE_TAG_LIMIT}
              aria-valuenow={Math.min(count, YOUTUBE_TAG_LIMIT)}
              aria-valuetext={`${count} of ${YOUTUBE_TAG_LIMIT} characters${overLimit ? ", over limit" : ""}`}
            >
              <div className={`h-full rounded-full ${gaugeColor}`} style={{ width: `${Math.min(100, count / YOUTUBE_TAG_LIMIT * 100)}%` }} />
            </div>
            <p className="mt-2 text-xs text-ink-muted">
              {overLimit ? `${count - YOUTUBE_TAG_LIMIT} over the limit. Trim before copying to Studio.` : "Commas and the implied quotes around multiword tags count."}
            </p>
            {overLimit && <button type="button" className={`${button} mt-2`} onClick={trimTags}>Trim to Fit 500</button>}
          </div>

          {videoTags.length > 0 && (
            <label className="mt-4 block text-xs font-medium">
              YouTube Studio tags
              <textarea className={`${field} mt-1.5 font-mono`} rows={2} readOnly value={studioTags} />
            </label>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className={primary} disabled={!videoTags.length || overLimit} onClick={() => void copyTags()}>
              <Copy size={14} aria-hidden="true" /> Copy tags for YouTube Studio
            </button>
            <button type="button" className={button} disabled={!videoTags.length} onClick={() => downloadTags("csv")}>
              <Download size={14} aria-hidden="true" /> Export CSV
            </button>
            <button type="button" className={button} disabled={!videoTags.length} onClick={() => downloadTags("json")}>
              <Download size={14} aria-hidden="true" /> Export JSON
            </button>
          </div>
        </section>

        <div className="min-w-0 space-y-6">
          <section className={panel} aria-labelledby="yt-alignment-heading">
            <h2 id="yt-alignment-heading" className="font-semibold">Keyword alignment</h2>
            <label className="mt-4 block text-xs font-medium">
              Video title
              <input className={`${field} mt-1.5`} value={title} onChange={(event) => setTitle(event.target.value)} />
            </label>
            <label className="mt-3 block text-xs font-medium">
              Video description (first two lines)
              <textarea className={`${field} mt-1.5`} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} />
            </label>
            {keywords.length > 0 && (
              <>
                <p className="mt-3 text-sm text-ink-muted"><strong className="text-ink">{score}% aligned</strong> · {aligned} of {keywords.length} tags appear in the title or opening description.</p>
                <ul className="mt-2 divide-y divide-hairline" aria-label="Keyword matches">
                  {keywords.map(({ tag, inTitle, inDescription }) => (
                    <li key={tag} className="flex items-baseline justify-between gap-3 py-2 text-xs">
                      <span className="min-w-0 wrap-anywhere">{tag}</span>
                      <span className={inTitle || inDescription ? "shrink-0 text-sage" : "shrink-0 text-ink-muted"}>
                        {[inTitle && "Title", inDescription && "Description"].filter(Boolean).join(" + ") || "Missing"}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <section className={panel} aria-labelledby="yt-packs-heading">
            <h2 id="yt-packs-heading" className="font-semibold">Channel tag packs &amp; topic pillars</h2>
            <p className="mt-1 text-xs text-ink-muted">Save the current tags in this browser. Click a pack to merge it into this video.</p>
            <form className="mt-3 flex flex-wrap items-end gap-2 sm:flex-nowrap" onSubmit={(event) => { event.preventDefault(); savePack(); }}>
              <label className="min-w-0 grow text-xs font-medium">
                Pack name
                <input className={`${field} mt-1.5`} placeholder="e.g. Gear Reviews" value={packName} onChange={(event) => setPackName(event.target.value)} />
              </label>
              <button type="submit" className={button} disabled={!packName.trim() || !videoTags.length}>Save current tags</button>
            </form>
            {packs.length > 0 && (
              <ul className="mt-3 space-y-2" aria-label="Saved channel tag packs">
                {packs.map((pack) => (
                  <li key={pack.name} className="flex items-center gap-2">
                    <button type="button" className={`${button} min-w-0 flex-1 shrink justify-between text-left`} onClick={() => mergePack(pack)}>
                      <span className="min-w-0 wrap-anywhere">{pack.name}</span>
                      <span className="shrink-0 text-ink-muted">{pack.tags.length} {pack.tags.length === 1 ? "tag" : "tags"}</span>
                    </button>
                    <button type="button" className={button} aria-label={`Delete pack ${pack.name}`} onClick={() => removePack(pack.name)}>
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
