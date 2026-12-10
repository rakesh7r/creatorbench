export type ToolId =
  | "image-compress"
  | "exif-strip"
  | "json-format"
  | "jwt-decode"
  | "password-gen"
  | "text-diff";

export type NavSection = "overview" | "recent" | "shortcuts" | ToolId;

export type ToolCategoryId = "media" | "developer" | "security";

export type LocaleCode = "en" | "es" | "de" | "ja";

export type ThemeMode = "dark" | "light";

export type IconName =
  | "image"
  | "shield-off"
  | "braces"
  | "key-round"
  | "lock"
  | "git-compare";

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
  kind: "image" | "text";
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
