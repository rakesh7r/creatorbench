// Illustrative USD starting points informed by AIR Media-Tech's channel benchmarks.
export const RPM_PRESETS = {
  finance: { label: "Finance / Tech / SaaS", longFormRpm: 3 },
  education: { label: "Education", longFormRpm: 10.22 },
  gaming: { label: "Gaming", longFormRpm: 2.05 },
  lifestyle: { label: "Lifestyle / Vlog", longFormRpm: 2.98 },
} as const;

export const SHORTS_RPM_BENCHMARK = 0.1;

export interface RevenueModelInput {
  niche: keyof typeof RPM_PRESETS;
  monthlyImpressions: number;
  ctrPercent: number;
  avdPercent: number;
  uploadsPerMonth: number;
  longFormPercent: number;
  longFormRpm: number;
  shortsRpm: number;
  sponsorFillPercent: number;
  sponsorCpm: number;
  productClickPercent: number;
  productConversionPercent: number;
  productOrderValue: number;
  monthlyGrowthPercent: number;
}

export const DEFAULT_REVENUE_INPUT: RevenueModelInput = {
  niche: "education",
  monthlyImpressions: 1_000_000,
  ctrPercent: 5,
  avdPercent: 40,
  uploadsPerMonth: 4,
  longFormPercent: 80,
  longFormRpm: RPM_PRESETS.education.longFormRpm,
  shortsRpm: SHORTS_RPM_BENCHMARK,
  sponsorFillPercent: 50,
  sponsorCpm: 30,
  productClickPercent: 2,
  productConversionPercent: 3,
  productOrderValue: 40,
  monthlyGrowthPercent: 5,
};

function clamp(value: number, max: number, min = 0): number {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : 0;
}

function normalize(input: RevenueModelInput): RevenueModelInput {
  return {
    niche: input.niche,
    monthlyImpressions: clamp(input.monthlyImpressions, Number.MAX_SAFE_INTEGER),
    ctrPercent: clamp(input.ctrPercent, 100),
    avdPercent: clamp(input.avdPercent, 100),
    uploadsPerMonth: clamp(input.uploadsPerMonth, Number.MAX_SAFE_INTEGER),
    longFormPercent: clamp(input.longFormPercent, 100),
    longFormRpm: clamp(input.longFormRpm, Number.MAX_SAFE_INTEGER),
    shortsRpm: clamp(input.shortsRpm, Number.MAX_SAFE_INTEGER),
    sponsorFillPercent: clamp(input.sponsorFillPercent, 100),
    sponsorCpm: clamp(input.sponsorCpm, Number.MAX_SAFE_INTEGER),
    productClickPercent: clamp(input.productClickPercent, 100),
    productConversionPercent: clamp(input.productConversionPercent, 100),
    productOrderValue: clamp(input.productOrderValue, Number.MAX_SAFE_INTEGER),
    monthlyGrowthPercent: clamp(input.monthlyGrowthPercent, 100, -100),
  };
}

function calculateMonth(input: RevenueModelInput, impressions = input.monthlyImpressions) {
  const views = impressions * (input.ctrPercent / 100);
  const longFormShare = input.longFormPercent / 100;
  const blendedRpm = input.longFormRpm * longFormShare + input.shortsRpm * (1 - longFormShare);
  const adSense = (views / 1000) * blendedRpm;
  // Each filled upload is priced as one block of 1,000 sponsor impressions.
  const sponsors = input.uploadsPerMonth * (input.sponsorFillPercent / 100) * input.sponsorCpm;
  const productClicks = views * (input.productClickPercent / 100);
  const productOrders = productClicks * (input.productConversionPercent / 100);
  const products = productOrders * input.productOrderValue;

  return {
    impressions, views, blendedRpm, productClicks, productOrders,
    adSense, sponsors, products, total: adSense + sponsors + products,
  };
}

export const SPONSOR_ASSUMPTION = "Each sponsored upload bills one block of 1,000 sponsor impressions.";
export const AVD_ASSUMPTION = "The AVD scenario assumes the same relative lift in impressions as in average percentage viewed, capped at 100% viewed.";

export function modelRevenue(input: RevenueModelInput) {
  const assumptions = normalize(input);
  const monthly = calculateMonth(assumptions);
  const annualRunRate = monthly.total * 12;
  const growthFactor = 1 + assumptions.monthlyGrowthPercent / 100;
  const projection = Array.from({ length: 12 }, (_, index) => ({
    month: index + 1,
    ...calculateMonth(assumptions, monthly.impressions * growthFactor ** index),
  }));
  const projectedRevenue = projection.reduce((total, month) => total + month.total, 0);

  const avdLift = assumptions.avdPercent === 0 ? 0 : Math.min(0.1, (100 - assumptions.avdPercent) / assumptions.avdPercent);
  const changes: [string, Partial<RevenueModelInput>][] = [
    ["CTR +1 pp", { ctrPercent: Math.min(100, assumptions.ctrPercent + 1) }],
    ["Impressions +25%", { monthlyImpressions: monthly.impressions * 1.25 }],
    ["Blended RPM +$2", { longFormRpm: assumptions.longFormRpm + 2, shortsRpm: assumptions.shortsRpm + 2 }],
    ["AVD +10%", { monthlyImpressions: monthly.impressions * (1 + avdLift) }],
  ];
  const whatIf = changes.map(([label, change]) => {
    const annualRevenue = calculateMonth({ ...assumptions, ...change }).total * 12;
    return { label, annualRevenue, annualDelta: annualRevenue - annualRunRate };
  });

  return { assumptions, monthly, annualRunRate, projection, projectedRevenue, whatIf };
}

type RevenueScenario = ReturnType<typeof modelRevenue>;

const money = (amount: number) => amount.toFixed(2);

export function exportRevenueScenario(scenario: RevenueScenario, format: "md" | "csv"): string {
  const { assumptions: a, monthly, annualRunRate, projectedRevenue, whatIf, projection } = scenario;
  const assumptions = [
    ["Niche", RPM_PRESETS[a.niche].label],
    ["Monthly impressions", a.monthlyImpressions],
    ["CTR (%)", a.ctrPercent],
    ["Average percentage viewed (%)", a.avdPercent],
    ["Uploads per month", a.uploadsPerMonth],
    ["Long-form share of views (%)", a.longFormPercent],
    ["Long-form RPM (USD)", a.longFormRpm],
    ["Shorts RPM (USD)", a.shortsRpm],
    ["Sponsor fill (%)", a.sponsorFillPercent],
    ["Sponsor CPM (USD)", a.sponsorCpm],
    ["Product click rate (%)", a.productClickPercent],
    ["Product conversion rate (%)", a.productConversionPercent],
    ["Product order value (USD)", a.productOrderValue],
    ["Monthly impression growth (%)", a.monthlyGrowthPercent],
  ];
  const summary = [
    ["Monthly views", monthly.views.toFixed(2)],
    ["Blended RPM (USD)", money(monthly.blendedRpm)],
    ["AdSense per month (USD)", money(monthly.adSense)],
    ["Sponsors per month (USD)", money(monthly.sponsors)],
    ["Products per month (USD)", money(monthly.products)],
    ["Monthly revenue (USD)", money(monthly.total)],
    ["Annual run rate (USD)", money(annualRunRate)],
    ["12-month projected revenue (USD)", money(projectedRevenue)],
  ];
  const notes = [["Sponsorships", SPONSOR_ASSUMPTION], ["AVD sensitivity", AVD_ASSUMPTION]];
  const whatIfColumns = ["Annual revenue (USD)", "Annual delta (USD)"];
  const projectionColumns = ["Impressions", "Views", "AdSense (USD)", "Sponsors (USD)", "Products (USD)", "Total (USD)"];
  const whatIfRows = whatIf.map(({ label, annualRevenue, annualDelta }) => [label, money(annualRevenue), money(annualDelta)]);
  const projectionRows = projection.map((month) => [
    month.month, month.impressions.toFixed(2), month.views.toFixed(2),
    money(month.adSense), money(month.sponsors), money(month.products), money(month.total),
  ]);

  if (format === "csv") {
    const records = [
      ["Section", "Scenario or month", "Metric", "Value"],
      ...assumptions.map(([label, value]) => ["Assumptions", "", label, value]),
      ...summary.map(([label, value]) => ["Summary", "", label, value]),
      ...whatIfRows.flatMap(([label, ...values]) => whatIfColumns.map((metric, i) => ["What-if", label, metric, values[i]])),
      ...projectionRows.flatMap(([month, ...values]) => projectionColumns.map((metric, i) => ["Projection", month, metric, values[i]])),
      ...notes.map(([label, value]) => ["Model notes", "", label, value]),
    ];
    return records.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
  }

  return [
    "# YouTube channel revenue scenario",
    "## Assumptions", markdownTable(["Input", "Value"], assumptions),
    "## Revenue summary", markdownTable(["Metric", "Value"], summary),
    "## What-if leverage", markdownTable(["Change", ...whatIfColumns], whatIfRows),
    "## 12-month projection", markdownTable(["Month", ...projectionColumns], projectionRows),
    "## Model notes", SPONSOR_ASSUMPTION, AVD_ASSUMPTION,
  ].join("\n\n") + "\n";
}

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function markdownTable(headers: string[], rows: (string | number)[][]): string {
  return [headers, headers.map(() => "---"), ...rows].map((row) => `| ${row.join(" | ")} |`).join("\n");
}
