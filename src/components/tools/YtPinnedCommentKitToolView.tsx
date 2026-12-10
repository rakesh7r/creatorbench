"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import { Copy, Pin, Save, Trash2 } from "lucide-react";
import {
  buildPinnedComment,
  initialCommentFields,
  loadCommentPresets,
  parseCommentTimestamps,
  PINNED_COMMENT_GOALS,
  PINNED_COMMENT_TEMPLATES,
  previewPinnedCommentFold,
  saveCommentPresets,
  type CommentFields,
  type CommentPreset,
  type CommentPreviewDevice,
  type CommentTemplateId,
} from "@/lib/yt-pinned-comment-kit";

const panelClass = "min-w-0 space-y-3 rounded-[6px] border border-hairline bg-surface p-4";
const fieldClass = "mt-1 block w-full rounded-[4px] border border-hairline bg-canvas px-3 py-2 text-[13px] text-ink placeholder:text-ink-subtle focus-visible:outline-2 focus-visible:outline-butter";
const buttonClass = "inline-flex items-center justify-center gap-1.5 rounded-[4px] border border-hairline bg-surface px-3 py-1.5 font-mono text-[11.5px] text-ink hover:border-butter focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-40";
const activeButtonClass = "border-butter bg-butter font-semibold text-butter-ink";

export function YtPinnedCommentKitToolView({ onRunComplete }: { onRunComplete?: () => void }) {
  const [templateId, setTemplateId] = useState<CommentTemplateId>("debate");
  const [drafts, setDrafts] = useState<Partial<Record<CommentTemplateId, CommentFields>>>({});
  const [handle, setHandle] = useState("");
  const [device, setDevice] = useState<CommentPreviewDevice>("mobile");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [expanded, setExpanded] = useState(false);
  const [activeTimestamp, setActiveTimestamp] = useState<number | null>(null);
  const [presets, setPresets] = useState<CommentPreset[]>([]);
  const [vaultReady, setVaultReady] = useState(false);
  const [presetName, setPresetName] = useState("");
  const [vaultStatus, setVaultStatus] = useState("");
  const [copyStatus, setCopyStatus] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        setPresets(loadCommentPresets(window.localStorage));
        setVaultReady(true);
      } catch {
        setVaultStatus("Could not read the presets on this device.");
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const template = PINNED_COMMENT_TEMPLATES[templateId];
  const goal = templateId === "timestamps" ? "debate" : templateId;
  const fields = drafts[templateId] ?? initialCommentFields(templateId);
  const comment = buildPinnedComment(templateId, fields);
  const complete = template.fields.every(({ id, optional }) => optional || fields[id]?.trim());
  const fold = previewPinnedCommentFold(comment, device);
  const visible = expanded ? comment : fold.text;
  const creator = `@${handle.trim().replace(/^@+/, "") || "yourchannel"}`;
  const timestamps = parseCommentTimestamps(comment).filter(({ index, text }) => index + text.length <= visible.length);
  const selectedTimestamp = timestamps.find(({ index }) => index === activeTimestamp);

  function resetPreview() {
    setExpanded(false);
    setActiveTimestamp(null);
    setCopyStatus("");
  }

  function selectTemplate(id: CommentTemplateId) {
    setTemplateId(id);
    resetPreview();
  }

  async function copyComment() {
    try {
      await navigator.clipboard.writeText(comment);
    } catch {
      setExpanded(true);
      setCopyStatus("Clipboard unavailable. Select and copy the text from the preview.");
      return;
    }
    setCopyStatus("Comment copied.");
    onRunComplete?.();
  }

  function updateVault(update: (current: CommentPreset[]) => CommentPreset[], status: string) {
    try {
      const storage = window.localStorage;
      const next = update(loadCommentPresets(storage));
      saveCommentPresets(storage, next);
      setPresets(next);
      setVaultStatus(status);
      return true;
    } catch {
      setVaultStatus("Could not update the presets on this device.");
      return false;
    }
  }

  function savePreset() {
    const name = presetName.trim();
    if (!name || !complete) return;
    const saved = updateVault(
      (current) => [...current, { id: crypto.randomUUID(), name, handle, fields, template: templateId }],
      "Preset saved on this device.",
    );
    if (saved) setPresetName("");
  }

  function loadPreset(preset: CommentPreset) {
    setHandle(preset.handle);
    setDrafts((current) => ({ ...current, [preset.template]: preset.fields }));
    selectTemplate(preset.template);
    setVaultStatus(`Loaded ${preset.name}.`);
  }

  const timestampEnds = [0, ...timestamps.map(({ text, index }) => index + text.length)];
  const highlighted = timestamps.map(({ text, index, seconds }, position) => {
    const prefix = visible.slice(timestampEnds[position], index);
    return (
      <span key={index}>
        {prefix}
        <button
          type="button"
          aria-label={`Preview timestamp ${text} (${seconds} seconds)`}
          aria-pressed={activeTimestamp === index}
          onClick={() => setActiveTimestamp(activeTimestamp === index ? null : index)}
          className={`whitespace-nowrap rounded-sm font-semibold hover:underline aria-pressed:underline focus-visible:outline-2 ${theme === "dark" ? "text-blue-300" : "text-blue-700"}`}
        >
          {text}
        </button>
      </span>
    );
  });

  return (
    <div className="mx-auto w-full max-w-[1160px] space-y-5 px-5 py-7 text-ink lg:px-9">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display">Pinned Comment CTA &amp; Discussion Starter Packager</h1>
          <p className="mt-1 text-[13px] text-ink-muted">Draft a comment around one goal and see what viewers read before the fold.</p>
        </div>
        <div>
          <button type="button" className={`${buttonClass} ${activeButtonClass}`} disabled={!complete} onClick={() => void copyComment()}>
            <Copy size={13} /> Copy Comment
          </button>
          <p role="status" className="mt-1 max-w-60 text-xs text-ink-muted">{copyStatus}</p>
        </div>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section className={panelClass} aria-label="Comment editor">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold">
              Comment goal
              <select className={fieldClass} value={goal} onChange={(event) => {
                const choice = PINNED_COMMENT_GOALS.find(({ template }) => template === event.target.value);
                if (choice) selectTemplate(choice.template);
              }}>
                {PINNED_COMMENT_GOALS.map(({ template, label }) => <option key={template} value={template}>{label}</option>)}
              </select>
            </label>
            <label className="block text-xs font-semibold">
              Creator handle
              <input className={fieldClass} value={handle} onChange={(event) => setHandle(event.target.value)} placeholder="@yourchannel" />
            </label>
          </div>

          {goal === "debate" ? (
            <label className="block text-xs font-semibold">
              CTA framework
              <select className={fieldClass} value={templateId} onChange={(event) => selectTemplate(event.target.value === "timestamps" ? "timestamps" : "debate")}>
                <option value="debate">{PINNED_COMMENT_TEMPLATES.debate.framework}</option>
                <option value="timestamps">{PINNED_COMMENT_TEMPLATES.timestamps.framework}</option>
              </select>
            </label>
          ) : <h2 className="text-[13px] font-semibold">{template.framework}</h2>}

          {template.fields.map(({ id, label, placeholder, multiline, optional }) => {
            const props = {
              className: fieldClass,
              value: fields[id],
              placeholder,
              required: !optional,
              onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
                const value = event.target.value;
                setDrafts((current) => ({ ...current, [templateId]: { ...fields, ...current[templateId], [id]: value } }));
                resetPreview();
              },
            };
            return (
              <label key={id} className="block text-xs font-semibold">
                {label} {optional && <span className="font-normal text-ink-muted">(optional)</span>}
                {multiline ? <textarea {...props} rows={4} /> : <input {...props} />}
              </label>
            );
          })}
          {!complete && <p className="text-xs text-ink-muted">Fill in the required fields to copy or save your comment.</p>}
        </section>

        <section className={panelClass} aria-label="YouTube Pinned Comment Mockup">
          <h2 className="text-[13px] font-semibold">YouTube Pinned Comment Mockup</h2>
          <div className="flex flex-wrap justify-between gap-2">
            <div role="group" aria-label="Preview size" className="flex gap-1">
              {(["mobile", "desktop"] as const).map((size) => (
                <button key={size} type="button" aria-pressed={device === size} className={`${buttonClass} capitalize ${device === size ? activeButtonClass : ""}`} onClick={() => { setDevice(size); setExpanded(false); setActiveTimestamp(null); }}>
                  {size}
                </button>
              ))}
            </div>
            <div role="group" aria-label="Preview theme" className="flex gap-1">
              {(["light", "dark"] as const).map((mode) => (
                <button key={mode} type="button" aria-pressed={theme === mode} className={`${buttonClass} capitalize ${theme === mode ? activeButtonClass : ""}`} onClick={() => setTheme(mode)}>
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div className={`mx-auto w-full rounded-xl border p-4 ${device === "mobile" ? "max-w-[360px]" : ""} ${theme === "dark" ? "border-zinc-700 bg-zinc-900 text-zinc-100" : "border-zinc-200 bg-white text-zinc-900"}`}>
            <div className="flex items-center gap-1.5 text-xs font-medium opacity-80"><Pin size={12} /> Pinned by creator</div>
            <div className="mt-3 flex items-start gap-2.5">
              <div aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-butter text-xs font-semibold text-butter-ink">
                {Array.from(creator)[1]?.toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <span className={`inline-block max-w-full truncate rounded-full px-2 py-0.5 text-xs font-semibold ${theme === "dark" ? "bg-zinc-700" : "bg-zinc-100"}`}>{creator}</span>
                <div className="mt-1.5 whitespace-pre-wrap text-[13px] leading-5 [overflow-wrap:anywhere]">
                  {highlighted}{visible.slice(timestampEnds.at(-1))}
                  {!visible && <span className="opacity-70">Your comment will appear here.</span>}
                  {fold.truncated && (
                    <>
                      {expanded ? " " : "… "}
                      <button type="button" aria-expanded={expanded} className="whitespace-nowrap rounded-sm font-semibold underline focus-visible:outline-2" onClick={() => setExpanded(!expanded)}>
                        {expanded ? "Show less" : "Read more"}
                      </button>
                    </>
                  )}
                </div>
                <p role="status" className="text-xs opacity-80">
                  {selectedTimestamp && `Preview timestamp ${selectedTimestamp.text} (${selectedTimestamp.seconds}s)`}
                </p>
              </div>
            </div>
          </div>
          <p className="text-xs text-ink-muted">
            {fold.truncated ? "Read more at the estimated fold." : "Fits above the estimated fold."} Wraps vary with screen width and font.
          </p>
        </section>
      </div>

      <section className={panelClass} aria-label="Comment template vault">
        <h2 className="text-[13px] font-semibold">Comment template vault</h2>
        <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); savePreset(); }}>
          <label className="min-w-44 flex-1 text-xs font-semibold">
            Preset name
            <input className={fieldClass} value={presetName} onChange={(event) => setPresetName(event.target.value)} placeholder="e.g. Weekly gear picks" />
          </label>
          <button type="submit" className={buttonClass} disabled={!vaultReady || !presetName.trim() || !complete}><Save size={13} /> Save Preset</button>
        </form>
        {presets.length > 0 && (
          <ul className="space-y-1">
            {presets.map((preset) => (
              <li key={preset.id} className="flex items-center gap-2">
                <button type="button" className={`${buttonClass} min-w-0`} onClick={() => loadPreset(preset)}><span className="truncate">{preset.name}</span></button>
                <button type="button" className={buttonClass} aria-label={`Delete ${preset.name}`} onClick={() => updateVault((current) => current.filter(({ id }) => id !== preset.id), "Preset deleted.")}><Trash2 size={13} /></button>
              </li>
            ))}
          </ul>
        )}
        <p role="status" className="text-xs text-ink-muted">{vaultStatus}</p>
      </section>
    </div>
  );
}
