"use client";

import { useRef, useState, useSyncExternalStore, type ClipboardEvent, type FormEvent } from "react";
import { CircleAlert, Copy, Download, FolderOpen, Link2, QrCode, Search, Trash2, X } from "lucide-react";
import {
  CHANNEL_PRESETS,
  DEFAULT_NAMING,
  applyNaming,
  buildChannelBundle,
  buildUtmLink,
  collectTags,
  createSavedLink,
  fileSlug,
  filterSavedLinks,
  formatPlainLinkList,
  getUtmLibraryServerSnapshot,
  getUtmLibrarySnapshot,
  linksToCsv,
  linksToMarkdown,
  matchChannelPreset,
  parseCampaignUrl,
  parseTags,
  renderUtmQr,
  subscribeUtmLibrary,
  upsertSavedLinks,
  writeUtmLibrary,
  type BuiltUtmLink,
  type NamingConvention,
  type ParsedCampaignUrl,
  type SavedUtmLink,
  type UtmLinkRecord,
} from "@/lib/utm-builder";

const panel = "min-w-0 rounded-2xl border border-hairline bg-surface p-4 sm:p-5";
const field =
  "min-w-0 rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-butter";
const button =
  "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-hairline-strong px-3 py-2 text-xs font-semibold hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:pointer-events-none disabled:opacity-45";
const primary =
  "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg bg-butter px-3 py-2 text-xs font-semibold text-butter-ink hover:bg-butter-hover focus-visible:outline-2 focus-visible:outline-butter disabled:pointer-events-none disabled:opacity-45";

const PARAMETER_ROWS: Array<[string, keyof BuiltUtmLink]> = [
  ["utm_source", "source"],
  ["utm_medium", "medium"],
  ["utm_campaign", "campaign"],
  ["utm_term", "term"],
  ["utm_content", "content"],
  ["utm_id", "utmId"],
];

function downloadText(content: string, filename: string, mime: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatWhen(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(timestamp);
}

function keptKeys(parsed: Extract<ParsedCampaignUrl, { ok: true }>): string {
  const seen = new Set<string>();
  const keys: string[] = [];
  for (const item of parsed.preserved) {
    if (seen.has(item.key)) continue;
    seen.add(item.key);
    keys.push(item.key);
  }
  if (!keys.length) return "";
  const shown = keys.slice(0, 6).join(", ");
  const extra = keys.length - 6;
  return extra > 0 ? `${shown}, and ${extra} more` : shown;
}

function TrackedHint({ value, rules }: { value: string; rules: NamingConvention }) {
  if (!value.trim()) return null;
  const tracked = applyNaming(value, rules);
  if (tracked === value.trim()) return null;
  if (!tracked) return <p className="mt-1 text-[11px] text-ink-muted">Naming rules remove this value.</p>;
  return <p className="mt-1 font-mono text-[11px] text-sage">Tracked as {tracked}</p>;
}

function TextField({
  id,
  label,
  value,
  onChange,
  placeholder,
  rules,
  invalid = false,
  describedBy,
  onBlur,
  onPaste,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rules?: NamingConvention;
  invalid?: boolean;
  describedBy?: string;
  onBlur?: () => void;
  onPaste?: (event: ClipboardEvent<HTMLInputElement>) => void;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="block text-xs font-medium">
        {label}
      </label>
      <input
        id={id}
        name={id}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        onPaste={onPaste}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        className={`${field} mt-1.5 w-full font-mono text-[13px] aria-invalid:border-butter`}
      />
      {rules && <TrackedHint value={value} rules={rules} />}
    </div>
  );
}

export function UtmBuilderToolView({ onRunComplete }: { onRunComplete: () => void }) {
  const library = useSyncExternalStore(subscribeUtmLibrary, getUtmLibrarySnapshot, getUtmLibraryServerSnapshot);
  const [destination, setDestination] = useState("");
  const [source, setSource] = useState("");
  const [medium, setMedium] = useState("");
  const [campaign, setCampaign] = useState("");
  const [term, setTerm] = useState("");
  const [content, setContent] = useState("");
  const [utmId, setUtmId] = useState("");
  const [naming, setNaming] = useState<NamingConvention>(DEFAULT_NAMING);
  const [selectedPresets, setSelectedPresets] = useState<string[]>(() => CHANNEL_PRESETS.map((preset) => preset.id));
  const [showOptional, setShowOptional] = useState(false);
  const [notes, setNotes] = useState("");
  const [tagInput, setTagInput] = useState("");
  const [query, setQuery] = useState("");
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [qr, setQr] = useState<{ url: string; label: string; image: string | null; error: string | null } | null>(null);
  const qrRequest = useRef(0);

  const built = buildUtmLink({ destination, source, medium, campaign, term, content, utmId }, naming);
  const inspected = destination.trim() ? parseCampaignUrl(destination) : null;
  const showError = Boolean(destination.trim()) && !built.ok;
  const activePreset = matchChannelPreset(source, medium);
  const selected = new Set(selectedPresets);
  const bulk = buildChannelBundle(
    { destination, campaign, term, content, utmId },
    CHANNEL_PRESETS.filter((preset) => selected.has(preset.id)).map((preset) => preset.id),
    naming,
  );
  const tags = collectTags(library);
  const tagFilter = activeTag && tags.some((tag) => tag.toLowerCase() === activeTag.toLowerCase()) ? activeTag : null;
  const visible = filterSavedLinks(library, query, tagFilter);
  const optionalCount = [term, content, utmId].filter((value) => value.trim()).length;
  const formIsEmpty = !destination && !source && !medium && !campaign && !term && !content && !utmId;

  function adoptParsed(parsed: Extract<ParsedCampaignUrl, { ok: true }>, message: string) {
    setDestination(parsed.destination);
    setSource(parsed.source);
    setMedium(parsed.medium);
    setCampaign(parsed.campaign);
    setTerm(parsed.term);
    setContent(parsed.content);
    setUtmId(parsed.utmId);
    if (parsed.term || parsed.content || parsed.utmId) setShowOptional(true);
    setStatus(message);
  }

  function describeImport(parsed: Extract<ParsedCampaignUrl, { ok: true }>, lead: string): string {
    if (parsed.utmCount === 0) return "No campaign parameters on that link. The destination is ready to tag.";
    const kept = keptKeys(parsed);
    const noun = parsed.utmCount === 1 ? "parameter" : "parameters";
    return `${lead} ${parsed.utmCount} campaign ${noun}.${kept ? ` Kept ${kept}.` : ""}`;
  }

  function readIntoFields() {
    const parsed = parseCampaignUrl(destination);
    if (!parsed.ok) {
      setStatus(parsed.error);
      return;
    }
    adoptParsed(parsed, describeImport(parsed, "Loaded"));
  }

  function onDestinationPaste(event: ClipboardEvent<HTMLInputElement>) {
    const parsed = parseCampaignUrl(event.clipboardData.getData("text"));
    if (!parsed.ok || parsed.utmCount === 0) return;
    event.preventDefault();
    adoptParsed(parsed, describeImport(parsed, "Loaded"));
  }

  function onDestinationBlur() {
    const parsed = parseCampaignUrl(destination);
    if (!parsed.ok || parsed.utmCount === 0) return;
    if ([source, medium, campaign, term, content, utmId].some((value) => value.trim())) return;
    adoptParsed(parsed, describeImport(parsed, "Loaded"));
  }

  function fillExample() {
    setDestination("https://example.com/pricing/");
    setSource("youtube");
    setMedium("description");
    setCampaign("Spring Launch");
    setTerm("");
    setContent("");
    setUtmId("");
    setNotes("Pin this under the video.");
    setTagInput("launch, youtube");
    setStatus("Example filled. Copy the link, or generate every channel below.");
  }

  async function copyText(value: string, message: string) {
    try {
      await navigator.clipboard.writeText(value);
      setStatus(message);
      onRunComplete();
    } catch {
      setStatus("Clipboard permission was blocked. Select the link and copy it manually.");
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!built.ok) {
      setStatus(built.error);
      return;
    }
    void copyText(built.link.url, "Copied campaign link.");
  }

  function persist(next: SavedUtmLink[], message: string, countRun = true) {
    if (!writeUtmLibrary(next)) {
      setStatus("Could not save in this browser. Check storage space or private mode.");
      return;
    }
    setConfirmClear(false);
    setStatus(message);
    if (countRun) onRunComplete();
  }

  function saveCurrent() {
    if (!built.ok) {
      setStatus(built.error);
      return;
    }
    const link = createSavedLink({
      label: activePreset?.label || built.link.campaign || "Custom",
      url: built.link.url,
      destination: built.link.destination,
      source: built.link.source,
      medium: built.link.medium,
      campaign: built.link.campaign,
      term: built.link.term,
      content: built.link.content,
      utmId: built.link.utmId,
      notes,
      tags: parseTags(tagInput),
    });
    const updated = library.some((item) => item.url === link.url);
    persist(upsertSavedLinks(library, [link]), updated ? "Updated the saved link in this browser." : "Saved the link in this browser.");
  }

  function saveBulk() {
    if (!bulk.links.length) return;
    const noteTags = parseTags(tagInput);
    const incoming = bulk.links.map((link) =>
      createSavedLink({
        label: link.label,
        url: link.url,
        destination: link.destination,
        source: link.source,
        medium: link.medium,
        campaign: link.campaign,
        term: link.term,
        content: link.content,
        utmId: link.utmId,
        notes,
        tags: noteTags,
      }),
    );
    persist(upsertSavedLinks(library, incoming), `Saved ${incoming.length} channel ${incoming.length === 1 ? "link" : "links"} in this browser.`);
  }

  function loadSaved(link: SavedUtmLink) {
    setDestination(link.destination);
    setSource(link.source);
    setMedium(link.medium);
    setCampaign(link.campaign);
    setTerm(link.term);
    setContent(link.content);
    setUtmId(link.utmId);
    setNotes(link.notes);
    setTagInput(link.tags.join(", "));
    if (link.term || link.content || link.utmId) setShowOptional(true);
    setStatus(`Loaded ${link.label} into the builder.`);
    document.getElementById("utm-destination")?.focus();
  }

  async function showQr(url: string, label: string) {
    const request = ++qrRequest.current;
    setQr({ url, label, image: null, error: null });
    try {
      const image = await renderUtmQr(url);
      if (qrRequest.current === request) setQr({ url, label, image, error: null });
    } catch {
      if (qrRequest.current === request) {
        setQr({ url, label, image: null, error: "This link is too long to draw as a QR code." });
      }
    }
    requestAnimationFrame(() => {
      document.getElementById("utm-qr-preview")?.scrollIntoView({ block: "nearest" });
    });
  }

  function closeQr() {
    qrRequest.current += 1;
    setQr(null);
  }

  function downloadQr() {
    if (!qr?.image) return;
    const anchor = document.createElement("a");
    anchor.href = qr.image;
    anchor.download = `${fileSlug(qr.label)}-qr.png`;
    anchor.click();
    setStatus("Downloaded the QR code.");
    onRunComplete();
  }

  function exportRecords(records: readonly UtmLinkRecord[], stem: string, kind: "csv" | "markdown") {
    if (!records.length) return;
    const name = fileSlug(stem);
    if (kind === "csv") {
      downloadText(linksToCsv(records), `${name}.csv`, "text/csv;charset=utf-8");
      setStatus(`Exported ${records.length} ${records.length === 1 ? "link" : "links"} as CSV.`);
    } else {
      downloadText(linksToMarkdown(records), `${name}.md`, "text/markdown;charset=utf-8");
      setStatus(`Exported ${records.length} ${records.length === 1 ? "link" : "links"} as Markdown.`);
    }
    onRunComplete();
  }

  function bulkRecords(): UtmLinkRecord[] {
    const noteTags = parseTags(tagInput);
    return bulk.links.map((link) => ({
      label: link.label,
      url: link.url,
      destination: link.destination,
      source: link.source,
      medium: link.medium,
      campaign: link.campaign,
      term: link.term,
      content: link.content,
      utmId: link.utmId,
      notes,
      tags: noteTags,
      savedAt: null,
    }));
  }

  function clearLibrary() {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    if (!writeUtmLibrary([])) {
      setStatus("Could not clear the library in this browser.");
      return;
    }
    setConfirmClear(false);
    setActiveTag(null);
    setStatus("Cleared the campaign library from this browser.");
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 text-ink sm:px-6 lg:px-8">
      <header className="flex items-start gap-3">
        <div className="rounded-xl border border-hairline bg-surface p-2.5 text-butter">
          <Link2 size={22} aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h1 className="tracking-display text-xl font-semibold sm:text-2xl">UTM Campaign &amp; Bio Link Builder</h1>
          <p className="mt-1 max-w-[65ch] text-sm text-ink-muted">
            Build clean channel links for YouTube, newsletters, bios, and posts. Campaigns stay in this browser.
          </p>
        </div>
      </header>

      <p role="status" className="text-sm text-sage empty:sr-only">
        {status}
      </p>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <form className={panel} onSubmit={onSubmit} aria-labelledby="utm-single-heading">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 id="utm-single-heading" className="font-semibold">
              Single link
            </h2>
            {formIsEmpty && (
              <button type="button" className={button} onClick={fillExample}>
                Fill an example
              </button>
            )}
          </div>

          <TextField
            id="utm-destination"
            label="Destination URL"
            value={destination}
            onChange={setDestination}
            onBlur={onDestinationBlur}
            onPaste={onDestinationPaste}
            invalid={showError}
            describedBy={showError ? "utm-destination-error" : undefined}
            placeholder="https://yoursite.com/offer"
          />
          {showError && built.error && (
            <p id="utm-destination-error" className="mt-1.5 flex items-start gap-1.5 text-xs text-ink">
              <CircleAlert size={14} className="mt-0.5 shrink-0 text-butter" aria-hidden="true" />
              <span>{built.error}</span>
            </p>
          )}
          {inspected?.ok && inspected.utmCount > 0 && (
            <div className="mt-3 rounded-xl border border-hairline-strong bg-canvas p-3">
              <p className="text-sm">
                This URL already includes {inspected.utmCount} campaign {inspected.utmCount === 1 ? "parameter" : "parameters"}.
              </p>
              {keptKeys(inspected) && (
                <p className="mt-1 text-xs text-ink-muted">Other parameters stay on the link: {keptKeys(inspected)}</p>
              )}
              <button
                type="button"
                className={`${button} mt-3`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={readIntoFields}
              >
                Load parameters
              </button>
            </div>
          )}

          <fieldset className="mt-5">
            <legend className="text-sm font-semibold">Channel preset</legend>
            <p className="mt-1 text-xs text-ink-muted">Fills a lowercase source and medium. Campaign stays as you typed it.</p>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {CHANNEL_PRESETS.map((preset) => {
                const pressed = activePreset?.id === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={pressed}
                    onClick={() => {
                      setSource(preset.source);
                      setMedium(preset.medium);
                      setStatus(`${preset.label} filled source and medium.`);
                    }}
                    className={`rounded-xl border px-3 py-2 text-left focus-visible:outline-2 focus-visible:outline-butter ${
                      pressed ? "border-butter bg-canvas" : "border-hairline-strong bg-canvas hover:bg-surface-hover"
                    }`}
                  >
                    <span className="block text-xs font-semibold">{preset.label}</span>
                    <span className="mt-0.5 block text-[11px] text-ink-muted">{preset.hint}</span>
                    <span className="mt-1 block font-mono text-[11px] text-ink-muted">
                      {preset.source} / {preset.medium}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <TextField id="utm-source" label="Source" value={source} onChange={setSource} placeholder="youtube" rules={naming} />
            <TextField id="utm-medium" label="Medium" value={medium} onChange={setMedium} placeholder="description" rules={naming} />
            <div className="sm:col-span-2">
              <TextField
                id="utm-campaign"
                label="Campaign"
                value={campaign}
                onChange={setCampaign}
                placeholder="Spring Launch"
                rules={naming}
              />
            </div>
          </div>

          <div className="mt-4">
            <button type="button" className={button} aria-expanded={showOptional} onClick={() => setShowOptional((open) => !open)}>
              {showOptional ? "Hide optional parameters" : "Term, content, and campaign ID"}
              {optionalCount > 0 && !showOptional && <span className="font-mono text-ink-muted">{optionalCount}</span>}
            </button>
            {showOptional && (
              <div className="mt-3 grid gap-4 sm:grid-cols-3">
                <TextField id="utm-term" label="Term" value={term} onChange={setTerm} placeholder="creator-bench" rules={naming} />
                <TextField id="utm-content" label="Content" value={content} onChange={setContent} placeholder="bio-link" rules={naming} />
                <TextField id="utm-id" label="Campaign ID" value={utmId} onChange={setUtmId} placeholder="camp-042" rules={naming} />
              </div>
            )}
            {!showOptional && optionalCount > 0 && (
              <p className="mt-2 text-xs text-ink-muted">Term, content, and campaign ID are still applied.</p>
            )}
          </div>

          <fieldset className="mt-5 rounded-xl border border-hairline bg-canvas p-3">
            <legend className="px-1 text-sm font-semibold">Naming convention</legend>
            <div className="mt-3 grid gap-4 lg:grid-cols-3">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={naming.lowercase}
                  onChange={(event) => setNaming((current) => ({ ...current, lowercase: event.target.checked }))}
                />
                Lowercase
              </label>
              <div>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={naming.replaceSpaces}
                    onChange={(event) => setNaming((current) => ({ ...current, replaceSpaces: event.target.checked }))}
                  />
                  Replace spaces
                </label>
                <div className="mt-2 flex flex-wrap gap-3 pl-6 text-xs">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="radio"
                      name="utm-space-separator"
                      checked={naming.spaceSeparator === "hyphen"}
                      disabled={!naming.replaceSpaces}
                      onChange={() => setNaming((current) => ({ ...current, spaceSeparator: "hyphen" }))}
                    />
                    Hyphen
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="radio"
                      name="utm-space-separator"
                      checked={naming.spaceSeparator === "underscore"}
                      disabled={!naming.replaceSpaces}
                      onChange={() => setNaming((current) => ({ ...current, spaceSeparator: "underscore" }))}
                    />
                    Underscore
                  </label>
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={naming.stripTrailingSlash}
                  onChange={(event) => setNaming((current) => ({ ...current, stripTrailingSlash: event.target.checked }))}
                />
                Remove trailing slash
              </label>
            </div>
          </fieldset>

          <div className="mt-5 rounded-xl border border-hairline bg-canvas p-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold">Campaign link</h3>
              {built.ok && (
                <span className="font-mono text-[11px] text-ink-muted tabular-nums">{built.link.url.length} characters</span>
              )}
            </div>
            {built.ok ? (
              <>
                <p className="mt-2 break-all font-mono text-xs leading-relaxed">{built.link.url}</p>
                <ParameterList link={built.link} />
                {built.warnings.length > 0 && (
                  <ul className="mt-3 space-y-1 text-xs text-ink-muted">
                    {built.warnings.map((warning) => (
                      <li key={warning}>{warning}</li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <p className="mt-2 text-sm text-ink-muted">
                {showError ? "Fix the destination URL before a link can be built." : "Your campaign link will show up here."}
              </p>
            )}
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="utm-notes" className="block text-xs font-medium">
                Notes
              </label>
              <textarea
                id="utm-notes"
                value={notes}
                rows={2}
                placeholder="Where this link is published"
                onChange={(event) => setNotes(event.target.value)}
                className={`${field} mt-1.5 min-h-16 w-full resize-y`}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="utm-tags" className="block text-xs font-medium">
                Tags
              </label>
              <input
                id="utm-tags"
                value={tagInput}
                placeholder="launch, sponsor"
                onChange={(event) => setTagInput(event.target.value)}
                className={`${field} mt-1.5 w-full`}
              />
              <p className="mt-1 text-[11px] text-ink-muted">Separate tags with commas. Notes and tags are stored with the link.</p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button type="submit" className={primary} disabled={!built.ok}>
              <Copy size={14} aria-hidden="true" /> Copy link
            </button>
            <button type="button" className={button} disabled={!built.ok} onClick={saveCurrent}>
              Save
            </button>
            <button
              type="button"
              className={button}
              disabled={!built.ok}
              onClick={() => {
                if (built.ok) void showQr(built.link.url, activePreset?.label || built.link.campaign || "Campaign link");
              }}
            >
              <QrCode size={14} aria-hidden="true" /> QR code
            </button>
          </div>
        </form>

        <section className={panel} aria-labelledby="utm-bulk-heading">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 id="utm-bulk-heading" className="font-semibold">
              All channels
            </h2>
            <button
              type="button"
              className={button}
              onClick={() =>
                setSelectedPresets((current) =>
                  current.length === CHANNEL_PRESETS.length ? [] : CHANNEL_PRESETS.map((preset) => preset.id),
                )
              }
            >
              {selectedPresets.length === CHANNEL_PRESETS.length ? "Clear channels" : "Select all channels"}
            </button>
          </div>
          <p className="text-sm text-ink-muted">
            One destination and campaign become a link for every selected channel. Source and medium come from the preset.
            Term, content, and campaign ID are shared.
          </p>
          <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {CHANNEL_PRESETS.map((preset) => (
              <li key={preset.id}>
                <label className="flex items-start gap-2 rounded-xl border border-hairline bg-canvas px-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={selected.has(preset.id)}
                    onChange={() =>
                      setSelectedPresets((current) =>
                        current.includes(preset.id) ? current.filter((id) => id !== preset.id) : [...current, preset.id],
                      )
                    }
                  />
                  <span className="min-w-0">
                    <span className="block font-medium">{preset.label}</span>
                    <span className="font-mono text-[11px] text-ink-muted">
                      {preset.source} / {preset.medium}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              className={primary}
              disabled={!bulk.links.length}
              onClick={() => void copyText(formatPlainLinkList(bulk.links), `Copied ${bulk.links.length} channel links.`)}
            >
              <Copy size={14} aria-hidden="true" /> Copy all
            </button>
            <button type="button" className={button} disabled={!bulk.links.length} onClick={saveBulk}>
              Save all
            </button>
            <button
              type="button"
              className={button}
              disabled={!bulk.links.length}
              onClick={() => exportRecords(bulkRecords(), campaign || "utm-links", "csv")}
            >
              <Download size={14} aria-hidden="true" /> CSV
            </button>
            <button
              type="button"
              className={button}
              disabled={!bulk.links.length}
              onClick={() => exportRecords(bulkRecords(), campaign || "utm-links", "markdown")}
            >
              <Download size={14} aria-hidden="true" /> Markdown
            </button>
          </div>

          {bulk.links.length > 0 ? (
            <div className="mt-4 overflow-x-auto">
              {bulk.warnings.length > 0 && (
                <ul className="mb-3 space-y-1 text-xs text-ink-muted">
                  {bulk.warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              )}
              <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                <caption className="sr-only">Generated channel links</caption>
                <thead>
                  <tr className="border-b border-hairline text-xs text-ink-muted">
                    <th scope="col" className="px-3 py-2 font-medium">Channel</th>
                    <th scope="col" className="px-3 py-2 font-medium">Source</th>
                    <th scope="col" className="px-3 py-2 font-medium">Medium</th>
                    <th scope="col" className="px-3 py-2 font-medium">Link</th>
                    <th scope="col" className="px-3 py-2 font-medium">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {bulk.links.map((link) => (
                    <tr key={link.presetId} className="border-b border-hairline align-top last:border-b-0">
                      <th scope="row" className="px-3 py-3 text-left text-xs font-semibold">
                        {link.label}
                      </th>
                      <td className="px-3 py-3 font-mono text-[11px]">{link.source}</td>
                      <td className="px-3 py-3 font-mono text-[11px]">{link.medium}</td>
                      <td className="max-w-[280px] px-3 py-3 font-mono text-[11px] break-all">{link.url}</td>
                      <td className="px-3 py-3">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            className={button}
                            aria-label={`Copy ${link.label}`}
                            onClick={() => void copyText(link.url, `Copied the ${link.label} link.`)}
                          >
                            <Copy size={14} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className={button}
                            aria-label={`QR code for ${link.label}`}
                            onClick={() => void showQr(link.url, link.label)}
                          >
                            <QrCode size={14} aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-4 rounded-xl border border-dashed border-hairline-strong bg-canvas p-4 text-sm text-ink-muted">
              {destination.trim() && bulk.error
                ? bulk.error
                : selectedPresets.length === 0
                  ? "Select at least one channel to build the table."
                  : "Add a destination URL. Each selected channel gets its own row."}
            </p>
          )}
        </section>
      </div>

      {qr && (
        <section id="utm-qr-preview" className={panel} aria-labelledby="utm-qr-heading">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id="utm-qr-heading" className="font-semibold">
                QR code
              </h2>
              <p className="mt-1 text-sm text-ink-muted">{qr.label}</p>
            </div>
            <button type="button" className={button} onClick={closeQr} aria-label="Close QR preview">
              <X size={14} aria-hidden="true" /> Close
            </button>
          </div>
          <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start">
            <div className="rounded-xl bg-white p-3">
              {qr.image ? (
                // Data URLs are generated locally and are not a remote image source.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qr.image} alt={`QR code for ${qr.label}`} width={220} height={220} className="h-[220px] w-[220px]" />
              ) : (
                <div className="flex h-[220px] w-[220px] items-center justify-center bg-canvas text-center text-xs text-ink">
                  {qr.error ?? "Drawing a scannable code"}
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm text-ink-muted">White background so phone cameras can read the code.</p>
              <p className="mt-2 break-all font-mono text-xs">{qr.url}</p>
              {qr.error && <p className="mt-2 text-sm text-ink">{qr.error}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className={button} onClick={() => void copyText(qr.url, "Copied campaign link.")}>
                  <Copy size={14} aria-hidden="true" /> Copy link
                </button>
                <button type="button" className={button} disabled={!qr.image} onClick={downloadQr}>
                  <Download size={14} aria-hidden="true" /> Download PNG
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      <section className={panel} aria-labelledby="utm-library-heading">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 id="utm-library-heading" className="font-semibold">
            Saved library{" "}
            <span className="ml-1 font-mono text-xs font-normal text-ink-muted tabular-nums">
              {visible.length === library.length ? library.length : `${visible.length} of ${library.length}`}
            </span>
          </h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={button}
              disabled={!visible.length}
              onClick={() => void copyText(formatPlainLinkList(visible), `Copied ${visible.length} saved links.`)}
            >
              <Copy size={14} aria-hidden="true" /> Copy all
            </button>
            <button type="button" className={button} disabled={!visible.length} onClick={() => exportRecords(visible, "utm-links", "csv")}>
              <Download size={14} aria-hidden="true" /> CSV
            </button>
            <button
              type="button"
              className={button}
              disabled={!visible.length}
              onClick={() => exportRecords(visible, "utm-links", "markdown")}
            >
              <Download size={14} aria-hidden="true" /> Markdown
            </button>
            {library.length > 0 && (
              <>
                <button type="button" className={button} onClick={clearLibrary}>
                  <Trash2 size={14} aria-hidden="true" /> {confirmClear ? "Confirm clear" : "Clear library"}
                </button>
                {confirmClear && (
                  <button type="button" className={button} onClick={() => setConfirmClear(false)}>
                    Cancel
                  </button>
                )}
              </>
            )}
          </div>
        </div>
        <p className="text-sm text-ink-muted">Saved in this browser only. Search notes, tags, campaigns, or URLs.</p>

        <div className="relative mt-4 max-w-xl">
          <label htmlFor="utm-search" className="sr-only">
            Search saved links
          </label>
          <Search size={14} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted" />
          <input
            id="utm-search"
            value={query}
            placeholder="Search saved links"
            onChange={(event) => setQuery(event.target.value)}
            className={`${field} w-full pr-10 pl-9`}
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-butter"
              onClick={() => setQuery("")}
            >
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </div>

        {tags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filter by tag">
            <button
              type="button"
              aria-pressed={tagFilter === null}
              className={tagFilter === null ? `${button} bg-pill-bg text-pill-ink` : button}
              onClick={() => setActiveTag(null)}
            >
              All
            </button>
            {tags.map((tag) => {
              const pressed = tagFilter?.toLowerCase() === tag.toLowerCase();
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={pressed}
                  className={pressed ? `${button} bg-pill-bg text-pill-ink` : button}
                  onClick={() => setActiveTag((current) => (current?.toLowerCase() === tag.toLowerCase() ? null : tag))}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        )}

        {library.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-hairline-strong bg-canvas p-4 text-sm text-ink-muted">
            Nothing saved yet. Build a link, add a note or tag, and save it. You can copy, export, or scan it later.
          </p>
        ) : visible.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-hairline-strong bg-canvas p-4 text-sm text-ink-muted">
            No saved links match that search.
          </p>
        ) : (
          <ul className="mt-4 max-h-[640px] space-y-3 overflow-y-auto pr-1">
            {visible.map((link) => (
              <li key={link.id} className="rounded-xl border border-hairline bg-canvas p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold">{link.label}</h3>
                  <time dateTime={new Date(link.savedAt).toISOString()} className="font-mono text-[11px] text-ink-muted tabular-nums">
                    {formatWhen(link.savedAt)}
                  </time>
                </div>
                <p className="mt-1 font-mono text-[11px] text-ink-muted">
                  {[link.source, link.medium, link.campaign].filter(Boolean).join(" · ")}
                </p>
                <p className="mt-2 break-all font-mono text-xs">{link.url}</p>
                {link.notes && <p className="mt-2 text-sm text-ink-muted">{link.notes}</p>}
                {link.tags.length > 0 && (
                  <p className="mt-2 text-xs text-ink-muted">{link.tags.map((tag) => `#${tag.replace(/\s+/g, "-")}`).join(" ")}</p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className={button} aria-label={`Copy ${link.label}`} onClick={() => void copyText(link.url, `Copied ${link.label}.`)}>
                    <Copy size={14} aria-hidden="true" /> Copy
                  </button>
                  <button type="button" className={button} aria-label={`QR code for ${link.label}`} onClick={() => void showQr(link.url, link.label)}>
                    <QrCode size={14} aria-hidden="true" /> QR
                  </button>
                  <button type="button" className={button} onClick={() => loadSaved(link)}>
                    <FolderOpen size={14} aria-hidden="true" /> Edit
                  </button>
                  <button
                    type="button"
                    className={button}
                    aria-label={`Delete ${link.label}`}
                    onClick={() => {
                      persist(
                        library.filter((item) => item.id !== link.id),
                        `Removed ${link.label} from the library.`,
                        false,
                      );
                    }}
                  >
                    <Trash2 size={14} aria-hidden="true" /> Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function ParameterList({ link }: { link: BuiltUtmLink }) {
  const rows = PARAMETER_ROWS.filter(([, key]) => link[key]);
  if (!rows.length) return null;
  return (
    <dl className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
      {rows.map(([name, key]) => (
        <div key={name} className="min-w-0 rounded-lg border border-hairline px-3 py-2">
          <dt className="font-mono text-xs text-ink-muted">{name}</dt>
          <dd className="truncate font-mono text-xs">{link[key]}</dd>
        </div>
      ))}
    </dl>
  );
}
