"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { LOCALES } from "@/data/locales";
import { getToolById, TOOL_CATEGORIES, TOOLS } from "@/data/tools";
import { APP_NAME } from "@/lib/brand";
import {
  isStandaloneRoute,
  pathnameToSection,
  sectionToHref,
} from "@/lib/routes";
import { incrementStoredToolCount } from "@/lib/tool-counts";
import {
  getFavoritesServerSnapshot,
  getFavoritesSnapshot,
  subscribeFavorites,
  toggleFavoriteTool,
} from "@/lib/tool-favorites";
import {
  getRecentToolsServerSnapshot,
  getRecentToolsSnapshot,
  recordRecentTool,
  subscribeRecentTools,
} from "@/lib/tool-recents";
import type { UniversalDropKind } from "@/lib/universal-drop";
import type {
  AppSettings,
  IncomingPayload,
  LocaleCode,
  NavSection,
  ThemeMode,
  ToolDefinition,
  ToolId,
} from "@/types/workbench";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";
import { SettingsModal } from "@/components/layout/SettingsModal";
import { CommandPalette } from "@/components/command/CommandPalette";
import { UniversalDropPickerModal } from "@/components/home/UniversalDropPickerModal";
import {
  WorkbenchProvider,
  type WorkbenchContextValue,
} from "@/components/layout/WorkbenchContext";

const DEFAULT_SETTINGS: AppSettings = {
  autoDetectPaste: true,
  defaultImageQuality: 0.85,
  stripExifByDefault: true,
  compactDensity: false,
};

const ENV_LOCALE =
  (process.env.NEXT_PUBLIC_DEFAULT_LOCALE as LocaleCode) || "en";

const CATEGORY_ID_SET = new Set<string>(TOOL_CATEGORIES.map((c) => c.id));
const isValidTool = (id: string) => Boolean(getToolById(id));
const isValidCategory = (id: string) => CATEGORY_ID_SET.has(id);

export function WorkbenchShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const standalone = isStandaloneRoute(pathname ?? "/");

  const activeSection = useMemo<NavSection | null>(
    () => pathnameToSection(pathname ?? "/", isValidTool, isValidCategory),
    [pathname]
  );
  const resolvedSection: NavSection = activeSection ?? "overview";

  const [pendingPayload, setPendingPayload] = useState<{
    toolId: ToolId;
    payload: IncomingPayload;
  } | null>(null);
  const navigationRequest = useRef(0);

  const [locale, setLocale] = useState<LocaleCode>(
    LOCALES[ENV_LOCALE] ? ENV_LOCALE : "en"
  );
  const [theme, setTheme] = useState<ThemeMode>("dark");
  const [commandOpen, setCommandOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [pendingDropFiles, setPendingDropFiles] = useState<File[] | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const favoriteTools = useSyncExternalStore(
    subscribeFavorites,
    getFavoritesSnapshot,
    getFavoritesServerSnapshot
  );
  const recentTools = useSyncExternalStore(
    subscribeRecentTools,
    getRecentToolsSnapshot,
    getRecentToolsServerSnapshot
  );

  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2400);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  const activeTool = activeSection ? getToolById(activeSection) : undefined;

  // Record tool visit whenever a tool route becomes active (including direct links / back-forward).
  useEffect(() => {
    if (activeTool) {
      recordRecentTool(activeTool.id);
    }
  }, [activeTool]);

  const incrementToolCount = useCallback((id: ToolId) => {
    incrementStoredToolCount(id);
  }, []);

  const navigateToSection = useCallback(
    (section: NavSection, payload: IncomingPayload | null = null) => {
      navigationRequest.current += 1;
      if (payload && isValidTool(section)) {
        setPendingPayload({ toolId: section as ToolId, payload });
      } else {
        setPendingPayload(null);
      }

      const targetHref = sectionToHref(section);
      if (pathname !== targetHref) {
        router.push(targetHref);
      }
    },
    [pathname, router]
  );

  const getIncomingPayload = useCallback(
    (toolId: ToolId): IncomingPayload | null => {
      if (pendingPayload && pendingPayload.toolId === toolId) {
        return pendingPayload.payload;
      }
      return null;
    },
    [pendingPayload]
  );

  const handleDropFiles = useCallback((files: File[]) => {
    if (files.length === 0) return;
    navigationRequest.current += 1;
    setPendingDropFiles(files);
  }, []);

  const handleSelectDroppedTool = useCallback(
    async (tool: ToolDefinition, files: File[], kind: UniversalDropKind) => {
      const [file] = files;
      if (!file) return;

      const request = ++navigationRequest.current;
      setPendingDropFiles(null);
      // Bulk design checks the roster size before reading its File.
      const readsText = tool.id !== "bulk-design-studio" &&
        (kind === "text" || kind === "subtitle" || kind === "json");
      const text = readsText
        ? await file.text().catch(() => undefined)
        : undefined;
      if (request !== navigationRequest.current) return;
      navigateToSection(tool.id, {
        kind,
        files,
        file,
        text,
        source: "drop",
        timestamp: Date.now(),
      });
      showToast(
        readsText && text === undefined
          ? `Could not read ${file.name}`
          : `Loaded ${file.name} in ${tool.name}`
      );
    },
    [navigateToSection, showToast]
  );

  const handleTryCreatorSample = useCallback(
    (kind: "thread" | "palette") => {
      if (kind === "thread") {
        navigateToSection("thread-splitter", {
          kind: "text",
          text: "Shipping a creator tool in 2026 doesn't need a backend.\n\nEverything — Canvas framing, YouTube thumbnail cropping, palette extraction, and EXIF scrubbing — runs faster right inside the user's browser tab.\n\nZero hosting bill. Zero watermarks. Instant privacy.",
          source: "paste",
          timestamp: Date.now(),
        });
      } else {
        navigateToSection("palette-lab");
      }
    },
    [navigateToSection]
  );

  // Global keyboard shortcuts: ⌘K and ⌘1-6
  useEffect(() => {
    if (standalone) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((open) => !open);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) {
        const match = TOOLS.find((t) => t.shortcut && t.shortcut === e.key);
        if (match) {
          e.preventDefault();
          navigateToSection(match.id);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navigateToSection, standalone]);

  // Global ⌘V paste routing on the Overview screen
  useEffect(() => {
    if (standalone || !settings.autoDetectPaste) return;
    const onPaste = (e: ClipboardEvent) => {
      if (activeSection !== "overview" || commandOpen || settingsOpen) return;
      const targetEl = e.target as HTMLElement | null;
      if (
        targetEl &&
        (targetEl.tagName === "INPUT" || targetEl.tagName === "TEXTAREA")
      ) {
        return;
      }

      const items = e.clipboardData?.items;
      if (items) {
        for (const item of Array.from(items)) {
          if (item.type.startsWith("image/")) {
            const file = item.getAsFile();
            if (file) {
              e.preventDefault();
              handleDropFiles([file]);
              return;
            }
          }
        }
      }

      const text = e.clipboardData?.getData("text/plain");
      if (text && text.trim()) {
        e.preventDefault();
        navigateToSection("thread-splitter", {
          kind: "text",
          text,
          source: "paste",
          timestamp: Date.now(),
        });
        showToast("Pasted draft routed to Thread & Hook Splitter");
      }
    };

    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [
    activeSection,
    commandOpen,
    settingsOpen,
    settings.autoDetectPaste,
    handleDropFiles,
    navigateToSection,
    showToast,
    standalone,
  ]);

  const strings = LOCALES[locale];
  const isFavoriteActiveTool = activeTool
    ? favoriteTools.includes(activeTool.id)
    : false;

  const handleToggleFavorite = useCallback(
    (id: ToolId) => {
      const next = toggleFavoriteTool(id);
      const added = next.includes(id);
      const tool = getToolById(id);
      if (tool) {
        showToast(
          added
            ? `Pinned ${tool.name} to Favorites`
            : `Removed ${tool.name} from Favorites`
        );
      }
    },
    [showToast]
  );

  const openCommand = useCallback(() => setCommandOpen(true), []);

  const contextValue = useMemo<WorkbenchContextValue>(
    () => ({
      activeSection,
      locale,
      strings,
      theme,
      settings,
      recentTools,
      favoriteTools,
      commandOpen,
      settingsOpen,
      openCommand,
      navigateToSection,
      getIncomingPayload,
      handleToggleFavorite,
      handleDropFiles,
      handleTryCreatorSample,
      incrementToolCount,
      showToast,
    }),
    [
      activeSection,
      locale,
      strings,
      theme,
      settings,
      recentTools,
      favoriteTools,
      commandOpen,
      settingsOpen,
      openCommand,
      navigateToSection,
      getIncomingPayload,
      handleToggleFavorite,
      handleDropFiles,
      handleTryCreatorSample,
      incrementToolCount,
      showToast,
    ]
  );

  if (standalone) {
    return <>{children}</>;
  }

  return (
    <WorkbenchProvider value={contextValue}>
      <div className="flex min-h-screen w-full bg-canvas text-ink">
        <Sidebar
          appName={APP_NAME}
          activeSection={resolvedSection}
          onOpenCommand={openCommand}
          recentCount={recentTools.length}
          favoriteCount={favoriteTools.length}
          strings={strings}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
          desktopCollapsed={desktopSidebarCollapsed}
          onToggleDesktopCollapse={() => setDesktopSidebarCollapsed(true)}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar
            appName={APP_NAME}
            activeSection={resolvedSection}
            onOpenCommand={openCommand}
            locale={locale}
            onChangeLocale={setLocale}
            theme={theme}
            onToggleTheme={() =>
              setTheme((prev) => (prev === "dark" ? "light" : "dark"))
            }
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
            desktopSidebarCollapsed={desktopSidebarCollapsed}
            onExpandDesktopSidebar={() => setDesktopSidebarCollapsed(false)}
            isFavoriteActiveTool={isFavoriteActiveTool}
            onToggleFavoriteTool={handleToggleFavorite}
            strings={strings}
          />

          <main className="flex-1">{children}</main>
        </div>

        <CommandPalette
          open={commandOpen}
          onClose={() => setCommandOpen(false)}
          onSelectSection={navigateToSection}
          theme={theme}
          onToggleTheme={() =>
            setTheme((prev) => (prev === "dark" ? "light" : "dark"))
          }
        />

        <SettingsModal
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          settings={settings}
          onUpdate={setSettings}
        />

        {pendingDropFiles && (
          <UniversalDropPickerModal
            files={pendingDropFiles}
            onSelectTool={handleSelectDroppedTool}
            onReplaceFiles={handleDropFiles}
            onClose={() => setPendingDropFiles(null)}
          />
        )}

        {toast && (
          <div className="fixed right-5 bottom-5 z-50 flex items-center gap-2 rounded-[5px] border border-hairline-strong bg-surface px-3.5 py-2 text-[12px] text-ink">
            <span className="h-1.5 w-1.5 rounded-full bg-sage" />
            <span>{toast}</span>
          </div>
        )}
      </div>
    </WorkbenchProvider>
  );
}
