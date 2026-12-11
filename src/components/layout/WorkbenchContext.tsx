"use client";

import { createContext, useContext } from "react";
import type { LocaleStrings } from "@/data/locales";
import type {
  AppSettings,
  IncomingPayload,
  LocaleCode,
  NavSection,
  ThemeMode,
  ToolId,
} from "@/types/workbench";

export interface WorkbenchContextValue {
  activeSection: NavSection | null;
  locale: LocaleCode;
  strings: LocaleStrings;
  theme: ThemeMode;
  settings: AppSettings;
  recentTools: ToolId[];
  favoriteTools: ToolId[];
  commandOpen: boolean;
  settingsOpen: boolean;
  openCommand: () => void;
  navigateToSection: (
    section: NavSection,
    payload?: IncomingPayload | null
  ) => void;
  getIncomingPayload: (toolId: ToolId) => IncomingPayload | null;
  handleToggleFavorite: (id: ToolId) => void;
  handleDropFiles: (files: File[]) => void;
  handleTryCreatorSample: (kind: "thread" | "palette") => void;
  incrementToolCount: (id: ToolId) => void;
  showToast: (message: string) => void;
}

const WorkbenchContext = createContext<WorkbenchContextValue | null>(null);

export const WorkbenchProvider = WorkbenchContext.Provider;

export function useWorkbench(): WorkbenchContextValue {
  const ctx = useContext(WorkbenchContext);
  if (!ctx) {
    throw new Error("useWorkbench must be used inside WorkbenchShell");
  }
  return ctx;
}
