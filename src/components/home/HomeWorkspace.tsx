"use client";

import { useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ClipboardPaste,
  Plus,
  ShieldCheck,
  Star,
} from "lucide-react";
import type { LocaleStrings } from "@/data/locales";
import { UNIVERSAL_DROP_ACCEPT } from "@/lib/universal-drop";
import { getCategoryMeta } from "@/data/category-meta";
import {
  ACTIVE_TOOLS,
  getToolById,
  getToolsForCategory,
  TOOL_CATEGORIES,
} from "@/data/tools";
import type { ToolCategoryId, ToolId } from "@/types/workbench";
import { PastelBadge, ToolIcon } from "@/components/ui/ToolIcon";

interface HomeWorkspaceProps {
  strings: LocaleStrings;
  recentIds: ToolId[];
  favoriteIds: ToolId[];
  onSelectTool: (id: ToolId) => void;
  onSelectCategory: (categoryId: ToolCategoryId) => void;
  onOpenRecent: () => void;
  onOpenCommand: () => void;
  onDropFiles: (files: File[]) => void;
  onTryCreatorSample: (kind: "thread" | "palette") => void;
}

const FORMAT_TAGS = ["PNG", "JPG", "WEBP", "PDF", "CSV", "MP4", "MP3", "16:9", "9:16"];

export function HomeWorkspace({
  strings,
  recentIds,
  favoriteIds,
  onSelectTool,
  onSelectCategory,
  onOpenRecent,
  onOpenCommand,
  onDropFiles,
  onTryCreatorSample,
}: HomeWorkspaceProps) {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const quickActionTools = useMemo(
    () => getToolsForCategory("top").slice(0, 12),
    []
  );

  const mostUsedTools = useMemo(
    () =>
      [...ACTIVE_TOOLS]
        .sort((a, b) => b.runsCount - a.runsCount)
        .slice(0, 10),
    []
  );

  const browseCategories = useMemo(
    () =>
      TOOL_CATEGORIES.filter(
        (c) => c.id !== "top" && c.id !== "deprecated"
      ).map((category) => ({
        category,
        meta: getCategoryMeta(category.id),
        count: getToolsForCategory(category.id).length,
      })),
    []
  );

  const recentTools = useMemo(
    () =>
      recentIds
        .slice(0, 4)
        .map((id) => getToolById(id))
        .filter((t): t is NonNullable<typeof t> => Boolean(t)),
    [recentIds]
  );

  const favoriteTools = useMemo(
    () =>
      favoriteIds
        .slice(0, 4)
        .map((id) => getToolById(id))
        .filter((t): t is NonNullable<typeof t> => Boolean(t)),
    [favoriteIds]
  );

  const categoryLabelMap = useMemo(
    () => new Map(TOOL_CATEGORIES.map((c) => [c.id, c.label])),
    []
  );

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    onDropFiles(Array.from(e.dataTransfer.files));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onDropFiles(Array.from(e.currentTarget.files ?? []));
    e.currentTarget.value = "";
  };

  return (
    <div className="mx-auto w-full max-w-[1160px] space-y-14 px-5 py-9 lg:px-9 lg:py-12">
      {/* 1. HERO + UNIVERSAL DROP ANYTHING */}
      <section className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
        <div className="space-y-6 lg:col-span-7">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-[7px] border border-sage-border bg-sage-bg px-2.5 py-1 text-[11.5px] font-semibold text-sage">
              <span className="h-1.5 w-1.5 rounded-full bg-sage" />
              {strings.heroPillOne}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-[7px] border border-hairline bg-surface px-2.5 py-1 text-[11.5px] font-medium text-ink-muted">
              <ShieldCheck size={12} className="text-ink-subtle" />
              {strings.heroPillTwo}
            </span>
          </div>

          <div className="space-y-4">
            <h1 className="text-[38px] font-extrabold leading-[1.0] tracking-display text-ink sm:text-[52px]">
              {strings.heroTitleStart}
              <span className="inline-block rounded-[8px] bg-butter px-2.5 py-0.5 text-butter-ink">
                {strings.heroTitleHighlight}
              </span>
              {strings.heroTitleEnd}
            </h1>
            <p className="max-w-[54ch] text-[15.5px] leading-[1.6] text-ink-muted">
              {ACTIVE_TOOLS.length} free local-first creator tools — screenshots,
              thumbnails, captions, video, audio, and brand assets.{" "}
              <strong className="font-semibold text-ink">
                Your files never leave this device.
              </strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onSelectTool("beautifier")}
              className="group inline-flex items-center gap-2 rounded-[10px] bg-butter px-5 py-2.5 text-[13.5px] font-semibold text-butter-ink transition-all duration-150 hover:bg-butter-hover active:scale-[0.99]"
            >
              <span>{strings.ctaPrimary}</span>
              <ArrowRight
                size={14}
                strokeWidth={2.2}
                className="transition-transform duration-150 group-hover:translate-x-0.5"
              />
            </button>

            <button
              type="button"
              onClick={onOpenCommand}
              className="inline-flex items-center gap-2 rounded-[10px] border border-hairline bg-surface px-4 py-2.5 text-[13.5px] font-medium text-ink transition-all duration-150 hover:border-hairline-strong hover:bg-surface-elevated active:scale-[0.99]"
            >
              <span>{strings.ctaSecondary}</span>
              <kbd className="kbd-chip rounded-[4px] px-1.5 py-0.5 text-[10px]">
                ⌘K
              </kbd>
            </button>
          </div>
        </div>

        {/* Universal Drop Anything Card */}
        <div className="lg:col-span-5">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`card-elevated bg-dot-grid group cursor-pointer border p-6 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-butter/60 ${
              isDragging
                ? "border-butter bg-surface-elevated"
                : "border-hairline bg-surface hover:border-butter/60 hover:bg-surface-elevated"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept={UNIVERSAL_DROP_ACCEPT}
              multiple
              onChange={handleFileChange}
              className="hidden"
            />

            <div className="flex items-start justify-between gap-3">
              <span className="flex h-11 w-11 -rotate-3 items-center justify-center rounded-[10px] border border-hairline bg-canvas text-butter shadow-sm transition-transform duration-200 group-hover:rotate-0">
                <Plus size={20} strokeWidth={2.2} />
              </span>
              <span className="rounded-[6px] border border-hairline bg-canvas/80 px-2.5 py-1 text-[11px] font-medium text-ink-muted">
                Universal drop
              </span>
            </div>

            <div className="mt-5 space-y-1">
              <h2 className="text-[24px] font-extrabold leading-tight tracking-display text-ink">
                Drop anything
              </h2>
              <p className="text-[13px] text-ink-muted">
                Choose any compatible creator tool — or press{" "}
                <kbd className="kbd-chip inline-flex items-center gap-1 rounded-[4px] px-1.5 py-0.5 text-[10px]">
                  <ClipboardPaste size={10} />
                  ⌘V
                </kbd>
              </p>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-1.5 border-t border-hairline pt-4">
              {FORMAT_TAGS.map((tag) => (
                <span
                  key={tag}
                  className="rounded-[4px] border border-hairline bg-canvas px-2 py-0.5 font-mono text-[10px] font-medium text-ink-muted"
                >
                  {tag}
                </span>
              ))}
            </div>

            <div
              className="mt-4 flex flex-wrap items-center gap-2 text-[11px]"
              onClick={(e) => e.stopPropagation()}
            >
              <span className="text-ink-subtle">Quick try:</span>
              <button
                type="button"
                onClick={() => onTryCreatorSample("thread")}
                className="rounded-[5px] border border-hairline bg-canvas px-2 py-0.5 font-mono text-[10.5px] text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink"
              >
                Thread Draft
              </button>
              <button
                type="button"
                onClick={() => onTryCreatorSample("palette")}
                className="rounded-[5px] border border-hairline bg-canvas px-2 py-0.5 font-mono text-[10.5px] text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink"
              >
                Contrast Lab
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2. QUICK ACTIONS (compact 6x2 tile grid) */}
      <section className="space-y-4">
        <div className="flex items-center gap-4">
          <h2 className="text-[22px] font-extrabold tracking-display text-ink">
            Quick actions
          </h2>
          <div className="h-px flex-1 bg-hairline" />
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {quickActionTools.map((tool) => (
            <button
              key={tool.id}
              type="button"
              onClick={() => onSelectTool(tool.id)}
              className="card-elevated group flex items-center gap-3 border border-hairline bg-surface p-3 text-left hover:border-hairline-strong hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-butter/60"
            >
              <PastelBadge
                icon={tool.icon}
                bg={tool.badgeBg}
                fg={tool.badgeFg}
                size="md"
              />
              <span className="line-clamp-2 text-[12.5px] font-bold leading-snug text-ink">
                {tool.name}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* 3. RECENT TOOLS (2/3) + YOUR TOOLS / FAVORITES (1/3) */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Recent */}
        <div className="space-y-3 lg:col-span-8">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-[22px] font-extrabold tracking-display text-ink">
              Recent tools
            </h2>
            <div className="h-px flex-1 bg-hairline" />
            <button
              type="button"
              onClick={onOpenRecent}
              className="text-[12.5px] font-medium text-ink-muted transition-colors hover:text-ink"
            >
              All →
            </button>
          </div>

          {recentTools.length === 0 ? (
            <div className="card-elevated bg-diag-stripes flex min-h-[156px] flex-col justify-center border border-hairline bg-surface px-6 py-8">
              <p className="text-[15px] font-bold text-ink">Nothing here yet</p>
              <p className="mt-1 max-w-[44ch] text-[13px] text-ink-muted">
                Tools you open show up here so you can pick up where you left off.
                Stored locally in this browser.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {recentTools.map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => onSelectTool(tool.id)}
                  className="card-elevated group flex items-center justify-between gap-3 border border-hairline bg-surface p-3.5 text-left hover:border-hairline-strong hover:bg-surface-elevated"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <PastelBadge
                      icon={tool.icon}
                      bg={tool.badgeBg}
                      fg={tool.badgeFg}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-[13.5px] font-bold text-ink">
                        {tool.name}
                      </div>
                      <div className="truncate text-[11.5px] text-ink-muted">
                        {categoryLabelMap.get(tool.category)}
                      </div>
                    </div>
                  </div>
                  <ArrowRight
                    size={14}
                    className="shrink-0 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Favorites */}
        <div className="space-y-3 lg:col-span-4">
          <div className="flex items-center gap-3">
            <h2 className="text-[22px] font-extrabold tracking-display text-ink">
              Your tools
            </h2>
            <div className="h-px flex-1 bg-hairline" />
          </div>

          {favoriteTools.length === 0 ? (
            <div className="card-elevated flex min-h-[156px] flex-col justify-center border border-hairline bg-surface px-5 py-6">
              <Star size={18} className="text-ink-subtle" />
              <p className="mt-2.5 text-[14.5px] font-bold text-ink">
                Pin your favorites
              </p>
              <p className="mt-1 text-[12.5px] leading-relaxed text-ink-muted">
                Tap the star on any tool to keep it here. Favorites stay in this
                browser.
              </p>
            </div>
          ) : (
            <div className="card-elevated divide-y divide-hairline overflow-hidden border border-hairline bg-surface">
              {favoriteTools.map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => onSelectTool(tool.id)}
                  className="group flex w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-surface-elevated"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <PastelBadge
                      icon={tool.icon}
                      bg={tool.badgeBg}
                      fg={tool.badgeFg}
                      size="sm"
                    />
                    <span className="truncate text-[13px] font-semibold text-ink">
                      {tool.name}
                    </span>
                  </div>
                  <Star
                    size={12}
                    className="shrink-0 text-butter"
                    fill="currentColor"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 4. MOST USED (Top 10 ranked list) */}
      <section className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="space-y-2 lg:col-span-4">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
            Top 10
          </span>
          <h2 className="text-[36px] font-extrabold leading-[1.02] tracking-display text-ink sm:text-[42px]">
            Most used
          </h2>
          <p className="text-[13.5px] leading-relaxed text-ink-muted">
            The creator tools opened most across video, thumbnails, audio, and
            social design.
          </p>
        </div>

        <div className="card-elevated grid grid-cols-1 divide-y divide-hairline overflow-hidden border border-hairline bg-surface sm:grid-cols-2 sm:divide-y-0 lg:col-span-8">
          {mostUsedTools.map((tool, idx) => (
            <button
              key={tool.id}
              type="button"
              onClick={() => onSelectTool(tool.id)}
              className="group flex items-center gap-3.5 border-b border-hairline px-4 py-3 text-left transition-colors hover:bg-surface-elevated sm:odd:border-r"
            >
              <span className="w-6 shrink-0 font-mono text-[13px] font-semibold text-ink-subtle tabular-nums">
                {String(idx + 1).padStart(2, "0")}
              </span>
              <PastelBadge
                icon={tool.icon}
                bg={tool.badgeBg}
                fg={tool.badgeFg}
                size="md"
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px] font-bold text-ink">
                  {tool.name}
                </div>
                <div className="truncate text-[11.5px] text-ink-muted">
                  {categoryLabelMap.get(tool.category)}
                </div>
              </div>
              <ArrowRight
                size={13}
                className="shrink-0 text-ink-subtle opacity-0 transition-all group-hover:translate-x-0.5 group-hover:opacity-100"
              />
            </button>
          ))}
        </div>
      </section>

      {/* 5. BROWSE CATEGORIES DIRECTORY */}
      <section className="space-y-4">
        <div className="flex items-center gap-4">
          <h2 className="text-[22px] font-extrabold tracking-display text-ink">
            Browse {ACTIVE_TOOLS.length} tools
          </h2>
          <div className="h-px flex-1 bg-hairline" />
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {browseCategories.map(({ category, meta, count }) => (
            <button
              key={category.id}
              type="button"
              onClick={() => onSelectCategory(category.id)}
              className="card-elevated group flex flex-col justify-between border border-hairline bg-surface p-4 text-left hover:border-hairline-strong hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-butter/60"
            >
              <div className="flex items-start justify-between gap-2">
                <span
                  style={{
                    backgroundColor: meta.pastelBg,
                    color: meta.pastelFg,
                  }}
                  className="flex h-9 w-9 items-center justify-center rounded-[9px]"
                >
                  <ToolIcon name={meta.icon} size={17} />
                </span>
                <span className="font-mono text-[16px] font-bold text-ink tabular-nums">
                  {count}
                </span>
              </div>

              <div className="mt-5">
                <div className="text-[14.5px] font-bold tracking-display text-ink">
                  {category.label}
                </div>
                <p className="mt-1 line-clamp-1 text-[11.5px] text-ink-muted">
                  {meta.description}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
