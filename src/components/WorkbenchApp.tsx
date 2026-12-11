"use client";

import { lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { LOCALES } from "@/data/locales";
import { getToolById, TOOLS } from "@/data/tools";
import { incrementStoredToolCount } from "@/lib/tool-counts";
import {
  getFavoritesServerSnapshot,
  getFavoritesSnapshot,
  subscribeFavorites,
  toggleFavoriteTool,
} from "@/lib/tool-favorites";
import {
  parseCategorySection,
  toCategorySection,
  type AppSettings,
  type IncomingPayload,
  type LocaleCode,
  type NavSection,
  type ThemeMode,
  type ToolDefinition,
  type ToolId,
} from "@/types/workbench";
import type { UniversalDropKind } from "@/lib/universal-drop";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";
import { ToolStatusBar } from "@/components/layout/ToolStatusBar";
import { CommandPalette } from "@/components/command/CommandPalette";
import { SettingsModal } from "@/components/layout/SettingsModal";
import { HomeWorkspace } from "@/components/home/HomeWorkspace";
import { CategoryHubView } from "@/components/home/CategoryHubView";
import { UniversalDropPickerModal } from "@/components/home/UniversalDropPickerModal";
import {
  FavoritesView,
  RecentView,
  ShortcutsView,
} from "@/components/home/SecondaryViews";
import { BeautifierToolView } from "@/components/tools/BeautifierToolView";
import { SocialResizeToolView } from "@/components/tools/SocialResizeToolView";
import { ImageToolView } from "@/components/tools/ImageToolView";
import { BatchImageToolView } from "@/components/tools/BatchImageToolView";
import { PaletteToolView } from "@/components/tools/PaletteToolView";
import { TypeStudioToolView } from "@/components/tools/TypeStudioToolView";
import { ThreadToolView } from "@/components/tools/ThreadToolView";
import { WatermarkToolView } from "@/components/tools/WatermarkToolView";
import { CarouselToolView } from "@/components/tools/CarouselToolView";
import { TeleprompterToolView } from "@/components/tools/TeleprompterToolView";
import { ThumbnailStudioToolView } from "@/components/tools/ThumbnailStudioToolView";
import { YtChannelBannerStudioToolView } from "@/components/tools/YtChannelBannerStudioToolView";
import { YtEndscreenTemplateToolView } from "@/components/tools/YtEndscreenTemplateToolView";
import { YtDescriptionBuilderToolView } from "@/components/tools/YtDescriptionBuilderToolView";
import { YtShortsExtractorToolView } from "@/components/tools/YtShortsExtractorToolView";
import { YtRetentionScriptAuditorToolView } from "@/components/tools/YtRetentionScriptAuditorToolView";
import { YtPackagingMatrixToolView } from "@/components/tools/YtPackagingMatrixToolView";
import { YtTitleHookFormulasToolView } from "@/components/tools/YtTitleHookFormulasToolView";
import { YtSubscribeWatermarkToolView } from "@/components/tools/YtSubscribeWatermarkToolView";
import { YtPlaylistCoverFactoryToolView } from "@/components/tools/YtPlaylistCoverFactoryToolView";
import { YtPodcastCoverKitToolView } from "@/components/tools/YtPodcastCoverKitToolView";
import { YtBrollShotlistPlannerToolView } from "@/components/tools/YtBrollShotlistPlannerToolView";
import { YtSponsorReadStudioToolView } from "@/components/tools/YtSponsorReadStudioToolView";
import { YtMidrollAdPlannerToolView } from "@/components/tools/YtMidrollAdPlannerToolView";
import { YtGuestCollabPrepToolView } from "@/components/tools/YtGuestCollabPrepToolView";
import { YtUploadChecklistToolView } from "@/components/tools/YtUploadChecklistToolView";
import { YtCommunityPostStudioToolView } from "@/components/tools/YtCommunityPostStudioToolView";
import { YtPinnedCommentKitToolView } from "@/components/tools/YtPinnedCommentKitToolView";
import { YtChapterToSocialToolView } from "@/components/tools/YtChapterToSocialToolView";
import { YtCtrRpmCalculatorToolView } from "@/components/tools/YtCtrRpmCalculatorToolView";
import { YtPremiereCountdownSlateToolView } from "@/components/tools/YtPremiereCountdownSlateToolView";
import { YtLowerThirdGeneratorToolView } from "@/components/tools/YtLowerThirdGeneratorToolView";
import { YtProgressBarOverlayToolView } from "@/components/tools/YtProgressBarOverlayToolView";
import { YtTranscriptCleanerToolView } from "@/components/tools/YtTranscriptCleanerToolView";
import { YtTagKeywordOrganizerToolView } from "@/components/tools/YtTagKeywordOrganizerToolView";
import { YtChannelAuditScorecardToolView } from "@/components/tools/YtChannelAuditScorecardToolView";
import { YtThumbnailDesignerToolView } from "@/components/tools/YtThumbnailDesignerToolView";
import { AudiogramToolView } from "@/components/tools/AudiogramToolView";
import { AudioMasterToolView } from "@/components/tools/AudioMasterToolView";
import { ScreenStudioToolView } from "@/components/tools/ScreenStudioToolView";
import { DeviceMockupToolView } from "@/components/tools/DeviceMockupToolView";
import { CodeSnapshotToolView } from "@/components/tools/CodeSnapshotToolView";
import { AutoCaptionStudioToolView } from "@/components/tools/AutoCaptionStudioToolView";
import { DeviceMockup3dVideoToolView } from "@/components/tools/DeviceMockup3dVideoToolView";
import { TextVideoEditorToolView } from "@/components/tools/TextVideoEditorToolView";
import { CaptionBurnerToolView } from "@/components/tools/CaptionBurnerToolView";
import { VideoTrimmerToolView } from "@/components/tools/VideoTrimmerToolView";
import { AnnotatorToolView } from "@/components/tools/AnnotatorToolView";
import { QuoteStudioToolView } from "@/components/tools/QuoteStudioToolView";
import { QrStudioToolView } from "@/components/tools/QrStudioToolView";
import { MediaKitToolView } from "@/components/tools/MediaKitToolView";
import { SponsorInvoiceToolView } from "@/components/tools/SponsorInvoiceToolView";
import { BeforeAfterToolView } from "@/components/tools/BeforeAfterToolView";
import { OgStudioToolView } from "@/components/tools/OgStudioToolView";
import { FaviconStudioToolView } from "@/components/tools/FaviconStudioToolView";
import { GradientStudioToolView } from "@/components/tools/GradientStudioToolView";
import { SilenceTrimmerToolView } from "@/components/tools/SilenceTrimmerToolView";
import { GifMakerToolView } from "@/components/tools/GifMakerToolView";
import { ChapterBuilderToolView } from "@/components/tools/ChapterBuilderToolView";
import { HeadlineScorerToolView } from "@/components/tools/HeadlineScorerToolView";
import { UtmBuilderToolView } from "@/components/tools/UtmBuilderToolView";
import { NewsletterStudioToolView } from "@/components/tools/NewsletterStudioToolView";
import { RateCalculatorToolView } from "@/components/tools/RateCalculatorToolView";
import { LaunchPlannerToolView } from "@/components/tools/LaunchPlannerToolView";
import { CrosspostCaptionAdapterToolView } from "@/components/tools/CrosspostCaptionAdapterToolView";
import { HookRetentionTimerToolView } from "@/components/tools/HookRetentionTimerToolView";
import { IgCaptionFormatterToolView } from "@/components/tools/IgCaptionFormatterToolView";
import { IgGridPlannerToolView } from "@/components/tools/IgGridPlannerToolView";
import { IgPanoramaSplitterToolView } from "@/components/tools/IgPanoramaSplitterToolView";
import { IgReelCoverStudioToolView } from "@/components/tools/IgReelCoverStudioToolView";
import { IgStoryHighlightStudioToolView } from "@/components/tools/IgStoryHighlightStudioToolView";
import { ShortformSafezoneCheckerToolView } from "@/components/tools/ShortformSafezoneCheckerToolView";
import { SocialStatChartCardToolView } from "@/components/tools/SocialStatChartCardToolView";
import { TiktokSlideshowMakerToolView } from "@/components/tools/TiktokSlideshowMakerToolView";
import { VideoAudioExtractorToolView } from "@/components/tools/VideoAudioExtractorToolView";
import { VideoCompressorSocialToolView } from "@/components/tools/VideoCompressorSocialToolView";
import { XLongformFormatterToolView } from "@/components/tools/XLongformFormatterToolView";
import { XMediaGridComposerToolView } from "@/components/tools/XMediaGridComposerToolView";
import { XProfileBannerSimulatorToolView } from "@/components/tools/XProfileBannerSimulatorToolView";

const BgCutoutToolView = lazy(() => import("@/components/tools/BgCutoutToolView"));
const PdfStudioToolView = lazy(() => import("@/components/tools/PdfStudioToolView"));
const PdfEditorStudioToolView = lazy(() => import("@/components/tools/PdfEditorStudioToolView"));
const InteractiveDemoBuilderToolView = lazy(
  () => import("@/components/tools/InteractiveDemoBuilderToolView")
);
const AiVoiceoverStudioToolView = lazy(
  () => import("@/components/tools/AiVoiceoverStudioToolView")
);

const DEFAULT_SETTINGS: AppSettings = {
  autoDetectPaste: true,
  defaultImageQuality: 0.85,
  stripExifByDefault: true,
  compactDensity: false,
};

const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "CreatorBench";
const ENV_LOCALE =
  (process.env.NEXT_PUBLIC_DEFAULT_LOCALE as LocaleCode) || "en";

export function WorkbenchApp() {
  const [{ activeSection, incomingPayload }, setNavigation] = useState<{
    activeSection: NavSection;
    incomingPayload: IncomingPayload | null;
  }>({ activeSection: "overview", incomingPayload: null });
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
  const favoriteTools = useSyncExternalStore(
    subscribeFavorites,
    getFavoritesSnapshot,
    getFavoritesServerSnapshot
  );
  const [recentTools, setRecentTools] = useState<ToolId[]>([]);
  const [pendingDropFiles, setPendingDropFiles] = useState<File[] | null>(null);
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
    incrementStoredToolCount(id);
  }, []);

  const handleSelectSection = useCallback(
    (section: NavSection, payload: IncomingPayload | null = null) => {
      navigationRequest.current += 1;
      setNavigation((current) =>
        current.activeSection === section && !payload
          ? current
          : { activeSection: section, incomingPayload: payload }
      );
      if (TOOLS.some((t) => t.id === section)) {
        recordToolOpen(section as ToolId);
      }
    },
    [recordToolOpen]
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
      const readsText = kind === "text" || kind === "subtitle" || kind === "json";
      const text = readsText ? await file.text().catch(() => undefined) : undefined;
      if (request !== navigationRequest.current) return;
      handleSelectSection(tool.id, {
        kind,
        files,
        file,
        text,
        source: "drop",
        timestamp: Date.now(),
      });
      showToast(readsText && text === undefined
        ? `Could not read ${file.name}`
        : `Loaded ${file.name} in ${tool.name}`);
    },
    [handleSelectSection, showToast]
  );

  const handleTryCreatorSample = useCallback(
    (kind: "thread" | "palette") => {
      if (kind === "thread") {
        handleSelectSection("thread-splitter", {
          kind: "text",
          text: "Shipping a creator tool in 2026 doesn't need a backend.\n\nEverything — Canvas framing, YouTube thumbnail cropping, palette extraction, and EXIF scrubbing — runs faster right inside the user's browser tab.\n\nZero hosting bill. Zero watermarks. Instant privacy.",
          source: "paste",
          timestamp: Date.now(),
        });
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
        const match = TOOLS.find((t) => t.shortcut && t.shortcut === e.key);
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
              handleDropFiles([file]);
              return;
            }
          }
        }
      }

      const text = e.clipboardData?.getData("text/plain");
      if (text && text.trim()) {
        e.preventDefault();
        handleSelectSection("thread-splitter", {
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
    handleSelectSection,
    showToast,
  ]);

  const strings = LOCALES[locale];
  const activeTool = getToolById(activeSection);
  const activeCategoryHubId = parseCategorySection(activeSection);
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

  return (
    <div className="flex min-h-screen w-full bg-canvas text-ink">
      <Sidebar
        appName={APP_NAME}
        activeSection={activeSection}
        onSelect={handleSelectSection}
        onOpenCommand={() => setCommandOpen(true)}
        onQuickDrop={() => handleSelectSection("overview")}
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
          activeSection={activeSection}
          onNavigateHome={() => handleSelectSection("overview")}
          onSelectSection={handleSelectSection}
          onOpenCommand={() => setCommandOpen(true)}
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

        <main className="flex-1">
          {activeSection === "overview" && (
            <HomeWorkspace
              strings={strings}
              recentIds={recentTools}
              favoriteIds={favoriteTools}
              onSelectTool={(id) => handleSelectSection(id)}
              onSelectCategory={(catId) =>
                handleSelectSection(toCategorySection(catId))
              }
              onOpenRecent={() => handleSelectSection("recent")}
              onOpenCommand={() => setCommandOpen(true)}
              onDropFiles={handleDropFiles}
              onTryCreatorSample={handleTryCreatorSample}
            />
          )}

          {activeSection === "recent" && (
            <RecentView
              recentIds={recentTools}
              onSelectTool={(id) => handleSelectSection(id)}
            />
          )}

          {activeSection === "favorites" && (
            <FavoritesView
              favoriteIds={favoriteTools}
              onToggleFavorite={handleToggleFavorite}
              onSelectTool={(id) => handleSelectSection(id)}
            />
          )}

          {activeCategoryHubId && (
            <CategoryHubView
              categoryId={activeCategoryHubId}
              favoriteIds={favoriteTools}
              onToggleFavorite={handleToggleFavorite}
              onSelectTool={(id) => handleSelectSection(id)}
            />
          )}

          {activeSection === "shortcuts" && (
            <ShortcutsView onSelectTool={(id) => handleSelectSection(id)} />
          )}

          {activeSection === "beautifier" && (
            <BeautifierToolView
              key={incomingPayload?.timestamp ?? "beautifier"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("beautifier")}
            />
          )}

          {activeSection === "social-resize" && (
            <SocialResizeToolView
              key={incomingPayload?.timestamp ?? "social-resize"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("social-resize")}
            />
          )}

          {activeSection === "image-compress" && (
            <ImageToolView
              key={incomingPayload?.timestamp ?? "image-compress"}
              incomingPayload={incomingPayload}
              mode="compress"
              defaultQuality={settings.defaultImageQuality}
              onRunComplete={() => incrementToolCount("image-compress")}
            />
          )}

          {activeSection === "batch-image" && (
            <BatchImageToolView
              key={incomingPayload?.timestamp ?? "batch-image"}
              incomingPayload={incomingPayload}
              defaultQuality={settings.defaultImageQuality}
              onRunComplete={() => incrementToolCount("batch-image")}
            />
          )}

          {activeSection === "palette-lab" && (
            <PaletteToolView
              key={incomingPayload?.timestamp ?? "palette-lab"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("palette-lab")}
            />
          )}

          {activeSection === "type-studio" && (
            <TypeStudioToolView onRunComplete={() => incrementToolCount("type-studio")} />
          )}

          {activeSection === "thread-splitter" && (
            <ThreadToolView
              key={incomingPayload?.timestamp ?? "thread-splitter"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("thread-splitter")}
            />
          )}

          {activeSection === "watermark-guard" && (
            <WatermarkToolView
              key={incomingPayload?.timestamp ?? "watermark-guard"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("watermark-guard")}
            />
          )}

          {activeSection === "carousel-studio" && (
            <CarouselToolView
              key={incomingPayload?.timestamp ?? "carousel-studio"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("carousel-studio")}
            />
          )}

          {activeSection === "teleprompter" && (
            <TeleprompterToolView
              key={incomingPayload?.timestamp ?? "teleprompter"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("teleprompter")}
            />
          )}

          {activeSection === "thumbnail-studio" && (
            <ThumbnailStudioToolView
              key={incomingPayload?.timestamp ?? "thumbnail-studio"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("thumbnail-studio")}
            />
          )}

          {activeSection === "yt-thumbnail-designer" && (
            <YtThumbnailDesignerToolView
              key={incomingPayload?.timestamp ?? "yt-thumbnail-designer"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("yt-thumbnail-designer")}
            />
          )}

          {activeSection === "yt-channel-banner-studio" && (
            <YtChannelBannerStudioToolView
              key={incomingPayload?.timestamp ?? "yt-channel-banner-studio"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("yt-channel-banner-studio")}
            />
          )}

          {activeSection === "yt-endscreen-template" && (
            <YtEndscreenTemplateToolView
              key={incomingPayload?.timestamp ?? "yt-endscreen-template"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("yt-endscreen-template")}
            />
          )}

          {activeSection === "yt-description-builder" && (
            <YtDescriptionBuilderToolView
              onRunComplete={() => incrementToolCount("yt-description-builder")}
            />
          )}

          {activeSection === "yt-shorts-extractor" && (
            <YtShortsExtractorToolView
              key={incomingPayload?.timestamp ?? "yt-shorts-extractor"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("yt-shorts-extractor")}
            />
          )}

          {activeSection === "yt-retention-script-auditor" && (
            <YtRetentionScriptAuditorToolView
              onRunComplete={() => incrementToolCount("yt-retention-script-auditor")}
            />
          )}

          {activeSection === "yt-packaging-matrix" && <YtPackagingMatrixToolView onRunComplete={() => incrementToolCount("yt-packaging-matrix")} />}
          {activeSection === "yt-title-hook-formulas" && <YtTitleHookFormulasToolView onRunComplete={() => incrementToolCount("yt-title-hook-formulas")} />}
          {activeSection === "yt-subscribe-watermark" && (
            <YtSubscribeWatermarkToolView
              key={incomingPayload?.timestamp ?? "yt-subscribe-watermark"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("yt-subscribe-watermark")}
            />
          )}
          {activeSection === "yt-playlist-cover-factory" && (
            <YtPlaylistCoverFactoryToolView
              key={incomingPayload?.timestamp ?? "yt-playlist-cover-factory"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("yt-playlist-cover-factory")}
            />
          )}
          {activeSection === "yt-podcast-cover-kit" && (
            <YtPodcastCoverKitToolView
              key={incomingPayload?.timestamp ?? "yt-podcast-cover-kit"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("yt-podcast-cover-kit")}
            />
          )}
          {activeSection === "yt-broll-shotlist-planner" && <YtBrollShotlistPlannerToolView onRunComplete={() => incrementToolCount("yt-broll-shotlist-planner")} />}
          {activeSection === "yt-sponsor-read-studio" && <YtSponsorReadStudioToolView onRunComplete={() => incrementToolCount("yt-sponsor-read-studio")} />}
          {activeSection === "yt-midroll-ad-planner" && (
            <YtMidrollAdPlannerToolView
              key={incomingPayload?.timestamp ?? "yt-midroll-ad-planner"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("yt-midroll-ad-planner")}
            />
          )}
          {activeSection === "yt-guest-collab-prep" && <YtGuestCollabPrepToolView onRunComplete={() => incrementToolCount("yt-guest-collab-prep")} />}
          {activeSection === "yt-upload-checklist" && <YtUploadChecklistToolView onRunComplete={() => incrementToolCount("yt-upload-checklist")} />}
          {activeSection === "yt-community-post-studio" && (
            <YtCommunityPostStudioToolView
              key={incomingPayload?.timestamp ?? "yt-community-post-studio"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("yt-community-post-studio")}
            />
          )}
          {activeSection === "yt-pinned-comment-kit" && <YtPinnedCommentKitToolView onRunComplete={() => incrementToolCount("yt-pinned-comment-kit")} />}
          {activeSection === "yt-chapter-to-social" && <YtChapterToSocialToolView onRunComplete={() => incrementToolCount("yt-chapter-to-social")} />}
          {activeSection === "yt-ctr-rpm-calculator" && <YtCtrRpmCalculatorToolView onRunComplete={() => incrementToolCount("yt-ctr-rpm-calculator")} />}
          {activeSection === "yt-premiere-countdown-slate" && (
            <YtPremiereCountdownSlateToolView
              key={incomingPayload?.timestamp ?? "yt-premiere-countdown-slate"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("yt-premiere-countdown-slate")}
            />
          )}
          {activeSection === "yt-lower-third-generator" && <YtLowerThirdGeneratorToolView onRunComplete={() => incrementToolCount("yt-lower-third-generator")} />}
          {activeSection === "yt-progress-bar-overlay" && <YtProgressBarOverlayToolView onRunComplete={() => incrementToolCount("yt-progress-bar-overlay")} />}
          {activeSection === "yt-transcript-cleaner" && (
            <YtTranscriptCleanerToolView
              key={incomingPayload?.timestamp ?? "yt-transcript-cleaner"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("yt-transcript-cleaner")}
            />
          )}
          {activeSection === "yt-tag-keyword-organizer" && <YtTagKeywordOrganizerToolView onRunComplete={() => incrementToolCount("yt-tag-keyword-organizer")} />}
          {activeSection === "yt-channel-audit-scorecard" && <YtChannelAuditScorecardToolView onRunComplete={() => incrementToolCount("yt-channel-audit-scorecard")} />}

          {activeSection === "audiogram-studio" && (
            <AudiogramToolView
              key={incomingPayload?.timestamp ?? "audiogram-studio"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("audiogram-studio")}
            />
          )}

          {activeSection === "silence-trimmer" && (
            <SilenceTrimmerToolView
              key={incomingPayload?.timestamp ?? "silence-trimmer"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("silence-trimmer")}
            />
          )}

          {activeSection === "screen-studio" && (
            <ScreenStudioToolView
              key={incomingPayload?.timestamp ?? "screen-studio"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("screen-studio")}
            />
          )}

          {activeSection === "audio-master" && (
            <AudioMasterToolView
              key={incomingPayload?.timestamp ?? "audio-master"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("audio-master")}
            />
          )}

          {activeSection === "device-mockup" && (
            <DeviceMockupToolView
              key={incomingPayload?.timestamp ?? "device-mockup"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("device-mockup")}
            />
          )}

          {activeSection === "code-snapshot" && (
            <CodeSnapshotToolView
              key={incomingPayload?.timestamp ?? "code-snapshot"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("code-snapshot")}
            />
          )}

          {activeSection === "auto-caption-studio" && (
            <AutoCaptionStudioToolView
              key={incomingPayload?.timestamp ?? "auto-caption-studio"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("auto-caption-studio")}
            />
          )}

          {activeSection === "device-mockup-3d-video" && (
            <DeviceMockup3dVideoToolView
              key={incomingPayload?.timestamp ?? "device-mockup-3d-video"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("device-mockup-3d-video")}
            />
          )}

          {activeSection === "text-video-editor" && (
            <TextVideoEditorToolView
              key={incomingPayload?.timestamp ?? "text-video-editor"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("text-video-editor")}
            />
          )}

          {activeSection === "pdf-editor-studio" && (
            <Suspense
              fallback={
                <div className="px-9 py-12 font-mono text-[12px] text-ink-muted">
                  Loading PDF Editor, Sign &amp; True-Redact Studio...
                </div>
              }
            >
              <PdfEditorStudioToolView
                key={incomingPayload?.timestamp ?? "pdf-editor-studio"}
                incomingPayload={incomingPayload}
                onRunComplete={() => incrementToolCount("pdf-editor-studio")}
              />
            </Suspense>
          )}

          {activeSection === "interactive-demo-builder" && (
            <Suspense
              fallback={
                <div className="px-9 py-12 font-mono text-[12px] text-ink-muted">
                  Loading Interactive Product Demo Builder...
                </div>
              }
            >
              <InteractiveDemoBuilderToolView
                key={incomingPayload?.timestamp ?? "interactive-demo-builder"}
                incomingPayload={incomingPayload}
                onRunComplete={() => incrementToolCount("interactive-demo-builder")}
              />
            </Suspense>
          )}

          {activeSection === "ai-voiceover-studio" && (
            <Suspense
              fallback={
                <div className="px-9 py-12 font-mono text-[12px] text-ink-muted">
                  Loading AI Voiceover &amp; Local TTS Studio...
                </div>
              }
            >
              <AiVoiceoverStudioToolView
                key={incomingPayload?.timestamp ?? "ai-voiceover-studio"}
                incomingPayload={incomingPayload}
                onRunComplete={() => incrementToolCount("ai-voiceover-studio")}
              />
            </Suspense>
          )}

          {activeSection === "caption-burner" && (
            <CaptionBurnerToolView
              key={incomingPayload?.timestamp ?? "caption-burner"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("caption-burner")}
            />
          )}

          {activeSection === "gif-maker" && (
            <GifMakerToolView
              key={incomingPayload?.timestamp ?? "gif-maker"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("gif-maker")}
            />
          )}

          {activeSection === "annotator-studio" && (
            <AnnotatorToolView
              key={incomingPayload?.timestamp ?? "annotator-studio"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("annotator-studio")}
            />
          )}

          {activeSection === "video-trimmer" && (
            <VideoTrimmerToolView
              key={incomingPayload?.timestamp ?? "video-trimmer"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("video-trimmer")}
            />
          )}

          {activeSection === "quote-studio" && (
            <QuoteStudioToolView
              key={incomingPayload?.timestamp ?? "quote-studio"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("quote-studio")}
            />
          )}

          {activeSection === "qr-studio" && (
            <QrStudioToolView
              key={incomingPayload?.timestamp ?? "qr-studio"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("qr-studio")}
            />
          )}

          {activeSection === "media-kit" && (
            <MediaKitToolView
              key={incomingPayload?.timestamp ?? "media-kit"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("media-kit")}
            />
          )}

          {activeSection === "sponsor-invoice" && (
            <SponsorInvoiceToolView
              key={incomingPayload?.timestamp ?? "sponsor-invoice"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("sponsor-invoice")}
            />
          )}

          {activeSection === "og-studio" && (
            <OgStudioToolView
              key={incomingPayload?.timestamp ?? "og-studio"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("og-studio")}
            />
          )}

          {activeSection === "favicon-studio" && (
            <FaviconStudioToolView
              key={incomingPayload?.timestamp ?? "favicon-studio"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("favicon-studio")}
            />
          )}

          {activeSection === "bg-cutout" && (
            <Suspense
              fallback={
                <div className="px-9 py-12 font-mono text-[12px] text-ink-muted">
                  Loading Background Eraser Studio...
                </div>
              }
            >
              <BgCutoutToolView
                key={incomingPayload?.timestamp ?? "bg-cutout"}
                incomingPayload={incomingPayload}
                onRunComplete={() => incrementToolCount("bg-cutout")}
              />
            </Suspense>
          )}

          {activeSection === "before-after" && (
            <BeforeAfterToolView
              key={incomingPayload?.timestamp ?? "before-after"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("before-after")}
            />
          )}

          {activeSection === "gradient-studio" && (
            <GradientStudioToolView
              onRunComplete={() => incrementToolCount("gradient-studio")}
            />
          )}

          {activeSection === "chapter-builder" && (
            <ChapterBuilderToolView
              key={incomingPayload?.timestamp ?? "chapter-builder"}
              incomingPayload={incomingPayload}
              shortcutsEnabled={!commandOpen && !settingsOpen}
              onRunComplete={() => incrementToolCount("chapter-builder")}
            />
          )}

          {activeSection === "headline-scorer" && (
            <HeadlineScorerToolView
              key={incomingPayload?.timestamp ?? "headline-scorer"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("headline-scorer")}
            />
          )}

          {activeSection === "utm-builder" && (
            <UtmBuilderToolView
              onRunComplete={() => incrementToolCount("utm-builder")}
            />
          )}

          {activeSection === "newsletter-studio" && (
            <NewsletterStudioToolView
              onRunComplete={() => incrementToolCount("newsletter-studio")}
            />
          )}

          {activeSection === "rate-calculator" && (
            <RateCalculatorToolView
              onRunComplete={() => incrementToolCount("rate-calculator")}
            />
          )}

          {activeSection === "pdf-studio" && (
            <Suspense
              fallback={
                <div className="px-9 py-12 font-mono text-[12px] text-ink-muted">
                  Loading PDF Studio...
                </div>
              }
            >
              <PdfStudioToolView
                key={incomingPayload?.timestamp ?? "pdf-studio"}
                incomingPayload={incomingPayload}
                onRunComplete={() => incrementToolCount("pdf-studio")}
              />
            </Suspense>
          )}

          {activeSection === "launch-planner" && (
            <LaunchPlannerToolView
              key={incomingPayload?.timestamp ?? "launch-planner"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("launch-planner")}
            />
          )}

          {activeSection === "ig-grid-planner" && (
            <IgGridPlannerToolView
              key={incomingPayload?.timestamp ?? "ig-grid-planner"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("ig-grid-planner")}
            />
          )}
          {activeSection === "ig-panorama-splitter" && (
            <IgPanoramaSplitterToolView
              key={incomingPayload?.timestamp ?? "ig-panorama-splitter"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("ig-panorama-splitter")}
            />
          )}
          {activeSection === "ig-reel-cover-studio" && (
            <IgReelCoverStudioToolView
              key={incomingPayload?.timestamp ?? "ig-reel-cover-studio"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("ig-reel-cover-studio")}
            />
          )}
          {activeSection === "ig-story-highlight-studio" && (
            <IgStoryHighlightStudioToolView
              key={incomingPayload?.timestamp ?? "ig-story-highlight-studio"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("ig-story-highlight-studio")}
            />
          )}
          {activeSection === "ig-caption-formatter" && <IgCaptionFormatterToolView onRunComplete={() => incrementToolCount("ig-caption-formatter")} />}
          {activeSection === "shortform-safezone-checker" && (
            <ShortformSafezoneCheckerToolView
              key={incomingPayload?.timestamp ?? "shortform-safezone-checker"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("shortform-safezone-checker")}
            />
          )}
          {activeSection === "tiktok-slideshow-maker" && (
            <TiktokSlideshowMakerToolView
              key={incomingPayload?.timestamp ?? "tiktok-slideshow-maker"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("tiktok-slideshow-maker")}
            />
          )}
          {activeSection === "video-compressor-social" && (
            <VideoCompressorSocialToolView
              key={incomingPayload?.timestamp ?? "video-compressor-social"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("video-compressor-social")}
            />
          )}
          {activeSection === "hook-retention-timer" && (
            <HookRetentionTimerToolView
              key={incomingPayload?.timestamp ?? "hook-retention-timer"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("hook-retention-timer")}
            />
          )}
          {activeSection === "video-audio-extractor" && (
            <VideoAudioExtractorToolView
              key={incomingPayload?.timestamp ?? "video-audio-extractor"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("video-audio-extractor")}
            />
          )}
          {activeSection === "x-profile-banner-simulator" && (
            <XProfileBannerSimulatorToolView
              key={incomingPayload?.timestamp ?? "x-profile-banner-simulator"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("x-profile-banner-simulator")}
            />
          )}
          {activeSection === "x-media-grid-composer" && (
            <XMediaGridComposerToolView
              key={incomingPayload?.timestamp ?? "x-media-grid-composer"}
              incomingPayload={incomingPayload}
              onRunComplete={() => incrementToolCount("x-media-grid-composer")}
            />
          )}
          {activeSection === "x-longform-formatter" && <XLongformFormatterToolView onRunComplete={() => incrementToolCount("x-longform-formatter")} />}
          {activeSection === "social-stat-chart-card" && <SocialStatChartCardToolView onRunComplete={() => incrementToolCount("social-stat-chart-card")} />}
          {activeSection === "crosspost-caption-adapter" && <CrosspostCaptionAdapterToolView onRunComplete={() => incrementToolCount("crosspost-caption-adapter")} />}
        </main>

        {activeTool && <ToolStatusBar tool={activeTool} />}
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
  );
}
