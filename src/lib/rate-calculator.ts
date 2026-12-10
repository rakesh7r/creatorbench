/**
 * Browser-only sponsorship pricing.
 *
 * Recommended rate =
 *   impressions / 1,000
 *   × base CPM
 *   × niche
 *   × Tier 1 geo mix
 *   × placement
 *   × usage rights
 *   × category exclusivity
 *   × rush
 *   × placements
 *   × (1 − bundle discount)
 *
 * Floor and anchor are 75% and 140% of that rate, snapped to a clean dollar
 * amount. Base CPMs are planning benchmarks for Tier 1, general-interest
 * inventory before niche, geography, and placement.
 */

export type RatePlatform = "youtube" | "newsletter" | "podcast" | "shortform" | "social";

export type ShortformChannel = "instagram" | "tiktok";

export type SocialChannel = "x" | "linkedin";

export type ChannelKey =
  | "youtube"
  | "newsletter"
  | "podcast"
  | "instagram"
  | "tiktok"
  | "x"
  | "linkedin";

export type NicheId =
  | "b2b-saas"
  | "finance"
  | "devtools"
  | "tech"
  | "productivity"
  | "lifestyle"
  | "entertainment";

export type PlacementId =
  | "mid-roll"
  | "pre-roll"
  | "dedicated"
  | "pinned-comment"
  | "primary-slot";

export type UsageRightsId = "none" | "30d" | "90d" | "6mo" | "perpetual";

export type ExclusivityId = "none" | "30d" | "60d" | "90d";

export type BundleSize = 1 | 3 | 6;

export interface RateCalculatorInput {
  platform: RatePlatform;
  shortformChannel: ShortformChannel;
  socialChannel: SocialChannel;
  youtubeViews: number;
  newsletterSubscribers: number;
  newsletterOpenRate: number;
  podcastDownloads: number;
  shortformViews: number;
  socialImpressions: number;
  niche: NicheId;
  tier1Percent: number;
  placement: PlacementId;
  usageRights: UsageRightsId;
  exclusivity: ExclusivityId;
  rush: boolean;
  bundleSize: BundleSize;
  /** Null uses the platform default. Percent of counted impressions, 0–100. */
  ctrPercent: number | null;
  /** Null uses the niche default. Percent of clicks that become an action, 0–100. */
  conversionPercent: number | null;
}

export interface PitchDetails {
  creatorName: string;
  brandName: string;
  offer: string;
  replyEmail: string;
}

export interface RateLineItem {
  id: "media" | "usage" | "exclusivity" | "rush" | "discount" | "rounding";
  label: string;
  amount: number;
}

export interface RateQuote {
  ready: boolean;
  platformLabel: string;
  placementLabel: string;
  nicheLabel: string;
  usageLabel: string;
  exclusivityLabel: string;
  audienceSummary: string;
  impressions: number;
  tier1Percent: number;
  baseCpm: number;
  nicheMultiplier: number;
  geoMultiplier: number;
  placementMultiplier: number;
  usageMultiplier: number;
  exclusivityMultiplier: number;
  rush: boolean;
  rushMultiplier: number;
  posts: number;
  bundleDiscount: number;
  floor: number;
  recommended: number;
  anchor: number;
  perPlacement: number;
  effectiveCpm: number;
  ctrPercent: number;
  conversionPercent: number;
  estimatedClicks: number;
  estimatedActions: number;
  cpc: number | null;
  cpa: number | null;
  lineItems: RateLineItem[];
}

export interface PackageTier {
  id: "starter" | "growth" | "partner";
  name: string;
  blurb: string;
  usageRights: UsageRightsId;
  exclusivity: ExclusivityId;
  rush: boolean;
  bundleSize: BundleSize;
  quote: RateQuote;
}

export const FLOOR_RATIO = 0.75;
export const ANCHOR_RATIO = 1.4;
export const RUSH_PREMIUM = 0.2;
/** Non-Tier-1 audiences are priced at this fraction of a US/UK/CA/AU viewer. */
export const ROW_GEO_INDEX = 0.42;

export const DEFAULT_RATE_INPUT: RateCalculatorInput = {
  platform: "youtube",
  shortformChannel: "instagram",
  socialChannel: "linkedin",
  youtubeViews: 85_000,
  newsletterSubscribers: 42_000,
  newsletterOpenRate: 44,
  podcastDownloads: 18_000,
  shortformViews: 220_000,
  socialImpressions: 60_000,
  niche: "tech",
  tier1Percent: 68,
  placement: "mid-roll",
  usageRights: "none",
  exclusivity: "none",
  rush: false,
  bundleSize: 1,
  ctrPercent: null,
  conversionPercent: null,
};

export const DEFAULT_PITCH: PitchDetails = {
  creatorName: "",
  brandName: "",
  offer: "",
  replyEmail: "",
};

export const CHANNELS: Record<
  ChannelKey,
  { label: string; baseCpm: number; ctrPercent: number }
> = {
  youtube: { label: "YouTube", baseCpm: 20, ctrPercent: 1.2 },
  newsletter: { label: "Newsletter", baseCpm: 70, ctrPercent: 3.4 },
  podcast: { label: "Podcast", baseCpm: 28, ctrPercent: 1.5 },
  instagram: { label: "Instagram Reels", baseCpm: 10, ctrPercent: 0.6 },
  tiktok: { label: "TikTok", baseCpm: 6, ctrPercent: 0.45 },
  x: { label: "X", baseCpm: 7, ctrPercent: 0.5 },
  linkedin: { label: "LinkedIn", baseCpm: 24, ctrPercent: 1.1 },
};

const NICHE_LABEL: Record<NicheId, string> = {
  "b2b-saas": "B2B SaaS",
  finance: "Finance",
  devtools: "DevTools",
  tech: "Tech",
  productivity: "Productivity",
  lifestyle: "Lifestyle",
  entertainment: "Entertainment",
};

export const NICHE_MULTIPLIER: Record<NicheId, number> = {
  "b2b-saas": 1.8,
  finance: 2.05,
  devtools: 1.7,
  tech: 1.4,
  productivity: 1.2,
  lifestyle: 0.92,
  entertainment: 0.72,
};

const CONVERSION_PERCENT: Record<NicheId, number> = {
  "b2b-saas": 6,
  finance: 4.5,
  devtools: 5.5,
  tech: 4,
  productivity: 3.5,
  lifestyle: 2.5,
  entertainment: 1.8,
};

const PLACEMENT_LABEL: Record<PlacementId, string> = {
  "mid-roll": "Mid-roll",
  "pre-roll": "Pre-roll",
  dedicated: "Dedicated",
  "pinned-comment": "Pinned comment",
  "primary-slot": "Primary slot",
};

const PLACEMENT_MULTIPLIER: Record<PlacementId, number> = {
  "mid-roll": 1,
  "pre-roll": 0.75,
  dedicated: 2.4,
  "pinned-comment": 0.3,
  "primary-slot": 1.5,
};

const PLACEMENT_PHRASE: Record<ChannelKey, Record<PlacementId, string>> = {
  youtube: {
    "mid-roll": "mid-roll integration",
    "pre-roll": "pre-roll mention",
    dedicated: "dedicated video",
    "pinned-comment": "pinned comment",
    "primary-slot": "primary slot, opening and description",
  },
  newsletter: {
    "mid-roll": "in-issue placement",
    "pre-roll": "top-of-issue mention",
    dedicated: "dedicated issue",
    "pinned-comment": "P.S. mention",
    "primary-slot": "primary sponsor slot",
  },
  podcast: {
    "mid-roll": "mid-roll host read",
    "pre-roll": "pre-roll host read",
    dedicated: "dedicated episode",
    "pinned-comment": "show notes mention",
    "primary-slot": "primary host-read slot",
  },
  instagram: {
    "mid-roll": "in-reel integration",
    "pre-roll": "opening mention",
    dedicated: "dedicated Reel",
    "pinned-comment": "pinned comment",
    "primary-slot": "primary Reel",
  },
  tiktok: {
    "mid-roll": "in-video integration",
    "pre-roll": "opening mention",
    dedicated: "dedicated TikTok",
    "pinned-comment": "pinned comment",
    "primary-slot": "primary TikTok",
  },
  x: {
    "mid-roll": "in-feed post",
    "pre-roll": "opening mention",
    dedicated: "dedicated thread",
    "pinned-comment": "pinned reply",
    "primary-slot": "primary post",
  },
  linkedin: {
    "mid-roll": "in-feed post",
    "pre-roll": "opening mention",
    dedicated: "dedicated post",
    "pinned-comment": "featured comment",
    "primary-slot": "primary feed post",
  },
};

const USAGE_LABEL: Record<UsageRightsId, string> = {
  none: "Organic only",
  "30d": "30-day whitelisting",
  "90d": "90-day whitelisting",
  "6mo": "6-month whitelisting",
  perpetual: "Perpetual whitelisting",
};

const USAGE_MULTIPLIER: Record<UsageRightsId, number> = {
  none: 1,
  "30d": 1.25,
  "90d": 1.55,
  "6mo": 1.9,
  perpetual: 2.5,
};

const EXCLUSIVITY_LABEL: Record<ExclusivityId, string> = {
  none: "No exclusivity",
  "30d": "30-day category exclusivity",
  "60d": "60-day category exclusivity",
  "90d": "90-day category exclusivity",
};

const EXCLUSIVITY_MULTIPLIER: Record<ExclusivityId, number> = {
  none: 1,
  "30d": 1.18,
  "60d": 1.32,
  "90d": 1.5,
};

export const BUNDLE_DISCOUNT: Record<BundleSize, number> = {
  1: 0,
  3: 0.1,
  6: 0.18,
};

export const PLATFORM_OPTIONS: { id: RatePlatform; label: string; hint: string }[] = [
  { id: "youtube", label: "YouTube", hint: "30-day views" },
  { id: "newsletter", label: "Newsletter", hint: "Subscribers and opens" },
  { id: "podcast", label: "Podcast", hint: "Downloads / episode" },
  { id: "shortform", label: "Reels / TikTok", hint: "Average views" },
  { id: "social", label: "X / LinkedIn", hint: "Average impressions" },
];

export const NICHE_OPTIONS: { id: NicheId; label: string; multiplier: number }[] = (
  Object.keys(NICHE_LABEL) as NicheId[]
).map((id) => ({
  id,
  label: NICHE_LABEL[id],
  multiplier: NICHE_MULTIPLIER[id],
}));

export const PLACEMENT_OPTIONS: { id: PlacementId; label: string; multiplier: number }[] = (
  Object.keys(PLACEMENT_LABEL) as PlacementId[]
).map((id) => ({
  id,
  label: PLACEMENT_LABEL[id],
  multiplier: PLACEMENT_MULTIPLIER[id],
}));

export const USAGE_OPTIONS: { id: UsageRightsId; label: string; multiplier: number }[] = [
  { id: "none", label: "Organic only", multiplier: USAGE_MULTIPLIER.none },
  { id: "30d", label: "30 days", multiplier: USAGE_MULTIPLIER["30d"] },
  { id: "90d", label: "90 days", multiplier: USAGE_MULTIPLIER["90d"] },
  { id: "6mo", label: "6 months", multiplier: USAGE_MULTIPLIER["6mo"] },
  { id: "perpetual", label: "Perpetual", multiplier: USAGE_MULTIPLIER.perpetual },
];

export const EXCLUSIVITY_OPTIONS: { id: ExclusivityId; label: string; multiplier: number }[] = [
  { id: "none", label: "None", multiplier: EXCLUSIVITY_MULTIPLIER.none },
  { id: "30d", label: "30 days", multiplier: EXCLUSIVITY_MULTIPLIER["30d"] },
  { id: "60d", label: "60 days", multiplier: EXCLUSIVITY_MULTIPLIER["60d"] },
  { id: "90d", label: "90 days", multiplier: EXCLUSIVITY_MULTIPLIER["90d"] },
];

export const SHORTFORM_CHANNELS: readonly ShortformChannel[] = ["instagram", "tiktok"];

export const SOCIAL_CHANNELS: readonly SocialChannel[] = ["x", "linkedin"];

const PACKAGE_PRESETS: {
  id: PackageTier["id"];
  name: string;
  usageRights: UsageRightsId;
  exclusivity: ExclusivityId;
  rush: boolean;
  bundleSize: BundleSize;
}[] = [
  {
    id: "starter",
    name: "Starter",
    usageRights: "none",
    exclusivity: "none",
    rush: false,
    bundleSize: 1,
  },
  {
    id: "growth",
    name: "Growth",
    usageRights: "30d",
    exclusivity: "none",
    rush: false,
    bundleSize: 3,
  },
  {
    id: "partner",
    name: "Partner",
    usageRights: "90d",
    exclusivity: "60d",
    rush: false,
    bundleSize: 6,
  },
];

export function formatUsd(amount: number, digits: 0 | 2 = 0): string {
  const value = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function formatFlexibleUsd(amount: number): string {
  const abs = Math.abs(amount);
  return formatUsd(amount, abs > 0 && abs < 100 ? 2 : 0);
}

export function formatCount(value: number): string {
  if (!Number.isFinite(value)) return "0";
  const abs = Math.abs(value);
  const digits = abs >= 100 ? 0 : abs >= 10 ? 1 : 2;
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
  }).format(value);
}

export function formatPercent(value: number): string {
  if (!Number.isFinite(value)) return "0%";
  const rounded = Math.round(value * 100) / 100;
  const text = rounded.toFixed(2).replace(/\.?0+$/, "");
  return `${text}%`;
}

export function formatMultiplier(value: number): string {
  if (!Number.isFinite(value)) return "1.00×";
  return `${value.toFixed(2)}×`;
}

export const BUNDLE_OPTIONS: { id: BundleSize; label: string; hint: string }[] = (
  [1, 3, 6] as const
).map((id) => ({
  id,
  label: `${id}×`,
  hint: BUNDLE_DISCOUNT[id] === 0 ? "Single placement" : `${formatPercent(BUNDLE_DISCOUNT[id] * 100)} off`,
}));

export function parseMetric(raw: string): number {
  const cleaned = raw.replace(/[$,%\s,]/g, "");
  if (cleaned === "" || cleaned === "." || cleaned === "-") return 0;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 0) return 0;
  return value;
}

export function defaultCtrPercent(input: RateCalculatorInput): number {
  return CHANNELS[resolveChannel(input)].ctrPercent;
}

export function defaultConversionPercent(input: RateCalculatorInput): number {
  return CONVERSION_PERCENT[input.niche] ?? CONVERSION_PERCENT.tech;
}

export function calculateRate(input: RateCalculatorInput): RateQuote {
  const posts: BundleSize = input.bundleSize === 3 || input.bundleSize === 6 ? input.bundleSize : 1;
  const youtubeViews = nonNegative(input.youtubeViews);
  const newsletterSubscribers = nonNegative(input.newsletterSubscribers);
  const newsletterOpenRate = clamp(input.newsletterOpenRate, 0, 100);
  const podcastDownloads = nonNegative(input.podcastDownloads);
  const shortformViews = nonNegative(input.shortformViews);
  const socialImpressions = nonNegative(input.socialImpressions);
  const tier1Percent = clamp(input.tier1Percent, 0, 100);
  const shortformChannel: ShortformChannel = input.shortformChannel === "tiktok" ? "tiktok" : "instagram";
  const socialChannel: SocialChannel = input.socialChannel === "x" ? "x" : "linkedin";
  const rush = Boolean(input.rush);

  const normalized: RateCalculatorInput = {
    ...input,
    youtubeViews,
    newsletterSubscribers,
    newsletterOpenRate,
    podcastDownloads,
    shortformViews,
    socialImpressions,
    tier1Percent,
    shortformChannel,
    socialChannel,
    rush,
    bundleSize: posts,
  };

  const channel = resolveChannel(normalized);
  const channelMeta = CHANNELS[channel];
  const nicheMultiplier = tableValue(NICHE_MULTIPLIER, input.niche, 1);
  const geoMultiplier = ROW_GEO_INDEX + (1 - ROW_GEO_INDEX) * (tier1Percent / 100);
  const placementMultiplier = tableValue(PLACEMENT_MULTIPLIER, input.placement, 1);
  const usageMultiplier = tableValue(USAGE_MULTIPLIER, input.usageRights, 1);
  const exclusivityMultiplier = tableValue(EXCLUSIVITY_MULTIPLIER, input.exclusivity, 1);
  const rushMultiplier = rush ? 1 + RUSH_PREMIUM : 1;
  const bundleDiscount = BUNDLE_DISCOUNT[posts];
  const impressions = countImpressions(normalized);
  const baseCpm = channelMeta.baseCpm;

  const perPostMedia = (impressions / 1000) * baseCpm * nicheMultiplier * geoMultiplier * placementMultiplier;
  const perPostUsage = perPostMedia * (usageMultiplier - 1);
  const perPostExclusivity = (perPostMedia + perPostUsage) * (exclusivityMultiplier - 1);
  const perPostBeforeRush = perPostMedia + perPostUsage + perPostExclusivity;
  const perPostRush = rush ? perPostBeforeRush * RUSH_PREMIUM : 0;
  const perPost = perPostBeforeRush + perPostRush;
  const gross = perPost * posts;
  const discountAmount = gross * bundleDiscount;
  const exactTotal = gross - discountAmount;

  const recommended = snapUsd(exactTotal);
  const floor = Math.min(recommended, snapUsd(recommended * FLOOR_RATIO));
  const anchor = Math.max(recommended, snapUsd(recommended * ANCHOR_RATIO));

  const usageLabel = USAGE_LABEL[input.usageRights] ?? USAGE_LABEL.none;
  const exclusivityLabel = EXCLUSIVITY_LABEL[input.exclusivity] ?? EXCLUSIVITY_LABEL.none;
  const placementWord = posts === 1 ? "1 placement" : `${posts} placements`;
  const discountLabel =
    bundleDiscount === 0
      ? "Bundle discount · single placement"
      : `Bundle discount · ${placementWord}, ${formatPercent(bundleDiscount * 100)} off`;

  const components: { id: RateLineItem["id"]; label: string; cents: number }[] = [
    { id: "media", label: `Media value · ${placementWord}`, cents: toCents(perPostMedia * posts) },
    { id: "usage", label: `Usage rights · ${usageLabel}`, cents: toCents(perPostUsage * posts) },
    {
      id: "exclusivity",
      label: `Category exclusivity · ${exclusivityLabel}`,
      cents: toCents(perPostExclusivity * posts),
    },
    {
      id: "rush",
      label: rush ? "Rush turnaround · under 5 days" : "Rush turnaround · standard schedule",
      cents: toCents(perPostRush * posts),
    },
    { id: "discount", label: discountLabel, cents: toCents(-discountAmount) },
  ];

  const drift = toCents(recommended) - components.reduce((sum, line) => sum + line.cents, 0);
  if (drift !== 0) {
    components.push({ id: "rounding", label: "Rounded to the quoted rate", cents: drift });
  }

  const ctrPercent =
    input.ctrPercent === null || input.ctrPercent === undefined
      ? channelMeta.ctrPercent
      : clamp(input.ctrPercent, 0, 100);
  const conversionPercent =
    input.conversionPercent === null || input.conversionPercent === undefined
      ? tableValue(CONVERSION_PERCENT, input.niche, CONVERSION_PERCENT.tech)
      : clamp(input.conversionPercent, 0, 100);
  const estimatedClicks = impressions * (ctrPercent / 100) * posts;
  const estimatedActions = estimatedClicks * (conversionPercent / 100);
  const denominator = impressions * posts;

  return {
    ready: impressions > 0 && recommended > 0,
    platformLabel: channelMeta.label,
    placementLabel: PLACEMENT_PHRASE[channel][input.placement] ?? PLACEMENT_LABEL[input.placement],
    nicheLabel: NICHE_LABEL[input.niche] ?? NICHE_LABEL.tech,
    usageLabel,
    exclusivityLabel,
    audienceSummary: audienceSummary(normalized, channel),
    impressions,
    tier1Percent,
    baseCpm,
    nicheMultiplier,
    geoMultiplier,
    placementMultiplier,
    usageMultiplier,
    exclusivityMultiplier,
    rush,
    rushMultiplier,
    posts,
    bundleDiscount,
    floor,
    recommended,
    anchor,
    perPlacement: posts > 0 ? recommended / posts : 0,
    effectiveCpm: denominator > 0 ? (recommended / denominator) * 1000 : 0,
    ctrPercent,
    conversionPercent,
    estimatedClicks,
    estimatedActions,
    cpc: estimatedClicks > 0 ? recommended / estimatedClicks : null,
    cpa: estimatedActions > 0 ? recommended / estimatedActions : null,
    lineItems: components.map((line) => ({
      id: line.id,
      label: line.label,
      amount: line.cents / 100,
    })),
  };
}

export function calculatePackages(input: RateCalculatorInput): PackageTier[] {
  return PACKAGE_PRESETS.map((preset) => ({
    ...preset,
    blurb: packageBlurb(preset.id),
    quote: calculateRate({
      ...input,
      usageRights: preset.usageRights,
      exclusivity: preset.exclusivity,
      rush: preset.rush,
      bundleSize: preset.bundleSize,
    }),
  }));
}

export function sameCommercialTerms(
  input: Pick<RateCalculatorInput, "usageRights" | "exclusivity" | "rush" | "bundleSize">,
  tier: Pick<PackageTier, "usageRights" | "exclusivity" | "rush" | "bundleSize">,
): boolean {
  const posts: BundleSize = input.bundleSize === 3 || input.bundleSize === 6 ? input.bundleSize : 1;
  return (
    input.usageRights === tier.usageRights &&
    input.exclusivity === tier.exclusivity &&
    Boolean(input.rush) === tier.rush &&
    posts === tier.bundleSize
  );
}

export function buildPitchEmail(input: RateCalculatorInput, pitch: PitchDetails = DEFAULT_PITCH): string {
  const quote = calculateRate(input);
  if (!quote.ready) {
    if (quote.impressions > 0) {
      return "This audience prices below $1. Raise the metric or choose a stronger placement before sending a pitch.";
    }
    return [
      "Add an audience metric to generate the pitch.",
      "",
      "YouTube uses average views over 30 days. A newsletter uses subscribers times open rate. A podcast uses downloads per episode. Reels, TikTok, X, and LinkedIn use average views or impressions.",
    ].join("\n");
  }

  const packages = calculatePackages(input);
  const creator = cleanLine(pitch.creatorName, 80);
  const brand = cleanLine(pitch.brandName, 80);
  const offer = cleanLine(pitch.offer, 140);
  const reply = cleanLine(pitch.replyEmail, 120);
  const subjectFocus = offer || brand || "a partnership";
  const matched = packages.find((tier) => sameCommercialTerms(input, tier));
  const money = (amount: number) => formatUsd(amount, 2);

  const lines = [
    `Subject: ${quote.platformLabel} sponsorship — ${subjectFocus}`,
    "",
    brand ? `Hi ${brand} team,` : "Hi,",
    "",
    creator
      ? `I'm ${creator}. Here is a sponsorship quote${offer ? ` for ${offer}` : ""} on ${quote.platformLabel}.`
      : `Here is a sponsorship quote${offer ? ` for ${offer}` : ""} on ${quote.platformLabel}.`,
    "",
    "Audience",
    quote.audienceSummary,
    `Counted impressions: ${formatCount(quote.impressions)}`,
    `Niche: ${quote.nicheLabel} (${formatMultiplier(quote.nicheMultiplier)})`,
    `Tier 1 mix (US, UK, Canada, Australia): ${formatPercent(quote.tier1Percent)} (${formatMultiplier(quote.geoMultiplier)} geo)`,
    `Placement: ${quote.placementLabel}`,
    `Base CPM: ${money(quote.baseCpm)}`,
    "",
    "Itemized pricing",
    ...quote.lineItems.map((line) => `${line.label}: ${money(line.amount)}`),
    `Recommended: ${money(quote.recommended)}`,
    "",
    "Rate range",
    `Floor (walk-away): ${formatUsd(quote.floor)}`,
    `Recommended: ${formatUsd(quote.recommended)}`,
    `Anchor (high): ${formatUsd(quote.anchor)}`,
    `Effective CPM: ${money(quote.effectiveCpm)}`,
  ];

  if (quote.posts > 1) {
    lines.push(`Per placement after the package discount: ${money(quote.perPlacement)}`);
  }

  lines.push(
    "",
    "Sponsor ROI at the recommended rate",
    `CTR: ${formatPercent(quote.ctrPercent)} of counted impressions`,
    `Estimated clicks: ${formatCount(quote.estimatedClicks)}`,
    `Conversion to a tracked action: ${formatPercent(quote.conversionPercent)}`,
    `Estimated actions: ${formatCount(quote.estimatedActions)}`,
    `CPC: ${quote.cpc === null ? "n/a" : formatFlexibleUsd(quote.cpc)}`,
    `CPA: ${quote.cpa === null ? "n/a" : formatFlexibleUsd(quote.cpa)}`,
    "",
    matched
      ? `These custom terms are the ${matched.name} package.`
      : "These custom terms sit outside the three packages. The packages below keep this audience and placement, with standard turnaround.",
    "",
    "Packages",
  );

  for (const tier of packages) {
    const tierQuote = tier.quote;
    lines.push(
      "",
      `${tier.name} — book at ${formatUsd(tierQuote.recommended)} (floor ${formatUsd(tierQuote.floor)} / anchor ${formatUsd(tierQuote.anchor)})`,
      tier.blurb,
      `${tierQuote.posts} × ${tierQuote.placementLabel}`,
      `Effective CPM ${money(tierQuote.effectiveCpm)} · estimated clicks ${formatCount(tierQuote.estimatedClicks)} · estimated CPA ${tierQuote.cpa === null ? "n/a" : formatFlexibleUsd(tierQuote.cpa)}`,
    );
  }

  lines.push(
    "",
    "How this quote is built",
    "Counted impressions per 1,000 × base CPM × niche × Tier 1 geo × placement × usage rights × category exclusivity × rush × placements, minus the bundle discount. Floor is 75% of the recommended rate and anchor is 140%, then each figure is rounded to a clean quote. The itemized dollars above are the billed breakdown. Estimated clicks are impressions × placements × CTR, and CPA divides the recommended rate by clicks × the conversion rate.",
    "",
    reply
      ? `Reply to ${reply} and I will hold the recommended rate for 10 days.`
      : "Reply to this note and I will hold the recommended rate for 10 days.",
    "",
    creator || "Partnerships",
  );

  return lines.join("\n");
}

function packageBlurb(id: PackageTier["id"]): string {
  switch (id) {
    case "starter":
      return "One placement with organic usage and no category exclusivity.";
    case "growth":
      return `Three placements, 30-day whitelisting, and ${formatPercent(BUNDLE_DISCOUNT[3] * 100)} off the flight.`;
    case "partner":
      return `Six placements, 90-day whitelisting, 60-day category exclusivity, and ${formatPercent(BUNDLE_DISCOUNT[6] * 100)} off the flight.`;
  }
}

function resolveChannel(input: RateCalculatorInput): ChannelKey {
  switch (input.platform) {
    case "youtube":
      return "youtube";
    case "newsletter":
      return "newsletter";
    case "podcast":
      return "podcast";
    case "shortform":
      return input.shortformChannel === "tiktok" ? "tiktok" : "instagram";
    case "social":
      return input.socialChannel === "x" ? "x" : "linkedin";
  }
}

function countImpressions(input: RateCalculatorInput): number {
  switch (input.platform) {
    case "youtube":
      return input.youtubeViews;
    case "newsletter":
      return input.newsletterSubscribers * (input.newsletterOpenRate / 100);
    case "podcast":
      return input.podcastDownloads;
    case "shortform":
      return input.shortformViews;
    case "social":
      return input.socialImpressions;
  }
}

function audienceSummary(input: RateCalculatorInput, channel: ChannelKey): string {
  switch (input.platform) {
    case "youtube":
      return `${formatCount(input.youtubeViews)} average views over 30 days`;
    case "newsletter":
      return `${formatCount(input.newsletterSubscribers)} subscribers × ${formatPercent(input.newsletterOpenRate)} open rate`;
    case "podcast":
      return `${formatCount(input.podcastDownloads)} downloads per episode`;
    case "shortform":
      return `${formatCount(input.shortformViews)} average ${channel === "tiktok" ? "TikTok" : "Reel"} views`;
    case "social":
      return `${formatCount(input.socialImpressions)} average ${channel === "x" ? "X" : "LinkedIn"} impressions`;
  }
}

function snapUsd(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  if (amount < 50) return Math.round(amount);
  const step = amount < 200 ? 5 : amount < 2_000 ? 10 : amount < 10_000 ? 25 : 50;
  return Math.round(amount / step) * step;
}

function toCents(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  const cents = Math.round(amount * 100);
  return cents === 0 ? 0 : cents;
}

function nonNegative(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(value, 1_000_000_000_000);
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function tableValue<T extends string>(table: Record<T, number>, key: T, fallback: number): number {
  const value = table[key];
  return Number.isFinite(value) ? value : fallback;
}

function cleanLine(value: string, max: number): string {
  return value.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}
