"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Code2, Copy, Download, Globe2, ImagePlus, Lock, Smartphone, Type } from "lucide-react";
import {
  exportFavicon,
  FAVICON_PNGS,
  faviconAppName,
  faviconIntegration,
  ICO_NAME,
  loadFaviconLogo,
  MANIFEST_NAME,
  renderFavicon,
  validIconText,
} from "@/lib/favicon-studio";
import type { FaviconDesign, FaviconSource } from "@/lib/favicon-studio";
import type { IncomingPayload } from "@/types/workbench";

const PANEL = "min-w-0 rounded-lg border border-hairline bg-surface";
const BUTTON = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md border border-hairline-strong bg-surface px-3 text-xs font-medium text-ink hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-45";
const TOGGLE = BUTTON + " aria-pressed:border-butter aria-pressed:bg-canvas";
const INPUT = "min-h-9 w-full rounded-md border border-hairline-strong bg-canvas px-2.5 text-sm text-ink";
const LABEL = "grid min-w-0 gap-1.5 text-xs font-medium text-ink-muted";
const PACK_NAME = "favicon-pack.zip";

const INITIAL_DESIGN: FaviconDesign = {
  fill: "gradient",
  background: "#ffd798",
  gradientEnd: "#e28762",
  shape: "squircle",
  foreground: "#2f211b",
  ring: false,
  ringColor: "#854931",
  themeColor: "#473233",
};

const GRADIENTS = [
  { name: "Apricot", start: "#ffd798", end: "#e28762" },
  { name: "Moss", start: "#edf0b6", end: "#89a779" },
  { name: "Lilac", start: "#f2d6fd", end: "#9d8bdb" },
];

const DOWNLOADS = [
  { name: ICO_NAME, label: "16 + 32 px" },
  ...FAVICON_PNGS.map(({ name, size }) => ({ name, label: `${size} × ${size}` })),
  { name: MANIFEST_NAME, label: "Web app settings" },
];

function ColorField({ label, value, onChange }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className={LABEL}>
      {label}
      <span className="flex min-h-9 items-center gap-2 rounded-md border border-hairline-strong bg-canvas px-2">
        <input
          type="color"
          value={value}
          onChange={(event) => onChange(event.currentTarget.value)}
          className="h-6 w-7 shrink-0 cursor-pointer bg-transparent"
        />
        <span aria-hidden="true" className="font-mono text-[11px]">{value.toUpperCase()}</span>
      </span>
    </label>
  );
}

function Slider({ label, value, min, max, onChange }: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className={LABEL}>
      <span className="flex justify-between gap-2">
        {label}
        <span aria-hidden="true" className="font-mono text-ink">{value}%</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        aria-valuetext={`${value}%`}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
        className="w-full cursor-pointer"
      />
    </label>
  );
}

function PreviewCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <figure className="min-w-0 overflow-hidden rounded-md border border-hairline bg-canvas">
      {children}
      <figcaption className="border-t border-hairline px-3 py-2 text-[11px] font-medium text-ink-muted">
        {title}
      </figcaption>
    </figure>
  );
}

function PreviewIcon({ design, source, size, variant, className }: {
  design: FaviconDesign;
  source: FaviconSource;
  size: number;
  variant?: "apple" | "maskable";
  className: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (!canvas.current) return;
      try {
        renderFavicon(canvas.current, size, design, source, variant);
        setFailed(false);
      } catch {
        setFailed(true);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [design, source, size, variant]);

  return (
    <>
      <canvas ref={canvas} width={size} height={size} className={className} aria-hidden="true" />
      {failed && <span role="status" className="text-xs">Preview unavailable</span>}
    </>
  );
}

function IconPreviews({ design, source, appName }: {
  design: FaviconDesign;
  source: FaviconSource;
  appName: string;
}) {
  return (
    <section className={`${PANEL} p-4 sm:p-5`} aria-labelledby="favicon-preview-heading">
      <h2 id="favicon-preview-heading" className="text-sm font-semibold text-ink">Live previews</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <PreviewCard title="Browser tabs · light and dark">
            <div className="grid sm:grid-cols-2">
              {(["light", "dark"] as const).map((theme) => (
                <div
                  key={theme}
                  className={`min-w-0 px-3 pt-4 ${theme === "light" ? "bg-[#eae0d7] text-[#332923]" : "bg-[#272222] text-[#f5eae1]"}`}
                >
                  <div className={`flex min-w-0 items-center gap-2 rounded-t-md px-3 py-2 text-xs ${theme === "light" ? "bg-[#fff9f2]" : "bg-[#3d3433]"}`}>
                    <PreviewIcon design={design} source={source} size={16} className="size-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{appName}</span>
                    <span aria-hidden="true" className="opacity-55">×</span>
                  </div>
                </div>
              ))}
            </div>
          </PreviewCard>
        </div>

        <PreviewCard title="iOS home screen">
          <div className="flex h-32 flex-col items-center justify-center gap-1.5 bg-[linear-gradient(145deg,#663d41,#292a45)] px-3 text-[#fff8f4]">
            <PreviewIcon design={design} source={source} size={180} variant="apple" className="size-[62px] rounded-[23%] shadow-md" />
            <span className="max-w-full truncate text-[11px]">{appName}</span>
          </div>
        </PreviewCard>

        <PreviewCard title="Android adaptive mask">
          <div className="flex h-32 items-center justify-center gap-4 bg-[linear-gradient(145deg,#d7d9bd,#a6b4a2)] px-3">
            <PreviewIcon design={design} source={source} size={512} variant="maskable" className="size-[58px] rounded-full shadow-md" />
            <PreviewIcon design={design} source={source} size={512} variant="maskable" className="size-[58px] rounded-[28%] shadow-md" />
          </div>
        </PreviewCard>

        <div className="sm:col-span-2">
          <PreviewCard title="Google Search result">
            <div className="min-w-0 bg-[#fffaf5] px-4 py-4 text-[#292424]">
              <div className="flex items-center gap-2.5">
                <div className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full border border-[#e5ded7] bg-[#f4eee8]">
                  <PreviewIcon design={design} source={source} size={64} className="size-[18px]" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium">{appName}</div>
                  <div className="text-[11px] text-[#615951]">https://example.com</div>
                </div>
              </div>
              <div className="mt-2 truncate text-sm font-medium text-[#234e9b]">{appName} · Home</div>
            </div>
          </PreviewCard>
        </div>
      </div>
    </section>
  );
}

export function FaviconStudioToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete: () => void;
}) {
  const initialLogo = incomingPayload?.kind === "image" ? incomingPayload.file : undefined;
  const [mode, setMode] = useState<FaviconSource["kind"]>(initialLogo ? "logo" : "monogram");
  const [text, setText] = useState("A");
  const [weight, setWeight] = useState(800);
  const [logoFile, setLogoFile] = useState<File | null>(initialLogo ?? null);
  const [logoResult, setLogoResult] = useState<{
    file: File;
    image?: HTMLImageElement;
    error?: string;
  } | null>(null);
  const [padding, setPadding] = useState(14);
  const [scale, setScale] = useState(100);
  const [design, setDesign] = useState(INITIAL_DESIGN);
  const [appName, setAppName] = useState("My App");
  const [snippetType, setSnippetType] = useState<"html" | "next">("html");
  const [busy, setBusy] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState<{ text: string; error?: boolean } | null>(null);
  const [copyStatus, setCopyStatus] = useState("");
  const exporting = useRef(false);

  useEffect(() => {
    if (!logoFile) return;
    let cancelled = false;
    loadFaviconLogo(logoFile).then(
      (image) => {
        if (!cancelled) setLogoResult({ file: logoFile, image });
      },
      (error: unknown) => {
        if (!cancelled) {
          setLogoResult({ file: logoFile, error: error instanceof Error ? error.message : "The logo could not be opened." });
        }
      },
    );
    return () => { cancelled = true; };
  }, [logoFile]);

  const iconText = validIconText(text);
  const logo = logoResult?.file === logoFile ? logoResult : null;
  const source = useMemo<FaviconSource>(() => mode === "monogram"
    ? { kind: "monogram", text: iconText, weight }
    : { kind: "logo", image: logo?.image ?? null, padding, scale },
  [mode, iconText, weight, logo?.image, padding, scale]);

  const canExport = mode === "monogram" ? Boolean(iconText) : Boolean(logo?.image);
  const snippet = faviconIntegration(appName, design.themeColor)[snippetType];

  function updateDesign<Key extends keyof FaviconDesign>(key: Key, value: FaviconDesign[Key]) {
    setDesign((current) => ({ ...current, [key]: value }));
  }

  async function download(filename: string) {
    if (exporting.current || (!canExport && filename !== MANIFEST_NAME)) return;
    exporting.current = true;
    setBusy(true);
    setDownloadStatus(null);
    try {
      const blob = await exportFavicon(filename, design, source, appName);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      onRunComplete();
      setDownloadStatus({ text: `Download started · ${filename}` });
    } catch (error) {
      setDownloadStatus({ text: error instanceof Error ? error.message : "The download could not be created.", error: true });
    } finally {
      exporting.current = false;
      setBusy(false);
    }
  }

  async function copySnippet() {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopyStatus(snippetType === "html" ? "HTML head tags copied." : "Next.js metadata copied.");
    } catch {
      setCopyStatus("Clipboard access is unavailable. Select and copy the snippet manually.");
    }
  }

  function selectSnippet(type: typeof snippetType) {
    setSnippetType(type);
    setCopyStatus("");
  }

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-5 px-4 py-6 sm:px-8 sm:py-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">Favicon & App Icon Pack Generator</h1>
          <p className="mt-1.5 text-sm text-ink-muted">Design an icon, check how it reads at small sizes, and export it for your site.</p>
        </div>
        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-sage">
          <Lock size={13} aria-hidden="true" /> Images stay in your browser
        </p>
      </header>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <section className={`${PANEL} space-y-4 p-4 sm:p-5`} aria-labelledby="favicon-design-heading">
          <h2 id="favicon-design-heading" className="text-sm font-semibold text-ink">Icon design</h2>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Icon source">
            <button type="button" className={TOGGLE} aria-pressed={mode === "monogram"} onClick={() => setMode("monogram")}>
              <Type size={14} aria-hidden="true" /> Monogram / Emoji
            </button>
            <button type="button" className={TOGGLE} aria-pressed={mode === "logo"} onClick={() => setMode("logo")}>
              <ImagePlus size={14} aria-hidden="true" /> Upload logo
            </button>
          </div>

          {mode === "monogram" ? (
            <div className="grid grid-cols-2 items-start gap-3">
              <label className={LABEL}>
                Letters or emoji
                <input
                  className={INPUT}
                  value={text}
                  aria-invalid={!iconText}
                  aria-describedby="favicon-text-hint"
                  onChange={(event) => setText(event.currentTarget.value)}
                />
              </label>
              <label className={LABEL}>
                Font weight
                <select className={INPUT} value={weight} onChange={(event) => setWeight(Number(event.currentTarget.value))}>
                  <option value={400}>Regular</option>
                  <option value={600}>Semibold</option>
                  <option value={700}>Bold</option>
                  <option value={800}>Extra bold</option>
                  <option value={900}>Black</option>
                </select>
              </label>
              <p id="favicon-text-hint" className={`col-span-2 text-xs ${iconText ? "text-ink-muted" : "text-ink"}`}>
                Enter up to three letters or one emoji.
              </p>
              <ColorField label="Foreground" value={design.foreground} onChange={(value) => updateDesign("foreground", value)} />
            </div>
          ) : (
            <div className="space-y-3">
              <label className={LABEL}>
                Logo file
                <input
                  type="file"
                  accept="image/png,image/svg+xml,image/jpeg,image/webp,.png,.svg,.jpg,.jpeg,.webp"
                  aria-describedby="favicon-logo-status"
                  className={`${INPUT} py-1.5 file:mr-2 file:rounded-sm file:border-0 file:bg-surface-hover file:px-2 file:py-0.5 file:text-xs file:text-ink`}
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    if (file) setLogoFile(file);
                    event.currentTarget.value = "";
                  }}
                />
              </label>
              <p id="favicon-logo-status" role="status" className="truncate text-xs text-ink-muted">
                {logo?.error ?? (logoFile ? logo ? logoFile.name : "Opening logo…" : "PNG, SVG, JPG, or WebP")}
              </p>
              <Slider label="Padding" min={0} max={40} value={padding} onChange={setPadding} />
              <Slider label="Scale" min={25} max={200} value={scale} onChange={setScale} />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 border-t border-hairline pt-4">
            <label className={LABEL}>
              Background fill
              <select className={INPUT} value={design.fill} onChange={(event) => updateDesign("fill", event.currentTarget.value as FaviconDesign["fill"])}>
                <option value="solid">Solid</option>
                <option value="gradient">Gradient</option>
                <option value="transparent">Transparent</option>
              </select>
            </label>
            <label className={LABEL}>
              Corner shape
              <select className={INPUT} value={design.shape} onChange={(event) => updateDesign("shape", event.currentTarget.value as FaviconDesign["shape"])}>
                <option value="squircle">Squircle</option>
                <option value="circle">Circle</option>
                <option value="square">Square</option>
              </select>
            </label>
            {design.fill !== "transparent" && (
              <ColorField label={design.fill === "gradient" ? "Gradient start" : "Background"} value={design.background} onChange={(value) => updateDesign("background", value)} />
            )}
            {design.fill === "gradient" && (
              <>
                <ColorField label="Gradient end" value={design.gradientEnd} onChange={(value) => updateDesign("gradientEnd", value)} />
                <div className="col-span-2 flex flex-wrap gap-2" role="group" aria-label="Studio gradients">
                  {GRADIENTS.map(({ name, start, end }) => (
                    <button
                      key={name}
                      type="button"
                      className={TOGGLE}
                      aria-pressed={design.background === start && design.gradientEnd === end}
                      onClick={() => setDesign((current) => ({ ...current, background: start, gradientEnd: end }))}
                    >
                      <span className="size-3 rounded-full" style={{ background: `linear-gradient(135deg, ${start}, ${end})` }} aria-hidden="true" />
                      {name}
                    </button>
                  ))}
                </div>
              </>
            )}
            <label className="col-span-2 flex min-h-7 items-center gap-2 text-xs font-medium text-ink">
              <input type="checkbox" checked={design.ring} onChange={(event) => updateDesign("ring", event.currentTarget.checked)} />
              Border ring
            </label>
            {design.ring && <ColorField label="Ring color" value={design.ringColor} onChange={(value) => updateDesign("ringColor", value)} />}
          </div>
        </section>

        <div className="grid gap-4">
          <IconPreviews design={design} source={source} appName={faviconAppName(appName)} />
          <section className={`${PANEL} p-4 sm:p-5`} aria-labelledby="favicon-settings-heading">
            <h2 id="favicon-settings-heading" className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Smartphone size={15} aria-hidden="true" /> Web app settings
            </h2>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className={LABEL}>
                App name
                <input className={INPUT} value={appName} maxLength={80} onChange={(event) => setAppName(event.currentTarget.value)} />
              </label>
              <ColorField label="Theme color" value={design.themeColor} onChange={(value) => updateDesign("themeColor", value)} />
            </div>
            <p className="mt-3 text-xs text-ink-muted">
              iOS and Android maskable icons use full-bleed backgrounds. Transparent designs use the theme color on those icons.
            </p>
          </section>
        </div>
      </div>

      <section className={`${PANEL} p-4 sm:p-5`} aria-labelledby="favicon-export-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="favicon-export-heading" className="text-sm font-semibold text-ink">Export pack</h2>
          <button
            type="button"
            className="inline-flex min-h-9 items-center justify-center gap-2 rounded-md bg-butter px-3 text-xs font-semibold text-butter-ink hover:bg-butter-hover disabled:cursor-not-allowed disabled:opacity-45"
            disabled={busy || !canExport}
            onClick={() => void download(PACK_NAME)}
          >
            <Download size={15} aria-hidden="true" /> {busy ? "Preparing download…" : "Download complete ZIP pack"}
          </button>
        </div>
        <p className="mt-2 min-h-4 text-xs text-ink-muted">
          {!canExport && (mode === "logo" ? "Open a logo to enable icon downloads." : "Enter valid icon text to enable icon downloads.")}
        </p>
        <ul className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {DOWNLOADS.map(({ name, label }) => (
            <li key={name} className="min-w-0">
              <button
                type="button"
                className={`${BUTTON} w-full gap-2 py-2 text-left`}
                disabled={busy || (!canExport && name !== MANIFEST_NAME)}
                onClick={() => void download(name)}
              >
                <span className="min-w-0 flex-1">
                  <span className="block break-all font-mono text-[11px]">{name}</span>
                  <span className="block text-[11px] font-normal text-ink-muted">{label}</span>
                </span>
                <Download size={14} className="shrink-0" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
        <p role="status" className={`mt-2 min-h-4 text-xs ${downloadStatus?.error ? "text-ink" : "text-sage"}`}>{downloadStatus?.text}</p>
      </section>

      <section className={`${PANEL} p-4 sm:p-5`} aria-labelledby="favicon-integration-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="favicon-integration-heading" className="text-sm font-semibold text-ink">Install on your site</h2>
          <button type="button" className={BUTTON} onClick={() => void copySnippet()}>
            <Copy size={14} aria-hidden="true" /> Copy {snippetType === "html" ? "HTML" : "Next.js"}
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Integration format">
          <button type="button" className={TOGGLE} aria-pressed={snippetType === "html"} onClick={() => selectSnippet("html")}>
            <Globe2 size={14} aria-hidden="true" /> HTML head tags
          </button>
          <button type="button" className={TOGGLE} aria-pressed={snippetType === "next"} onClick={() => selectSnippet("next")}>
            <Code2 size={14} aria-hidden="true" /> Next.js metadata
          </button>
        </div>
        <p className="mt-3 text-xs text-ink-muted">
          {snippetType === "html"
            ? "Place the icon files and manifest at your site root, then paste these tags into your home page head."
            : "Place the icon files and manifest in public/. Merge these exports into your App Router root layout."}
        </p>
        <pre tabIndex={0} aria-label={snippetType === "html" ? "HTML head tags" : "Next.js metadata snippet"} className="mt-3 overflow-x-auto rounded-md border border-hairline bg-canvas p-3 font-mono text-xs leading-relaxed text-ink">
          <code>{snippet}</code>
        </pre>
        <p role="status" className="mt-2 min-h-4 text-xs text-ink-muted">{copyStatus}</p>
      </section>
    </div>
  );
}
