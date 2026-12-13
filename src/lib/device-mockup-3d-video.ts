export type DeviceModelId =
  | "iphone-16-pro"
  | "macbook-pro"
  | "ipad-pro"
  | "macos-browser";

export type DeviceFinishId =
  | "natural-titanium"
  | "black-titanium"
  | "desert-titanium"
  | "silver"
  | "space-black";

export type AspectRatioId = "16:9" | "9:16" | "1:1" | "4:5";

export type EasingName =
  | "linear"
  | "easeInOutCubic"
  | "easeOutExpo"
  | "springSmooth";

export type CameraPresetId =
  | "apple-keynote-reveal"
  | "hero-orbit-pan"
  | "floating-levitate"
  | "dramatic-spin-in"
  | "feature-zoom-in"
  | "isometric-glide"
  | "editorial-tilt"
  | "custom";

export type BackdropMode = "mesh" | "solid" | "transparent" | "image";
export type ScreenFitMode = "cover" | "contain";
export type OverlayPosition = "top" | "bottom";
export type OverlayTone = "auto" | "light" | "dark";
export type ExportFps = 30 | 60;
export type ExportQuality = "balanced" | "studio";
export type StillResolutionTier = "2k" | "4k";

export interface CameraPose {
  /** Pitch rotation in degrees (tilting top/bottom toward viewer). */
  rotX: number;
  /** Yaw rotation in degrees (turning left/right). */
  rotY: number;
  /** Roll rotation in degrees (clockwise/counterclockwise tilt). */
  rotZ: number;
  /** Uniform zoom scale multiplier (0.45..2.4). */
  scale: number;
  /** Horizontal offset in normalized stage units (-0.6..0.6). */
  posX: number;
  /** Vertical offset in normalized stage units (-0.6..0.6). */
  posY: number;
  /** Specular glass reflection sweep position (-1.5..1.5). */
  lightSweep: number;
}

export interface CameraKeyframe {
  /** Timestamp in seconds along the clip timeline. */
  timeSec: number;
  pose: CameraPose;
  /** Easing curve applied when arriving at this keyframe from the previous one. */
  easing: EasingName;
}

export interface NormalizedKeyframe {
  /** Normalized progress in [0, 1]. */
  t: number;
  pose: CameraPose;
  easing: EasingName;
}

export interface CameraPresetDefinition {
  id: CameraPresetId;
  label: string;
  tagline: string;
  defaultDurationSec: number;
  keyframes: NormalizedKeyframe[];
}

export interface DeviceFinishSpec {
  id: DeviceFinishId;
  label: string;
  shortLabel: string;
  swatch: string;
  /** Linear-ish RGB [0..1] for metallic chassis base color. */
  chassisRgb: [number, number, number];
  /** RGB [0..1] for chamfered bevel highlight tint. */
  bevelRgb: [number, number, number];
  /** RGB [0..1] for dark glass/bezel surround. */
  bezelRgb: [number, number, number];
  /** RGB [0..1] for secondary metallic hardware (base deck / buttons). */
  accentRgb: [number, number, number];
  /** Metallic shininess factor [0..1]. */
  metalness: number;
  /** Browser titlebar theme when rendering macOS Browser. */
  browserDark: boolean;
}

export interface DeviceHardwareSpec {
  id: DeviceModelId;
  label: string;
  shortLabel: string;
  /** World-space chassis bounding width. */
  width: number;
  /** World-space chassis bounding height. */
  height: number;
  /** World-space chassis extrusion depth. */
  depth: number;
  /** Screen pixel canvas dimensions used for crisp texture rendering. */
  screenWidth: number;
  screenHeight: number;
  /** Allowed hardware finishes for this model. */
  finishes: DeviceFinishId[];
  defaultFinish: DeviceFinishId;
}

export interface StudioMeshBackdrop {
  id: string;
  label: string;
  baseHex: string;
  isLight: boolean;
  orbs: Array<{
    x: number;
    y: number;
    radius: number;
    color: string;
  }>;
  previewCss: string;
}

export interface LaunchOverlayConfig {
  enabled: boolean;
  kicker: string;
  headline: string;
  subtitle: string;
  position: OverlayPosition;
  tone: OverlayTone;
  revealDelaySec: number;
}

export interface StudioPresetState {
  version: 1;
  device: DeviceModelId;
  finish: DeviceFinishId;
  aspect: AspectRatioId;
  presetId: CameraPresetId;
  durationSec: number;
  screenStartSec: number;
  holdScreenEnd: boolean;
  fps: ExportFps;
  quality: ExportQuality;
  customPoses: [CameraPose, CameraPose, CameraPose];
  customEasing: EasingName;
  backdropMode: BackdropMode;
  meshBackdropId: string;
  solidColor: string;
  bgBlur: number;
  bgDim: number;
  shadowSoftness: number;
  sheenIntensity: number;
  filmGrain: number;
  screenFit: ScreenFitMode;
  browserUrl: string;
  overlay: LaunchOverlayConfig;
}

export type Vec3 = [number, number, number];
/** Column-major 4x4 transformation matrix (OpenGL / WebGL2 layout). */
export type Mat4 = Float32Array;

export interface ProjectedPoint {
  x: number;
  y: number;
  /** Normalized device coordinate depth [-1, 1] (smaller is closer to camera). */
  ndcZ: number;
  /** Homogeneous clip-space W (> 0 means in front of camera). */
  w: number;
}

/* -------------------------------------------------------------------------- */
/*                               Hardware Specs                               */
/* -------------------------------------------------------------------------- */

export const DEVICE_FINISH_SPECS: Record<DeviceFinishId, DeviceFinishSpec> = {
  "natural-titanium": {
    id: "natural-titanium",
    label: "Natural Titanium",
    shortLabel: "Natural Ti",
    swatch: "#B5AFA6",
    chassisRgb: [0.64, 0.61, 0.57],
    bevelRgb: [0.89, 0.87, 0.83],
    bezelRgb: [0.06, 0.06, 0.065],
    accentRgb: [0.74, 0.71, 0.67],
    metalness: 0.86,
    browserDark: false,
  },
  "black-titanium": {
    id: "black-titanium",
    label: "Black Titanium",
    shortLabel: "Black Ti",
    swatch: "#2B2A29",
    chassisRgb: [0.16, 0.16, 0.165],
    bevelRgb: [0.42, 0.41, 0.40],
    bezelRgb: [0.04, 0.04, 0.045],
    accentRgb: [0.24, 0.24, 0.25],
    metalness: 0.82,
    browserDark: true,
  },
  "desert-titanium": {
    id: "desert-titanium",
    label: "Desert Titanium",
    shortLabel: "Desert Ti",
    swatch: "#C9B093",
    chassisRgb: [0.73, 0.62, 0.50],
    bevelRgb: [0.95, 0.87, 0.77],
    bezelRgb: [0.055, 0.05, 0.048],
    accentRgb: [0.81, 0.70, 0.58],
    metalness: 0.88,
    browserDark: false,
  },
  silver: {
    id: "silver",
    label: "Silver",
    shortLabel: "Silver",
    swatch: "#D8DADF",
    chassisRgb: [0.77, 0.79, 0.81],
    bevelRgb: [0.96, 0.97, 0.99],
    bezelRgb: [0.06, 0.062, 0.068],
    accentRgb: [0.84, 0.85, 0.87],
    metalness: 0.9,
    browserDark: false,
  },
  "space-black": {
    id: "space-black",
    label: "Space Black",
    shortLabel: "Space Black",
    swatch: "#1F2024",
    chassisRgb: [0.13, 0.135, 0.15],
    bevelRgb: [0.36, 0.37, 0.41],
    bezelRgb: [0.035, 0.036, 0.042],
    accentRgb: [0.2, 0.21, 0.23],
    metalness: 0.85,
    browserDark: true,
  },
};

export const DEVICE_HARDWARE_SPECS: Record<DeviceModelId, DeviceHardwareSpec> = {
  "iphone-16-pro": {
    id: "iphone-16-pro",
    label: "iPhone 16 Pro",
    shortLabel: "iPhone 16 Pro",
    width: 0.96,
    height: 1.98,
    depth: 0.115,
    screenWidth: 960,
    screenHeight: 2080,
    finishes: [
      "natural-titanium",
      "black-titanium",
      "desert-titanium",
      "silver",
    ],
    defaultFinish: "natural-titanium",
  },
  "macbook-pro": {
    id: "macbook-pro",
    label: "MacBook Pro",
    shortLabel: "MacBook Pro",
    width: 2.36,
    height: 1.56,
    depth: 1.54,
    screenWidth: 1600,
    screenHeight: 1030,
    finishes: ["space-black", "silver"],
    defaultFinish: "space-black",
  },
  "ipad-pro": {
    id: "ipad-pro",
    label: "iPad Pro",
    shortLabel: "iPad Pro",
    width: 2.02,
    height: 1.46,
    depth: 0.075,
    screenWidth: 1600,
    screenHeight: 1152,
    finishes: ["space-black", "silver"],
    defaultFinish: "space-black",
  },
  "macos-browser": {
    id: "macos-browser",
    label: "macOS Browser",
    shortLabel: "macOS Browser",
    width: 2.16,
    height: 1.42,
    depth: 0.068,
    screenWidth: 1680,
    screenHeight: 1104,
    finishes: ["space-black", "silver"],
    defaultFinish: "space-black",
  },
};

export function getDeviceFinishes(device: DeviceModelId): DeviceFinishSpec[] {
  const spec = DEVICE_HARDWARE_SPECS[device];
  return spec.finishes.map((id) => DEVICE_FINISH_SPECS[id]);
}

export function resolveDeviceFinish(
  device: DeviceModelId,
  preferred: DeviceFinishId,
): DeviceFinishId {
  const spec = DEVICE_HARDWARE_SPECS[device];
  if (spec.finishes.includes(preferred)) return preferred;
  if (
    preferred === "black-titanium" &&
    spec.finishes.includes("space-black")
  ) {
    return "space-black";
  }
  if (
    preferred === "space-black" &&
    spec.finishes.includes("black-titanium")
  ) {
    return "black-titanium";
  }
  return spec.defaultFinish;
}

/* -------------------------------------------------------------------------- */
/*                               Studio Backdrops                             */
/* -------------------------------------------------------------------------- */

export const STUDIO_MESH_BACKDROPS: StudioMeshBackdrop[] = [
  {
    id: "obsidian-ember",
    label: "Obsidian Ember",
    baseHex: "#0E0C0B",
    isLight: false,
    orbs: [
      { x: 0.22, y: 0.24, radius: 0.62, color: "rgba(223, 132, 87, 0.42)" },
      { x: 0.82, y: 0.78, radius: 0.58, color: "rgba(138, 72, 46, 0.36)" },
      { x: 0.68, y: 0.2, radius: 0.44, color: "rgba(255, 214, 178, 0.14)" },
    ],
    previewCss:
      "radial-gradient(circle at 22% 24%, rgba(223,132,87,0.58), transparent 60%), radial-gradient(circle at 82% 78%, rgba(138,72,46,0.48), transparent 60%), #0E0C0B",
  },
  {
    id: "midnight-titanium",
    label: "Midnight Titanium",
    baseHex: "#090D16",
    isLight: false,
    orbs: [
      { x: 0.2, y: 0.18, radius: 0.65, color: "rgba(74, 118, 198, 0.44)" },
      { x: 0.84, y: 0.76, radius: 0.56, color: "rgba(116, 84, 186, 0.34)" },
      { x: 0.52, y: 0.48, radius: 0.52, color: "rgba(155, 210, 255, 0.12)" },
    ],
    previewCss:
      "radial-gradient(circle at 20% 18%, rgba(74,118,198,0.56), transparent 60%), radial-gradient(circle at 84% 76%, rgba(116,84,186,0.45), transparent 60%), #090D16",
  },
  {
    id: "champagne-silk",
    label: "Champagne Silk",
    baseHex: "#EFE9E1",
    isLight: true,
    orbs: [
      { x: 0.24, y: 0.22, radius: 0.66, color: "rgba(240, 200, 165, 0.55)" },
      { x: 0.8, y: 0.78, radius: 0.62, color: "rgba(204, 188, 174, 0.52)" },
      { x: 0.72, y: 0.18, radius: 0.48, color: "rgba(255, 252, 248, 0.85)" },
    ],
    previewCss:
      "radial-gradient(circle at 24% 22%, rgba(240,200,165,0.72), transparent 62%), radial-gradient(circle at 80% 78%, rgba(204,188,174,0.68), transparent 60%), #EFE9E1",
  },
  {
    id: "deep-aurora",
    label: "Deep Aurora",
    baseHex: "#081214",
    isLight: false,
    orbs: [
      { x: 0.18, y: 0.78, radius: 0.62, color: "rgba(52, 168, 154, 0.40)" },
      { x: 0.8, y: 0.22, radius: 0.64, color: "rgba(88, 114, 218, 0.40)" },
      { x: 0.5, y: 0.42, radius: 0.46, color: "rgba(169, 232, 206, 0.14)" },
    ],
    previewCss:
      "radial-gradient(circle at 18% 78%, rgba(52,168,154,0.55), transparent 60%), radial-gradient(circle at 80% 22%, rgba(88,114,218,0.52), transparent 60%), #081214",
  },
  {
    id: "rose-studio",
    label: "Noir Copper",
    baseHex: "#150D12",
    isLight: false,
    orbs: [
      { x: 0.26, y: 0.26, radius: 0.64, color: "rgba(216, 102, 126, 0.40)" },
      { x: 0.78, y: 0.74, radius: 0.58, color: "rgba(226, 152, 92, 0.36)" },
      { x: 0.62, y: 0.18, radius: 0.42, color: "rgba(255, 224, 210, 0.14)" },
    ],
    previewCss:
      "radial-gradient(circle at 26% 26%, rgba(216,102,126,0.55), transparent 60%), radial-gradient(circle at 78% 74%, rgba(226,152,92,0.50), transparent 60%), #150D12",
  },
  {
    id: "frost-studio",
    label: "Frost Keynote",
    baseHex: "#E6ECF3",
    isLight: true,
    orbs: [
      { x: 0.22, y: 0.2, radius: 0.68, color: "rgba(196, 216, 245, 0.68)" },
      { x: 0.82, y: 0.8, radius: 0.62, color: "rgba(214, 204, 236, 0.52)" },
      { x: 0.5, y: 0.4, radius: 0.52, color: "rgba(255, 255, 255, 0.82)" },
    ],
    previewCss:
      "radial-gradient(circle at 22% 20%, rgba(196,216,245,0.8), transparent 62%), radial-gradient(circle at 82% 80%, rgba(214,204,236,0.65), transparent 60%), #E6ECF3",
  },
];

export const SOLID_BACKDROP_SWATCHES = [
  { label: "Studio Black", hex: "#0D0C0B" },
  { label: "Warm Charcoal", hex: "#1B1816" },
  { label: "Deep Slate", hex: "#111622" },
  { label: "Studio White", hex: "#F5F3EF" },
  { label: "Warm Paper", hex: "#EAE3DA" },
] as const;

export function getMeshBackdropById(id: string): StudioMeshBackdrop {
  return (
    STUDIO_MESH_BACKDROPS.find((item) => item.id === id) ??
    STUDIO_MESH_BACKDROPS[0]
  );
}

/* -------------------------------------------------------------------------- */
/*                               Easing Functions                             */
/* -------------------------------------------------------------------------- */

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function easeLinear(t: number): number {
  return clamp(t, 0, 1);
}

export function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutExpo(t: number): number {
  const x = clamp(t, 0, 1);
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return 1 - Math.pow(2, -10 * x);
}

/**
 * Smooth studio spring response: brisk acceleration with subtle organic
 * settling (tiny ~2.5% peak overshoot) normalized so f(0)=0 and f(1)=1.
 */
export function springSmooth(t: number): number {
  const x = clamp(t, 0, 1);
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const damping = 7.2;
  const omega = 6.4;
  const raw = (u: number) =>
    1 - Math.exp(-damping * u) * (Math.cos(omega * u) + (damping / omega) * Math.sin(omega * u));
  const endValue = raw(1);
  return endValue === 0 ? x : raw(x) / endValue;
}

export function applyEasing(t: number, easing: EasingName): number {
  switch (easing) {
    case "linear":
      return easeLinear(t);
    case "easeOutExpo":
      return easeOutExpo(t);
    case "springSmooth":
      return springSmooth(t);
    case "easeInOutCubic":
    default:
      return easeInOutCubic(t);
  }
}

/* -------------------------------------------------------------------------- */
/*                      Camera Presets & Interpolation                        */
/* -------------------------------------------------------------------------- */

export const DEFAULT_CUSTOM_POSES: [CameraPose, CameraPose, CameraPose] = [
  {
    rotX: 16,
    rotY: -34,
    rotZ: -4,
    scale: 0.92,
    posX: -0.04,
    posY: -0.02,
    lightSweep: -0.9,
  },
  {
    rotX: 4,
    rotY: 6,
    rotZ: 0,
    scale: 1.06,
    posX: 0,
    posY: 0.01,
    lightSweep: 0.1,
  },
  {
    rotX: -6,
    rotY: 28,
    rotZ: 3,
    scale: 0.96,
    posX: 0.03,
    posY: 0,
    lightSweep: 0.95,
  },
];

export const CAMERA_PRESETS: CameraPresetDefinition[] = [
  {
    id: "apple-keynote-reveal",
    label: "Apple Keynote Reveal",
    tagline: "Low-angle cinematic swoop into crisp front hero",
    defaultDurationSec: 6,
    keyframes: [
      {
        t: 0,
        easing: "linear",
        pose: {
          rotX: 28,
          rotY: -44,
          rotZ: -8,
          scale: 0.82,
          posX: -0.08,
          posY: -0.1,
          lightSweep: -1.15,
        },
      },
      {
        t: 0.58,
        easing: "easeOutExpo",
        pose: {
          rotX: 4,
          rotY: -4,
          rotZ: 0,
          scale: 1.04,
          posX: 0,
          posY: 0.01,
          lightSweep: 0.2,
        },
      },
      {
        t: 1,
        easing: "easeInOutCubic",
        pose: {
          rotX: 2,
          rotY: 7,
          rotZ: 0.8,
          scale: 1.08,
          posX: 0,
          posY: 0.015,
          lightSweep: 1.05,
        },
      },
    ],
  },
  {
    id: "hero-orbit-pan",
    label: "Hero Orbit Pan",
    tagline: "Smooth continuous 3D showcase orbit",
    defaultDurationSec: 6,
    keyframes: [
      {
        t: 0,
        easing: "linear",
        pose: {
          rotX: 11,
          rotY: -36,
          rotZ: -2.5,
          scale: 0.98,
          posX: -0.03,
          posY: 0,
          lightSweep: -1.0,
        },
      },
      {
        t: 0.5,
        easing: "easeInOutCubic",
        pose: {
          rotX: 5,
          rotY: 0,
          rotZ: 0,
          scale: 1.04,
          posX: 0,
          posY: 0.01,
          lightSweep: 0.05,
        },
      },
      {
        t: 1,
        easing: "easeInOutCubic",
        pose: {
          rotX: 11,
          rotY: 36,
          rotZ: 2.5,
          scale: 0.98,
          posX: 0.03,
          posY: 0,
          lightSweep: 1.0,
        },
      },
    ],
  },
  {
    id: "floating-levitate",
    label: "Floating Levitate",
    tagline: "Weightless 3D breathing loop for hero sections",
    defaultDurationSec: 6,
    keyframes: [
      {
        t: 0,
        easing: "linear",
        pose: {
          rotX: 8,
          rotY: -16,
          rotZ: -2,
          scale: 0.98,
          posX: 0,
          posY: -0.028,
          lightSweep: -0.65,
        },
      },
      {
        t: 0.5,
        easing: "easeInOutCubic",
        pose: {
          rotX: 3,
          rotY: -8,
          rotZ: 1.4,
          scale: 1.02,
          posX: 0,
          posY: 0.036,
          lightSweep: 0.55,
        },
      },
      {
        t: 1,
        easing: "easeInOutCubic",
        pose: {
          rotX: 8,
          rotY: -16,
          rotZ: -2,
          scale: 0.98,
          posX: 0,
          posY: -0.028,
          lightSweep: -0.65,
        },
      },
    ],
  },
  {
    id: "dramatic-spin-in",
    label: "Dramatic Spin-In",
    tagline: "Eased 360° reveal spinning briskly into focus",
    defaultDurationSec: 5,
    keyframes: [
      {
        t: 0,
        easing: "linear",
        pose: {
          rotX: 18,
          rotY: -360,
          rotZ: -10,
          scale: 0.72,
          posX: 0,
          posY: -0.06,
          lightSweep: -1.25,
        },
      },
      {
        t: 0.68,
        easing: "easeOutExpo",
        pose: {
          rotX: 6,
          rotY: -10,
          rotZ: 0,
          scale: 1.03,
          posX: 0,
          posY: 0.01,
          lightSweep: 0.3,
        },
      },
      {
        t: 1,
        easing: "springSmooth",
        pose: {
          rotX: 4,
          rotY: 6,
          rotZ: 0,
          scale: 1.06,
          posX: 0,
          posY: 0.01,
          lightSweep: 0.95,
        },
      },
    ],
  },
  {
    id: "feature-zoom-in",
    label: "Feature Zoom-In",
    tagline: "Hero shot pushing smoothly into screen detail",
    defaultDurationSec: 6,
    keyframes: [
      {
        t: 0,
        easing: "linear",
        pose: {
          rotX: 14,
          rotY: -26,
          rotZ: -3,
          scale: 0.88,
          posX: -0.03,
          posY: -0.02,
          lightSweep: -0.9,
        },
      },
      {
        t: 0.45,
        easing: "easeInOutCubic",
        pose: {
          rotX: 6,
          rotY: -8,
          rotZ: -0.5,
          scale: 1.06,
          posX: 0,
          posY: 0.01,
          lightSweep: -0.05,
        },
      },
      {
        t: 1,
        easing: "easeOutExpo",
        pose: {
          rotX: 2,
          rotY: 4,
          rotZ: 0,
          scale: 1.34,
          posX: 0.02,
          posY: -0.05,
          lightSweep: 0.9,
        },
      },
    ],
  },
  {
    id: "isometric-glide",
    label: "Isometric Glide",
    tagline: "Sleek 45° isometric slide across the studio",
    defaultDurationSec: 6,
    keyframes: [
      {
        t: 0,
        easing: "linear",
        pose: {
          rotX: 30,
          rotY: -40,
          rotZ: 14,
          scale: 0.92,
          posX: -0.14,
          posY: -0.06,
          lightSweep: -1.1,
        },
      },
      {
        t: 0.55,
        easing: "easeInOutCubic",
        pose: {
          rotX: 24,
          rotY: -32,
          rotZ: 10,
          scale: 1.0,
          posX: 0.02,
          posY: 0.01,
          lightSweep: 0.15,
        },
      },
      {
        t: 1,
        easing: "easeInOutCubic",
        pose: {
          rotX: 16,
          rotY: -22,
          rotZ: 6,
          scale: 1.05,
          posX: 0.09,
          posY: 0.03,
          lightSweep: 1.05,
        },
      },
    ],
  },
  {
    id: "editorial-tilt",
    label: "Editorial Tilt",
    tagline: "Subtle luxury tilt built for X & Product Hunt",
    defaultDurationSec: 5,
    keyframes: [
      {
        t: 0,
        easing: "linear",
        pose: {
          rotX: 10,
          rotY: -18,
          rotZ: -1.5,
          scale: 1.0,
          posX: -0.015,
          posY: 0,
          lightSweep: -0.8,
        },
      },
      {
        t: 1,
        easing: "easeInOutCubic",
        pose: {
          rotX: 6,
          rotY: 16,
          rotZ: 1.5,
          scale: 1.04,
          posX: 0.015,
          posY: 0.015,
          lightSweep: 0.85,
        },
      },
    ],
  },
  {
    id: "custom",
    label: "Custom Keyframes",
    tagline: "Orbit directly on canvas and capture Start, Mid & End poses",
    defaultDurationSec: 6,
    keyframes: [
      { t: 0, easing: "linear", pose: DEFAULT_CUSTOM_POSES[0] },
      { t: 0.5, easing: "easeInOutCubic", pose: DEFAULT_CUSTOM_POSES[1] },
      { t: 1, easing: "easeInOutCubic", pose: DEFAULT_CUSTOM_POSES[2] },
    ],
  },
];

export function getCameraPresetById(id: CameraPresetId): CameraPresetDefinition {
  return CAMERA_PRESETS.find((p) => p.id === id) ?? CAMERA_PRESETS[0];
}

export function buildPresetKeyframes(
  presetId: CameraPresetId,
  durationSec: number,
  customPoses?: [CameraPose, CameraPose, CameraPose],
  customEasing: EasingName = "easeInOutCubic",
): CameraKeyframe[] {
  const safeDuration = Math.max(0.5, Number.isFinite(durationSec) ? durationSec : 6);
  if (presetId === "custom") {
    const poses = customPoses ?? DEFAULT_CUSTOM_POSES;
    return [
      { timeSec: 0, pose: { ...poses[0] }, easing: "linear" },
      { timeSec: safeDuration * 0.5, pose: { ...poses[1] }, easing: customEasing },
      { timeSec: safeDuration, pose: { ...poses[2] }, easing: customEasing },
    ];
  }
  const preset = getCameraPresetById(presetId);
  return preset.keyframes.map((kf) => ({
    timeSec: kf.t * safeDuration,
    pose: { ...kf.pose },
    easing: kf.easing,
  }));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function interpolateCameraPose(
  a: CameraPose,
  b: CameraPose,
  factor: number,
): CameraPose {
  return {
    rotX: lerp(a.rotX, b.rotX, factor),
    rotY: lerp(a.rotY, b.rotY, factor),
    rotZ: lerp(a.rotZ, b.rotZ, factor),
    scale: lerp(a.scale, b.scale, factor),
    posX: lerp(a.posX, b.posX, factor),
    posY: lerp(a.posY, b.posY, factor),
    lightSweep: lerp(a.lightSweep, b.lightSweep, factor),
  };
}

export const NEUTRAL_CAMERA_POSE: CameraPose = {
  rotX: 8,
  rotY: -18,
  rotZ: 0,
  scale: 1,
  posX: 0,
  posY: 0,
  lightSweep: 0,
};

/**
 * Pure multi-keyframe camera interpolation engine.
 * Evaluates smooth eased 3D pose at timestamp `tSec` across an arbitrary list of keyframes.
 */
export function evaluateCameraAtTime(
  keyframes: readonly CameraKeyframe[],
  tSec: number,
): CameraPose {
  if (!keyframes.length) {
    return { ...NEUTRAL_CAMERA_POSE };
  }
  if (keyframes.length === 1) {
    return { ...keyframes[0].pose };
  }

  const sorted = [...keyframes].sort((a, b) => a.timeSec - b.timeSec);
  const safeT = Number.isFinite(tSec) ? tSec : sorted[0].timeSec;

  if (safeT <= sorted[0].timeSec) {
    return { ...sorted[0].pose };
  }
  const last = sorted[sorted.length - 1];
  if (safeT >= last.timeSec) {
    return { ...last.pose };
  }

  for (let i = 0; i < sorted.length - 1; i += 1) {
    const start = sorted[i];
    const end = sorted[i + 1];
    if (safeT >= start.timeSec && safeT <= end.timeSec) {
      const span = end.timeSec - start.timeSec;
      if (span <= 1e-9) {
        return { ...end.pose };
      }
      const rawProgress = (safeT - start.timeSec) / span;
      const eased = applyEasing(rawProgress, end.easing);
      return interpolateCameraPose(start.pose, end.pose, eased);
    }
  }

  return { ...last.pose };
}

/* -------------------------------------------------------------------------- */
/*                         3D Matrix & Projection Math                        */
/* -------------------------------------------------------------------------- */

const DEG_TO_RAD = Math.PI / 180;

export function mat4Identity(): Mat4 {
  const m = new Float32Array(16);
  m[0] = 1;
  m[5] = 1;
  m[10] = 1;
  m[15] = 1;
  return m;
}

export function mat4Multiply(a: Mat4, b: Mat4): Mat4 {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col += 1) {
    const b0 = b[col * 4];
    const b1 = b[col * 4 + 1];
    const b2 = b[col * 4 + 2];
    const b3 = b[col * 4 + 3];
    out[col * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    out[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    out[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

export function mat4Translate(x: number, y: number, z: number): Mat4 {
  const m = mat4Identity();
  m[12] = x;
  m[13] = y;
  m[14] = z;
  return m;
}

export function mat4Scale(sx: number, sy: number, sz: number): Mat4 {
  const m = mat4Identity();
  m[0] = sx;
  m[5] = sy;
  m[10] = sz;
  return m;
}

export function mat4RotateX(deg: number): Mat4 {
  const rad = deg * DEG_TO_RAD;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const m = mat4Identity();
  m[5] = c;
  m[6] = s;
  m[9] = -s;
  m[10] = c;
  return m;
}

export function mat4RotateY(deg: number): Mat4 {
  const rad = deg * DEG_TO_RAD;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const m = mat4Identity();
  m[0] = c;
  m[2] = -s;
  m[8] = s;
  m[10] = c;
  return m;
}

export function mat4RotateZ(deg: number): Mat4 {
  const rad = deg * DEG_TO_RAD;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const m = mat4Identity();
  m[0] = c;
  m[1] = s;
  m[4] = -s;
  m[5] = c;
  return m;
}

export function mat4Perspective(
  fovYDeg: number,
  aspect: number,
  near: number,
  far: number,
): Mat4 {
  const f = 1 / Math.tan((fovYDeg * DEG_TO_RAD) / 2);
  const nf = 1 / (near - far);
  const m = new Float32Array(16);
  m[0] = f / Math.max(0.1, aspect);
  m[5] = f;
  m[10] = (far + near) * nf;
  m[11] = -1;
  m[14] = 2 * far * near * nf;
  return m;
}

/**
 * Extracts upper-left 3x3 rotation/normal matrix (assuming uniform scale on model).
 */
export function mat4Upper3x3(m: Mat4): Float32Array {
  return new Float32Array([
    m[0],
    m[1],
    m[2],
    m[4],
    m[5],
    m[6],
    m[8],
    m[9],
    m[10],
  ]);
}

/**
 * Builds the 3D world model matrix for a device from a CameraPose.
 * Order: Translate(posX, posY, 0) * RotateY * RotateX * RotateZ * Scale.
 */
export function buildDeviceModelMatrix(
  pose: CameraPose,
  extraYOffset = 0,
  baseScale = 1,
): Mat4 {
  const scale = Math.max(0.2, pose.scale * baseScale);
  const t = mat4Translate(pose.posX * 2.4, pose.posY * 2.2 + extraYOffset, 0);
  const ry = mat4RotateY(pose.rotY);
  const rx = mat4RotateX(pose.rotX);
  const rz = mat4RotateZ(pose.rotZ);
  const s = mat4Scale(scale, scale, scale);
  return mat4Multiply(t, mat4Multiply(ry, mat4Multiply(rx, mat4Multiply(rz, s))));
}

/**
 * Computes the studio camera View-Projection matrix for a given viewport aspect ratio.
 */
export function computeViewProjectionMatrix(
  viewportWidth: number,
  viewportHeight: number,
  fovYDeg = 34,
  cameraZ = 5.4,
): Mat4 {
  const aspect = Math.max(0.1, viewportWidth / Math.max(1, viewportHeight));
  // Adapt camera distance slightly for narrow portrait frames so wide devices stay framed
  const adaptiveZ = aspect < 0.85 ? cameraZ / Math.max(0.58, aspect * 1.05) : cameraZ;
  const proj = mat4Perspective(fovYDeg, aspect, 0.2, 40);
  const view = mat4Translate(0, 0, -adaptiveZ);
  return mat4Multiply(proj, view);
}

/**
 * Projects a 3D point through an MVP matrix into 2D canvas pixel coordinates.
 */
export function projectPoint3D(
  point: Vec3,
  mvp: Mat4,
  viewportWidth: number,
  viewportHeight: number,
): ProjectedPoint {
  const [px, py, pz] = point;
  const cx = mvp[0] * px + mvp[4] * py + mvp[8] * pz + mvp[12];
  const cy = mvp[1] * px + mvp[5] * py + mvp[9] * pz + mvp[13];
  const cz = mvp[2] * px + mvp[6] * py + mvp[10] * pz + mvp[14];
  const cw = mvp[3] * px + mvp[7] * py + mvp[11] * pz + mvp[15];
  const safeW = Math.abs(cw) < 1e-6 ? 1e-6 : cw;
  const ndcX = cx / safeW;
  const ndcY = cy / safeW;
  const ndcZ = cz / safeW;
  return {
    x: (ndcX * 0.5 + 0.5) * viewportWidth,
    y: (0.5 - ndcY * 0.5) * viewportHeight,
    ndcZ,
    w: cw,
  };
}

/* -------------------------------------------------------------------------- */
/*                      Aspect Ratios, Dimensions & Timing                    */
/* -------------------------------------------------------------------------- */

export const ASPECT_EXPORT_DIMENSIONS: Record<
  AspectRatioId,
  { width: number; height: number; label: string }
> = {
  "16:9": { width: 1920, height: 1080, label: "16:9 Landscape" },
  "9:16": { width: 1080, height: 1920, label: "9:16 Reels / TikTok" },
  "1:1": { width: 1080, height: 1080, label: "1:1 Square" },
  "4:5": { width: 1080, height: 1350, label: "4:5 Social Feed" },
};

function evenInt(n: number): number {
  const rounded = Math.max(2, Math.round(n));
  return rounded - (rounded % 2);
}

export function getAspectExportDimensions(
  aspect: AspectRatioId,
): { width: number; height: number } {
  const dims = ASPECT_EXPORT_DIMENSIONS[aspect] ?? ASPECT_EXPORT_DIMENSIONS["16:9"];
  return { width: dims.width, height: dims.height };
}

export function getStillExportDimensions(
  aspect: AspectRatioId,
  tier: StillResolutionTier,
): { width: number; height: number } {
  const base = getAspectExportDimensions(aspect);
  const scale = tier === "4k" ? 2 : 1.3333333;
  return {
    width: evenInt(base.width * scale),
    height: evenInt(base.height * scale),
  };
}

export function clampDurationSec(
  durationSec: number,
  hasUploadedVideo = false,
): number {
  const maxDuration = hasUploadedVideo ? 30 : 15;
  if (!Number.isFinite(durationSec)) return 6;
  return Math.round(clamp(durationSec, 3, maxDuration) * 10) / 10;
}

/* -------------------------------------------------------------------------- */
/*                         Launch Title Overlay Timing                        */
/* -------------------------------------------------------------------------- */

export interface OverlayAnimationState {
  opacity: number;
  translateYNorm: number;
  pillScale: number;
}

/**
 * Evaluates smooth entrance + gentle exit timing for the optional Launch Title Overlay.
 */
export function evaluateOverlayAnimation(
  tSec: number,
  durationSec: number,
  revealDelaySec = 0.25,
): OverlayAnimationState {
  const safeDur = Math.max(1, durationSec);
  const delay = clamp(revealDelaySec, 0, Math.max(0, safeDur - 0.8));
  const enterWindow = 0.75;
  const exitWindow = 0.45;

  if (tSec <= delay) {
    return { opacity: 0, translateYNorm: 1, pillScale: 0.92 };
  }

  const enterT = clamp((tSec - delay) / enterWindow, 0, 1);
  const enterEase = easeOutExpo(enterT);

  let exitOpacity = 1;
  if (safeDur > 2.2 && tSec > safeDur - exitWindow) {
    const exitT = clamp((tSec - (safeDur - exitWindow)) / exitWindow, 0, 1);
    exitOpacity = 1 - easeInOutCubic(exitT) * 0.25;
  }

  return {
    opacity: clamp(enterEase * exitOpacity, 0, 1),
    translateYNorm: 1 - enterEase,
    pillScale: 0.92 + 0.08 * springSmooth(enterT),
  };
}

export function resolveOverlayTextTone(
  tone: OverlayTone,
  backdropMode: BackdropMode,
  meshBackdropId: string,
  solidColor: string,
): "light" | "dark" {
  if (tone === "light" || tone === "dark") return tone;
  if (backdropMode === "transparent") return "light";
  if (backdropMode === "mesh") {
    return getMeshBackdropById(meshBackdropId).isLight ? "dark" : "light";
  }
  if (backdropMode === "solid") {
    const clean = solidColor.replace("#", "").trim();
    if (clean.length === 6) {
      const r = parseInt(clean.slice(0, 2), 16) / 255;
      const g = parseInt(clean.slice(2, 4), 16) / 255;
      const b = parseInt(clean.slice(4, 6), 16) / 255;
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      return lum > 0.56 ? "dark" : "light";
    }
  }
  return "light";
}

/* -------------------------------------------------------------------------- */
/*                           Default State & JSON IO                          */
/* -------------------------------------------------------------------------- */

export const DEFAULT_STUDIO_PRESET_STATE: StudioPresetState = {
  version: 1,
  device: "iphone-16-pro",
  finish: "natural-titanium",
  aspect: "16:9",
  presetId: "apple-keynote-reveal",
  durationSec: 6,
  screenStartSec: 0,
  holdScreenEnd: false,
  fps: 60,
  quality: "studio",
  customPoses: [
    { ...DEFAULT_CUSTOM_POSES[0] },
    { ...DEFAULT_CUSTOM_POSES[1] },
    { ...DEFAULT_CUSTOM_POSES[2] },
  ],
  customEasing: "easeInOutCubic",
  backdropMode: "mesh",
  meshBackdropId: "obsidian-ember",
  solidColor: "#0D0C0B",
  bgBlur: 8,
  bgDim: 0.2,
  shadowSoftness: 0.65,
  sheenIntensity: 0.65,
  filmGrain: 0.14,
  screenFit: "cover",
  browserUrl: "creatorbench.app/launch",
  overlay: {
    enabled: false,
    kicker: "INTRODUCING V2.0",
    headline: "Built for keynote launches.",
    subtitle: "60fps 3D hardware studio rendered 100% locally.",
    position: "top",
    tone: "auto",
    revealDelaySec: 0.25,
  },
};

function sanitizePose(raw: unknown, fallback: CameraPose): CameraPose {
  if (!raw || typeof raw !== "object") return { ...fallback };
  const p = raw as Record<string, unknown>;
  const num = (key: keyof CameraPose, min: number, max: number) => {
    const val = p[key];
    return typeof val === "number" && Number.isFinite(val)
      ? clamp(val, min, max)
      : fallback[key];
  };
  return {
    rotX: num("rotX", -85, 85),
    rotY: num("rotY", -720, 720),
    rotZ: num("rotZ", -180, 180),
    scale: num("scale", 0.45, 2.4),
    posX: num("posX", -0.6, 0.6),
    posY: num("posY", -0.6, 0.6),
    lightSweep: num("lightSweep", -1.5, 1.5),
  };
}

/** Map camera time to the selected portion of the screen recording. */
export function screenTimeAt(state: StudioPresetState, time: number, duration: number) {
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(time)) return 0;
  const last = Math.max(0, duration - 0.004);
  const start = clamp(state.screenStartSec, 0, last);
  const elapsed = state.holdScreenEnd ? time : time % (duration - start);
  return clamp(start + elapsed, start, last);
}

export function serializeStudioPreset(state: StudioPresetState): string {
  return JSON.stringify(
    {
      ...state,
      version: 1,
    },
    null,
    2,
  );
}

export function parseStudioPreset(
  jsonText: string,
): { ok: true; state: StudioPresetState } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: "Invalid JSON preset file." };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: "Preset JSON must be an object." };
  }

  const obj = parsed as Record<string, unknown>;
  const def = DEFAULT_STUDIO_PRESET_STATE;

  const device: DeviceModelId =
    typeof obj.device === "string" && obj.device in DEVICE_HARDWARE_SPECS
      ? (obj.device as DeviceModelId)
      : def.device;

  const rawFinish: DeviceFinishId =
    typeof obj.finish === "string" && obj.finish in DEVICE_FINISH_SPECS
      ? (obj.finish as DeviceFinishId)
      : def.finish;
  const finish = resolveDeviceFinish(device, rawFinish);

  const aspect: AspectRatioId =
    typeof obj.aspect === "string" && obj.aspect in ASPECT_EXPORT_DIMENSIONS
      ? (obj.aspect as AspectRatioId)
      : def.aspect;

  const presetId: CameraPresetId =
    typeof obj.presetId === "string" &&
    CAMERA_PRESETS.some((preset) => preset.id === obj.presetId)
      ? (obj.presetId as CameraPresetId)
      : def.presetId;

  const durationSec = clampDurationSec(
    typeof obj.durationSec === "number" ? obj.durationSec : def.durationSec,
    true,
  );

  const fps: ExportFps = obj.fps === 30 ? 30 : 60;
  const quality: ExportQuality = obj.quality === "balanced" ? "balanced" : "studio";

  const rawCustom = Array.isArray(obj.customPoses) ? obj.customPoses : [];
  const customPoses: [CameraPose, CameraPose, CameraPose] = [
    sanitizePose(rawCustom[0], def.customPoses[0]),
    sanitizePose(rawCustom[1], def.customPoses[1]),
    sanitizePose(rawCustom[2], def.customPoses[2]),
  ];

  const validEasings: EasingName[] = [
    "linear",
    "easeInOutCubic",
    "easeOutExpo",
    "springSmooth",
  ];
  const customEasing: EasingName =
    typeof obj.customEasing === "string" &&
    validEasings.includes(obj.customEasing as EasingName)
      ? (obj.customEasing as EasingName)
      : def.customEasing;

  const validBackdrops: BackdropMode[] = [
    "mesh",
    "solid",
    "transparent",
    "image",
  ];
  const backdropMode: BackdropMode =
    typeof obj.backdropMode === "string" &&
    validBackdrops.includes(obj.backdropMode as BackdropMode)
      ? (obj.backdropMode as BackdropMode)
      : def.backdropMode;

  const meshBackdropId =
    typeof obj.meshBackdropId === "string" &&
    STUDIO_MESH_BACKDROPS.some((b) => b.id === obj.meshBackdropId)
      ? obj.meshBackdropId
      : def.meshBackdropId;

  const solidColor =
    typeof obj.solidColor === "string" && /^#[0-9a-fA-F]{6}$/.test(obj.solidColor)
      ? obj.solidColor
      : def.solidColor;

  const numIn = (val: unknown, fallback: number, min: number, max: number) =>
    typeof val === "number" && Number.isFinite(val)
      ? clamp(val, min, max)
      : fallback;

  const rawOverlay =
    obj.overlay && typeof obj.overlay === "object"
      ? (obj.overlay as Record<string, unknown>)
      : {};

  const overlay: LaunchOverlayConfig = {
    enabled:
      typeof rawOverlay.enabled === "boolean"
        ? rawOverlay.enabled
        : def.overlay.enabled,
    kicker:
      typeof rawOverlay.kicker === "string"
        ? rawOverlay.kicker.slice(0, 48)
        : def.overlay.kicker,
    headline:
      typeof rawOverlay.headline === "string"
        ? rawOverlay.headline.slice(0, 120)
        : def.overlay.headline,
    subtitle:
      typeof rawOverlay.subtitle === "string"
        ? rawOverlay.subtitle.slice(0, 180)
        : def.overlay.subtitle,
    position: rawOverlay.position === "bottom" ? "bottom" : "top",
    tone:
      rawOverlay.tone === "light" || rawOverlay.tone === "dark"
        ? rawOverlay.tone
        : "auto",
    revealDelaySec: numIn(
      rawOverlay.revealDelaySec,
      def.overlay.revealDelaySec,
      0,
      5,
    ),
  };

  return {
    ok: true,
    state: {
      version: 1,
      device,
      finish,
      aspect,
      presetId,
      durationSec,
      screenStartSec: numIn(obj.screenStartSec, 0, 0, Number.MAX_SAFE_INTEGER),
      holdScreenEnd: obj.holdScreenEnd === true,
      fps,
      quality,
      customPoses,
      customEasing,
      backdropMode,
      meshBackdropId,
      solidColor,
      bgBlur: numIn(obj.bgBlur, def.bgBlur, 0, 28),
      bgDim: numIn(obj.bgDim, def.bgDim, 0, 0.75),
      shadowSoftness: numIn(obj.shadowSoftness, def.shadowSoftness, 0, 1),
      sheenIntensity: numIn(obj.sheenIntensity, def.sheenIntensity, 0, 1),
      filmGrain: numIn(obj.filmGrain, def.filmGrain, 0, 1),
      screenFit: obj.screenFit === "contain" ? "contain" : "cover",
      browserUrl:
        typeof obj.browserUrl === "string"
          ? obj.browserUrl.slice(0, 96)
          : def.browserUrl,
      overlay,
    },
  };
}
