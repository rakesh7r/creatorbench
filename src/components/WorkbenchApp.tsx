"use client";

import { useCallback, useEffect, useState } from "react";
import { LOCALES } from "@/data/locales";
import { TOOLS } from "@/data/tools";
import { detectToolForText } from "@/lib/dev-tools";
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
import { ImageToolView } from "@/components/tools/ImageToolView";
import { JsonToolView } from "@/components/tools/JsonToolView";
import { JwtToolView } from "@/components/tools/JwtToolView";
import { PasswordToolView } from "@/components/tools/PasswordToolView";
import { DiffToolView } from "@/components/tools/DiffToolView";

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

const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "LocalKit";
const ENV_LOCALE = (process.env.NEXT_PUBLIC_DEFAULT_LOCALE as LocaleCode) || "en";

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

  // Apply theme attribute to document root
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  const recordToolOpen = useCallback((id: ToolId) => {
    setRecentTools((prev) => [id, ...prev.filter((item) => item !== id)].slice(0, 8));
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
        const target: ToolId = settings.stripExifByDefault
          ? "image-compress"
          : "image-compress";
        setIncomingPayload({
          kind: "image",
          file,
          source: "drop",
          timestamp: Date.now(),
        });
        handleSelectSection(target);
        showToast(`Loaded ${file.name} locally in Image Optimizer`);
        return;
      }

      file.text().then((text) => {
        const target = detectToolForText(text);
        setIncomingPayload({
          kind: "text",
          text,
          source: "drop",
          timestamp: Date.now(),
        });
        handleSelectSection(target);
        showToast(`Loaded ${file.name} locally`);
      });
    },
    [handleSelectSection, settings.stripExifByDefault, showToast]
  );

  const handlePasteSample = useCallback(
    (kind: "json" | "jwt") => {
      if (kind === "json") {
        setIncomingPayload({
          kind: "text",
          text: '{"service":"localkit","offline":true,"latencyMs":0,"encryption":"AES-GCM","modules":["canvas","webcrypto","diff"]}',
          source: "paste",
          timestamp: Date.now(),
        });
        handleSelectSection("json-format");
      } else {
        setIncomingPayload({
          kind: "text",
          text: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJsb2NhbF8wMSIsIm5hbWUiOiJTd2lzcyBXb3JrYmVuY2giLCJwbGFuIjoib3Blbi1zb3VyY2UiLCJleHAiOjE5MDAwMDAwMDB9.offline-signature",
          source: "paste",
          timestamp: Date.now(),
        });
        handleSelectSection("jwt-decode");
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
        const toolId = detectToolForText(text);
        setIncomingPayload({
          kind: "text",
          text,
          source: "paste",
          timestamp: Date.now(),
        });
        handleSelectSection(toolId);
        showToast("Detected clipboard content — opened locally");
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
              onPasteSample={handlePasteSample}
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

          {activeSection === "image-compress" && (
            <ImageToolView
              mode="compress"
              defaultQuality={settings.defaultImageQuality}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("image-compress")}
            />
          )}

          {activeSection === "exif-strip" && (
            <ImageToolView
              mode="exif"
              defaultQuality={settings.defaultImageQuality}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("exif-strip")}
            />
          )}

          {activeSection === "json-format" && (
            <JsonToolView
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("json-format")}
            />
          )}

          {activeSection === "jwt-decode" && (
            <JwtToolView
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("jwt-decode")}
            />
          )}

          {activeSection === "password-gen" && (
            <PasswordToolView
              onRunComplete={() => incrementToolCount("password-gen")}
            />
          )}

          {activeSection === "text-diff" && (
            <DiffToolView incomingPayload={incomingPayload} />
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

      {/* Flat micro-interaction toast */}
      {toast && (
        <div className="fixed right-5 bottom-5 z-50 flex items-center gap-2 rounded-[8px] border border-hairline-strong bg-surface px-3.5 py-2 text-[12px] text-ink">
          <span className="h-1.5 w-1.5 rounded-full bg-sage" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
