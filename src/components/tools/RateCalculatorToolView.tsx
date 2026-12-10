"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Calculator, Check, Copy } from "lucide-react";
import {
  ANCHOR_RATIO,
  BUNDLE_OPTIONS,
  CHANNELS,
  DEFAULT_RATE_INPUT,
  EXCLUSIVITY_OPTIONS,
  FLOOR_RATIO,
  NICHE_OPTIONS,
  PLACEMENT_OPTIONS,
  PLATFORM_OPTIONS,
  ROW_GEO_INDEX,
  RUSH_PREMIUM,
  SHORTFORM_CHANNELS,
  SOCIAL_CHANNELS,
  USAGE_OPTIONS,
  buildPitchEmail,
  calculatePackages,
  calculateRate,
  defaultConversionPercent,
  defaultCtrPercent,
  formatCount,
  formatFlexibleUsd,
  formatMultiplier,
  formatPercent,
  formatUsd,
  parseMetric,
  sameCommercialTerms,
  type ExclusivityId,
  type NicheId,
  type PackageTier,
  type PlacementId,
  type RateCalculatorInput,
  type RatePlatform,
  type ShortformChannel,
  type SocialChannel,
  type UsageRightsId,
  type BundleSize,
} from "@/lib/rate-calculator";

interface RateCalculatorToolViewProps {
  onRunComplete: () => void;
}

interface RateForm {
  platform: RatePlatform;
  shortformChannel: ShortformChannel;
  socialChannel: SocialChannel;
  youtubeViews: string;
  newsletterSubscribers: string;
  newsletterOpenRate: string;
  podcastDownloads: string;
  shortformViews: string;
  socialImpressions: string;
  niche: NicheId;
  tier1Percent: number;
  placement: PlacementId;
  usageRights: UsageRightsId;
  exclusivity: ExclusivityId;
  rush: boolean;
  bundleSize: BundleSize;
  ctrPercent: string;
  conversionPercent: string;
  creatorName: string;
  brandName: string;
  offer: string;
  replyEmail: string;
}

const fieldClass =
  "w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-[12.5px] text-ink outline-none placeholder:text-ink-subtle focus:border-butter focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-butter";

function formatInputNumber(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
}

function createDefaultForm(): RateForm {
  const seed = DEFAULT_RATE_INPUT;
  return {
    platform: seed.platform,
    shortformChannel: seed.shortformChannel,
    socialChannel: seed.socialChannel,
    youtubeViews: formatInputNumber(seed.youtubeViews),
    newsletterSubscribers: formatInputNumber(seed.newsletterSubscribers),
    newsletterOpenRate: formatInputNumber(seed.newsletterOpenRate),
    podcastDownloads: formatInputNumber(seed.podcastDownloads),
    shortformViews: formatInputNumber(seed.shortformViews),
    socialImpressions: formatInputNumber(seed.socialImpressions),
    niche: seed.niche,
    tier1Percent: seed.tier1Percent,
    placement: seed.placement,
    usageRights: seed.usageRights,
    exclusivity: seed.exclusivity,
    rush: seed.rush,
    bundleSize: seed.bundleSize,
    ctrPercent: "",
    conversionPercent: "",
    creatorName: "",
    brandName: "",
    offer: "",
    replyEmail: "",
  };
}

function overridePercent(raw: string): number | null {
  if (raw.trim() === "") return null;
  const cleaned = raw.replace(/[$,%\s,]/g, "");
  if (cleaned === "" || cleaned === "." || cleaned === "-") return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

function toInput(form: RateForm): RateCalculatorInput {
  return {
    platform: form.platform,
    shortformChannel: form.shortformChannel,
    socialChannel: form.socialChannel,
    youtubeViews: parseMetric(form.youtubeViews),
    newsletterSubscribers: parseMetric(form.newsletterSubscribers),
    newsletterOpenRate: parseMetric(form.newsletterOpenRate),
    podcastDownloads: parseMetric(form.podcastDownloads),
    shortformViews: parseMetric(form.shortformViews),
    socialImpressions: parseMetric(form.socialImpressions),
    niche: form.niche,
    tier1Percent: form.tier1Percent,
    placement: form.placement,
    usageRights: form.usageRights,
    exclusivity: form.exclusivity,
    rush: form.rush,
    bundleSize: form.bundleSize,
    ctrPercent: overridePercent(form.ctrPercent),
    conversionPercent: overridePercent(form.conversionPercent),
  };
}

export function RateCalculatorToolView({ onRunComplete }: RateCalculatorToolViewProps) {
  const [form, setForm] = useState<RateForm>(createDefaultForm);
  const [status, setStatus] = useState("");
  const baseId = useId();
  const previewRef = useRef<HTMLTextAreaElement>(null);
  const statusTimer = useRef<number | null>(null);

  const input = useMemo(() => toInput(form), [form]);
  const quote = useMemo(() => calculateRate(input), [input]);
  const packages = useMemo(() => calculatePackages(input), [input]);
  const email = useMemo(
    () =>
      buildPitchEmail(input, {
        creatorName: form.creatorName,
        brandName: form.brandName,
        offer: form.offer,
        replyEmail: form.replyEmail,
      }),
    [form.brandName, form.creatorName, form.offer, form.replyEmail, input],
  );
  const ctrDefault = defaultCtrPercent(input);
  const conversionDefault = defaultConversionPercent(input);
  const customCtr = form.ctrPercent.trim() !== "";
  const customConversion = form.conversionPercent.trim() !== "";

  useEffect(() => {
    return () => {
      if (statusTimer.current !== null) window.clearTimeout(statusTimer.current);
    };
  }, []);

  function patch(partial: Partial<RateForm>) {
    setForm((current) => ({ ...current, ...partial }));
  }

  function note(message: string) {
    setStatus(message);
    if (statusTimer.current !== null) window.clearTimeout(statusTimer.current);
    statusTimer.current = window.setTimeout(() => setStatus(""), 2800);
  }

  async function copyPitch() {
    if (!quote.ready) return;
    try {
      await navigator.clipboard.writeText(email);
      note("Pitch email copied.");
      onRunComplete();
    } catch {
      previewRef.current?.focus();
      previewRef.current?.select();
      note("Clipboard is blocked. The pitch is selected so you can copy it.");
    }
  }

  function applyTier(tier: PackageTier) {
    patch({
      usageRights: tier.usageRights,
      exclusivity: tier.exclusivity,
      rush: tier.rush,
      bundleSize: tier.bundleSize,
    });
    note(`${tier.name} terms applied to the custom quote.`);
  }

  return (
    <div className="mx-auto w-full max-w-[1260px] px-5 py-8 lg:px-9 lg:py-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="rounded-[6px] border border-hairline bg-surface p-2 text-butter">
            <Calculator size={20} aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-[22px] font-semibold tracking-display text-ink sm:text-[26px]">
              Sponsorship Rate &amp; Deal Calculator
            </h1>
            <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-ink-muted">
              Price a creator sponsorship from audience, niche, geography, placement, and rights. Copy a pitch with the full breakdown.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-sage-border bg-sage-bg px-2.5 py-0.5 text-[11px] font-medium text-sage">
            <span className="h-1.5 w-1.5 rounded-full bg-sage" />
            Browser only
          </span>
          <button
            type="button"
            onClick={() => {
              setForm(createDefaultForm());
              note("Sample audience restored.");
            }}
            className="rounded-[4px] border border-hairline bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-muted transition-colors hover:border-butter hover:text-ink"
          >
            Reset sample
          </button>
        </div>
      </header>

      <div className="sticky top-12 z-20 -mx-5 mt-4 border-y border-hairline bg-canvas px-5 py-2.5 xl:hidden">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-ink-subtle">Recommended</p>
            <p className="font-mono text-[18px] font-semibold tracking-display text-ink">
              {formatUsd(quote.recommended)}
            </p>
          </div>
          <p className="text-right font-mono text-[11px] leading-relaxed text-ink-muted">
            {formatUsd(quote.floor)} floor
            <br />
            {formatUsd(quote.anchor)} anchor
          </p>
          <button
            type="button"
            onClick={() => void copyPitch()}
            disabled={!quote.ready}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-[4px] bg-butter px-2.5 py-2 text-[12px] font-semibold text-butter-ink hover:bg-butter-hover disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Copy size={13} aria-hidden="true" />
            Copy
          </button>
        </div>
      </div>

      <p role="status" className="mt-3 text-[12px] text-sage empty:sr-only">
        {status}
      </p>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <div className="space-y-4">
          <section className="space-y-3.5 rounded-[6px] border border-hairline bg-surface p-4">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.06em] text-ink-subtle">
              Pitch details
            </h2>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Field id={`${baseId}-creator`} label="Creator name">
                <input
                  id={`${baseId}-creator`}
                  value={form.creatorName}
                  onChange={(event) => patch({ creatorName: event.target.value })}
                  placeholder="Avery Chen"
                  autoComplete="name"
                  maxLength={80}
                  className={fieldClass}
                />
              </Field>
              <Field id={`${baseId}-brand`} label="Brand">
                <input
                  id={`${baseId}-brand`}
                  value={form.brandName}
                  onChange={(event) => patch({ brandName: event.target.value })}
                  placeholder="Northwind"
                  autoComplete="organization"
                  maxLength={80}
                  className={fieldClass}
                />
              </Field>
              <Field id={`${baseId}-offer`} label="Offer">
                <input
                  id={`${baseId}-offer`}
                  value={form.offer}
                  onChange={(event) => patch({ offer: event.target.value })}
                  placeholder="Spring launch"
                  maxLength={140}
                  className={fieldClass}
                />
              </Field>
              <Field id={`${baseId}-email`} label="Reply email">
                <input
                  id={`${baseId}-email`}
                  type="email"
                  value={form.replyEmail}
                  onChange={(event) => patch({ replyEmail: event.target.value })}
                  placeholder="partners@studio.com"
                  autoComplete="email"
                  maxLength={120}
                  className={fieldClass}
                />
              </Field>
            </div>
          </section>

          <section className="space-y-3.5 rounded-[6px] border border-hairline bg-surface p-4">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.06em] text-ink-subtle">
              Platform and audience
            </h2>
            <ChoiceGroup
              label="Platform"
              value={form.platform}
              layout="grid"
              options={PLATFORM_OPTIONS}
              onChange={(platform) => patch({ platform })}
            />

            {form.platform === "shortform" && (
              <ChoiceGroup
                label="Short-form channel"
                value={form.shortformChannel}
                layout="grid"
                options={SHORTFORM_CHANNELS.map((id) => ({
                  id,
                  label: CHANNELS[id].label,
                  hint: `${formatUsd(CHANNELS[id].baseCpm)} base CPM`,
                }))}
                onChange={(shortformChannel) => patch({ shortformChannel })}
              />
            )}

            {form.platform === "social" && (
              <ChoiceGroup
                label="Social channel"
                value={form.socialChannel}
                layout="grid"
                options={SOCIAL_CHANNELS.map((id) => ({
                  id,
                  label: CHANNELS[id].label,
                  hint: `${formatUsd(CHANNELS[id].baseCpm)} base CPM`,
                }))}
                onChange={(socialChannel) => patch({ socialChannel })}
              />
            )}

            {form.platform === "newsletter" ? (
              <div className="grid gap-2.5 sm:grid-cols-2">
                <Field id={`${baseId}-subs`} label="Subscribers" hint="The quote uses expected opens, not the full list.">
                  <input
                    id={`${baseId}-subs`}
                    inputMode="decimal"
                    value={form.newsletterSubscribers}
                    onChange={(event) => patch({ newsletterSubscribers: event.target.value })}
                    className={fieldClass}
                  />
                </Field>
                <Field id={`${baseId}-open`} label="Open rate %">
                  <input
                    id={`${baseId}-open`}
                    inputMode="decimal"
                    value={form.newsletterOpenRate}
                    onChange={(event) => patch({ newsletterOpenRate: event.target.value })}
                    className={fieldClass}
                  />
                </Field>
              </div>
            ) : (
              <Field
                id={`${baseId}-metric`}
                label={metricLabel(form.platform)}
                hint={metricHint(form.platform)}
              >
                <input
                  id={`${baseId}-metric`}
                  inputMode="decimal"
                  value={metricValue(form)}
                  onChange={(event) => patch(metricPatch(form.platform, event.target.value))}
                  className={fieldClass}
                />
              </Field>
            )}

            <p className="text-[12px] text-ink-muted">
              Counted impressions{" "}
              <span className="font-mono text-ink">{formatCount(quote.impressions)}</span>
              <span className="text-ink-subtle"> · {quote.audienceSummary}</span>
              <span className="text-ink-subtle"> · {formatUsd(quote.baseCpm, 2)} base CPM</span>
            </p>
          </section>

          <section className="space-y-3.5 rounded-[6px] border border-hairline bg-surface p-4">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.06em] text-ink-subtle">
              Niche and geography
            </h2>
            <ChoiceGroup
              label="Niche multiplier"
              value={form.niche}
              options={NICHE_OPTIONS.map((option) => ({
                id: option.id,
                label: option.label,
                hint: formatMultiplier(option.multiplier),
              }))}
              onChange={(niche) => patch({ niche })}
            />
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-3">
                <label htmlFor={`${baseId}-tier1`} className="text-[11px] text-ink-subtle">
                  Tier 1 audience mix
                </label>
                <span className="font-mono text-[12px] text-ink">
                  {form.tier1Percent}% · {formatMultiplier(quote.geoMultiplier)}
                </span>
              </div>
              <input
                id={`${baseId}-tier1`}
                type="range"
                min={0}
                max={100}
                step={1}
                value={form.tier1Percent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={form.tier1Percent}
                aria-valuetext={`${form.tier1Percent}% of the audience is in the US, UK, Canada, or Australia`}
                onChange={(event) => patch({ tier1Percent: Number(event.target.value) })}
                className="w-full"
              />
              <p className="text-[10.5px] leading-relaxed text-ink-muted">
                US, UK, Canada, and Australia. Everyone else is priced at {formatPercent(ROW_GEO_INDEX * 100)} of Tier 1.
              </p>
            </div>
          </section>

          <section className="space-y-3.5 rounded-[6px] border border-hairline bg-surface p-4">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.06em] text-ink-subtle">
              Placement
            </h2>
            <ChoiceGroup
              label="Placement type"
              value={form.placement}
              options={PLACEMENT_OPTIONS.map((option) => ({
                id: option.id,
                label: option.label,
                hint: formatMultiplier(option.multiplier),
              }))}
              onChange={(placement) => patch({ placement })}
            />
            <p className="text-[12px] text-ink">
              This quote sells a <span className="font-medium">{quote.placementLabel}</span>.
            </p>
          </section>

          <section className="space-y-3.5 rounded-[6px] border border-hairline bg-surface p-4">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.06em] text-ink-subtle">
              Deal terms
            </h2>
            <ChoiceGroup
              label="Usage rights and whitelisting"
              value={form.usageRights}
              options={USAGE_OPTIONS.map((option) => ({
                id: option.id,
                label: option.label,
                hint: option.multiplier === 1 ? "Included" : formatMultiplier(option.multiplier),
              }))}
              onChange={(usageRights) => patch({ usageRights })}
            />
            <ChoiceGroup
              label="Category exclusivity"
              value={form.exclusivity}
              options={EXCLUSIVITY_OPTIONS.map((option) => ({
                id: option.id,
                label: option.label,
                hint: option.multiplier === 1 ? "Included" : formatMultiplier(option.multiplier),
              }))}
              onChange={(exclusivity) => patch({ exclusivity })}
            />
            <label
              className={`flex cursor-pointer items-center justify-between gap-3 rounded-[5px] border bg-canvas px-3 py-2.5 ${
                form.rush ? "border-butter" : "border-hairline"
              }`}
            >
              <span>
                <span className="block text-[12.5px] font-medium text-ink">Rush turnaround</span>
                <span className="block text-[11px] text-ink-muted">
                  Under 5 days adds {formatPercent(RUSH_PREMIUM * 100)}.
                </span>
              </span>
              <input
                type="checkbox"
                checked={form.rush}
                onChange={(event) => patch({ rush: event.target.checked })}
                className="h-4 w-4"
              />
            </label>
            <ChoiceGroup
              label="Multi-post bundle"
              value={form.bundleSize}
              layout="thirds"
              options={BUNDLE_OPTIONS}
              onChange={(bundleSize) => patch({ bundleSize })}
            />
          </section>

          <section className="space-y-3.5 rounded-[6px] border border-hairline bg-surface p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-mono text-[11px] uppercase tracking-[0.06em] text-ink-subtle">
                Sponsor ROI assumptions
              </h2>
              {(customCtr || customConversion) && (
                <button
                  type="button"
                  onClick={() => patch({ ctrPercent: "", conversionPercent: "" })}
                  className="text-[11px] font-medium text-ink-muted hover:text-ink"
                >
                  Use defaults
                </button>
              )}
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Field
                id={`${baseId}-ctr`}
                label="CTR %"
                hint={
                  customCtr
                    ? "Custom CTR. Clear the field to use the platform default."
                    : `Platform default ${formatPercent(ctrDefault)} of impressions.`
                }
              >
                <input
                  id={`${baseId}-ctr`}
                  inputMode="decimal"
                  value={form.ctrPercent}
                  placeholder={String(ctrDefault)}
                  onChange={(event) => patch({ ctrPercent: event.target.value })}
                  className={fieldClass}
                />
              </Field>
              <Field
                id={`${baseId}-cvr`}
                label="Conversion %"
                hint={
                  customConversion
                    ? "Custom conversion. Clear the field to use the niche default."
                    : `${quote.nicheLabel} default ${formatPercent(conversionDefault)} of clicks.`
                }
              >
                <input
                  id={`${baseId}-cvr`}
                  inputMode="decimal"
                  value={form.conversionPercent}
                  placeholder={String(conversionDefault)}
                  onChange={(event) => patch({ conversionPercent: event.target.value })}
                  className={fieldClass}
                />
              </Field>
            </div>
          </section>
        </div>

        <div className="space-y-4">
          <section className="space-y-4 rounded-[6px] border border-hairline bg-surface p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-mono text-[11px] uppercase tracking-[0.06em] text-ink-subtle">
                Rate range
              </h2>
              <button
                type="button"
                onClick={() => void copyPitch()}
                disabled={!quote.ready}
                className="hidden items-center gap-1.5 rounded-[4px] bg-butter px-2.5 py-1.5 text-[12px] font-semibold text-butter-ink hover:bg-butter-hover disabled:cursor-not-allowed disabled:opacity-40 xl:inline-flex"
              >
                <Copy size={13} aria-hidden="true" />
                Copy pitch email
              </button>
            </div>

            {!quote.ready && (
              <p className="text-[12.5px] text-ink-muted">
                {quote.impressions > 0
                  ? "This audience prices below $1. Raise the metric or choose a stronger placement."
                  : "Add an audience metric to price this placement."}
              </p>
            )}

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-[6px] border border-sage-border bg-sage-bg px-2.5 py-2.5 sm:px-3">
                <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-sage">Floor</p>
                <p className="mt-1 font-mono text-[16px] font-semibold tracking-display text-ink sm:text-lg">
                  {formatUsd(quote.floor)}
                </p>
                <p className="text-[10px] text-ink-muted">Walk-away</p>
              </div>
              <div className="rounded-[6px] bg-butter px-2.5 py-2.5 text-butter-ink sm:px-3">
                <p className="font-mono text-[10px] uppercase tracking-[0.06em]">Recommended</p>
                <p className="mt-1 font-mono text-[16px] font-semibold tracking-display sm:text-lg">
                  {formatUsd(quote.recommended)}
                </p>
                <p className="text-[10px] opacity-80">Quote this</p>
              </div>
              <div className="rounded-[6px] border border-hairline bg-canvas px-2.5 py-2.5 sm:px-3">
                <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-ink-subtle">Anchor</p>
                <p className="mt-1 font-mono text-[16px] font-semibold tracking-display text-ink sm:text-lg">
                  {formatUsd(quote.anchor)}
                </p>
                <p className="text-[10px] text-ink-muted">High</p>
              </div>
            </div>
            <p className="text-[10.5px] leading-relaxed text-ink-muted">
              Floor is {formatPercent(FLOOR_RATIO * 100)} of the recommended rate. Anchor is {formatPercent(ANCHOR_RATIO * 100)}. Both are rounded to a clean quote.
            </p>

            <div className="grid grid-cols-2 gap-2">
              <MetricTile
                label="Effective CPM"
                value={formatUsd(quote.effectiveCpm, 2)}
                detail="Recommended price per 1,000 impressions"
              />
              <MetricTile
                label="Counted impressions"
                value={formatCount(quote.impressions * quote.posts)}
                detail={quote.posts === 1 ? "This placement" : `${quote.posts} placements`}
              />
              <MetricTile
                label="Estimated clicks"
                value={formatCount(quote.estimatedClicks)}
                detail={`${formatPercent(quote.ctrPercent)} CTR`}
              />
              <MetricTile
                label="Estimated CPA"
                value={quote.cpa === null ? "—" : formatFlexibleUsd(quote.cpa)}
                detail={
                  quote.cpa === null
                    ? "No modeled actions at this CTR"
                    : `${formatCount(quote.estimatedActions)} actions · ${quote.cpc === null ? "" : `${formatFlexibleUsd(quote.cpc)} CPC`}`
                }
              />
            </div>
          </section>

          <section className="space-y-3 rounded-[6px] border border-hairline bg-surface p-4">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.06em] text-ink-subtle">
              How the rate is built
            </h2>
            <dl className="space-y-1.5">
              <FormulaRow label="Counted impressions" value={formatCount(quote.impressions)} />
              <FormulaRow label="Base CPM" value={formatUsd(quote.baseCpm, 2)} />
              <FormulaRow label={`Niche · ${quote.nicheLabel}`} value={formatMultiplier(quote.nicheMultiplier)} />
              <FormulaRow
                label={`Tier 1 geo · ${formatPercent(quote.tier1Percent)}`}
                value={formatMultiplier(quote.geoMultiplier)}
              />
              <FormulaRow label={quote.placementLabel} value={formatMultiplier(quote.placementMultiplier)} />
              <FormulaRow label={quote.usageLabel} value={formatMultiplier(quote.usageMultiplier)} />
              <FormulaRow label={quote.exclusivityLabel} value={formatMultiplier(quote.exclusivityMultiplier)} />
              <FormulaRow
                label={quote.rush ? "Rush under 5 days" : "Standard turnaround"}
                value={formatMultiplier(quote.rushMultiplier)}
              />
              <FormulaRow label="Placements" value={`${quote.posts}×`} />
              <FormulaRow label="Bundle discount" value={formatPercent(quote.bundleDiscount * 100)} />
            </dl>
            <p className="text-[10.5px] leading-relaxed text-ink-muted">
              Multipliers are rounded for display. The itemized dollars are the quote.
            </p>
          </section>
        </div>
      </div>

      <section className="mt-6 space-y-3 rounded-[6px] border border-hairline bg-surface p-4">
        <h2 className="font-mono text-[11px] uppercase tracking-[0.06em] text-ink-subtle">
          Itemized pricing
        </h2>
        <ul className="space-y-2" aria-label="Pricing breakdown">
          {quote.lineItems.map((line) => (
            <li key={line.id} className="flex items-start justify-between gap-4 text-[12.5px]">
              <span className="text-ink-muted">{line.label}</span>
              <span className={`shrink-0 font-mono ${line.amount < 0 ? "text-sage" : "text-ink"}`}>
                {formatUsd(line.amount, 2)}
              </span>
            </li>
          ))}
        </ul>
        <div className="flex items-start justify-between gap-4 border-t border-hairline pt-2.5">
          <span className="text-[13px] font-semibold text-ink">Recommended</span>
          <span className="font-mono text-[13px] font-semibold text-ink">{formatUsd(quote.recommended)}</span>
        </div>
        {quote.posts > 1 && (
          <p className="text-[11px] text-ink-muted">
            {formatUsd(quote.perPlacement, 2)} per placement after the package discount.
          </p>
        )}
      </section>

      <section className="mt-6 space-y-3">
        <div>
          <h2 className="font-mono text-[11px] uppercase tracking-[0.06em] text-ink-subtle">
            Package quotes
          </h2>
          <p className="mt-1 text-[12.5px] text-ink-muted">
            Starter, Growth, and Partner keep this audience, niche, geography, and placement.
          </p>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {packages.map((tier) => {
            const selected = sameCommercialTerms(input, tier);
            const delta = tier.quote.recommended - packages[0].quote.recommended;
            return (
              <article
                key={tier.id}
                className={`flex min-w-0 flex-col rounded-[6px] border p-4 ${
                  selected ? "border-butter bg-surface" : "border-hairline bg-surface"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-[14px] font-semibold text-ink">{tier.name}</h3>
                    {selected && (
                      <p className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-sage">
                        <Check size={11} aria-hidden="true" />
                        Current terms
                      </p>
                    )}
                  </div>
                  <p className="font-mono text-[18px] font-semibold tracking-display text-ink">
                    {formatUsd(tier.quote.recommended)}
                  </p>
                </div>
                <p className="mt-2 text-[12px] leading-relaxed text-ink-muted">{tier.blurb}</p>
                <p className="mt-2 text-[12px] text-ink">
                  {tier.quote.posts} × {tier.quote.placementLabel}
                </p>
                <p className="mt-1 font-mono text-[11px] text-ink-muted">
                  {formatUsd(tier.quote.effectiveCpm, 2)} CPM · {formatCount(tier.quote.estimatedClicks)} clicks ·{" "}
                  {tier.quote.cpa === null ? "CPA n/a" : `${formatFlexibleUsd(tier.quote.cpa)} CPA`}
                </p>
                {tier.id !== "starter" && delta !== 0 && (
                  <p className="mt-1 text-[11px] text-ink-subtle">
                    {delta > 0 ? `+${formatUsd(delta)}` : formatUsd(delta)} vs Starter
                  </p>
                )}
                <p className="mt-1 text-[11px] text-ink-subtle">
                  Floor {formatUsd(tier.quote.floor)} · anchor {formatUsd(tier.quote.anchor)}
                </p>
                <button
                  type="button"
                  onClick={() => applyTier(tier)}
                  disabled={selected}
                  className="mt-3 inline-flex items-center justify-center rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-[12px] font-medium text-ink hover:border-butter disabled:cursor-default disabled:opacity-60"
                >
                  {selected ? "Current terms" : "Use these terms"}
                </button>
              </article>
            );
          })}
        </div>
      </section>

      <section className="mt-6 space-y-3 rounded-[6px] border border-hairline bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-mono text-[11px] uppercase tracking-[0.06em] text-ink-subtle">
            Pitch email
          </h2>
          <button
            type="button"
            onClick={() => void copyPitch()}
            disabled={!quote.ready}
            className="inline-flex items-center gap-1.5 rounded-[4px] bg-butter px-3 py-2 text-[12.5px] font-semibold text-butter-ink hover:bg-butter-hover disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Copy size={14} aria-hidden="true" />
            Copy pitch email
          </button>
        </div>
        <textarea
          ref={previewRef}
          readOnly
          spellCheck={false}
          aria-label="Pitch email preview"
          value={email}
          rows={14}
          className="w-full resize-y rounded-[4px] border border-hairline bg-canvas px-3 py-2 font-mono text-[11.5px] leading-relaxed text-ink outline-none focus:border-butter"
        />
      </section>
    </div>
  );
}

function metricLabel(platform: RatePlatform): string {
  switch (platform) {
    case "youtube":
      return "Average views, last 30 days";
    case "podcast":
      return "Downloads per episode";
    case "shortform":
      return "Average views";
    case "social":
      return "Average impressions";
    case "newsletter":
      return "Subscribers";
  }
}

function metricHint(platform: RatePlatform): string {
  switch (platform) {
    case "youtube":
      return "Use a typical sponsored video from the last 30 days.";
    case "podcast":
      return "Average downloads over the first 30 days of an episode.";
    case "shortform":
      return "Average views on a sponsored Reel or TikTok.";
    case "social":
      return "Average impressions on a sponsored post.";
    case "newsletter":
      return "The quote uses expected opens, not the full list.";
  }
}

function metricValue(form: RateForm): string {
  switch (form.platform) {
    case "youtube":
      return form.youtubeViews;
    case "podcast":
      return form.podcastDownloads;
    case "shortform":
      return form.shortformViews;
    case "social":
      return form.socialImpressions;
    case "newsletter":
      return form.newsletterSubscribers;
  }
}

function metricPatch(platform: RatePlatform, value: string): Partial<RateForm> {
  switch (platform) {
    case "youtube":
      return { youtubeViews: value };
    case "podcast":
      return { podcastDownloads: value };
    case "shortform":
      return { shortformViews: value };
    case "social":
      return { socialImpressions: value };
    case "newsletter":
      return { newsletterSubscribers: value };
  }
}

function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-1">
      <label htmlFor={id} className="text-[11px] text-ink-subtle">
        {label}
      </label>
      {children}
      {hint ? <p className="text-[10.5px] leading-relaxed text-ink-muted">{hint}</p> : null}
    </div>
  );
}

function ChoiceGroup<T extends string | number>({
  label,
  value,
  options,
  onChange,
  layout = "wrap",
}: {
  label: string;
  value: T;
  options: readonly { id: T; label: string; hint?: string }[];
  onChange: (id: T) => void;
  layout?: "wrap" | "grid" | "thirds";
}) {
  const layoutClass =
    layout === "grid"
      ? "grid grid-cols-2 gap-1.5 sm:grid-cols-3"
      : layout === "thirds"
        ? "grid grid-cols-3 gap-1.5"
        : "flex flex-wrap gap-1.5";

  return (
    <fieldset className="min-w-0 border-0 p-0">
      <legend className="mb-1.5 text-[11px] text-ink-subtle">{label}</legend>
      <div className={layoutClass}>
        {options.map((option) => {
          const active = option.id === value;
          return (
            <button
              key={String(option.id)}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(option.id)}
              className={`rounded-[4px] px-2.5 py-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-butter ${
                layout === "wrap" ? "" : "w-full"
              } ${
                active
                  ? "bg-butter font-semibold text-butter-ink"
                  : "border border-hairline bg-canvas font-medium text-ink hover:border-butter"
              }`}
            >
              <span className="block text-[12px]">{option.label}</span>
              {option.hint ? (
                <span className={`block text-[10px] font-normal ${active ? "opacity-80" : "text-ink-muted"}`}>
                  {option.hint}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function FormulaRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 text-[12px]">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="shrink-0 font-mono text-ink">{value}</dd>
    </div>
  );
}

function MetricTile({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="rounded-[5px] border border-hairline bg-canvas px-2.5 py-2">
      <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-ink-subtle">{label}</p>
      <p className="mt-1 font-mono text-[15px] font-semibold text-ink">{value}</p>
      <p className="text-[10.5px] leading-snug text-ink-muted">{detail}</p>
    </div>
  );
}
