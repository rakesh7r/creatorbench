"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, Palette, Upload } from "lucide-react";
import {
  calculateWcagContrast,
  extractPaletteFromImage,
  type SwatchColor,
} from "@/lib/palette-tools";
import type { IncomingPayload } from "@/types/workbench";

const DEFAULT_SWATCHES: SwatchColor[] = [
  { hex: "#110F0E", rgb: "rgb(17, 15, 14)", sharePercent: 36 },
  { hex: "#DF8457", rgb: "rgb(223, 132, 87)", sharePercent: 22 },
  { hex: "#F4EFEA", rgb: "rgb(244, 239, 234)", sharePercent: 18 },
  { hex: "#A9BA8A", rgb: "rgb(169, 186, 138)", sharePercent: 12 },
  { hex: "#5A4438", rgb: "rgb(90, 68, 56)", sharePercent: 8 },
  { hex: "#2A231F", rgb: "rgb(42, 35, 31)", sharePercent: 4 },
];

interface PaletteToolViewProps {
  incomingPayload: IncomingPayload | null;
  onRunComplete: () => void;
}

export function PaletteToolView({
  incomingPayload,
  onRunComplete,
}: PaletteToolViewProps) {
  const [swatches, setSwatches] = useState<SwatchColor[]>(DEFAULT_SWATCHES);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fgHex, setFgHex] = useState("#F4EFEA");
  const [bgHex, setBgHex] = useState("#110F0E");
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleImageFile = async (file: File) => {
    const nextUrl = URL.createObjectURL(file);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextUrl;
    });
    const extracted = await extractPaletteFromImage(file, 6);
    if (extracted.length > 0) {
      setSwatches(extracted);
      setBgHex(extracted[0].hex);
      if (extracted[1]) setFgHex(extracted[1].hex);
      onRunComplete();
    }
  };

  useEffect(() => {
    if (incomingPayload?.kind === "image" && incomingPayload.file) {
      handleImageFile(incomingPayload.file);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingPayload]);

  const contrast = useMemo(
    () => calculateWcagContrast(fgHex, bgHex),
    [fgHex, bgHex]
  );

  const copyHex = async (hex: string) => {
    await navigator.clipboard.writeText(hex);
    setCopiedHex(hex);
    setTimeout(() => setCopiedHex(null), 1400);
  };

  return (
    <div className="mx-auto w-full max-w-[1120px] space-y-6 px-5 py-7 lg:px-9">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">
            Palette &amp; Contrast Lab
          </h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            Extract dominant brand colors from any thumbnail or reference frame
            and verify WCAG headline legibility.
          </p>
        </div>

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-[5px] bg-butter px-3.5 py-2 text-[12px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover"
        >
          <Upload size={13} />
          <span>Extract from Image</span>
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          onChange={(e) => {
            const next = e.target.files?.[0];
            if (next) handleImageFile(next);
          }}
          className="hidden"
        />
      </div>

      {/* Extracted Swatches */}
      <div className="overflow-hidden rounded-[6px] border border-hairline bg-hairline">
        <div className="grid grid-cols-2 gap-px sm:grid-cols-3 lg:grid-cols-6">
          {swatches.map((s) => (
            <div
              key={s.hex}
              className="flex flex-col justify-between bg-surface p-3"
            >
              <div
                className="mb-3 h-16 w-full rounded-[4px] border border-hairline"
                style={{ backgroundColor: s.hex }}
              />
              <div className="flex items-center justify-between">
                <span className="font-mono text-[12px] font-semibold text-ink">
                  {s.hex}
                </span>
                <button
                  type="button"
                  onClick={() => copyHex(s.hex)}
                  aria-label={`Copy ${s.hex}`}
                  className="rounded p-1 text-ink-muted hover:bg-surface-hover hover:text-ink"
                >
                  {copiedHex === s.hex ? (
                    <Check size={12} className="text-sage" />
                  ) : (
                    <Copy size={12} />
                  )}
                </button>
              </div>
              <div className="mt-2 flex items-center gap-1.5 text-[10px]">
                <button
                  type="button"
                  onClick={() => setFgHex(s.hex)}
                  className="rounded border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-ink-muted hover:text-ink"
                >
                  Set Text
                </button>
                <button
                  type="button"
                  onClick={() => setBgHex(s.hex)}
                  className="rounded border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-ink-muted hover:text-ink"
                >
                  Set BG
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Contrast Lab + Optional Source Preview */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-4 rounded-[6px] border border-hairline bg-surface p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-[13px] font-semibold text-ink">
              <Palette size={14} className="text-butter" />
              <span>Thumbnail Headline Contrast Tester</span>
            </span>
            {contrast && (
              <span className="tabular-nums font-mono text-[13px] font-semibold text-butter">
                {contrast.ratio}:1
              </span>
            )}
          </div>

          <div
            className="rounded-[5px] border border-hairline p-6"
            style={{ backgroundColor: bgHex, color: fgHex }}
          >
            <div className="text-[26px] font-bold leading-tight tracking-display">
              HOW I SHIPPED IN 48 HOURS
            </div>
            <p className="mt-2 text-[13px] opacity-85">
              Previewing thumbnail title &amp; subtitle readability against your
              extracted brand backdrop.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex items-center justify-between rounded-[4px] border border-hairline bg-canvas px-3 py-2 text-[12px]">
              <span className="text-ink-muted">Text</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={fgHex}
                  onChange={(e) => setFgHex(e.target.value.toUpperCase())}
                  className="h-5 w-6 cursor-pointer bg-transparent"
                />
                <span className="font-mono text-ink">{fgHex}</span>
              </div>
            </label>
            <label className="flex items-center justify-between rounded-[4px] border border-hairline bg-canvas px-3 py-2 text-[12px]">
              <span className="text-ink-muted">Backdrop</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={bgHex}
                  onChange={(e) => setBgHex(e.target.value.toUpperCase())}
                  className="h-5 w-6 cursor-pointer bg-transparent"
                />
                <span className="font-mono text-ink">{bgHex}</span>
              </div>
            </label>
          </div>

          {contrast && (
            <div className="flex flex-wrap gap-2 text-[11px] font-mono">
              <span
                className={`rounded-[4px] border px-2.5 py-1 ${
                  contrast.aaLarge
                    ? "border-sage-border bg-sage-bg text-sage"
                    : "border-red-400/30 bg-red-500/10 text-red-300"
                }`}
              >
                AA Large (Thumbnails): {contrast.aaLarge ? "PASS" : "FAIL"}
              </span>
              <span
                className={`rounded-[4px] border px-2.5 py-1 ${
                  contrast.aaNormal
                    ? "border-sage-border bg-sage-bg text-sage"
                    : "border-red-400/30 bg-red-500/10 text-red-300"
                }`}
              >
                AA Body: {contrast.aaNormal ? "PASS" : "FAIL"}
              </span>
              <span
                className={`rounded-[4px] border px-2.5 py-1 ${
                  contrast.aaaNormal
                    ? "border-sage-border bg-sage-bg text-sage"
                    : "border-hairline bg-canvas text-ink-muted"
                }`}
              >
                AAA Crisp: {contrast.aaaNormal ? "PASS" : "FAIL"}
              </span>
            </div>
          )}
        </div>

        {/* Source reference frame */}
        <div className="flex flex-col overflow-hidden rounded-[6px] border border-hairline bg-surface lg:col-span-5">
          <div className="border-b border-hairline px-4 py-2 font-mono text-[11px] text-ink-muted">
            REFERENCE IMAGE
          </div>
          <div
            onClick={() => inputRef.current?.click()}
            className="flex flex-1 cursor-pointer items-center justify-center bg-canvas bg-dot-grid p-4 min-h-[240px]"
          >
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewUrl}
                alt="Palette source"
                className="max-h-[260px] max-w-full rounded-[4px] border border-hairline object-contain"
              />
            ) : (
              <span className="text-center text-[12px] text-ink-muted">
                Click or drop a thumbnail to sample its dominant colors
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
