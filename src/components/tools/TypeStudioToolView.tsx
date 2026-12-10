import { useState } from "react";
import { Copy, Download, Type } from "lucide-react";
import { calculateWcagContrast } from "@/lib/palette-tools";
import {
  DEFAULT_TYPE_SETTINGS,
  FONT_PAIRINGS,
  FONT_ROLES,
  SCALE_RATIOS,
  SPECIMENS,
  TYPE_SHEET_DIMENSIONS,
  formatTypeStudioTokens,
  makeTypeScale,
  typeSheetPng,
  typeStudioStyles,
} from "@/lib/type-studio";
import type { SpecimenColors, SpecimenCopy, SpecimenId, TypeSettings } from "@/lib/type-studio";

const PANEL = "rounded-lg border border-hairline bg-surface p-4 sm:p-5";
const INPUT = "min-h-9 w-full rounded-md border border-hairline-strong bg-canvas px-3 py-2 text-sm text-ink";
const BUTTON = "inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-hairline-strong px-3 py-2 text-xs font-medium text-ink hover:bg-surface-hover";
const LABEL = "block text-xs font-medium text-ink";
const POLARITIES = ["Light", "Dark", "Custom"] as const;
const COLORS = {
  Light: { background: "#faf5eb", foreground: "#261b16" },
  Dark: { background: "#241a17", foreground: "#fcf0db" },
};
const INITIAL_COPY = Object.fromEntries(SPECIMENS.map(({ id, title, detail }) => [id, { title, detail }])) as SpecimenCopy;
const SLIDERS = [
  { key: "weight", label: "Weight", min: 100, max: 900, step: 100, unit: "" },
  { key: "tracking", label: "Tracking", min: -0.08, max: 0.2, step: 0.005, unit: "em" },
  { key: "leading", label: "Line height", min: 0.9, max: 2.2, step: 0.05, unit: "" },
] as const;
const SPECIMEN_LAYOUTS = {
  article: "min-h-64 justify-center sm:col-span-2 sm:px-10",
  card: "min-h-48 justify-center",
  thumbnail: "min-h-48 justify-center",
  quote: "min-h-44 items-center justify-center text-center sm:col-span-2",
};

function Slider({ label, value, min, max, step = 1, unit = "", onChange }: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className={LABEL}>
      <span className="flex justify-between gap-2">
        {label}
        <span className="font-mono font-normal text-ink-muted" aria-hidden="true">{value}{unit}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={`${value}${unit}`}
        className="mt-1 block w-full cursor-pointer accent-butter"
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
      />
    </label>
  );
}

function ChoiceButton({ selected, children, onClick }: {
  selected: boolean;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`min-h-9 rounded-md border px-3 py-1.5 text-xs font-medium capitalize ${
        selected ? "border-butter bg-butter text-butter-ink" : "border-hairline-strong text-ink hover:bg-surface-hover"
      }`}
    >
      {children}
    </button>
  );
}

export function TypeStudioToolView({ onRunComplete }: { onRunComplete: () => void }) {
  const [pairingIndex, setPairingIndex] = useState(0);
  const [role, setRole] = useState<(typeof FONT_ROLES)[number]>("display");
  const [settings, setSettings] = useState(DEFAULT_TYPE_SETTINGS);
  const [base, setBase] = useState(16);
  const [ratio, setRatio] = useState(1.25);
  const [polarity, setPolarity] = useState<(typeof POLARITIES)[number]>("Light");
  const [custom, setCustom] = useState<SpecimenColors>(COLORS.Light);
  const [copy, setCopy] = useState(INITIAL_COPY);
  const [activeSpecimen, setActiveSpecimen] = useState<SpecimenId>("article");
  const [status, setStatus] = useState<{ text: string; error?: boolean }>({ text: "" });
  const [exporting, setExporting] = useState(false);
  const [manualCopy, setManualCopy] = useState("");

  const { name, fonts } = FONT_PAIRINGS[pairingIndex];
  const colors = polarity === "Custom" ? custom : COLORS[polarity];
  const contrast = calculateWcagContrast(colors.foreground, colors.background);
  const contrastLevel = contrast?.aaNormal ? "AA for normal text" : contrast?.aaLarge ? "AA for large text only" : "Below AA";
  const contrastText = `${contrast?.ratio.toFixed(2)}:1 · ${contrastLevel}`;
  const scale = makeTypeScale(base, ratio);
  const styles = typeStudioStyles(fonts, settings, scale);
  const active = SPECIMENS.find(({ id }) => id === activeSpecimen)!;

  function updateSetting(key: keyof TypeSettings["display"], value: number) {
    setSettings((current) => ({ ...current, [role]: { ...current[role], [key]: value } }));
  }

  function updateCopy(field: "title" | "detail", value: string) {
    setCopy((current) => ({ ...current, [activeSpecimen]: { ...current[activeSpecimen], [field]: value } }));
  }

  async function copyTokens(format: "css" | "tailwind") {
    const text = formatTypeStudioTokens(format, fonts, settings, scale, colors);
    setManualCopy("");
    try {
      await navigator.clipboard.writeText(text);
      setStatus({ text: format === "css" ? "CSS custom properties copied." : "Tailwind theme copied." });
      onRunComplete();
    } catch {
      setManualCopy(text);
      setStatus({ text: "Clipboard access is unavailable. Select the generated tokens to copy them.", error: true });
    }
  }

  async function downloadSheet() {
    setExporting(true);
    setStatus({ text: "Preparing PNG…" });
    try {
      const blob = await typeSheetPng({ name, fonts, settings, scale, colors, copy, contrast: contrastText });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "brand-typography-sheet.png";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setStatus({ text: "PNG download started." });
      onRunComplete();
    } catch {
      setStatus({ text: "The typography sheet could not be exported. Try again.", error: true });
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1480px] space-y-5 bg-canvas px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex items-start gap-3">
        <span className="rounded-lg border border-sage-border bg-sage-bg p-2.5 text-sage"><Type size={21} aria-hidden="true" /></span>
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">Brand Typography &amp; Specimen Studio</h1>
          <p className="mt-1 text-sm text-ink-muted">Pair fonts, tune your type scale, and see it in your own copy.</p>
        </div>
      </header>

      <div className="grid items-start gap-4 xl:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="space-y-4 md:grid md:grid-cols-2 md:items-start md:gap-4 md:space-y-0 xl:block xl:space-y-4">
          <section className={`${PANEL} space-y-4`}>
            <h2 className="text-sm font-semibold text-ink">Font pairing</h2>
            <label className={LABEL}>
              Creator preset
              <select className={`${INPUT} mt-1`} value={pairingIndex} onChange={(event) => setPairingIndex(Number(event.currentTarget.value))}>
                {FONT_PAIRINGS.map(({ name }, index) => <option key={name} value={index}>{name}</option>)}
              </select>
            </label>
            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Font role">
              {FONT_ROLES.map((item) => (
                <ChoiceButton key={item} selected={item === role} onClick={() => setRole(item)}>{item}</ChoiceButton>
              ))}
            </div>
            <div className="space-y-1">
              <p className="rounded-md border border-hairline bg-canvas p-2.5 font-mono text-xs break-words text-ink-muted">{fonts[role]}</p>
              <p className="text-xs text-ink-muted">The preview uses installed fonts from this stack.</p>
            </div>
            <fieldset className="space-y-2.5">
              <legend className="sr-only">{role} font settings</legend>
              {SLIDERS.map(({ key, ...field }) => (
                <Slider key={key} {...field} value={settings[role][key]} onChange={(value) => updateSetting(key, value)} />
              ))}
            </fieldset>
          </section>

          <section className={`${PANEL} space-y-4`}>
            <h2 className="text-sm font-semibold text-ink">Modular scale</h2>
            <Slider label="Base size" value={base} min={14} max={20} unit="px" onChange={setBase} />
            <label className={LABEL}>
              Scale ratio
              <select className={`${INPUT} mt-1`} value={ratio} onChange={(event) => setRatio(Number(event.currentTarget.value))}>
                {SCALE_RATIOS.map(({ value, label }) => <option key={value} value={value}>{value.toFixed(3)} {label}</option>)}
              </select>
            </label>
            <table className="w-full text-left text-xs">
              <thead className="text-ink-muted">
                <tr><th scope="col" className="pb-2 font-medium">Token</th><th scope="col" className="pb-2 text-right font-medium">px</th><th scope="col" className="pb-2 text-right font-medium">rem</th></tr>
              </thead>
              <tbody className="text-ink">
                {Object.values(scale).map(({ id, label, px, rem }) => (
                  <tr key={id} className="border-t border-hairline">
                    <th scope="row" className="py-1.5 font-medium">{label}</th>
                    <td className="text-right font-mono">{px}</td>
                    <td className="text-right font-mono">{rem}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-xs text-ink-muted">Rem values use a 16px root.</p>
          </section>

          <section className={`${PANEL} space-y-3 md:col-span-2`}>
            <h2 className="text-sm font-semibold text-ink">Export typography</h2>
            <div className="grid gap-2 md:grid-cols-3 xl:grid-cols-1">
              <button type="button" className={BUTTON} onClick={() => void copyTokens("css")}>
                <Copy size={14} aria-hidden="true" /> Copy CSS Custom Properties
              </button>
              <button type="button" className={BUTTON} onClick={() => void copyTokens("tailwind")}>
                <Copy size={14} aria-hidden="true" /> Copy Tailwind v4 @theme
              </button>
              <button
                type="button"
                className="inline-flex min-h-9 items-center justify-center gap-2 rounded-md bg-butter px-3 py-2 text-xs font-semibold text-butter-ink hover:bg-butter-hover disabled:opacity-60"
                onClick={() => void downloadSheet()}
                disabled={exporting}
              >
                <Download size={14} aria-hidden="true" /> Download Printable PNG
              </button>
            </div>
            <p className="text-xs text-ink-muted">US Letter proportions · {TYPE_SHEET_DIMENSIONS.width} × {TYPE_SHEET_DIMENSIONS.height} px</p>
            {manualCopy && (
              <textarea aria-label="Generated typography tokens" className={`${INPUT} font-mono`} rows={5} readOnly value={manualCopy} onFocus={(event) => event.currentTarget.select()} />
            )}
            <p role="status" className={`text-xs ${status.error ? "text-ink" : "text-sage"}`}>{status.text}</p>
          </section>
        </aside>

        <section className={`${PANEL} min-w-0 space-y-4`} aria-labelledby="type-specimens">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="type-specimens" className="text-sm font-semibold text-ink">Specimen canvas</h2>
            <p role="status" className={`rounded-full border px-2.5 py-1 text-xs ${contrast?.aaNormal ? "border-sage-border bg-sage-bg text-sage" : "border-hairline-strong text-ink"}`}>
              WCAG {contrastText}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Preview polarity">
              {POLARITIES.map((item) => (
                <ChoiceButton key={item} selected={item === polarity} onClick={() => setPolarity(item)}>{item}</ChoiceButton>
              ))}
            </div>
            {polarity === "Custom" && (["foreground", "background"] as const).map((channel) => (
              <label key={channel} className="flex items-center gap-2 text-xs capitalize text-ink">
                {channel}
                <input
                  type="color"
                  value={custom[channel]}
                  className="h-8 w-9 cursor-pointer rounded border border-hairline-strong bg-canvas"
                  onChange={(event) => {
                    const value = event.currentTarget.value;
                    setCustom((current) => ({ ...current, [channel]: value }));
                  }}
                />
                <span aria-hidden="true" className="font-mono text-ink-muted">{custom[channel]}</span>
              </label>
            ))}
          </div>

          <div className="space-y-3 rounded-lg border border-hairline bg-canvas p-3 sm:p-4">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Specimen to edit">
              {SPECIMENS.map(({ id, name }) => (
                <ChoiceButton key={id} selected={id === activeSpecimen} onClick={() => setActiveSpecimen(id)}>{name}</ChoiceButton>
              ))}
            </div>
            <div className={`grid gap-2 ${active.detailToken ? "sm:grid-cols-2" : ""}`}>
              <label className={LABEL}>
                {activeSpecimen === "quote" ? "Quote" : "Headline"}
                <textarea className={`${INPUT} mt-1 block resize-y`} rows={2} maxLength={160} value={copy[activeSpecimen].title} onChange={(event) => updateCopy("title", event.currentTarget.value)} />
              </label>
              {active.detailToken && (
                <label className={LABEL}>
                  {activeSpecimen === "quote" ? "Attribution" : "Supporting copy"}
                  <textarea className={`${INPUT} mt-1 block resize-y`} rows={2} maxLength={240} value={copy[activeSpecimen].detail} onChange={(event) => updateCopy("detail", event.currentTarget.value)} />
                </label>
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {SPECIMENS.map(({ id, name, titleToken, detailToken }) => {
              const { title, detail } = copy[id];
              const Wrapper = id === "quote" ? "figure" : "article";
              return (
                <Wrapper
                  key={id}
                  aria-label={name}
                  className={`flex min-w-0 flex-col gap-3 rounded-lg border border-hairline p-5 sm:p-6 ${SPECIMEN_LAYOUTS[id]}`}
                  style={{ backgroundColor: colors.background, color: colors.foreground }}
                >
                  <p className="uppercase" style={styles.mono}>{name}</p>
                  {id === "quote" ? (
                    <blockquote className="whitespace-pre-wrap [overflow-wrap:anywhere]" style={styles[titleToken]}>{title}</blockquote>
                  ) : (
                    <h3 className="whitespace-pre-wrap [overflow-wrap:anywhere]" style={styles[titleToken]}>{title}</h3>
                  )}
                  {id === "quote" ? (
                    <figcaption className="whitespace-pre-wrap [overflow-wrap:anywhere]" style={styles.caption}>{detail}</figcaption>
                  ) : detailToken && (
                    <p className="whitespace-pre-wrap [overflow-wrap:anywhere]" style={styles[detailToken]}>{detail}</p>
                  )}
                </Wrapper>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
