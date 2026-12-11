"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Clipboard, Code2, Download, ImagePlus, Link2, Lock, X } from "lucide-react";
import {
  buildOgMetaTags,
  exportOgPng,
  OG_ASPECTS,
  OG_EXPORT_SCALE,
  OG_FONTS,
  OG_TEMPLATES,
  OG_THEMES,
  OG_WIDTH,
  renderOgCard,
  type OgCard,
  type OgImages,
} from "@/lib/og-studio";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

const initialCard: OgCard = {
  template: "editorial",
  aspect: "og",
  font: "Serif",
  title: "A better way to share your work",
  subtitle: "A field guide to making a good first impression online.",
  eyebrow: "The creator guide",
  domain: "example.com",
  author: "Alex Morgan",
  role: "Editor",
  start: OG_THEMES.espresso.start,
  end: OG_THEMES.espresso.end,
  accent: OG_THEMES.espresso.accent,
  angle: 125,
  texture: "dots",
  blur: 0,
  dim: 35,
};

const tabs = { Content: "Content", Design: "Design", Images: "Images", Metadata: "Metadata" } as const;
const platforms = {
  raw: "Raw Canvas",
  x: "X / Twitter Card",
  linkedin: "LinkedIn Share",
  chat: "iMessage / Slack Link Unfurl",
} as const;

const imageLabels = {
  avatar: "Author avatar",
  hero: "Hero / feature image",
  wallpaper: "Background wallpaper",
} as const;

const control = "w-full min-w-0 rounded-md border border-hairline bg-canvas px-3 py-2 text-sm text-ink outline-none focus-visible:border-butter";
const secondary = "inline-flex items-center justify-center gap-2 rounded-md border border-hairline-strong bg-surface px-3 py-2 text-xs font-semibold text-ink hover:bg-surface-elevated focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-50";
const primary = "inline-flex items-center justify-center gap-2 rounded-md bg-butter px-3 py-2 text-xs font-bold text-butter-ink hover:bg-butter-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-50";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block min-w-0 space-y-1.5 text-xs font-medium text-ink">
      <span>{label}</span>
      {children}
    </label>
  );
}

function Segments<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: Readonly<Record<T, string>>;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1 rounded-lg border border-hairline bg-canvas p-1">
      {(Object.keys(options) as T[]).map((key) => (
        <label key={key} className="relative flex flex-auto cursor-pointer">
          <input
            type="radio"
            name={label}
            value={key}
            checked={key === value}
            onChange={() => onChange(key)}
            className="peer sr-only"
          />
          <span className="flex flex-1 items-center justify-center rounded-md px-2.5 py-2 text-center text-[11px] font-semibold text-ink-muted hover:text-ink peer-checked:bg-butter peer-checked:text-butter-ink peer-focus-visible:outline-2 peer-focus-visible:outline-butter">
            {options[key]}
          </span>
        </label>
      ))}
    </div>
  );
}

function cropRatio(platform: keyof typeof platforms, chat: "iMessage" | "Slack") {
  // shortcut: model one common layout per client until client-specific variants are needed.
  if (platform === "x") return 2;
  if (platform === "linkedin" || chat === "Slack") return 1.91;
  return 1.6;
}

export function OgStudioToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete: () => void;
}) {
  const [card, setCard] = useState(initialCard);
  const [tab, setTab] = useState<keyof typeof tabs>("Content");
  const [platform, setPlatform] = useState<keyof typeof platforms>("raw");
  const [chat, setChat] = useState<"iMessage" | "Slack">("iMessage");
  const [images, setImages] = useState<OgImages>({});
  const [fileNames, setFileNames] = useState<Partial<Record<keyof OgImages, string>>>({});
  const [pending, setPending] = useState<Partial<Record<keyof OgImages, boolean>>>({});
  const [pageUrl, setPageUrl] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [imageAlt, setImageAlt] = useState("");
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [exporting, setExporting] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const assets = useRef<OgImages>({});
  const requests = useRef({ avatar: 0, hero: 0, wallpaper: 0 });
  const height = OG_ASPECTS[card.aspect].height;
  const loadingImages = Object.values(pending).some(Boolean);
  const raw = platform === "raw";
  const ratio = raw ? OG_WIDTH / height : cropRatio(platform, chat);
  const crop = Math.max(0, Math.round(height - OG_WIDTH / ratio));
  const cropWidth = Math.max(0, Math.round(OG_WIDTH - height * ratio));
  const slack = platform === "chat" && chat === "Slack";
  const hostname = URL.canParse(pageUrl) ? new URL(pageUrl).hostname : "";
  const site = hostname || card.domain.trim() || "example.com";
  const title = card.title.trim() || site;
  let tags = "";
  let tagError = "";
  try {
    tags = buildOgMetaTags(card, pageUrl, imageUrl, imageAlt);
  } catch (error) {
    tagError = (error as Error).message;
  }

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (canvas.current) renderOgCard(canvas.current, card, assets.current, 0.6);
    });
    return () => cancelAnimationFrame(frame);
  }, [card, images]);

  useEffect(() => {
    const currentAssets = assets.current;
    const currentRequests = requests.current;
    return () => {
      for (const slot of Object.keys(imageLabels) as (keyof OgImages)[]) {
        currentRequests[slot]++;
        currentAssets[slot]?.close();
        delete currentAssets[slot];
      }
    };
  }, []);

  function update<K extends keyof OgCard>(key: K, value: OgCard[K]) {
    setCard((previous) => ({ ...previous, [key]: value }));
  }

  async function loadImage(slot: keyof OgImages, file?: File) {
    const request = ++requests.current[slot];
    setNotice(null);
    setPending((previous) => ({ ...previous, [slot]: !!file }));
    try {
      const bitmap = file ? await createImageBitmap(file) : undefined;
      if (requests.current[slot] !== request) {
        bitmap?.close();
        return;
      }
      assets.current[slot]?.close();
      assets.current[slot] = bitmap;
      setImages({ ...assets.current });
      setFileNames((previous) => ({ ...previous, [slot]: file?.name }));
    } catch {
      if (requests.current[slot] === request) {
        setNotice({ text: `Could not open the ${imageLabels[slot].toLowerCase()}. Try a PNG, JPEG, or WebP file.`, error: true });
      }
    } finally {
      if (requests.current[slot] === request) setPending((previous) => ({ ...previous, [slot]: false }));
    }
  }

  useIncomingPayload(incomingPayload, ({ kind, file }) => {
    if (kind === "image" && file) void loadImage("hero", file);
  });

  async function exportImage(copy: boolean) {
    setNotice(null);
    setExporting(true);
    try {
      if (copy) {
        if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
          throw new Error("Image clipboard access is unavailable. Use Download PNG instead.");
        }
        // Pass the pending blob to write immediately while the click still grants clipboard access.
        const png = exportOgPng(card, images);
        try {
          await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
        } catch {
          await png;
          throw new Error("Image clipboard access was blocked. Use Download PNG instead.");
        }
      } else {
        const url = URL.createObjectURL(await exportOgPng(card, images));
        const link = document.createElement("a");
        link.href = url;
        link.download = `social-card-${OG_WIDTH * OG_EXPORT_SCALE}x${height * OG_EXPORT_SCALE}.png`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 30_000);
      }
      onRunComplete();
      setNotice({ text: copy ? "PNG copied to clipboard." : "PNG download started." });
    } catch (error) {
      setNotice({ text: (error as Error).message, error: true });
    } finally {
      setExporting(false);
    }
  }

  async function copyTags() {
    if (!tags) {
      setNotice({ text: tagError, error: true });
      return;
    }
    try {
      await navigator.clipboard.writeText(tags);
      onRunComplete();
      setNotice({ text: "Open Graph and Twitter tags copied." });
    } catch {
      setNotice({ text: "Clipboard access was blocked. Select the HTML snippet and copy it manually.", error: true });
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1360px] space-y-6 px-4 py-7 sm:px-6 lg:px-9">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-display text-ink">OG Image &amp; Social Card Studio</h1>
          <p className="mt-1 text-sm text-ink-muted">Design the image people see when you share a link.</p>
        </div>
        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-sage"><Lock size={13} /> Edits and images stay in your browser</p>
      </header>

      <div className="grid items-start gap-5 xl:grid-cols-[330px_minmax(0,1fr)]">
        <section aria-label="Card controls" className="min-w-0 rounded-xl border border-hairline bg-surface p-4">
          <Segments
            label="Card controls"
            value={tab}
            options={tabs}
            onChange={setTab}
          />

          <div className="mt-5 space-y-4">
            {tab === "Content" && (
              <>
                <Field label="Template">
                  <select className={control} value={card.template} onChange={(e) => update("template", e.target.value as OgCard["template"])}>
                    {Object.entries(OG_TEMPLATES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                  </select>
                </Field>
                <Field label="Title">
                  <textarea className={control} rows={2} maxLength={250} value={card.title} onChange={(e) => update("title", e.target.value)} />
                </Field>
                <Field label="Subtitle">
                  <textarea className={control} rows={2} maxLength={350} value={card.subtitle} onChange={(e) => update("subtitle", e.target.value)} />
                </Field>
                <Field label="Eyebrow / category pill">
                  <input className={control} maxLength={80} value={card.eyebrow} onChange={(e) => update("eyebrow", e.target.value)} />
                </Field>
                <Field label="Domain / URL watermark">
                  <input className={control} maxLength={150} value={card.domain} onChange={(e) => update("domain", e.target.value)} />
                </Field>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Author name">
                    <input className={control} maxLength={100} value={card.author} onChange={(e) => update("author", e.target.value)} />
                  </Field>
                  <Field label="Author role">
                    <input className={control} maxLength={100} value={card.role} onChange={(e) => update("role", e.target.value)} />
                  </Field>
                </div>
              </>
            )}

            {tab === "Design" && (
              <>
                <Field label="Aspect preset">
                  <select className={control} value={card.aspect} onChange={(e) => update("aspect", e.target.value as OgCard["aspect"])}>
                    {Object.entries(OG_ASPECTS).map(([id, preset]) => (
                      <option key={id} value={id}>{preset.label} · {OG_WIDTH} × {preset.height}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Font pairing">
                  <select className={control} value={card.font} onChange={(e) => update("font", e.target.value as OgCard["font"])}>
                    {Object.keys(OG_FONTS).map((font) => <option key={font}>{font}</option>)}
                  </select>
                </Field>
                <fieldset className="space-y-2">
                  <legend className="text-xs font-medium text-ink">Themes</legend>
                  <div className="grid grid-cols-3 gap-2">
                    {Object.entries(OG_THEMES).map(([id, theme]) => (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={theme.start === card.start && theme.end === card.end && theme.accent === card.accent}
                        onClick={() => setCard((previous) => ({ ...previous, start: theme.start, end: theme.end, accent: theme.accent }))}
                        className="space-y-1 rounded-md border border-hairline bg-canvas p-1.5 text-[10px] text-ink hover:border-butter aria-pressed:border-butter"
                      >
                        <span className="flex h-7 items-end rounded-sm p-1" style={{ background: `linear-gradient(125deg, ${theme.start}, ${theme.end})` }}>
                          <span className="size-2 rounded-full" style={{ background: theme.accent }} />
                        </span>
                        <span className="block">{theme.label}</span>
                      </button>
                    ))}
                  </div>
                </fieldset>
                <fieldset className="space-y-2">
                  <legend className="text-xs font-medium text-ink">Gradient &amp; accent</legend>
                  <div className="grid grid-cols-3 gap-2">
                    {([["start", "Start"], ["end", "End"], ["accent", "Accent"]] as const).map(([key, label]) => (
                      <Field key={key} label={label}>
                        <input type="color" className="block h-9 w-full cursor-pointer rounded-md border border-hairline bg-canvas p-1" value={card[key]} onChange={(e) => update(key, e.target.value.toUpperCase())} />
                      </Field>
                    ))}
                  </div>
                  <Field label={`Gradient angle · ${card.angle}°`}>
                    <input type="range" className="block w-full" min={0} max={360} value={card.angle} onChange={(e) => update("angle", e.target.valueAsNumber)} />
                  </Field>
                  {images.wallpaper && <p className="text-xs text-ink-muted">Remove the wallpaper in Images to show the gradient.</p>}
                </fieldset>
                <Segments
                  label="Texture"
                  value={card.texture}
                  options={{ none: "No texture", dots: "Dots", grid: "Grid", noise: "Noise" }}
                  onChange={(value) => update("texture", value)}
                />
              </>
            )}

            {tab === "Images" && (
              <>
                {(Object.keys(imageLabels) as (keyof OgImages)[]).map((slot) => (
                  <div className="rounded-lg border border-hairline bg-canvas p-3" key={slot}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-ink">{imageLabels[slot]}</p>
                      {(fileNames[slot] || pending[slot]) && (
                        <button type="button" aria-label={`Remove ${imageLabels[slot].toLowerCase()}`} className="rounded p-1 text-ink-muted hover:bg-surface hover:text-ink" onClick={() => void loadImage(slot)}>
                          <X size={14} />
                        </button>
                      )}
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <label className={`${secondary} relative shrink-0 cursor-pointer focus-within:outline-2 focus-within:outline-butter`}>
                        <ImagePlus size={14} /> {fileNames[slot] ? "Replace" : "Upload"}
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          aria-label={`Upload ${imageLabels[slot].toLowerCase()}`}
                          onChange={(event) => {
                            const file = event.currentTarget.files?.[0];
                            if (file) void loadImage(slot, file);
                            event.currentTarget.value = "";
                          }}
                        />
                      </label>
                      <span className="truncate text-xs text-ink-muted" title={fileNames[slot]}>
                        {pending[slot] ? "Loading image…" : fileNames[slot] || "No file selected"}
                      </span>
                    </div>
                  </div>
                ))}
                {images.wallpaper && (
                  <>
                    <Field label={`Wallpaper blur · ${card.blur} px`}>
                      <input type="range" className="block w-full" min={0} max={32} value={card.blur} onChange={(e) => update("blur", e.target.valueAsNumber)} />
                    </Field>
                    <Field label={`Wallpaper dim · ${card.dim}%`}>
                      <input type="range" className="block w-full" min={0} max={90} value={card.dim} onChange={(e) => update("dim", e.target.valueAsNumber)} />
                    </Field>
                  </>
                )}
              </>
            )}

            {tab === "Metadata" && (
              <>
                <p className="text-xs leading-relaxed text-ink-muted">Host the downloaded PNG at a public URL. Paste the generated tags into your page’s HTML head.</p>
                <Field label="Public page URL">
                  <input type="url" className={control} value={pageUrl} placeholder="https://example.com/article" onChange={(e) => setPageUrl(e.target.value)} />
                </Field>
                <Field label="Public image URL">
                  <input type="url" className={control} value={imageUrl} placeholder="https://example.com/card.png" onChange={(e) => setImageUrl(e.target.value)} />
                </Field>
                <Field label="Image alt text">
                  <textarea className={control} rows={2} maxLength={420} placeholder={title} value={imageAlt} onChange={(e) => setImageAlt(e.target.value)} />
                </Field>
                {tags && (
                  <Field label="HTML snippet">
                    <textarea className={`${control} font-mono text-xs`} rows={6} readOnly value={tags} />
                  </Field>
                )}
                <button type="button" className={secondary} onClick={() => void copyTags()}><Code2 size={14} /> Copy HTML meta tags</button>
              </>
            )}
          </div>
        </section>

        <section aria-labelledby="og-preview-title" className="min-w-0 overflow-hidden rounded-xl border border-hairline bg-surface">
          <div className="space-y-3 border-b border-hairline p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="og-preview-title" className="text-sm font-semibold text-ink">Live preview</h2>
              <span className="font-mono text-xs text-ink-muted">{OG_WIDTH} × {height}</span>
            </div>
            <Segments label="Preview platform" value={platform} options={platforms} onChange={setPlatform} />
          </div>

          <div className="bg-canvas bg-dot-grid px-3 py-5 sm:p-6">
            {platform === "chat" && (
              <div className="mx-auto mb-4 max-w-[290px]">
                <Segments label="Messaging client" value={chat} options={{ iMessage: "iMessage", Slack: "Slack" }} onChange={setChat} />
              </div>
            )}
            <div
              className={`relative mx-auto overflow-hidden border border-hairline-strong bg-surface shadow-sm ${raw ? "max-w-[760px] rounded-lg" : platform === "chat" ? "max-w-[360px] rounded-2xl" : "max-w-[550px] rounded-xl"} ${slack ? "border-l-4 border-l-butter" : ""}`}
              style={raw ? { width: `min(100%, ${470 * ratio}px)` } : undefined}
            >
              {slack && (
                <div className="space-y-1 px-3 py-2.5">
                  <p className="truncate text-[11px] text-ink-muted">{site}</p>
                  <p className="line-clamp-2 break-words text-sm font-semibold text-butter">{title}</p>
                  {card.subtitle.trim() && <p className="line-clamp-2 break-words text-xs text-ink">{card.subtitle}</p>}
                </div>
              )}
              <canvas
                ref={canvas}
                role="img"
                aria-label={`Card preview. ${title}`}
                className="block w-full object-cover"
                style={{ aspectRatio: ratio }}
              />
              {platform === "x" && (
                <div className="pointer-events-none absolute inset-x-3 bottom-3">
                  <div className="w-fit max-w-full rounded bg-black/80 px-2 py-1">
                    <p className="truncate text-xs font-medium text-white">{title}</p>
                  </div>
                </div>
              )}
              {!raw && !slack && (
                <div className={platform === "x" ? "sr-only" : `space-y-1 px-3 py-2.5 ${platform === "chat" ? "bg-surface-elevated" : "border-t border-hairline"}`}>
                  {platform !== "x" && <p className={`break-words text-sm font-semibold text-ink ${platform === "linkedin" ? "truncate" : "line-clamp-2"}`}>{title}</p>}
                  <p className="flex items-center gap-1 text-[11px] text-ink-muted"><Link2 size={12} className="shrink-0" /><span className="truncate">{site}</span></p>
                </div>
              )}
            </div>
            {!raw && (
              <p className="mt-4 text-center text-[11px] text-ink-muted">
                {ratio}:1 frame · {crop ? `${crop} px cropped vertically` : cropWidth ? `${cropWidth} px cropped horizontally` : "Full image"} · Layout varies by client and device
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-hairline p-4">
            <button type="button" className={primary} disabled={exporting || loadingImages} onClick={() => void exportImage(false)}>
              <Download size={14} /> Download PNG · 2×
            </button>
            <button type="button" className={secondary} disabled={exporting || loadingImages} onClick={() => void exportImage(true)}>
              <Clipboard size={14} /> Copy image
            </button>
            {tab !== "Metadata" && (
              <button type="button" className={secondary} onClick={() => setTab("Metadata")}>
                <Code2 size={14} /> HTML meta tags
              </button>
            )}
            <p role="status" className={`basis-full text-xs ${notice?.error ? "text-ink" : "text-sage"}`}>
              {notice?.text}
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
