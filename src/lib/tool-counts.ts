import { TOOLS } from "@/data/tools";
import type { ToolId } from "@/types/workbench";

const STORAGE_KEY = "creatorbench:tool-counts";
const CHANGE_EVENT = "creatorbench:tool-counts-change";

export const ZERO_TOOL_COUNTS: Record<ToolId, number> = TOOLS.reduce(
  (acc, tool) => {
    acc[tool.id] = 0;
    return acc;
  },
  {} as Record<ToolId, number>
);

let cachedRaw: string | null = null;
let cachedSnapshot: Record<ToolId, number> = ZERO_TOOL_COUNTS;

export function getToolCountsServerSnapshot(): Record<ToolId, number> {
  return ZERO_TOOL_COUNTS;
}

export function getToolCountsSnapshot(): Record<ToolId, number> {
  if (typeof window === "undefined") return ZERO_TOOL_COUNTS;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedSnapshot;
    cachedRaw = raw;

    if (!raw) {
      cachedSnapshot = ZERO_TOOL_COUNTS;
      return cachedSnapshot;
    }

    const parsed = JSON.parse(raw) as Partial<Record<ToolId, unknown>>;
    const next = { ...ZERO_TOOL_COUNTS };
    for (const tool of TOOLS) {
      const val = parsed[tool.id];
      if (typeof val === "number" && Number.isFinite(val) && val >= 0) {
        next[tool.id] = Math.floor(val);
      }
    }
    cachedSnapshot = next;
    return cachedSnapshot;
  } catch {
    return ZERO_TOOL_COUNTS;
  }
}

export function subscribeToolCounts(onStoreChange: () => void): () => void {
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

export function incrementStoredToolCount(id: ToolId): void {
  if (typeof window === "undefined") return;
  const current = getToolCountsSnapshot();
  const updated: Record<ToolId, number> = {
    ...current,
    [id]: (current[id] ?? 0) + 1,
  };
  try {
    const serialized = JSON.stringify(updated);
    window.localStorage.setItem(STORAGE_KEY, serialized);
    cachedRaw = serialized;
    cachedSnapshot = updated;
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // ignore quota / private mode errors
  }
}
