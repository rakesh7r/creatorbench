"use client";

import { useId, useState, type ReactNode } from "react";
import { Calculator, Download } from "lucide-react";
import { formatCount, formatPercent, formatUsd } from "@/lib/rate-calculator";
import {
  AVD_ASSUMPTION,
  DEFAULT_REVENUE_INPUT,
  RPM_PRESETS,
  SHORTS_RPM_BENCHMARK,
  SPONSOR_ASSUMPTION,
  exportRevenueScenario,
  modelRevenue,
  type RevenueModelInput,
} from "@/lib/yt-ctr-rpm-calculator";

const panelClass = "min-w-0 space-y-3 rounded-[6px] border border-hairline bg-surface p-4";
const labelClass = "block text-[12px] text-ink-muted";
const headingClass = "font-mono text-[11px] uppercase tracking-[0.06em] text-ink-muted";
const focusClass = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter";
const fieldClass = `w-full min-w-0 rounded-[4px] border border-hairline-strong bg-canvas px-2.5 py-1.5 text-[13px] text-ink ${focusClass}`;

type NumericField = Exclude<keyof RevenueModelInput, "niche">;

export function YtCtrRpmCalculatorToolView({ onRunComplete }: { onRunComplete?: () => void }) {
  const [input, setInput] = useState(DEFAULT_REVENUE_INPUT);
  const [notice, setNotice] = useState("");
  const id = useId();
  const scenario = modelRevenue(input);
  const { monthly, assumptions, annualRunRate, projectedRevenue, whatIf, projection } = scenario;
  const revenueSources = [
    { label: "AdSense", amount: monthly.adSense, color: "bg-butter" },
    { label: "Sponsors", amount: monthly.sponsors, color: "bg-sage" },
    { label: "Products / affiliates", amount: monthly.products, color: "bg-ink-muted" },
  ];

  function update(patch: Partial<RevenueModelInput>) {
    setInput((current) => ({ ...current, ...patch }));
    setNotice("");
  }

  function numberField(key: NumericField, label: string, { min = 0, max, step = "any" }: {
    min?: number;
    max?: number;
    step?: number | "any";
  } = {}) {
    return (
      <label className="min-w-0 space-y-1">
        <span className={labelClass}>{label}</span>
        <input
          type="number"
          min={min}
          max={max}
          step={step}
          value={Number.isNaN(input[key]) ? "" : input[key]}
          onChange={(event) => update({ [key]: event.currentTarget.valueAsNumber })}
          onBlur={() => {
            if (input[key] !== assumptions[key]) update({ [key]: assumptions[key] });
          }}
          className={`${fieldClass} font-mono`}
        />
      </label>
    );
  }

  function download(format: "md" | "csv") {
    const content = exportRevenueScenario(scenario, format);
    const mime = format === "csv" ? "text/csv" : "text/markdown";
    const url = URL.createObjectURL(new Blob([content], { type: `${mime};charset=utf-8` }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `youtube-revenue-scenario.${format}`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice(`${format === "csv" ? "CSV" : "Markdown"} scenario exported.`);
    onRunComplete?.();
  }

  return (
    <div className="mx-auto w-full max-w-[1260px] space-y-6 px-5 py-8 lg:px-9 lg:py-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="rounded-[6px] border border-hairline bg-surface p-2 text-butter">
            <Calculator size={20} aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-[22px] font-semibold tracking-display text-ink sm:text-[26px]">
              YouTube CTR, AVD, RPM &amp; Channel Revenue Modeler
            </h1>
            <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-ink-muted">
              Estimate revenue from ads, sponsors, and sales. See which changes make the biggest difference over a year.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Export scenario">
          {(["md", "csv"] as const).map((format) => (
            <button
              key={format}
              type="button"
              onClick={() => download(format)}
              className={`inline-flex items-center gap-1.5 rounded-[4px] border border-hairline bg-canvas px-3 py-2 text-[12px] font-semibold text-ink hover:border-butter ${focusClass}`}
            >
              <Download size={14} aria-hidden="true" /> Export .{format}
            </button>
          ))}
          <p role="status" className="basis-full text-[12px] text-sage empty:sr-only">{notice}</p>
        </div>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="space-y-4">
          <section className={panelClass}>
            <h2 className={headingClass}>Audience and growth</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {numberField("monthlyImpressions", "Monthly impressions", { step: 1 })}
              {numberField("ctrPercent", "Impressions CTR (%)", { max: 100 })}
              {numberField("uploadsPerMonth", "Uploads per month")}
              {numberField("monthlyGrowthPercent", "Monthly impression growth (%)", { min: -100, max: 100 })}
            </div>
            <PercentSlider label="Avg. view duration (% of video)" value={input.avdPercent} onChange={(value) => update({ avdPercent: value })} />
            <PercentSlider label="Long-form share of views" value={input.longFormPercent} onChange={(value) => update({ longFormPercent: value })}>
              <span className="text-[11px] text-ink-muted">{formatPercent(100 - input.longFormPercent)} Shorts</span>
            </PercentSlider>
            <p className="text-[11px] leading-relaxed text-ink-muted">
              Views are impressions × CTR. Use an estimated share of engaged Shorts views for the ad model.
            </p>
          </section>

          <section className={panelClass}>
            <h2 className={headingClass}>Ads and sponsorships</h2>
            <label className="block space-y-1">
              <span className={labelClass}>Niche preset</span>
              <select
                value={input.niche}
                onChange={(event) => {
                  const niche = event.currentTarget.value as RevenueModelInput["niche"];
                  update({ niche, longFormRpm: RPM_PRESETS[niche].longFormRpm, shortsRpm: SHORTS_RPM_BENCHMARK });
                }}
                className={fieldClass}
              >
                {Object.entries(RPM_PRESETS).map(([niche, { label }]) => <option key={niche} value={niche}>{label}</option>)}
              </select>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              {numberField("longFormRpm", "Long-form ad RPM (USD)")}
              {numberField("shortsRpm", "Shorts ad RPM (USD)")}
              {numberField("sponsorCpm", "Sponsor CPM (USD)")}
              {numberField("sponsorFillPercent", "Uploads with a sponsor (%)", { max: 100 })}
            </div>
            <p className="text-[11px] leading-relaxed text-ink-muted">
              RPM is ad revenue per 1,000 views. Presets are editable estimates. {SPONSOR_ASSUMPTION}
            </p>
          </section>

          <section className={panelClass}>
            <h2 className={headingClass}>Product and affiliate funnel</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {numberField("productClickPercent", "Viewers who click (%)", { max: 100 })}
              {numberField("productConversionPercent", "Clicks that convert (%)", { max: 100 })}
              {numberField("productOrderValue", "Revenue per order (USD)")}
            </div>
            <p className="text-[11px] leading-relaxed text-ink-muted">For affiliates, use the average commission per order.</p>
          </section>
        </div>

        <div className="space-y-4">
          <section className={panelClass}>
            <h2 className={headingClass}>Revenue outlook</h2>
            <dl className="grid gap-2 sm:grid-cols-2">
              <Metric label="Annual run rate" value={formatUsd(annualRunRate, 2)} detail="At the current monthly rate" />
              <Metric label="12-month projection" value={formatUsd(projectedRevenue, 2)} detail="With monthly impression growth" />
              <Metric label="Monthly revenue" value={formatUsd(monthly.total, 2)} detail={`${formatCount(monthly.views)} modeled views`} />
              <Metric label="Blended ad RPM" value={formatUsd(monthly.blendedRpm, 2)} detail="Weighted by long-form and Shorts views" />
            </dl>
          </section>

          <section className={panelClass}>
            <h2 className={headingClass}>Monthly revenue breakdown</h2>
            <div className="flex h-3 overflow-hidden rounded-full border border-hairline bg-canvas" aria-hidden="true">
              {monthly.total > 0 && revenueSources.map(({ label, amount, color }) => (
                <div key={label} className={color} style={{ width: `${(amount / monthly.total) * 100}%` }} />
              ))}
            </div>
            <dl className="space-y-2">
              {revenueSources.map(({ label, amount, color }) => (
                <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-3 text-[12px]">
                  <dt className="flex items-center gap-2 text-ink-muted"><span className={`size-2 rounded-full ${color}`} aria-hidden="true" />{label}</dt>
                  <dd className="font-mono text-ink">{formatUsd(amount, 2)}</dd>
                </div>
              ))}
            </dl>
            <p className="text-[11px] text-ink-muted">
              Product funnel · {formatCount(monthly.productClicks)} clicks → {formatCount(monthly.productOrders)} orders / month
            </p>
          </section>

          <section className={panelClass}>
            <h2 id={`${id}-what-if`} className={headingClass}>What-if leverage table</h2>
            <table aria-labelledby={`${id}-what-if`} className="w-full text-left text-[12px]">
              <thead className="text-ink-muted">
                <tr>
                  <th scope="col" className="pb-2 font-medium">Change</th>
                  <th scope="col" className="px-2 pb-2 text-right font-medium">Annual run rate</th>
                  <th scope="col" className="pb-2 text-right font-medium">Annual lift</th>
                </tr>
              </thead>
              <tbody className="text-ink">
                {whatIf.map(({ label, annualRevenue, annualDelta }) => (
                  <tr key={label} className="border-t border-hairline">
                    <th scope="row" className="py-2 font-medium">{label}</th>
                    <td className="break-all px-2 text-right font-mono">{formatUsd(annualRevenue, 2)}</td>
                    <td className="break-all text-right font-mono text-sage">{annualDelta > 0 ? "+" : ""}{formatUsd(annualDelta, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-[11px] leading-relaxed text-ink-muted">
              Each row changes one assumption. {AVD_ASSUMPTION}
            </p>
          </section>
        </div>
      </div>

      <section className={panelClass}>
        <h2 id={`${id}-projection`} className={headingClass}>12-month projection</h2>
        <p className="text-[12px] text-ink-muted">
          Month 1 uses your current numbers. From month 2, impressions compound at {formatPercent(assumptions.monthlyGrowthPercent)} per month. Sponsorship revenue stays flat.
        </p>
        <div role="region" aria-labelledby={`${id}-projection`} tabIndex={0} className={`overflow-x-auto ${focusClass}`}>
          <table aria-label="Monthly impressions, views, and revenue in USD" className="w-full min-w-[580px] text-[12px]">
            <thead className="text-ink-muted">
              <tr>
                <th scope="col" className="pb-2 text-left font-medium">Month</th>
                {["Impressions", "Views", "AdSense", "Sponsors", "Products", "Total"].map((label) => (
                  <th key={label} scope="col" className="pb-2 pl-3 text-right font-medium">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="font-mono text-ink">
              {projection.map((month) => (
                <tr key={month.month} className="border-t border-hairline text-right">
                  <th scope="row" className="py-2 text-left font-medium">{month.month}</th>
                  <td className="pl-3">{formatCount(month.impressions)}</td>
                  <td className="pl-3">{formatCount(month.views)}</td>
                  <td className="pl-3">{formatUsd(month.adSense, 2)}</td>
                  <td className="pl-3">{formatUsd(month.sponsors, 2)}</td>
                  <td className="pl-3">{formatUsd(month.products, 2)}</td>
                  <td className="pl-3 font-semibold">{formatUsd(month.total, 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function PercentSlider({ label, value, onChange, children }: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  children?: ReactNode;
}) {
  return (
    <div className="space-y-1">
      <label className="block">
        <span className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className={labelClass}>{label}</span>
          <span className="font-mono text-[12px] text-ink" aria-hidden="true">{formatPercent(value)}</span>
        </span>
        <input
          type="range"
          min={0}
          max={100}
          value={value}
          onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
          aria-valuetext={formatPercent(value)}
          className={`w-full ${focusClass}`}
        />
      </label>
      {children}
    </div>
  );
}

function Metric({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="min-w-0 rounded-[5px] border border-hairline bg-canvas px-3 py-2.5">
      <dt className="font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">{label}</dt>
      <dd className="mt-1 break-all font-mono text-lg font-semibold tracking-display text-ink">{value}</dd>
      <dd className="text-[11px] leading-snug text-ink-muted">{detail}</dd>
    </div>
  );
}
