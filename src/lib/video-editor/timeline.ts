import type {
  ClipSegment,
  MouseTrackPoint,
  ZoomKeyframe,
} from "@/types/video-editor";

export interface MappedSourceTime {
  segment: ClipSegment;
  segmentIndex: number;
  sourceTime: number;
  speed: number;
}

export interface EvaluatedZoom {
  scale: number;
  targetX: number;
  targetY: number;
}

export interface SegmentOutputRange {
  segment: ClipSegment;
  index: number;
  outputStart: number;
  outputEnd: number;
  outputDuration: number;
}

export const TIMELINE_SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3] as const;

const MIN_SPEED = 0.5;
const MAX_SPEED = 3.0;
const MIN_VOLUME = 0;
const MAX_VOLUME = 1.5;
const MIN_SEGMENT_SOURCE_DURATION = 0.15;
const MIN_SPLIT_OUTPUT_MARGIN = 0.1;
const MIN_ZOOM_SCALE = 1.2;
const MAX_ZOOM_SCALE = 3.0;
const MIN_ZOOM_EASE_SEC = 0.15;
const MAX_ZOOM_EASE_SEC = 0.8;
const DEFAULT_ZOOM_DURATION = 2.2;
const ZOOM_LEAD_IN_SEC = 0.45;
const ZOOM_CLUSTER_GAP_SEC = 1.2;
const ZOOM_MIN_GAP_SEC = 0.15;
const MIN_ZOOM_DURATION = 0.6;

let fallbackIdCounter = 0;

export function createTimelineId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  fallbackIdCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${fallbackIdCounter}`;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function roundTime(sec: number): number {
  return Math.round(sec * 1000) / 1000;
}

function sanitizeSpeed(speed: number): number {
  if (!Number.isFinite(speed) || speed <= 0) return 1;
  return clamp(speed, MIN_SPEED, MAX_SPEED);
}

function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Computes the output playback duration of a single clip segment in seconds:
 * `(sourceEnd - sourceStart) / speed`.
 */
export function getSegmentOutputDuration(seg: ClipSegment): number {
  const sourceSpan = Math.max(0, seg.sourceEnd - seg.sourceStart);
  const speed = sanitizeSpeed(seg.speed);
  return sourceSpan / speed;
}

/**
 * Computes the total output timeline duration across all segments in seconds.
 */
export function getTotalOutputDuration(segments: ClipSegment[]): number {
  let total = 0;
  for (const seg of segments) {
    total += getSegmentOutputDuration(seg);
  }
  return total;
}

/**
 * Computes the output start/end ranges for every segment in order.
 */
export function getSegmentOutputRanges(segments: ClipSegment[]): SegmentOutputRange[] {
  const ranges: SegmentOutputRange[] = [];
  let cursor = 0;
  for (let i = 0; i < segments.length; i += 1) {
    const segment = segments[i];
    const outputDuration = getSegmentOutputDuration(segment);
    const outputStart = cursor;
    const outputEnd = cursor + outputDuration;
    ranges.push({
      segment,
      index: i,
      outputStart,
      outputEnd,
      outputDuration,
    });
    cursor = outputEnd;
  }
  return ranges;
}

/**
 * Maps a time on the output timeline to its corresponding source media segment and timestamp.
 */
export function mapOutputTimeToSource(
  outputTime: number,
  segments: ClipSegment[]
): MappedSourceTime | null {
  if (segments.length === 0) return null;

  const totalDuration = getTotalOutputDuration(segments);
  const clampedOutput = clamp(outputTime, 0, totalDuration);

  let cursor = 0;
  for (let i = 0; i < segments.length; i += 1) {
    const segment = segments[i];
    const speed = sanitizeSpeed(segment.speed);
    const segDuration = getSegmentOutputDuration(segment);
    const segEnd = cursor + segDuration;
    const isLast = i === segments.length - 1;

    if (clampedOutput < segEnd || isLast) {
      const localOutput = clamp(clampedOutput - cursor, 0, segDuration);
      const sourceTime = clamp(
        segment.sourceStart + localOutput * speed,
        segment.sourceStart,
        segment.sourceEnd
      );
      return {
        segment,
        segmentIndex: i,
        sourceTime,
        speed,
      };
    }
    cursor = segEnd;
  }

  return null;
}

/**
 * Maps a source media timestamp back to the output timeline, or returns null
 * if that source timestamp is not covered by any active segment.
 */
export function mapSourceTimeToOutput(
  sourceTime: number,
  segments: ClipSegment[]
): number | null {
  if (!Number.isFinite(sourceTime) || segments.length === 0) return null;

  let cursor = 0;
  for (const segment of segments) {
    const speed = sanitizeSpeed(segment.speed);
    if (sourceTime >= segment.sourceStart && sourceTime <= segment.sourceEnd) {
      return cursor + (sourceTime - segment.sourceStart) / speed;
    }
    cursor += getSegmentOutputDuration(segment);
  }

  return null;
}

/**
 * Splits the segment containing `outputTime` into two adjacent segments.
 * Returns the original array unchanged if `outputTime` is too close to a cut boundary.
 */
export function splitSegmentAtOutputTime(
  segments: ClipSegment[],
  outputTime: number
): ClipSegment[] {
  const mapped = mapOutputTimeToSource(outputTime, segments);
  if (!mapped) return segments;

  const { segment, segmentIndex, sourceTime, speed } = mapped;
  const leftOutputDuration = (sourceTime - segment.sourceStart) / speed;
  const rightOutputDuration = (segment.sourceEnd - sourceTime) / speed;
  const leftSourceDuration = sourceTime - segment.sourceStart;
  const rightSourceDuration = segment.sourceEnd - sourceTime;

  if (
    leftOutputDuration < MIN_SPLIT_OUTPUT_MARGIN ||
    rightOutputDuration < MIN_SPLIT_OUTPUT_MARGIN ||
    leftSourceDuration < MIN_SEGMENT_SOURCE_DURATION ||
    rightSourceDuration < MIN_SEGMENT_SOURCE_DURATION
  ) {
    return segments;
  }

  const splitPoint = roundTime(sourceTime);
  const leftSegment: ClipSegment = {
    ...segment,
    sourceEnd: splitPoint,
  };
  const rightSegment: ClipSegment = {
    ...segment,
    id: createTimelineId("seg"),
    sourceStart: splitPoint,
  };

  return [
    ...segments.slice(0, segmentIndex),
    leftSegment,
    rightSegment,
    ...segments.slice(segmentIndex + 1),
  ];
}

/**
 * Removes a segment by id. Never deletes the last remaining segment.
 */
export function deleteSegmentById(
  segments: ClipSegment[],
  id: string
): ClipSegment[] {
  if (segments.length <= 1) return segments;
  const next = segments.filter((seg) => seg.id !== id);
  return next.length > 0 ? next : segments;
}

/**
 * Updates a segment by id with safe bounds clamping for speed, volume, and trim points.
 */
export function updateSegment(
  segments: ClipSegment[],
  id: string,
  patch: Partial<ClipSegment>
): ClipSegment[] {
  return segments.map((seg) => {
    if (seg.id !== id) return seg;

    const nextSpeed =
      patch.speed !== undefined ? sanitizeSpeed(patch.speed) : seg.speed;
    const nextVolume =
      patch.volume !== undefined
        ? clamp(patch.volume, MIN_VOLUME, MAX_VOLUME)
        : seg.volume;

    let nextStart =
      patch.sourceStart !== undefined
        ? Math.max(0, roundTime(patch.sourceStart))
        : seg.sourceStart;
    let nextEnd =
      patch.sourceEnd !== undefined
        ? Math.max(0, roundTime(patch.sourceEnd))
        : seg.sourceEnd;

    if (nextEnd - nextStart < MIN_SEGMENT_SOURCE_DURATION) {
      if (patch.sourceStart !== undefined && patch.sourceEnd === undefined) {
        nextStart = Math.max(0, roundTime(nextEnd - MIN_SEGMENT_SOURCE_DURATION));
      } else {
        nextEnd = roundTime(nextStart + MIN_SEGMENT_SOURCE_DURATION);
      }
    }

    return {
      ...seg,
      ...patch,
      id: seg.id,
      speed: nextSpeed,
      volume: nextVolume,
      sourceStart: nextStart,
      sourceEnd: nextEnd,
    };
  });
}

interface MappedClick {
  outputTime: number;
  x: number;
  y: number;
}

interface ClickCluster {
  firstTime: number;
  lastTime: number;
  sumX: number;
  sumY: number;
  count: number;
}

/**
 * Converts recorded mouse click clusters into smooth, non-overlapping ~2.2s zoom keyframes
 * mapped onto the current output timeline.
 */
export function generateZoomKeyframesFromMouse(
  mouseTrack: MouseTrackPoint[],
  segments: ClipSegment[],
  defaultScale = 1.85
): ZoomKeyframe[] {
  const totalDuration = getTotalOutputDuration(segments);
  if (mouseTrack.length === 0 || totalDuration < MIN_ZOOM_DURATION) {
    return [];
  }

  const clampedScale = roundTime(clamp(defaultScale, MIN_ZOOM_SCALE, MAX_ZOOM_SCALE));
  const mappedClicks: MappedClick[] = [];

  for (const point of mouseTrack) {
    if (!point.clicked) continue;
    const outputTime = mapSourceTimeToOutput(point.time, segments);
    if (outputTime === null) continue;
    mappedClicks.push({
      outputTime,
      x: clamp(point.x, 0, 1),
      y: clamp(point.y, 0, 1),
    });
  }

  if (mappedClicks.length === 0) return [];

  mappedClicks.sort((a, b) => a.outputTime - b.outputTime);

  const clusters: ClickCluster[] = [];
  for (const click of mappedClicks) {
    const current = clusters[clusters.length - 1];
    if (
      current &&
      click.outputTime - current.lastTime <= ZOOM_CLUSTER_GAP_SEC &&
      click.outputTime - current.firstTime <= DEFAULT_ZOOM_DURATION
    ) {
      current.lastTime = click.outputTime;
      current.sumX += click.x;
      current.sumY += click.y;
      current.count += 1;
    } else {
      clusters.push({
        firstTime: click.outputTime,
        lastTime: click.outputTime,
        sumX: click.x,
        sumY: click.y,
        count: 1,
      });
    }
  }

  const keyframes: ZoomKeyframe[] = [];

  for (const cluster of clusters) {
    const rawStart = Math.max(0, cluster.firstTime - ZOOM_LEAD_IN_SEC);
    const desiredEnd = Math.max(
      rawStart + DEFAULT_ZOOM_DURATION,
      cluster.lastTime + 0.75
    );
    let startTime = rawStart;
    let endTime = Math.min(totalDuration, desiredEnd);

    const prev = keyframes[keyframes.length - 1];
    if (prev && startTime < prev.endTime + ZOOM_MIN_GAP_SEC) {
      startTime = prev.endTime + ZOOM_MIN_GAP_SEC;
      endTime = Math.min(totalDuration, startTime + DEFAULT_ZOOM_DURATION);
    }

    const duration = endTime - startTime;
    if (duration < MIN_ZOOM_DURATION) continue;

    const easeSec = roundTime(
      clamp(Math.min(0.35, duration * 0.25), MIN_ZOOM_EASE_SEC, MAX_ZOOM_EASE_SEC)
    );

    keyframes.push({
      id: createTimelineId("zoom"),
      startTime: roundTime(startTime),
      endTime: roundTime(endTime),
      scale: clampedScale,
      targetX: roundTime(clamp(cluster.sumX / cluster.count, 0.05, 0.95)),
      targetY: roundTime(clamp(cluster.sumY / cluster.count, 0.05, 0.95)),
      easeSec,
    });
  }

  return keyframes;
}

/**
 * Evaluates the active zoom transform at `outputTime` using smooth cubic ease-in-out
 * interpolation between `1.0` and `kf.scale`.
 */
export function evaluateZoomAtTime(
  outputTime: number,
  keyframes: ZoomKeyframe[]
): EvaluatedZoom {
  const neutral: EvaluatedZoom = { scale: 1, targetX: 0.5, targetY: 0.5 };
  if (!Number.isFinite(outputTime) || keyframes.length === 0) {
    return neutral;
  }

  let best: EvaluatedZoom | null = null;

  for (const kf of keyframes) {
    if (outputTime < kf.startTime || outputTime > kf.endTime) continue;

    const duration = kf.endTime - kf.startTime;
    if (duration <= 0) continue;

    const targetScale = clamp(kf.scale, 1, MAX_ZOOM_SCALE);
    const effectiveEase = Math.max(
      0.001,
      Math.min(clamp(kf.easeSec, MIN_ZOOM_EASE_SEC, MAX_ZOOM_EASE_SEC), duration / 2)
    );
    const localTime = outputTime - kf.startTime;

    let weight = 1;
    if (localTime < effectiveEase) {
      weight = easeInOutCubic(localTime / effectiveEase);
    } else if (localTime > duration - effectiveEase) {
      weight = easeInOutCubic((duration - localTime) / effectiveEase);
    }

    const scale = 1 + (targetScale - 1) * weight;
    if (!best || scale > best.scale) {
      best = {
        scale,
        targetX: clamp(kf.targetX, 0, 1),
        targetY: clamp(kf.targetY, 0, 1),
      };
    }
  }

  return best ?? neutral;
}

/**
 * Formats seconds as `mm:ss.t` (e.g. `01:05.3`).
 */
export function formatTimelineClock(sec: number): string {
  const safe = Number.isFinite(sec) && sec > 0 ? sec : 0;
  const totalTenths = Math.round(safe * 10);
  const tenths = totalTenths % 10;
  const totalSeconds = Math.floor(totalTenths / 10);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${tenths}`;
}
