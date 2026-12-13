export const X_UNLOCKS_STORAGE_KEY = "creatorbench:x-post-unlocks:v1";
const CHANGE_EVENT = "creatorbench:x-post-unlocks-change";

export interface SavedXUnlocks {
  lastStatusId: string | null;
  lastUrl: string | null;
  unlockedIds: string[];
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const EMPTY_X_UNLOCKS: SavedXUnlocks = {
  lastStatusId: null,
  lastUrl: null,
  unlockedIds: [],
};

let cachedRaw: string | null = null;
let cachedSnapshot: SavedXUnlocks = EMPTY_X_UNLOCKS;

function parseSavedUnlocks(raw: string | null): SavedXUnlocks {
  if (!raw) return EMPTY_X_UNLOCKS;

  try {
    const parsed = JSON.parse(raw) as Partial<SavedXUnlocks> | null;
    if (!parsed || typeof parsed !== "object") return EMPTY_X_UNLOCKS;

    const unlockedIds: string[] = [];
    if (Array.isArray(parsed.unlockedIds)) {
      for (const item of parsed.unlockedIds) {
        if (typeof item === "string" && item.trim() && !unlockedIds.includes(item.trim())) {
          unlockedIds.push(item.trim());
        }
      }
    }

    const lastStatusId =
      typeof parsed.lastStatusId === "string" && parsed.lastStatusId.trim()
        ? parsed.lastStatusId.trim()
        : (unlockedIds[0] ?? null);

    if (lastStatusId && !unlockedIds.includes(lastStatusId)) {
      unlockedIds.unshift(lastStatusId);
    }

    const lastUrl =
      typeof parsed.lastUrl === "string" && parsed.lastUrl.trim()
        ? parsed.lastUrl.trim()
        : null;

    if (!lastStatusId && unlockedIds.length === 0) {
      return EMPTY_X_UNLOCKS;
    }

    return {
      lastStatusId,
      lastUrl,
      unlockedIds,
    };
  } catch {
    return EMPTY_X_UNLOCKS;
  }
}

export function getXUnlocksServerSnapshot(): SavedXUnlocks {
  return EMPTY_X_UNLOCKS;
}

export function readSavedXUnlocks(storage?: StorageLike): SavedXUnlocks {
  const target =
    storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!target) return EMPTY_X_UNLOCKS;

  try {
    const raw = target.getItem(X_UNLOCKS_STORAGE_KEY);
    if (!storage) {
      if (raw === cachedRaw) return cachedSnapshot;
      cachedRaw = raw;
      cachedSnapshot = parseSavedUnlocks(raw);
      return cachedSnapshot;
    }
    return parseSavedUnlocks(raw);
  } catch {
    return EMPTY_X_UNLOCKS;
  }
}

export function saveXUnlock(
  statusId: string,
  canonicalUrl: string,
  storage?: StorageLike
): SavedXUnlocks {
  const cleanId = statusId.trim();
  const cleanUrl = canonicalUrl.trim();
  const current = readSavedXUnlocks(storage);

  const unlockedIds = [
    cleanId,
    ...current.unlockedIds.filter((id) => id !== cleanId),
  ];

  const next: SavedXUnlocks = {
    lastStatusId: cleanId,
    lastUrl: cleanUrl,
    unlockedIds,
  };

  const target =
    storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!target) return next;

  try {
    const serialized = JSON.stringify(next);
    target.setItem(X_UNLOCKS_STORAGE_KEY, serialized);
    if (!storage) {
      cachedRaw = serialized;
      cachedSnapshot = next;
      window.dispatchEvent(new Event(CHANGE_EVENT));
    }
  } catch {
    // Ignore storage quota or private mode failures
  }

  return next;
}

export function clearSavedXUnlocks(storage?: StorageLike): SavedXUnlocks {
  const target =
    storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!target) return EMPTY_X_UNLOCKS;

  try {
    target.removeItem(X_UNLOCKS_STORAGE_KEY);
    if (!storage) {
      cachedRaw = null;
      cachedSnapshot = EMPTY_X_UNLOCKS;
      window.dispatchEvent(new Event(CHANGE_EVENT));
    }
  } catch {
    // Ignore storage failures
  }

  return EMPTY_X_UNLOCKS;
}

export function subscribeXUnlocks(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};

  const handleStorage = (e: StorageEvent) => {
    if (e.key === X_UNLOCKS_STORAGE_KEY || e.key === null) {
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
