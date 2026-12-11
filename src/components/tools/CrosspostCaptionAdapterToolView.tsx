"use client";

import { useEffect, useState } from "react";
import { Copy, Download, RefreshCw, Share2 } from "lucide-react";
import {
  adaptCrosspostBrief, CROSSPOST_NAMES, CROSSPOST_PLATFORMS, crosspostPlatformText,
  exportCrosspostBundle, validateCrosspostDrafts,
  type CrosspostBrief, type CrosspostDrafts, type CrosspostPlatform,
} from "@/lib/crosspost-caption-adapter";

const panel = "min-w-0 rounded-2xl border border-hairline bg-surface p-4 sm:p-5";
const field = "min-w-0 w-full rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-butter";
const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-hairline-strong px-3 py-2 text-xs font-semibold hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";
const STORAGE_KEY = "creatorbench:crosspost-caption-adapter:v1";

const presets = [
  { name: "Video Launch", topic: "A faster creator workflow", hook: "Make more time to create. Start with these three changes.", keyPoints: "Batch your video packaging\nTurn one brief into four platform drafts\nKeep your launch assets in one place", cta: "Watch the full walkthrough and subscribe for weekly tips.", link: "https://example.com/watch", hashtags: "CreatorWorkflow, VideoTips, ContentCreation, CreatorTools, Productivity" },
  { name: "Tutorial Tip", topic: "Better audio in three steps", hook: "Your microphone is fine. Try these three fixes first.", keyPoints: "Move the mic closer\nRecord a short room-tone sample\nKeep your recording levels consistent", cta: "Save this for your next recording session.", link: "", hashtags: "AudioTips, CreatorEducation, RecordingTips, VideoProduction, MicrophoneTips" },
  { name: "Product Drop", topic: "The creator launch planner", hook: "One launch. Four platforms. A calmer publishing day.", keyPoints: "Plan your release in one view\nReuse your launch checklist\nKeep your drafts on your device", cta: "Explore the new planner and tell us what you are launching.", link: "https://example.com/planner", hashtags: "CreatorTools, ProductLaunch, LaunchPlanner, IndieMaker, CreativeWorkflow" },
];
type BriefForm = Omit<typeof presets[number], "name">;
function toBrief(form: BriefForm): CrosspostBrief {
  return { topic: form.topic, hook: form.hook, cta: form.cta, link: form.link, keyPoints: form.keyPoints.split("\n"), hashtags: form.hashtags.split(/[\s,]+/) };
}
const initialForm: BriefForm = { ...presets[0] };
const initialAdaptation = adaptCrosspostBrief(toBrief(initialForm));
interface Session {
  form: BriefForm;
  drafts: CrosspostDrafts;
  warnings: string[];
  stale: boolean;
}
const initialSession: Session = { form: initialForm, ...initialAdaptation, stale: false };

function isSession(value: unknown): value is Session {
  if (!value || typeof value !== "object") return false;
  const data = value as Record<string, unknown>;
  if (!data.form || typeof data.form !== "object" || !data.drafts || typeof data.drafts !== "object") return false;
  const form = data.form as Record<string, unknown>;
  const drafts = data.drafts as Record<string, unknown>;
  return ["topic", "hook", "keyPoints", "cta", "link", "hashtags"].every((key) => typeof form[key] === "string") &&
    CROSSPOST_PLATFORMS.every((platform) => {
      const draft = drafts[platform];
      return draft && typeof draft === "object" && Object.keys(initialAdaptation.drafts[platform]).every((key) => typeof (draft as Record<string, unknown>)[key] === "string");
    }) && Array.isArray(data.warnings) && data.warnings.every((item) => typeof item === "string") && typeof data.stale === "boolean";
}

const labels: Record<CrosspostPlatform, Record<string, string>> = {
  youtube: { title: "Title", description: "Structured description", tags: "Tags (comma-separated)" },
  instagram: { caption: "Spaced caption + hashtags" },
  tiktok: { hook: "Short hook", caption: "Caption + hashtags (posted below hook)" },
  x: { post: "Main post", reply: "Optional reply CTA + link" },
};
const rules: Record<CrosspostPlatform, string> = {
  youtube: "100-char title guard · 5,000-char description",
  instagram: "First-line hook · 5 focused hashtags · fold varies by device",
  tiktok: "120-char hook · 3–5 hashtags · 4,000 total",
  x: "280 per post · put links in replies · conservative weighted estimate",
};

export function CrosspostCaptionAdapterToolView({ onRunComplete }: { onRunComplete?: () => void }) {
  const [session, setSession] = useState<Session>(initialSession);
  const [ready, setReady] = useState(false);
  const [storageWarning, setStorageWarning] = useState("");
  const [status, setStatus] = useState("");
  const { form, drafts, warnings, stale } = session;
  const validation = validateCrosspostDrafts(drafts);

  useEffect(() => {
    // Browser storage loads after hydration, before autosave is enabled.
    const timer = window.setTimeout(() => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const saved: unknown = JSON.parse(raw);
          if (!isSession(saved)) throw new Error("Invalid saved draft");
          setSession(saved);
        }
        setReady(true);
      } catch {
        setStorageWarning("Saved draft could not be read. Autosave is paused to preserve it; you can still copy or export this session.");
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
        setStorageWarning("");
      } catch {
        setStorageWarning("Draft could not be saved on this device. Export a launch pack to keep your work.");
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [ready, session]);

  function generate() {
    setSession((current) => ({ ...current, ...adaptCrosspostBrief(toBrief(current.form)), stale: false }));
    setStatus("All four platforms synced. You can now edit each draft independently.");
    onRunComplete?.();
  }

  async function copy(platform: CrosspostPlatform) {
    try {
      await navigator.clipboard.writeText(crosspostPlatformText(drafts, platform));
      setStatus(`${CROSSPOST_NAMES[platform]} copied.${platform === "x" && drafts.x.reply ? " Publish the labelled reply separately." : ""}`);
      onRunComplete?.();
    } catch {
      setStatus("Clipboard access failed. Select and copy text from the platform fields.");
    }
  }

  function download(format: "md" | "json") {
    const notes = stale ? [...warnings, "Brief changed after generation. Sync again or review the independent drafts."] : warnings;
    const content = exportCrosspostBundle(toBrief(form), drafts, format, notes);
    const url = URL.createObjectURL(new Blob([content], { type: format === "json" ? "application/json;charset=utf-8" : "text/markdown;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `crosspost-launch-pack.${format}`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus(`${format.toUpperCase()} launch pack downloaded with your current edits and review notes.`);
    onRunComplete?.();
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 text-ink sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-hairline pb-5">
        <div className="flex items-start gap-3">
          <div className="rounded-xl border border-hairline bg-surface p-2.5 text-butter"><Share2 size={22} aria-hidden="true" /></div>
          <div>
            <h1 className="tracking-display text-xl font-semibold sm:text-2xl">Multi-Platform Post &amp; Metadata Repurposer</h1>
            <p className="mt-1 text-sm text-ink-muted">One brief. Four native drafts. Local templates, zero uploads.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} onClick={() => download("md")}><Download size={14} aria-hidden="true" /> Export .md</button>
          <button type="button" className={button} onClick={() => download("json")}><Download size={14} aria-hidden="true" /> Export .json</button>
        </div>
      </header>
      <p role="status" className="empty:sr-only text-sm text-sage">{status}</p>
      {storageWarning && <p role="alert" className="text-sm text-ink-muted">{storageWarning}</p>}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(260px,0.8fr)_minmax(0,2fr)]">
        <section className={`${panel} space-y-4`} aria-labelledby="crosspost-brief-heading">
          <div>
            <h2 id="crosspost-brief-heading" className="font-semibold">Single Source Brief</h2>
            <p className="mt-1 text-xs text-ink-muted">{ready ? "Drafts autosave on this device." : "Local draft storage loading or unavailable."}</p>
          </div>
          <div className="flex flex-wrap gap-2" aria-label="Starter presets">
            {presets.map(({ name, ...preset }) => <button type="button" key={name} className={button} onClick={() => {
              setSession((current) => ({ ...current, form: preset, stale: true }));
              setStatus(`${name} brief loaded. Generate to update the platform cards.`);
            }}>{name}</button>)}
          </div>
          {([
            ["topic", "Topic", 1], ["hook", "Hook", 3], ["keyPoints", "Core Message / Bullet Points (one per line)", 6],
            ["cta", "CTA", 2], ["link", "Link", 1], ["hashtags", "Niche Hashtags (comma-separated)", 3],
          ] as const).map(([key, label, rows]) => <label key={key} className="block space-y-1.5 text-xs font-medium">
            <span>{label}</span>
            {rows === 1 ? <input className={field} value={form[key]} type={key === "link" ? "url" : "text"} onChange={(event) => setSession((current) => ({ ...current, form: { ...current.form, [key]: event.target.value }, stale: true }))} /> :
              <textarea className={`${field} resize-y`} rows={rows} value={form[key]} onChange={(event) => setSession((current) => ({ ...current, form: { ...current.form, [key]: event.target.value }, stale: true }))} />}
          </label>)}
          <button type="button" className={`${button} w-full bg-butter text-butter-ink hover:bg-butter-hover`} onClick={generate}>
            <RefreshCw size={14} aria-hidden="true" /> Generate / Sync All 4 Platforms
          </button>
          <p className="text-xs text-ink-muted">Sync replaces all platform edits. Copy or export to keep a version first.</p>
          {stale && <p className="text-xs text-ink-muted">Brief changed. Sync when ready; platform edits are preserved until then.</p>}
          {warnings.length > 0 && <ul aria-label="Generation notes" className="list-disc space-y-1 pl-4 text-xs text-ink-muted">{warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>}
        </section>
        <div className="grid min-w-0 items-start gap-5 xl:grid-cols-2">
          {CROSSPOST_PLATFORMS.map((platform) => <section key={platform} className={`${panel} space-y-4`} aria-labelledby={`crosspost-${platform}`}>
            <div className="flex items-center justify-between gap-3">
              <h2 id={`crosspost-${platform}`} className="font-semibold">{CROSSPOST_NAMES[platform]}</h2>
              <button type="button" className={button} onClick={() => void copy(platform)} aria-label={`Copy ${CROSSPOST_NAMES[platform]}`}><Copy size={14} aria-hidden="true" /> Copy</button>
            </div>
            <p className="rounded-lg border border-hairline bg-canvas px-2.5 py-2 text-xs text-ink-muted">{rules[platform]}</p>
            {Object.entries(drafts[platform]).map(([key, value]) => <label key={key} className="block space-y-1.5 text-xs font-medium">
              <span>{labels[platform][key]}</span>
              <textarea className={`${field} resize-y`} rows={key === "title" || key === "tags" || key === "hook" ? 2 : key === "reply" ? 3 : 8} value={value} onChange={(event) => {
                const text = event.target.value;
                setSession((current) => ({ ...current, drafts: { ...current.drafts, [platform]: { ...current.drafts[platform], [key]: text } } }));
              }} />
            </label>)}
            <div className="space-y-2">
              {validation[platform].gauges.map(({ label, count, limit }) => <div key={label} className="space-y-1">
                <div className={`flex justify-between gap-2 text-xs ${count > limit ? "font-semibold text-ink" : "text-ink-muted"}`}><span>{label}{count > limit ? " · over limit" : ""}</span><span className="font-mono tabular-nums">{count.toLocaleString()} / {limit.toLocaleString()}</span></div>
                <progress aria-label={`${CROSSPOST_NAMES[platform]} ${label} character count`} className="h-1.5 w-full accent-butter" value={Math.min(count, limit)} max={limit} />
              </div>)}
            </div>
            {validation[platform].warnings.length > 0 && <ul aria-live="polite" className="list-disc space-y-1 pl-4 text-xs text-ink-muted">{validation[platform].warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>}
          </section>)}
        </div>
      </div>
    </div>
  );
}
