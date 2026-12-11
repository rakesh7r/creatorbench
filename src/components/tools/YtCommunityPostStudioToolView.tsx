"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Archive, Copy, Download, ImagePlus, MessageSquare, ThumbsDown, ThumbsUp } from "lucide-react";
import { BATCH_IMAGE_ACCEPT, createStoredZip, isBatchImage } from "@/lib/batch-image";
import {
  COMMUNITY_SQUARE_SIZE,
  ENGAGEMENT_HOOKS,
  POLL_OPTION_LETTERS,
  POLL_OPTION_LIMITS,
  POLL_ZIP_FILENAME,
  TEASER_FILENAME,
  TEASER_PRESETS,
  drawPollCard,
  drawSquareImage,
  drawTeaserCard,
  pollCardFilename,
  validatePollOption,
  type PollOptionLetter,
  type TeaserPreset,
} from "@/lib/yt-community-post-studio";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

type Mode = "teaser" | "poll";
type Activity = "Reading image…" | "Preparing export…" | "Copying text…";
type DrawCard = (ctx: CanvasRenderingContext2D) => void;
type Photo = { canvas: HTMLCanvasElement; name: string };
type PollOption = { letter: PollOptionLetter; photo: Photo | null; label: string };

const panel = "min-w-0 rounded-md border border-hairline bg-surface p-4";
const field = "mt-1.5 w-full rounded border border-hairline bg-canvas px-2.5 py-2 text-sm text-ink";
const buttonBase = "inline-flex min-h-9 items-center justify-center gap-2 rounded border px-3 py-2 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-butter disabled:cursor-not-allowed disabled:opacity-50";
const button = `${buttonBase} border-hairline bg-canvas text-ink hover:bg-surface-hover`;
const primary = `${buttonBase} border-butter bg-butter text-butter-ink hover:bg-butter/85`;

const initialCopy = {
  teaser: "Something new is coming this week. What do you think it is?",
  poll: "Which one would you pick? Vote below and tell me why.",
};

function makeCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = COMMUNITY_SQUARE_SIZE;
  return canvas;
}

async function openPhoto(file: File): Promise<Photo> {
  if (!isBatchImage(file)) throw new Error("Choose a PNG, JPEG, WebP, AVIF, or GIF image.");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("This image could not be opened. Try another file.");
  });
  try {
    const canvas = makeCanvas();
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is unavailable in this browser.");
    drawSquareImage(ctx, bitmap, bitmap.width, bitmap.height);
    return { canvas, name: file.name };
  } finally {
    bitmap.close();
  }
}

async function encodeCard(draw: DrawCard) {
  const canvas = makeCanvas();
  try {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is unavailable in this browser.");
    draw(ctx);
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!png?.size) throw new Error("Could not encode the PNG. Try again.");
    return png;
  } finally {
    canvas.width = canvas.height = 0;
  }
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function CardPreview({ draw, description }: { draw: DrawCard; description?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, COMMUNITY_SQUARE_SIZE, COMMUNITY_SQUARE_SIZE);
    draw(ctx);
  }, [draw]);

  return (
    <canvas ref={ref} width={COMMUNITY_SQUARE_SIZE} height={COMMUNITY_SQUARE_SIZE}
      role={description ? "img" : undefined} aria-label={description} aria-hidden={description ? undefined : true}
      className="block aspect-square w-full" />
  );
}

export function YtCommunityPostStudioToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}) {
  const id = useId();
  const [mode, setMode] = useState<Mode>("teaser");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [channel, setChannel] = useState("Your Channel");
  const [avatar, setAvatar] = useState<Photo | null>(null);
  const [copy, setCopy] = useState(initialCopy);
  const [preset, setPreset] = useState<TeaserPreset>("announcement");
  const [headline, setHeadline] = useState<string>(TEASER_PRESETS.announcement.headline);
  const [detail, setDetail] = useState<string>(TEASER_PRESETS.announcement.detail);
  const [count, setCount] = useState(4);
  const [options, setOptions] = useState<PollOption[]>(() =>
    POLL_OPTION_LETTERS.map((letter) => ({ letter, photo: null, label: "" })),
  );
  const [badges, setBadges] = useState(true);
  const [labelBars, setLabelBars] = useState(false);
  const [vote, setVote] = useState<PollOptionLetter | null>(null);
  const [textOptions, setTextOptions] = useState("");
  const [activity, setActivity] = useState<Activity | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const operation = useRef<AbortController | null>(null);

  useEffect(() => () => operation.current?.abort(), []);

  const postText = copy[mode];
  const channelName = channel.trim() || "Your Channel";
  const initials = channelName.split(/\s+/u).slice(0, 2).map((word) => Array.from(word)[0]).join("").toUpperCase();
  const activeOptions = options.slice(0, count);
  const readyImages = activeOptions.filter(({ photo }) => photo).length;
  const validLabels = activeOptions.every(({ label }) => validatePollOption(label, "image").valid);
  const canExport = mode === "teaser" || (readyImages === count && validLabels);
  const textLines = textOptions.trim() ? textOptions.trim().split(/\r?\n/u) : [];
  const dark = theme === "dark";

  function updateCopy(value: string) {
    setCopy((current) => ({ ...current, [mode]: value }));
    setVote(null);
    setNotice("");
  }

  function updateOption(letter: PollOptionLetter, patch: Partial<Omit<PollOption, "letter">>) {
    setOptions((current) => current.map((option) => option.letter === letter ? { ...option, ...patch } : option));
    setVote(null);
  }

  const paintTeaser: DrawCard = (ctx) => drawTeaserCard(ctx, { preset, headline, detail });

  function paintPoll(ctx: CanvasRenderingContext2D, option: PollOption, photo: Photo) {
    drawPollCard(ctx, photo.canvas, {
      badge: badges ? option.letter : undefined,
      label: labelBars ? option.label : undefined,
    });
  }

  async function run(next: Activity, action: (signal: AbortSignal) => Promise<void>) {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setActivity(next);
    setNotice("");
    setError("");
    try {
      await action(controller.signal);
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(cause instanceof Error ? cause.message : "Something went wrong. Try again.");
      }
    } finally {
      operation.current = null;
      if (!controller.signal.aborted) setActivity(null);
    }
  }

  function upload(file: File, apply: (photo: Photo) => void) {
    return run("Reading image…", async (signal) => {
      const photo = await openPhoto(file);
      if (!signal.aborted) apply(photo);
    });
  }

  useIncomingPayload(incomingPayload, ({ kind, file }) => {
    if (kind === "image" && file) void upload(file, setAvatar);
  });

  function exportPost() {
    if (!canExport) return;
    return run("Preparing export…", async (signal) => {
      if (mode === "teaser") {
        const png = await encodeCard(paintTeaser);
        signal.throwIfAborted();
        download(png, TEASER_FILENAME);
      } else {
        const entries = [];
        for (const option of activeOptions) {
          const { letter, photo } = option;
          if (!photo) throw new Error(`Add an image for option ${letter}.`);
          const blob = await encodeCard((ctx) => paintPoll(ctx, option, photo));
          signal.throwIfAborted();
          entries.push({ filename: pollCardFilename(letter), blob });
        }
        const zip = await createStoredZip(entries, signal);
        signal.throwIfAborted();
        download(zip, POLL_ZIP_FILENAME);
      }
      setNotice(mode === "teaser" ? "PNG download started." : "ZIP download started.");
      onRunComplete?.();
    });
  }

  function copyPostText() {
    return run("Copying text…", async (signal) => {
      try {
        await navigator.clipboard.writeText(postText.trim());
      } catch {
        throw new Error("Clipboard access failed. Select and copy the text from the Post copy field.");
      }
      signal.throwIfAborted();
      setNotice("Post text copied.");
      onRunComplete?.();
    });
  }

  return (
    <div className="mx-auto w-full max-w-[1120px] space-y-6 px-5 py-7 lg:px-9">
      <header className="border-b border-hairline pb-5">
        <h1 className="text-2xl font-bold tracking-display text-ink">YouTube Community Post &amp; Poll Graphic Studio</h1>
        <p className="mt-1 text-sm text-ink-muted">Draft a post and prepare square graphics for your channel. Images stay in your browser.</p>
      </header>

      <fieldset aria-label="Studio mode" disabled={Boolean(activity)} className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={mode === "teaser"} className={mode === "teaser" ? primary : button}
          onClick={() => { setMode("teaser"); setVote(null); setNotice(""); setError(""); }}>Square Teaser Graphic</button>
        <button type="button" aria-pressed={mode === "poll"} className={mode === "poll" ? primary : button}
          onClick={() => { setMode("poll"); setVote(null); setNotice(""); setError(""); }}>4-Option Image Poll Pack</button>
      </fieldset>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(18rem,1fr)_minmax(0,1.55fr)]">
        <fieldset disabled={Boolean(activity)} className="min-w-0 space-y-4 text-sm text-ink-muted">
          <section className={panel} aria-labelledby={`${id}-post-heading`}>
            <h2 id={`${id}-post-heading`} className="mb-3 text-base font-semibold text-ink">Post details</h2>
            <div className="space-y-3">
              <label className="block">
                Channel name
                <input className={field} value={channel} maxLength={100}
                  onChange={(event) => setChannel(event.target.value)} />
              </label>
              <div>
                <label className="block">
                  Channel avatar <span className="text-xs">(optional)</span>
                  <input className={field} type="file" accept={BATCH_IMAGE_ACCEPT} onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = "";
                    if (file) void upload(file, setAvatar);
                  }} />
                </label>
                {avatar && (
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="truncate text-xs" title={avatar.name}>{avatar.name}</span>
                    <button type="button" className={button} onClick={() => setAvatar(null)}>Remove avatar</button>
                  </div>
                )}
              </div>
              <label className="block">
                Post copy
                <textarea className={field} rows={4} value={postText} onChange={(event) => updateCopy(event.target.value)} />
              </label>
              <div>
                <p className="mb-1.5 text-xs font-medium">Add an engagement hook</p>
                <div className="flex flex-wrap gap-1.5">
                  {ENGAGEMENT_HOOKS.map(({ label, text }) => (
                    <button key={label} type="button" className={button} onClick={() => {
                      updateCopy([postText.trimEnd(), text].filter(Boolean).join("\n\n"));
                    }}>{label}</button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {mode === "teaser" ? (
            <section className={panel} aria-labelledby={`${id}-teaser-heading`}>
              <h2 id={`${id}-teaser-heading`} className="mb-3 text-base font-semibold text-ink">Teaser design</h2>
              <div className="space-y-3">
                <label className="block">
                  Template
                  <select className={field} value={preset} onChange={(event) => {
                    const selection = event.target.value as TeaserPreset;
                    if (headline === TEASER_PRESETS[preset].headline) setHeadline(TEASER_PRESETS[selection].headline);
                    if (detail === TEASER_PRESETS[preset].detail) setDetail(TEASER_PRESETS[selection].detail);
                    setPreset(selection);
                  }}>
                    {Object.entries(TEASER_PRESETS).map(([key, template]) =>
                      <option key={key} value={key}>{template.label}</option>,
                    )}
                  </select>
                </label>
                <label className="block">
                  Graphic headline
                  <input className={field} value={headline} maxLength={90}
                    placeholder={TEASER_PRESETS[preset].headline} onChange={(event) => setHeadline(event.target.value)} />
                </label>
                <label className="block">
                  Supporting line <span className="text-xs">(optional)</span>
                  <input className={field} value={detail} maxLength={80} onChange={(event) => setDetail(event.target.value)} />
                </label>
              </div>
            </section>
          ) : (
            <section className={panel} aria-labelledby={`${id}-poll-heading`}>
              <h2 id={`${id}-poll-heading`} className="mb-3 text-base font-semibold text-ink">Image poll options</h2>
              <label className="block">
                Number of options
                <select className={field} value={count} onChange={(event) => {
                  setCount(Number(event.target.value));
                  setVote(null);
                }}>
                  {[2, 3, 4].map((number) => <option key={number}>{number}</option>)}
                </select>
              </label>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" className="accent-butter" checked={badges}
                    onChange={(event) => setBadges(event.target.checked)} />
                  Corner badges
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" className="accent-butter" checked={labelBars}
                    onChange={(event) => setLabelBars(event.target.checked)} />
                  Label bars
                </label>
              </div>
              <p className="mt-3 text-xs">Images are cropped from the center to fill the square.</p>
              <div className="mt-3 space-y-2">
                {activeOptions.map(({ letter, label, photo }) => {
                  const validation = validatePollOption(label, "image");
                  const countId = `${id}-option-${letter}-count`;
                  return (
                    <fieldset key={letter} className="min-w-0 rounded border border-hairline px-3 pb-3">
                      <legend className="px-1 text-xs font-semibold text-ink">Option {letter}</legend>
                      <label className="block text-xs">
                        Image for option {letter}
                        <input type="file" accept={BATCH_IMAGE_ACCEPT} className={field} onChange={(event) => {
                          const file = event.currentTarget.files?.[0];
                          event.currentTarget.value = "";
                          if (file) void upload(file, (nextPhoto) => updateOption(letter, { photo: nextPhoto }));
                        }} />
                      </label>
                      {photo && (
                        <div className="mt-1 flex items-center justify-between gap-2">
                          <span className="truncate text-xs" title={photo.name}>{photo.name}</span>
                          <button type="button" className={button} onClick={() => updateOption(letter, { photo: null })}
                            aria-label={`Remove image for option ${letter}`}>Remove</button>
                        </div>
                      )}
                      <label className="mt-2 block text-xs">
                        Label for option {letter} (optional)
                        <input className={field} value={label} aria-invalid={!validation.valid} aria-describedby={countId}
                          onChange={(event) => updateOption(letter, { label: event.target.value })} />
                      </label>
                      <p id={countId} className="mt-1 text-xs">
                        {validation.characters} / {validation.limit} characters
                        {!validation.valid && <span className="ml-1 font-semibold text-ink">Shorten this label.</span>}
                      </p>
                    </fieldset>
                  );
                })}
              </div>
            </section>
          )}

          <details className={panel}>
            <summary className="cursor-pointer font-semibold text-ink">Text poll copy checker</summary>
            <label className="mt-2 block text-xs">
              Enter 2–4 options, one per line. Each option can be up to {POLL_OPTION_LIMITS.text} characters.
              <textarea className={field} value={textOptions} rows={4} onChange={(event) => setTextOptions(event.target.value)} />
            </label>
            {!!textLines.length && (
              <ul className="mt-2 space-y-1 text-xs" aria-live="polite">
                {(textLines.length < 2 || textLines.length > 4) && <li>Enter 2–4 options.</li>}
                {textLines.slice(0, 4).map((line, index) => {
                  const { characters, limit, valid } = validatePollOption(line, "text");
                  return (
                    <li key={index}>
                      Option {POLL_OPTION_LETTERS[index]} · {characters} / {limit} characters
                      {!valid && (characters === 0 ? " · Enter an option" : " · Shorten this option")}
                    </li>
                  );
                })}
              </ul>
            )}
          </details>
        </fieldset>

        <section className={`${panel} space-y-4`} aria-labelledby={`${id}-preview-heading`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id={`${id}-preview-heading`} className="text-base font-semibold text-ink">Community post preview</h2>
            <div className="flex gap-1.5" role="group" aria-label="Preview theme">
              <button type="button" aria-pressed={!dark} className={!dark ? primary : button}
                onClick={() => setTheme("light")}>Light</button>
              <button type="button" aria-pressed={dark} className={dark ? primary : button}
                onClick={() => setTheme("dark")}>Dark</button>
            </div>
          </div>

          <article className={`mx-auto max-w-[560px] rounded-xl border p-3 font-sans sm:p-4 ${dark ? "border-neutral-700 bg-neutral-950 text-neutral-100" : "border-neutral-200 bg-white text-neutral-950"}`}>
            <header className="flex items-center gap-3">
              <div className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-violet-800 text-sm font-bold text-white" aria-hidden="true">
                {avatar ? <CardPreview draw={(ctx) => ctx.drawImage(avatar.canvas, 0, 0)} /> : initials}
              </div>
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold">{channelName}</p>
                <p className={`text-xs ${dark ? "text-neutral-400" : "text-neutral-600"}`}>Just now</p>
              </div>
            </header>
            <p className="my-3 whitespace-pre-wrap break-words text-sm">
              {postText.trim() || (mode === "poll" ? "Ask your community a question…" : "Write something for your community…")}
            </p>

            {mode === "teaser" ? (
              <div className="overflow-hidden rounded-lg">
                <CardPreview draw={paintTeaser}
                  description={[headline.trim() || TEASER_PRESETS[preset].headline, detail.trim()].filter(Boolean).join(". ")} />
              </div>
            ) : (
              <>
                <div role="group" aria-label="Preview poll options" className="grid grid-cols-2 gap-2">
                  {activeOptions.map((option) => {
                    const { letter, photo, label } = option;
                    const selected = vote === letter;
                    const caption = label.trim() || `Option ${letter}`;
                    return (
                      <button key={letter} type="button" aria-pressed={selected} onClick={() => setVote(letter)}
                        className={`min-w-0 overflow-hidden rounded-lg border text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${selected ? "border-blue-500 ring-1 ring-blue-500" : dark ? "border-neutral-700 hover:bg-neutral-800" : "border-neutral-300 hover:bg-neutral-100"}`}>
                        <span className="sr-only">{label.trim() && `Option ${letter} · `}</span>
                        {photo ? <CardPreview draw={(ctx) => paintPoll(ctx, option, photo)} /> : (
                          <span className={`grid aspect-square place-items-center ${dark ? "bg-neutral-900 text-neutral-400" : "bg-neutral-100 text-neutral-600"}`}>
                            <ImagePlus size={24} aria-hidden="true" />
                          </span>
                        )}
                        <span className="block break-words px-2.5 py-2 text-xs font-semibold">
                          {caption}{vote && <span className="ml-1.5 tabular-nums">{selected ? "100%" : "0%"}</span>}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className={`mt-2 flex items-center justify-between gap-2 text-xs ${dark ? "text-neutral-400" : "text-neutral-600"}`}>
                  <span role="status">{vote ? "1 preview vote" : "Choose an option to preview a vote"}</span>
                  {vote && <button type="button" className="underline" onClick={() => setVote(null)}>Reset vote</button>}
                </div>
              </>
            )}

            <div className={`mt-3 flex gap-4 border-t pt-3 ${dark ? "border-neutral-800 text-neutral-300" : "border-neutral-200 text-neutral-700"}`} aria-hidden="true">
              <ThumbsUp size={16} /><ThumbsDown size={16} /><MessageSquare size={16} />
            </div>
          </article>

          <div className="flex flex-wrap gap-2">
            <button type="button" className={primary} disabled={Boolean(activity) || !canExport} onClick={exportPost}>
              {mode === "teaser" ? <Download size={15} aria-hidden="true" /> : <Archive size={15} aria-hidden="true" />}
              {mode === "teaser" ? "Download 1080 × 1080 PNG" : "Download image poll ZIP"}
            </button>
            <button type="button" className={button} disabled={Boolean(activity) || !postText.trim()} onClick={copyPostText}>
              <Copy size={15} aria-hidden="true" /> Copy Post Text
            </button>
          </div>
          {mode === "poll" && (
            <p className="text-xs text-ink-muted">
              {readyImages} / {count} images ready · 1080 × 1080 PNGs in poll order
              {!validLabels && " · Shorten over-limit labels before exporting."}
            </p>
          )}
          <div role="status" className="text-xs text-ink-muted">{activity || notice}</div>
          {error && <p role="alert" className="text-sm text-ink">{error}</p>}
        </section>
      </div>
    </div>
  );
}
