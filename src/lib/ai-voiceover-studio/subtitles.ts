import { formatSrtTimestamp, formatVttTimestamp } from "@/lib/auto-caption-studio";
import { SAMPLE_RATE, type SceneTiming } from "./timeline";

export function encodeSubtitles(scenes: SceneTiming[], format: "srt" | "vtt") {
  const isVtt = format === "vtt";
  const timestamp = isVtt ? formatVttTimestamp : formatSrtTimestamp;
  const cues = scenes.map(({ text, startSample, endSample }, index) => {
    let caption = text.trim().replace(/\s+/g, " ");
    if (isVtt) {
      caption = caption.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    }
    return [
      ...(isVtt ? [] : [String(index + 1)]),
      `${timestamp(startSample / SAMPLE_RATE)} --> ${timestamp(endSample / SAMPLE_RATE)}`,
      caption,
    ].join("\n");
  });
  return new Blob([isVtt ? "WEBVTT\n\n" : "", cues.join("\n\n"), "\n"], {
    type: isVtt ? "text/vtt;charset=utf-8" : "application/x-subrip;charset=utf-8",
  });
}
