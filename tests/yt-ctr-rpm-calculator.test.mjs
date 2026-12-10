import assert from "node:assert/strict";
import { test } from "node:test";
import { exportRevenueScenario, modelRevenue } from "../src/lib/yt-ctr-rpm-calculator.ts";

const input = {
  niche: "gaming",
  monthlyImpressions: 100_000,
  ctrPercent: 5,
  avdPercent: 40,
  uploadsPerMonth: 8,
  longFormPercent: 75,
  longFormRpm: 6,
  shortsRpm: 2,
  sponsorFillPercent: 25,
  sponsorCpm: 50,
  productClickPercent: 2,
  productConversionPercent: 10,
  productOrderValue: 20,
  monthlyGrowthPercent: 0,
};

test("turns impressions into views and weights AdSense by the video mix", () => {
  const { monthly } = modelRevenue(input);
  assert.equal(monthly.views, 5_000);
  assert.equal(monthly.blendedRpm, 5);
  assert.equal(monthly.adSense, 25);
  assert.equal(modelRevenue({ ...input, longFormPercent: 0 }).monthly.adSense, 10);
  assert.equal(modelRevenue({ ...input, longFormPercent: 100 }).monthly.adSense, 30);
});

test("adds filled sponsor placements and sales from the product funnel", () => {
  const { monthly, annualRunRate, projectedRevenue } = modelRevenue(input);
  assert.equal(monthly.sponsors, 100);
  assert.equal(monthly.productClicks, 100);
  assert.equal(monthly.productOrders, 10);
  assert.equal(monthly.products, 200);
  assert.equal(monthly.total, 325);
  assert.equal(annualRunRate, 3_900);
  assert.equal(projectedRevenue, 3_900);
});

test("recalculates annual run rate for each independent what-if change", () => {
  const { whatIf } = modelRevenue({ ...input, monthlyGrowthPercent: 20 });
  assert.deepEqual(whatIf.map(({ label, annualDelta }) => [label, Number(annualDelta.toFixed(2))]), [
    ["CTR +1 pp", 540],
    ["Impressions +25%", 675],
    ["Blended RPM +$2", 120],
    ["AVD +10%", 270],
  ]);
  assert.equal(whatIf[0].annualRevenue, 4_440);
});

test("caps CTR and AVD improvements at 100 percent", () => {
  const { annualRunRate, whatIf } = modelRevenue({ ...input, ctrPercent: 100, avdPercent: 100 });
  assert.equal(whatIf[0].annualRevenue, annualRunRate);
  assert.equal(whatIf[3].annualDelta, 0);
  assert.equal(modelRevenue({ ...input, avdPercent: 0 }).whatIf[3].annualDelta, 0);
});

test("compounds impressions after month 1 and keeps monthly sponsorships flat", () => {
  const { projection, projectedRevenue, annualRunRate } = modelRevenue({ ...input, monthlyGrowthPercent: 10 });
  assert.equal(projection.length, 12);
  assert.equal(projection[0].impressions, 100_000);
  assert.equal(projection[0].total, 325);
  assert.equal(Number(projection[1].views.toFixed(2)), 5_500);
  assert.equal(projection[11].sponsors, 100);
  assert.equal(Number(projection[11].impressions.toFixed(2)), 285_311.67);
  assert.equal(Number(projectedRevenue.toFixed(2)), 6_011.46);
  assert.equal(annualRunRate, 3_900);
  assert.equal(modelRevenue({ ...input, monthlyGrowthPercent: -100 }).projection[1].total, 100);
});

test("exports the inputs, revenue, sensitivity, assumptions, and projection in both formats", () => {
  const scenario = modelRevenue(input);
  const csv = exportRevenueScenario(scenario, "csv").split("\r\n");
  assert.equal(csv[0], "Section,Scenario or month,Metric,Value");
  assert.ok(csv.includes("Assumptions,,Niche,Gaming"));
  assert.ok(csv.includes("Summary,,Annual run rate (USD),3900.00"));
  assert.ok(csv.includes("What-if,CTR +1 pp,Annual delta (USD),540.00"));
  assert.ok(csv.includes("Projection,12,Total (USD),325.00"));
  assert.ok(csv.some((row) => row.startsWith('Model notes,,Sponsorships,"') && row.endsWith('impressions."')));

  const markdown = exportRevenueScenario(scenario, "md");
  assert.match(markdown, /^# YouTube channel revenue scenario\n/);
  assert.match(markdown, /\| Product conversion rate \(%\) \| 10 \|/);
  assert.match(markdown, /\| Annual run rate \(USD\) \| 3900\.00 \|/);
  assert.match(markdown, /\| CTR \+1 pp \| 4440\.00 \| 540\.00 \|/);
  assert.match(markdown, /\| 12 \| 100000\.00 \| 5000\.00 \| 25\.00 \| 100\.00 \| 200\.00 \| 325\.00 \|/);
  assert.match(markdown, /## Model notes\n/);
});
