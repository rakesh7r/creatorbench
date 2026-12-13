export type CompressionResolution = "original" | "1080p" | "720p" | "480p";
export type FrameRateLimit = "preset" | "source" | 24 | 30 | 60;
export type CompressionAudioKbps = 0 | 96 | 128;

interface PlatformPreset {
  label: string;
  resolution: CompressionResolution;
  audioKbps: CompressionAudioKbps;
  targetMB?: number;
  videoCeilingKbps?: number;
  fps?: number;
  maxFps?: number;
}

export const SOCIAL_COMPRESSION_PRESETS = {
  discord: {
    label: "Discord 10 MB",
    resolution: "original",
    audioKbps: 96,
    targetMB: 10,
  },
  x: {
    label: "X Crisp 1080p",
    resolution: "1080p",
    audioKbps: 128,
    targetMB: 512,
    videoCeilingKbps: 8_000,
    maxFps: 60,
  },
  instagram: {
    label: "Instagram Reels 1080p30",
    resolution: "1080p",
    audioKbps: 128,
    videoCeilingKbps: 8_000,
    fps: 30,
  },
  tiktok: {
    label: "TikTok 1080p60",
    resolution: "1080p",
    audioKbps: 128,
    videoCeilingKbps: 12_000,
    fps: 60,
  },
  custom: {
    label: "Custom Target MB",
    resolution: "original",
    audioKbps: 128,
    targetMB: 25,
  },
} as const satisfies Record<string, PlatformPreset>;

export type SocialCompressionPreset = keyof typeof SOCIAL_COMPRESSION_PRESETS;

const BYTES_PER_MB = 1_000_000;
const PAYLOAD_FRACTION = 0.95;
export const MIN_VIDEO_KBPS = 100;
const MAX_VIDEO_KBPS = 20_000;

export function computeTargetVideoBitrateKbps(
  targetMB: number,
  durationSec: number,
  audioKbps: number,
): number {
  if (!Number.isFinite(targetMB) || targetMB <= 0 ||
      !Number.isFinite(durationSec) || durationSec <= 0 ||
      !Number.isFinite(audioKbps) || audioKbps < 0) {
    throw new RangeError("Target size and duration must be positive, and audio bitrate must be non-negative.");
  }

  // Leave room for the MP4 container and rate-control variation.
  const payloadKbps = targetMB * BYTES_PER_MB * 8 / 1_000 * PAYLOAD_FRACTION / durationSec;
  return Math.max(MIN_VIDEO_KBPS, Math.min(MAX_VIDEO_KBPS, Math.floor(payloadKbps - audioKbps)));
}

export function estimateOutputBytes(durationSec: number, videoKbps: number, audioKbps: number): number {
  return Math.ceil(durationSec * (videoKbps + audioKbps) * 1_000 / 8 / PAYLOAD_FRACTION);
}

export function getCompressionPlan(
  presetId: SocialCompressionPreset,
  customMB: number,
  durationSec: number,
  sourceBytes: number,
  audioKbps: CompressionAudioKbps,
  reducePercent = 0,
) {
  const preset: PlatformPreset = SOCIAL_COMPRESSION_PRESETS[presetId];
  const targetMB = presetId === "custom" ? customMB : preset.targetMB;
  if (targetMB !== undefined && (!Number.isFinite(targetMB) || targetMB <= 0)) return null;

  if (!Number.isFinite(reducePercent) || reducePercent < 0 || reducePercent >= 100) return null;
  const limit = Math.min(
    targetMB === undefined ? Infinity : Math.floor(targetMB * BYTES_PER_MB),
    reducePercent ? Math.floor(sourceBytes * (100 - reducePercent) / 100) : Infinity,
  );
  const budgetMB = Math.min(sourceBytes, Math.max(1, limit)) / BYTES_PER_MB;
  const videoKbps = Math.min(
    computeTargetVideoBitrateKbps(budgetMB, durationSec, audioKbps),
    preset.videoCeilingKbps ?? MAX_VIDEO_KBPS,
  );
  return {
    videoKbps,
    estimatedBytes: estimateOutputBytes(durationSec, videoKbps, audioKbps),
    maxBytes: Number.isFinite(limit) ? limit : undefined,
  };
}

export function buildCompressionArgs({
  input,
  output,
  presetId,
  resolution,
  audioKbps,
  videoKbps,
  frameRate = "preset",
}: {
  input: string;
  output: string;
  presetId: SocialCompressionPreset;
  resolution?: CompressionResolution;
  audioKbps?: CompressionAudioKbps;
  videoKbps: number;
  frameRate?: FrameRateLimit;
}): string[] {
  const preset: PlatformPreset = SOCIAL_COMPRESSION_PRESETS[presetId];
  const size = resolution ?? preset.resolution;
  const audio = audioKbps ?? preset.audioKbps;
  let filter = "pad=ceil(iw/2)*2:ceil(ih/2)*2";
  if (size !== "original") {
    const [long, short] = size === "1080p" ? [1920, 1080] : size === "720p" ? [1280, 720] : [854, 480];
    filter = [
      `scale=w='min(iw,if(gte(iw,ih),${long},${short}))'`,
      `h='min(ih,if(gte(iw,ih),${short},${long}))'`,
      "force_original_aspect_ratio=decrease",
      "force_divisible_by=2",
    ].join(":");
  }

  const args = [
    "-i", input, "-map", "0:V:0",
    "-vf", filter,
    "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p",
    "-b:v", `${videoKbps}k`, "-maxrate", `${videoKbps}k`, "-bufsize", `${videoKbps * 2}k`,
  ];
  if (frameRate === "preset") {
    if (preset.fps) args.push("-r", String(preset.fps));
    if (preset.maxFps) args.push("-fpsmax", String(preset.maxFps));
  } else if (typeof frameRate === "number") {
    args.push("-fpsmax", String(frameRate));
  }
  if (audio) {
    args.push("-map", "0:a:0?", "-c:a", "aac", "-b:a", `${audio}k`, "-ac", "2");
  } else {
    args.push("-an");
  }
  args.push("-map_metadata", "-1", "-movflags", "+faststart", output);
  return args;
}

export function formatSizeSavings(originalBytes: number, compressedBytes: number): string {
  if (originalBytes <= 0) return "—";
  const percent = Math.round(Math.abs(originalBytes - compressedBytes) / originalBytes * 1_000) / 10;
  if (percent === 0) return "0% change";
  return `${percent}% ${compressedBytes < originalBytes ? "smaller" : "larger"}`;
}
