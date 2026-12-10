"use client";

import { useMemo, useRef, useState } from "react";
import { ArrowRight, ClipboardPaste, ShieldCheck, Upload } from "lucide-react";
import type { LocaleStrings } from "@/data/locales";
import { TOOLS } from "@/data/tools";
import type { ToolId } from "@/types/workbench";
import { PastelBadge } from "@/components/ui/ToolIcon";
import { ToolTeaserShowcase } from "@/components/home/ToolTeaserShowcase";

interface HomeWorkspaceProps {
  strings: LocaleStrings;
  onSelectTool: (id: ToolId) => void;
  onOpenCommand: () => void;
  onDropFiles: (files: File[]) => void;
  onTryCreatorSample: (kind: "thread" | "palette") => void;
}

const FORMAT_TAGS = ["PNG", "JPG", "WEBP", "PDF", "MP4", "MP3", "16:9", "9:16"];
const MAX_BENTO_TOOLS = 6;

export function HomeWorkspace({
  strings,
  onSelectTool,
  onOpenCommand,
  onDropFiles,
  onTryCreatorSample,
}: HomeWorkspaceProps) {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const featuredTools = useMemo(
    () => TOOLS.filter((t) => t.featured).slice(0, MAX_BENTO_TOOLS),
    [],
  );
  const featuredToolIds = useMemo(
    () => featuredTools.map((t) => t.id),
    [featuredTools],
  );

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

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
    <div className="mx-auto w-full max-w-[1260px] px-5 py-8 lg:px-9 lg:py-11">
      <div className="grid grid-cols-1 items-start gap-8 xl:grid-cols-12 xl:gap-10">
        {/* LEFT COLUMN (~60% -> 7 of 12 cols) */}
        <section className="xl:col-span-7 space-y-7">
          {/* Status Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-sage-border bg-sage-bg px-2.5 py-0.5 text-[11px] font-medium text-sage">
              <span className="h-1.5 w-1.5 rounded-full bg-sage" />
              {strings.heroPillOne}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-hairline bg-surface px-2.5 py-0.5 text-[11px] font-medium text-ink-muted">
              <ShieldCheck size={12} className="text-ink-subtle" />
              {strings.heroPillTwo}
            </span>
          </div>

          {/* Display Headline with Terracotta Copper Highlighted Keyword Block */}
          <div className="space-y-4">
            <h1 className="text-[34px] font-bold leading-[1.08] tracking-display text-ink sm:text-[42px]">
              {strings.heroTitleStart}
              <span className="inline-block rounded-[4px] bg-butter px-2 py-0.5 text-butter-ink">
                {strings.heroTitleHighlight}
              </span>
              {strings.heroTitleEnd}
            </h1>
            <p className="max-w-[54ch] text-[15px] leading-[1.6] text-ink-muted">
              {strings.heroSubtitle}
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onSelectTool("beautifier")}
              className="group inline-flex items-center gap-2 rounded-[5px] bg-butter px-4 py-2.5 text-[13px] font-semibold text-butter-ink transition-all duration-150 hover:bg-butter-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-butter/70 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas active:scale-[0.99]"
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
              className="inline-flex items-center gap-2 rounded-[5px] border border-hairline bg-surface px-4 py-2.5 text-[13px] font-medium text-ink transition-all duration-150 hover:border-hairline-strong hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-butter/60 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas active:scale-[0.99]"
            >
              <span>{strings.ctaSecondary}</span>
              <kbd className="kbd-chip rounded-[3px] px-1.5 py-0.5 text-[10px]">
                ⌘K
              </kbd>
            </button>
          </div>

          {/* Interactive Drop & Paste Workbench Card with Dot-Grid */}
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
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
            className={`group cursor-pointer rounded-[6px] border bg-dot-grid transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-butter/60 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas ${
              isDragging
                ? "border-butter bg-surface-elevated"
                : "border-hairline bg-surface hover:border-butter/60 hover:bg-surface-elevated"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*,audio/*,.txt,.md,.srt,.vtt,.pdf,application/pdf"
              multiple
              onChange={handleFileChange}
              className="hidden"
            />

            <div className="p-5 sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[5px] border border-hairline bg-canvas text-butter transition-all duration-150 group-hover:-translate-y-0.5 group-hover:border-butter/50">
                    <Upload size={17} strokeWidth={1.8} />
                  </span>
                  <div className="space-y-1">
                    <div className="text-[14px] font-semibold tracking-display text-ink">
                      {strings.dropzoneTitle}
                    </div>
                    <p className="text-[12px] text-ink-muted">
                      {strings.dropzoneHint}
                    </p>
                  </div>
                </div>

                <div className="hidden shrink-0 items-center gap-1.5 sm:flex">
                  <kbd className="kbd-chip inline-flex items-center gap-1 rounded px-2 py-1 text-[11px]">
                    <ClipboardPaste size={11} />
                    <span>⌘V</span>
                  </kbd>
                </div>
              </div>

              {/* Compact format tags + quick sample triggers */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  {FORMAT_TAGS.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-[3px] border border-hairline bg-canvas px-2 py-0.5 font-mono text-[10px] font-medium text-ink-muted"
                    >
                      {tag}
                    </span>
                  ))}
                </div>

                <div
                  className="flex items-center gap-2 text-[11px]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="text-ink-subtle">Quick try:</span>
                  <button
                    type="button"
                    onClick={() => onTryCreatorSample("thread")}
                    className="rounded border border-hairline bg-canvas px-2 py-0.5 font-mono text-[10px] text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-butter/60"
                  >
                    Thread Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => onTryCreatorSample("palette")}
                    className="rounded border border-hairline bg-canvas px-2 py-0.5 font-mono text-[10px] text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-butter/60"
                  >
                    Contrast Lab
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN (~40% -> 5 of 12 cols) — Hairline-Bordered 2-Col Bento Grid */}
        <section className="xl:col-span-5">
          <div className="mb-3 flex items-baseline justify-between px-0.5">
            <h2 className="text-[13px] font-semibold tracking-display text-ink">
              {strings.bentoTitle}
            </h2>
            <span className="tabular-nums font-mono text-[11px] text-ink-subtle">
              {strings.bentoSubtitle}
            </span>
          </div>

          {/* Single rounded container divided by crisp 1px inner borders (3x2 flagship grid) */}
          <div className="overflow-hidden rounded-[6px] border border-hairline bg-hairline">
            <div className="grid grid-cols-1 gap-px sm:grid-cols-2">
              {featuredTools.map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => onSelectTool(tool.id)}
                  className="group flex flex-col justify-between bg-surface p-4 text-left transition-colors duration-150 hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-butter/60"
                >
                  <div>
                    <div className="mb-3 flex items-center justify-between">
                      <span className="inline-flex transition-transform duration-150 group-hover:scale-[1.05]">
                        <PastelBadge
                          icon={tool.icon}
                          bg={tool.badgeBg}
                          fg={tool.badgeFg}
                          size="md"
                        />
                      </span>
                      <ArrowRight
                        size={14}
                        className="text-ink-subtle transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-ink"
                      />
                    </div>
                    <h3 className="text-[13.5px] font-semibold leading-snug tracking-display text-ink">
                      {tool.name}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-[12px] leading-[1.45] text-ink-muted">
                      {tool.shortDesc}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between pt-2">
                    <div className="flex items-center gap-1">
                      {tool.formats.slice(0, 2).map((fmt) => (
                        <span
                          key={fmt}
                          className="rounded border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[9.5px] text-ink-subtle transition-colors group-hover:border-hairline-strong group-hover:text-ink-muted"
                        >
                          {fmt}
                        </span>
                      ))}
                    </div>
                    {tool.shortcut && (
                      <kbd className="kbd-chip rounded px-1.5 py-0.5 text-[10px]">
                        ⌘{tool.shortcut}
                      </kbd>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Minimal privacy assurance bar below Bento */}
          <div className="mt-3 flex items-center justify-between rounded-[6px] border border-hairline bg-surface px-3.5 py-2.5 text-[11px] text-ink-muted">
            <span>Network requests during processing</span>
            <span className="tabular-nums font-mono font-medium text-sage">
              0 bytes sent
            </span>
          </div>
        </section>
      </div>

      {/* Below-the-fold Studio Showcase */}
      <ToolTeaserShowcase
        excludedIds={featuredToolIds}
        onSelectTool={onSelectTool}
        onOpenCommand={onOpenCommand}
      />
    </div>
  );
}
