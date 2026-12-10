"use client";

import { useCallback, useEffect, useState } from "react";
import { LOCALES } from "@/data/locales";
import { TOOLS } from "@/data/tools";
import type {
  AppSettings,
  IncomingPayload,
  LocaleCode,
  NavSection,
  ThemeMode,
  ToolId,
} from "@/types/workbench";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";
import { CommandPalette } from "@/components/command/CommandPalette";
import { SettingsModal } from "@/components/layout/SettingsModal";
import { HomeWorkspace } from "@/components/home/HomeWorkspace";
import { RecentView, ShortcutsView } from "@/components/home/SecondaryViews";
import { BeautifierToolView } from "@/components/tools/BeautifierToolView";
import { SocialResizeToolView } from "@/components/tools/SocialResizeToolView";
import { ImageToolView } from "@/components/tools/ImageToolView";
import { PaletteToolView } from "@/components/tools/PaletteToolView";
import { ThreadToolView } from "@/components/tools/ThreadToolView";
import { WatermarkToolView } from "@/components/tools/WatermarkToolView";

const DEFAULT_COUNTS: Record<ToolId, number> = TOOLS.reduce(
  (acc, t) => {
    acc[t.id] = t.runsCount;
    return acc;
  },
  {} as Record<ToolId, number>
);

const DEFAULT_SETTINGS: AppSettings = {
  autoDetectPaste: true,
  defaultImageQuality: 0.85,
  stripExifByDefault: true,
  compactDensity: false,
};

const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "CreatorKit";
const ENV_LOCALE =
  (process.env.NEXT_PUBLIC_DEFAULT_LOCALE as LocaleCode) || "en";

export function WorkbenchApp() {
  const [activeSection, setActiveSection] = useState<NavSection>("overview");
  const [locale, setLocale] = useState<LocaleCode>(
    LOCALES[ENV_LOCALE] ? ENV_LOCALE : "en"
  );
  const [theme, setTheme] = useState<ThemeMode>("dark");
  const [commandOpen, setCommandOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [toolCounts, setToolCounts] =
    useState<Record<ToolId, number>>(DEFAULT_COUNTS);
  const [recentTools, setRecentTools] = useState<ToolId[]>([]);
  const [incomingPayload, setIncomingPayload] =
    useState<IncomingPayload | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2400);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  const recordToolOpen = useCallback((id: ToolId) => {
    setRecentTools((prev) =>
      [id, ...prev.filter((item) => item !== id)].slice(0, 8)
    );
  }, []);

  const incrementToolCount = useCallback((id: ToolId) => {
    setToolCounts((prev) => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }));
  }, []);

  const handleSelectSection = useCallback(
    (section: NavSection) => {
      setActiveSection(section);
      if (TOOLS.some((t) => t.id === section)) {
        recordToolOpen(section as ToolId);
      }
    },
    [recordToolOpen]
  );

  const handleDropFile = useCallback(
    (file: File) => {
      if (file.type.startsWith("image/")) {
        setIncomingPayload({
          kind: "image",
          file,
          source: "drop",
          timestamp: Date.now(),
        });
        handleSelectSection("beautifier");
        showToast(`Loaded ${file.name} locally in Screenshot Beautifier`);
        return;
      }

      file.text().then((text) => {
        setIncomingPayload({
          kind: "text",
          text,
          source: "drop",
          timestamp: Date.now(),
        });
        handleSelectSection("thread-splitter");
        showToast(`Loaded ${file.name} into Thread & Hook Splitter`);
      });
    },
    [handleSelectSection, showToast]
  );

  const handleTryCreatorSample = useCallback(
    (kind: "thread" | "palette") => {
      if (kind === "thread") {
        setIncomingPayload({
          kind: "text",
          text: "Shipping a creator tool in 2026 doesn't need a backend.\n\nEverything — Canvas framing, YouTube thumbnail cropping, palette extraction, and EXIF scrubbing — runs faster right inside the user's browser tab.\n\nZero hosting bill. Zero watermarks. Instant privacy.",
          source: "paste",
          timestamp: Date.now(),
        });
        handleSelectSection("thread-splitter");
      } else {
        handleSelectSection("palette-lab");
      }
    },
    [handleSelectSection]
  );

  // Global keyboard shortcuts: ⌘K and ⌘1-6
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((open) => !open);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) {
        const match = TOOLS.find((t) => t.shortcut === e.key);
        if (match) {
          e.preventDefault();
          handleSelectSection(match.id);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleSelectSection]);

  // Global ⌘V paste routing on the Overview screen
  useEffect(() => {
    if (!settings.autoDetectPaste) return;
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
              handleDropFile(file);
              return;
            }
          }
        }
      }

      const text = e.clipboardData?.getData("text/plain");
      if (text && text.trim()) {
        e.preventDefault();
        setIncomingPayload({
          kind: "text",
          text,
          source: "paste",
          timestamp: Date.now(),
        });
        handleSelectSection("thread-splitter");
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
    handleDropFile,
    handleSelectSection,
    showToast,
  ]);

  const strings = LOCALES[locale];

  return (
    <div className="flex min-h-screen w-full bg-canvas text-ink">
      <Sidebar
        appName={APP_NAME}
        activeSection={activeSection}
        onSelect={handleSelectSection}
        onOpenCommand={() => setCommandOpen(true)}
        onQuickDrop={() => handleSelectSection("overview")}
        toolCounts={toolCounts}
        recentCount={recentTools.length}
        strings={strings}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          appName={APP_NAME}
          activeSection={activeSection}
          onNavigateHome={() => handleSelectSection("overview")}
          onOpenCommand={() => setCommandOpen(true)}
          locale={locale}
          onChangeLocale={setLocale}
          theme={theme}
          onToggleTheme={() =>
            setTheme((prev) => (prev === "dark" ? "light" : "dark"))
          }
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
          strings={strings}
        />

        <main className="flex-1">
          {activeSection === "overview" && (
            <HomeWorkspace
              strings={strings}
              onSelectTool={(id) => handleSelectSection(id)}
              onOpenCommand={() => setCommandOpen(true)}
              onDropFile={handleDropFile}
              onTryCreatorSample={handleTryCreatorSample}
            />
          )}

          {activeSection === "recent" && (
            <RecentView
              recentIds={recentTools}
              onSelectTool={(id) => handleSelectSection(id)}
            />
          )}

          {activeSection === "shortcuts" && (
            <ShortcutsView onSelectTool={(id) => handleSelectSection(id)} />
          )}

          {activeSection === "beautifier" && (
            <BeautifierToolView
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("beautifier")}
            />
          )}

          {activeSection === "social-resize" && (
            <SocialResizeToolView
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("social-resize")}
            />
          )}

          {activeSection === "image-compress" && (
            <ImageToolView
              mode="compress"
              defaultQuality={settings.defaultImageQuality}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("image-compress")}
            />
          )}

          {activeSection === "palette-lab" && (
            <PaletteToolView
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("palette-lab")}
            />
          )}

          {activeSection === "thread-splitter" && (
            <ThreadToolView
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("thread-splitter")}
            />
          )}

          {activeSection === "watermark-guard" && (
            <WatermarkToolView
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("watermark-guard")}
            />
          )}
        </main>
      </div>

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        onSelectSection={handleSelectSection}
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

      {toast && (
        <div className="fixed right-5 bottom-5 z-50 flex items-center gap-2 rounded-[5px] border border-hairline-strong bg-surface px-3.5 py-2 text-[12px] text-ink">
          <span className="h-1.5 w-1.5 rounded-full bg-sage" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
