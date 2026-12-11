import { TOOL_CATEGORIES } from "@/data/tools";
import type { ToolCategoryId } from "@/types/workbench";

const STORAGE_KEY = "creatorbench:sidebar-expanded-categories";
const CHANGE_EVENT = "creatorbench:sidebar-categories-change";

export type ExpandedCategoriesMap = Record<ToolCategoryId, boolean>;

function buildDefaultExpanded(): ExpandedCategoriesMap {
  return TOOL_CATEGORIES.reduce((acc, category, index) => {
    acc[category.id] = index === 0;
    return acc;
  }, {} as ExpandedCategoriesMap);
}

export const DEFAULT_EXPANDED_CATEGORIES: ExpandedCategoriesMap =
  buildDefaultExpanded();

let cachedRaw: string | null = null;
let cachedSnapshot: ExpandedCategoriesMap = DEFAULT_EXPANDED_CATEGORIES;

export function getExpandedCategoriesServerSnapshot(): ExpandedCategoriesMap {
  return DEFAULT_EXPANDED_CATEGORIES;
}

export function getExpandedCategoriesSnapshot(): ExpandedCategoriesMap {
  if (typeof window === "undefined") return DEFAULT_EXPANDED_CATEGORIES;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedSnapshot;
    cachedRaw = raw;

    if (!raw) {
      cachedSnapshot = DEFAULT_EXPANDED_CATEGORIES;
      return cachedSnapshot;
    }

    const parsed = JSON.parse(raw) as Partial<Record<ToolCategoryId, unknown>>;
    const next = { ...DEFAULT_EXPANDED_CATEGORIES };
    for (const category of TOOL_CATEGORIES) {
      const value = parsed[category.id];
      if (typeof value === "boolean") {
        next[category.id] = value;
      }
    }
    cachedSnapshot = next;
    return cachedSnapshot;
  } catch {
    return DEFAULT_EXPANDED_CATEGORIES;
  }
}

export function subscribeExpandedCategories(
  onStoreChange: () => void
): () => void {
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

function writeExpandedCategories(next: ExpandedCategoriesMap): void {
  if (typeof window === "undefined") return;

  try {
    const serialized = JSON.stringify(next);
    window.localStorage.setItem(STORAGE_KEY, serialized);
    cachedRaw = serialized;
    cachedSnapshot = next;
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function toggleSidebarCategory(categoryId: ToolCategoryId): void {
  const current = getExpandedCategoriesSnapshot();
  writeExpandedCategories({
    ...current,
    [categoryId]: !current[categoryId],
  });
}

export function expandSidebarCategory(categoryId: ToolCategoryId): void {
  const current = getExpandedCategoriesSnapshot();
  if (current[categoryId]) return;
  writeExpandedCategories({
    ...current,
    [categoryId]: true,
  });
}
