"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  CalendarRange, ChevronLeft, ChevronRight, ClipboardCheck, Columns3,
  Download, Plus, Search, Trash2, Upload, X,
} from "lucide-react";
import {
  calendarDays, formatPlannerBackup, formatPlannerCsv, getPlannerMetrics,
  importPieces, localDateKey, movePiece, parsePlannerBackup, parseSponsorAmount,
  PLATFORMS, removePiece, savePiece, seedChecklist, sponsorAmount, STAGES, useLaunchPlanner,
  type ContentPiece, type Platform, type Stage,
} from "@/lib/launch-planner";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

const field = "min-h-9 min-w-0 rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-sm text-ink";
const control = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-hairline-strong px-3 py-2 text-xs font-semibold hover:bg-surface-hover";
const primary = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg bg-butter px-3 py-2 text-xs font-semibold text-butter-ink hover:bg-butter-hover";
const iconButton = "inline-flex size-8 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-surface-active hover:text-ink";
const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter";
const badge = "inline-flex rounded-md bg-sage-bg px-2 py-1 text-xs font-medium text-sage";
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const dateLong = new Intl.DateTimeFormat("en-US", { dateStyle: "full" });
const dateShort = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const monthLabel = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" });

function download(content: string, extension: "csv" | "json") {
  const type = extension === "csv" ? "text/csv;charset=utf-8" : "application/json";
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `launch-planner.${extension}`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "The planner could not complete this action.";
}

interface EditorDraft {
  piece: ContentPiece;
  isNew: boolean;
}

export function LaunchPlannerToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete: () => void;
}) {
  const pieces = useLaunchPlanner();
  const [view, setView] = useState<"pipeline" | "calendar">("pipeline");
  const [month, setMonth] = useState(() => new Date());
  const [platform, setPlatform] = useState<Platform | "">("");
  const [stage, setStage] = useState<Stage | "">("");
  const [search, setSearch] = useState("");
  const [editor, setEditor] = useState<EditorDraft | null>(null);
  const [notice, setNotice] = useState<{ message: string; error?: boolean } | null>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const today = localDateKey(new Date());
  const query = search.trim().toLowerCase();
  const visible = pieces.filter((piece) =>
    (!platform || piece.platform === platform) &&
    (!stage || piece.stage === stage) &&
    piece.title.toLowerCase().includes(query)
  );
  const { inProduction, scheduled, published, sponsorCents } = getPlannerMetrics(visible, today.slice(0, 7));
  const metrics = [
    ["In Production", inProduction],
    ["Scheduled This Month", scheduled],
    ["Published", published],
    ["Booked Sponsor Revenue ($)", `$${sponsorAmount(sponsorCents, true)}`],
  ] as const;

  function addPiece(publishDate = "", targetStage: Stage = stage || "Idea") {
    const targetPlatform = platform || "YouTube";
    setEditor({
      isNew: true,
      piece: {
        id: crypto.randomUUID(), title: "", platform: targetPlatform, stage: targetStage,
        publishDate, sponsorCents: null, checklist: seedChecklist(targetPlatform),
      },
    });
  }

  function editPiece(piece: ContentPiece) {
    setEditor({ piece, isNew: false });
  }

  function changeStage(id: string, targetStage: Stage) {
    try {
      movePiece(id, targetStage);
      setNotice({ message: `Moved to ${targetStage}.` });
    } catch (error) {
      setNotice({ message: errorMessage(error), error: true });
    }
  }

  async function importBackup(file: File, text?: string) {
    try {
      const incoming = parsePlannerBackup(text ?? await file.text());
      const added = importPieces(incoming);
      const skipped = incoming.length - added;
      setNotice({ message: `Imported ${added} ${added === 1 ? "piece" : "pieces"}.${skipped ? ` Kept ${skipped} existing.` : ""}` });
    } catch (error) {
      setNotice({ message: errorMessage(error), error: true });
    }
  }

  useIncomingPayload(incomingPayload, ({ kind, file, text }) => {
    if (kind === "json" && file) void importBackup(file, text);
  });

  return (
    <section className="space-y-6 bg-canvas px-4 py-6 text-ink sm:px-8 sm:py-9">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="tracking-display text-2xl font-semibold sm:text-3xl">Content Calendar &amp; Launch Planner</h1>
          <p className="mt-1.5 text-sm text-ink-muted">Plan launches, track production, and keep sponsor deals in your browser.</p>
        </div>
        <button type="button" className={`${primary} ${focus}`} onClick={() => addPiece()}>
          <Plus size={16} /> New content
        </button>
      </header>

      <dl aria-label="Creator metrics" className="grid grid-cols-2 overflow-hidden rounded-xl border border-hairline bg-hairline sm:grid-cols-4 gap-px">
        {metrics.map(([label, value]) => (
          <div key={label} className="min-w-0 bg-surface p-3.5 sm:p-4">
            <dt className="text-xs font-medium text-ink-muted">{label}</dt>
            <dd className="mt-2 break-words font-mono text-xl font-semibold text-sage">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Planner view" className="flex gap-1 rounded-lg border border-hairline bg-surface p-1">
            <button type="button" aria-pressed={view === "pipeline"} onClick={() => setView("pipeline")}
              className={`inline-flex items-center gap-2 rounded-md px-3 py-2 text-xs font-semibold ${focus} ${view === "pipeline" ? "bg-butter text-butter-ink" : "text-ink-muted hover:bg-surface-hover"}`}>
              <Columns3 size={15} /> Pipeline
            </button>
            <button type="button" aria-pressed={view === "calendar"} onClick={() => setView("calendar")}
              className={`inline-flex items-center gap-2 rounded-md px-3 py-2 text-xs font-semibold ${focus} ${view === "calendar" ? "bg-butter text-butter-ink" : "text-ink-muted hover:bg-surface-hover"}`}>
              <CalendarRange size={15} /> Calendar
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={`${control} ${focus}`} onClick={() => download(formatPlannerCsv(pieces), "csv")}>
              <Download size={14} /> Export CSV
            </button>
            <button type="button" className={`${control} ${focus}`} onClick={() => download(formatPlannerBackup(pieces), "json")}>
              <Download size={14} /> Export JSON Backup
            </button>
            <button type="button" className={`${control} ${focus}`} onClick={() => importInput.current?.click()}>
              <Upload size={14} /> Import JSON
            </button>
            <input ref={importInput} type="file" accept=".json,application/json" onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void importBackup(file);
            }} hidden />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="relative w-full sm:max-w-72">
            <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted" />
            <input type="search" aria-label="Search content titles" placeholder="Search content titles" value={search}
              onChange={(event) => setSearch(event.target.value)} className={`${field} ${focus} w-full pl-9`} />
          </div>
          <select aria-label="Filter by platform" value={platform} onChange={(event) => setPlatform(event.target.value as Platform | "")}
            className={`${field} ${focus}`}>
            <option value="">All platforms</option>
            {PLATFORMS.map((option) => <option key={option}>{option}</option>)}
          </select>
          <select aria-label="Filter by stage" value={stage} onChange={(event) => setStage(event.target.value as Stage | "")}
            className={`${field} ${focus}`}>
            <option value="">All stages</option>
            {STAGES.map((option) => <option key={option}>{option}</option>)}
          </select>
        </div>
        <div role="status" className={`text-sm ${notice?.error ? "text-ink" : "text-sage"}`}>
          {notice?.message}
        </div>
      </div>

      {view === "pipeline" ? (
        <div className="overflow-x-auto pb-2">
          <div className={stage ? "max-w-sm" : "grid min-w-[54rem] grid-cols-5 gap-3"}>
            {STAGES.filter((column) => !stage || stage === column).map((column) => {
              const cards = visible.filter((piece) => piece.stage === column);
              return (
                <section key={column} aria-label={column} className="min-h-52 min-w-0 rounded-xl border border-hairline bg-surface">
                  <header className="flex items-center justify-between gap-1 border-b border-hairline px-3 py-2">
                    <h2 className="flex items-center gap-2 text-sm font-semibold">
                      {column}
                      <span className="rounded-md bg-surface-elevated px-1.5 py-0.5 font-mono text-xs text-ink-muted">{cards.length}</span>
                    </h2>
                    <button type="button" aria-label={`Add content to ${column}`} onClick={() => addPiece("", column)}
                      className={`${iconButton} ${focus}`}><Plus size={16} /></button>
                  </header>
                  <div className="space-y-2 p-2">
                    {cards.map((piece) => <PlannerCard key={piece.id} piece={piece} onEdit={editPiece} onMove={changeStage} />)}
                    {cards.length === 0 && <p className="px-2 py-3 text-xs text-ink-muted">No content</p>}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      ) : (
        <PlannerCalendar month={month} onMonthChange={setMonth} today={today} pieces={visible} onAdd={addPiece} onEdit={editPiece} />
      )}

      {editor && (
        <ContentEditor draft={editor} onClose={() => setEditor(null)}
          onSaved={() => { setNotice({ message: "Content saved." }); onRunComplete(); }}
          onDeleted={() => setNotice({ message: "Content deleted." })} />
      )}
    </section>
  );
}

function PlannerCard({ piece, onEdit, onMove }: {
  piece: ContentPiece;
  onEdit: (piece: ContentPiece) => void;
  onMove: (id: string, stage: Stage) => void;
}) {
  const done = piece.checklist.filter((task) => task.done).length;
  return (
    <article className="space-y-2.5 rounded-lg border border-hairline bg-canvas p-2.5">
      <span className={badge}>{piece.platform}</span>
      <h3 className="text-sm leading-snug font-semibold">
        <button type="button" onClick={() => onEdit(piece)} className={`max-w-full text-left break-words hover:underline ${focus}`}>
          {piece.title}
        </button>
      </h3>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
        <span className="inline-flex items-center gap-1" aria-label={`Checklist ${done} of ${piece.checklist.length} complete`}>
          <ClipboardCheck size={14} aria-hidden="true" /> {done}/{piece.checklist.length}
        </span>
        {piece.publishDate && <time dateTime={piece.publishDate}>{dateShort.format(new Date(piece.publishDate))}</time>}
      </div>
      {piece.sponsorCents !== null && (
        <span className={badge}>Sponsor {"$"}{sponsorAmount(piece.sponsorCents, true)}</span>
      )}
      <select aria-label={`Move ${piece.title} to a stage`} value={piece.stage} onChange={(event) => onMove(piece.id, event.target.value as Stage)}
        className={`${field} ${focus} w-full px-2 py-1 text-xs`}>
        {STAGES.map((option) => <option key={option}>{option}</option>)}
      </select>
    </article>
  );
}

function PlannerCalendar({ month, onMonthChange, today, pieces, onAdd, onEdit }: {
  month: Date;
  onMonthChange: (date: Date) => void;
  today: string;
  pieces: readonly ContentPiece[];
  onAdd: (date: string) => void;
  onEdit: (piece: ContentPiece) => void;
}) {
  const byDate = new Map<string, ContentPiece[]>();
  for (const piece of pieces) {
    if (!piece.publishDate) continue;
    const bucket = byDate.get(piece.publishDate) ?? [];
    bucket.push(piece);
    byDate.set(piece.publishDate, bucket);
  }
  function shiftMonth(offset: number) {
    const target = new Date(month);
    target.setMonth(target.getMonth() + offset, 1);
    onMonthChange(target);
  }

  return (
    <section className="rounded-xl border border-hairline bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-3 py-2.5 sm:px-4">
        <h2 aria-live="polite" className="font-semibold">{monthLabel.format(month)}</h2>
        <div className="flex items-center gap-1">
          <button type="button" className={`${control} ${focus}`} onClick={() => onMonthChange(new Date())}>Today</button>
          <button type="button" aria-label="Previous month" className={`${iconButton} ${focus}`} onClick={() => shiftMonth(-1)}><ChevronLeft size={18} /></button>
          <button type="button" aria-label="Next month" className={`${iconButton} ${focus}`} onClick={() => shiftMonth(1)}><ChevronRight size={18} /></button>
        </div>
      </header>
      <div className="overflow-x-auto rounded-b-xl">
        <div className="grid min-w-[38rem] grid-cols-7 gap-px bg-hairline">
          {weekdays.map((day) => <div key={day} className="bg-surface p-2 text-center font-mono text-xs text-ink-muted">{day}</div>)}
          {calendarDays(month).map((day) => {
            const date = localDateKey(day);
            const isToday = date === today;
            const isCurrentMonth = day.getMonth() === month.getMonth();
            return (
              <div key={date} className={`min-h-24 min-w-0 p-1.5 ${isCurrentMonth ? "bg-canvas" : "bg-surface"}`}>
                <button type="button" onClick={() => onAdd(date)} aria-label={`Schedule content for ${dateLong.format(day)}`}
                  aria-current={isToday ? "date" : undefined}
                  className={`mb-1 flex w-full items-center justify-between rounded-md px-1.5 py-1 text-xs hover:bg-surface-active ${focus} ${isToday ? "bg-sage-bg font-semibold text-sage" : "text-ink-muted"}`}>
                  <span>{day.getDate()}</span><Plus size={13} />
                </button>
                <div className="space-y-1">
                  {byDate.get(date)?.map((piece) => (
                    <button key={piece.id} type="button" onClick={() => onEdit(piece)}
                      title={`${piece.platform} · ${piece.title}`} aria-label={`Edit ${piece.title}, ${piece.platform}`}
                      className={`w-full truncate rounded-md border border-sage-border bg-sage-bg px-1.5 py-1 text-left text-xs text-sage hover:border-sage ${focus}`}>
                      {piece.title}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function ContentEditor({ draft, onClose, onSaved, onDeleted }: {
  draft: EditorDraft;
  onClose: () => void;
  onSaved: () => void;
  onDeleted: () => void;
}) {
  const { piece, isNew } = draft;
  const dialog = useRef<HTMLDialogElement>(null);
  const nextTaskId = useRef(0);
  const [platform, setPlatform] = useState(piece.platform);
  const [tasks, setTasks] = useState(() => piece.checklist.map((task, index) => ({ ...task, id: `seed-${index}` })));
  const [error, setError] = useState("");

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  function changePlatform(target: Platform) {
    const defaults = seedChecklist(platform);
    if (isNew && tasks.length === defaults.length &&
      tasks.every((task, index) => task.label === defaults[index].label && !task.done)) {
      setTasks(seedChecklist(target).map((task, index) => ({ ...task, id: `seed-${index}` })));
    }
    setPlatform(target);
  }

  function addTask() {
    const id = `custom-${nextTaskId.current++}`;
    setTasks((current) => [...current, { id, label: "", done: false }]);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get("title")).trim();
    const checklist = tasks.map(({ label, done }) => ({ label: label.trim(), done }));
    try {
      if (!title) throw new Error("Enter a content title.");
      if (checklist.some(({ label }) => !label)) throw new Error("Name or remove each empty checklist task.");
      savePiece({
        ...piece,
        title,
        platform,
        stage: form.get("stage") as Stage,
        publishDate: String(form.get("publishDate")),
        sponsorCents: parseSponsorAmount(String(form.get("sponsor"))),
        checklist,
      }, isNew);
      onSaved();
      dialog.current?.close();
    } catch (error) {
      setError(errorMessage(error));
    }
  }

  function deletePiece() {
    if (!window.confirm(`Delete “${piece.title}” and its checklist?`)) return;
    try {
      removePiece(piece.id);
      onDeleted();
      dialog.current?.close();
    } catch (error) {
      setError(errorMessage(error));
    }
  }

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="launch-editor-title"
      className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-xl border border-hairline-strong bg-surface p-4 text-ink backdrop:bg-black/60 sm:p-6">
      <form className="space-y-5" onSubmit={submit}>
        <header className="flex items-center justify-between gap-2">
          <h2 id="launch-editor-title" className="text-lg font-semibold">{isNew ? "New content" : "Edit content"}</h2>
          <button type="button" aria-label="Close editor" onClick={() => dialog.current?.close()}
            className={`${iconButton} ${focus}`}><X size={18} /></button>
        </header>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5 text-xs font-medium sm:col-span-2">
            Content title
            <input name="title" defaultValue={piece.title} required className={`${field} ${focus}`} />
          </label>
          <label className="grid gap-1.5 text-xs font-medium">
            Platform
            <select value={platform} onChange={(event) => changePlatform(event.target.value as Platform)} className={`${field} ${focus}`}>
              {PLATFORMS.map((option) => <option key={option}>{option}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5 text-xs font-medium">
            Stage
            <select name="stage" defaultValue={piece.stage} className={`${field} ${focus}`}>
              {STAGES.map((option) => <option key={option}>{option}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5 text-xs font-medium">
            Target publish date
            <input name="publishDate" type="date" min="0001-01-01" max="9999-12-31"
              defaultValue={piece.publishDate} className={`${field} ${focus}`} />
          </label>
          <label className="grid gap-1.5 text-xs font-medium">
            Sponsor deal ($)
            <input name="sponsor" inputMode="decimal" placeholder="Optional"
              defaultValue={piece.sponsorCents === null ? "" : sponsorAmount(piece.sponsorCents)} className={`${field} ${focus}`} />
          </label>
        </div>
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-semibold">
            Launch checklist <span className="ml-1 font-mono text-xs text-sage">{tasks.filter((task) => task.done).length}/{tasks.length}</span>
          </legend>
          {tasks.map((task, index) => (
            <div key={task.id} className="flex items-center gap-2">
              <input type="checkbox" aria-label={`Complete ${task.label || `task ${index + 1}`}`} checked={task.done}
                onChange={(event) => {
                  const done = event.target.checked;
                  setTasks((current) => current.map((item) => item.id === task.id ? { ...item, done } : item));
                }} className={`size-4 shrink-0 ${focus}`} />
              <input aria-label={`Checklist task ${index + 1}`} value={task.label} required placeholder="New checklist task"
                onChange={(event) => {
                  const label = event.target.value;
                  setTasks((current) => current.map((item) => item.id === task.id ? { ...item, label } : item));
                }} className={`${field} ${focus} flex-1`} />
              <button type="button" aria-label={`Remove ${task.label || `task ${index + 1}`}`}
                onClick={() => setTasks((current) => current.filter((item) => item.id !== task.id))}
                className={`${iconButton} ${focus}`}><Trash2 size={15} /></button>
            </div>
          ))}
          <button type="button" onClick={addTask} className={`${control} ${focus}`}><Plus size={14} /> Add task</button>
        </fieldset>
        {error && <p role="alert" className="rounded-md border border-hairline-strong bg-canvas px-3 py-2 text-sm">{error}</p>}
        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-hairline pt-4">
          {!isNew && <button type="button" onClick={deletePiece} className={`${control} ${focus} mr-auto`}><Trash2 size={14} /> Delete</button>}
          <button type="button" onClick={() => dialog.current?.close()} className={`${control} ${focus}`}>Cancel</button>
          <button type="submit" className={`${primary} ${focus}`}>Save content</button>
        </footer>
      </form>
    </dialog>
  );
}
