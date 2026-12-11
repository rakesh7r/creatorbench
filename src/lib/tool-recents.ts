import type { ToolId } from "@/types/workbench";

const STORAGE_KEY = "creatorbench:recent-tools";
const CHANGE_EVENT = "creatorbench:recent-tools-change";
const MAX_RECENT_TOOLS = 8;

const EMPTY_RECENTS: ToolId[] = [];

let cachedRaw: string | null = null;
let cachedSnapshot: ToolId[] = EMPTY_RECENTS;

export function getRecentToolsServerSnapshot(): ToolId[] {
  return EMPTY_RECENTS;
}

export function getRecentToolsSnapshot(): ToolId[] {
  if (typeof window === "undefined") return EMPTY_RECENTS;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedSnapshot;
    cachedRaw = raw;

    if (!raw) {
      cachedSnapshot = EMPTY_RECENTS;
      return cachedSnapshot;
    }

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      cachedSnapshot = EMPTY_RECENTS;
      return cachedSnapshot;
    }

    const deduped: ToolId[] = [];
    for (const item of parsed) {
      if (typeof item === "string" && !deduped.includes(item as ToolId)) {
        deduped.push(item as ToolId);
        if (deduped.length >= MAX_RECENT_TOOLS) break;
      }
    }

    cachedSnapshot = deduped.length > 0 ? deduped : EMPTY_RECENTS;
    return cachedSnapshot;
  } catch {
    return EMPTY_RECENTS;
  }
}

export function subscribeRecentTools(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};

  const handleStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY || e.key === null) {
      onStoreChange();
    }
  };
  const handleCustom = () => onStoreChange();

  window.addEventListener("storage", handleStorage);
  window.addEventListener(CHANGE_EVENT, handleCustom);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(CHANGE_EVENT, handleCustom);
  };
}

export function recordRecentTool(id: ToolId): ToolId[] {
  const current = getRecentToolsSnapshot();
  if (current[0] === id) return current;

  const next = [id, ...current.filter((item) => item !== id)].slice(
    0,
    MAX_RECENT_TOOLS
  );

  if (typeof window === "undefined") return next;

  try {
    const serialized = JSON.stringify(next);
    window.localStorage.setItem(STORAGE_KEY, serialized);
    cachedRaw = serialized;
    cachedSnapshot = next;
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Ignore storage quota / private mode failures
  }
  return next;
}
