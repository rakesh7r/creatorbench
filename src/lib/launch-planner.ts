import { useSyncExternalStore } from "react";

export const STAGES = ["Idea", "Scripting", "Filming / Design", "Editing", "Published"] as const;

const CHECKLISTS = {
  YouTube: ["Hook scripted", "Thumbnail A/B tested", "Chapters added", "Sponsor read verified", "Pinned comment ready"],
  Newsletter: ["Subject line written", "Links checked", "Test email reviewed", "Send list verified"],
  "X / Thread": ["Opening post ready", "Thread order checked", "Links and media verified", "Final CTA ready"],
  "Reels / Shorts": ["Hook reviewed", "Captions checked", "Cover selected", "Safe zones checked"],
  Podcast: ["Audio reviewed", "Show notes ready", "Episode artwork ready", "Sponsor read verified"],
  LinkedIn: ["Opening line reviewed", "Visual and alt text ready", "Mentions verified", "Final CTA ready"],
};

export type Stage = (typeof STAGES)[number];
export type Platform = keyof typeof CHECKLISTS;
export const PLATFORMS = Object.keys(CHECKLISTS) as Platform[];

export interface ChecklistTask {
  label: string;
  done: boolean;
}

export interface ContentPiece {
  id: string;
  title: string;
  platform: Platform;
  stage: Stage;
  publishDate: string;
  sponsorCents: number | null;
  checklist: ChecklistTask[];
}

export function seedChecklist(platform: Platform): ChecklistTask[] {
  return CHECKLISTS[platform].map((label) => ({ label, done: false }));
}

const STORAGE_KEY = "creatorbench:launch-planner";
const CHANGE_EVENT = "creatorbench:launch-planner-change";
const EMPTY: readonly ContentPiece[] = [];
let cachedRaw: string | null = null;
let cachedSnapshot = EMPTY;

function getServerSnapshot() {
  return EMPTY;
}

function getSnapshot() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cachedSnapshot = EMPTY;
      if (raw !== null) cachedSnapshot = parsePlannerBackup(raw);
    }
    return cachedSnapshot;
  } catch {
    return cachedSnapshot;
  }
}

function subscribe(onChange: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === STORAGE_KEY || event.key === null) onChange();
  }

  window.addEventListener("storage", onStorage);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

export function useLaunchPlanner() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

function updatePieces(update: (current: readonly ContentPiece[]) => readonly ContentPiece[]) {
  const current = getSnapshot();
  const next = update(current);
  if (next === current) return;
  const raw = formatPlannerBackup(next);
  try {
    window.localStorage.setItem(STORAGE_KEY, raw);
  } catch {
    throw new Error("Could not save to browser storage. Check available space or browser settings.");
  }
  cachedRaw = raw;
  cachedSnapshot = next;
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function savePiece(piece: ContentPiece, isNew: boolean) {
  updatePieces((current) => {
    if (isNew) return [...current, piece];
    if (!current.some(({ id }) => id === piece.id)) {
      throw new Error("This piece was removed from the planner.");
    }
    return current.map((item) => item.id === piece.id ? piece : item);
  });
}

export function movePiece(id: string, stage: Stage) {
  updatePieces((current) => current.map((piece) => piece.id === id ? { ...piece, stage } : piece));
}

export function removePiece(id: string) {
  updatePieces((current) => current.filter((piece) => piece.id !== id));
}

export function importPieces(pieces: readonly ContentPiece[]) {
  let added = 0;
  updatePieces((current) => {
    const existingIds = new Set(current.map(({ id }) => id));
    const incoming = pieces.filter(({ id }) => !existingIds.has(id));
    added = incoming.length;
    return added ? [...current, ...incoming] : current;
  });
  return added;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isDateKey(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function parsePlannerBackup(raw: string): ContentPiece[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("The file does not contain valid JSON.");
  }
  if (!isRecord(parsed) || parsed.version !== 1 || !Array.isArray(parsed.pieces)) {
    throw new Error("Choose a version 1 Launch Planner JSON backup.");
  }

  const ids = new Set<string>();
  return parsed.pieces.map((value: unknown, index: number) => {
    const invalid = () => new Error(`Invalid or duplicate content piece at position ${index + 1}.`);
    if (!isRecord(value)) throw invalid();
    const { id, title, platform, stage, publishDate, sponsorCents, checklist } = value;
    if (
      typeof id !== "string" || !id.trim() || ids.has(id) ||
      typeof title !== "string" || !title.trim() ||
      !PLATFORMS.some((option) => option === platform) ||
      !STAGES.some((option) => option === stage) ||
      typeof publishDate !== "string" || (publishDate !== "" && !isDateKey(publishDate)) ||
      (sponsorCents !== null &&
        (typeof sponsorCents !== "number" || !Number.isSafeInteger(sponsorCents) || sponsorCents < 0)) ||
      !Array.isArray(checklist)
    ) throw invalid();

    const tasks = checklist.map((task: unknown) => {
      if (!isRecord(task) || typeof task.label !== "string" || !task.label.trim() ||
        typeof task.done !== "boolean") throw invalid();
      return { label: task.label, done: task.done };
    });
    ids.add(id);
    return { id, title, platform: platform as Platform, stage: stage as Stage, publishDate, sponsorCents, checklist: tasks };
  });
}

export function formatPlannerBackup(pieces: readonly ContentPiece[]) {
  return JSON.stringify({ version: 1, pieces }, null, 2) + "\n";
}

function csvCell(value: string) {
  const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/u.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function sponsorAmount(cents: number | bigint, grouped = false) {
  const value = BigInt(cents);
  const dollars = value / BigInt(100);
  const remainder = String(value % BigInt(100)).padStart(2, "0");
  return `${grouped ? dollars.toLocaleString("en-US") : dollars}.${remainder}`;
}

export function parseSponsorAmount(value: string) {
  const amount = value.trim();
  if (!amount) return null;
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(amount)) {
    throw new Error("Enter a non-negative sponsor amount with up to two decimal places.");
  }
  const [dollars, cents = ""] = amount.split(".");
  const total = Number(`${dollars}${cents.padEnd(2, "0")}`);
  if (!Number.isSafeInteger(total)) throw new Error("Enter a smaller sponsor amount.");
  return total;
}

export function formatPlannerCsv(pieces: readonly ContentPiece[]) {
  const rows = pieces.map((piece) => [
    piece.title,
    piece.platform,
    piece.stage,
    piece.publishDate,
    piece.sponsorCents === null ? "" : sponsorAmount(piece.sponsorCents),
    piece.checklist.map(({ label, done }) => `[${done ? "x" : " "}] ${label}`).join("\n"),
  ].map(csvCell).join(","));
  return ["Title,Platform,Stage,Target publish date,Sponsor deal (USD),Launch checklist", ...rows, ""].join("\r\n");
}

export function localDateKey(date: Date) {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function calendarDays(month: Date) {
  const first = new Date(month);
  first.setDate(1);
  const last = new Date(first);
  last.setMonth(last.getMonth() + 1, 0);
  const leading = (first.getDay() + 6) % 7;
  const cells = Math.ceil((leading + last.getDate()) / 7) * 7;
  return Array.from({ length: cells }, (_, index) => {
    const day = new Date(first);
    day.setDate(1 - leading + index);
    return day;
  });
}

export function getPlannerMetrics(pieces: readonly ContentPiece[], currentMonth: string) {
  let inProduction = 0;
  let scheduled = 0;
  let published = 0;
  let sponsorCents = BigInt(0);

  for (const piece of pieces) {
    if (piece.stage === "Published") {
      published++;
    } else {
      if (piece.stage !== "Idea") inProduction++;
      if (piece.publishDate.slice(0, 7) === currentMonth) scheduled++;
    }
    sponsorCents += BigInt(piece.sponsorCents ?? 0);
  }
  return { inProduction, scheduled, published, sponsorCents };
}
