import type { ToolId } from "@/types/workbench";

const STORAGE_KEY = "creatorbench:favorite-tools";
const CHANGE_EVENT = "creatorbench:favorite-tools-change";

const EMPTY_FAVORITES: ToolId[] = [];

let cachedRaw: string | null = null;
let cachedSnapshot: ToolId[] = EMPTY_FAVORITES;

export function getFavoritesServerSnapshot(): ToolId[] {
  return EMPTY_FAVORITES;
}

export function getFavoritesSnapshot(): ToolId[] {
  if (typeof window === "undefined") return EMPTY_FAVORITES;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedSnapshot;
    cachedRaw = raw;

    if (!raw) {
      cachedSnapshot = EMPTY_FAVORITES;
      return cachedSnapshot;
    }

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      cachedSnapshot = EMPTY_FAVORITES;
      return cachedSnapshot;
    }

    const deduped: ToolId[] = [];
    for (const item of parsed) {
      if (typeof item === "string" && !deduped.includes(item as ToolId)) {
        deduped.push(item as ToolId);
      }
    }

    cachedSnapshot = deduped.length > 0 ? deduped : EMPTY_FAVORITES;
    return cachedSnapshot;
  } catch {
    return EMPTY_FAVORITES;
  }
}

export function subscribeFavorites(onStoreChange: () => void): () => void {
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

function writeFavorites(next: ToolId[]): ToolId[] {
  const normalized = next.length > 0 ? next : EMPTY_FAVORITES;
  if (typeof window === "undefined") return normalized;

  try {
    const serialized = JSON.stringify(normalized);
    window.localStorage.setItem(STORAGE_KEY, serialized);
    cachedRaw = serialized;
    cachedSnapshot = normalized;
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Ignore storage quota / private mode failures
  }
  return normalized;
}

export function toggleFavoriteTool(id: ToolId): ToolId[] {
  const current = getFavoritesSnapshot();
  const exists = current.includes(id);
  const next = exists ? current.filter((item) => item !== id) : [id, ...current];
  return writeFavorites(next);
}

export function isFavoriteTool(id: ToolId, list?: ToolId[]): boolean {
  const source = list ?? getFavoritesSnapshot();
  return source.includes(id);
}

export function clearFavoriteTools(): ToolId[] {
  return writeFavorites([]);
}
