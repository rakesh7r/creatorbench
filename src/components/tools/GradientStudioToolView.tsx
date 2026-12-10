import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { Code2, Download, Eye, EyeOff, Plus, Shuffle, Trash2 } from "lucide-react";
import {
  GRADIENT_OVERLAYS,
  GRADIENT_PRESETS,
  GRADIENT_SIZES,
  MAX_GRADIENT_ORBS,
  gradientBackground,
  gradientPng,
  gradientSvg,
  renderGradient,
  shuffleGradient,
} from "@/lib/gradient-studio";
import type { GradientDesign, GradientOrb, GradientOverlay } from "@/lib/gradient-studio";

const BUTTON = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-[5px] border border-hairline-strong bg-surface px-3 text-[12px] font-medium text-ink hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-45";
const PANEL = "rounded-[7px] border border-hairline bg-surface";
const SELECT = "min-h-9 w-full rounded-[5px] border border-hairline-strong bg-canvas px-2.5 text-[12px] text-ink";
const INITIAL_DESIGN: GradientDesign = {
  base: GRADIENT_PRESETS[0].base,
  orbs: GRADIENT_PRESETS[0].orbs,
  grain: 22,
  overlay: "none",
};
const PRESET_SWATCHES = GRADIENT_PRESETS.map(({ base, orbs }) =>
  gradientBackground({ base, orbs, grain: 0, overlay: "none" }, { width: 235, height: 100 }),
);
const NUDGE = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
} as const;

interface Drag {
  index: number;
  pointer: number;
  offsetX: number;
  offsetY: number;
}

function ColorField({ label, value, onChange }: {
  label: string;
  value: string;
  onChange: (color: string) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-3 text-[12px] font-medium text-ink">
      {label}
      <span className="flex items-center gap-2 rounded-[5px] border border-hairline bg-canvas px-2 py-1.5">
        <input
          type="color"
          className="h-6 w-7 cursor-pointer rounded-[3px] bg-transparent"
          value={value}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
        <span aria-hidden="true" className="font-mono text-[11px] font-normal text-ink-muted">
          {value.toUpperCase()}
        </span>
      </span>
    </label>
  );
}

function Slider({ label, value, min = 0, max = 100, onChange }: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="flex justify-between gap-2 text-[12px] font-medium text-ink">
        {label}
        <span aria-hidden="true" className="font-mono text-[11px] font-normal text-ink-muted">
          {value}%
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        aria-valuetext={`${value}%`}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
        className="mt-1.5 block w-full cursor-pointer"
      />
    </label>
  );
}

export function GradientStudioToolView({ onRunComplete }: { onRunComplete: () => void }) {
  const [design, setDesign] = useState(INITIAL_DESIGN);
  const [presetName, setPresetName] = useState<string | null>(GRADIENT_PRESETS[0].name);
  const [selected, setSelected] = useState(0);
  const [sizeIndex, setSizeIndex] = useState(0);
  const [showOrbs, setShowOrbs] = useState(true);
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef<Drag | null>(null);
  const exporting = useRef(false);
  const size = GRADIENT_SIZES[sizeIndex];
  const orb = design.orbs[selected];
  const previewScale = 960 / Math.max(size.width, size.height);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const frame = requestAnimationFrame(() => {
      try {
        renderGradient(canvas, design);
      } catch {
        setStatus({ text: "The canvas preview could not be rendered.", error: true });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [design, size]);

  function applyPalette(palette: Pick<GradientDesign, "base" | "orbs">, name: string | null) {
    drag.current = null;
    setDesign((current) => ({ ...current, base: palette.base, orbs: palette.orbs }));
    setPresetName(name);
    setSelected(0);
  }

  function updateOrb(index: number, patch: Partial<GradientOrb>) {
    setPresetName(null);
    setDesign((current) => ({
      ...current,
      orbs: current.orbs.map((item, i) => i === index ? { ...item, ...patch } : item),
    }));
  }

  function addOrb() {
    if (design.orbs.length >= MAX_GRADIENT_ORBS) return;
    const index = design.orbs.length;
    const x = 0.5 + (index - 3) * 0.075;
    const y = index % 2 ? 0.36 : 0.62;
    drag.current = null;
    setPresetName(null);
    setDesign({
      ...design,
      orbs: [...design.orbs, { x, y, color: orb.color, radius: 64, softness: 82 }],
    });
    setSelected(index);
    setShowOrbs(true);
  }

  function removeOrb() {
    if (design.orbs.length <= 1) return;
    drag.current = null;
    setPresetName(null);
    setDesign({ ...design, orbs: design.orbs.filter((_, index) => index !== selected) });
    setSelected(Math.min(selected, design.orbs.length - 2));
  }

  function pointerPosition(event: PointerEvent<HTMLButtonElement>) {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect?.width || !rect.height) return null;
    return {
      x: (event.clientX - rect.left) / rect.width,
      y: (event.clientY - rect.top) / rect.height,
    };
  }

  function startDrag(event: PointerEvent<HTMLButtonElement>, index: number) {
    if (event.button !== 0 || drag.current) return;
    const point = pointerPosition(event);
    if (!point) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setSelected(index);
    drag.current = {
      index,
      pointer: event.pointerId,
      offsetX: design.orbs[index].x - point.x,
      offsetY: design.orbs[index].y - point.y,
    };
  }

  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current;
    if (active?.pointer !== event.pointerId) return;
    const point = pointerPosition(event);
    if (!point) return;
    moveOrb(active.index, point.x + active.offsetX, point.y + active.offsetY);
  }

  function endDrag(event: PointerEvent<HTMLButtonElement>) {
    if (drag.current?.pointer === event.pointerId) drag.current = null;
  }

  function moveOrb(index: number, x: number, y: number) {
    updateOrb(index, { x: Math.max(0, Math.min(1, x)), y: Math.max(0, Math.min(1, y)) });
  }

  function nudgeOrb(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!Object.hasOwn(NUDGE, event.key)) return;
    const [dx, dy] = NUDGE[event.key as keyof typeof NUDGE];
    const step = event.shiftKey ? 0.05 : 0.01;
    const { x, y } = design.orbs[index];
    event.preventDefault();
    setSelected(index);
    moveOrb(index, x + dx * step, y + dy * step);
  }

  async function exportDesign(format: "PNG" | "CSS" | "SVG") {
    if (exporting.current) return;
    exporting.current = true;
    setBusy(true);
    setStatus(null);
    try {
      if (format === "PNG") {
        const blob = await gradientPng(design, size);
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `mesh-gradient-${size.width}x${size.height}.png`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
        setStatus({ text: `PNG download started · ${size.width} × ${size.height}` });
      } else {
        const value = format === "SVG"
          ? gradientSvg(design, size)
          : `background-image: ${gradientBackground(design, size)};`;
        await navigator.clipboard.writeText(value);
        setStatus({ text: format === "SVG" ? "SVG markup copied." : "CSS background-image copied." });
      }
      onRunComplete();
    } catch {
      setStatus({
        text: format === "PNG"
          ? "PNG export failed. Try again."
          : `Could not copy ${format}. Check your browser’s clipboard permissions and try again.`,
        error: true,
      });
    } finally {
      exporting.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1260px] space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">Mesh Gradient &amp; 4K Wallpaper Studio</h1>
          <p className="mt-1 text-[13px] text-ink-muted">Sculpt color on the canvas and export your artwork locally.</p>
        </div>
        <button type="button" className={BUTTON} onClick={() => applyPalette(shuffleGradient(), null)}>
          <Shuffle size={14} aria-hidden="true" />
          Shuffle palette
        </button>
      </header>

      <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-5">
          <section aria-labelledby="gradient-preview" className={PANEL}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-4 py-2">
              <h2 id="gradient-preview" className="text-[13px] font-semibold text-ink">Live canvas</h2>
              <div className="flex items-center gap-3">
                <span className="font-mono text-[11px] text-sage">{size.width} × {size.height}</span>
                <button
                  type="button"
                  className={`${BUTTON} min-h-8`}
                  onClick={() => setShowOrbs(!showOrbs)}
                >
                  {showOrbs ? <EyeOff size={13} aria-hidden="true" /> : <Eye size={13} aria-hidden="true" />}
                  {showOrbs ? "Hide orbs" : "Show orbs"}
                </button>
              </div>
            </div>
            <div className="grid min-h-60 place-items-center bg-canvas bg-dot-grid p-5 sm:min-h-80 sm:p-6">
              <div className="relative" style={{ width: `min(100%, ${(510 * size.width) / size.height}px)` }}>
                <canvas
                  ref={canvasRef}
                  width={Math.round(size.width * previewScale)}
                  height={Math.round(size.height * previewScale)}
                  style={{ backgroundColor: design.base, aspectRatio: `${size.width} / ${size.height}` }}
                  role="img"
                  aria-label="Mesh gradient preview"
                  className="block h-auto w-full rounded-[5px] shadow-lg shadow-black/25"
                />
                {showOrbs && design.orbs.map(({ x, y, color }, index) => (
                  <button
                    key={index}
                    type="button"
                    aria-label={`Orb ${index + 1}. Use arrow keys to move.`}
                    aria-describedby="gradient-orb-help"
                    aria-pressed={index === selected}
                    onClick={() => setSelected(index)}
                    onKeyDown={(event) => nudgeOrb(event, index)}
                    onPointerDown={(event) => startDrag(event, index)}
                    onPointerMove={moveDrag}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    onLostPointerCapture={endDrag}
                    className={`absolute grid size-8 -translate-x-1/2 -translate-y-1/2 touch-none cursor-grab select-none place-items-center rounded-full border font-mono text-[10px] font-semibold text-white shadow-[0_1px_9px_#0008] active:cursor-grabbing focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${index === selected ? "z-10 border-white bg-black/80 ring-2 ring-black/45" : "border-white/70 bg-black/55 hover:z-10 hover:border-white"}`}
                    style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
                  >
                    <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border border-white/80" style={{ backgroundColor: color }} />
                    {index + 1}
                  </button>
                ))}
              </div>
            </div>
            <p id="gradient-orb-help" className="border-t border-hairline px-4 py-2.5 text-[12px] text-ink-muted">
              Drag an orb to move it. Use the arrow keys for fine adjustments or hold Shift for larger steps.
            </p>
          </section>

          <section aria-labelledby="gradient-presets" className={`${PANEL} p-4`}>
            <h2 id="gradient-presets" className="mb-3 text-[13px] font-semibold text-ink">Studio presets</h2>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {GRADIENT_PRESETS.map((preset, index) => (
                <button
                  key={preset.name}
                  type="button"
                  aria-pressed={presetName === preset.name}
                  onClick={() => applyPalette(preset, preset.name)}
                  className={`min-w-0 overflow-hidden rounded-[5px] border text-left hover:bg-surface-hover ${presetName === preset.name ? "border-butter" : "border-hairline-strong"}`}
                >
                  <span aria-hidden="true" className="block h-9 sm:h-12" style={{ backgroundImage: PRESET_SWATCHES[index] }} />
                  <span className="block px-1.5 py-1.5 text-[11px] font-medium text-ink sm:px-2">{preset.name}</span>
                </button>
              ))}
            </div>
          </section>
        </div>

        <aside className="grid min-w-0 gap-4 md:grid-cols-2 xl:grid-cols-1">
          <section aria-labelledby="gradient-mesh" className={`${PANEL} space-y-4 p-4`}>
            <div className="flex items-center justify-between gap-2">
              <h2 id="gradient-mesh" className="text-[13px] font-semibold text-ink">Mesh orbs</h2>
              <span className="font-mono text-[11px] text-ink-muted">{design.orbs.length} / {MAX_GRADIENT_ORBS}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {design.orbs.map(({ color }, index) => (
                <button
                  key={index}
                  type="button"
                  aria-label={`Edit orb ${index + 1}`}
                  aria-pressed={index === selected}
                  className={`inline-flex size-8 items-center justify-center rounded-full border text-[11px] font-semibold text-white ${index === selected ? "border-butter ring-1 ring-butter" : "border-hairline-strong"}`}
                  style={{ backgroundColor: color }}
                  onClick={() => setSelected(index)}
                >
                  <span className="grid size-4 place-items-center rounded-full bg-black/75">{index + 1}</span>
                </button>
              ))}
              <button type="button" className={`${BUTTON} size-8 min-h-8 px-0`} aria-label="Add orb" title="Add orb" disabled={design.orbs.length >= MAX_GRADIENT_ORBS} onClick={addOrb}>
                <Plus size={14} aria-hidden="true" />
              </button>
              <button type="button" className={`${BUTTON} size-8 min-h-8 px-0`} aria-label="Remove selected orb" title="Remove selected orb" disabled={design.orbs.length <= 1} onClick={removeOrb}>
                <Trash2 size={13} aria-hidden="true" />
              </button>
            </div>
            <ColorField label={`Orb ${selected + 1} color`} value={orb.color} onChange={(color) => updateOrb(selected, { color })} />
            <Slider label="Radius" value={orb.radius} min={15} max={150} onChange={(radius) => updateOrb(selected, { radius })} />
            <Slider label="Softness" value={orb.softness} onChange={(softness) => updateOrb(selected, { softness })} />
            <div className="border-t border-hairline pt-3">
              <ColorField label="Base fill" value={design.base} onChange={(base) => {
                setPresetName(null);
                setDesign((current) => ({ ...current, base }));
              }} />
            </div>
          </section>

          <section aria-labelledby="gradient-texture" className={`${PANEL} space-y-4 p-4`}>
            <h2 id="gradient-texture" className="text-[13px] font-semibold text-ink">Texture &amp; pattern</h2>
            <Slider label="Film grain" value={design.grain} onChange={(grain) => setDesign((current) => ({ ...current, grain }))} />
            <label className="block space-y-1.5 text-[12px] font-medium text-ink">
              <span>Overlay</span>
              <select className={SELECT} value={design.overlay} onChange={(event) => {
                const overlay = event.currentTarget.value as GradientOverlay;
                setDesign((current) => ({ ...current, overlay }));
              }}>
                {GRADIENT_OVERLAYS.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
          </section>

          <section aria-labelledby="gradient-export" className={`${PANEL} space-y-3 p-4 md:col-span-2 xl:col-span-1`}>
            <h2 id="gradient-export" className="text-[13px] font-semibold text-ink">Export artwork</h2>
            <label className="block space-y-1.5 text-[12px] font-medium text-ink">
              <span>Output size</span>
              <select className={SELECT} value={sizeIndex} onChange={(event) => setSizeIndex(Number(event.currentTarget.value))}>
                {GRADIENT_SIZES.map(({ label, width, height }, index) => (
                  <option key={label} value={index}>{label} · {width}×{height}</option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void exportDesign("PNG")}
                className="col-span-2 inline-flex min-h-10 items-center justify-center gap-2 rounded-[5px] bg-butter px-3 text-[13px] font-semibold text-butter-ink hover:bg-butter-hover disabled:cursor-wait disabled:opacity-60"
              >
                <Download size={15} aria-hidden="true" />
                Download PNG
              </button>
              <button type="button" className={BUTTON} disabled={busy} onClick={() => void exportDesign("CSS")}>
                <Code2 size={14} aria-hidden="true" />
                Copy CSS
              </button>
              <button type="button" className={BUTTON} disabled={busy} onClick={() => void exportDesign("SVG")}>
                <Code2 size={14} aria-hidden="true" />
                Copy SVG
              </button>
            </div>
            <div aria-live="polite" className={`text-[11px] ${status?.error ? "text-ink" : "text-sage"}`}>
              {busy ? "Preparing export…" : status?.text}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
