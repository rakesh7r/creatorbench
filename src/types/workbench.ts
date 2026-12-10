export type ToolId =
  | "beautifier"
  | "social-resize"
  | "image-compress"
  | "palette-lab"
  | "thread-splitter"
  | "watermark-guard"
  | "carousel-studio"
  | "teleprompter"
  | "thumbnail-studio"
  | "audiogram-studio"
  | "screen-studio"
  | "device-mockup"
  | "code-snapshot"
  | "caption-burner"
  | "annotator-studio"
  | "quote-studio"
  | "qr-studio"
  | "media-kit";

export type NavSection = "overview" | "recent" | "shortcuts" | ToolId;

export type ToolCategoryId = "visuals" | "publishing" | "video-audio" | "brand";

export type LocaleCode = "en" | "es" | "de" | "ja";

export type ThemeMode = "dark" | "light";

export type IconName =
  | "frame"
  | "crop"
  | "image"
  | "palette"
  | "align-left"
  | "shield-check"
  | "layers"
  | "scroll-text"
  | "film"
  | "audio-waveform"
  | "monitor-play"
  | "smartphone"
  | "code-2"
  | "captions"
  | "pen-tool"
  | "quote"
  | "qr-code"
  | "briefcase";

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

export interface IncomingPayload {
  kind: "image" | "text" | "video" | "audio";
  file?: File;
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
