export interface Point {
  x: number;
  y: number;
}

export type Placement = "auto" | "top" | "bottom" | "left" | "right";
export type Transition = "Fade" | "Zoom" | "Slide";

export interface Hotspot extends Point {
  title: string;
  description: string;
  cta: string;
  placement: Placement;
}

export interface DemoStep {
  id: string;
  name: string;
  src: string;
  width: number;
  height: number;
  dwell: number;
  hotspot: Hotspot | null;
}

export const BACKDROPS = {
  Apricot: ["#f7cbab", "#a45561"],
  Honey: ["#ffe7ab", "#c48247"],
  Rose: ["#f1c5cf", "#896185"],
  Clay: ["#e1baaa", "#885f53"],
} as const;

export interface DemoStyle {
  title: string;
  accent: string;
  backdrop: keyof typeof BACKDROPS;
  chrome: boolean;
  padding: number;
  radius: number;
  spotlight: boolean;
  autoZoom: boolean;
  zoom: number;
  transition: Transition;
}

export const DEFAULT_STYLE: DemoStyle = {
  title: "Product tour",
  accent: "#ffce84",
  backdrop: "Apricot",
  chrome: true,
  padding: 44,
  radius: 15,
  spotlight: true,
  autoZoom: true,
  zoom: 1.25,
  transition: "Fade",
};

export const STAGE_WIDTH = 960;
export const STAGE_HEIGHT = 540;
export const MOTION_SECONDS = 0.65;
export const CALLOUT_WIDTH = 242;
export const CALLOUT_GAP = 21;
export const CALLOUT_MARGIN = 12;

export function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export function createHotspot(point: Point): Hotspot {
  return { ...point, title: "Take a closer look", description: "", cta: "Next", placement: "auto" };
}

export function createStep(name: string, src: string, width: number, height: number): DemoStep {
  return { id: crypto.randomUUID(), name, src, width, height, dwell: 3, hotspot: null };
}

export function moveStep(steps: DemoStep[], index: number, target: number) {
  if (index === target || !steps[index] || !steps[target]) return steps;
  const reordered = [...steps];
  const [step] = reordered.splice(index, 1);
  reordered.splice(target, 0, step);
  return reordered;
}

export function makeTimeline(steps: DemoStep[]) {
  let duration = 0;
  const starts = steps.map(({ dwell }) => {
    const start = duration;
    duration = Math.round((duration + dwell) * 1000) / 1000;
    return start;
  });
  return {
    duration,
    at(time: number) {
      const index = Math.max(0, starts.findLastIndex((start) => start <= time));
      return { index, elapsed: time - (starts[index] ?? 0) };
    },
  };
}
