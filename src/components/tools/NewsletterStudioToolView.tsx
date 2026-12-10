"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  Clipboard,
  Copy,
  Download,
  FileText,
  GripVertical,
  Lock,
  Trash2,
} from "lucide-react";
import {
  ACCENT_SWATCHES,
  BLOCK_CATALOG,
  FONT_OPTIONS,
  GMAIL_CLIP_BYTES,
  INBOX_PREHEADER_LIMIT,
  INBOX_SUBJECT_LIMIT,
  NEWSLETTER_TEMPLATES,
  analyzeNewsletter,
  applyEmailPreviewMode,
  blockLabel,
  clipInboxText,
  compileNewsletterHtml,
  compileNewsletterPlainText,
  createBlock,
  duplicateBlock,
  formatByteSize,
  inboxPreviewLength,
  inboxSnippet,
  inkForAccent,
  moveBlock,
  newsletterFileName,
  normalizeHex,
  removeBlock,
  reorderBlocks,
  updateBlock,
  type BlockType,
  type CheckStatus,
  type DeliverabilityCheck,
  type EmailWidth,
  type NewsletterBlock,
  type NewsletterDocument,
  type NewsletterFont,
  type NewsletterMeta,
  type NewsletterTheme,
} from "@/lib/newsletter-studio";

type PreviewMode = "gmail" | "ios" | "dark";
type Notice = { text: string; error?: boolean };

const control =
  "w-full min-w-0 rounded-md border border-hairline bg-canvas px-3 py-2 text-sm text-ink outline-none placeholder:text-ink-subtle focus-visible:border-butter";
const secondary =
  "inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-hairline-strong bg-surface px-3 py-2 text-xs font-semibold text-ink hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";
const primary =
  "inline-flex min-h-9 items-center justify-center gap-2 rounded-md bg-butter px-3 py-2 text-xs font-semibold text-butter-ink hover:bg-butter-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";

const PREVIEW_LABELS = {
  gmail: "Desktop Gmail",
  ios: "iOS Mail",
  dark: "Dark mode",
} as const;

function overallStatus(checks: DeliverabilityCheck[]): CheckStatus {
  if (checks.some((check) => check.status === "fail")) return "fail";
  if (checks.some((check) => check.status === "warn")) return "warn";
  return "pass";
}

function statusCopy(status: CheckStatus): string {
  if (status === "fail") return "Fix the failures before you send";
  if (status === "warn") return "Review before you send";
  return "Looks sendable";
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "NL";
  const first = parts[0]?.[0] ?? "";
  const second = parts.length > 1 ? (parts[1]?.[0] ?? "") : (parts[0]?.[1] ?? "");
  return `${first}${second}`.toUpperCase();
}

function Field({
  label,
  value,
  onChange,
  onBlur,
  type = "text",
  multiline = false,
  rows = 3,
  placeholder,
  hint,
  mono = false,
  inputMode,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  type?: "text" | "email";
  multiline?: boolean;
  rows?: number;
  placeholder?: string;
  hint?: ReactNode;
  mono?: boolean;
  inputMode?: "text" | "email" | "url";
}) {
  const className = `${control} ${mono ? "font-mono text-[12.5px] leading-relaxed" : ""}`;
  return (
    <label className="block min-w-0 space-y-1.5">
      <span className="flex items-baseline justify-between gap-3 text-[12px] font-medium text-ink">
        <span>{label}</span>
        {hint ? <span className="shrink-0 font-normal">{hint}</span> : null}
      </span>
      {multiline ? (
        <textarea
          className={className}
          rows={rows}
          value={value}
          placeholder={placeholder}
          spellCheck
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
        />
      ) : (
        <input
          className={className}
          type={type}
          inputMode={inputMode}
          value={value}
          placeholder={placeholder}
          spellCheck={type !== "email"}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
        />
      )}
    </label>
  );
}

function Counter({ value, limit }: { value: number; limit: number }) {
  const over = value > limit;
  return (
    <span className={`font-mono text-[11px] ${over ? "text-butter" : "text-ink-subtle"}`}>
      {value}/{limit}
    </span>
  );
}

function Segments<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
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
          <span className="flex flex-1 items-center justify-center rounded-md px-2 py-2 text-center text-[11px] font-semibold text-ink-muted hover:text-ink peer-checked:bg-butter peer-checked:text-butter-ink peer-focus-visible:outline-2 peer-focus-visible:outline-butter">
            {options[key]}
          </span>
        </label>
      ))}
    </div>
  );
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-muted hover:bg-surface-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-butter disabled:pointer-events-none disabled:opacity-35"
    >
      {children}
    </button>
  );
}

function BlockFields({
  block,
  onChange,
}: {
  block: NewsletterBlock;
  onChange: (patch: Record<string, string>) => void;
}) {
  switch (block.type) {
    case "hero":
      return (
        <div className="space-y-3">
          <Field label="Kicker" value={block.kicker} onChange={(kicker) => onChange({ kicker })} placeholder="Issue 48" />
          <Field label="Headline" value={block.headline} onChange={(headline) => onChange({ headline })} placeholder="The quiet tools that shipped" />
          <Field label="Subhead" value={block.subhead} onChange={(subhead) => onChange({ subhead })} placeholder="A line under the headline" />
          <Field label="Image URL" value={block.imageUrl} onChange={(imageUrl) => onChange({ imageUrl })} placeholder="https://…" inputMode="url" />
          <Field label="Image alt text" value={block.imageAlt} onChange={(imageAlt) => onChange({ imageAlt })} placeholder="Describe the photo for blocked images" />
        </div>
      );
    case "markdown":
      return (
        <Field
          label="Markdown"
          value={block.markdown}
          onChange={(markdown) => onChange({ markdown })}
          multiline
          rows={8}
          mono
          hint={<span className="text-[11px] text-ink-subtle">Headings, lists, links, images</span>}
          placeholder={"## Section\n\nA paragraph with **bold**, *italic*, and a [link](https://example.com)."}
        />
      );
    case "callout":
      return (
        <div className="space-y-3">
          <Field label="Quote" value={block.quote} onChange={(quote) => onChange({ quote })} multiline rows={3} placeholder="A line worth pulling out." />
          <Field label="Attribution" value={block.attribution} onChange={(attribution) => onChange({ attribution })} placeholder="The desk" />
        </div>
      );
    case "sponsor":
      return (
        <div className="space-y-3">
          <Field label="Slot label" value={block.label} onChange={(label) => onChange({ label })} placeholder="Sponsored" />
          <Field label="Sponsor name" value={block.name} onChange={(name) => onChange({ name })} placeholder="Northwind Paper" />
          <Field label="Copy" value={block.copy} onChange={(copy) => onChange({ copy })} multiline rows={3} />
          <Field label="Button label" value={block.ctaLabel} onChange={(ctaLabel) => onChange({ ctaLabel })} placeholder="Visit sponsor" />
          <Field label="Button URL" value={block.ctaUrl} onChange={(ctaUrl) => onChange({ ctaUrl })} placeholder="https://…" inputMode="url" />
          <Field label="Image URL" value={block.imageUrl} onChange={(imageUrl) => onChange({ imageUrl })} placeholder="https://… (optional)" inputMode="url" />
        </div>
      );
    case "cta":
      return (
        <div className="space-y-3">
          <Field label="Button label" value={block.label} onChange={(label) => onChange({ label })} placeholder="Continue reading" />
          <Field label="Button URL" value={block.url} onChange={(url) => onChange({ url })} placeholder="https://…" inputMode="url" />
        </div>
      );
    case "divider":
      return <p className="text-[12px] leading-relaxed text-ink-muted">A hairline between sections. Nothing else to edit.</p>;
    case "footer":
      return (
        <div className="space-y-3">
          <Field label="Sign-off" value={block.signoff} onChange={(signoff) => onChange({ signoff })} multiline rows={2} />
          <Field label="Postal address" value={block.address} onChange={(address) => onChange({ address })} placeholder="Street, city" />
          <Field label="Unsubscribe label" value={block.unsubscribeLabel} onChange={(unsubscribeLabel) => onChange({ unsubscribeLabel })} />
          <Field label="Unsubscribe URL" value={block.unsubscribeUrl} onChange={(unsubscribeUrl) => onChange({ unsubscribeUrl })} placeholder="https://…" inputMode="url" />
        </div>
      );
    default:
      return null;
  }
}

function InboxRow({
  doc,
  preview,
  snippet,
}: {
  doc: NewsletterDocument;
  preview: PreviewMode;
  snippet: { text: string; fromBody: boolean };
}) {
  const dark = preview === "dark";
  const ios = preview === "ios";
  const accent = normalizeHex(doc.theme.accent) ?? "#c9683b";
  const publication = doc.meta.publication.trim() || "Publication";
  const subject = doc.meta.subject.trim() || "(no subject)";
  const shell = dark
    ? "border-[#3c4043] bg-[#202124] text-[#e8eaed]"
    : "border-[#dadce0] bg-white text-[#202124]";
  const muted = dark ? "text-[#9aa0a6]" : "text-[#5f6368]";

  return (
    <div className={ios ? "mx-auto w-[375px] max-w-full" : "w-full"}>
      <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">Inbox list row</p>
      <div className={`overflow-hidden rounded-xl border ${shell}`}>
        <div className="flex items-start gap-3 px-3 py-3">
          <span
            aria-hidden="true"
            className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
            style={{ background: accent, color: inkForAccent(accent) }}
          >
            {initials(publication)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <p className="truncate text-[13px] font-semibold">{publication}</p>
              <p className={`shrink-0 font-mono text-[10px] ${muted}`}>9:41 AM</p>
            </div>
            <p className="truncate text-[13px] font-medium">{subject}</p>
            <p className={`truncate text-[12px] ${muted}`}>
              {snippet.text ? `${snippet.text}${snippet.fromBody ? " · from body" : ""}` : "Preheader shows here"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function MessageChrome({
  doc,
  preview,
}: {
  doc: NewsletterDocument;
  preview: PreviewMode;
}) {
  const dark = preview === "dark";
  const ios = preview === "ios";
  const muted = dark ? "text-[#9aa0a6]" : "text-[#5f6368]";
  const publication = doc.meta.publication.trim() || "Publication";
  const email = doc.meta.senderEmail.trim() || "sender@example.com";
  const subject = doc.meta.subject.trim() || "(no subject)";
  const accent = normalizeHex(doc.theme.accent) ?? "#c9683b";

  if (ios) {
    return (
      <div className="border-b border-[#d8d8dc] bg-[#f2f2f7] px-3 py-2 text-[#111]">
        <div className="flex items-center justify-between text-[12px] font-semibold">
          <span>9:41</span>
          <span>Mail</span>
          <span>LTE</span>
        </div>
        <p className="mt-2 text-[11px] font-medium text-[#007aff]">Inbox</p>
        <p className="mt-1 text-[17px] font-semibold leading-tight">{subject}</p>
        <p className="mt-1 truncate text-[12px] text-[#3c3c43]">
          {publication} &lt;{email}&gt;
        </p>
      </div>
    );
  }

  return (
    <div className={`border-b px-4 py-3 ${dark ? "border-[#3c4043]" : "border-[#e6e6e6]"}`}>
      <p className={`text-[11px] ${muted}`}>Inbox / {publication}</p>
      <p className="mt-1 text-[18px] leading-tight font-normal">{subject}</p>
      <div className="mt-3 flex items-center gap-3">
        <span
          aria-hidden="true"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[10px] font-bold"
          style={{ background: accent, color: inkForAccent(accent) }}
        >
          {initials(publication)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[13px]">
            <span className="font-semibold">{publication}</span>{" "}
            <span className={muted}>&lt;{email}&gt;</span>
          </p>
          <p className={`text-[12px] ${muted}`}>to me</p>
        </div>
      </div>
    </div>
  );
}

export function NewsletterStudioToolView({ onRunComplete }: { onRunComplete: () => void }) {
  const [doc, setDoc] = useState<NewsletterDocument>(() => NEWSLETTER_TEMPLATES[0].create());
  const [preview, setPreview] = useState<PreviewMode>("gmail");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [copied, setCopied] = useState<"html" | "text" | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const dragId = useRef<string | null>(null);

  const compiled = useMemo(() => {
    const html = compileNewsletterHtml(doc);
    return {
      html,
      plain: compileNewsletterPlainText(doc),
      report: analyzeNewsletter(doc, html),
      snippet: inboxSnippet(doc),
    };
  }, [doc]);

  const previewHtml = applyEmailPreviewMode(compiled.html, preview === "dark" ? "dark" : "light");
  const summary = overallStatus(compiled.report.checks);
  const accentValid = normalizeHex(doc.theme.accent);
  const preheaderLength = inboxPreviewLength(doc.meta.preheader);
  const subjectLength = inboxPreviewLength(doc.meta.subject);
  const dark = preview === "dark";
  const sizeCheck = compiled.report.checks.find((check) => check.id === "html-size");

  function commit(recipe: (current: NewsletterDocument) => NewsletterDocument, nextNotice?: Notice | null) {
    setCopied(null);
    setNotice(nextNotice ?? null);
    setDoc(recipe);
  }

  function updateMeta<K extends keyof NewsletterMeta>(key: K, value: NewsletterMeta[K]) {
    commit((current) => ({ ...current, meta: { ...current.meta, [key]: value } }));
  }

  function updateTheme<K extends keyof NewsletterTheme>(key: K, value: NewsletterTheme[K]) {
    commit((current) => ({ ...current, theme: { ...current.theme, [key]: value } }));
  }

  async function copyValue(value: string, kind: "html" | "text") {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("clipboard");
      await navigator.clipboard.writeText(value);
      setCopied(kind);
      setNotice({ text: kind === "html" ? "Inline HTML copied." : "Plain-text fallback copied." });
      onRunComplete();
    } catch {
      setCopied(null);
      setNotice({
        text:
          kind === "html"
            ? "Clipboard was blocked. Open Inline HTML source below and copy it from there."
            : "Clipboard was blocked. Open the plain-text source below and copy it from there.",
        error: true,
      });
    }
  }

  function downloadHtml() {
    const url = URL.createObjectURL(new Blob([compiled.html], { type: "text/html;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = newsletterFileName(doc.meta.subject);
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setCopied(null);
    setNotice({ text: "HTML download started." });
    onRunComplete();
  }

  const frameClass = dark
    ? "overflow-hidden rounded-xl border border-[#3c4043] bg-[#202124] text-[#e8eaed]"
    : preview === "ios"
      ? "overflow-hidden rounded-[28px] border border-hairline-strong bg-white text-[#111] shadow-sm"
      : "overflow-hidden rounded-xl border border-[#dadce0] bg-white text-[#202124]";

  return (
    <div className="mx-auto w-full max-w-[1360px] space-y-6 px-4 py-7 sm:px-6 lg:px-9">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-bold tracking-display text-ink">Newsletter HTML &amp; Inbox Previewer</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Build a table-safe issue, see it in Gmail and iOS Mail, and catch spam triggers before you export.
          </p>
        </div>
        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-sage">
          <Lock size={13} />
          Compiled in the browser. Nothing is uploaded.
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        <button type="button" className={primary} onClick={() => void copyValue(compiled.html, "html")}>
          {copied === "html" ? <CheckCircle2 size={14} /> : <Clipboard size={14} />}
          {copied === "html" ? "HTML copied" : "Copy inline HTML"}
        </button>
        <button type="button" className={secondary} onClick={downloadHtml} title="Download table-safe email HTML">
          <Download size={14} />
          Download .html
        </button>
        <button type="button" className={secondary} onClick={() => void copyValue(compiled.plain, "text")}>
          {copied === "text" ? <CheckCircle2 size={14} /> : <FileText size={14} />}
          {copied === "text" ? "Plain text copied" : "Copy plain text"}
        </button>
      </div>

      {notice ? (
        <p
          role="status"
          className={`rounded-md border px-3 py-2 text-[12px] ${
            notice.error ? "border-hairline-strong bg-surface text-ink" : "border-sage-border bg-sage-bg text-sage"
          }`}
        >
          {notice.text}
        </p>
      ) : null}

      <div className="grid items-start gap-5 xl:grid-cols-[400px_minmax(0,1fr)]">
        <section aria-label="Issue editor" className="min-w-0 space-y-6 rounded-xl border border-hairline bg-surface p-4 sm:p-5">
          <div className="space-y-3">
            <h2 className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">Starter templates</h2>
            <div className="grid grid-cols-2 gap-2">
              {NEWSLETTER_TEMPLATES.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  onClick={() => commit(() => template.create(), { text: `Loaded ${template.label}.` })}
                  className="rounded-lg border border-hairline bg-canvas px-3 py-2 text-left hover:border-hairline-strong hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter"
                >
                  <span className="block text-[12px] font-semibold text-ink">{template.label}</span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-ink-muted">{template.description}</span>
                </button>
              ))}
            </div>
            <p className="text-[11px] text-ink-subtle">Loading a template replaces the current issue.</p>
          </div>

          <div className="space-y-3">
            <h2 className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">Issue</h2>
            <Field
              label="Publication name"
              value={doc.meta.publication}
              onChange={(publication) => updateMeta("publication", publication)}
              placeholder="Field Notes"
            />
            <Field
              label="Sender email"
              type="email"
              inputMode="email"
              value={doc.meta.senderEmail}
              onChange={(senderEmail) => updateMeta("senderEmail", senderEmail)}
              placeholder="hello@fieldnotes.example"
            />
            <Field
              label="Subject line"
              value={doc.meta.subject}
              onChange={(subject) => updateMeta("subject", subject)}
              placeholder="The quiet tools that shipped"
              hint={<Counter value={subjectLength} limit={INBOX_SUBJECT_LIMIT} />}
            />
            <Field
              label="Preheader text"
              value={doc.meta.preheader}
              onChange={(preheader) => updateMeta("preheader", preheader)}
              multiline
              rows={2}
              placeholder="The inbox snippet under the subject"
              hint={<Counter value={preheaderLength} limit={INBOX_PREHEADER_LIMIT} />}
            />
            {preheaderLength > INBOX_PREHEADER_LIMIT ? (
              <p className="text-[11px] leading-relaxed text-ink-muted">
                Inbox row keeps: {clipInboxText(doc.meta.preheader, INBOX_PREHEADER_LIMIT)}
              </p>
            ) : (
              <p className="text-[11px] leading-relaxed text-ink-subtle">
                Mobile inboxes show about {INBOX_PREHEADER_LIMIT} characters of preheader.
              </p>
            )}
          </div>

          <div className="space-y-3">
            <h2 className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">Brand</h2>
            <div className="space-y-2">
              <span className="block text-[12px] font-medium text-ink">Accent color</span>
              <div className="flex flex-wrap items-center gap-2">
                {ACCENT_SWATCHES.map((swatch) => {
                  const selected = accentValid === swatch;
                  return (
                    <button
                      key={swatch}
                      type="button"
                      aria-label={`Accent ${swatch}`}
                      aria-pressed={selected}
                      onClick={() => updateTheme("accent", swatch)}
                      className={`h-6 w-6 rounded-full border ${
                        selected ? "border-ink ring-2 ring-ink ring-offset-2 ring-offset-surface" : "border-hairline-strong"
                      }`}
                      style={{ backgroundColor: swatch }}
                    />
                  );
                })}
                <input
                  type="color"
                  aria-label="Custom accent color"
                  value={accentValid ?? "#c9683b"}
                  onChange={(event) => updateTheme("accent", event.target.value)}
                  className="h-8 w-8 cursor-pointer rounded-md border border-hairline bg-canvas"
                />
                <input
                  aria-label="Accent hex"
                  value={doc.theme.accent}
                  onChange={(event) => updateTheme("accent", event.target.value)}
                  onBlur={() => {
                    if (accentValid) updateTheme("accent", accentValid);
                  }}
                  className={`${control} max-w-[8.5rem] font-mono text-[12px]`}
                  spellCheck={false}
                />
              </div>
              {accentValid ? null : (
                <p className="text-[11px] text-butter">Use a 3 or 6 digit hex color. The preview is using #c9683b until then.</p>
              )}
            </div>
            <div className="space-y-1.5">
              <span className="block text-[12px] font-medium text-ink">Font stack</span>
              <Segments
                label="Font stack"
                value={doc.theme.font}
                options={{ sans: FONT_OPTIONS.sans.label, serif: FONT_OPTIONS.serif.label, mono: FONT_OPTIONS.mono.label }}
                onChange={(font: NewsletterFont) => updateTheme("font", font)}
              />
            </div>
            <div className="space-y-1.5">
              <span className="block text-[12px] font-medium text-ink">Email width</span>
              <Segments
                label="Email width"
                value={String(doc.theme.width) as `${EmailWidth}`}
                options={{ "560": "560px", "600": "600px", "640": "640px" }}
                onChange={(value) => {
                  const width = Number(value);
                  if (width === 560 || width === 600 || width === 640) updateTheme("width", width);
                }}
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">Blocks</h2>
              <span className="font-mono text-[10px] text-ink-subtle">{doc.blocks.length}</span>
            </div>
            {doc.blocks.length === 0 ? (
              <p className="rounded-lg border border-dashed border-hairline px-3 py-4 text-[12px] text-ink-muted">
                This issue has no blocks yet. Add a hero, a markdown body, or a footer.
              </p>
            ) : (
              <div className="space-y-3">
                {doc.blocks.map((block, index) => (
                  <article
                    key={block.id}
                    onDragOver={(event) => {
                      event.preventDefault();
                      event.dataTransfer.dropEffect = "move";
                      if (dragOverId !== block.id) setDragOverId(block.id);
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      const source = event.dataTransfer.getData("text/plain") || dragId.current;
                      dragId.current = null;
                      setDragOverId(null);
                      if (!source || source === block.id) return;
                      commit((current) => ({ ...current, blocks: reorderBlocks(current.blocks, source, block.id) }));
                    }}
                    className={`rounded-lg border bg-canvas p-3 ${dragOverId === block.id ? "border-butter" : "border-hairline"}`}
                  >
                    <div className="flex items-center gap-1">
                      <span
                        aria-hidden="true"
                        draggable
                        onDragStart={(event) => {
                          dragId.current = block.id;
                          event.dataTransfer.setData("text/plain", block.id);
                          event.dataTransfer.effectAllowed = "move";
                        }}
                        onDragEnd={() => {
                          dragId.current = null;
                          setDragOverId(null);
                        }}
                        className="inline-flex h-7 w-7 cursor-grab items-center justify-center rounded-md text-ink-subtle hover:bg-surface-hover hover:text-ink active:cursor-grabbing"
                      >
                        <GripVertical size={14} />
                      </span>
                      <p className="min-w-0 flex-1 truncate text-[12px] font-semibold text-ink">
                        <span className="mr-2 font-mono text-[10px] font-normal text-ink-subtle">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        {blockLabel(block.type)}
                      </p>
                      <IconButton
                        label={`Move ${blockLabel(block.type)} up`}
                        disabled={index === 0}
                        onClick={() => commit((current) => ({ ...current, blocks: moveBlock(current.blocks, block.id, -1) }))}
                      >
                        <ChevronUp size={14} />
                      </IconButton>
                      <IconButton
                        label={`Move ${blockLabel(block.type)} down`}
                        disabled={index === doc.blocks.length - 1}
                        onClick={() => commit((current) => ({ ...current, blocks: moveBlock(current.blocks, block.id, 1) }))}
                      >
                        <ChevronDown size={14} />
                      </IconButton>
                      <IconButton
                        label={`Duplicate ${blockLabel(block.type)}`}
                        onClick={() => commit((current) => ({ ...current, blocks: duplicateBlock(current.blocks, block.id) }))}
                      >
                        <Copy size={13} />
                      </IconButton>
                      <IconButton
                        label={`Delete ${blockLabel(block.type)}`}
                        onClick={() => commit((current) => ({ ...current, blocks: removeBlock(current.blocks, block.id) }))}
                      >
                        <Trash2 size={13} />
                      </IconButton>
                    </div>
                    <div className="pt-3">
                      <BlockFields
                        block={block}
                        onChange={(patch) =>
                          commit((current) => ({ ...current, blocks: updateBlock(current.blocks, block.id, patch) }))
                        }
                      />
                    </div>
                  </article>
                ))}
              </div>
            )}
            <label className="block space-y-1.5">
              <span className="text-[12px] font-medium text-ink">Add a block</span>
              <select
                className={control}
                value=""
                aria-label="Add a block"
                onChange={(event) => {
                  const type = event.target.value as BlockType;
                  if (!BLOCK_CATALOG.some((item) => item.type === type)) return;
                  const block = createBlock(type);
                  commit((current) => ({ ...current, blocks: [...current.blocks, block] }));
                }}
              >
                <option value="">Choose a block…</option>
                {BLOCK_CATALOG.map((item) => (
                  <option key={item.type} value={item.type}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>

        <div className="min-w-0 space-y-4 xl:sticky xl:top-16 xl:max-h-[calc(100vh-5rem)] xl:overflow-y-auto xl:pr-1">
          <section aria-label="Inbox preview" className="space-y-3 rounded-xl border border-hairline bg-surface p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">Live preview</h2>
              <span className="font-mono text-[10px] text-ink-subtle">{doc.theme.width}px</span>
            </div>
            <Segments label="Preview" value={preview} options={PREVIEW_LABELS} onChange={setPreview} />
            <p className="text-[11px] leading-relaxed text-ink-subtle">
              {preview === "dark"
                ? "Dark mode is a simulation. Copied HTML stays inline-styled for light inboxes."
                : preview === "ios"
                  ? "iOS Mail frame is 375px wide, the same width as a phone viewport."
                  : "Desktop Gmail shows the opened message above the email itself."}
            </p>
            <InboxRow doc={doc} preview={preview} snippet={compiled.snippet} />
            <div className={preview === "ios" ? "mx-auto w-[375px] max-w-full" : "w-full"}>
              <div className={frameClass}>
                <MessageChrome doc={doc} preview={preview} />
                <iframe
                  title={PREVIEW_LABELS[preview]}
                  sandbox="allow-popups allow-popups-to-escape-sandbox"
                  referrerPolicy="no-referrer"
                  srcDoc={previewHtml}
                  className="block w-full border-0"
                  style={{ height: preview === "ios" ? 560 : 640, background: dark ? "#12100e" : "#f4efe9" }}
                />
              </div>
            </div>
          </section>

          <section aria-label="Deliverability" className="space-y-3 rounded-xl border border-hairline bg-surface p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">Deliverability</h2>
              <p className={`inline-flex items-center gap-1.5 text-[12px] font-semibold ${summary === "pass" ? "text-sage" : "text-ink"}`}>
                {summary === "pass" ? <CheckCircle2 size={14} className="text-sage" /> : <CircleAlert size={14} className="text-butter" />}
                {statusCopy(summary)}
              </p>
            </div>
            <p className="font-mono text-[11px] text-ink-muted">
              {formatByteSize(compiled.report.bytes)} · {compiled.report.linkCount} links · {compiled.report.wordCount} words ·{" "}
              {compiled.report.imageCount} images
            </p>
            <div
              role="meter"
              aria-label="Email HTML size versus Gmail clipping limit"
              aria-valuemin={0}
              aria-valuemax={GMAIL_CLIP_BYTES}
              aria-valuenow={Math.min(compiled.report.bytes, GMAIL_CLIP_BYTES)}
              aria-valuetext={`${formatByteSize(compiled.report.bytes)} of 102 KB`}
              className="h-1.5 overflow-hidden rounded-full bg-canvas"
            >
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.min(100, (compiled.report.bytes / GMAIL_CLIP_BYTES) * 100)}%`,
                  background: sizeCheck?.status === "pass" ? "var(--status-sage)" : "var(--accent-butter)",
                }}
              />
            </div>
            <ul className="space-y-2">
              {compiled.report.checks.map((check) => (
                <li key={check.id} className="rounded-lg border border-hairline bg-canvas px-3 py-2">
                  <div className="flex items-center gap-2 text-[12px] font-semibold text-ink">
                    {check.status === "pass" ? (
                      <CheckCircle2 size={13} className="shrink-0 text-sage" />
                    ) : (
                      <CircleAlert size={13} className="shrink-0 text-butter" />
                    )}
                    <span className="min-w-0 flex-1">{check.label}</span>
                    <span className="font-mono text-[10px] font-medium tracking-wide text-ink-subtle uppercase">{check.status}</span>
                  </div>
                  <p className="mt-1 pl-5 text-[12px] leading-relaxed text-ink-muted">{check.detail}</p>
                </li>
              ))}
            </ul>
          </section>

          <details className="rounded-xl border border-hairline bg-surface">
            <summary className="cursor-pointer px-4 py-3 text-[12px] font-semibold text-ink">Inline HTML source</summary>
            <pre className="max-h-56 overflow-auto border-t border-hairline p-3 font-mono text-[11px] leading-relaxed break-all whitespace-pre-wrap text-ink-muted">
              {compiled.html}
            </pre>
          </details>
          <details className="rounded-xl border border-hairline bg-surface">
            <summary className="cursor-pointer px-4 py-3 text-[12px] font-semibold text-ink">Plain-text fallback</summary>
            <pre className="max-h-56 overflow-auto border-t border-hairline p-3 font-mono text-[11px] leading-relaxed break-all whitespace-pre-wrap text-ink-muted">
              {compiled.plain}
            </pre>
          </details>
        </div>
      </div>
    </div>
  );
}
