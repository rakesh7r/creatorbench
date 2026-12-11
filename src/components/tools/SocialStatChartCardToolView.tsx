"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import { Copy, Download, Plus, Trash2 } from "lucide-react";
import {
  DEFAULT_STAT_CARD,
  drawStatCard,
  formatDeltaPercentage,
  MAX_BAR_ROWS,
  MAX_COMPARISON_ROWS,
  parseBarData,
  parseSparkline,
  STAT_CARD_DIMENSIONS,
  STAT_CARD_LAYOUTS,
  STAT_CARD_THEMES,
  type StatCardConfig,
} from "@/lib/social-stat-chart-card";

const panel = "min-w-0 space-y-4 rounded-2xl border border-hairline bg-surface p-4 sm:p-5";
const field = "w-full min-w-0 rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-butter";
const label = "block min-w-0 space-y-1.5 text-xs font-semibold text-ink-muted";
const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-hairline-strong px-3 py-2 text-xs font-semibold text-ink hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";
const primary = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg bg-butter px-3 py-2 text-xs font-semibold text-butter-ink hover:bg-butter-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";

function TextField({ caption, hiddenLabel, ...props }: ComponentProps<"input"> & {
  caption: string;
  hiddenLabel?: boolean;
}) {
  return (
    <label className={label}>
      <span className={hiddenLabel ? "sr-only" : undefined}>{caption}</span>
      <input className={field} {...props} />
    </label>
  );
}

function renderPng(config: StatCardConfig) {
  const canvas = document.createElement("canvas");
  const { width, height } = STAT_CARD_DIMENSIONS[config.aspect];
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas unavailable");
  drawStatCard(context, config);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("PNG encoding failed"));
    }, "image/png");
  });
}

export function SocialStatChartCardToolView({ onRunComplete }: { onRunComplete?: () => void }) {
  const [config, setConfig] = useState(DEFAULT_STAT_CARD);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { width, height } = STAT_CARD_DIMENSIONS[config.aspect];
  const { milestone, comparisons } = config;
  const theme = STAT_CARD_THEMES[config.theme];
  const sparkline = config.layout === "big-milestone" ? parseSparkline(milestone.sparkline) : null;
  const barData = config.layout === "bar-chart" ? parseBarData(config.bars) : null;

  useEffect(() => {
    const context = canvasRef.current?.getContext("2d");
    if (context) drawStatCard(context, config);
  }, [config]);

  function update<K extends keyof StatCardConfig>(key: K, value: StatCardConfig[K]) {
    setConfig((previous) => ({ ...previous, [key]: value }));
  }

  function updateMilestone(key: keyof StatCardConfig["milestone"], value: string) {
    update("milestone", { ...milestone, [key]: value });
  }

  function updateComparison(index: number, key: keyof StatCardConfig["comparisons"][number], value: string) {
    update("comparisons", comparisons.map((row, rowIndex) => rowIndex === index ? { ...row, [key]: value } : row));
  }

  async function savePng(copy: boolean) {
    setStatus("");
    if (copy && (!navigator.clipboard?.write || typeof ClipboardItem === "undefined" || ClipboardItem.supports?.("image/png") === false)) {
      setStatus("PNG clipboard copy is unavailable here. Use Download PNG.");
      return;
    }

    setSaving(true);
    try {
      const png = renderPng(config);
      if (copy) {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
        setStatus("PNG copied to clipboard.");
      } else {
        const url = URL.createObjectURL(await png);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = `creatorbench-${config.layout}-${width}x${height}.png`;
        anchor.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setStatus("PNG download started.");
      }
    } catch {
      setStatus(copy ? "PNG could not be copied. You can download it instead." : "PNG could not be exported. Try again.");
      return;
    } finally {
      setSaving(false);
    }
    onRunComplete?.();
  }

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-6 px-5 py-7 lg:px-9">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">Viral Metric, Comparison &amp; Stat Card Studio</h1>
          <p className="mt-1 text-[13px] text-ink-muted">Turn milestones, KPIs, and comparisons into shareable graphics in your browser.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} disabled={saving} onClick={() => void savePng(true)}>
            <Copy size={14} /> Copy PNG
          </button>
          <button type="button" className={primary} disabled={saving} onClick={() => void savePng(false)}>
            <Download size={14} /> Download PNG
          </button>
        </div>
      </header>
      <div role="status" className={status ? "rounded-lg border border-hairline bg-surface px-3 py-2 text-xs text-ink-muted" : "sr-only"}>
        {status}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(350px,5fr)_minmax(0,7fr)]">
        <div className="min-w-0 space-y-4">
          <section className={panel} aria-labelledby="stat-card-content">
            <h2 id="stat-card-content" className="text-sm font-semibold text-ink">Card content</h2>
            <label className={label}>
              <span>Layout</span>
              <select className={field} value={config.layout} onChange={(event) => update("layout", event.target.value as StatCardConfig["layout"])}>
                {Object.entries(STAT_CARD_LAYOUTS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <TextField caption="Title" maxLength={100} value={config.title} onChange={(event) => update("title", event.target.value)} />
            <div className="grid grid-cols-2 gap-2">
              <TextField caption="Handle or watermark" maxLength={70} value={config.handle} onChange={(event) => update("handle", event.target.value)} />
              <TextField caption="Period badge" maxLength={48} value={config.period} onChange={(event) => update("period", event.target.value)} />
            </div>

            {config.layout === "big-milestone" && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <TextField caption="Hero value" maxLength={36} value={milestone.value} onChange={(event) => updateMilestone("value", event.target.value)} />
                  <TextField caption="Change (%)" placeholder="+18.4" maxLength={24} value={milestone.delta} onChange={(event) => updateMilestone("delta", event.target.value)} />
                </div>
                {milestone.delta.trim() && !formatDeltaPercentage(milestone.delta) && (
                  <p className="text-xs text-ink-muted">Enter a number for the change, such as −2.5.</p>
                )}
                <TextField caption="Subtitle" maxLength={100} value={milestone.subtitle} onChange={(event) => updateMilestone("subtitle", event.target.value)} />
                <label className={label}>
                  <span>Sparkline points</span>
                  <textarea className={field} rows={2} maxLength={4000} value={milestone.sparkline} onChange={(event) => updateMilestone("sparkline", event.target.value)} />
                  <span className="block font-normal">Separate numbers with commas, spaces, or new lines.</span>
                </label>
                {!!sparkline?.invalid && <p className="text-xs text-ink-muted">Invalid points are omitted from the sparkline.</p>}
              </>
            )}

            {config.layout === "kpi-grid" && (
              <>
                <label className={label}>
                  <span>Grid arrangement</span>
                  <select className={field} value={config.kpiColumns} onChange={(event) => update("kpiColumns", event.target.value === "3" ? 3 : 2)}>
                    <option value={2}>2 × 2</option>
                    <option value={3}>3 columns</option>
                  </select>
                </label>
                {config.metrics.slice(0, config.kpiColumns === 3 ? 3 : 4).map((metric, index) => (
                  <div key={index} className="grid grid-cols-2 gap-2">
                    <TextField caption={`Metric ${index + 1} label`} maxLength={48} value={metric.label} onChange={(event) => update("metrics", config.metrics.map((item, i) => i === index ? { ...item, label: event.target.value } : item))} />
                    <TextField caption={`Metric ${index + 1} value`} maxLength={36} value={metric.value} onChange={(event) => update("metrics", config.metrics.map((item, i) => i === index ? { ...item, value: event.target.value } : item))} />
                  </div>
                ))}
              </>
            )}

            {config.layout === "bar-chart" && (
              <>
                <label className={label}>
                  <span>Bar chart data</span>
                  <textarea className={`${field} font-mono`} rows={6} maxLength={4000} value={config.bars} onChange={(event) => update("bars", event.target.value)} />
                  <span className="block font-normal">Enter one label and number per line, like Organic: 640. Up to {MAX_BAR_ROWS} bars appear on the card.</span>
                </label>
                {!!barData?.invalid && <p className="text-xs text-ink-muted">Rows without a label and a valid number are omitted.</p>}
              </>
            )}

            {config.layout === "before-after-table" && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <TextField caption="Before column heading" maxLength={36} value={config.comparisonHeaders.before} onChange={(event) => update("comparisonHeaders", { ...config.comparisonHeaders, before: event.target.value })} />
                  <TextField caption="After column heading" maxLength={36} value={config.comparisonHeaders.after} onChange={(event) => update("comparisonHeaders", { ...config.comparisonHeaders, after: event.target.value })} />
                </div>
                <div className="space-y-2">
                  {comparisons.map((row, index) => (
                    <div key={index} className="grid grid-cols-[minmax(0,1.3fr)_repeat(2,minmax(0,1fr))_auto] items-center gap-1.5">
                      <TextField hiddenLabel caption={`Row ${index + 1} metric`} placeholder="Metric" maxLength={64} value={row.label} onChange={(event) => updateComparison(index, "label", event.target.value)} />
                      <TextField hiddenLabel caption={`Row ${index + 1} before`} placeholder={config.comparisonHeaders.before || "Before"} maxLength={36} value={row.before} onChange={(event) => updateComparison(index, "before", event.target.value)} />
                      <TextField hiddenLabel caption={`Row ${index + 1} after`} placeholder={config.comparisonHeaders.after || "After"} maxLength={36} value={row.after} onChange={(event) => updateComparison(index, "after", event.target.value)} />
                      <button type="button" className={button} aria-label={`Remove comparison row ${index + 1}`} onClick={() => update("comparisons", comparisons.filter((_, i) => i !== index))}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
                <button type="button" className={button} disabled={comparisons.length >= MAX_COMPARISON_ROWS} onClick={() => update("comparisons", [...comparisons, { label: "", before: "", after: "" }])}>
                  <Plus size={14} /> Add row
                </button>
              </>
            )}
          </section>

          <section className={panel} aria-labelledby="stat-card-appearance">
            <h2 id="stat-card-appearance" className="text-sm font-semibold text-ink">Appearance</h2>
            <div className="grid grid-cols-2 gap-2">
              <label className={label}>
                <span>Theme</span>
                <select className={field} value={config.theme} onChange={(event) => update("theme", event.target.value as StatCardConfig["theme"])}>
                  {Object.entries(STAT_CARD_THEMES).map(([id, item]) => <option key={id} value={id}>{item.name}</option>)}
                </select>
              </label>
              <label className={label}>
                <span>Backdrop</span>
                <select className={field} value={config.backdrop} onChange={(event) => update("backdrop", event.target.value as StatCardConfig["backdrop"])}>
                  <option value="plain">Plain</option>
                  <option value="grid">Grid</option>
                  <option value="noise">Noise</option>
                </select>
              </label>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <label className={label}>
                <span>Accent color</span>
                <input type="color" className="block h-9 w-14 cursor-pointer rounded-lg border border-hairline-strong bg-canvas p-1 focus-visible:outline-2 focus-visible:outline-butter" value={config.accent || theme.accent} onChange={(event) => update("accent", event.target.value)} />
              </label>
              {config.accent && <button type="button" className={button} onClick={() => update("accent", "")}>Use theme accent</button>}
            </div>
          </section>
        </div>

        <section className={`${panel} lg:sticky lg:top-5`} aria-labelledby="stat-card-preview">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="stat-card-preview" className="text-sm font-semibold text-ink">Live preview</h2>
            <div className="flex gap-1.5" role="group" aria-label="Aspect ratio">
              {(Object.keys(STAT_CARD_DIMENSIONS) as StatCardConfig["aspect"][]).map((aspect) => (
                <button key={aspect} type="button" aria-pressed={config.aspect === aspect} className={config.aspect === aspect ? primary : button} onClick={() => update("aspect", aspect)}>
                  {aspect}
                </button>
              ))}
            </div>
          </div>
          <div className="flex justify-center rounded-lg border border-hairline bg-canvas p-2 sm:p-3">
            <canvas
              ref={canvasRef}
              width={width}
              height={height}
              className="block h-auto max-w-full self-start rounded-md"
              style={{ width: Math.round(540 * width / height) }}
              role="img"
              aria-label={`Live ${STAT_CARD_LAYOUTS[config.layout]} preview${config.title.trim() ? ` for ${config.title.trim()}` : ""}`}
            >
              Your browser cannot display the card preview.
            </canvas>
          </div>
          <p className="text-right text-xs tabular-nums text-ink-muted">{width} × {height} px</p>
        </section>
      </div>
    </div>
  );
}
