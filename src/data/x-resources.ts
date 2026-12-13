export interface XResourceEntry {
  /** Numeric X post ID from https://x.com/<handle>/status/<statusId> */
  statusId: string;
  /** Title shown on the unlocked resource card */
  title: string;
  /** Short description shown on the unlocked resource card */
  description: string;
  /** Internal LocalKit route (e.g. "/tools/screenshot-beautifier") or external URL */
  href: string;
  /** Primary button label (defaults to "Open resource") */
  ctaLabel?: string;
  /** Optional badge label (e.g. "Free Tool", "Template", "Guide") */
  badge?: string;
}

export const FEATURED_X_POST_URL =
  "https://x.com/rakesh7r/status/2132133932762382355";

/**
 * Map your X post status IDs to the tool or resource mentioned in each post.
 */
export const X_RESOURCES: readonly XResourceEntry[] = [
  {
    statusId: "2132133932762382355",
    title: "CreatorBench — All Free Creator Tools",
    description:
      "Zero-upload, watermark-free browser tools for screenshots, video, thumbnails, captions, palettes, and more.",
    href: "/home",
    ctaLabel: "Open CreatorBench",
    badge: "Unlocked",
  },
];
