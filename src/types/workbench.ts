export type ToolId =
  | "beautifier"
  | "social-resize"
  | "image-compress"
  | "batch-image"
  | "palette-lab"
  | "thread-splitter"
  | "watermark-guard"
  | "carousel-studio"
  | "teleprompter"
  | "thumbnail-studio"
  | "yt-thumbnail-designer"
  | "audiogram-studio"
  | "audio-master"
  | "screen-studio"
  | "device-mockup"
  | "code-snapshot"
  | "caption-burner"
  | "video-trimmer"
  | "annotator-studio"
  | "quote-studio"
  | "qr-studio"
  | "bg-cutout"
  | "media-kit"
  | "sponsor-invoice"
  | "og-studio"
  | "favicon-studio"
  | "before-after"
  | "gradient-studio"
  | "silence-trimmer"
  | "gif-maker"
  | "chapter-builder"
  | "headline-scorer"
  | "utm-builder"
  | "newsletter-studio"
  | "rate-calculator"
  | "type-studio"
  | "pdf-studio"
  | "launch-planner"
  // Batch 1 — Wave 1A (YouTube)
  | "yt-channel-banner-studio"
  | "yt-endscreen-template"
  | "yt-description-builder"
  | "yt-shorts-extractor"
  | "yt-retention-script-auditor"
  // Batch 1 — Wave 1B (Instagram)
  | "ig-grid-planner"
  | "ig-panorama-splitter"
  | "ig-reel-cover-studio"
  | "ig-story-highlight-studio"
  | "ig-caption-formatter"
  // Batch 1 — Wave 1C (TikTok / Short-Form)
  | "shortform-safezone-checker"
  | "tiktok-slideshow-maker"
  | "video-compressor-social"
  | "hook-retention-timer"
  | "video-audio-extractor"
  // Batch 1 — Wave 1D (X & Cross-Platform)
  | "x-profile-banner-simulator"
  | "x-media-grid-composer"
  | "x-longform-formatter"
  | "social-stat-chart-card"
  | "crosspost-caption-adapter"
  // Batch 2 — Wave 2A (YouTube Packaging & CTR)
  | "yt-packaging-matrix"
  | "yt-title-hook-formulas"
  | "yt-subscribe-watermark"
  | "yt-playlist-cover-factory"
  | "yt-podcast-cover-kit"
  // Batch 2 — Wave 2B (YouTube Pre-Production & Scripting Ops)
  | "yt-broll-shotlist-planner"
  | "yt-sponsor-read-studio"
  | "yt-midroll-ad-planner"
  | "yt-guest-collab-prep"
  | "yt-upload-checklist"
  // Batch 2 — Wave 2C (YouTube Community, Engagement & Growth)
  | "yt-community-post-studio"
  | "yt-pinned-comment-kit"
  | "yt-chapter-to-social"
  | "yt-ctr-rpm-calculator"
  | "yt-premiere-countdown-slate"
  // Batch 2 — Wave 2D (YouTube Post-Production & Channel Assets)
  | "yt-lower-third-generator"
  | "yt-progress-bar-overlay"
  | "yt-transcript-cleaner"
  | "yt-tag-keyword-organizer"
  | "yt-channel-audit-scorecard"
  // Batch 3 — Wave 3A (Instagram Stories & Editorial Collages)
  | "ig-story-collage-studio"
  | "ig-story-poll-templates"
  | "ig-film-aesthetic-grade"
  | "ig-photo-border-framer"
  | "ig-close-friends-cards"
  // Batch 3 — Wave 3B (Instagram Carousels, Copy & Bio Funnel)
  | "ig-bio-link-builder"
  | "ig-carousel-script-architect"
  | "ig-dm-funnel-planner"
  | "ig-swipe-cta-footers"
  | "ig-collab-post-planner"
  // Batch 3 — Wave 3C (Instagram Reels Packaging & Visual Motion)
  | "ig-reels-hook-animator"
  | "ig-reels-pacing-script"
  | "ig-audio-trend-vault"
  | "ig-grid-puzzle-splitter"
  | "ig-reel-caption-safe-preview"
  // Batch 3 — Wave 3D (Instagram Analytics, Monetization & Audit)
  | "ig-engagement-rate-calc"
  | "ig-brand-deal-deliverables"
  | "ig-hashtag-mix-generator"
  | "ig-content-pillar-matrix"
  | "ig-profile-conversion-audit"
  // Flagship Subscription-Killer Tools
  | "bulk-design-studio"
  | "image-to-vector"
  | "ocr-studio"
  | "auto-caption-studio"
  | "text-video-editor"
  | "device-mockup-3d-video"
  | "pdf-editor-studio"
  | "interactive-demo-builder";

export type CategorySection = `category:${ToolCategoryId}`;

export type NavSection =
  | "overview"
  | "recent"
  | "favorites"
  | "shortcuts"
  | CategorySection
  | ToolId;

export function toCategorySection(id: ToolCategoryId): CategorySection {
  return `category:${id}`;
}

export function isCategorySection(
  section: NavSection
): section is CategorySection {
  return typeof section === "string" && section.startsWith("category:");
}

export function parseCategorySection(
  section: NavSection
): ToolCategoryId | null {
  if (!isCategorySection(section)) return null;
  return section.slice("category:".length) as ToolCategoryId;
}

export type ToolCategoryId =
  | "top"
  | "video-audio"
  | "video-shortform"
  | "audio"
  | "image-design"
  | "youtube"
  | "social-writing"
  | "instagram-x"
  | "brand"
  | "business-ops"
  | "docs-privacy"
  | "templates-overlays"
  | "deprecated";

export type LocaleCode = "en" | "es" | "de" | "ja";

export type ThemeMode = "dark" | "light";

export type IconName =
  | "frame"
  | "crop"
  | "image"
  | "images"
  | "palette"
  | "align-left"
  | "shield-check"
  | "layers"
  | "scroll-text"
  | "film"
  | "sparkles"
  | "audio-waveform"
  | "sliders-horizontal"
  | "monitor-play"
  | "smartphone"
  | "code-2"
  | "captions"
  | "scissors"
  | "pen-tool"
  | "quote"
  | "qr-code"
  | "eraser"
  | "briefcase"
  | "receipt"
  | "share-2"
  | "app-window"
  | "columns-2"
  | "blend"
  | "volume-x"
  | "clapperboard"
  | "list-video"
  | "gauge"
  | "link-2"
  | "mail"
  | "calculator"
  | "type"
  | "file-stack"
  | "calendar-kanban";

export interface ToolDefinition {
  id: ToolId;
  name: string;
  shortDesc: string;
  category: ToolCategoryId;
  icon: IconName;
  badgeBg: string;
  badgeFg: string;
  formats: string[];
  shortcut: string;
  featured: boolean;
  runsCount: number;
}

export interface ToolCategory {
  id: ToolCategoryId;
  label: string;
}

export type UniversalDropKind = "image" | "video" | "audio" | "pdf" | "subtitle" | "json" | "text";

export interface IncomingPayload {
  kind: UniversalDropKind;
  file?: File;
  files?: File[];
  text?: string;
  source: "drop" | "paste" | "picker";
  timestamp: number;
}

export interface AppSettings {
  autoDetectPaste: boolean;
  defaultImageQuality: number;
  stripExifByDefault: boolean;
  compactDensity: boolean;
}
