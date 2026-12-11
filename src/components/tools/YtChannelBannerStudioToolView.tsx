import { useEffect, useRef, useState } from "react";
import { Download, ImagePlus, Monitor, Moon, ScanLine, Smartphone, Sun, X } from "lucide-react";
import {
  BANNER_FONTS, BANNER_GRADIENTS, BANNER_HEIGHT, BANNER_SAFE_ZONES, BANNER_WIDTH,
  INITIAL_BANNER, encodeBanner, renderBanner,
  type BannerFormat, type BannerScene, type BannerZone,
} from "@/lib/yt-channel-banner-studio";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

const panel = "min-w-0 rounded-xl border border-hairline bg-surface";
const field = "w-full min-w-0 rounded-md border border-hairline-strong bg-canvas px-2.5 py-1.5 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-butter";
const button = "inline-flex min-h-8 items-center justify-center gap-1.5 rounded-md border border-hairline-strong px-2.5 py-1.5 text-xs font-medium hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-50";
const selected = "border-butter bg-butter text-butter-ink hover:bg-butter-hover";
const labelClass = "grid min-w-0 gap-1.5 text-xs text-ink-muted";

const guides = [
  { id: "tv", label: "TV", color: "#f9a8d4" },
  { id: "desktop", label: "Desktop", color: "#93c5fd" },
  { id: "tablet", label: "Tablet", color: "#c4b5fd" },
  { id: "mobile", label: "Mobile / All Devices", color: "#ffe39c" },
] as const;

const textFields = [
  { id: "name", label: "Channel name", maxLength: 100, placeholder: "Your Channel" },
  { id: "tagline", label: "Tagline", maxLength: 120, placeholder: "What your channel is about" },
  { id: "schedule", label: "Upload schedule", maxLength: 64, placeholder: "New videos every Friday" },
  { id: "handle", label: "Social handle", maxLength: 48, placeholder: "@yourchannel" },
] as const;

function Range({ label, value, min = 0, max = 100, unit = "%", onChange }: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  unit?: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className={labelClass}>
      <span className="flex justify-between gap-2">
        {label}<span className="font-mono text-ink">{value}{unit}</span>
      </span>
      <input type="range" className="w-full accent-butter" min={min} max={max} value={value}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)} />
    </label>
  );
}

function ImagePicker({ label, onPick, onRemove }: {
  label: string;
  onPick: (file: File) => void;
  onRemove?: () => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <label className={`${button} cursor-pointer focus-within:outline-2 focus-within:outline-butter`}>
        <ImagePlus size={14} aria-hidden="true" /> {label}
        <input type="file" accept="image/*" className="sr-only" onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) onPick(file);
          event.currentTarget.value = "";
        }} />
      </label>
      {onRemove && (
        <button type="button" className={button} onClick={onRemove} aria-label={`Remove ${label.replace("Replace ", "")}`}>
          <X size={14} aria-hidden="true" /> Remove
        </button>
      )}
    </div>
  );
}

export function YtChannelBannerStudioToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}) {
  const [scene, setScene] = useState(INITIAL_BANNER);
  const [zones, setZones] = useState<BannerZone[]>(["mobile"]);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [dark, setDark] = useState(false);
  const [format, setFormat] = useState<BannerFormat>("image/png");
  const [exporting, setExporting] = useState(false);
  const [download, setDownload] = useState<{ format: BannerFormat; bytes: number }>();
  const [exportError, setExportError] = useState("");
  const [imageError, setImageError] = useState("");
  const stage = useRef<HTMLCanvasElement>(null);
  const header = useRef<HTMLCanvasElement>(null);
  const avatar = useRef<HTMLCanvasElement>(null);
  const uploads = useRef({ photo: 0, logo: 0 });

  const crop = BANNER_SAFE_ZONES[device];
  const channelName = scene.name.trim() || "Your Channel";
  const initial = Array.from(channelName)[0]?.toUpperCase();
  const handle = scene.handle.trim();

  useEffect(() => {
    const request = requestAnimationFrame(() => {
      const canvas = stage.current;
      const context = canvas?.getContext("2d");
      const preview = header.current?.getContext("2d");
      if (!canvas || !context || !preview) return;

      renderBanner(context, scene);
      preview.drawImage(canvas, crop.x, crop.y, crop.width, crop.height, 0, 0, crop.width, crop.height);

      const profile = avatar.current?.getContext("2d");
      if (profile && scene.logo) {
        const { naturalWidth, naturalHeight } = scene.logo;
        const edge = Math.min(naturalWidth, naturalHeight);
        profile.clearRect(0, 0, 128, 128);
        profile.imageSmoothingQuality = "high";
        profile.drawImage(scene.logo, (naturalWidth - edge) / 2, (naturalHeight - edge) / 2, edge, edge, 0, 0, 128, 128);
      }
    });
    return () => cancelAnimationFrame(request);
  }, [scene, crop]);

  useEffect(() => {
    const pending = uploads.current;
    return () => {
      pending.photo++;
      pending.logo++;
    };
  }, []);

  function update(patch: Partial<BannerScene>) {
    setScene((current) => ({ ...current, ...patch }));
    setExportError("");
  }

  async function loadImage(file: File, slot: "photo" | "logo") {
    const request = ++uploads.current[slot];
    setImageError("");
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (request !== uploads.current[slot]) return;
      if (!image.naturalWidth || !image.naturalHeight) throw new Error("Empty image.");
      update(slot === "logo" ? { logo: image } : { photo: image, background: "photo", zoom: 100, panX: 50, panY: 50 });
    } catch {
      if (request === uploads.current[slot]) setImageError(`Could not open “${file.name}”. Choose a supported image.`);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  useIncomingPayload(incomingPayload, ({ kind, file }) => {
    if (kind === "image" && file) void loadImage(file, "photo");
  });

  async function exportBanner() {
    setExporting(true);
    setExportError("");
    try {
      const canvas = document.createElement("canvas");
      canvas.width = BANNER_WIDTH;
      canvas.height = BANNER_HEIGHT;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("The banner canvas is unavailable.");
      renderBanner(context, scene);

      const blob = await encodeBanner(canvas, format);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `youtube-channel-banner-${BANNER_WIDTH}x${BANNER_HEIGHT}.${format === "image/png" ? "png" : "jpg"}`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setDownload({ format, bytes: blob.size });
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "Could not export the banner.");
      return;
    } finally {
      setExporting(false);
    }
    onRunComplete?.();
  }

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-5 px-4 py-6 text-ink sm:px-7 lg:px-9">
      <header className="flex items-start gap-3 border-b border-hairline pb-5">
        <span className="mt-0.5 rounded-lg bg-butter/15 p-2.5 text-butter"><ScanLine size={19} aria-hidden="true" /></span>
        <div>
          <h1 className="text-xl font-bold tracking-display sm:text-2xl">YouTube Channel Banner &amp; Safe-Zone Studio</h1>
          <p className="mt-1 text-xs text-ink-muted sm:text-sm">See what stays visible on each device. Your images stay in this browser.</p>
        </div>
      </header>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_310px]">
        <div className="min-w-0 space-y-5">
          <section className={panel} aria-label="Banner canvas">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-3 py-2.5 sm:px-4">
              <h2 className="text-sm font-semibold">Banner canvas</h2>
              <span className="font-mono text-xs text-ink-muted">{BANNER_WIDTH} × {BANNER_HEIGHT} px</span>
            </div>
            <div className="bg-dot-grid p-3 sm:p-4">
              <div className="relative overflow-hidden rounded-md bg-black">
                <canvas ref={stage} width={BANNER_WIDTH} height={BANNER_HEIGHT}
                  aria-label="Full banner artwork with optional safe-zone guides" className="block aspect-video w-full" />
                {guides.filter(({ id }) => zones.includes(id)).map(({ id, color }) => {
                  const zone = BANNER_SAFE_ZONES[id];
                  return <div key={id} aria-hidden="true" className="pointer-events-none absolute border border-dashed"
                    style={{
                      left: `${zone.x / BANNER_WIDTH * 100}%`,
                      top: `${zone.y / BANNER_HEIGHT * 100}%`,
                      width: `${zone.width / BANNER_WIDTH * 100}%`,
                      height: `${zone.height / BANNER_HEIGHT * 100}%`,
                      borderColor: color,
                      filter: "drop-shadow(0 0 1px #000)",
                    }} />;
                })}
              </div>
            </div>
            <div role="group" aria-label="Safe-zone guides" className="flex flex-wrap gap-2 border-t border-hairline p-3 sm:px-4">
              {guides.map(({ id, label, color }) => {
                const zone = BANNER_SAFE_ZONES[id];
                const active = zones.includes(id);
                return (
                  <button key={id} type="button" className={`${button} ${active ? selected : "text-ink-muted"}`}
                    aria-pressed={active} onClick={() => setZones((current) => current.includes(id)
                      ? current.filter((item) => item !== id) : [...current, id])}>
                    <span aria-hidden="true" className="size-2 shrink-0 rounded-full border border-black/40"
                      style={{ backgroundColor: color }} />
                    <span>{label}</span>
                    <span className="font-mono text-[10px] opacity-80">{zone.width}×{zone.height}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className={panel} aria-label="YouTube channel header preview">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline p-3 sm:px-4">
              <h2 className="text-sm font-semibold">YouTube channel preview</h2>
              <div className="flex flex-wrap gap-2">
                <div role="group" aria-label="Preview device" className="flex gap-1">
                  <button type="button" className={`${button} ${device === "desktop" ? selected : ""}`}
                    aria-pressed={device === "desktop"} onClick={() => setDevice("desktop")}><Monitor size={14} aria-hidden="true" /> Desktop</button>
                  <button type="button" className={`${button} ${device === "mobile" ? selected : ""}`}
                    aria-pressed={device === "mobile"} onClick={() => setDevice("mobile")}><Smartphone size={14} aria-hidden="true" /> Mobile</button>
                </div>
                <div role="group" aria-label="Preview theme" className="flex gap-1">
                  <button type="button" className={`${button} ${!dark ? selected : ""}`}
                    aria-pressed={!dark} onClick={() => setDark(false)}><Sun size={14} aria-hidden="true" /> Light</button>
                  <button type="button" className={`${button} ${dark ? selected : ""}`}
                    aria-pressed={dark} onClick={() => setDark(true)}><Moon size={14} aria-hidden="true" /> Dark</button>
                </div>
              </div>
            </div>
            <div className="bg-canvas p-3 sm:p-4">
              <div className={`mx-auto rounded-xl border p-3 sm:p-4 ${device === "mobile" ? "max-w-sm" : ""} ${dark
                ? "border-white/15 bg-[#151515] text-white" : "border-black/10 bg-white text-[#171717]"}`}>
                <canvas ref={header} width={crop.width} height={crop.height}
                  aria-label={`${device} banner crop`} className="block h-auto w-full rounded-lg bg-black" />
                <div className="mt-3 flex min-w-0 items-center gap-3">
                  <div className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full text-lg font-bold sm:size-14"
                    style={{ backgroundColor: scene.backgroundColor, color: scene.textColor }} aria-hidden="true">
                    {scene.logo
                      ? <canvas ref={avatar} width={128} height={128} className="size-full" />
                      : initial}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-lg font-bold leading-tight sm:text-xl">{channelName}</p>
                    {handle && <p className={`mt-0.5 truncate text-xs ${dark ? "text-neutral-300" : "text-neutral-600"}`}>{handle}</p>}
                  </div>
                </div>
                <span className={`mt-3 inline-flex items-center justify-center rounded-full px-4 py-2 text-xs font-semibold
                  ${device === "mobile" ? "w-full" : ""} ${dark ? "bg-white text-black" : "bg-[#171717] text-white"}`}>
                  Subscribe
                </span>
              </div>
            </div>
          </section>
        </div>

        <aside className={`${panel} divide-y divide-hairline`} aria-label="Banner controls">
          <section className="space-y-3 p-4">
            <h2 className="text-sm font-semibold">Background</h2>
            <label className={labelClass}>
              Background type
              <select className={field} value={scene.background} onChange={(event) =>
                update({ background: event.currentTarget.value as BannerScene["background"] })}>
                <option value="gradient">Gradient</option>
                <option value="solid">Solid color</option>
                {scene.photo && <option value="photo">Uploaded image</option>}
              </select>
            </label>

            {scene.background === "gradient" && (
              <div role="group" aria-label="Gradient presets" className="grid grid-cols-4 gap-2">
                {BANNER_GRADIENTS.map((gradient) => (
                  <button key={gradient.name} type="button" aria-pressed={scene.gradient === gradient}
                    onClick={() => update({ gradient })}
                    className="space-y-1 rounded text-[10px] leading-tight text-ink-muted focus-visible:outline-2 focus-visible:outline-butter">
                    <span className="block h-8 rounded border border-hairline-strong in-aria-pressed:outline-2 in-aria-pressed:outline-butter"
                      style={{ background: `linear-gradient(135deg, ${gradient.stops.join(", ")})` }} />
                    <span>{gradient.name}</span>
                  </button>
                ))}
              </div>
            )}

            {scene.background === "solid" && (
              <label className="flex items-center gap-2 text-xs text-ink-muted">
                <input type="color" className="h-7 w-9 cursor-pointer rounded border border-hairline-strong bg-canvas p-0.5"
                  value={scene.backgroundColor} onChange={(event) => update({ backgroundColor: event.currentTarget.value })} />
                Background color
              </label>
            )}

            <ImagePicker label={scene.photo ? "Replace background image" : "Upload background image"}
              onPick={(file) => void loadImage(file, "photo")}
              onRemove={scene.photo ? () => {
                uploads.current.photo++;
                update({ photo: undefined, background: scene.background === "photo" ? "gradient" : scene.background });
              } : undefined} />

            {scene.background === "photo" && (
              <>
                <Range label="Zoom" min={100} max={300} value={scene.zoom} onChange={(zoom) => update({ zoom })} />
                <div className="grid grid-cols-2 gap-3">
                  <Range label="Pan X" value={scene.panX} onChange={(panX) => update({ panX })} />
                  <Range label="Pan Y" value={scene.panY} onChange={(panY) => update({ panY })} />
                </div>
                <Range label="Dim image" value={scene.dim} onChange={(dim) => update({ dim })} />
              </>
            )}
          </section>

          <section className="space-y-3 p-4">
            <h2 className="text-sm font-semibold">Channel details</h2>
            {textFields.map(({ id, label, placeholder, maxLength }) => (
              <label key={id} className={labelClass}>
                {label}
                <input type="text" className={field} value={scene[id]} placeholder={placeholder} maxLength={maxLength}
                  onChange={(event) => update({ [id]: event.currentTarget.value })} />
              </label>
            ))}
            <ImagePicker label={scene.logo ? "Replace logo or portrait" : "Upload logo or portrait"}
              onPick={(file) => void loadImage(file, "logo")}
              onRemove={scene.logo ? () => {
                uploads.current.logo++;
                update({ logo: undefined });
              } : undefined} />
            {imageError && <p role="alert" className="text-xs text-butter">{imageError}</p>}
          </section>

          <section className="space-y-3 p-4">
            <h2 className="text-sm font-semibold">Typography &amp; alignment</h2>
            <div className="grid grid-cols-2 gap-2">
              <label className={labelClass}>
                Typeface
                <select className={field} value={scene.font} onChange={(event) =>
                  update({ font: event.currentTarget.value as BannerScene["font"] })}>
                  {Object.keys(BANNER_FONTS).map((font) => <option key={font}>{font}</option>)}
                </select>
              </label>
              <label className={labelClass}>
                Alignment
                <select className={field} value={scene.alignment} onChange={(event) =>
                  update({ alignment: event.currentTarget.value as BannerScene["alignment"] })}>
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                </select>
              </label>
            </div>
            <Range label="Title size" unit=" px" min={64} max={144} value={scene.titleSize}
              onChange={(titleSize) => update({ titleSize })} />
            <Range label="Vertical position" value={scene.verticalPosition}
              onChange={(verticalPosition) => update({ verticalPosition })} />
            <div className="grid grid-cols-2 gap-2">
              {([
                { key: "textColor", label: "Text color" },
                { key: "accentColor", label: "Badge color" },
              ] as const).map(({ key, label }) => (
                <label key={key} className="flex items-center gap-2 text-xs text-ink-muted">
                  <input type="color" className="h-7 w-9 cursor-pointer rounded border border-hairline-strong bg-canvas p-0.5"
                    value={scene[key]} onChange={(event) => update({ [key]: event.currentTarget.value })} />
                  {label}
                </label>
              ))}
            </div>
          </section>

          <section className="space-y-3 p-4">
            <h2 className="text-sm font-semibold">Export banner</h2>
            <div className="grid grid-cols-2 items-end gap-2">
              <label className={labelClass}>
                File format
                <select className={field} value={format} disabled={exporting} onChange={(event) => {
                  setFormat(event.currentTarget.value as BannerFormat);
                  setExportError("");
                }}>
                  <option value="image/png">PNG</option>
                  <option value="image/jpeg">JPG</option>
                </select>
              </label>
              <button type="button" className={`${button} ${selected} min-h-9 font-semibold`} disabled={exporting}
                onClick={() => void exportBanner()}>
                <Download size={14} aria-hidden="true" /> {exporting ? "Preparing…" : "Download"}
              </button>
            </div>
            <p className="text-xs text-ink-muted">YouTube limit is 6 MB. JPG quality adjusts automatically to fit.</p>
            {exportError && <p role="alert" className="text-xs text-butter">{exportError}</p>}
            <p role="status" className="text-xs text-ink-muted">
              {download && `Last download ${download.format === "image/png" ? "PNG" : "JPG"} · ${download.bytes.toLocaleString()} bytes`}
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
