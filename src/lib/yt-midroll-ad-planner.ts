export const MIN_MIDROLL_SECONDS = 8 * 60;
export const MAX_VIDEO_SECONDS = 12 * 60 * 60;
export const INTRO_SECONDS = 60;
export const OUTRO_SECONDS = 30;

export const MIDROLL_STRATEGIES = [
  { label: "Conservative", spacing: 240 },
  { label: "Balanced", spacing: 150 },
  { label: "Revenue-Max", spacing: 90 },
] as const;

export type MidrollSpacing = (typeof MIDROLL_STRATEGIES)[number]["spacing"];

export function isMidrollEligible(duration: number): boolean {
  return Number.isFinite(duration) && duration >= MIN_MIDROLL_SECONDS;
}

export function canPlaceMidroll(seconds: number, duration: number): boolean {
  return isMidrollEligible(duration) && Number.isInteger(seconds) &&
    seconds >= INTRO_SECONDS && seconds <= duration - OUTRO_SECONDS;
}

export function suggestMidrollSlots(
  duration: number,
  spacing: MidrollSpacing,
  markers: readonly number[] = [],
): number[] {
  if (!isMidrollEligible(duration) || duration > MAX_VIDEO_SECONDS) return [];

  const transitions = markers.filter((seconds) => canPlaceMidroll(seconds, duration)).sort((a, b) => a - b);
  const snapWindow = Math.min(30, Math.floor(spacing / 4));
  const slots: number[] = [];
  let markerIndex = 0;

  for (let target: number = spacing; canPlaceMidroll(target, duration); target += spacing) {
    while (markerIndex < transitions.length && transitions[markerIndex] < target - snapWindow) markerIndex++;

    let nearest = target;
    let distance = snapWindow + 1;
    while (markerIndex < transitions.length && transitions[markerIndex] <= target + snapWindow) {
      const marker = transitions[markerIndex++];
      const gap = Math.abs(marker - target);
      if (gap < distance) {
        nearest = marker;
        distance = gap;
      }
    }
    slots.push(nearest);
  }
  return slots;
}

export function formatMidrollTime(seconds: number): string {
  const minutes = String(Math.floor(seconds / 60)).padStart(2, "0");
  return `${minutes}:${String(Math.floor(seconds) % 60).padStart(2, "0")}`;
}

function sortSlots(slots: readonly number[]): number[] {
  return [...new Set(slots)].sort((a, b) => a - b);
}

export function formatMidrollList(slots: readonly number[]): string {
  return sortSlots(slots).map(formatMidrollTime).join("\n");
}

export function midrollPlacementLabel(seconds: number, markers: ReadonlySet<number>): "Natural Pause" | "Check Transition" {
  return markers.has(seconds) ? "Natural Pause" : "Check Transition";
}

export function formatMidrollCsv(slots: readonly number[], markers: ReadonlySet<number>): string {
  const rows = sortSlots(slots).map((seconds) =>
    `${formatMidrollTime(seconds)},${seconds},${midrollPlacementLabel(seconds, markers)}`
  );
  return ["Timestamp,Seconds,Placement", ...rows, ""].join("\r\n");
}

// Each CMX 3600 event is a one-frame cue at the slot's elapsed time, at 30 fps.
export function formatMidrollEdl(slots: readonly number[]): string {
  const events = sortSlots(slots).map((seconds, index) => {
    const hours = String(Math.floor(seconds / 3600)).padStart(2, "0");
    const timecode = `${hours}:${formatMidrollTime(seconds % 3600)}`;
    const event = String(index + 1).padStart(3, "0");
    return `${event}  AX       V     C        ${timecode}:00 ${timecode}:01 ${timecode}:00 ${timecode}:01\n* FROM CLIP NAME: Mid-roll ${event}`;
  });
  return ["TITLE: YouTube Mid-Roll Slots", "FCM: NON-DROP FRAME", "", ...events, ""].join("\n");
}
