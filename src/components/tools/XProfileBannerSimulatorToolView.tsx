"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { Check, Circle, Clipboard, Download, ImagePlus, Link2, Pin, UserRound } from "lucide-react";
import {
  X_BANNER_HEIGHT, X_BANNER_PRESETS, X_BANNER_SAFE_ZONES, X_BANNER_WIDTH, X_BIO_LIMIT,
  encodeXBanner, parseXProfileLink, renderXBanner, scoreXProfileFunnel, validateXBio,
  type XBannerDesign, type XPreviewDevice,
} from "@/lib/x-profile-banner-simulator";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

const panel = "min-w-0 rounded-2xl border border-hairline bg-surface p-4 sm:p-5";
const field = "min-w-0 w-full rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-butter";
const label = "flex min-w-0 flex-col gap-1.5 text-xs font-medium text-ink";
const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-hairline-strong px-3 py-2 text-xs font-semibold hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";
const primary = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg bg-butter px-3 py-2 text-xs font-semibold text-butter-ink hover:bg-butter-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";

const themes = {
  Light: { surface: "bg-white text-[#0f1419]", muted: "text-[#536471]", line: "border-[#eff3f4]", link: "text-[#0967ac]", border: "#ffffff" },
  Dim: { surface: "bg-[#15202b] text-[#f7f9f9]", muted: "text-[#99a9b6]", line: "border-[#38444d]", link: "text-[#66bfff]", border: "#15202b" },
  "Lights-Out": { surface: "bg-black text-[#e7e9ea]", muted: "text-[#8b98a5]", line: "border-[#2f3336]", link: "text-[#66bfff]", border: "#000000" },
};

const profileFields = [
  { key: "displayName", label: "Display name", type: "text", placeholder: "Alex Rivera" },
  { key: "handle", label: "Handle", type: "text", placeholder: "@alexbuilds" },
  { key: "link", label: "Website link", type: "text", placeholder: "example.com" },
  { key: "following", label: "Following", type: "number", placeholder: "0" },
  { key: "followers", label: "Followers", type: "number", placeholder: "0" },
] as const;

const initialProfile = {
  displayName: "Alex Rivera",
  handle: "alexbuilds",
  bio: "I build small tools for independent creators. Get my launch checklist at the link below.",
  link: "example.com/launch",
  following: "180",
  followers: "1240",
  pinnedPost: "Shipping your first tool this week? Start with these five decisions. My launch checklist walks you through each one.",
};

function ImageField({ title, image, incomingPayload, onChange, onError }: {
  title: string;
  image?: HTMLImageElement;
  incomingPayload?: IncomingPayload | null;
  onChange: (image?: HTMLImageElement) => void;
  onError: (message: string) => void;
}) {
  const request = useRef(0);
  useEffect(() => () => { request.current += 1; }, []);

  async function load(file: File) {
    const id = ++request.current;
    onError("");
    try {
      const src = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      if (id !== request.current) return;
      const decoded = new window.Image();
      decoded.src = src;
      await decoded.decode();
      if (id === request.current) onChange(decoded);
    } catch {
      if (id === request.current) onError(`Could not open the ${title.toLowerCase()}. Try a PNG or JPG.`);
    }
  }

  useIncomingPayload(incomingPayload, ({ kind, file }) => {
    if (kind === "image" && file) void load(file);
  });

  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className={`${label} flex-1`}>
        {title}
        <input
          className={`${field} cursor-pointer file:mr-2 file:font-semibold`}
          accept="image/*"
          type="file"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void load(file);
          }}
        />
      </label>
      {image && <button type="button" className={button} onClick={() => {
        request.current += 1;
        onChange();
        onError("");
      }}>Remove {title.toLowerCase()}</button>}
    </div>
  );
}

export function XProfileBannerSimulatorToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}) {
  const hasDroppedBackground = incomingPayload?.kind === "image" && !!incomingPayload.file;
  const [design, setDesign] = useState<XBannerDesign>(() =>
    hasDroppedBackground ? { ...X_BANNER_PRESETS[0], background: "image" } : X_BANNER_PRESETS[0]
  );
  const [preset, setPreset] = useState<string>(hasDroppedBackground ? "" : X_BANNER_PRESETS[0].name);
  const [profile, setProfile] = useState(initialProfile);
  const [backgroundImage, setBackgroundImage] = useState<HTMLImageElement>();
  const [avatarImage, setAvatarImage] = useState<HTMLImageElement>();
  const [device, setDevice] = useState<XPreviewDevice>("desktop");
  const [theme, setTheme] = useState<keyof typeof themes>("Light");
  const [showGuides, setShowGuides] = useState(true);
  const [status, setStatus] = useState("");
  const editorCanvas = useRef<HTMLCanvasElement>(null);
  const previewCanvas = useRef<HTMLCanvasElement>(null);
  const bioCountId = useId();

  const bio = validateXBio(profile.bio);
  const funnel = scoreXProfileFunnel({ ...profile, ...design, hasAvatar: Boolean(avatarImage) });
  const website = parseXProfileLink(profile.link);
  const handle = profile.handle.trim().replace(/^@+/, "");
  const display = themes[theme];
  const { crop, avatar } = X_BANNER_SAFE_ZONES[device];
  const visibleHeight = X_BANNER_HEIGHT - 2 * crop;
  const avatarDiameter = avatar.radius * 2 / X_BANNER_WIDTH * 100;
  const avatarLeft = (avatar.x - avatar.radius) / X_BANNER_WIDTH * 100;

  useEffect(() => {
    const editor = editorCanvas.current?.getContext("2d");
    if (editor) renderXBanner(editor, design, backgroundImage, showGuides ? device : undefined);
  }, [design, backgroundImage, device, showGuides]);

  useEffect(() => {
    const preview = previewCanvas.current?.getContext("2d");
    if (preview) renderXBanner(preview, design, backgroundImage);
  }, [design, backgroundImage]);

  function updateDesign(changes: Partial<XBannerDesign>) {
    setDesign((current) => ({ ...current, ...changes }));
    setPreset("");
  }

  async function downloadBanner() {
    try {
      const canvas = previewCanvas.current;
      if (!canvas) throw new Error("The header preview is unavailable.");
      const blob = await encodeXBanner(canvas);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "x-profile-header.png";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not export the header.");
      return;
    }
    setStatus("Downloaded the 1500 × 500 PNG header.");
    onRunComplete?.();
  }

  async function copyBio() {
    if (!bio.valid || !profile.bio.trim()) return;
    try {
      await navigator.clipboard.writeText(profile.bio);
    } catch {
      setStatus("Clipboard access is unavailable. Select and copy the bio from the editor.");
      return;
    }
    setStatus("Bio copied.");
    onRunComplete?.();
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 text-ink sm:px-6 lg:px-8">
      <header className="flex items-start gap-3">
        <div className="rounded-xl border border-hairline bg-surface p-2.5 text-butter">
          <ImagePlus size={22} aria-hidden="true" />
        </div>
        <div>
          <h1 className="tracking-display text-xl font-semibold sm:text-2xl">X Profile, Header Banner &amp; Bio Funnel Simulator</h1>
          <p className="mt-1 text-sm text-ink-muted">Design a 1500 × 500 header and preview how it works with your bio, link, and pinned post.</p>
        </div>
      </header>

      <p role="status" className="text-sm text-ink-muted empty:sr-only">{status}</p>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          <section className={panel}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">Header designer</h2>
              <label className="flex items-center gap-2 text-xs font-medium">
                <input type="checkbox" checked={showGuides} onChange={(event) => setShowGuides(event.target.checked)} className="accent-butter" />
                Avatar overlap safe-zone guides
              </label>
            </div>
            <canvas
              ref={editorCanvas}
              width={X_BANNER_WIDTH}
              height={X_BANNER_HEIGHT}
              role="img"
              aria-label={`Header design${showGuides ? ` with ${device} avatar and mobile crop guides` : ""}: ${design.headline} ${design.cta}`}
              className="aspect-[3/1] w-full rounded-xl border border-hairline bg-canvas"
            />
            {showGuides && <p className="mt-2 text-xs text-ink-muted">
              The circle shows {device} avatar overlap. The top and bottom bands mark the 60 px mobile crop allowance.
            </p>}
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className={label}>
                Preset
                <select className={field} value={preset} onChange={(event) => {
                  const selected = X_BANNER_PRESETS.find(({ name }) => name === event.target.value);
                  if (selected) {
                    setPreset(selected.name);
                    setDesign(selected);
                  }
                }}>
                  <option value="" disabled>Custom</option>
                  {X_BANNER_PRESETS.map(({ name }) => <option key={name}>{name}</option>)}
                </select>
              </label>
              <label className={label}>
                Background
                <select className={field} value={design.background} onChange={(event) => {
                  updateDesign({ background: event.target.value as XBannerDesign["background"] });
                }}>
                  <option value="gradient">Gradient</option>
                  <option value="solid">Solid</option>
                  <option value="image">Image</option>
                </select>
              </label>
              <div className="sm:col-span-2" hidden={design.background !== "image"}>
                <ImageField title="Background image" image={backgroundImage} incomingPayload={incomingPayload} onChange={setBackgroundImage} onError={setStatus} />
              </div>
              {design.background !== "image" && (
                <>
                  <label className={label}>
                    {design.background === "gradient" ? "Gradient start" : "Background color"}
                    <input type="color" className={`${field} h-10 py-1`} value={design.color} onChange={(event) => updateDesign({ color: event.target.value })} />
                  </label>
                  {design.background === "gradient" && <label className={label}>
                    Gradient end
                    <input type="color" className={`${field} h-10 py-1`} value={design.gradientEnd} onChange={(event) => updateDesign({ gradientEnd: event.target.value })} />
                  </label>}
                </>
              )}
              <label className={`${label} sm:col-span-2`}>
                Value proposition
                <input className={field} value={design.headline} maxLength={90} onChange={(event) => updateDesign({ headline: event.target.value })} />
              </label>
              <label className={`${label} sm:col-span-2`}>
                Call to action with down arrow
                <input className={field} value={design.cta} maxLength={65} onChange={(event) => updateDesign({ cta: event.target.value })} />
              </label>
            </div>
            <button type="button" className={`${primary} mt-4`} onClick={() => void downloadBanner()}>
              <Download size={15} aria-hidden="true" /> Download PNG
            </button>
          </section>

          <section className={panel}>
            <h2 className="mb-3 font-semibold">Profile details</h2>
            <ImageField title="Profile avatar" image={avatarImage} onChange={setAvatarImage} onError={setStatus} />
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {profileFields.map(({ key, label: title, type, placeholder }) => (
                <label className={`${label} ${key === "link" ? "sm:col-span-2" : ""}`} key={key}>
                  {title}
                  <input
                    className={field}
                    value={profile[key]}
                    placeholder={placeholder}
                    type={type}
                    min={type === "number" ? 0 : undefined}
                    inputMode={key === "link" ? "url" : undefined}
                    aria-invalid={key === "link" && Boolean(profile.link.trim()) && !website}
                    onChange={(event) => setProfile((current) => ({ ...current, [key]: event.target.value }))}
                  />
                </label>
              ))}
              <label className={`${label} sm:col-span-2`}>
                <span className="flex flex-wrap justify-between gap-2">
                  Bio
                  <span className="text-ink-muted tabular-nums" id={bioCountId}>
                    {bio.length} / {X_BIO_LIMIT}{!bio.valid && ` · ${-bio.remaining} over limit`}
                  </span>
                </span>
                <textarea
                  className={`${field} resize-y`}
                  rows={3}
                  value={profile.bio}
                  aria-invalid={!bio.valid}
                  aria-describedby={bioCountId}
                  onChange={(event) => setProfile((current) => ({ ...current, bio: event.target.value }))}
                />
              </label>
              <label className={`${label} sm:col-span-2`}>
                Pinned post
                <textarea className={`${field} resize-y`} rows={3} value={profile.pinnedPost} onChange={(event) => setProfile((current) => ({ ...current, pinnedPost: event.target.value }))} />
              </label>
            </div>
            <button type="button" className={`${button} mt-4`} disabled={!bio.valid || !profile.bio.trim()} onClick={() => void copyBio()}>
              <Clipboard size={15} aria-hidden="true" /> Copy bio
            </button>
          </section>
        </div>

        <div className="space-y-5">
          <section className={panel}>
            <h2 className="font-semibold">Live profile mockup</h2>
            <div className="my-3 grid gap-3 sm:grid-cols-2">
              <label className={label}>
                Device
                <select className={field} value={device} onChange={(event) => setDevice(event.target.value as XPreviewDevice)}>
                  <option value="desktop">Desktop</option>
                  <option value="mobile">Mobile</option>
                </select>
              </label>
              <label className={label}>
                Theme
                <select className={field} value={theme} onChange={(event) => setTheme(event.target.value as keyof typeof themes)}>
                  {Object.keys(themes).map((name) => <option key={name}>{name}</option>)}
                </select>
              </label>
            </div>
            <article aria-label={`${device} profile preview`} className={`mx-auto overflow-hidden rounded-xl border border-hairline ${display.surface} ${device === "mobile" ? "max-w-[23rem]" : ""}`}>
              <div className="relative">
                <div className="relative overflow-hidden" style={{ aspectRatio: `${X_BANNER_WIDTH} / ${visibleHeight}` }}>
                  <canvas
                    ref={previewCanvas}
                    width={X_BANNER_WIDTH}
                    height={X_BANNER_HEIGHT}
                    aria-hidden="true"
                    className="absolute left-0 h-auto w-full max-w-none"
                    style={{ top: `-${crop / visibleHeight * 100}%` }}
                  />
                </div>
                <div
                  className="absolute top-full grid aspect-square -translate-y-1/2 place-items-center overflow-hidden rounded-full border-[3px] bg-[#344559] text-white"
                  style={{ width: `${avatarDiameter}%`, left: `${avatarLeft}%`, borderColor: display.border }}
                >
                  {avatarImage ? (
                    <Image src={avatarImage.src} alt="Profile avatar" width={160} height={160} unoptimized className="absolute inset-0 h-full w-full object-cover" />
                  ) : (
                    <UserRound className="h-1/2 w-1/2" aria-hidden="true" />
                  )}
                </div>
              </div>
              <div className="space-y-2 px-4 pb-4 break-words" style={{ paddingTop: `calc(${avatarDiameter / 2}% + 0.65rem)` }}>
                <div>
                  <p className="text-lg leading-tight font-bold">{profile.displayName.trim() || "Display name"}</p>
                  <p className={`text-sm ${display.muted}`}>@{handle || "handle"}</p>
                </div>
                {profile.bio && <p className="whitespace-pre-wrap text-sm">{profile.bio}</p>}
                {website && (
                  <a href={website.href} target="_blank" rel="noreferrer" className={`inline-flex max-w-full items-center gap-1.5 text-sm hover:underline ${display.link}`}>
                    <Link2 size={14} className="shrink-0" aria-hidden="true" />
                    <span className="truncate">{website.host}{website.pathname === "/" ? "" : website.pathname}</span>
                  </a>
                )}
                <div className={`flex flex-wrap gap-x-3 text-xs ${display.muted}`}>
                  <span><strong className={display.surface}>{formatCount(profile.following)}</strong> Following</span>
                  <span><strong className={display.surface}>{formatCount(profile.followers)}</strong> Followers</span>
                </div>
              </div>
              {profile.pinnedPost.trim() && (
                <div className={`border-t px-4 py-3 ${display.line}`}>
                  <p className={`flex items-center gap-1.5 text-xs font-semibold ${display.muted}`}>
                    <Pin size={13} aria-hidden="true" /> Pinned post
                  </p>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm">{profile.pinnedPost}</p>
                </div>
              )}
            </article>
          </section>

          <section className={panel}>
            <h2 className="flex flex-wrap items-center justify-between gap-2 font-semibold">
              Profile funnel checklist
              <span className="rounded-lg bg-butter px-2 py-1 text-xs text-butter-ink">{funnel.score} / {funnel.total} ready</span>
            </h2>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {funnel.checks.map(({ label: title, ready }) => (
                <li key={title} className="flex items-center gap-2 rounded-lg border border-hairline bg-canvas px-3 py-2 text-xs">
                  {ready ? <Check size={15} className="shrink-0 text-sage" aria-hidden="true" /> : <Circle size={15} className="shrink-0 text-ink-muted" aria-hidden="true" />}
                  <span className="sr-only">{ready ? "Ready" : "Needs attention"}: </span>
                  {title}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

function formatCount(value: string) {
  return Math.max(0, Math.trunc(Number(value) || 0)).toLocaleString("en-US");
}
