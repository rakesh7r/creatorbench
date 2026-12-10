export type EditorMode = "record" | "edit";

export type EditorAspectRatio = "16:9" | "9:16" | "1:1";

export type WebcamShape = "circle" | "square" | "rect-16-9" | "rect-4-3";

export type BackdropMode = "preset" | "custom-gradient" | "image";

export interface BackdropConfig {
  mode: BackdropMode;
  presetId: string;
  customStart: string;
  customEnd: string;
  imageUrl?: string | null;
  blurPx: number;
  dimOpacity: number;
  padding: number;
  borderRadius: number;
  shadowDepth: number;
}

export interface WebcamOverlayConfig {
  enabled: boolean;
  shape: WebcamShape;
  /** Normalized 0..1 center X on the stage */
  x: number;
  /** Normalized 0..1 center Y on the stage */
  y: number;
  /** Relative size as % of stage height (12..42) */
  sizePct: number;
  mirror: boolean;
  borderRadius: number;
  ringColor: string;
  ringWidth: number;
  shadow: boolean;
}

export interface ClipSegment {
  id: string;
  /** Source media start time in seconds */
  sourceStart: number;
  /** Source media end time in seconds */
  sourceEnd: number;
  /** Playback speed multiplier (0.5..3.0) */
  speed: number;
  /** Segment volume multiplier (0..1.5) */
  volume: number;
  muted: boolean;
}

export interface MouseTrackPoint {
  /** Source timestamp in seconds */
  time: number;
  /** Normalized 0..1 X within recorded viewport */
  x: number;
  /** Normalized 0..1 Y within recorded viewport */
  y: number;
  clicked?: boolean;
}

export interface ZoomKeyframe {
  id: string;
  /** Output timeline start time in seconds */
  startTime: number;
  /** Output timeline end time in seconds */
  endTime: number;
  /** Zoom scale multiplier (1.2..3.0) */
  scale: number;
  /** Normalized 0..1 focus target X */
  targetX: number;
  /** Normalized 0..1 focus target Y */
  targetY: number;
  /** Ease in/out transition duration in seconds (0.15..0.8) */
  easeSec: number;
}

export interface SubtitleCue {
  id: string;
  /** Output timeline start time in seconds */
  startTime: number;
  /** Output timeline end time in seconds */
  endTime: number;
  text: string;
}

export type SubtitleStylePreset = "bold-pop" | "pill" | "minimal" | "cinema";

export interface SubtitleStyleConfig {
  enabled: boolean;
  preset: SubtitleStylePreset;
  fontSize: number; // 24..72
  /** Normalized vertical position 0.1..0.95 (default 0.86) */
  positionY: number;
  textColor: string;
  accentColor: string;
  outlineColor: string;
  backgroundColor: string;
  uppercase: boolean;
  maxCharsPerLine: number;
}

export type BuiltinMusicId = "none" | "lofi-chill" | "ambient-pulse" | "upbeat-tech";

export interface MusicTrackConfig {
  enabled: boolean;
  sourceKind: "builtin" | "upload";
  builtinId: BuiltinMusicId;
  fileName: string | null;
  audioUrl: string | null;
  audioBlob: Blob | null;
  /** Volume 0..1 */
  volume: number;
  /** Auto-ducking factor when speech is active (0..0.8) */
  ducking: number;
  fadeInSec: number;
  fadeOutSec: number;
  offsetSec: number;
  loop: boolean;
}

export type ExportFormat = "mp4" | "webm" | "gif";
export type CaptureResolution = "1080p" | "2k" | "4k";
export type ExportResolution = "720p" | "1080p" | "2k" | "4k";

export interface ExportSettings {
  format: ExportFormat;
  resolution: ExportResolution;
  fps: 30 | 60;
  quality: "high" | "balanced" | "compact";
  burnSubtitles: boolean;
  includeMusic: boolean;
}

export interface RecordedTakePayload {
  screenBlob: Blob;
  screenUrl: string;
  webcamBlob: Blob | null;
  webcamUrl: string | null;
  durationSec: number;
  width: number;
  height: number;
  mouseTrack: MouseTrackPoint[];
  initialCues: SubtitleCue[];
}

export const DEFAULT_BACKDROP_CONFIG: BackdropConfig = {
  mode: "preset",
  presetId: "copper-studio",
  customStart: "#1C1412",
  customEnd: "#DF8457",
  imageUrl: null,
  blurPx: 6,
  dimOpacity: 0.2,
  padding: 48,
  borderRadius: 14,
  shadowDepth: 28,
};

export const DEFAULT_WEBCAM_OVERLAY: WebcamOverlayConfig = {
  enabled: true,
  shape: "circle",
  x: 0.12,
  y: 0.82,
  sizePct: 22,
  mirror: true,
  borderRadius: 16,
  ringColor: "#DF8457",
  ringWidth: 3,
  shadow: true,
};

export const DEFAULT_SUBTITLE_STYLE: SubtitleStyleConfig = {
  enabled: true,
  preset: "bold-pop",
  fontSize: 44,
  positionY: 0.86,
  textColor: "#FFFFFF",
  accentColor: "#FACC15",
  outlineColor: "#110F0E",
  backgroundColor: "rgba(17, 15, 14, 0.78)",
  uppercase: true,
  maxCharsPerLine: 34,
};

export const DEFAULT_MUSIC_CONFIG: MusicTrackConfig = {
  enabled: false,
  sourceKind: "builtin",
  builtinId: "none",
  fileName: null,
  audioUrl: null,
  audioBlob: null,
  volume: 0.25,
  ducking: 0.35,
  fadeInSec: 1.5,
  fadeOutSec: 2.0,
  offsetSec: 0,
  loop: true,
};

export const DEFAULT_EXPORT_SETTINGS: ExportSettings = {
  format: "mp4",
  resolution: "1080p",
  fps: 30,
  quality: "balanced",
  burnSubtitles: true,
  includeMusic: true,
};
