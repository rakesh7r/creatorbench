"use client";

import Image from "next/image";
import { useEffect, useEffectEvent, useRef, useState, type ChangeEvent } from "react";
import { ArrowDown, ArrowUp, Download, Plus, Printer, Trash2 } from "lucide-react";
import {
  createShot, formatCallSheetCsv, formatCallSheetHtml, formatCallSheetMarkdown, isReferenceImage,
  parseShotScript, SHOT_STATUSES, SHOT_TYPES, STARTER_SCRIPTS, summarizeShots,
  type Shot, type ShotDetails, type ShotStatus, type ShotType,
} from "@/lib/yt-broll-shotlist-planner";

const storageKey = "creatorbench:yt-broll-shotlist-planner:v1";
const panel = "rounded-xl border border-hairline bg-surface p-4 sm:p-5";
const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter";
const field = `min-h-9 min-w-0 rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-sm text-ink ${focus}`;
const button = `inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-hairline-strong px-3 py-2 text-xs font-semibold hover:bg-surface-hover disabled:opacity-45 ${focus}`;
const primary = `inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg bg-butter px-3 py-2 text-xs font-semibold text-butter-ink hover:bg-butter-hover disabled:opacity-45 ${focus}`;
const iconButton = `inline-flex size-8 items-center justify-center rounded-md text-ink-muted hover:bg-surface-hover hover:text-ink disabled:opacity-35 ${focus}`;
const label = "grid min-w-0 gap-1.5 text-xs font-medium text-ink-muted";

interface Draft {
  script: string;
  shots: Shot[];
}

const emptyDraft: Draft = { script: "", shots: [] };

function loadDraft(): Draft {
  const raw = window.localStorage.getItem(storageKey);
  if (!raw) return emptyDraft;
  const saved: Partial<Draft> | null = JSON.parse(raw);
  if (typeof saved?.script !== "string" || !Array.isArray(saved.shots) ||
    !saved.shots.every(isSavedShot) || new Set(saved.shots.map(({ id }) => id)).size !== saved.shots.length) {
    throw new Error("Invalid shot list");
  }
  return { script: saved.script, shots: saved.shots };
}

function isSavedShot(value: unknown): value is Shot {
  if (typeof value !== "object" || !value) return false;
  const shot = value as Partial<Shot>;
  return typeof shot.id === "string" && typeof shot.spokenLine === "string" && typeof shot.visual === "string" &&
    typeof shot.cameraAngle === "string" && typeof shot.props === "string" &&
    shot.shotType !== undefined && SHOT_TYPES.includes(shot.shotType) &&
    shot.status !== undefined && SHOT_STATUSES.includes(shot.status) &&
    typeof shot.durationSeconds === "number" && Number.isFinite(shot.durationSeconds) && shot.durationSeconds >= 0 &&
    (shot.reference === undefined || (typeof shot.reference?.name === "string" &&
      typeof shot.reference.src === "string" && isReferenceImage(shot.reference.src)));
}

async function prepareReference(file: File) {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return { name: file.name, src: canvas.toDataURL("image/webp", 0.8) };
  } finally {
    bitmap.close();
  }
}

export function YtBrollShotlistPlannerToolView({ onRunComplete }: { onRunComplete?: () => void }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [typeFilter, setTypeFilter] = useState<ShotType | "">("");
  const [statusFilter, setStatusFilter] = useState<ShotStatus | "">("");
  const [notice, setNotice] = useState("");
  const [storageError, setStorageError] = useState("");
  const lastSaved = useRef<Draft | null>(null);
  const printFrame = useRef<HTMLIFrameElement>(null);
  const { script, shots } = draft ?? emptyDraft;
  const visible = shots.map((shot, index) => ({ shot, number: index + 1 })).filter(({ shot }) =>
    (!typeFilter || shot.shotType === typeFilter) && (!statusFilter || shot.status === statusFilter),
  );
  const { total, runtimeSeconds, counts, shotPercent } = summarizeShots(shots);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      let restored = emptyDraft;
      try {
        restored = loadDraft();
      } catch {
        setStorageError("The saved shot list could not be restored.");
      }
      lastSaved.current = restored;
      setDraft(restored);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const save = useEffectEvent((next: Draft) => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
      lastSaved.current = next;
      setStorageError("");
    } catch {
      setStorageError("Browser storage could not save the latest edits. Export the call sheet before leaving.");
    }
  });

  useEffect(() => {
    if (draft && draft !== lastSaved.current) save(draft);
  }, [draft]);

  function addShots(details: ShotDetails[]) {
    if (!details.length) return;
    const additions = details.map((shot) => ({ ...shot, id: crypto.randomUUID() }));
    setDraft((current) => current && { ...current, shots: [...current.shots, ...additions] });
    setTypeFilter("");
    setStatusFilter("");
    setNotice(`Added ${additions.length} ${additions.length === 1 ? "shot" : "shots"}.`);
  }

  function editShot(id: string, changes: Partial<ShotDetails>) {
    setDraft((current) => current && {
      ...current, shots: current.shots.map((shot) => shot.id === id ? { ...shot, ...changes } : shot),
    });
  }

  function moveShot(id: string, targetId: string) {
    setDraft((current) => {
      if (!current) return current;
      const from = current.shots.findIndex((shot) => shot.id === id);
      const to = current.shots.findIndex((shot) => shot.id === targetId);
      if (from < 0 || to < 0) return current;
      const reordered = [...current.shots];
      [reordered[from], reordered[to]] = [reordered[to], reordered[from]];
      return { ...current, shots: reordered };
    });
  }

  function removeShot(id: string, number: number) {
    if (!window.confirm(`Delete shot ${number}?`)) return;
    setDraft((current) => current && { ...current, shots: current.shots.filter((shot) => shot.id !== id) });
    setNotice(`Deleted shot ${number}.`);
  }

  function downloadCallSheet(extension: "md" | "csv") {
    const content = extension === "md" ? formatCallSheetMarkdown(visible) : formatCallSheetCsv(visible);
    const type = extension === "md" ? "text/markdown" : "text/csv";
    const url = URL.createObjectURL(new Blob([content], { type: `${type};charset=utf-8` }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `call-sheet.${extension}`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onRunComplete?.();
  }

  function printCallSheet() {
    const frame = printFrame.current;
    if (!frame) return;
    frame.onload = () => {
      frame.onload = null;
      frame.contentWindow?.print();
      onRunComplete?.();
    };
    frame.srcdoc = formatCallSheetHtml(visible);
  }

  return (
    <section className="space-y-6 bg-canvas px-4 py-6 text-ink sm:px-8 sm:py-9">
      <header>
        <h1 className="tracking-display text-2xl font-semibold sm:text-3xl">A-Roll / B-Roll Shot List &amp; Storyboarder</h1>
        <p className="mt-1.5 text-sm text-ink-muted">Pair dialogue with visuals and build a call sheet for shoot day.</p>
      </header>

      <dl aria-label="Shot list summary" className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-hairline bg-hairline sm:grid-cols-4">
        {[
          ["Planned runtime", `${runtimeSeconds.toLocaleString("en-US", { maximumFractionDigits: 2 })} s`],
          ["To shoot", counts["To Shoot"]],
          ["Shoot progress", `${shotPercent}%`],
          ["Edited", counts.Edited],
        ].map(([name, value]) => (
          <div key={name} className="min-w-0 bg-surface p-3.5 sm:p-4">
            <dt className="text-xs font-medium text-ink-muted">{name}</dt>
            <dd className="mt-2 break-words font-mono text-xl font-semibold text-sage">{value}</dd>
          </div>
        ))}
      </dl>

      <fieldset disabled={!draft} className="min-w-0 space-y-6">
        <legend className="sr-only">Shot list workspace</legend>
        <div className={`${panel} space-y-3`}>
          <label className={label}>
            <span className="text-sm font-semibold text-ink">Rough script</span>
            <textarea rows={4} value={script} placeholder="Here’s what you’ll learn today. [B-Roll: Overhead shot of the setup]"
              onChange={(event) => {
                const script = event.target.value;
                setDraft((current) => current && { ...current, script });
              }} className={`${field} w-full`} />
          </label>
          <p className="text-xs text-ink-muted">Use one spoken line per shot. Add a cue like [B-Roll: Close-up] or [Screen Rec: Open settings].</p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={primary} disabled={!script.trim()} onClick={() => addShots(parseShotScript(script))}>
              <Plus size={15} aria-hidden="true" /> Add shots from script
            </button>
            <span className="ml-1 text-xs text-ink-muted">Add a starter</span>
            {Object.entries(STARTER_SCRIPTS).map(([name, starter]) => (
              <button key={name} type="button" className={button} onClick={() => addShots(parseShotScript(starter))}>{name}</button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Shot list</h2>
            <button type="button" className={primary} onClick={() => addShots([createShot()])}>
              <Plus size={15} aria-hidden="true" /> Add shot
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <select aria-label="Filter by shot type" value={typeFilter} className={field}
              onChange={(event) => setTypeFilter(event.target.value as ShotType | "")}>
              <option value="">All shot types</option>
              {SHOT_TYPES.map((option) => <option key={option}>{option}</option>)}
            </select>
            <select aria-label="Filter by shot status" value={statusFilter} className={field}
              onChange={(event) => setStatusFilter(event.target.value as ShotStatus | "")}>
              <option value="">All statuses</option>
              {SHOT_STATUSES.map((option) => <option key={option}>{option}</option>)}
            </select>
            <span className="self-center text-xs text-ink-muted">{visible.length} of {total} shots shown</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={button} disabled={!visible.length} onClick={printCallSheet}>
              <Printer size={14} aria-hidden="true" /> Print call sheet
            </button>
            <button type="button" className={button} disabled={!visible.length} onClick={() => downloadCallSheet("md")}>
              <Download size={14} aria-hidden="true" /> Markdown
            </button>
            <button type="button" className={button} disabled={!visible.length} onClick={() => downloadCallSheet("csv")}>
              <Download size={14} aria-hidden="true" /> CSV
            </button>
            <span className="text-xs text-ink-muted">Exports include the shots shown.</span>
          </div>
          <div role="status" className="text-sm text-ink-muted">{storageError || notice}</div>
          {visible.length ? visible.map(({ shot, number }, index) => (
            <ShotEditor key={shot.id} shot={shot} number={number} onEdit={(changes) => editShot(shot.id, changes)}
              onMoveUp={index > 0 ? () => moveShot(shot.id, visible[index - 1].shot.id) : undefined}
              onMoveDown={index + 1 < visible.length ? () => moveShot(shot.id, visible[index + 1].shot.id) : undefined}
              onRemove={() => removeShot(shot.id, number)} />
          )) : (
            <p className={`${panel} text-sm text-ink-muted`}>
              {total ? "No shots match these filters." : "Add a shot, paste a script, or choose a starter to begin."}
            </p>
          )}
        </div>
      </fieldset>
      <iframe ref={printFrame} title="Printable call sheet" aria-hidden="true" tabIndex={-1}
        sandbox="allow-same-origin allow-modals" className="pointer-events-none fixed size-0 border-0" />
    </section>
  );
}

function ShotEditor({ shot, number, onEdit, onMoveUp, onMoveDown, onRemove }: {
  shot: Shot;
  number: number;
  onEdit: (changes: Partial<ShotDetails>) => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onRemove: () => void;
}) {
  const [preparing, setPreparing] = useState(false);
  const [imageError, setImageError] = useState("");

  async function attachReference(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    setPreparing(true);
    setImageError("");
    try {
      onEdit({ reference: await prepareReference(file) });
    } catch {
      setImageError("This image could not be opened. Try a JPEG, PNG, or WebP.");
    } finally {
      setPreparing(false);
    }
  }

  return (
    <fieldset className={`${panel} min-w-0 space-y-4`}>
      <legend className="sr-only">Shot {number}</legend>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-mono text-sm font-semibold">Shot {number}</h3>
        <div className="flex items-center gap-1">
          <select aria-label="Shot status" value={shot.status} className={`${field} mr-1`}
            onChange={(event) => onEdit({ status: event.target.value as ShotStatus })}>
            {SHOT_STATUSES.map((option) => <option key={option}>{option}</option>)}
          </select>
          <button type="button" aria-label={`Move shot ${number} up`} className={iconButton} disabled={!onMoveUp} onClick={onMoveUp}>
            <ArrowUp size={16} aria-hidden="true" />
          </button>
          <button type="button" aria-label={`Move shot ${number} down`} className={iconButton} disabled={!onMoveDown} onClick={onMoveDown}>
            <ArrowDown size={16} aria-hidden="true" />
          </button>
          <button type="button" aria-label={`Delete shot ${number}`} className={iconButton} onClick={onRemove}>
            <Trash2 size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={label}>A-Roll · Spoken line
          <textarea rows={3} value={shot.spokenLine} className={field} onChange={(event) => onEdit({ spokenLine: event.target.value })} />
        </label>
        <label className={label}>B-Roll · Visual description
          <textarea rows={3} value={shot.visual} className={field} onChange={(event) => onEdit({ visual: event.target.value })} />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <label className={label}>Shot type
          <select value={shot.shotType} className={field} onChange={(event) => onEdit({ shotType: event.target.value as ShotType })}>
            {SHOT_TYPES.map((option) => <option key={option}>{option}</option>)}
          </select>
        </label>
        <label className={label}>Duration (sec)
          <input type="number" min={0} step="any" value={shot.durationSeconds} className={field} onChange={(event) => {
            const durationSeconds = event.target.value === "" ? 0 : event.target.valueAsNumber;
            if (Number.isFinite(durationSeconds) && durationSeconds >= 0) onEdit({ durationSeconds });
          }} />
        </label>
        <label className={label}>Camera angle
          <input value={shot.cameraAngle} className={field} onChange={(event) => onEdit({ cameraAngle: event.target.value })} />
        </label>
        <label className={label}>Props
          <input value={shot.props} className={field} onChange={(event) => onEdit({ props: event.target.value })} />
        </label>
      </div>
      {shot.reference && (
        <figure className="space-y-1">
          <Image unoptimized src={shot.reference.src} alt={`Reference for shot ${number}`} width={640} height={640}
            className="h-auto max-h-36 w-auto max-w-full rounded-md object-contain" />
          <figcaption className="break-all text-xs text-ink-muted">{shot.reference.name}</figcaption>
        </figure>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <label className={`${label} max-w-full`}>Reference image (optional)
          <input type="file" accept="image/*" disabled={preparing} onChange={attachReference}
            className="min-w-0 max-w-full text-xs file:mr-2 file:rounded-md file:border-0 file:bg-butter file:px-3 file:py-2 file:font-semibold file:text-butter-ink" />
        </label>
        {shot.reference && (
          <button type="button" disabled={preparing} className={button} onClick={() => onEdit({ reference: undefined })}>Remove reference</button>
        )}
      </div>
      {(preparing || imageError) && <p role="status" className="text-xs text-ink-muted">{preparing ? "Preparing reference…" : imageError}</p>}
    </fieldset>
  );
}
