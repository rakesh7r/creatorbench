"use client";

import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  Image as ImageIcon,
  Link2,
  Mail,
  QrCode,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Type,
  Upload,
  Wifi,
} from "lucide-react";
import {
  assessQrContrast,
  buildQrPayload,
  buildQrSvg,
  DEFAULT_QR_PAYLOAD,
  DEFAULT_QR_STYLE,
  downloadQrBlob,
  downloadQrSvg,
  generateQrMatrix,
  getEffectiveErrorCorrection,
  QR_BRAND_PRESETS,
  renderQrToPngBlob,
  type QrErrorCorrection,
  type QrEyeStyle,
  type QrModuleStyle,
  type QrPayloadState,
  type QrPngSize,
  type QrPresetKind,
  type QrStyleConfig,
  type WifiEncryption,
} from "@/lib/qr-studio";
import type { IncomingPayload } from "@/types/workbench";

interface QrStudioToolViewProps {
  incomingPayload: IncomingPayload | null;
  onRunComplete: () => void;
}

const PRESET_TABS: Array<{
  id: QrPresetKind;
  label: string;
  icon: typeof Link2;
}> = [
  { id: "url", label: "URL / Link", icon: Link2 },
  { id: "wifi", label: "Wi-Fi", icon: Wifi },
  { id: "email", label: "Email", icon: Mail },
  { id: "text", label: "Plain Text", icon: Type },
];

const MODULE_STYLES: Array<{ id: QrModuleStyle; label: string }> = [
  { id: "square", label: "Square" },
  { id: "rounded", label: "Rounded" },
  { id: "dots", label: "Dots" },
];

const EYE_STYLES: Array<{ id: QrEyeStyle; label: string }> = [
  { id: "square", label: "Square" },
  { id: "rounded", label: "Rounded" },
  { id: "dots", label: "Dots" },
];

const ECC_OPTIONS: Array<{
  id: QrErrorCorrection;
  label: string;
  recovery: string;
}> = [
  { id: "L", label: "L", recovery: "7%" },
  { id: "M", label: "M", recovery: "15%" },
  { id: "Q", label: "Q", recovery: "25%" },
  { id: "H", label: "H", recovery: "30%" },
];

const PNG_SIZES: QrPngSize[] = [512, 1024, 2048];

const CTA_SUGGESTIONS = [
  "SCAN TO SUBSCRIBE",
  "FOLLOW ME",
  "JOIN WI-FI",
  "GET THE GUIDE",
];

function createInitialPayload(incoming: IncomingPayload | null): QrPayloadState {
  if (incoming?.kind === "text" && incoming.text?.trim()) {
    const trimmed = incoming.text.trim();
    if (/^https?:\/\//i.test(trimmed)) {
      return { ...DEFAULT_QR_PAYLOAD, preset: "url", url: trimmed };
    }
    return { ...DEFAULT_QR_PAYLOAD, preset: "text", plainText: trimmed };
  }
  return DEFAULT_QR_PAYLOAD;
}

export function QrStudioToolView({
  incomingPayload,
  onRunComplete,
}: QrStudioToolViewProps) {
  const [payload, setPayload] = useState<QrPayloadState>(() =>
    createInitialPayload(incomingPayload)
  );
  const [style, setStyle] = useState<QrStyleConfig>(DEFAULT_QR_STYLE);
  const [logoName, setLogoName] = useState<string | null>(null);
  const [pngSize, setPngSize] = useState<QrPngSize>(1024);
  const [isExportingPng, setIsExportingPng] = useState(false);
  const [copiedSvg, setCopiedSvg] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const encodedPayload = useMemo(() => buildQrPayload(payload), [payload]);
  const effectiveEcc = useMemo(
    () => getEffectiveErrorCorrection(style),
    [style]
  );

  const matrix = useMemo(
    () => generateQrMatrix(encodedPayload, effectiveEcc),
    [encodedPayload, effectiveEcc]
  );

  const svgMarkup = useMemo(
    () => (matrix ? buildQrSvg(matrix, style) : ""),
    [matrix, style]
  );

  const contrast = useMemo(
    () => assessQrContrast(style.fgColor, style.bgColor, style.transparentBg),
    [style.fgColor, style.bgColor, style.transparentBg]
  );

  const payloadBytes = useMemo(
    () => new TextEncoder().encode(encodedPayload).length,
    [encodedPayload]
  );

  const handleLogoFile = (file: File) => {
    if (!file.type.startsWith("image/")) {
      setErrorMsg("Please choose an image file (PNG, SVG, JPG, or WebP).");
      return;
    }
    setErrorMsg(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setStyle((prev) => ({ ...prev, logoDataUrl: reader.result as string }));
        setLogoName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleLogoFile(file);
      e.target.value = "";
    }
  };

  const handleRemoveLogo = () => {
    setStyle((prev) => ({ ...prev, logoDataUrl: null }));
    setLogoName(null);
  };

  const handleSwapColors = () => {
    setStyle((prev) => ({
      ...prev,
      fgColor: prev.bgColor,
      bgColor: prev.fgColor,
    }));
  };

  const handleFixContrast = () => {
    setStyle((prev) => ({
      ...prev,
      fgColor: "#110F0E",
      bgColor: "#FFFFFF",
      transparentBg: false,
    }));
  };

  const handleReset = () => {
    setPayload(DEFAULT_QR_PAYLOAD);
    setStyle(DEFAULT_QR_STYLE);
    setLogoName(null);
    setErrorMsg(null);
  };

  const handleExportSvg = () => {
    if (!svgMarkup) return;
    downloadQrSvg(svgMarkup, `qr-studio-${payload.preset}.svg`);
    onRunComplete();
  };

  const handleCopySvg = async () => {
    if (!svgMarkup) return;
    try {
      await navigator.clipboard.writeText(svgMarkup);
      setCopiedSvg(true);
      onRunComplete();
      setTimeout(() => setCopiedSvg(false), 1800);
    } catch {
      setErrorMsg("Clipboard write blocked by browser permissions.");
    }
  };

  const handleExportPng = async () => {
    if (!matrix) return;
    setIsExportingPng(true);
    setErrorMsg(null);
    try {
      const blob = await renderQrToPngBlob(matrix, style, pngSize);
      downloadQrBlob(blob, `qr-studio-${payload.preset}-${pngSize}px.png`);
      onRunComplete();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to render PNG export."
      );
    } finally {
      setIsExportingPng(false);
    }
  };

  const eccRecoveryLabel =
    ECC_OPTIONS.find((opt) => opt.id === effectiveEcc)?.recovery ?? "15%";

  return (
    <div className="mx-auto w-full max-w-[1180px] space-y-6 px-5 py-7 lg:px-9">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <div className="mb-1.5 flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-sage-border bg-sage-bg px-2 py-0.5 font-mono text-[10px] font-medium text-sage">
              <ShieldCheck size={11} />
              100% LOCAL VECTOR ENGINE
            </span>
          </div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">
            Branded QR Code Studio
          </h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            Design scannable QR codes with custom brand colors, center logos,
            and CTA frames. Export crisp SVG or up to 2048px PNG.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-[5px] border border-hairline bg-surface px-3 py-2 text-[12px] font-medium text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink"
          >
            <RotateCcw size={13} />
            Reset
          </button>
          <button
            type="button"
            onClick={handleExportSvg}
            disabled={!matrix}
            className="inline-flex items-center gap-1.5 rounded-[5px] border border-hairline bg-surface px-3.5 py-2 text-[12px] font-medium text-ink transition-colors hover:border-hairline-strong hover:bg-surface-hover disabled:opacity-40"
          >
            <FileCode2 size={13} />
            Export SVG
          </button>
          <button
            type="button"
            onClick={handleExportPng}
            disabled={!matrix || isExportingPng}
            className="inline-flex items-center gap-1.5 rounded-[5px] bg-butter px-3.5 py-2 text-[12px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover disabled:opacity-40"
          >
            <Download size={13} />
            {isExportingPng ? "Rendering..." : `Export PNG (${pngSize}px)`}
          </button>
        </div>
      </div>

      {/* Main 2-Column Studio Grid */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* LEFT COLUMN: Payload & Brand Controls */}
        <div className="space-y-5 lg:col-span-7">
          {/* 1. Payload Preset Card */}
          <section className="rounded-[6px] border border-hairline bg-surface p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[13px] font-semibold tracking-display text-ink">
                1. Destination Payload
              </h2>
              <span className="tabular-nums font-mono text-[11px] text-ink-subtle">
                {payloadBytes} bytes encoded
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 rounded-[5px] border border-hairline bg-canvas p-1 sm:grid-cols-4">
              {PRESET_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = payload.preset === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() =>
                      setPayload((prev) => ({ ...prev, preset: tab.id }))
                    }
                    className={`flex items-center justify-center gap-1.5 rounded-[4px] px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                      active
                        ? "bg-butter text-butter-ink font-semibold"
                        : "text-ink-muted hover:text-ink"
                    }`}
                  >
                    <Icon size={13} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {payload.preset === "url" && (
              <div className="space-y-1.5">
                <label className="block text-[11px] font-medium text-ink-muted">
                  Website, YouTube, or Link-in-Bio URL
                </label>
                <input
                  type="url"
                  value={payload.url}
                  onChange={(e) =>
                    setPayload((prev) => ({ ...prev, url: e.target.value }))
                  }
                  placeholder="https://yourdomain.com/links"
                  className="w-full rounded-[5px] border border-hairline bg-canvas px-3 py-2 text-[13px] text-ink placeholder:text-ink-subtle outline-none focus:border-butter"
                />
              </div>
            )}

            {payload.preset === "wifi" && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-medium text-ink-muted">
                    Network Name (SSID)
                  </label>
                  <input
                    type="text"
                    value={payload.wifiSsid}
                    onChange={(e) =>
                      setPayload((prev) => ({
                        ...prev,
                        wifiSsid: e.target.value,
                      }))
                    }
                    placeholder="StudioGuest5G"
                    className="w-full rounded-[5px] border border-hairline bg-canvas px-3 py-2 text-[13px] text-ink placeholder:text-ink-subtle outline-none focus:border-butter"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-medium text-ink-muted">
                    Security
                  </label>
                  <select
                    value={payload.wifiEncryption}
                    onChange={(e) =>
                      setPayload((prev) => ({
                        ...prev,
                        wifiEncryption: e.target.value as WifiEncryption,
                      }))
                    }
                    className="w-full rounded-[5px] border border-hairline bg-canvas px-3 py-2 text-[13px] text-ink outline-none focus:border-butter"
                  >
                    <option value="WPA">WPA / WPA2 / WPA3</option>
                    <option value="WEP">WEP</option>
                    <option value="nopass">Open (No Password)</option>
                  </select>
                </div>

                {payload.wifiEncryption !== "nopass" && (
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="block text-[11px] font-medium text-ink-muted">
                      Password
                    </label>
                    <input
                      type="text"
                      value={payload.wifiPassword}
                      onChange={(e) =>
                        setPayload((prev) => ({
                          ...prev,
                          wifiPassword: e.target.value,
                        }))
                      }
                      placeholder="Enter Wi-Fi password"
                      className="w-full rounded-[5px] border border-hairline bg-canvas px-3 py-2 font-mono text-[13px] text-ink placeholder:text-ink-subtle outline-none focus:border-butter"
                    />
                  </div>
                )}

                <label className="flex items-center gap-2 text-[12px] text-ink-muted sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={payload.wifiHidden}
                    onChange={(e) =>
                      setPayload((prev) => ({
                        ...prev,
                        wifiHidden: e.target.checked,
                      }))
                    }
                    className="h-3.5 w-3.5 rounded"
                  />
                  Hidden SSID network
                </label>
              </div>
            )}

            {payload.preset === "email" && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-medium text-ink-muted">
                      Recipient Email
                    </label>
                    <input
                      type="email"
                      value={payload.emailTo}
                      onChange={(e) =>
                        setPayload((prev) => ({
                          ...prev,
                          emailTo: e.target.value,
                        }))
                      }
                      placeholder="hello@studio.com"
                      className="w-full rounded-[5px] border border-hairline bg-canvas px-3 py-2 text-[13px] text-ink placeholder:text-ink-subtle outline-none focus:border-butter"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-medium text-ink-muted">
                      Subject
                    </label>
                    <input
                      type="text"
                      value={payload.emailSubject}
                      onChange={(e) =>
                        setPayload((prev) => ({
                          ...prev,
                          emailSubject: e.target.value,
                        }))
                      }
                      placeholder="Sponsorship Inquiry"
                      className="w-full rounded-[5px] border border-hairline bg-canvas px-3 py-2 text-[13px] text-ink placeholder:text-ink-subtle outline-none focus:border-butter"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-medium text-ink-muted">
                    Prefilled Message
                  </label>
                  <textarea
                    rows={2}
                    value={payload.emailBody}
                    onChange={(e) =>
                      setPayload((prev) => ({
                        ...prev,
                        emailBody: e.target.value,
                      }))
                    }
                    placeholder="Optional message body..."
                    className="w-full resize-none rounded-[5px] border border-hairline bg-canvas px-3 py-2 text-[13px] text-ink placeholder:text-ink-subtle outline-none focus:border-butter"
                  />
                </div>
              </div>
            )}

            {payload.preset === "text" && (
              <div className="space-y-1.5">
                <label className="block text-[11px] font-medium text-ink-muted">
                  Plain Text Content
                </label>
                <textarea
                  rows={3}
                  value={payload.plainText}
                  onChange={(e) =>
                    setPayload((prev) => ({
                      ...prev,
                      plainText: e.target.value,
                    }))
                  }
                  placeholder="Enter any message, coupon code, or handle..."
                  className="w-full resize-none rounded-[5px] border border-hairline bg-canvas px-3 py-2 text-[13px] text-ink placeholder:text-ink-subtle outline-none focus:border-butter"
                />
              </div>
            )}
          </section>

          {/* 2. Brand Colors & Palette Card */}
          <section className="rounded-[6px] border border-hairline bg-surface p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[13px] font-semibold tracking-display text-ink">
                2. Brand Colors
              </h2>
              <button
                type="button"
                onClick={handleSwapColors}
                disabled={style.transparentBg}
                className="inline-flex items-center gap-1 rounded-[4px] border border-hairline bg-canvas px-2 py-1 text-[11px] text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink disabled:opacity-40"
              >
                <ArrowLeftRight size={11} />
                Swap FG / BG
              </button>
            </div>

            {/* Quick Brand Swatches */}
            <div className="flex flex-wrap gap-1.5">
              {QR_BRAND_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    setStyle((prev) => ({
                      ...prev,
                      fgColor: preset.fgColor,
                      bgColor: preset.bgColor,
                      transparentBg: false,
                      frameBgColor: preset.frameBgColor,
                      frameTextColor: preset.frameTextColor,
                    }))
                  }
                  className="inline-flex items-center gap-1.5 rounded-[4px] border border-hairline bg-canvas px-2.5 py-1 text-[11px] text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink"
                >
                  <span
                    className="h-3 w-3 rounded-[2px] border border-hairline-strong"
                    style={{ backgroundColor: preset.fgColor }}
                  />
                  <span
                    className="h-3 w-3 -ml-2 rounded-[2px] border border-hairline-strong"
                    style={{ backgroundColor: preset.bgColor }}
                  />
                  <span>{preset.name}</span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block text-[11px] font-medium text-ink-muted">
                  Foreground (Modules)
                </label>
                <div className="flex items-center gap-2 rounded-[5px] border border-hairline bg-canvas px-2.5 py-1.5">
                  <input
                    type="color"
                    value={
                      /^#[0-9a-fA-F]{6}$/.test(style.fgColor)
                        ? style.fgColor
                        : "#110F0E"
                    }
                    onChange={(e) =>
                      setStyle((prev) => ({
                        ...prev,
                        fgColor: e.target.value.toUpperCase(),
                      }))
                    }
                    className="h-6 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
                  />
                  <input
                    type="text"
                    value={style.fgColor}
                    onChange={(e) =>
                      setStyle((prev) => ({
                        ...prev,
                        fgColor: e.target.value.toUpperCase(),
                      }))
                    }
                    className="w-full bg-transparent font-mono text-[12px] text-ink outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-medium text-ink-muted">
                    Background
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-ink-muted">
                    <input
                      type="checkbox"
                      checked={style.transparentBg}
                      onChange={(e) =>
                        setStyle((prev) => ({
                          ...prev,
                          transparentBg: e.target.checked,
                        }))
                      }
                      className="h-3.5 w-3.5 rounded"
                    />
                    Transparent
                  </label>
                </div>
                <div
                  className={`flex items-center gap-2 rounded-[5px] border border-hairline bg-canvas px-2.5 py-1.5 ${
                    style.transparentBg ? "opacity-45" : ""
                  }`}
                >
                  <input
                    type="color"
                    disabled={style.transparentBg}
                    value={
                      /^#[0-9a-fA-F]{6}$/.test(style.bgColor)
                        ? style.bgColor
                        : "#FFFFFF"
                    }
                    onChange={(e) =>
                      setStyle((prev) => ({
                        ...prev,
                        bgColor: e.target.value.toUpperCase(),
                      }))
                    }
                    className="h-6 w-7 cursor-pointer rounded border-0 bg-transparent p-0 disabled:cursor-not-allowed"
                  />
                  <input
                    type="text"
                    disabled={style.transparentBg}
                    value={style.transparentBg ? "TRANSPARENT" : style.bgColor}
                    onChange={(e) =>
                      setStyle((prev) => ({
                        ...prev,
                        bgColor: e.target.value.toUpperCase(),
                      }))
                    }
                    className="w-full bg-transparent font-mono text-[12px] text-ink outline-none disabled:cursor-not-allowed"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* 3. Geometry & Error Correction */}
          <section className="rounded-[6px] border border-hairline bg-surface p-5 space-y-4">
            <h2 className="text-[13px] font-semibold tracking-display text-ink">
              3. Module &amp; Finder Geometry
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block text-[11px] font-medium text-ink-muted">
                  Data Module Style
                </label>
                <div className="grid grid-cols-3 gap-1 rounded-[5px] border border-hairline bg-canvas p-1">
                  {MODULE_STYLES.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setStyle((prev) => ({ ...prev, moduleStyle: opt.id }))
                      }
                      className={`rounded-[3px] py-1.5 text-[11.5px] font-medium transition-colors ${
                        style.moduleStyle === opt.id
                          ? "bg-pill-bg text-pill-ink font-semibold"
                          : "text-ink-muted hover:text-ink"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-medium text-ink-muted">
                  Corner Finder Eye Style
                </label>
                <div className="grid grid-cols-3 gap-1 rounded-[5px] border border-hairline bg-canvas p-1">
                  {EYE_STYLES.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setStyle((prev) => ({ ...prev, eyeStyle: opt.id }))
                      }
                      className={`rounded-[3px] py-1.5 text-[11.5px] font-medium transition-colors ${
                        style.eyeStyle === opt.id
                          ? "bg-pill-bg text-pill-ink font-semibold"
                          : "text-ink-muted hover:text-ink"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-ink-muted">
                    Quiet Zone Margin
                  </span>
                  <span className="tabular-nums font-mono text-ink">
                    {style.quietZone} modules
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={8}
                  step={1}
                  value={style.quietZone}
                  onChange={(e) =>
                    setStyle((prev) => ({
                      ...prev,
                      quietZone: Number(e.target.value),
                    }))
                  }
                  className="w-full"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-ink-muted">
                    Error Correction
                  </span>
                  {style.logoDataUrl ? (
                    <span className="rounded-[3px] border border-sage-border bg-sage-bg px-1.5 py-0.5 font-mono text-[10px] text-sage">
                      Auto H (Logo)
                    </span>
                  ) : (
                    <span className="font-mono text-ink-subtle">
                      {eccRecoveryLabel} recovery
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-4 gap-1 rounded-[5px] border border-hairline bg-canvas p-1">
                  {ECC_OPTIONS.map((opt) => {
                    const active = effectiveEcc === opt.id;
                    const locked = Boolean(style.logoDataUrl);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={locked}
                        onClick={() =>
                          setStyle((prev) => ({
                            ...prev,
                            errorCorrection: opt.id,
                          }))
                        }
                        title={`${opt.label} (${opt.recovery} recovery)`}
                        className={`rounded-[3px] py-1 text-[11px] font-mono font-medium transition-colors ${
                          active
                            ? "bg-pill-bg text-pill-ink font-semibold"
                            : "text-ink-muted hover:text-ink"
                        } disabled:cursor-not-allowed disabled:opacity-60`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* 4. Center Logo & CTA Frame */}
          <section className="rounded-[6px] border border-hairline bg-surface p-5 space-y-5">
            <h2 className="text-[13px] font-semibold tracking-display text-ink">
              4. Center Logo &amp; CTA Frame
            </h2>

            {/* Center Logo */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[12px] font-medium text-ink">
                    Center Brand Logo
                  </div>
                  <p className="text-[11px] text-ink-muted">
                    Automatically upgrades to High (H) error correction so the
                    code stays 100% scannable.
                  </p>
                </div>

                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleLogoChange}
                  className="hidden"
                />

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-[5px] border border-hairline bg-canvas px-3 py-1.5 text-[11.5px] font-medium text-ink transition-colors hover:border-hairline-strong hover:bg-surface-hover"
                  >
                    <Upload size={12} />
                    {style.logoDataUrl ? "Replace Logo" : "Upload Logo"}
                  </button>
                  {style.logoDataUrl && (
                    <button
                      type="button"
                      onClick={handleRemoveLogo}
                      className="inline-flex items-center gap-1 rounded-[5px] border border-hairline bg-canvas px-2.5 py-1.5 text-[11.5px] text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink"
                    >
                      <Trash2 size={12} />
                      Remove
                    </button>
                  )}
                </div>
              </div>

              {style.logoDataUrl && (
                <div className="flex flex-wrap items-center gap-4 rounded-[5px] border border-hairline bg-canvas p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={style.logoDataUrl}
                    alt="Uploaded brand logo"
                    className="h-10 w-10 rounded-[4px] border border-hairline object-cover"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="truncate font-medium text-ink">
                        {logoName ?? "Brand logo"}
                      </span>
                      <span className="tabular-nums font-mono text-ink-muted">
                        {Math.round(style.logoScale * 100)}% width
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.14}
                      max={0.26}
                      step={0.01}
                      value={style.logoScale}
                      onChange={(e) =>
                        setStyle((prev) => ({
                          ...prev,
                          logoScale: Number(e.target.value),
                        }))
                      }
                      className="w-full"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-hairline pt-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[12px] font-medium text-ink">
                    Bottom CTA Frame Label
                  </div>
                  <p className="text-[11px] text-ink-muted">
                    Add a bold call-to-action bar below the QR matrix.
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 text-[12px] text-ink">
                  <input
                    type="checkbox"
                    checked={style.frameEnabled}
                    onChange={(e) =>
                      setStyle((prev) => ({
                        ...prev,
                        frameEnabled: e.target.checked,
                      }))
                    }
                    className="h-3.5 w-3.5 rounded"
                  />
                  Enabled
                </label>
              </div>

              {style.frameEnabled && (
                <div className="space-y-3">
                  <input
                    type="text"
                    maxLength={32}
                    value={style.frameLabel}
                    onChange={(e) =>
                      setStyle((prev) => ({
                        ...prev,
                        frameLabel: e.target.value,
                      }))
                    }
                    placeholder="SCAN TO SUBSCRIBE"
                    className="w-full rounded-[5px] border border-hairline bg-canvas px-3 py-2 text-[12.5px] font-semibold tracking-wide text-ink placeholder:text-ink-subtle outline-none focus:border-butter"
                  />

                  <div className="flex flex-wrap gap-1.5">
                    {CTA_SUGGESTIONS.map((cta) => (
                      <button
                        key={cta}
                        type="button"
                        onClick={() =>
                          setStyle((prev) => ({ ...prev, frameLabel: cta }))
                        }
                        className="rounded-[3px] border border-hairline bg-canvas px-2 py-0.5 font-mono text-[10px] text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink"
                      >
                        {cta}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex items-center gap-2 rounded-[5px] border border-hairline bg-canvas px-2.5 py-1.5">
                      <input
                        type="color"
                        value={
                          /^#[0-9a-fA-F]{6}$/.test(style.frameBgColor)
                            ? style.frameBgColor
                            : "#110F0E"
                        }
                        onChange={(e) =>
                          setStyle((prev) => ({
                            ...prev,
                            frameBgColor: e.target.value.toUpperCase(),
                          }))
                        }
                        className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                      />
                      <span className="text-[11px] text-ink-muted">Bar</span>
                      <span className="ml-auto font-mono text-[11px] text-ink">
                        {style.frameBgColor}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 rounded-[5px] border border-hairline bg-canvas px-2.5 py-1.5">
                      <input
                        type="color"
                        value={
                          /^#[0-9a-fA-F]{6}$/.test(style.frameTextColor)
                            ? style.frameTextColor
                            : "#F4EFEA"
                        }
                        onChange={(e) =>
                          setStyle((prev) => ({
                            ...prev,
                            frameTextColor: e.target.value.toUpperCase(),
                          }))
                        }
                        className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                      />
                      <span className="text-[11px] text-ink-muted">Text</span>
                      <span className="ml-auto font-mono text-[11px] text-ink">
                        {style.frameTextColor}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: Live Preview, Scannability Guard & Export */}
        <div className="space-y-4 lg:sticky lg:top-6 lg:col-span-5">
          <section className="overflow-hidden rounded-[6px] border border-hairline bg-surface">
            <div className="flex items-center justify-between border-b border-hairline px-4 py-3">
              <div className="flex items-center gap-2 text-[12px] font-semibold text-ink">
                <QrCode size={14} className="text-butter" />
                <span>Live Vector Preview</span>
              </div>
              {matrix && (
                <span className="tabular-nums font-mono text-[11px] text-ink-subtle">
                  V{matrix.version} · {matrix.size}×{matrix.size} · ECC{" "}
                  {matrix.errorCorrection}
                </span>
              )}
            </div>

            {/* Preview Canvas Stage */}
            <div className="flex min-h-[340px] items-center justify-center bg-dot-grid p-6 sm:p-8">
              {matrix && svgMarkup ? (
                <div
                  className={`w-full max-w-[300px] rounded-[8px] transition-all ${
                    style.transparentBg
                      ? "border border-dashed border-hairline-strong bg-canvas/40 p-2"
                      : "shadow-xl shadow-black/25"
                  }`}
                >
                  <div
                    className="w-full [&_svg]:block [&_svg]:h-auto [&_svg]:w-full"
                    dangerouslySetInnerHTML={{ __html: svgMarkup }}
                  />
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2 text-center text-ink-muted">
                  <ImageIcon size={24} className="text-ink-subtle" />
                  <p className="text-[13px] font-medium text-ink">
                    Enter a destination payload
                  </p>
                  <p className="max-w-[26ch] text-[12px] text-ink-muted">
                    Type a URL, Wi-Fi SSID, email address, or text to generate
                    your QR code.
                  </p>
                </div>
              )}
            </div>

            {/* Contrast & Scannability Diagnostic */}
            <div className="border-t border-hairline px-4 py-3.5">
              {contrast.status === "low" ? (
                <div className="flex items-start justify-between gap-3 rounded-[5px] border border-red-500/35 bg-red-500/10 px-3 py-2.5 text-[12px] text-red-400">
                  <div className="flex items-start gap-2">
                    <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                    <div>
                      <div className="font-semibold">
                        Low Contrast Warning
                      </div>
                      <p className="mt-0.5 text-[11.5px] opacity-90">
                        {contrast.message}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleFixContrast}
                    className="shrink-0 rounded-[4px] border border-red-400/40 bg-red-500/15 px-2 py-1 text-[11px] font-semibold text-red-200 transition-colors hover:bg-red-500/25"
                  >
                    Fix
                  </button>
                </div>
              ) : contrast.status === "ok" ||
                contrast.status === "transparent" ? (
                <div className="flex items-start gap-2 rounded-[5px] border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-[11.5px] text-amber-300">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                  <span>{contrast.message}</span>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-[5px] border border-sage-border bg-sage-bg px-3 py-2 text-[11.5px] text-sage">
                  <CheckCircle2 size={14} className="shrink-0" />
                  <span>{contrast.message}</span>
                </div>
              )}
            </div>
          </section>

          {/* Export Controls Card */}
          <section className="rounded-[6px] border border-hairline bg-surface p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-ink">
                Export Resolution (PNG)
              </span>
              <div className="flex items-center gap-1 rounded-[5px] border border-hairline bg-canvas p-0.5">
                {PNG_SIZES.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setPngSize(sz)}
                    className={`rounded-[3px] px-2 py-1 font-mono text-[11px] font-medium transition-colors ${
                      pngSize === sz
                        ? "bg-pill-bg text-pill-ink font-semibold"
                        : "text-ink-muted hover:text-ink"
                    }`}
                  >
                    {sz}px
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleExportSvg}
                disabled={!matrix}
                className="inline-flex items-center justify-center gap-1.5 rounded-[5px] bg-butter px-3.5 py-2.5 text-[12.5px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover disabled:opacity-40"
              >
                <FileCode2 size={14} />
                Download Vector SVG
              </button>

              <button
                type="button"
                onClick={handleExportPng}
                disabled={!matrix || isExportingPng}
                className="inline-flex items-center justify-center gap-1.5 rounded-[5px] border border-hairline bg-canvas px-3.5 py-2.5 text-[12.5px] font-semibold text-ink transition-colors hover:border-hairline-strong hover:bg-surface-hover disabled:opacity-40"
              >
                <Download size={14} />
                {isExportingPng ? "Rendering..." : `Download ${pngSize}px PNG`}
              </button>
            </div>

            <button
              type="button"
              onClick={handleCopySvg}
              disabled={!matrix}
              className="flex w-full items-center justify-center gap-1.5 rounded-[5px] border border-hairline bg-canvas px-3 py-2 text-[12px] font-medium text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink disabled:opacity-40"
            >
              {copiedSvg ? (
                <>
                  <Check size={13} className="text-sage" />
                  <span className="text-sage">SVG Markup Copied</span>
                </>
              ) : (
                <>
                  <Copy size={13} />
                  <span>Copy Raw SVG Markup</span>
                </>
              )}
            </button>

            {errorMsg && (
              <p className="text-[11.5px] text-red-400">{errorMsg}</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
