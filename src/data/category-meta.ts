import type { IconName, ToolCategoryId } from "@/types/workbench";

export interface CategoryMeta {
  index: string;
  icon: IconName;
  pastelBg: string;
  pastelFg: string;
  tintBg: string;
  description: string;
}

export const CATEGORY_META: Record<ToolCategoryId, CategoryMeta> = {
  top: {
    index: "01",
    icon: "sparkles",
    pastelBg: "#df8457",
    pastelFg: "#110f0e",
    tintBg: "rgba(223, 132, 87, 0.14)",
    description: "Curated flagship creator tools used most every day.",
  },
  "video-audio": {
    index: "02",
    icon: "clapperboard",
    pastelBg: "#d9b37c",
    pastelFg: "#110f0e",
    tintBg: "rgba(217, 179, 124, 0.14)",
    description: "Flagship local video, caption, and 3D motion studios.",
  },
  "video-shortform": {
    index: "03",
    icon: "film",
    pastelBg: "#d08f86",
    pastelFg: "#110f0e",
    tintBg: "rgba(208, 143, 134, 0.14)",
    description: "Trim, reframe, compress, and ship vertical Reels, Shorts, and TikToks.",
  },
  audio: {
    index: "04",
    icon: "audio-waveform",
    pastelBg: "#86bfa1",
    pastelFg: "#110f0e",
    tintBg: "rgba(134, 191, 161, 0.14)",
    description: "Master podcasts, cut dead air, and render waveform audiograms.",
  },
  "image-design": {
    index: "05",
    icon: "image",
    pastelBg: "#8fa0dc",
    pastelFg: "#110f0e",
    tintBg: "rgba(143, 160, 220, 0.14)",
    description: "Beautify screenshots, cut backgrounds, optimize, and batch export.",
  },
  youtube: {
    index: "06",
    icon: "monitor-play",
    pastelBg: "#e09588",
    pastelFg: "#110f0e",
    tintBg: "rgba(224, 149, 136, 0.14)",
    description: "Design high-CTR thumbnails and structured video chapters.",
  },
  "social-writing": {
    index: "07",
    icon: "quote",
    pastelBg: "#b7a6dc",
    pastelFg: "#110f0e",
    tintBg: "rgba(183, 166, 220, 0.14)",
    description: "Build carousels, quote graphics, and viral stat cards.",
  },
  "instagram-x": {
    index: "08",
    icon: "smartphone",
    pastelBg: "#cf93ad",
    pastelFg: "#110f0e",
    tintBg: "rgba(207, 147, 173, 0.14)",
    description: "Preview grids, feeds, and social profile aesthetics before posting.",
  },
  brand: {
    index: "09",
    icon: "palette",
    pastelBg: "#a9ba8a",
    pastelFg: "#110f0e",
    tintBg: "rgba(169, 186, 138, 0.14)",
    description: "Dial in accessible palettes and cohesive creator brand systems.",
  },
  "business-ops": {
    index: "10",
    icon: "briefcase",
    pastelBg: "#cfa074",
    pastelFg: "#110f0e",
    tintBg: "rgba(207, 160, 116, 0.14)",
    description: "Send sponsor invoices and pitch-ready creator media kits.",
  },
  "docs-privacy": {
    index: "11",
    icon: "shield-check",
    pastelBg: "#83b9bf",
    pastelFg: "#110f0e",
    tintBg: "rgba(131, 185, 191, 0.14)",
    description: "Redact sensitive details, watermark assets, and strip EXIF metadata.",
  },
  "templates-overlays": {
    index: "12",
    icon: "layers",
    pastelBg: "#c7b28a",
    pastelFg: "#110f0e",
    tintBg: "rgba(199, 178, 138, 0.14)",
    description: "Channel banners, lower-thirds, end-screens, and safe-zone kits.",
  },
  deprecated: {
    index: "13",
    icon: "file-stack",
    pastelBg: "#9e958c",
    pastelFg: "#110f0e",
    tintBg: "rgba(158, 149, 140, 0.12)",
    description: "Archived legacy utilities kept available for existing workflows.",
  },
};

export function getCategoryMeta(id: ToolCategoryId): CategoryMeta {
  return CATEGORY_META[id];
}
