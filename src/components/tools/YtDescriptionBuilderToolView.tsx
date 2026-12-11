"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Copy, Download, Save, Trash2 } from "lucide-react";
import {
  AFFILIATE_DISCLOSURES, BLOCK_LABELS, STARTER_PRESETS, aboveTheFoldPreview,
  assembleDescription, extractHook, isChannelPreset, serializePreset,
  validateDescription, validateHashtags, validateTags,
  type ChannelPreset, type DescriptionBlock,
} from "@/lib/yt-description-builder";

const STORAGE_KEY = "creatorbench:yt-description-builder:presets:v1";
const panel = "min-w-0 rounded-2xl border border-hairline bg-surface p-4 sm:p-5";
const field = "min-w-0 w-full rounded-lg border border-hairline bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-butter";
const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-hairline px-3 py-2 text-xs font-semibold hover:bg-canvas focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-40";
const primary = `${button} bg-butter text-butter-ink`;
const clone = (preset: ChannelPreset) => ({ ...preset, blocks: preset.blocks.map((block) => ({ ...block })) });

export function YtDescriptionBuilderToolView({ onRunComplete }: { onRunComplete?: () => void }) {
  const [draft, setDraft] = useState(() => clone(STARTER_PRESETS[0]));
  const [saved, setSaved] = useState<ChannelPreset[]>([]);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState("");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");

  useEffect(() => {
    // Defer the browser-only read so the initial server and client renders agree.
    const timer = window.setTimeout(() => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const data: unknown = JSON.parse(raw);
          if (!Array.isArray(data) || !data.every(isChannelPreset)
            || new Set(data.map((preset) => preset.id)).size !== data.length
            || data.some((preset) => preset.id.startsWith("starter-"))) throw new Error("Invalid presets");
          setSaved(data);
        }
        setReady(true);
      } catch {
        setStatus("Saved presets could not be read. Existing storage has been left untouched; exports still work.");
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const description = assembleDescription(draft.blocks);
  const chars = validateDescription(description);
  const tags = validateTags(draft.tags);
  const hashtags = validateHashtags(description);
  const preview = aboveTheFoldPreview(description, device);
  const isSaved = saved.some((preset) => preset.id === draft.id);

  function persist(next: ChannelPreset[], nextDraft: ChannelPreset, message: string) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setSaved(next);
      setDraft(nextDraft);
      setStatus(message);
    } catch {
      setStatus("Could not save presets. Browser storage may be full or unavailable. Download a JSON template to keep your work.");
    }
  }

  function savePreset(duplicate = false) {
    if (!draft.name.trim()) { setStatus("Give this channel preset a name first."); return; }
    const next = clone({ ...draft, name: draft.name.trim(), id: duplicate || !isSaved ? crypto.randomUUID() : draft.id });
    if (duplicate) next.name += " copy";
    persist([...saved.filter((preset) => preset.id !== next.id), next], next, "Channel preset saved on this device.");
  }

  function updateBlock(index: number, patch: Partial<DescriptionBlock>) {
    setDraft((current) => ({ ...current, blocks: current.blocks.map((block, i) => i === index ? { ...block, ...patch } : block) }));
  }

  function moveBlock(index: number, direction: number) {
    setDraft((current) => {
      const blocks = [...current.blocks];
      const target = index + direction;
      if (target < 0 || target >= blocks.length) return current;
      [blocks[index], blocks[target]] = [blocks[target], blocks[index]];
      return { ...current, blocks };
    });
  }

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setStatus(`${label} copied.`);
      onRunComplete?.();
    } catch { setStatus("Copy failed. Select and copy the text from its field."); }
  }

  function download(format: "txt" | "md" | "json") {
    const url = URL.createObjectURL(new Blob([serializePreset(draft, format)], { type: format === "json" ? "application/json" : "text/plain;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `youtube-description-pack.${format}`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus(`${format.toUpperCase()} pack downloaded.`);
    onRunComplete?.();
  }

  return (
    <div className="mx-auto w-full max-w-[1160px] space-y-5 px-5 py-7 text-ink lg:px-9">
      <header className="border-b border-hairline pb-5">
        <h1 className="text-[24px] font-bold tracking-display">YouTube Description, Credits &amp; CTA Packager</h1>
        <p className="mt-1 text-[13px] text-ink-muted">Build your upload pack with reusable channel blocks. Everything stays on this device.</p>
      </header>
      <section className={panel} aria-label="Channel presets">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-semibold">Switch channel preset
            <select className={field} value={draft.id} onChange={(event) => {
              const preset = [...STARTER_PRESETS, ...saved].find((item) => item.id === event.target.value);
              if (preset) { setDraft(clone(preset)); setStatus("Preset loaded. Save edits before switching again."); }
            }}>
              <optgroup label="Built-in starters">{STARTER_PRESETS.map((preset) => <option key={preset.id} value={preset.id}>{preset.name}</option>)}</optgroup>
              <optgroup label="Saved on this device">{saved.map((preset) => <option key={preset.id} value={preset.id}>{preset.name}</option>)}</optgroup>
            </select>
          </label>
          <label className="space-y-1 text-xs font-semibold">Preset name
            <input className={field} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
          </label>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className={primary} disabled={!ready} onClick={() => savePreset()}><Save size={14} /> Save preset</button>
          <button className={button} disabled={!ready} onClick={() => savePreset(true)}><Copy size={14} /> Duplicate</button>
          <button className={button} disabled={!ready || !isSaved} onClick={() => persist(saved.filter((preset) => preset.id !== draft.id), clone(STARTER_PRESETS[0]), "Saved preset deleted.")}><Trash2 size={14} /> Delete preset</button>
        </div>
        <p className="mt-2 text-xs text-ink-muted">Save edits before switching presets. Saving a starter creates your own copy. Downloads include unsaved edits.</p>
      </section>
      <p role="status" aria-live="polite" className="text-sm text-ink-muted">{status}</p>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section className="space-y-3" aria-label="Description blocks">
          <h2 className="font-semibold">Description blocks</h2>
          <p className="text-xs text-ink-muted">Toggle blocks and use the arrows to set their order. Only enabled, non-empty blocks are included.</p>
          {draft.blocks.map((block, index) => (
            <div key={block.kind} className={panel}>
              <div className="mb-3 flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" checked={block.enabled} onChange={(event) => updateBlock(index, { enabled: event.target.checked })} className="accent-butter" />
                  {BLOCK_LABELS[block.kind]}{block.kind === "hook" && <span className="text-xs font-normal text-ink-muted">(2 lines)</span>}
                </label>
                <div className="flex gap-1">
                  <button className={button} disabled={index === 0} aria-label={`Move ${BLOCK_LABELS[block.kind]} up`} onClick={() => moveBlock(index, -1)}><ArrowUp size={14} /></button>
                  <button className={button} disabled={index === draft.blocks.length - 1} aria-label={`Move ${BLOCK_LABELS[block.kind]} down`} onClick={() => moveBlock(index, 1)}><ArrowDown size={14} /></button>
                </div>
              </div>
              {block.kind === "disclosure" && <>
                <label className="mb-2 block text-xs text-ink-muted">Insert disclosure wording
                  <select className={`${field} mt-1`} defaultValue="" onChange={(event) => {
                    if (event.target.value) updateBlock(index, { text: event.target.value });
                    event.target.value = "";
                  }}>
                    <option value="">Choose a disclosure preset…</option>
                    {Object.entries(AFFILIATE_DISCLOSURES).map(([key, text]) => <option key={key} value={text}>{key === "amazon" ? "Amazon Associate" : key === "sponsored" ? "Paid sponsorship" : "Affiliate links"}</option>)}
                  </select>
                </label>
                <p className="mb-2 text-xs text-ink-muted">Place disclosures near the relevant links. Endorsements also need disclosure in the video. <a className="underline" href="https://www.ftc.gov/business-guidance/resources/disclosures-101-social-media-influencers" target="_blank" rel="noreferrer">FTC guidance</a></p>
              </>}
              <textarea className={`${field} resize-y`} rows={block.kind === "hook" ? 2 : 3} aria-label={`${BLOCK_LABELS[block.kind]} text`} value={block.text} onChange={(event) => updateBlock(index, { text: event.target.value })} />
              {block.kind === "hook" && (Array.from(block.text).length > 150 || block.text.split("\n").length > 2) && <p className="mt-2 text-xs text-ink-muted">Aim for 150 characters and two lines. Your full hook is preserved in the description.</p>}
            </div>
          ))}
        </section>
        <div className="space-y-5 lg:sticky lg:top-5">
          <section className={panel} aria-labelledby="yt-fold-heading">
            <h2 id="yt-fold-heading" className="font-semibold">YouTube Above-the-Fold Preview</h2>
            <div className="my-3 flex gap-2">{(["desktop", "mobile"] as const).map((mode) => <button key={mode} className={device === mode ? primary : button} aria-pressed={device === mode} onClick={() => setDevice(mode)}>{mode === "desktop" ? "Desktop" : "Mobile"}</button>)}</div>
            <div className={`rounded-lg border border-hairline bg-canvas p-3 ${device === "mobile" ? "max-w-[320px]" : ""}`}>
              <p className="whitespace-pre-wrap break-words text-sm leading-6">{preview.text || "Your opening lines appear here."}{preview.truncated && <strong className="text-ink-muted"> ...more</strong>}</p>
            </div>
            <p className="mt-2 text-xs text-ink-muted">Estimated two-line fold: up to {preview.limit} characters. Actual YouTube wrapping varies by screen and font. Preview follows the assembled block order.</p>
            <details className="mt-3 text-xs text-ink-muted"><summary className="cursor-pointer">Opening two lines</summary><p className="mt-2 whitespace-pre-wrap break-words">{extractHook(description) || "No description yet."}</p></details>
          </section>
          <section className={panel} aria-label="Description validation and export">
            <div className="flex justify-between gap-2 text-sm font-semibold"><h2>Description</h2><span>{chars.count.toLocaleString()} / 5,000</span></div>
            <progress className="mt-2 h-2 w-full accent-butter" max={5000} value={Math.min(chars.count, 5000)} aria-label="Description characters" />
            {!chars.valid && <p role="alert" className="mt-2 text-sm text-ink">Over the description limit by {-chars.remaining} characters.</p>}
            <textarea className={`${field} mt-3 resize-y font-mono text-xs`} rows={10} aria-label="Assembled YouTube description" readOnly value={description} />
            <p className="mt-2 text-xs text-ink-muted">{hashtags.count} hashtags · up to 3 may display by the title.</p>
            {hashtags.exceedsDisplay && <p className="mt-1 text-xs text-ink-muted">More than 3 hashtags: only up to 3 display above the title.</p>}
            {hashtags.exceedsRecommended && <p role="alert" className="mt-1 text-sm">Over the packager’s 15-hashtag recommended cap. Keep tags relevant. <a className="underline" href="https://support.google.com/youtube/answer/6390658" target="_blank" rel="noreferrer">YouTube currently ignores all hashtags above 60.</a></p>}
            <button className={`${primary} mt-3`} disabled={!description || !chars.valid} onClick={() => void copy(description, "Description")}><Copy size={14} /> Copy Description</button>
          </section>
          <section className={panel} aria-label="YouTube tags">
            <label className="text-sm font-semibold" htmlFor="yt-tags">YouTube tags (comma-separated)</label>
            <textarea id="yt-tags" className={`${field} mt-3 resize-y`} rows={3} value={draft.tags} onChange={(event) => setDraft({ ...draft, tags: event.target.value })} />
            <p className="mt-2 text-xs text-ink-muted">{tags.count} / 500 characters · {tags.tags.length} tags. Includes separators and quotation marks around multi-word tags. Tags go in YouTube’s separate tags field.</p>
            {!tags.valid && <p role="alert" className="mt-2 text-sm">Over the tags limit by {-tags.remaining} characters.</p>}
            <button className={`${button} mt-3`} disabled={!tags.text || !tags.valid} onClick={() => void copy(tags.text, "Tags")}><Copy size={14} /> Copy Tags</button>
          </section>
          <section className={panel} aria-label="Download pack">
            <h2 className="font-semibold">Download upload pack</h2>
            <p className="mt-1 text-xs text-ink-muted">TXT and Markdown contain the description and a separate tags section. JSON preserves all blocks, toggles, and order.</p>
            <div className="mt-3 flex flex-wrap gap-2">{(["txt", "md", "json"] as const).map((format) => <button className={button} key={format} onClick={() => download(format)}><Download size={14} /> Download .{format}</button>)}</div>
          </section>
        </div>
      </div>
    </div>
  );
}
