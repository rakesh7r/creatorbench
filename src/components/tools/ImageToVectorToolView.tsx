"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft, ChevronRight, Download, ImagePlus, Layers, Minus, Palette,
  PenTool, Plus, RotateCcw, SlidersHorizontal, Sparkles,
} from "lucide-react";
import { defaultTrace, paintPaths, traceRaster, vectorSvg, type VectorPath } from "@/lib/image-to-vector";
import { loadRaster } from "@/lib/image-to-vector/raster";
import type { IncomingPayload } from "@/types/workbench";
import styles from "./ImageToVectorToolView.module.css";

const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-hairline-strong bg-surface px-3 text-xs font-semibold hover:bg-surface-elevated disabled:opacity-45";
const panel = "min-w-0 rounded-xl border border-hairline bg-surface";
const heading = "flex items-center gap-2 text-sm font-semibold";
const segment = "min-h-8 flex-1 rounded-md px-2.5 text-xs font-medium text-ink-muted hover:text-ink aria-pressed:bg-pill-bg aria-pressed:text-pill-ink";
const icon = "grid size-9 place-items-center rounded-lg hover:bg-surface-hover disabled:opacity-35";
const views = ["Original", "Compare", "Vector"] as const;

function Slider({ label, value, min = 0, max, unit = "", change }: {
  label: string; value: number; min?: number; max: number; unit?: string; change: (n: number) => void;
}) {
  return (
    <label className="grid gap-1.5 text-xs font-medium">
      <span className="flex justify-between">{label}<span aria-hidden className="font-mono text-ink-muted">{value}{unit}</span></span>
      <input type="range" className="h-5 w-full cursor-pointer" min={min} max={max} value={value}
        aria-valuetext={value + unit} onChange={event => change(event.currentTarget.valueAsNumber)} />
    </label>
  );
}

function Preview({ pixels, paths, selected, select }: {
  pixels: ImageData; paths: VectorPath[]; selected: number | null; select: (index: number | null) => void;
}) {
  const [view, setView] = useState<typeof views[number]>("Vector");
  const [zoom, setZoom] = useState(1);
  const [split, setSplit] = useState(50);
  const scroll = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { width, height } = pixels;

  useEffect(() => {
    canvas.current?.getContext("2d")?.putImageData(pixels, 0, 0);
  }, [pixels]);

  useEffect(() => {
    const area = scroll.current;
    if (area) area.scrollTo((area.scrollWidth - area.clientWidth) / 2, (area.scrollHeight - area.clientHeight) / 2);
  }, [zoom, pixels]);

  const show = paths.length ? view : "Original";
  // Keep the split relative to the visible viewport as the artwork pans.
  const boundary = `calc(var(--pan, 0px) + ${split}cqw)`;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-1 p-3">
        <div className="flex rounded-lg bg-canvas p-1" role="group" aria-label="Preview mode">
          {views.map(mode => (
            <button key={mode} className={segment} aria-pressed={show === mode}
              disabled={!paths.length} onClick={() => setView(mode)}>{mode}</button>
          ))}
        </div>
        <div className="flex items-center">
          <button className={icon} aria-label="Zoom out" disabled={zoom === 1} onClick={() => setZoom(zoom / 2)}><Minus size={15} /></button>
          <button className="min-h-9 w-12 font-mono text-xs" title="Fit artwork" onClick={() => setZoom(1)}>{zoom * 100}%</button>
          <button className={icon} aria-label="Zoom in" disabled={zoom === 8} onClick={() => setZoom(zoom * 2)}><Plus size={15} /></button>
        </div>
      </div>
      <div className={styles.stage}>
        <div className={styles.viewport} ref={scroll} tabIndex={0} role="region" aria-label="Artwork preview"
          onScroll={e => e.currentTarget.style.setProperty("--pan", e.currentTarget.scrollLeft + "px")}>
          <div className="relative" style={{ width: zoom * 100 + "%", height: zoom * 100 + "%" }}>
            <canvas ref={canvas} width={width} height={height} aria-label="Original raster"
              className={styles.art} style={{
                visibility: show === "Vector" ? "hidden" : "visible",
                clipPath: show === "Compare" ? `inset(0 calc(100% - ${boundary}) 0 0)` : undefined,
              }} />
            {show !== "Original" && (
              <svg viewBox={`0 0 ${width} ${height}`} className={styles.art} aria-label="Traced paths" role="img"
                style={{ clipPath: show === "Compare" ? `inset(0 0 0 ${boundary})` : undefined }}
                onClick={event => {
                  const index = (event.target as Element).getAttribute("data-index");
                  select(index === null ? null : Number(index));
                }}>
                {paths.map(({ d, fill }, i) => (
                  <path key={i} data-index={i} d={d} fill={fill} className="cursor-pointer" />
                ))}
                {selected !== null && paths[selected] && (
                  <path d={paths[selected].d} pointerEvents="none" fill="none" stroke="white" className="drop-shadow-[0_0_1px_black]"
                    strokeDasharray="4 3" strokeWidth="2" vectorEffect="non-scaling-stroke" />
                )}
              </svg>
            )}
            {show === "Compare" && <span className={styles.divider} style={{ left: boundary }} />}
          </div>
        </div>
      </div>
      {show === "Compare" && (
        <label className="flex items-center gap-3 border-b border-hairline px-4 py-3 text-xs">
          Original<input type="range" aria-label="Comparison split" className="min-w-0 flex-1" value={split} aria-valuetext={`${split}% original`}
            onChange={e => setSplit(e.currentTarget.valueAsNumber)} />Vector
        </label>
      )}
    </>
  );
}

export default function ImageToVectorToolView({ incomingPayload, onRunComplete }: {
  incomingPayload: IncomingPayload | null; onRunComplete: () => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState(incomingPayload?.file ?? incomingPayload?.files?.[0] ?? null);
  const [loadedFile, setLoadedFile] = useState<File | null>();
  const replacing = loadedFile !== file;
  const [raster, setRaster] = useState<Awaited<ReturnType<typeof loadRaster>> | null>(null);
  const [settings, setSettings] = useState(defaultTrace);
  const [paths, setPaths] = useState<VectorPath[]>([]);
  const [palette, setPalette] = useState<Record<string, string>>({});
  const [overrides, setOverrides] = useState<Record<number, string>>({});
  const [selected, select] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const colors = useMemo(() => Array.from(new Set(paths.map(path => path.fill))), [paths]);
  const painted = useMemo(() => paintPaths(paths, palette, overrides), [paths, palette, overrides]);
  const colorCount = useMemo(() => new Set(painted.map(path => path.fill)).size, [painted]);
  const edited = !!(Object.keys(palette).length || Object.keys(overrides).length);

  useEffect(() => {
    if (!replacing) return;
    let cancelled = false;
    loadRaster(file).then(result => {
      if (cancelled) return;
      setLoadedFile(file);
      setRaster(result);
      setPaths([]);
      setSettings(defaultTrace);
      resetPaint();
    }).catch(reason => {
      if (!cancelled) setError(reason.message || "Couldn’t open the file. Try another image.");
    });
    return () => { cancelled = true; };
  }, [file, replacing]);

  useEffect(() => {
    if (!raster || replacing) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(async () => {
      try {
        const result = await traceRaster(raster.pixels, settings, signal);
        if (!signal.aborted) setPaths(result);
      } catch (reason) {
        if (!signal.aborted) setError(reason instanceof Error && reason.name === "Error"
          ? reason.message : "Couldn’t trace this image. Try a smaller file or reload the studio.");
      }
    }, 160);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [raster, settings, replacing]);

  function resetPaint() {
    setPalette({});
    setOverrides({});
    select(null);
  }

  function adjust(change: Partial<typeof defaultTrace>) {
    setSettings({ ...settings, ...change });
    setPaths([]);
    setError("");
    resetPaint();
  }

  function open(next: File | null) {
    setError("");
    setFile(next);
  }

  function download() {
    if (replacing || !raster || !painted.length) return;
    try {
      const { width, height } = raster.pixels;
      const svg = vectorSvg(width, height, painted);
      const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = (file?.name.replace(/\.[^.]*$/, "") || "riverbend") + ".svg";
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      link.click();
      onRunComplete();
    } catch {
      setError("Couldn’t save this SVG. Reset the trace or choose a smaller image.");
    }
  }

  return (
    <section className={styles.studio}
      onDragOver={e => { e.preventDefault(); setDragging(true); }}
      onDragLeave={e => { if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) setDragging(false); }}
      onDrop={e => {
        e.preventDefault();
        setDragging(false);
        if (e.dataTransfer.files.length) open(e.dataTransfer.files[0]);
      }}>
      <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="rounded-xl bg-[#d7c9e6] p-2.5 text-[#20142e]"><PenTool size={22} /></span>
          <div>
            <h1 className="text-xl font-semibold tracking-display sm:text-2xl">Image-to-Vector Studio</h1>
            <p className="mt-1 text-sm text-ink-muted">Trace a logo or drawing into editable SVG paths.</p>
          </div>
        </div>
        <button className={styles.download} onClick={download} disabled={replacing || !paths.length}><Download size={16} />Download SVG</button>
      </header>
      <div className={styles.layout}>
        <section className={`${panel} overflow-hidden ${dragging ? "ring-2 ring-butter" : ""}`}>
          <div className="flex flex-wrap items-center gap-3 border-b border-hairline p-4">
            <input ref={picker} type="file" hidden accept="image/png,image/jpeg,image/webp" aria-label="Source image"
              onChange={e => {
                const next = e.currentTarget.files?.[0];
                if (next) open(next);
                e.currentTarget.value = "";
              }} />
            <button className={button} onClick={() => picker.current?.click()}><ImagePlus size={16} />Choose image</button>
            <span className="text-xs text-ink-muted">or drop a PNG, JPEG or WebP</span>
            {file && <button className={`${button} ml-auto`} onClick={() => open(null)}><Sparkles size={14} />Use sample</button>}
          </div>
          {error && <div role="alert" className="flex flex-wrap items-center gap-3 bg-surface-elevated px-4 py-3 text-sm">
            {error}
            {replacing && loadedFile !== undefined && (
              <button className={button} onClick={() => open(loadedFile)}>Keep previous image</button>
            )}
          </div>}
          {raster && <Preview pixels={raster.pixels} paths={painted} selected={selected} select={select} />}
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
            <div className="min-w-0">
              <p className="truncate font-medium">{(raster ? loadedFile : file)?.name ?? "Riverbend · Sample logo"}</p>
              {raster && <p className="mt-1 font-mono text-ink-muted">{raster.scaled && "Scaled to "}{raster.pixels.width} × {raster.pixels.height} px</p>}
            </div>
            <span role="status" className="flex items-center gap-1.5 text-ink-muted">
              {!!paths.length && <Layers size={14} />}
              {replacing && !error ? "Reading image…" : paths.length ? `${paths.length} path${paths.length === 1 ? "" : "s"} · ${colorCount} color${colorCount === 1 ? "" : "s"}` : error ? "" : "Tracing…"}
            </span>
          </div>
        </section>
        <aside className="grid min-w-0 gap-4">
          <section className={`${panel} p-4`}>
            <div className="mb-4 flex items-center justify-between">
              <h2 className={heading}><SlidersHorizontal size={16} />Trace settings</h2>
              <button disabled={!raster || replacing} className="flex items-center gap-1.5 text-xs text-ink-muted hover:text-ink"
                onClick={() => adjust(defaultTrace)}><RotateCcw size={13} />Reset</button>
            </div>
            <fieldset disabled={!raster || replacing} className="grid min-w-0 gap-3.5">
              <div role="group" aria-label="Trace mode" className="flex rounded-lg bg-canvas p-1">
                {[false, true].map(monochrome => (
                  <button key={String(monochrome)} className={segment} aria-pressed={settings.monochrome === monochrome}
                    onClick={() => { if (settings.monochrome !== monochrome) adjust({ monochrome }); }}>
                    {monochrome ? "Monochrome" : "Color"}
                  </button>
                ))}
              </div>
              {settings.monochrome
                ? <Slider label="Threshold" min={1} max={255} value={settings.threshold} change={threshold => adjust({ threshold })} />
                : <Slider label="Color limit" min={2} max={24} value={settings.colors} change={colors => adjust({ colors })} />}
              <Slider label="Curve smoothing" max={100} unit="%" value={settings.smoothing} change={smoothing => adjust({ smoothing })} />
              <Slider label="Noise removal" max={20} unit=" px" value={settings.noise} change={noise => adjust({ noise })} />
              {edited && <p className="text-xs text-ink-muted">Changing trace settings resets fill edits.</p>}
            </fieldset>
          </section>
          {!!paths.length && (
            <section className={`${panel} p-4`}>
              <div className="mb-3 flex items-center justify-between">
                <h2 className={heading}><Palette size={16} />Fill colors</h2>
                {edited && <button className="text-xs text-ink-muted hover:text-ink" onClick={resetPaint}>Restore fills</button>}
              </div>
              <div className="grid grid-cols-6 gap-2">
                {colors.map(color => (
                  <input type="color" key={color} className={styles.swatch} aria-label={`Replace ${color}`}
                    title={palette[color] ?? color} value={palette[color] ?? color}
                    onChange={e => setPalette({ ...palette, [color]: e.currentTarget.value })} />
                ))}
              </div>
              <p className="mt-3 text-xs leading-relaxed text-ink-muted">Change a swatch across the artwork, or select a path to recolor it separately.</p>
              <div className="mt-3 flex items-center gap-1 border-t border-hairline pt-3">
                <button className={icon} aria-label="Previous path" onClick={() => select(((selected ?? 0) + paths.length - 1) % paths.length)}><ChevronLeft size={16} /></button>
                <button className="min-h-9 flex-1 text-xs font-medium"
                  aria-label={selected === null ? "Select path" : `Deselect path ${selected + 1} of ${paths.length}`}
                  onClick={() => select(selected === null ? 0 : null)}>
                  {selected === null ? "Select path" : `Path ${selected + 1} of ${paths.length} ×`}
                </button>
                <button className={icon} aria-label="Next path" onClick={() => select(((selected ?? -1) + 1) % paths.length)}><ChevronRight size={16} /></button>
                {selected !== null && <input type="color" className={styles.swatch} aria-label="Selected path fill"
                  value={painted[selected].fill} onChange={e => setOverrides({ ...overrides, [selected]: e.currentTarget.value })} />}
              </div>
            </section>
          )}
        </aside>
      </div>
    </section>
  );
}
