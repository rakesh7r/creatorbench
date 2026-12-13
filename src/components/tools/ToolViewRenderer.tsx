"use client";

import { lazy, Suspense, type ComponentType } from "react";
import { getToolById } from "@/data/tools";
import type { IncomingPayload, ToolId } from "@/types/workbench";
import { useWorkbench } from "@/components/layout/WorkbenchContext";
import { ToolStatusBar } from "@/components/layout/ToolStatusBar";

function lazyNamed<TKey extends string, TProps>(
  loader: () => Promise<Record<TKey, ComponentType<TProps>>>,
  exportName: TKey
) {
  return lazy(() =>
    loader().then((mod) => ({ default: mod[exportName] }))
  );
}

// Payload-capable tools
const BeautifierToolView = lazyNamed(() => import("@/components/tools/BeautifierToolView"), "BeautifierToolView");
const SocialResizeToolView = lazyNamed(() => import("@/components/tools/SocialResizeToolView"), "SocialResizeToolView");
const ImageToolView = lazyNamed(() => import("@/components/tools/ImageToolView"), "ImageToolView");
const BatchImageToolView = lazyNamed(() => import("@/components/tools/BatchImageToolView"), "BatchImageToolView");
const PaletteToolView = lazyNamed(() => import("@/components/tools/PaletteToolView"), "PaletteToolView");
const ThreadToolView = lazyNamed(() => import("@/components/tools/ThreadToolView"), "ThreadToolView");
const WatermarkToolView = lazyNamed(() => import("@/components/tools/WatermarkToolView"), "WatermarkToolView");
const CarouselToolView = lazyNamed(() => import("@/components/tools/CarouselToolView"), "CarouselToolView");
const TeleprompterToolView = lazyNamed(() => import("@/components/tools/TeleprompterToolView"), "TeleprompterToolView");
const ThumbnailStudioToolView = lazyNamed(() => import("@/components/tools/ThumbnailStudioToolView"), "ThumbnailStudioToolView");
const YtThumbnailDesignerToolView = lazyNamed(() => import("@/components/tools/YtThumbnailDesignerToolView"), "YtThumbnailDesignerToolView");
const YtChannelBannerStudioToolView = lazyNamed(() => import("@/components/tools/YtChannelBannerStudioToolView"), "YtChannelBannerStudioToolView");
const YtEndscreenTemplateToolView = lazyNamed(() => import("@/components/tools/YtEndscreenTemplateToolView"), "YtEndscreenTemplateToolView");
const YtShortsExtractorToolView = lazyNamed(() => import("@/components/tools/YtShortsExtractorToolView"), "YtShortsExtractorToolView");
const YtSubscribeWatermarkToolView = lazyNamed(() => import("@/components/tools/YtSubscribeWatermarkToolView"), "YtSubscribeWatermarkToolView");
const YtPlaylistCoverFactoryToolView = lazyNamed(() => import("@/components/tools/YtPlaylistCoverFactoryToolView"), "YtPlaylistCoverFactoryToolView");
const YtPodcastCoverKitToolView = lazyNamed(() => import("@/components/tools/YtPodcastCoverKitToolView"), "YtPodcastCoverKitToolView");
const YtMidrollAdPlannerToolView = lazyNamed(() => import("@/components/tools/YtMidrollAdPlannerToolView"), "YtMidrollAdPlannerToolView");
const YtCommunityPostStudioToolView = lazyNamed(() => import("@/components/tools/YtCommunityPostStudioToolView"), "YtCommunityPostStudioToolView");
const YtPremiereCountdownSlateToolView = lazyNamed(() => import("@/components/tools/YtPremiereCountdownSlateToolView"), "YtPremiereCountdownSlateToolView");
const YtTranscriptCleanerToolView = lazyNamed(() => import("@/components/tools/YtTranscriptCleanerToolView"), "YtTranscriptCleanerToolView");
const AudiogramToolView = lazyNamed(() => import("@/components/tools/AudiogramToolView"), "AudiogramToolView");
const SilenceTrimmerToolView = lazyNamed(() => import("@/components/tools/SilenceTrimmerToolView"), "SilenceTrimmerToolView");
const ScreenStudioToolView = lazyNamed(() => import("@/components/tools/ScreenStudioToolView"), "ScreenStudioToolView");
const AudioMasterToolView = lazyNamed(() => import("@/components/tools/AudioMasterToolView"), "AudioMasterToolView");
const DeviceMockupToolView = lazyNamed(() => import("@/components/tools/DeviceMockupToolView"), "DeviceMockupToolView");
const CodeSnapshotToolView = lazyNamed(() => import("@/components/tools/CodeSnapshotToolView"), "CodeSnapshotToolView");
const AutoCaptionStudioToolView = lazyNamed(() => import("@/components/tools/AutoCaptionStudioToolView"), "AutoCaptionStudioToolView");
const DeviceMockup3dVideoToolView = lazyNamed(() => import("@/components/tools/DeviceMockup3dVideoToolView"), "DeviceMockup3dVideoToolView");
const TextVideoEditorToolView = lazyNamed(() => import("@/components/tools/TextVideoEditorToolView"), "TextVideoEditorToolView");
const CaptionBurnerToolView = lazyNamed(() => import("@/components/tools/CaptionBurnerToolView"), "CaptionBurnerToolView");
const GifMakerToolView = lazyNamed(() => import("@/components/tools/GifMakerToolView"), "GifMakerToolView");
const AnnotatorToolView = lazyNamed(() => import("@/components/tools/AnnotatorToolView"), "AnnotatorToolView");
const VideoTrimmerToolView = lazyNamed(() => import("@/components/tools/VideoTrimmerToolView"), "VideoTrimmerToolView");
const QuoteStudioToolView = lazyNamed(() => import("@/components/tools/QuoteStudioToolView"), "QuoteStudioToolView");
const QrStudioToolView = lazyNamed(() => import("@/components/tools/QrStudioToolView"), "QrStudioToolView");
const MediaKitToolView = lazyNamed(() => import("@/components/tools/MediaKitToolView"), "MediaKitToolView");
const SponsorInvoiceToolView = lazyNamed(() => import("@/components/tools/SponsorInvoiceToolView"), "SponsorInvoiceToolView");
const OgStudioToolView = lazyNamed(() => import("@/components/tools/OgStudioToolView"), "OgStudioToolView");
const FaviconStudioToolView = lazyNamed(() => import("@/components/tools/FaviconStudioToolView"), "FaviconStudioToolView");
const BeforeAfterToolView = lazyNamed(() => import("@/components/tools/BeforeAfterToolView"), "BeforeAfterToolView");
const ChapterBuilderToolView = lazyNamed(() => import("@/components/tools/ChapterBuilderToolView"), "ChapterBuilderToolView");
const HeadlineScorerToolView = lazyNamed(() => import("@/components/tools/HeadlineScorerToolView"), "HeadlineScorerToolView");
const LaunchPlannerToolView = lazyNamed(() => import("@/components/tools/LaunchPlannerToolView"), "LaunchPlannerToolView");
const IgGridPlannerToolView = lazyNamed(() => import("@/components/tools/IgGridPlannerToolView"), "IgGridPlannerToolView");
const IgPanoramaSplitterToolView = lazyNamed(() => import("@/components/tools/IgPanoramaSplitterToolView"), "IgPanoramaSplitterToolView");
const IgReelCoverStudioToolView = lazyNamed(() => import("@/components/tools/IgReelCoverStudioToolView"), "IgReelCoverStudioToolView");
const IgStoryHighlightStudioToolView = lazyNamed(() => import("@/components/tools/IgStoryHighlightStudioToolView"), "IgStoryHighlightStudioToolView");
const ShortformSafezoneCheckerToolView = lazyNamed(() => import("@/components/tools/ShortformSafezoneCheckerToolView"), "ShortformSafezoneCheckerToolView");
const TiktokSlideshowMakerToolView = lazyNamed(() => import("@/components/tools/TiktokSlideshowMakerToolView"), "TiktokSlideshowMakerToolView");
const VideoCompressorSocialToolView = lazyNamed(() => import("@/components/tools/VideoCompressorSocialToolView"), "VideoCompressorSocialToolView");
const HookRetentionTimerToolView = lazyNamed(() => import("@/components/tools/HookRetentionTimerToolView"), "HookRetentionTimerToolView");
const VideoAudioExtractorToolView = lazyNamed(() => import("@/components/tools/VideoAudioExtractorToolView"), "VideoAudioExtractorToolView");
const XProfileBannerSimulatorToolView = lazyNamed(() => import("@/components/tools/XProfileBannerSimulatorToolView"), "XProfileBannerSimulatorToolView");
const XMediaGridComposerToolView = lazyNamed(() => import("@/components/tools/XMediaGridComposerToolView"), "XMediaGridComposerToolView");

// Default-export lazy tools
const BgCutoutToolView = lazy(() => import("@/components/tools/BgCutoutToolView"));
const PdfStudioToolView = lazy(() => import("@/components/tools/PdfStudioToolView"));
const PdfEditorStudioToolView = lazy(() => import("@/components/tools/PdfEditorStudioToolView"));
const InteractiveDemoBuilderToolView = lazy(() => import("@/components/tools/InteractiveDemoBuilderToolView"));

// Tools without incomingPayload
const TypeStudioToolView = lazyNamed(() => import("@/components/tools/TypeStudioToolView"), "TypeStudioToolView");
const YtDescriptionBuilderToolView = lazyNamed(() => import("@/components/tools/YtDescriptionBuilderToolView"), "YtDescriptionBuilderToolView");
const YtRetentionScriptAuditorToolView = lazyNamed(() => import("@/components/tools/YtRetentionScriptAuditorToolView"), "YtRetentionScriptAuditorToolView");
const YtPackagingMatrixToolView = lazyNamed(() => import("@/components/tools/YtPackagingMatrixToolView"), "YtPackagingMatrixToolView");
const YtTitleHookFormulasToolView = lazyNamed(() => import("@/components/tools/YtTitleHookFormulasToolView"), "YtTitleHookFormulasToolView");
const YtBrollShotlistPlannerToolView = lazyNamed(() => import("@/components/tools/YtBrollShotlistPlannerToolView"), "YtBrollShotlistPlannerToolView");
const YtSponsorReadStudioToolView = lazyNamed(() => import("@/components/tools/YtSponsorReadStudioToolView"), "YtSponsorReadStudioToolView");
const YtGuestCollabPrepToolView = lazyNamed(() => import("@/components/tools/YtGuestCollabPrepToolView"), "YtGuestCollabPrepToolView");
const YtUploadChecklistToolView = lazyNamed(() => import("@/components/tools/YtUploadChecklistToolView"), "YtUploadChecklistToolView");
const YtPinnedCommentKitToolView = lazyNamed(() => import("@/components/tools/YtPinnedCommentKitToolView"), "YtPinnedCommentKitToolView");
const YtChapterToSocialToolView = lazyNamed(() => import("@/components/tools/YtChapterToSocialToolView"), "YtChapterToSocialToolView");
const YtCtrRpmCalculatorToolView = lazyNamed(() => import("@/components/tools/YtCtrRpmCalculatorToolView"), "YtCtrRpmCalculatorToolView");
const YtLowerThirdGeneratorToolView = lazyNamed(() => import("@/components/tools/YtLowerThirdGeneratorToolView"), "YtLowerThirdGeneratorToolView");
const YtProgressBarOverlayToolView = lazyNamed(() => import("@/components/tools/YtProgressBarOverlayToolView"), "YtProgressBarOverlayToolView");
const YtTagKeywordOrganizerToolView = lazyNamed(() => import("@/components/tools/YtTagKeywordOrganizerToolView"), "YtTagKeywordOrganizerToolView");
const YtChannelAuditScorecardToolView = lazyNamed(() => import("@/components/tools/YtChannelAuditScorecardToolView"), "YtChannelAuditScorecardToolView");
const GradientStudioToolView = lazyNamed(() => import("@/components/tools/GradientStudioToolView"), "GradientStudioToolView");
const UtmBuilderToolView = lazyNamed(() => import("@/components/tools/UtmBuilderToolView"), "UtmBuilderToolView");
const NewsletterStudioToolView = lazyNamed(() => import("@/components/tools/NewsletterStudioToolView"), "NewsletterStudioToolView");
const RateCalculatorToolView = lazyNamed(() => import("@/components/tools/RateCalculatorToolView"), "RateCalculatorToolView");
const IgCaptionFormatterToolView = lazyNamed(() => import("@/components/tools/IgCaptionFormatterToolView"), "IgCaptionFormatterToolView");
const XLongformFormatterToolView = lazyNamed(() => import("@/components/tools/XLongformFormatterToolView"), "XLongformFormatterToolView");
const SocialStatChartCardToolView = lazyNamed(() => import("@/components/tools/SocialStatChartCardToolView"), "SocialStatChartCardToolView");
const CrosspostCaptionAdapterToolView = lazyNamed(() => import("@/components/tools/CrosspostCaptionAdapterToolView"), "CrosspostCaptionAdapterToolView");

type PayloadToolProps = {
  incomingPayload: IncomingPayload | null;
  onRunComplete: () => void;
};

type SimpleToolProps = {
  onRunComplete: () => void;
};

const PAYLOAD_TOOL_MAP: Partial<Record<ToolId, ComponentType<PayloadToolProps>>> = {
  beautifier: BeautifierToolView,
  "bulk-design-studio": lazy(() => import("@/components/tools/BulkDesignStudioToolView")),
  "social-resize": SocialResizeToolView,
  "palette-lab": PaletteToolView,
  "thread-splitter": ThreadToolView,
  "watermark-guard": WatermarkToolView,
  "carousel-studio": CarouselToolView,
  teleprompter: TeleprompterToolView,
  "thumbnail-studio": ThumbnailStudioToolView,
  "yt-thumbnail-designer": YtThumbnailDesignerToolView,
  "yt-channel-banner-studio": YtChannelBannerStudioToolView,
  "yt-endscreen-template": YtEndscreenTemplateToolView,
  "yt-shorts-extractor": YtShortsExtractorToolView,
  "yt-subscribe-watermark": YtSubscribeWatermarkToolView,
  "yt-playlist-cover-factory": YtPlaylistCoverFactoryToolView,
  "yt-podcast-cover-kit": YtPodcastCoverKitToolView,
  "yt-midroll-ad-planner": YtMidrollAdPlannerToolView,
  "yt-community-post-studio": YtCommunityPostStudioToolView,
  "yt-premiere-countdown-slate": YtPremiereCountdownSlateToolView,
  "yt-transcript-cleaner": YtTranscriptCleanerToolView,
  "audiogram-studio": AudiogramToolView,
  "silence-trimmer": SilenceTrimmerToolView,
  "screen-studio": ScreenStudioToolView,
  "audio-master": AudioMasterToolView,
  "device-mockup": DeviceMockupToolView,
  "code-snapshot": CodeSnapshotToolView,
  "auto-caption-studio": AutoCaptionStudioToolView,
  "device-mockup-3d-video": DeviceMockup3dVideoToolView,
  "text-video-editor": TextVideoEditorToolView,
  "pdf-editor-studio": PdfEditorStudioToolView,
  "interactive-demo-builder": InteractiveDemoBuilderToolView,
  "caption-burner": CaptionBurnerToolView,
  "gif-maker": GifMakerToolView,
  "image-to-vector": lazy(() => import("@/components/tools/ImageToVectorToolView")),
  "annotator-studio": AnnotatorToolView,
  "video-trimmer": VideoTrimmerToolView,
  "quote-studio": QuoteStudioToolView,
  "qr-studio": QrStudioToolView,
  "media-kit": MediaKitToolView,
  "sponsor-invoice": SponsorInvoiceToolView,
  "og-studio": OgStudioToolView,
  "favicon-studio": FaviconStudioToolView,
  "bg-cutout": BgCutoutToolView,
  "before-after": BeforeAfterToolView,
  "headline-scorer": HeadlineScorerToolView,
  "pdf-studio": PdfStudioToolView,
  "ocr-studio": lazy(() => import("@/components/tools/OcrStudioToolView")),
  "launch-planner": LaunchPlannerToolView,
  "ig-grid-planner": IgGridPlannerToolView,
  "ig-panorama-splitter": IgPanoramaSplitterToolView,
  "ig-reel-cover-studio": IgReelCoverStudioToolView,
  "ig-story-highlight-studio": IgStoryHighlightStudioToolView,
  "shortform-safezone-checker": ShortformSafezoneCheckerToolView,
  "tiktok-slideshow-maker": TiktokSlideshowMakerToolView,
  "video-compressor-social": VideoCompressorSocialToolView,
  "hook-retention-timer": HookRetentionTimerToolView,
  "video-audio-extractor": VideoAudioExtractorToolView,
  "x-profile-banner-simulator": XProfileBannerSimulatorToolView,
  "x-media-grid-composer": XMediaGridComposerToolView,
};

const SIMPLE_TOOL_MAP: Partial<Record<ToolId, ComponentType<SimpleToolProps>>> = {
  "type-studio": TypeStudioToolView,
  "yt-description-builder": YtDescriptionBuilderToolView,
  "yt-retention-script-auditor": YtRetentionScriptAuditorToolView,
  "yt-packaging-matrix": YtPackagingMatrixToolView,
  "yt-title-hook-formulas": YtTitleHookFormulasToolView,
  "yt-broll-shotlist-planner": YtBrollShotlistPlannerToolView,
  "yt-sponsor-read-studio": YtSponsorReadStudioToolView,
  "yt-guest-collab-prep": YtGuestCollabPrepToolView,
  "yt-upload-checklist": YtUploadChecklistToolView,
  "yt-pinned-comment-kit": YtPinnedCommentKitToolView,
  "yt-chapter-to-social": YtChapterToSocialToolView,
  "yt-ctr-rpm-calculator": YtCtrRpmCalculatorToolView,
  "yt-lower-third-generator": YtLowerThirdGeneratorToolView,
  "yt-progress-bar-overlay": YtProgressBarOverlayToolView,
  "yt-tag-keyword-organizer": YtTagKeywordOrganizerToolView,
  "yt-channel-audit-scorecard": YtChannelAuditScorecardToolView,
  "gradient-studio": GradientStudioToolView,
  "utm-builder": UtmBuilderToolView,
  "newsletter-studio": NewsletterStudioToolView,
  "rate-calculator": RateCalculatorToolView,
  "ig-caption-formatter": IgCaptionFormatterToolView,
  "x-longform-formatter": XLongformFormatterToolView,
  "social-stat-chart-card": SocialStatChartCardToolView,
  "crosspost-caption-adapter": CrosspostCaptionAdapterToolView,
};

interface ToolViewRendererProps {
  toolId: ToolId;
}

export function ToolViewRenderer({ toolId }: ToolViewRendererProps) {
  const {
    settings,
    commandOpen,
    settingsOpen,
    getIncomingPayload,
    incrementToolCount,
  } = useWorkbench();

  const tool = getToolById(toolId);
  if (!tool) return null;

  const incomingPayload = getIncomingPayload(toolId);
  const payloadKey = incomingPayload?.timestamp ?? toolId;
  const onRunComplete = () => incrementToolCount(toolId);

  let content: React.ReactNode = null;

  if (toolId === "image-compress") {
    content = (
      <ImageToolView
        key={payloadKey}
        incomingPayload={incomingPayload}
        mode="compress"
        defaultQuality={settings.defaultImageQuality}
        onRunComplete={onRunComplete}
      />
    );
  } else if (toolId === "batch-image") {
    content = (
      <BatchImageToolView
        key={payloadKey}
        incomingPayload={incomingPayload}
        defaultQuality={settings.defaultImageQuality}
        onRunComplete={onRunComplete}
      />
    );
  } else if (toolId === "chapter-builder") {
    content = (
      <ChapterBuilderToolView
        key={payloadKey}
        incomingPayload={incomingPayload}
        shortcutsEnabled={!commandOpen && !settingsOpen}
        onRunComplete={onRunComplete}
      />
    );
  } else if (PAYLOAD_TOOL_MAP[toolId]) {
    const ToolComponent = PAYLOAD_TOOL_MAP[toolId]!;
    content = (
      <ToolComponent
        key={payloadKey}
        incomingPayload={incomingPayload}
        onRunComplete={onRunComplete}
      />
    );
  } else if (SIMPLE_TOOL_MAP[toolId]) {
    const ToolComponent = SIMPLE_TOOL_MAP[toolId]!;
    content = <ToolComponent onRunComplete={onRunComplete} />;
  }

  return (
    <div className="flex min-h-full flex-col">
      <div className="flex-1">
        <Suspense
          fallback={
            <div className="px-9 py-12 font-mono text-[12px] text-ink-muted">
              Loading {tool.name}...
            </div>
          }
        >
          {content}
        </Suspense>
      </div>
      <ToolStatusBar tool={tool} />
    </div>
  );
}
