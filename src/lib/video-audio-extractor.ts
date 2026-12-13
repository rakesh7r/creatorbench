export type Operation = "extract-audio" | "mute-video" | "swap-audio";
export type TrimRange = { start: number; end: number };
export type AudioFormat = { format: "wav" } | { format: "mp3"; bitrate: 192 | 320 };

const INPUT_FORMATS = {
  video: {
    mp4: ["video/mp4"],
    mov: ["video/quicktime"],
    webm: ["video/webm"],
  },
  audio: {
    mp3: ["audio/mpeg", "audio/mp3"],
    wav: ["audio/wav", "audio/wave", "audio/x-wav"],
    m4a: ["audio/mp4", "audio/m4a", "audio/x-m4a"],
  },
};

export function mediaExtension<Kind extends keyof typeof INPUT_FORMATS>(
  file: { name: string; type: string; size: number },
  kind: Kind,
): (keyof (typeof INPUT_FORMATS)[Kind] & string) | undefined {
  if (file.size <= 0) return undefined;
  const formats = INPUT_FORMATS[kind];
  const extension = /\.([^.]+)$/.exec(file.name.toLowerCase())?.[1];
  const match = Object.keys(formats).find((key) => key === extension)
    ?? Object.entries<string[]>(formats).find(([, types]) => types.includes(file.type))?.[0];
  return match as (keyof (typeof INPUT_FORMATS)[Kind] & string) | undefined;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function clampTrim(
  trim: TrimRange,
  duration: number,
  edited: keyof TrimRange = "end",
): TrimRange {
  if (!Number.isFinite(duration) || duration <= 0) return { start: 0, end: 0 };
  const minimum = Math.min(0.01, duration);
  const start = clamp(Number.isFinite(trim.start) ? trim.start : 0, 0, duration - minimum);
  const end = clamp(Number.isFinite(trim.end) ? trim.end : duration, minimum, duration);
  return edited === "start"
    ? { start: Math.min(start, end - minimum), end }
    : { start, end: Math.min(duration, Math.max(start + minimum, end)) };
}

function ffmpegSeconds(seconds: number) {
  return seconds.toFixed(6).replace(/\.?0+$/, "");
}

export function buildExtractAudioArgs(
  input: string,
  output: string,
  settings: AudioFormat,
  trim?: TrimRange,
): string[] {
  const args = ["-abort_on", "empty_output", "-i", input];
  if (trim) {
    const length = trim.end - trim.start;
    if (!Number.isFinite(length) || trim.start < 0 || length < 0.000001) {
      throw new Error("Choose a trim end after the start.");
    }
    args.push("-ss", ffmpegSeconds(trim.start), "-t", ffmpegSeconds(length));
  }
  const codec = settings.format === "wav"
    ? ["-c:a", "pcm_s16le", "-ar", "48000"]
    : ["-c:a", "libmp3lame", "-b:a", `${settings.bitrate}k`];
  return [...args, "-map", "0:a:0", "-vn", ...codec, output];
}

export function buildMuteVideoArgs(input: string, output: string): string[] {
  return ["-i", input, "-map", "0:V:0", "-an", "-c:v", "copy", output];
}

type SwapSettings = { voiceoverVolume: number; duration?: number; delaySec?: number; keepVideo?: boolean } & (
  | { mode: "replace" }
  | { mode: "mix"; originalVolume: number }
);

function volumeGain(percent: number) {
  if (!Number.isFinite(percent)) throw new Error("Choose a volume between 0% and 100%.");
  return clamp(percent, 0, 100) / 100;
}

export function buildSwapAudioArgs(
  video: string,
  voiceover: string,
  output: string,
  settings: SwapSettings,
): string[] {
  const delay = Math.round((settings.delaySec ?? 0) * 1000);
  if (!Number.isFinite(delay) || delay < 0 || (settings.duration && delay >= settings.duration * 1000)) {
    throw new Error("Start the voiceover before the end of the video.");
  }
  const voice = [
    `volume=${volumeGain(settings.voiceoverVolume)}`,
    delay ? `adelay=${delay}:all=1` : "",
    settings.keepVideo ? "apad" : "",
  ].filter(Boolean).join(",");
  const args = ["-i", video, "-i", voiceover, "-map", "0:V:0"];
  if (settings.mode === "mix") {
    const original = volumeGain(settings.originalVolume);
    args.push(
      "-filter_complex",
      `[1:a:0]${voice}[voice];[0:a:0]volume=${original}[original];` +
        "[voice][original]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95:level=false:latency=true[mix]",
      "-map", "[mix]",
    );
  } else {
    args.push("-map", "1:a:0", "-af", voice);
  }
  // The WASM core can mux video past filtered audio EOF with -shortest alone.
  if (settings.duration && Number.isFinite(settings.duration) && settings.duration >= 0.000001) {
    args.push("-t", ffmpegSeconds(settings.duration));
  }
  return [
    ...args,
    "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2",
    "-c:v", "libx264", "-preset", "ultrafast", "-crf", "18", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", output,
  ];
}
