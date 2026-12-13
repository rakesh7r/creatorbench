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

export function serializeTour(steps: DemoStep[], style: DemoStyle) {
  return JSON.stringify({ format: "localkit-tour", version: 1, style, steps });
}

function inRange(n: unknown, min: number, max: number): n is number {
  return typeof n === "number" && n >= min && n <= max;
}

export function parseTour(json: string): { steps: DemoStep[]; style: DemoStyle } {
  const project = JSON.parse(json);
  const invalid = new Error("Choose a LocalKit tour project saved with Save project.");
  if (project?.format !== "localkit-tour" || project.version !== 1 ||
      !Array.isArray(project.steps) || !project.steps.length) throw invalid;
  const style: DemoStyle = project.style;
  if (typeof style?.title !== "string" || typeof style.accent !== "string" ||
      !/^#[0-9a-f]{6}$/i.test(style.accent) || !Object.keys(BACKDROPS).includes(style.backdrop) ||
      !["Fade", "Zoom", "Slide"].includes(style.transition) ||
      ![style.chrome, style.spotlight, style.autoZoom].every((value) => typeof value === "boolean") ||
      !inRange(style.padding, 0, 105) || !inRange(style.radius, 0, 36) || !inRange(style.zoom, 1, 2.2)) throw invalid;

  const steps = project.steps.map((step: DemoStep) => {
    if (typeof step?.name !== "string" || typeof step.src !== "string" ||
        !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(step.src) ||
        !inRange(step.dwell, 1.5, 8) || !inRange(step.width, 1, 3840) || !inRange(step.height, 1, 3840)) throw invalid;
    const pin = step.hotspot;
    if (pin !== null && (!inRange(pin?.x, 0, 1) || !inRange(pin?.y, 0, 1) ||
        !["auto", "top", "bottom", "left", "right"].includes(pin.placement) ||
        ![pin.title, pin.description, pin.cta].every((value) => typeof value === "string"))) throw invalid;
    return { ...createStep(step.name, step.src, step.width, step.height), dwell: step.dwell, hotspot: pin };
  });
  return { steps, style };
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
