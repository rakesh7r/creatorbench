"use client";

import { ArrowRight, Star } from "lucide-react";
import { getCategoryMeta } from "@/data/category-meta";
import { getToolsForCategory, TOOL_CATEGORIES } from "@/data/tools";
import type { ToolCategoryId, ToolId } from "@/types/workbench";
import { PastelBadge, ToolIcon } from "@/components/ui/ToolIcon";

interface CategoryHubViewProps {
  categoryId: ToolCategoryId;
  favoriteIds: ToolId[];
  onToggleFavorite: (id: ToolId) => void;
  onSelectTool: (id: ToolId) => void;
}

export function CategoryHubView({
  categoryId,
  favoriteIds,
  onToggleFavorite,
  onSelectTool,
}: CategoryHubViewProps) {
  const category = TOOL_CATEGORIES.find((c) => c.id === categoryId);
  const meta = getCategoryMeta(categoryId);
  const tools = getToolsForCategory(categoryId);
  const featured = tools.slice(0, 3);
  const favoriteSet = new Set(favoriteIds);

  if (!category) return null;

  return (
    <div className="mx-auto w-full max-w-[1160px] space-y-10 px-5 py-8 lg:px-9 lg:py-10">
      {/* Category-tinted hero banner */}
      <section
        style={{ backgroundColor: meta.tintBg }}
        className="card-elevated relative overflow-hidden border border-hairline px-7 py-9 sm:px-10 sm:py-11"
      >
        {/* Subtle watermark icon */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-6 top-1/2 -translate-y-1/2 opacity-[0.07] text-ink"
        >
          <ToolIcon name={meta.icon} size={220} />
        </div>

        <div className="relative z-10 space-y-4">
          <div className="flex items-center gap-2 text-[12px]">
            <span className="rounded-[5px] bg-canvas/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-ink">
              {meta.index}
            </span>
            <span className="font-medium text-ink-muted">Category</span>
          </div>

          <h1 className="text-[36px] font-extrabold leading-[1.02] tracking-display text-ink sm:text-[48px]">
            {category.label}
          </h1>

          <p className="max-w-[58ch] text-[15px] leading-relaxed text-ink-muted">
            {meta.description}
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <span className="inline-flex items-center rounded-[8px] bg-pill-bg px-3.5 py-1.5 text-[13px] font-bold text-pill-ink tabular-nums">
              {tools.length} {tools.length === 1 ? "tool" : "tools"}
            </span>
            <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-muted">
              <span className="h-2 w-2 rounded-full bg-sage" />
              <span>Everything runs locally</span>
            </span>
          </div>
        </div>
      </section>

      {/* Featured 3-column visual cards */}
      {featured.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center gap-4">
            <h2 className="text-[22px] font-extrabold tracking-display text-ink">
              Featured
            </h2>
            <div className="h-px flex-1 bg-hairline" />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {featured.map((tool) => {
              const isFav = favoriteSet.has(tool.id);
              return (
                <div
                  key={tool.id}
                  onClick={() => onSelectTool(tool.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectTool(tool.id);
                    }
                  }}
                  className="card-elevated group flex cursor-pointer flex-col overflow-hidden border border-hairline bg-surface text-left hover:border-hairline-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-butter/60"
                >
                  <div className="flex items-center justify-between px-4 py-2.5 text-[11px] text-ink-subtle">
                    <span>{category.label}</span>
                    <div className="flex items-center gap-2">
                      <span>Featured</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(tool.id);
                        }}
                        aria-label={
                          isFav ? "Remove from favorites" : "Pin to favorites"
                        }
                        className={`rounded p-0.5 transition-colors ${
                          isFav
                            ? "text-butter"
                            : "text-ink-subtle hover:text-ink"
                        }`}
                      >
                        <Star
                          size={13}
                          fill={isFav ? "currentColor" : "none"}
                        />
                      </button>
                    </div>
                  </div>

                  {/* Tinted diagonal-stripe visual canvas */}
                  <div
                    style={{ backgroundColor: meta.tintBg }}
                    className="bg-diag-stripes flex h-32 items-center justify-center border-y border-hairline px-4"
                  >
                    <span
                      style={{
                        backgroundColor: meta.pastelBg,
                        color: meta.pastelFg,
                      }}
                      className="flex h-14 w-14 -rotate-3 items-center justify-center rounded-[12px] shadow-md transition-transform duration-200 group-hover:rotate-0 group-hover:scale-105"
                    >
                      <ToolIcon name={tool.icon} size={26} />
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <PastelBadge
                          icon={tool.icon}
                          bg={tool.badgeBg}
                          fg={tool.badgeFg}
                          size="sm"
                        />
                        <h3 className="truncate text-[16px] font-bold tracking-display text-ink">
                          {tool.name}
                        </h3>
                      </div>
                      <p className="mt-2 line-clamp-2 text-[12.5px] leading-relaxed text-ink-muted">
                        {tool.shortDesc}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between pt-2 text-[11px]">
                      <div className="flex flex-wrap gap-1">
                        {tool.formats.slice(0, 3).map((fmt) => (
                          <span
                            key={fmt}
                            className="rounded-[4px] border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-ink-subtle"
                          >
                            {fmt}
                          </span>
                        ))}
                      </div>
                      <ArrowRight
                        size={14}
                        className="text-ink-subtle transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-ink"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* All tools in this category */}
      <section className="space-y-4">
        <div className="flex items-center gap-4">
          <h2 className="text-[20px] font-extrabold tracking-display text-ink">
            All {category.label} tools
          </h2>
          <div className="h-px flex-1 bg-hairline" />
          <span className="font-mono text-[12px] text-ink-subtle tabular-nums">
            {tools.length}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tools.map((tool) => {
            const isFav = favoriteSet.has(tool.id);
            return (
              <div
                key={tool.id}
                onClick={() => onSelectTool(tool.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectTool(tool.id);
                  }
                }}
                className="card-elevated group flex cursor-pointer flex-col justify-between border border-hairline bg-surface p-4 text-left hover:border-hairline-strong hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-butter/60"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <PastelBadge
                      icon={tool.icon}
                      bg={tool.badgeBg}
                      fg={tool.badgeFg}
                      size="md"
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(tool.id);
                      }}
                      aria-label={
                        isFav ? "Remove from favorites" : "Pin to favorites"
                      }
                      className={`rounded-[6px] p-1 transition-colors ${
                        isFav
                          ? "text-butter"
                          : "text-ink-subtle opacity-60 hover:opacity-100 hover:text-ink"
                      }`}
                    >
                      <Star size={14} fill={isFav ? "currentColor" : "none"} />
                    </button>
                  </div>

                  <h3 className="mt-3 text-[15px] font-bold tracking-display text-ink">
                    {tool.name}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-ink-muted">
                    {tool.shortDesc}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-hairline pt-2.5 text-[11px]">
                  <span className="truncate font-mono text-[10px] text-ink-subtle">
                    {tool.formats.slice(0, 3).join(" · ")}
                  </span>
                  <ArrowRight
                    size={13}
                    className="shrink-0 text-ink-subtle transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-ink"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
