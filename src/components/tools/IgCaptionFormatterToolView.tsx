"use client";

import { useEffect, useState } from "react";
import { Copy, Download, Hash, Pencil, Plus, Save, Trash2 } from "lucide-react";
import {
  analyzeIgCaption, appendHashtags, calculateIgFold, CAPTION_TEMPLATES,
  formatIgCaption, HASHTAG_VAULT_KEY, parseHashtagVault, uniqueHashtags,
  type HashtagGroup, type IgPlacement,
} from "@/lib/ig-caption-formatter";

const panel = "min-w-0 rounded-2xl border border-hairline bg-surface p-4 sm:p-5";
const field = "min-w-0 w-full rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-butter";
const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-hairline-strong px-3 py-2 text-xs font-semibold hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-40";
const primary = `${button} bg-butter text-butter-ink`;

export function IgCaptionFormatterToolView({ onRunComplete }: { onRunComplete?: () => void }) {
  const [caption, setCaption] = useState(CAPTION_TEMPLATES[0].text);
  const [preserve, setPreserve] = useState(true);
  const [placement, setPlacement] = useState<IgPlacement>("feed");
  const [expanded, setExpanded] = useState(false);
  const [comment, setComment] = useState("");
  const [destination, setDestination] = useState<"caption" | "comment">("caption");
  const [groups, setGroups] = useState<HashtagGroup[]>([]);
  const [ready, setReady] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [tags, setTags] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        setGroups(parseHashtagVault(localStorage.getItem(HASHTAG_VAULT_KEY)));
        setReady(true);
      } catch {
        setStatus("Could not read the local vault. Existing storage has been left untouched. Caption editing and exports still work.");
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const formatted = formatIgCaption(caption, preserve);
  const health = analyzeIgCaption(formatted);
  const firstComment = uniqueHashtags(comment).join(" ");
  const commentHealth = analyzeIgCaption(firstComment);
  const fold = calculateIgFold(formatted, placement);

  function persist(next: HashtagGroup[]) {
    try {
      localStorage.setItem(HASHTAG_VAULT_KEY, JSON.stringify(next));
      setGroups(next);
      setStatus("Hashtag vault saved on this device.");
      return true;
    } catch {
      setStatus("Could not save the vault. Browser storage may be full or unavailable. Your existing sets have been kept.");
      return false;
    }
  }

  function saveGroup() {
    const normalized = uniqueHashtags(tags);
    if (!name.trim() || !normalized.length || normalized.length > 30) {
      setStatus("Give the set a name and 1–30 hashtags starting with #. Aim for 3–5 tags.");
      return;
    }
    const group = { id: editing ?? crypto.randomUUID(), name: name.trim(), tags: normalized };
    const next = editing ? groups.map((item) => item.id === editing ? group : item) : [...groups, group];
    if (persist(next)) { setEditing(null); setName(""); setTags(""); }
  }

  function append(group: HashtagGroup) {
    if (destination === "caption") setCaption(appendHashtags(caption, group.tags, firstComment));
    else setComment(appendHashtags(firstComment, group.tags, caption));
    setExpanded(false);
    setStatus(`Added ${group.name} to ${destination === "caption" ? "caption" : "first comment"}; existing hashtags were skipped.`);
  }

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setStatus(`${label} copied.`);
      onRunComplete?.();
    } catch { setStatus("Clipboard access is unavailable. Select and copy from the output fields below."); }
  }

  function download() {
    const text = formatted + (firstComment ? `\n\n--- First-comment hashtags ---\n${firstComment}` : "");
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "instagram-caption.txt";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus("Caption pack downloaded.");
    onRunComplete?.();
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 text-ink sm:px-6 lg:px-8">
      <header className="flex items-start gap-3 border-b border-hairline pb-5">
        <div className="rounded-xl border border-hairline bg-surface p-2.5 text-butter"><Hash size={22} aria-hidden="true" /></div>
        <div>
          <h1 className="tracking-display text-xl font-semibold sm:text-2xl">Instagram Caption Formatter</h1>
          <p className="mt-1 text-sm text-ink-muted">Perfect your opening hook, preserve paragraphs, and reuse niche hashtags. Everything stays on this device.</p>
        </div>
      </header>
      <p role="status" className="empty:sr-only text-sm text-sage">{status}</p>
      <div className="grid items-start gap-5 xl:grid-cols-[1.2fr_1fr_.9fr]">
        <section className={panel} aria-labelledby="ig-editor-heading">
          <h2 id="ig-editor-heading" className="font-semibold">Caption editor</h2>
          <label className="mt-3 block text-xs font-medium">Starter template (replaces draft)
            <select className={`${field} mt-1`} value="" onChange={(event) => {
              const template = CAPTION_TEMPLATES.find((item) => item.name === event.target.value);
              if (template) { setCaption(template.text); setExpanded(false); }
            }}>
              <option value="" disabled>Choose a template</option>
              {CAPTION_TEMPLATES.map((template) => <option key={template.name}>{template.name}</option>)}
            </select>
          </label>
          <textarea aria-label="Caption draft" className={`${field} mt-3 min-h-80 resize-y leading-relaxed`} value={caption} onChange={(event) => { setCaption(event.target.value); setExpanded(false); }} />
          <label className="mt-3 flex items-center gap-2 text-xs font-medium">
            <input type="checkbox" checked={preserve} onChange={(event) => { setPreserve(event.target.checked); setExpanded(false); }} /> Preserve Blank Lines
          </label>
          <p className="mt-1 text-xs text-ink-muted">Adds a Braille blank (U+2800) to empty paragraphs for copying to Instagram.</p>
          <dl className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-canvas p-3 text-xs">
            <div><dt className="text-ink-muted">Characters</dt><dd className="mt-1 font-mono">{health.characters} / 2,200</dd></div>
            <div><dt className="text-ink-muted">Hashtags</dt><dd className="mt-1 font-mono">{health.hashtagCount} / 30</dd></div>
            <div><dt className="text-ink-muted">Mentions</dt><dd className="mt-1 font-mono">{health.mentions}</dd></div>
          </dl>
          <ul className="mt-3 space-y-1 text-xs text-ink-muted" aria-label="Caption health">
            {health.warnings.map((warning) => <li key={warning}>{warning}</li>)}
            {!health.warnings.length && <li className="text-sage">Caption is within the limits, with 3–5 targeted hashtags.</li>}
          </ul>
        </section>

        <section className={panel} aria-labelledby="ig-preview-heading">
          <h2 id="ig-preview-heading" className="font-semibold">Mobile IG Preview</h2>
          <div className="mt-3 flex gap-2">
            {(["feed", "reels"] as const).map((mode) => <button key={mode} className={placement === mode ? primary : button} aria-pressed={placement === mode} onClick={() => { setPlacement(mode); setExpanded(false); }}>{mode === "feed" ? "Feed Post" : "Reels Overlay"}</button>)}
          </div>
          <div className={`relative mx-auto mt-4 flex w-full max-w-80 flex-col overflow-hidden rounded-3xl border border-hairline-strong ${placement === "reels" ? "min-h-96 justify-end bg-ink p-5 text-canvas" : "bg-canvas"}`}>
            {placement === "feed" ? <><div className="p-3 text-xs font-semibold">◎ your.studio</div><div className="bg-dot-grid flex aspect-square items-center justify-center border-y border-hairline bg-surface text-xs text-ink-muted">Your next post</div></> : <span className="absolute top-5 left-5 text-sm font-semibold">Reels</span>}
            <div className={placement === "feed" ? "p-3" : ""}>
              <p className="mb-2 text-xs font-semibold">your.studio</p>
              <p className="whitespace-pre-wrap break-words text-sm leading-6">{expanded ? formatted : fold.visible}{!formatted && <span className="opacity-60">Your caption appears here.</span>}{!expanded && fold.truncated && <button className="ml-1 rounded text-xs font-semibold opacity-70 focus-visible:outline-2 focus-visible:outline-butter" onClick={() => setExpanded(true)}>...more</button>}</p>
              {expanded && <button className="mt-2 text-xs underline" onClick={() => setExpanded(false)}>Show fold</button>}
            </div>
          </div>
          <p className="mt-3 text-xs text-ink-muted">Estimated fold: {fold.cutoff} visible characters · up to ~{fold.limit} characters / {fold.maxLines} {fold.maxLines === 1 ? "line" : "lines"}. Actual wrapping varies with device and font. Explicit line breaks count toward the fold.</p>
        </section>

        <section className={panel} aria-labelledby="ig-vault-heading">
          <h2 id="ig-vault-heading" className="font-semibold">Local Hashtag Vault</h2>
          <p className="mt-1 text-xs text-ink-muted">Reusable niche sets · 3–5 targeted tags recommended.</p>
          <label className="mt-3 block text-xs font-medium">Add tags to
            <select className={`${field} mt-1`} value={destination} onChange={(event) => setDestination(event.target.value === "comment" ? "comment" : "caption")}><option value="caption">Caption</option><option value="comment">First Comment</option></select>
          </label>
          <div className="mt-3 space-y-2">
            {groups.map((group) => <div key={group.id} className="rounded-xl border border-hairline bg-canvas p-3">
              <p className="text-sm font-semibold">{group.name}</p><p className="mt-1 break-words text-xs text-ink-muted">{group.tags.join(" ")}</p>
              <div className="mt-2 flex flex-wrap gap-1">
                <button className={button} onClick={() => append(group)}><Plus size={13} /> Add tags</button>
                <button className={button} aria-label={`Edit ${group.name}`} onClick={() => { setEditing(group.id); setName(group.name); setTags(group.tags.join(" ")); }}><Pencil size={13} /></button>
                <button className={button} aria-label={`Delete ${group.name}`} onClick={() => { if (persist(groups.filter((item) => item.id !== group.id)) && editing === group.id) { setEditing(null); setName(""); setTags(""); } }}><Trash2 size={13} /></button>
              </div>
            </div>)}
          </div>
          <form className="mt-4 space-y-2 border-t border-hairline pt-4" onSubmit={(event) => { event.preventDefault(); saveGroup(); }}>
            <h3 className="text-sm font-semibold">{editing ? "Edit hashtag set" : "New hashtag set"}</h3>
            <label className="block text-xs">Set name<input className={`${field} mt-1`} value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Food photography" /></label>
            <label className="block text-xs">Hashtags<textarea className={`${field} mt-1`} rows={3} value={tags} onChange={(event) => setTags(event.target.value)} placeholder="#FoodPhotography #FoodStyling #RecipeIdeas" /></label>
            <button className={button} disabled={!ready || !name.trim() || !uniqueHashtags(tags).length}><Save size={13} /> Save set</button>
            {editing && <button type="button" className={`${button} ml-2`} onClick={() => { setEditing(null); setName(""); setTags(""); }}>Cancel</button>}
          </form>
        </section>
      </div>
      <section className={panel} aria-labelledby="ig-export-heading">
        <h2 id="ig-export-heading" className="font-semibold">Copy &amp; export</h2>
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          <label className="text-xs font-medium">Formatted caption<textarea readOnly className={`${field} mt-1 min-h-32`} value={formatted} /></label>
          <div>
            <label className="text-xs font-medium">First Comment hashtags<textarea className={`${field} mt-1 min-h-32`} value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Add a vault set or paste hashtags here" /></label>
            <p className="mt-1 text-xs text-ink-muted">{commentHealth.hashtagCount} unique tags / 30 · Copies and exports hashtags only, with duplicates removed.</p>
            {!commentHealth.valid && <p className="mt-1 text-xs text-ink-muted">First comment exceeds the character or hashtag limit.</p>}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className={primary} disabled={!formatted || !health.valid} onClick={() => void copy(formatted, "Formatted caption")}><Copy size={14} /> Copy Formatted Caption</button>
          <button className={button} disabled={!firstComment || !commentHealth.valid} onClick={() => void copy(firstComment, "First-comment hashtags")}><Copy size={14} /> Copy First-Comment Hashtags</button>
          <button className={button} disabled={(!formatted && !firstComment) || !health.valid || !commentHealth.valid} onClick={download}><Download size={14} /> Export .txt</button>
        </div>
      </section>
    </div>
  );
}
