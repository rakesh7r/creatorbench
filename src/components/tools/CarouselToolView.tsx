"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Download,
  FileText,
  ImagePlus,
  Plus,
  Sparkles,
  Trash2,
  UserCircle2,
  X,
} from "lucide-react";
import {
  buildCarouselPdfBlob,
  CAROUSEL_THEMES,
  DEFAULT_CAROUSEL_SLIDES,
  parseOutlineToSlides,
  renderCarouselSlideToCanvas,
  type CarouselAspect,
  type CarouselBrand,
  type CarouselFontFamily,
  type CarouselSlide,
  type CarouselTheme,
  type SlideLayout,
} from "@/lib/carousel-studio";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

interface CarouselToolViewProps {
  incomingPayload: IncomingPayload | null;
  onRunComplete: () => void;
}

export function CarouselToolView({
  incomingPayload,
  onRunComplete,
}: CarouselToolViewProps) {
  const [slides, setSlides] = useState<CarouselSlide[]>(() =>
    incomingPayload?.kind === "text" && incomingPayload.text
      ? parseOutlineToSlides(incomingPayload.text)
      : DEFAULT_CAROUSEL_SLIDES
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const [aspect, setAspect] = useState<CarouselAspect>("4:5");
  const [theme, setTheme] = useState<CarouselTheme>(CAROUSEL_THEMES[0]);
  const [brand, setBrand] = useState<CarouselBrand>({
    authorName: "Alex Rivera",
    handle: "@alexbuilds",
    showCounter: true,
    showSwipeHint: true,
    fontFamily: "sans",
    bgBlur: 6,
    bgDim: 0.55,
  });
  const [showOutlineImport, setShowOutlineImport] = useState(false);
  const [outlineDraft, setOutlineDraft] = useState("");
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const bgUploadRef = useRef<HTMLInputElement>(null);
  const avatarUploadRef = useRef<HTMLInputElement>(null);

  const loadImageFile = (
    file: File,
    onLoaded: (img: HTMLImageElement) => void
  ) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      onLoaded(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setExportStatus("Could not decode image.");
    };
    img.src = url;
  };

  const loadBackground = (file: File) => {
    loadImageFile(file, (image) =>
      setBrand((current) => ({ ...current, backgroundImage: image }))
    );
  };

  const safeIndex = Math.min(activeIndex, Math.max(0, slides.length - 1));
  const activeSlide = useMemo(
    () => slides[safeIndex] ?? slides[0],
    [slides, safeIndex]
  );

  // Live canvas preview of active slide (draws directly to DOM canvas)
  useEffect(() => {
    const target = previewCanvasRef.current;
    if (!activeSlide || !target) return;
    const rendered = renderCarouselSlideToCanvas(
      activeSlide,
      safeIndex,
      slides.length,
      theme,
      brand,
      aspect
    );
    target.width = rendered.width;
    target.height = rendered.height;
    const ctx = target.getContext("2d");
    ctx?.drawImage(rendered, 0, 0);
  }, [activeSlide, safeIndex, slides.length, theme, brand, aspect]);

  const updateActiveSlide = (patch: Partial<CarouselSlide>) => {
    setSlides((prev) =>
      prev.map((slide, idx) =>
        idx === safeIndex ? { ...slide, ...patch } : slide
      )
    );
  };

  useIncomingPayload(incomingPayload, ({ kind, file }) => {
    if (kind === "image" && file) loadBackground(file);
  });

  const handleAddSlide = () => {
    const nextSlide: CarouselSlide = {
      id: `slide-${Date.now()}`,
      layout: "content",
      eyebrow: `POINT ${String(slides.length).padStart(2, "0")}`,
      title: "Make one sharp point per slide",
      body: "Keep paragraphs under 3 lines so readers can scan effortlessly on mobile.",
      highlight: "Key Insight",
    };
    const insertAt = safeIndex + 1;
    setSlides((prev) => [
      ...prev.slice(0, insertAt),
      nextSlide,
      ...prev.slice(insertAt),
    ]);
    setActiveIndex(insertAt);
  };

  const handleDuplicateSlide = () => {
    if (!activeSlide) return;
    const copy: CarouselSlide = {
      ...activeSlide,
      id: `slide-${Date.now()}`,
    };
    const insertAt = safeIndex + 1;
    setSlides((prev) => [
      ...prev.slice(0, insertAt),
      copy,
      ...prev.slice(insertAt),
    ]);
    setActiveIndex(insertAt);
  };

  const handleDeleteSlide = () => {
    if (slides.length <= 1) return;
    setSlides((prev) => prev.filter((_, idx) => idx !== safeIndex));
    setActiveIndex((prev) => Math.max(0, prev - 1));
  };

  const handleMoveSlide = (direction: -1 | 1) => {
    const target = safeIndex + direction;
    if (target < 0 || target >= slides.length) return;
    setSlides((prev) => {
      const next = [...prev];
      const [moved] = next.splice(safeIndex, 1);
      next.splice(target, 0, moved);
      return next;
    });
    setActiveIndex(target);
  };

  const handleImportOutline = () => {
    if (!outlineDraft.trim()) return;
    const parsed = parseOutlineToSlides(outlineDraft);
    setSlides(parsed);
    setActiveIndex(0);
    setShowOutlineImport(false);
    setOutlineDraft("");
    onRunComplete();
  };

  const handleExportSlidePng = () => {
    if (!activeSlide) return;
    const canvas = renderCarouselSlideToCanvas(
      activeSlide,
      safeIndex,
      slides.length,
      theme,
      brand,
      aspect
    );
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `carousel-slide-${String(safeIndex + 1).padStart(2, "0")}.png`;
    a.click();
    setExportStatus(`Saved Slide ${safeIndex + 1} PNG`);
    setTimeout(() => setExportStatus(null), 2000);
    onRunComplete();
  };

  const handleExportPdf = () => {
    const blob = buildCarouselPdfBlob(slides, theme, brand, aspect);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `creatorbench-carousel-${slides.length}slides.pdf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setExportStatus(`Exported ${slides.length}-page LinkedIn PDF`);
    setTimeout(() => setExportStatus(null), 2500);
    onRunComplete();
  };

  return (
    <div className="mx-auto w-full max-w-[1160px] space-y-6 px-5 py-7 lg:px-9">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">
            Carousel &amp; Slide Studio
          </h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            Design swipeable LinkedIn &amp; Instagram decks and export
            multi-page PDFs locally — zero subscriptions, zero watermarks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowOutlineImport((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-[5px] border border-hairline bg-surface px-3 py-2 text-[12px] font-medium text-ink transition-colors hover:border-hairline-strong hover:bg-surface-hover"
          >
            <Sparkles size={13} className="text-butter" />
            <span>Auto-split outline</span>
          </button>

          <button
            type="button"
            onClick={handleExportSlidePng}
            className="inline-flex items-center gap-1.5 rounded-[5px] border border-hairline bg-surface px-3 py-2 text-[12px] font-medium text-ink transition-colors hover:border-hairline-strong hover:bg-surface-hover"
          >
            <Download size={13} />
            <span>Slide PNG</span>
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 rounded-[5px] bg-butter px-3.5 py-2 text-[12px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover active:scale-[0.99]"
          >
            <FileText size={13} />
            <span>Export LinkedIn PDF ({slides.length})</span>
          </button>
        </div>
      </div>

      {/* Optional Outline Importer */}
      {showOutlineImport && (
        <div className="rounded-[6px] border border-hairline-strong bg-surface p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] font-semibold text-ink">
              Paste outline (separate slides with a blank line or ---)
            </span>
            <button
              type="button"
              onClick={() => setShowOutlineImport(false)}
              className="text-[11.5px] text-ink-muted hover:text-ink"
            >
              Close
            </button>
          </div>
          <textarea
            value={outlineDraft}
            onChange={(e) => setOutlineDraft(e.target.value)}
            rows={5}
            placeholder={"Hook headline on line 1\nSubcopy on line 2\n\nSecond slide title\nSupporting insight..."}
            className="w-full rounded-[5px] border border-hairline bg-canvas p-3 font-mono text-[12px] text-ink outline-none focus:border-butter"
          />
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleImportOutline}
              className="rounded-[4px] bg-butter px-3.5 py-1.5 text-[12px] font-semibold text-butter-ink hover:bg-butter-hover"
            >
              Generate slides
            </button>
          </div>
        </div>
      )}

      {/* Slide Filmstrip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {slides.map((s, idx) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setActiveIndex(idx)}
            className={`flex shrink-0 items-center gap-2 rounded-[5px] border px-3 py-2 text-left transition-colors ${
              idx === safeIndex
                ? "border-butter bg-surface-active text-ink"
                : "border-hairline bg-surface text-ink-muted hover:border-hairline-strong hover:text-ink"
            }`}
          >
            <span className="font-mono text-[11px] font-semibold text-butter">
              {String(idx + 1).padStart(2, "0")}
            </span>
            <span className="max-w-[140px] truncate text-[12px] font-medium">
              {s.title || "Untitled"}
            </span>
          </button>
        ))}

        <button
          type="button"
          onClick={handleAddSlide}
          className="inline-flex shrink-0 items-center gap-1 rounded-[5px] border border-dashed border-hairline-strong px-3 py-2 text-[12px] font-medium text-ink-muted transition-colors hover:border-butter hover:text-ink"
        >
          <Plus size={13} />
          <span>Add slide</span>
        </button>
      </div>

      {/* Main Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Slide Editor & Theme Controls */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-[6px] border border-hairline bg-surface p-4 space-y-4">
            <div className="flex items-center justify-between border-b border-hairline pb-3">
              <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-ink-subtle">
                Slide {safeIndex + 1} of {slides.length}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleMoveSlide(-1)}
                  disabled={safeIndex === 0}
                  title="Move left"
                  className="rounded p-1.5 text-ink-muted hover:bg-surface-hover hover:text-ink disabled:opacity-30"
                >
                  <ArrowLeft size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => handleMoveSlide(1)}
                  disabled={safeIndex === slides.length - 1}
                  title="Move right"
                  className="rounded p-1.5 text-ink-muted hover:bg-surface-hover hover:text-ink disabled:opacity-30"
                >
                  <ArrowRight size={13} />
                </button>
                <button
                  type="button"
                  onClick={handleDuplicateSlide}
                  title="Duplicate slide"
                  className="rounded p-1.5 text-ink-muted hover:bg-surface-hover hover:text-ink"
                >
                  <Copy size={13} />
                </button>
                <button
                  type="button"
                  onClick={handleDeleteSlide}
                  disabled={slides.length <= 1}
                  title="Delete slide"
                  className="rounded p-1.5 text-ink-muted hover:bg-surface-hover hover:text-ink disabled:opacity-30"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>

            {/* Layout Selector */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                Slide layout
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { id: "cover", label: "Cover" },
                    { id: "content", label: "Content" },
                    { id: "stat", label: "Big Stat" },
                    { id: "cta", label: "CTA" },
                  ] as Array<{ id: SlideLayout; label: string }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => updateActiveSlide({ layout: item.id })}
                    className={`rounded-[4px] border py-1.5 text-[11.5px] font-medium transition-colors ${
                      activeSlide?.layout === item.id
                        ? "border-butter bg-butter text-butter-ink"
                        : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Eyebrow + Highlight */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-[11px] text-ink-subtle">Eyebrow</label>
                <input
                  type="text"
                  value={activeSlide?.eyebrow ?? ""}
                  onChange={(e) =>
                    updateActiveSlide({ eyebrow: e.target.value })
                  }
                  className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-[12px] text-ink outline-none focus:border-butter"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-ink-subtle">
                  {activeSlide?.layout === "stat"
                    ? "Stat number"
                    : activeSlide?.layout === "cta"
                    ? "CTA button"
                    : "Tag pill"}
                </label>
                <input
                  type="text"
                  value={activeSlide?.highlight ?? ""}
                  onChange={(e) =>
                    updateActiveSlide({ highlight: e.target.value })
                  }
                  className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-[12px] text-ink outline-none focus:border-butter"
                />
              </div>
            </div>

            {/* Title */}
            <div className="space-y-1">
              <label className="text-[11px] text-ink-subtle">Headline</label>
              <textarea
                rows={2}
                value={activeSlide?.title ?? ""}
                onChange={(e) => updateActiveSlide({ title: e.target.value })}
                className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-2 text-[13px] font-medium text-ink outline-none focus:border-butter"
              />
            </div>

            {/* Body */}
            <div className="space-y-1">
              <label className="text-[11px] text-ink-subtle">Body copy</label>
              <textarea
                rows={3}
                value={activeSlide?.body ?? ""}
                onChange={(e) => updateActiveSlide({ body: e.target.value })}
                className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-2 text-[12.5px] text-ink outline-none focus:border-butter"
              />
            </div>
          </div>

          {/* Brand & Theme Card */}
          <div className="rounded-[6px] border border-hairline bg-surface p-4 space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-ink-subtle">
                Brand &amp; Format
              </span>
              <div className="flex gap-1.5">
                {(["4:5", "1:1"] as const).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setAspect(ratio)}
                    className={`rounded-[4px] border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                      aspect === ratio
                        ? "border-butter bg-butter font-semibold text-butter-ink"
                        : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                    }`}
                  >
                    {ratio}
                  </button>
                ))}
              </div>
            </div>

            {/* Theme Swatches */}
            <div className="grid grid-cols-5 gap-2">
              {CAROUSEL_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTheme(t)}
                  title={t.name}
                  className={`group flex flex-col items-center gap-1 rounded-[5px] border p-1.5 transition-colors ${
                    theme.id === t.id
                      ? "border-butter bg-surface-active"
                      : "border-hairline bg-canvas hover:border-hairline-strong"
                  }`}
                >
                  <span
                    className="flex h-6 w-full items-end justify-end rounded-[3px] p-1"
                    style={{ background: t.bg }}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ background: t.accent }}
                    />
                  </span>
                  <span className="truncate text-[10px] text-ink-muted">
                    {t.name.split(" ")[0]}
                  </span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-[11px] text-ink-subtle">Author name</label>
                <input
                  type="text"
                  value={brand.authorName}
                  onChange={(e) =>
                    setBrand((b) => ({ ...b, authorName: e.target.value }))
                  }
                  className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-[12px] text-ink outline-none focus:border-butter"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-ink-subtle">Handle</label>
                <input
                  type="text"
                  value={brand.handle}
                  onChange={(e) =>
                    setBrand((b) => ({ ...b, handle: e.target.value }))
                  }
                  className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 font-mono text-[12px] text-ink outline-none focus:border-butter"
                />
              </div>
            </div>

            {/* Custom Accent, Font, Background Image, Avatar */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <span className="text-[11px] text-ink-subtle">Typography</span>
                <div className="grid grid-cols-3 gap-1">
                  {(["sans", "serif", "mono"] as CarouselFontFamily[]).map(
                    (ff) => (
                      <button
                        key={ff}
                        type="button"
                        onClick={() =>
                          setBrand((b) => ({ ...b, fontFamily: ff }))
                        }
                        className={`rounded-[4px] border py-1 text-[10.5px] capitalize ${
                          (brand.fontFamily ?? "sans") === ff
                            ? "border-butter bg-butter font-semibold text-butter-ink"
                            : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                        }`}
                      >
                        {ff}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-[11px] text-ink-subtle">
                  Accent Color
                </span>
                <div className="flex items-center justify-between rounded-[4px] border border-hairline bg-canvas px-2 py-1">
                  <input
                    type="color"
                    value={brand.accentOverride || theme.accent}
                    onChange={(e) =>
                      setBrand((b) => ({
                        ...b,
                        accentOverride: e.target.value,
                      }))
                    }
                    className="h-5 w-7 cursor-pointer bg-transparent"
                  />
                  <span className="font-mono text-[10.5px] text-ink">
                    {(brand.accentOverride || theme.accent).toUpperCase()}
                  </span>
                  {brand.accentOverride && (
                    <button
                      type="button"
                      onClick={() =>
                        setBrand((b) => ({ ...b, accentOverride: undefined }))
                      }
                      className="text-ink-muted hover:text-ink"
                    >
                      <X size={11} />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => bgUploadRef.current?.click()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[4px] border border-hairline bg-canvas py-1.5 text-[11px] text-ink hover:border-butter"
                >
                  <ImagePlus size={12} />
                  <span>{brand.backgroundImage ? "Swap BG" : "Upload BG"}</span>
                </button>
                {brand.backgroundImage && (
                  <button
                    type="button"
                    onClick={() =>
                      setBrand((b) => ({ ...b, backgroundImage: null }))
                    }
                    className="rounded border border-hairline p-1.5 text-ink-muted hover:text-ink"
                  >
                    <X size={11} />
                  </button>
                )}
                <input
                  ref={bgUploadRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) loadBackground(f);
                    e.target.value = "";
                  }}
                />
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => avatarUploadRef.current?.click()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[4px] border border-hairline bg-canvas py-1.5 text-[11px] text-ink hover:border-butter"
                >
                  <UserCircle2 size={12} />
                  <span>{brand.avatarImage ? "Swap Photo" : "Avatar Photo"}</span>
                </button>
                {brand.avatarImage && (
                  <button
                    type="button"
                    onClick={() =>
                      setBrand((b) => ({ ...b, avatarImage: null }))
                    }
                    className="rounded border border-hairline p-1.5 text-ink-muted hover:text-ink"
                  >
                    <X size={11} />
                  </button>
                )}
                <input
                  ref={avatarUploadRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      loadImageFile(f, (img) =>
                        setBrand((b) => ({ ...b, avatarImage: img }))
                      );
                    }
                    e.target.value = "";
                  }}
                />
              </div>
            </div>

            {brand.backgroundImage && (
              <div className="grid grid-cols-2 gap-3 rounded-[4px] border border-hairline bg-canvas p-2.5 text-[11px]">
                <label className="space-y-1">
                  <div className="flex justify-between text-ink-muted">
                    <span>BG Blur</span>
                    <span className="font-mono text-butter">
                      {brand.bgBlur ?? 6}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={20}
                    step={2}
                    value={brand.bgBlur ?? 6}
                    onChange={(e) =>
                      setBrand((b) => ({ ...b, bgBlur: Number(e.target.value) }))
                    }
                    className="w-full"
                  />
                </label>
                <label className="space-y-1">
                  <div className="flex justify-between text-ink-muted">
                    <span>BG Dim</span>
                    <span className="font-mono text-butter">
                      {Math.round((brand.bgDim ?? 0.55) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={0.85}
                    step={0.05}
                    value={brand.bgDim ?? 0.55}
                    onChange={(e) =>
                      setBrand((b) => ({ ...b, bgDim: Number(e.target.value) }))
                    }
                    className="w-full"
                  />
                </label>
              </div>
            )}

            <div className="flex flex-wrap gap-4 pt-1 text-[12px] text-ink-muted">
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={brand.showCounter}
                  onChange={(e) =>
                    setBrand((b) => ({ ...b, showCounter: e.target.checked }))
                  }
                />
                <span>Slide counter</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={brand.showSwipeHint}
                  onChange={(e) =>
                    setBrand((b) => ({
                      ...b,
                      showSwipeHint: e.target.checked,
                    }))
                  }
                />
                <span>Swipe indicator</span>
              </label>
            </div>
          </div>
        </div>

        {/* Right: Live High-DPI Preview */}
        <div className="lg:col-span-7 flex flex-col items-center justify-start rounded-[6px] border border-hairline bg-surface bg-dot-grid p-5">
          <div className="mb-3 flex w-full items-center justify-between text-[11.5px] text-ink-muted">
            <span className="font-mono">
              {aspect === "4:5" ? "1080 × 1350 px" : "1080 × 1080 px"} ·{" "}
              {theme.name}
            </span>
            {exportStatus ? (
              <span className="rounded bg-sage-bg px-2 py-0.5 font-mono text-[11px] text-sage">
                {exportStatus}
              </span>
            ) : (
              <span className="font-mono text-ink-subtle">
                Live Canvas Render
              </span>
            )}
          </div>

          <div className="flex w-full max-w-[460px] items-center justify-center">
            <canvas
              ref={previewCanvasRef}
              aria-label={`Carousel slide ${safeIndex + 1}`}
              className="w-full rounded-[6px] border border-hairline-strong shadow-lg"
            />
          </div>

          <div className="mt-4 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
              disabled={safeIndex === 0}
              className="inline-flex items-center gap-1 rounded-[4px] border border-hairline bg-canvas px-3 py-1.5 text-[12px] text-ink hover:border-hairline-strong disabled:opacity-35"
            >
              <ArrowLeft size={13} />
              <span>Prev</span>
            </button>
            <span className="tabular-nums font-mono text-[12px] text-ink-muted">
              {safeIndex + 1} / {slides.length}
            </span>
            <button
              type="button"
              onClick={() =>
                setActiveIndex((i) => Math.min(slides.length - 1, i + 1))
              }
              disabled={safeIndex === slides.length - 1}
              className="inline-flex items-center gap-1 rounded-[4px] border border-hairline bg-canvas px-3 py-1.5 text-[12px] text-ink hover:border-hairline-strong disabled:opacity-35"
            >
              <span>Next</span>
              <ArrowRight size={13} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
