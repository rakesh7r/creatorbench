"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Download, Pencil, Plus, Save, Trash2 } from "lucide-react";
import {
  buildChecklist, CATEGORY_IDS, CHECKLIST_CATEGORIES, CHECKLIST_PROFILES, formatQaReport,
  getReadiness, readChecklistData, toggleCheck, updateChecklistData, upsertCustomCheck,
  type ChecklistCategory, type ChecklistData, type ChecklistEntry, type ChecklistItem,
  type ChecklistProfile, type UploadReport,
} from "@/lib/yt-upload-checklist";

const panel = "min-w-0 rounded-xl border border-hairline bg-surface";
const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter";
const field = `min-h-9 w-full min-w-0 rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-sm font-normal text-ink placeholder:text-ink-muted ${focus}`;
const control = `inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50 ${focus}`;
const secondary = `${control} border border-hairline-strong enabled:hover:bg-surface-hover`;
const primary = `${control} bg-butter text-butter-ink enabled:hover:bg-butter-hover`;
const iconButton = `inline-flex size-9 shrink-0 items-center justify-center rounded-md text-ink-muted enabled:hover:bg-surface-active enabled:hover:text-ink disabled:opacity-50 ${focus}`;
const requiredBadge = "w-fit rounded-md bg-butter px-2 py-0.5 text-xs font-medium text-butter-ink";
const checkbox = `size-4 shrink-0 accent-butter ${focus}`;
const emptyCheck = { id: "", label: "", category: "qa", required: false } satisfies ChecklistItem;
const incompleteNotice = "Complete all required checks before saving.";

export function YtUploadChecklistToolView({ onRunComplete }: { onRunComplete?: () => void }) {
  const [title, setTitle] = useState("");
  const [profile, setProfile] = useState<ChecklistProfile>("long-form");
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [data, setData] = useState<ChecklistData | null>(null);
  const [draftCheck, setDraftCheck] = useState<ChecklistItem>(emptyCheck);
  const [runNotice, setRunNotice] = useState("");
  const [channelNotice, setChannelNotice] = useState("");
  const checkName = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function load() {
      try {
        setData(readChecklistData(window.localStorage));
      } catch {
        setChannelNotice("Could not read browser storage. You can still use the checklist and export a Markdown report.");
      }
    }
    const timer = window.setTimeout(load, 0);
    window.addEventListener("storage", load);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("storage", load);
    };
  }, []);

  const customChecks = data?.customChecks ?? [];
  const entries = buildChecklist(profile, customChecks, checkedIds);
  const readiness = getReadiness(entries);
  const beforePublish = entries.filter(({ category }) => category !== "engagement");
  const afterPublish = entries.filter(({ category }) => category === "engagement");
  const preBlockers = getReadiness(beforePublish).blockers.length;
  const postBlockers = getReadiness(afterPublish).blockers.length;

  function report(checklist = entries): UploadReport {
    return { title: title.trim(), profile, entries: checklist, recordedAt: new Date().toISOString() };
  }

  function saveRun() {
    if (!title.trim() || readiness.blockers.length > 0) return;
    try {
      const next = updateChecklistData(window.localStorage, (current) => {
        const checklist = buildChecklist(profile, current.customChecks, checkedIds);
        if (getReadiness(checklist).blockers.length) throw new Error(incompleteNotice);
        return { ...current, logs: [{ ...report(checklist), id: crypto.randomUUID() }, ...current.logs] };
      });
      setData(next);
    } catch (error) {
      setRunNotice(error instanceof Error && error.message === incompleteNotice
        ? error.message : "Could not save this upload in browser storage. You can still export the report.");
      return;
    }
    setRunNotice(`Saved “${title.trim()}” in the upload log.`);
    setTitle("");
    setCheckedIds([]);
    onRunComplete?.();
  }

  function downloadReport(upload: UploadReport) {
    const url = URL.createObjectURL(new Blob([formatQaReport(upload)], { type: "text/markdown;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "youtube-qa-sign-off.md";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setRunNotice(`Downloaded the QA report for “${upload.title}”.`);
    onRunComplete?.();
  }

  function saveCheck(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draftCheck.label.trim()) return;
    try {
      const check = { ...draftCheck, id: draftCheck.id || `custom-${crypto.randomUUID()}` };
      setData(updateChecklistData(window.localStorage, (current) => ({
        ...current, customChecks: upsertCustomCheck(current.customChecks, check),
      })));
      setChannelNotice(draftCheck.id ? "Channel check updated." : "Channel check added to every profile.");
      setDraftCheck(emptyCheck);
    } catch {
      setChannelNotice("Could not save the channel check in browser storage.");
    }
  }

  function editCheck(check: ChecklistItem) {
    setDraftCheck(check);
    checkName.current?.focus();
  }

  function removeCheck(id: string) {
    try {
      setData(updateChecklistData(window.localStorage, (current) => ({
        ...current, customChecks: current.customChecks.filter((item) => item.id !== id),
      })));
      setCheckedIds((current) => current.filter((checkedId) => checkedId !== id));
      if (draftCheck.id === id) setDraftCheck(emptyCheck);
      setChannelNotice("Channel check removed.");
    } catch {
      setChannelNotice("Could not remove the channel check from browser storage.");
    }
  }

  function changeCheck(id: string) {
    setCheckedIds((current) => toggleCheck(current, id));
  }

  return (
    <section className="space-y-6 bg-canvas px-4 py-6 text-ink sm:px-8 sm:py-9">
      <header>
        <h1 className="tracking-display text-2xl font-semibold sm:text-3xl">YouTube Pre-Publish QA &amp; Upload Readiness Checklist</h1>
        <p className="mt-1.5 text-sm text-ink-muted">Review your upload before it goes live, then finish the first-hour checks.</p>
      </header>

      <section aria-label="Upload details and readiness" className={`${panel} space-y-4 p-4 sm:p-5`}>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <label className="space-y-1 text-xs font-semibold">
            <span className="block">Checklist profile</span>
            <select className={field} value={profile} onChange={(event) => setProfile(event.target.value as ChecklistProfile)}>
              {Object.entries(CHECKLIST_PROFILES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-xs font-semibold">
            <span className="block">Video title</span>
            <input className={field} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Enter the title of this upload" />
          </label>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <h2 className="text-sm font-semibold">Overall readiness</h2>
            <span className="font-mono text-xl font-semibold text-sage">{readiness.percentage}%</span>
          </div>
          <progress aria-label="Overall readiness" value={readiness.complete} max={readiness.total}
            className="block h-2 w-full overflow-hidden rounded-full bg-surface-elevated accent-sage [&::-webkit-progress-bar]:bg-surface-elevated [&::-webkit-progress-value]:bg-sage [&::-moz-progress-bar]:bg-sage" />
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
            <span>{readiness.complete}/{readiness.total} checks complete</span>
            <span className={preBlockers ? "font-medium text-ink" : "font-medium text-sage"}>
              {preBlockers ? `${preBlockers} pre-publish ${preBlockers === 1 ? "blocker" : "blockers"} open` : "Ready to publish"}
            </span>
            <span>{postBlockers ? `${postBlockers} first-hour ${postBlockers === 1 ? "blocker" : "blockers"} open` : "Required first-hour checks complete"}</span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" className={primary} disabled={!data || !title.trim() || readiness.blockers.length > 0} onClick={saveRun}>
            <Save size={15} aria-hidden="true" /> Save completed upload
          </button>
          <button type="button" className={secondary} disabled={!title.trim()} onClick={() => downloadReport(report())}>
            <Download size={15} aria-hidden="true" /> Export QA Sign-Off
          </button>
        </div>
        <p className="text-xs text-ink-muted">Enter a title to export a handoff report. To save the upload to this browser’s log, finish the required checks in both stages.</p>
        <p role="status" className="empty:hidden text-sm text-ink-muted">{runNotice}</p>
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,22rem)]">
        <div className="min-w-0 space-y-5">
          <ChecklistStage title="Before publishing" entries={beforePublish} onToggle={changeCheck} />
          <ChecklistStage title="First hour after publishing" entries={afterPublish} onToggle={changeCheck} />
        </div>

        <aside aria-label="Channel checks and history" className="min-w-0 space-y-5">
          <section className={`${panel} space-y-3 p-4`}>
            <h2 className="text-sm font-semibold">Custom channel checks</h2>
            <form className="space-y-3" onSubmit={saveCheck}>
              <label className="block space-y-1 text-xs font-semibold">
                <span className="block">Check name</span>
                <input ref={checkName} className={field} required value={draftCheck.label} placeholder="e.g. Send the sponsor a preview"
                  onChange={(event) => setDraftCheck({ ...draftCheck, label: event.target.value })} />
              </label>
              <label className="block space-y-1 text-xs font-semibold">
                <span className="block">Category</span>
                <select className={field} value={draftCheck.category}
                  onChange={(event) => setDraftCheck({ ...draftCheck, category: event.target.value as ChecklistCategory })}>
                  {CATEGORY_IDS.map((id) => <option key={id} value={id}>{CHECKLIST_CATEGORIES[id]}</option>)}
                </select>
              </label>
              <label className="flex w-fit items-center gap-2 text-sm">
                <input type="checkbox" className={checkbox} checked={draftCheck.required}
                  onChange={(event) => setDraftCheck({ ...draftCheck, required: event.target.checked })} /> Required blocker
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="submit" className={secondary} disabled={!data || !draftCheck.label.trim()}>
                  {draftCheck.id ? <Save size={15} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
                  {draftCheck.id ? "Save changes" : "Add check"}
                </button>
                {draftCheck.id && <button type="button" className={secondary} onClick={() => setDraftCheck(emptyCheck)}>Cancel</button>}
              </div>
            </form>
            {customChecks.length > 0 && (
              <ul className="divide-y divide-hairline border-t border-hairline">
                {customChecks.map((check) => (
                  <li key={check.id} className="flex items-center gap-1 py-1.5">
                    <span className="min-w-0 grow text-sm wrap-break-word">{check.label}</span>
                    <button type="button" className={iconButton} aria-label={`Edit ${check.label}`} onClick={() => editCheck(check)}>
                      <Pencil size={15} aria-hidden="true" />
                    </button>
                    <button type="button" className={iconButton} aria-label={`Remove ${check.label}`} onClick={() => removeCheck(check.id)}>
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p role="status" className="empty:hidden text-xs text-ink-muted">{channelNotice}</p>
          </section>

          <section className={`${panel} space-y-2 p-4`}>
            <h2 className="text-sm font-semibold">Upload log</h2>
            {data && (data.logs.length ? (
              <ul className="divide-y divide-hairline">
                {data.logs.map((upload) => (
                  <li key={upload.id} className="flex items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium wrap-break-word">{upload.title}</p>
                      <p className="mt-1 text-xs text-ink-muted">
                        {CHECKLIST_PROFILES[upload.profile]} · <time dateTime={upload.recordedAt}>{new Date(upload.recordedAt).toLocaleDateString()}</time>
                      </p>
                    </div>
                    <button type="button" className={iconButton} aria-label={`Export QA report for ${upload.title}`} onClick={() => downloadReport(upload)}>
                      <Download size={16} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="text-xs text-ink-muted">No completed uploads saved yet.</p>)}
          </section>
        </aside>
      </div>
    </section>
  );
}

function ChecklistStage({ title, entries, onToggle }: {
  title: string;
  entries: ChecklistEntry[];
  onToggle: (id: string) => void;
}) {
  return (
    <section className="space-y-2.5">
      <h2 className="text-base font-semibold">{title}</h2>
      {CATEGORY_IDS.map((category) => {
        const checks = entries.filter((entry) => entry.category === category);
        if (!checks.length) return null;
        return (
          <fieldset key={category} className={`${panel} px-3 pb-1 sm:px-4`}>
            <legend className="px-1 text-sm font-semibold">{CHECKLIST_CATEGORIES[category]}</legend>
            <div className="divide-y divide-hairline">
              {checks.map(({ id, label, done, required }) => (
                <label key={id} className="flex min-h-10 cursor-pointer items-start gap-2 py-2.5 text-sm sm:gap-3">
                  <input type="checkbox" className={`${checkbox} mt-0.5`} checked={done} onChange={() => onToggle(id)} />
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="wrap-break-word">{label}</span>
                    {required && <span className={requiredBadge}>Required Blocker</span>}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        );
      })}
    </section>
  );
}
