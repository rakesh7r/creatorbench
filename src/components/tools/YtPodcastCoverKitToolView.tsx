"use client";

import { useEffect, useRef, useState } from "react";
import { Archive, Clipboard, Download, Podcast } from "lucide-react";
import { loadFaviconLogo } from "@/lib/favicon-studio";
import {
  buildPodcastZip,
  encodePodcastPng,
  formatPodcastEpisodeTitle,
  PODCAST_LAYOUTS,
  PODCAST_PNG_NAMES,
  PODCAST_THEMES,
  renderPodcastArtwork,
  YOUTUBE_EPISODE_TITLE_LIMIT,
  type PodcastDesign,
  type PodcastFormat,
} from "@/lib/yt-podcast-cover-kit";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

const panel = "min-w-0 rounded-2xl border border-hairline bg-surface p-4 sm:p-5";
const field = "min-w-0 rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-butter";
const label = "flex min-w-0 flex-col gap-1.5 text-xs font-medium";
const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-hairline-strong px-3 py-2 text-xs font-semibold hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";
const primary = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg bg-butter px-3 py-2 text-xs font-semibold text-butter-ink hover:bg-butter-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";

const photos = [
  { key: "hostPhoto", label: "Host photo" },
  { key: "guestPhoto", label: "Guest photo" },
] as const;

const formats = [
  { key: "cover", label: "Square podcast cover" },
  { key: "episode", label: "YouTube episode thumbnail" },
] as const;

type PhotoKey = (typeof photos)[number]["key"];
type ExportFormat = PodcastFormat | "zip";

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function YtPodcastCoverKitToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}) {
  const [design, setDesign] = useState<PodcastDesign>({
    showName: "",
    hook: "",
    episodeNumber: "1",
    theme: PODCAST_THEMES[0],
  });
  const [photoNames, setPhotoNames] = useState<Partial<Record<PhotoKey, string>>>({});
  const [loadingPhoto, setLoadingPhoto] = useState<PhotoKey | null>(null);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const [status, setStatus] = useState("");
  const coverRef = useRef<HTMLCanvasElement>(null);
  const episodeRef = useRef<HTMLCanvasElement>(null);
  const episodeTitle = formatPodcastEpisodeTitle(design.hook, design.showName, design.episodeNumber);
  const titleLength = [...episodeTitle].length;
  const showReady = Boolean(design.showName.trim());
  const busy = exporting !== null || loadingPhoto !== null;
  const episodeLayout = PODCAST_LAYOUTS.episode;
  const zone = episodeLayout.durationSafeZone;

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        if (coverRef.current) renderPodcastArtwork(coverRef.current, "cover", design, 0.25);
        if (episodeRef.current) renderPodcastArtwork(episodeRef.current, "episode", design, 0.75);
      } catch {
        setStatus("Could not draw the artwork preview in this browser.");
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [design]);

  async function loadPhoto(key: PhotoKey, file: File) {
    setLoadingPhoto(key);
    setStatus("");
    try {
      const photo = await loadFaviconLogo(file);
      setDesign((current) => ({ ...current, [key]: photo }));
      setPhotoNames((current) => ({ ...current, [key]: file.name }));
    } catch {
      setStatus(`Could not open “${file.name}”. Try a PNG, JPG, or WebP photo.`);
    } finally {
      setLoadingPhoto(null);
    }
  }

  useIncomingPayload(incomingPayload, ({ kind, file }) => {
    if (kind === "image" && file) void loadPhoto("hostPhoto", file);
  });

  async function exportArtwork(format: ExportFormat) {
    setExporting(format);
    setStatus("Preparing artwork…");
    try {
      const canvas = document.createElement("canvas");
      function makePng(kind: PodcastFormat) {
        renderPodcastArtwork(canvas, kind, design);
        return encodePodcastPng(canvas);
      }

      if (format === "zip") {
        const cover = await makePng("cover");
        const episode = await makePng("episode");
        download(await buildPodcastZip(cover, episode), "podcast-cover-kit.zip");
        setStatus("Downloaded both PNGs as a ZIP.");
      } else {
        download(await makePng(format), PODCAST_PNG_NAMES[format]);
        setStatus(format === "cover" ? "Downloaded the square cover PNG." : "Downloaded the episode thumbnail PNG.");
      }
    } catch {
      setStatus("Could not export the artwork. Try again.");
      return;
    } finally {
      setExporting(null);
    }
    onRunComplete?.();
  }

  async function copyTitle() {
    try {
      await navigator.clipboard.writeText(episodeTitle);
      setStatus("Episode title copied.");
    } catch {
      setStatus("Clipboard access is unavailable. Select and copy the episode title below.");
      return;
    }
    onRunComplete?.();
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 text-ink sm:px-6 lg:px-8">
      <header className="flex items-start gap-3">
        <div className="rounded-xl border border-hairline bg-surface p-2.5 text-butter">
          <Podcast size={22} aria-hidden="true" />
        </div>
        <div>
          <h1 className="tracking-display text-xl font-semibold sm:text-2xl">YouTube Video Podcast Cover &amp; Episode Kit</h1>
          <p className="mt-1 text-sm text-ink-muted">Create a show cover and YouTube episode thumbnail from the same design.</p>
        </div>
      </header>

      <p role="status" className="empty:sr-only text-sm text-ink-muted">{status}</p>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(15rem,1fr)_minmax(0,2.3fr)]">
        <section className={panel}>
          <h2 className="mb-4 font-semibold">Podcast details</h2>
          <div className="space-y-3">
            <label className={label}>
              Show name
              <input className={field} maxLength={80} placeholder="Your Podcast" value={design.showName} onChange={(event) => setDesign({ ...design, showName: event.target.value })} />
            </label>
            <label className={label}>
              Guest quote or hook
              <textarea className={`${field} resize-y`} rows={3} maxLength={160} placeholder="What makes this episode worth watching?" value={design.hook} onChange={(event) => setDesign({ ...design, hook: event.target.value })} />
            </label>
            <label className={label}>
              Episode number
              <input className={`${field} w-28 font-mono`} inputMode="numeric" maxLength={6} value={design.episodeNumber} onChange={(event) => setDesign({ ...design, episodeNumber: event.target.value.replace(/\D/g, "") })} />
            </label>
            <label className={label}>
              Color theme
              <select className={field} value={design.theme.name} onChange={(event) => {
                const theme = PODCAST_THEMES.find(({ name }) => name === event.target.value);
                if (theme) setDesign({ ...design, theme });
              }}>
                {PODCAST_THEMES.map(({ name }) => <option key={name}>{name}</option>)}
              </select>
            </label>
            {photos.map(({ key, label: photoLabel }) => (
              <div key={key} className="space-y-2">
                <label className={label}>
                  {photoLabel}
                  <input
                    className={`${field} w-full text-xs file:mr-2 file:font-semibold file:text-ink disabled:opacity-45`}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                    disabled={busy}
                    onChange={(event) => {
                      const file = event.currentTarget.files?.[0];
                      event.currentTarget.value = "";
                      if (file) void loadPhoto(key, file);
                    }}
                  />
                </label>
                {loadingPhoto === key && <p className="text-xs text-ink-muted">Opening photo…</p>}
                {photoNames[key] && (
                  <div className="flex items-center gap-2">
                    <p className="min-w-0 flex-1 truncate text-xs text-ink-muted" title={photoNames[key]}>{photoNames[key]}</p>
                    <button type="button" className={button} aria-label={`Remove ${photoLabel.toLowerCase()}`} disabled={busy} onClick={() => {
                      setDesign({ ...design, [key]: undefined });
                      setPhotoNames({ ...photoNames, [key]: undefined });
                      setStatus("");
                    }}>Remove</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className={panel}>
          <h2 className="mb-4 font-semibold">Artwork previews</h2>
          <div className="grid items-start gap-4 sm:grid-cols-[1fr_1.65fr]">
            {formats.map(({ key, label: formatLabel }) => {
              const { width, height } = PODCAST_LAYOUTS[key];
              return (
                <figure key={key} className="min-w-0">
                  <figcaption className="mb-2 text-xs font-semibold">
                    {formatLabel}
                    <span className="mt-1 block font-mono font-normal text-ink-muted">{width} × {height}</span>
                  </figcaption>
                  <div className="relative overflow-hidden rounded-xl border border-hairline bg-canvas">
                    <canvas
                      ref={key === "cover" ? coverRef : episodeRef}
                      className="block w-full"
                      style={{ aspectRatio: width / height }}
                      role="img"
                      aria-label={formatLabel}
                    />
                    {key === "episode" && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute rounded-tl-md border-l border-t border-dashed border-white/85 bg-black/40"
                        style={{
                          left: `${100 * zone.x / width}%`,
                          top: `${100 * zone.y / height}%`,
                          width: `${100 * zone.width / width}%`,
                          height: `${100 * zone.height / height}%`,
                        }}
                      />
                    )}
                  </div>
                  {key === "episode" && <p className="mt-2 text-xs text-ink-muted">Dashed corner marks the duration badge area.</p>}
                </figure>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className={button} disabled={busy || !showReady} onClick={() => void exportArtwork("cover")}>
              <Download size={14} aria-hidden="true" /> Square PNG
            </button>
            <button type="button" className={button} disabled={busy || !episodeTitle} onClick={() => void exportArtwork("episode")}>
              <Download size={14} aria-hidden="true" /> Thumbnail PNG
            </button>
            <button type="button" className={primary} disabled={busy || !episodeTitle} onClick={() => void exportArtwork("zip")}>
              <Archive size={14} aria-hidden="true" /> Download both as ZIP
            </button>
          </div>
          <div className="mt-5 border-t border-hairline pt-4">
            <label className={label}>
              YouTube episode title
              <textarea
                className={`${field} w-full resize-y`}
                rows={2}
                readOnly
                value={episodeTitle}
                placeholder="Add a show name, hook, and positive episode number."
              />
            </label>
            {titleLength > YOUTUBE_EPISODE_TITLE_LIMIT && (
              <p className="mt-2 text-xs text-ink-muted">
                Shorten the hook or show name to fit YouTube’s {YOUTUBE_EPISODE_TITLE_LIMIT}-character limit. This title has {titleLength} characters.
              </p>
            )}
            <button type="button" className={`${button} mt-2`} disabled={!episodeTitle} onClick={() => void copyTitle()}>
              <Clipboard size={14} aria-hidden="true" /> Copy title
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
