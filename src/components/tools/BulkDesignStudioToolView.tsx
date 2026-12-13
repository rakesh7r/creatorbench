"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive, Award, ChevronLeft, ChevronRight, Download, FileText, ImagePlus, Layers, Paintbrush,
  Sparkles, Sun, Table2, Upload,
} from "lucide-react";
import type { IncomingPayload } from "@/types/workbench";
import { assignFields, designFilenames, parseRoster, type Fields } from "@/lib/bulk-design-studio";
import { drawDesign, encodeCanvas, templates, type Design } from "@/lib/bulk-design-studio/render";
import { exportBatch } from "@/lib/bulk-design-studio/export";
import s from "./BulkDesignStudioToolView.module.css";

const sample = `Name,Course,Date
Amara Chen,Editorial Design,18 June 2026
Ravi Patel,Visual Identity,19 June 2026
"Novak, Elena",Art Direction,20 June 2026
Jon Bell,Creative Coding,21 June 2026`;

const columns = { name: "Name", detail: "Detail", date: "Date" };
const initialDesign: Design = {
  template: "Certificate", issuer: "Atelier North", size: 100, offset: 0, ...templates.Certificate,
};

type Props = { incomingPayload: IncomingPayload | null; onRunComplete: () => void };

function save(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
}

export default function BulkDesignStudioToolView({ incomingPayload, onRunComplete }: Props) {
  const [file, setFile] = useState(incomingPayload?.file ?? incomingPayload?.files?.[0]);
  const [csv, setCsv] = useState(file ? "" : incomingPayload?.text ?? sample);
  const [overrides, setOverrides] = useState<Partial<Fields>>({});
  const [index, setIndex] = useState(0);
  const [editing, setEditing] = useState(false);
  const [design, setDesign] = useState(initialDesign);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const job = useRef<AbortController | null>(null);
  const busy = loading || !!file || progress !== null;
  useEffect(() => () => job.current?.abort(), []);
  const canvas = useRef<HTMLCanvasElement>(null);
  // An attached canvas inherits the preview's text rasterization settings.
  const batchCanvas = useRef<HTMLCanvasElement>(null);
  const csvInput = useRef<HTMLInputElement>(null);
  const logoInput = useRef<HTMLInputElement>(null);

  const roster = useMemo(() => parseRoster(csv), [csv]);
  const headers = "headers" in roster ? roster.headers : [];
  const fields = {
    name: headers.find(h => /^(full[ _]?)?name$|^recipient$/i.test(h)) ?? "",
    detail: headers.find(h => /^(course|award|detail|role|title)$/i.test(h)) ?? "",
    date: headers.find(h => /^date$/i.test(h)) ?? "",
    ...overrides,
  };
  const records = useMemo(() => "error" in roster ? roster : assignFields(roster, {
    name: fields.name, detail: fields.detail, date: fields.date,
  }), [roster, fields.name, fields.detail, fields.date]);
  const filenames = useMemo(() => Array.isArray(records) ? designFilenames(records.map(r => r.name)) : [], [records]);
  const record = Array.isArray(records) ? records[index] : undefined;
  const logo = design.logo;
  useEffect(() => () => logo?.close(), [logo]);

  useEffect(() => {
    if (canvas.current && record) drawDesign(canvas.current, record, design);
  }, [record, design]);

  function replaceCsv(value: string, keepFields = false) {
    setError("");
    setCsv(value);
    setIndex(0);
    if (!keepFields) setOverrides({});
  }

  useEffect(() => {
    if (!file) return;
    let active = true;
    async function read(source: File) {
      try {
        if (source.size > 2_000_000) throw new Error();
        const text = await source.text();
        // Textareas normalize CRLF to LF. Keep the same header when a user edits a row.
        if (active) replaceCsv(text.replace(/\r\n?/g, "\n"));
      } catch {
        if (active) setError("Could not read this file. Choose a UTF-8 CSV under 2 MB.");
      } finally {
        if (active) setFile(undefined);
      }
    }
    void read(file);
    return () => { active = false; };
  }, [file]);

  function update(changes: Partial<Design>) {
    setDesign(previous => ({ ...previous, ...changes }));
    setError("");
  }

  async function addLogo(file: File) {
    setLoading(true);
    try {
      if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 10_000_000) throw new Error();
      update({ logo: await createImageBitmap(file) });
    } catch {
      setError("Choose a valid PNG, JPEG or WebP logo under 10 MB.");
    } finally {
      setLoading(false);
    }
  }

  async function download(format: "png" | "pdf" | "zip") {
    if (!canvas.current || !batchCanvas.current || !Array.isArray(records) || job.current) return;
    const controller = new AbortController();
    job.current = controller;
    setError("");
    if (format === "png") setLoading(true);
    else setProgress(0);
    try {
      const blob = format === "png"
        ? await encodeCanvas(canvas.current)
        : await exportBatch(format, batchCanvas.current, records, filenames, design, controller.signal, setProgress);
      controller.signal.throwIfAborted();
      save(blob, format === "png" ? filenames[index] : `designs.${format}`);
      onRunComplete();
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Try a smaller roster.");
    } finally {
      job.current = null;
      setLoading(false);
      setProgress(null);
    }
  }

  return (
    <section className={s.studio}>
      <header className="mb-5 flex items-start gap-3">
        <span className="rounded-lg bg-butter p-2.5 text-butter-ink"><Layers size={22} /></span>
        <div>
          <h1 className="text-xl font-semibold tracking-display sm:text-2xl">Bulk Design &amp; Certificate Studio</h1>
          <p className="mt-1 text-sm text-ink-muted">Personalize one design for every row in your CSV. Everything stays on this device.</p>
        </div>
      </header>
      <div className={s.layout}>
        <fieldset className={`${s.panel} ${s.editor}`} disabled={busy}>
          <div className={s.pair}>
            <button aria-pressed={!editing} onClick={() => setEditing(false)}><Table2 size={15} />Roster</button>
            <button disabled={!record} aria-pressed={editing} onClick={() => setEditing(true)}><Paintbrush size={15} />Design</button>
          </div>
          {!editing ? <>
            <input hidden type="file" ref={csvInput} accept=".csv,.txt,text/csv,text/plain" onChange={e => {
              setFile(e.target.files?.[0]);
              e.target.value = "";
            }} />
            <div className={s.pair}>
              <button onClick={() => csvInput.current?.click()}><Upload size={15} />Import CSV</button>
              <button onClick={() => replaceCsv(sample)}><Sparkles size={15} />Load sample</button>
            </div>
            <label>Roster CSV
              <textarea rows={5} spellCheck={false} value={csv} onChange={e => {
                const value = e.target.value;
                replaceCsv(value, csv.split("\n", 1)[0] === value.split("\n", 1)[0]);
              }} />
              <span className="text-xs font-normal text-ink-muted">Paste CSV with headers · Up to 500 records</span>
            </label>
            {headers.length > 0 && <>
              <div className={s.divider}>
                <h2>Assign fields</h2>
                <span className="text-xs text-ink-muted">{csv === sample ? "Sample · " : ""}{filenames.length} ready</span>
              </div>
              {(Object.keys(columns) as (keyof Fields)[]).map(key => (
                <label key={key}>{columns[key]} column
                  <select value={fields[key]} onChange={e => setOverrides({ ...overrides, [key]: e.target.value })}>
                    <option value="">{key === "name" ? "Choose a column" : "Hidden"}</option>
                    {headers.map(h => <option key={h}>{h}</option>)}
                  </select>
                </label>
              ))}
            </>}
          </> : <>
            <div className={s.pair}>
              {(["Certificate", "Spotlight"] as const).map(template => (
                <button key={template} aria-pressed={template === design.template}
                  onClick={() => template !== design.template && update({ template, ...templates[template] })}>
                  {template === "Certificate" ? <Award size={16} /> : <Sun size={16} />}{template}
                </button>
              ))}
            </div>
            <label>Headline<input type="text" value={design.title} onChange={e => update({ title: e.target.value })} /></label>
            <div className={s.pair}>
              <label>Issuer<input type="text" value={design.issuer} onChange={e => update({ issuer: e.target.value })} /></label>
              <label>Caption<input type="text" value={design.caption} onChange={e => update({ caption: e.target.value })} /></label>
            </div>
            <div className={s.pair}>
              <label>Name type
                <select value={design.font} onChange={e => update({ font: e.target.value })}>
                  <option value="serif">Serif italic</option>
                  <option value="sans">Bold sans</option>
                  <option value="mono">Mono</option>
                </select>
              </label>
              <label>Name size · {design.size}%
                <input type="range" min="60" max="115" value={design.size} onChange={e => update({ size: +e.target.value })} />
              </label>
            </div>
            <label>Vertical position · {design.offset}
              <input type="range" min="-32" max="32" value={design.offset} onChange={e => update({ offset: +e.target.value })} />
            </label>
            <div className="grid grid-cols-3 gap-3">
              {(["paper", "ink", "accent"] as const).map(key => (
                <label key={key} className="capitalize">{key}
                  <input type="color" aria-label={key + " color"} value={design[key]} onChange={e => update({ [key]: e.target.value })} />
                </label>
              ))}
            </div>
            <input hidden type="file" ref={logoInput} accept="image/png,image/jpeg,image/webp" onChange={e => {
              const file = e.target.files?.[0];
              if (file) void addLogo(file);
              e.target.value = "";
            }} />
            <div className="flex flex-wrap gap-2">
              <button onClick={() => logoInput.current?.click()}><ImagePlus size={16} />{logo ? "Replace logo" : "Add logo"}</button>
              {logo && <button onClick={() => update({ logo: undefined })}>Remove logo</button>}
            </div>
          </>}
          {error && <p role="alert">{error}</p>}
          {!file && "error" in records && <p role="alert">{records.error}</p>}
        </fieldset>
        {record && Array.isArray(records) ? <>
          <div className={s.panel}>
            <fieldset disabled={busy} className="flex min-w-0 items-center gap-2">
              <button aria-label="Previous record" disabled={!index} onClick={() => setIndex(index - 1)}><ChevronLeft size={16} /></button>
              <select aria-label="Preview record" value={index} onChange={e => setIndex(Number(e.target.value))}>
                {records.map((row, i) => <option key={i} value={i}>{i + 1} · {row.name}</option>)}
              </select>
              <button aria-label="Next record" disabled={index === records.length - 1} onClick={() => setIndex(index + 1)}><ChevronRight size={16} /></button>
            </fieldset>
            <canvas hidden ref={batchCanvas} />
            <div className={s.stage} data-template={design.template}>
              <canvas ref={canvas} role="img" aria-label={`Design preview · ${design.issuer} · ${design.title} · ${design.caption} · ${record.name} · ${record.detail} · ${record.date}`} />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-mono text-xs text-ink-muted">{filenames[index]}</span>
              <button disabled={busy} onClick={() => download("png")}><Download size={16} />Save PNG</button>
            </div>
          </div>
          <div className={s.panel}>
            <div className={s.batch}>
              <h2>{records.length === 1 ? "1 design" : `All ${records.length} designs`}</h2>
              <button disabled={busy} onClick={() => download("pdf")}><FileText size={16} />Combined PDF</button>
              <button className={s.primary} disabled={busy} onClick={() => download("zip")}><Archive size={16} />Download ZIP</button>
            </div>
            <p className="text-xs text-ink-muted">The ZIP includes a separate PNG for each name. Duplicate names get a number.</p>
            {progress !== null && (
              <div className="flex flex-wrap items-center gap-3">
                <div className="grid min-w-0 flex-1 gap-1">
                  <p role="status">{progress === records.length ? "Packaging files…" : `Preparing designs · ${progress} / ${records.length}`}</p>
                  <progress className="w-full accent-butter" aria-label="Export progress" value={progress} max={records.length} />
                </div>
                <button onClick={() => job.current?.abort()}>Cancel export</button>
              </div>
            )}
          </div>
        </> : (
          <div className={s.empty}>
            <Layers size={30} />
            <h2>{file ? "Reading roster…" : "Preview unavailable"}</h2>
            <p>Check your CSV and assign a name column to preview your designs.</p>
          </div>
        )}
      </div>
    </section>
  );
}
