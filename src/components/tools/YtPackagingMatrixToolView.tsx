"use client";

import Image from "next/image";
import { Download, ImagePlus, Star, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import {
  buildPackagingMatrix, buildTestBrief, exportTestBrief, inspectTitle, scoreTitle, TITLE_LIMITS,
  type PackagingCombination, type PackagingFeedback, type ThumbnailVariant, type VideoDetails,
} from "@/lib/yt-packaging-matrix";

const panel = "min-w-0 rounded-2xl border border-hairline bg-surface p-4 sm:p-5";
const field = "min-w-0 rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-butter";
const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-hairline-strong px-3 py-2 text-xs font-semibold hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";
const primary = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg bg-butter px-3 py-2 text-xs font-semibold text-butter-ink hover:bg-butter-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";

type PreviewThumbnail = ThumbnailVariant & { src: string; caption?: string; crop?: string };
const demoThumbnails: PreviewThumbnail[] = [
  { name: "Demo · Before", demo: true, src: "/before-after/before.jpg", caption: "The original" },
  { name: "Demo · After", demo: true, src: "/before-after/after.jpg", caption: "The edit" },
  { name: "Demo · Close-up", demo: true, src: "/before-after/after.jpg", caption: "Look closer", crop: "scale-150 object-[65%_45%] saturate-150" },
];
const demoTitles = [
  "How I Edited This Photo in 5 Minutes",
  "Before vs. After: Is One Small Edit Enough?",
  "I Tried 3 Photo Editing Tricks to See Which One Made the Biggest Difference",
];
const demoDetails = { channel: "Frame by Frame", views: "24K", duration: "8:42" };
const detailFields = [
  { key: "channel", label: "Channel name", placeholder: "Your channel" },
  { key: "views", label: "Views", placeholder: "24K" },
  { key: "duration", label: "Duration", placeholder: "8:42" },
] as const;
const layouts = ["Home Grid", "Mobile Feed", "Suggested Sidebar"] as const;
type Layout = (typeof layouts)[number];

function ThumbnailImage({ image }: { image: PreviewThumbnail }) {
  return (
    <div className="relative aspect-video w-full overflow-hidden bg-neutral-800">
      <Image src={image.src} alt="" fill unoptimized className={`object-cover ${image.crop ?? ""}`} />
      {image.caption && (
        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-2 pt-4 pb-2 text-sm font-black uppercase tracking-tight text-white">
          {image.caption}
        </span>
      )}
    </div>
  );
}

function PackagingPreview({ combination, image, details, layout, dark }: {
  combination: PackagingCombination;
  image: PreviewThumbnail;
  details: VideoDetails;
  layout: Layout;
  dark: boolean;
}) {
  const sidebar = layout === "Suggested Sidebar";
  const mobile = layout === "Mobile Feed";
  const channel = details.channel.trim() || "Your channel";
  const title = combination.titleCheck[mobile ? "mobile" : "desktop"].text;
  const duration = details.duration.trim();

  return (
    <div className={`min-h-0 flex-1 p-2 ${dark ? "bg-[#181818] text-[#f1f1f1]" : "bg-white text-[#0f0f0f]"}`}>
      <div className={sidebar ? "grid grid-cols-[45%_minmax(0,1fr)] items-start gap-2" : mobile ? "mx-auto max-w-64" : ""}>
        <div className={`relative overflow-hidden ${mobile ? "rounded-sm" : "rounded-lg"}`}>
          <ThumbnailImage image={image} />
          {duration && <span className="absolute right-1 bottom-1 max-w-[80%] truncate rounded-sm bg-black/85 px-1 text-[10px] font-semibold text-white">{duration}</span>}
        </div>
        <div className={`flex min-w-0 gap-2 ${sidebar ? "" : "mt-2"}`}>
          {!sidebar && (
            <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-[#375d74] text-xs font-semibold text-white">
              {Array.from(channel)[0]?.toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <p title={combination.title} className="line-clamp-2 text-xs leading-snug font-semibold [overflow-wrap:anywhere]">{title}</p>
            <div className={`mt-1 min-w-0 text-[10px] leading-snug ${dark ? "text-[#aaa]" : "text-[#606060]"}`}>
              {mobile ? (
                <p className="truncate">{channel}{details.views.trim() && ` · ${details.views.trim()} views`}</p>
              ) : (
                <>
                  <p className="truncate">{channel}</p>
                  {details.views.trim() && <p className="truncate">{details.views.trim()} views</p>}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function YtPackagingMatrixToolView({ onRunComplete }: { onRunComplete?: () => void }) {
  const matrixLabel = useId();
  const [titles, setTitles] = useState(["", "", ""]);
  const [images, setImages] = useState<(PreviewThumbnail | null)[]>([null, null, null]);
  const [details, setDetails] = useState<VideoDetails>({ channel: "", views: "", duration: "" });
  const [feedback, setFeedback] = useState<Record<string, PackagingFeedback>>({});
  const [layout, setLayout] = useState<Layout>("Home Grid");
  const [dark, setDark] = useState(false);
  const [status, setStatus] = useState("");
  const objectUrls = useRef(new Set<string>());
  const uploadedUrls = useRef<(string | undefined)[]>([]);
  const requests = useRef([0, 0, 0]);

  const combinations = buildPackagingMatrix(titles, images.map((image) => image && { name: image.name, demo: image.demo }), feedback);
  const brief = buildTestBrief(details, combinations);
  const cells = new Map(combinations.map((combination) => [combination.id, combination]));

  useEffect(() => {
    const urls = objectUrls.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  function clearFeedback(slot: number, axis: "title" | "thumbnail") {
    const variant = axis === "title" ? `T${slot + 1}–` : `–I${slot + 1}`;
    setFeedback((current) => Object.fromEntries(Object.entries(current).filter(([id]) =>
      axis === "title" ? !id.startsWith(variant) : !id.endsWith(variant),
    )));
  }

  function updateTitle(slot: number, title: string) {
    if (title.trim() !== titles[slot].trim()) clearFeedback(slot, "title");
    setTitles((current) => current.map((value, index) => index === slot ? title : value));
  }

  function updateFeedback(id: string, change: PackagingFeedback) {
    setFeedback((current) => ({ ...current, [id]: { ...current[id], ...change } }));
  }

  function releaseImage(url: string) {
    if (objectUrls.current.delete(url)) URL.revokeObjectURL(url);
  }

  function replaceImage(slot: number, image: PreviewThumbnail | null) {
    const previous = uploadedUrls.current[slot];
    if (previous) releaseImage(previous);
    uploadedUrls.current[slot] = image?.src;
    clearFeedback(slot, "thumbnail");
    setImages((current) => current.map((value, index) => index === slot ? image : value));
  }

  async function upload(slot: number, file: File) {
    const request = ++requests.current[slot];
    setStatus("");
    if (file.type && !file.type.startsWith("image/")) {
      setStatus(`Choose an image file for thumbnail ${slot + 1}.`);
      return;
    }

    const src = URL.createObjectURL(file);
    objectUrls.current.add(src);
    const preview = new window.Image();
    preview.src = src;
    try {
      await preview.decode();
    } catch {
      if (requests.current[slot] === request && objectUrls.current.has(src)) {
        setStatus(`Thumbnail ${slot + 1} could not be opened. Try a JPEG, PNG, or WebP image.`);
      }
      releaseImage(src);
      return;
    }
    if (requests.current[slot] !== request || !objectUrls.current.has(src)) {
      releaseImage(src);
      return;
    }
    replaceImage(slot, { name: file.name, src });
    setStatus(`Thumbnail ${slot + 1} loaded.`);
  }

  function loadDemo() {
    images.forEach((image, slot) => {
      if (!image) requests.current[slot]++;
    });
    setImages((current) => current.map((image, slot) => image ?? demoThumbnails[slot]));
    setTitles((current) => current.map((title, slot) => title.trim() ? title : demoTitles[slot]));
    setDetails((current) => ({
      channel: current.channel.trim() ? current.channel : demoDetails.channel,
      views: current.views.trim() ? current.views : demoDetails.views,
      duration: current.duration.trim() ? current.duration : demoDetails.duration,
    }));
    setStatus("Demo added to empty fields.");
  }

  function download(format: "md" | "json") {
    const content = exportTestBrief(details, combinations, format);
    const blob = new Blob([content], { type: format === "md" ? "text/markdown;charset=utf-8" : "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `youtube-test-and-compare.${format}`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus(`${format === "md" ? "Markdown" : "JSON"} brief downloaded.`);
    onRunComplete?.();
  }

  return (
    <div className="grid gap-4 text-ink">
      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Packaging variants</h2>
          <button type="button" onClick={loadDemo} className={button}>Load starter demo</button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {detailFields.map(({ key, label, placeholder }) => (
            <label key={key} className="grid min-w-0 gap-1 text-xs font-semibold">
              {label}
              <input type="text" value={details[key]} placeholder={placeholder} className={field}
                onChange={(event) => setDetails({ ...details, [key]: event.target.value })} />
            </label>
          ))}
        </div>

        <div className="mt-4 grid gap-3 lg:grid-cols-3">
          {titles.map((title, slot) => {
            const image = images[slot];
            const check = inspectTitle(title);
            const scores = scoreTitle(title);
            return (
              <div key={slot} className="flex min-w-0 flex-col gap-2 rounded-xl border border-hairline bg-canvas p-3">
                <label className="grid gap-1 text-xs font-semibold">
                  Title {slot + 1}
                  <textarea rows={2} value={title} placeholder="Enter a title variant" className={field}
                    onChange={(event) => updateTitle(slot, event.target.value.replace(/[\r\n]+/g, " "))} />
                </label>
                <div className="min-h-8 text-xs text-ink-muted">
                  {check.length ? (
                    <>
                      <p>{check.length} characters · Curiosity {scores.curiosity}/10 · Clarity {scores.clarity}/10 · Clickbait risk {scores.clickbaitRisk}/10</p>
                      {check.mobile.truncated && (
                        <p className="mt-1">
                          {check.exceedsStudioLimit ? `Over Studio’s ${TITLE_LIMITS.studio}-character limit.`
                            : check.desktop.truncated ? `Past the ${TITLE_LIMITS.mobile} mobile and ${TITLE_LIMITS.desktop} desktop preview cutoffs.`
                              : `Past the ${TITLE_LIMITS.mobile}-character mobile preview cutoff.`}
                        </p>
                      )}
                    </>
                  ) : <p>Preview cutoffs are {TITLE_LIMITS.mobile} mobile and {TITLE_LIMITS.desktop} desktop characters.</p>}
                </div>

                <div className="mt-auto flex items-center gap-2">
                  <label className={`${button} min-w-0 cursor-pointer focus-within:outline-2 focus-within:outline-butter`}>
                    <ImagePlus size={14} aria-hidden="true" />
                    {image ? "Replace" : "Upload"} thumbnail {slot + 1}
                    <input type="file" accept="image/*" className="sr-only" onChange={(event) => {
                      const file = event.currentTarget.files?.[0];
                      if (file) void upload(slot, file);
                      event.currentTarget.value = "";
                    }} />
                  </label>
                  {image && (
                    <button type="button" className={button} aria-label={`Remove thumbnail ${slot + 1}`} onClick={() => {
                      requests.current[slot]++;
                      replaceImage(slot, null);
                    }}>
                      <X size={14} aria-hidden="true" />
                    </button>
                  )}
                </div>
                {image && <p className="truncate text-xs text-ink-muted" title={image.name}>{image.name}</p>}
              </div>
            );
          })}
        </div>
        <p role="status" className="mt-3 text-xs text-ink-muted empty:hidden">{status}</p>
      </section>

      <section className={panel} aria-labelledby={matrixLabel}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id={matrixLabel} className="text-base font-semibold">3×3 Packaging Matrix</h2>
            <p className="mt-1 text-xs text-ink-muted">Compare titles down the rows and thumbnails across the columns.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="Preview layout" className={field} value={layout} onChange={(event) => setLayout(event.target.value as Layout)}>
              {layouts.map((option) => <option key={option}>{option}</option>)}
            </select>
            <div className="flex gap-1" role="group" aria-label="Preview appearance">
              {[false, true].map((option) => (
                <button type="button" key={String(option)} aria-pressed={dark === option} className={dark === option ? primary : button} onClick={() => setDark(option)}>
                  {option ? "Dark" : "Light"}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div role="region" aria-label="Scrollable title and thumbnail matrix" tabIndex={0}
          className="mt-4 overflow-x-auto rounded-xl focus-visible:outline-2 focus-visible:outline-butter">
          <div className={`grid grid-cols-[auto_repeat(3,minmax(0,1fr))] gap-2 pb-1 ${layout === "Suggested Sidebar" ? "min-w-[810px]" : "min-w-[640px]"}`}>
            <span />
            {images.map((_, column) => (
              <span key={column} className="px-1 text-center text-xs font-semibold text-ink-muted">Thumbnail {column + 1}</span>
            ))}
            {titles.map((_, row) => (
              <div key={row} className="contents">
                <span className="self-center pr-1 text-xs font-semibold text-ink-muted">Title {row + 1}</span>
                {images.map((image, column) => {
                  const id = `T${row + 1}–I${column + 1}`;
                  const combination = cells.get(id);
                  if (!combination || !image) return (
                    <div key={id} className="grid min-h-24 place-items-center rounded-xl border border-dashed border-hairline bg-canvas px-3 py-4 text-center text-xs text-ink-muted">
                      {!titles[row].trim() && !image ? "Add a title and thumbnail" : image ? "Add a title" : "Add a thumbnail"}
                    </div>
                  );
                  return (
                    <article key={id} aria-label={`Title ${row + 1} with thumbnail ${column + 1}`}
                      className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-hairline bg-canvas">
                      <PackagingPreview combination={combination} image={image} details={details} layout={layout} dark={dark} />
                      <div className="flex min-w-0 flex-wrap items-center justify-between gap-1 border-t border-hairline p-2">
                        <select className={field} aria-label={`Rating for ${id}`} value={combination.rating}
                          onChange={(event) => updateFeedback(id, { rating: Number(event.target.value) })}>
                          <option value={0}>Unrated</option>
                          {[1, 2, 3, 4, 5].map((rating) => <option key={rating} value={rating}>{rating}/5</option>)}
                        </select>
                        <button type="button" className={combination.favorite ? primary : button} aria-label={`Favorite ${id}`}
                          aria-pressed={combination.favorite} onClick={() => updateFeedback(id, { favorite: !combination.favorite })}>
                          <Star size={14} fill={combination.favorite ? "currentColor" : "none"} aria-hidden="true" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">YouTube Studio Test &amp; Compare Brief</h2>
            <p className="mt-1 text-xs text-ink-muted">Shortlists up to three pairs by favorite, rating, then title score.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!combinations.length} onClick={() => download("md")} className={primary}>
              <Download size={14} aria-hidden="true" /> Download Markdown
            </button>
            <button type="button" disabled={!combinations.length} onClick={() => download("json")} className={button}>
              <Download size={14} aria-hidden="true" /> Download JSON
            </button>
          </div>
        </div>

        {brief.shortlist.length < 2 && (
          <p className="mt-3 text-xs text-ink-muted">Add at least two distinct combinations with Studio-length titles to run a test.</p>
        )}
        {brief.shortlist.some(({ thumbnail }) => thumbnail.demo) && (
          <p className="mt-3 text-xs text-ink-muted">Replace the demo thumbnails with your own before running the test.</p>
        )}
        {brief.mode && <p className="mt-3 text-xs font-semibold">{brief.mode}</p>}
        {brief.shortlist.length > 0 && (
          <ol className="mt-3 grid gap-2">
            {brief.shortlist.map(({ id, title, thumbnail, favorite, rating }, index) => (
              <li key={id} className="flex min-w-0 items-start gap-2 rounded-lg border border-hairline bg-canvas px-3 py-2 text-xs">
                <span className="shrink-0 font-semibold">{index + 1}. {id}</span>
                <div className="min-w-0">
                  <p className="font-semibold [overflow-wrap:anywhere]">{title}</p>
                  <p className="mt-1 text-ink-muted [overflow-wrap:anywhere]">{thumbnail.name}{favorite && " · Favorite"}{rating > 0 && ` · ${rating}/5`}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
