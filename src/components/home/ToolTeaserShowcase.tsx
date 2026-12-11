"use client";

import { useMemo, useState } from "react";
import { ArrowRight, ChevronDown, ChevronUp, Search, Sparkles } from "lucide-react";
import {
  ACTIVE_TOOLS,
  getToolsForCategory,
  TOOL_CATEGORIES,
} from "@/data/tools";
import type { ToolCategoryId, ToolDefinition, ToolId } from "@/types/workbench";
import { PastelBadge } from "@/components/ui/ToolIcon";

export interface ToolTeaserShowcaseProps {
  excludedIds: ToolId[];
  onSelectTool: (id: ToolId) => void;
  onOpenCommand: () => void;
}

type ShowcaseTab = "spotlight" | ToolCategoryId;

const SPOTLIGHT_PREFERRED_IDS: ToolId[] = [
  "screen-studio",
  "video-trimmer",
  "yt-shorts-extractor",
  "audio-master",
  "silence-trimmer",
  "carousel-studio",
  "annotator-studio",
  "code-snapshot",
];

const SPOTLIGHT_LIMIT = 8;
const CATEGORY_PREVIEW_LIMIT = 6;

function buildSpotlightTools(
  allTools: ToolDefinition[],
  excludedIds: ToolId[],
): ToolDefinition[] {
  const excludedSet = new Set<ToolId>(excludedIds);
  const byId = new Map<ToolId, ToolDefinition>(
    allTools.map((tool) => [tool.id, tool]),
  );

  const picked: ToolDefinition[] = [];
  const pickedSet = new Set<ToolId>();

  for (const id of SPOTLIGHT_PREFERRED_IDS) {
    if (excludedSet.has(id) || pickedSet.has(id)) continue;
    const tool = byId.get(id);
    if (tool) {
      picked.push(tool);
      pickedSet.add(tool.id);
    }
    if (picked.length >= SPOTLIGHT_LIMIT) return picked;
  }

  for (const tool of allTools) {
    if (excludedSet.has(tool.id) || pickedSet.has(tool.id)) continue;
    picked.push(tool);
    pickedSet.add(tool.id);
    if (picked.length >= SPOTLIGHT_LIMIT) break;
  }

  return picked;
}

interface ToolTeaserCardProps {
  tool: ToolDefinition;
  categoryLabel?: string;
  onSelectTool: (id: ToolId) => void;
}

function ToolTeaserCard({
  tool,
  categoryLabel,
  onSelectTool,
}: ToolTeaserCardProps) {
  return (
    <button
      type="button"
      onClick={() => onSelectTool(tool.id)}
      className="group flex h-full flex-col justify-between rounded-[6px] border border-hairline bg-surface p-4 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-hairline-strong hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-butter/60 focus-visible:ring-offset-1 focus-visible:ring-offset-canvas active:translate-y-0"
    >
      <div>
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex transition-transform duration-150 group-hover:scale-[1.05]">
              <PastelBadge
                icon={tool.icon}
                bg={tool.badgeBg}
                fg={tool.badgeFg}
                size="md"
              />
            </span>
            {categoryLabel && (
              <span className="rounded-[3px] border border-hairline bg-canvas px-1.5 py-0.5 text-[10px] font-medium text-ink-subtle">
                {categoryLabel}
              </span>
            )}
          </div>
          <ArrowRight
            size={14}
            className="shrink-0 text-ink-subtle transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-ink"
          />
        </div>

        <h3 className="text-[13.5px] font-semibold leading-snug tracking-display text-ink">
          {tool.name}
        </h3>
        <p className="mt-1.5 line-clamp-2 text-[12px] leading-[1.5] text-ink-muted">
          {tool.shortDesc}
        </p>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-hairline/70 pt-3">
        <div className="flex flex-wrap items-center gap-1">
          {tool.formats.slice(0, 3).map((fmt) => (
            <span
              key={fmt}
              className="rounded-[3px] border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[9.5px] text-ink-subtle transition-colors group-hover:border-hairline-strong group-hover:text-ink-muted"
            >
              {fmt}
            </span>
          ))}
        </div>

        {tool.shortcut ? (
          <kbd className="kbd-chip shrink-0 rounded px-1.5 py-0.5 text-[10px]">
            ⌘{tool.shortcut}
          </kbd>
        ) : (
          <span className="shrink-0 text-[10.5px] font-medium text-ink-subtle opacity-0 transition-opacity duration-150 group-hover:opacity-100">
            Open
          </span>
        )}
      </div>
    </button>
  );
}

export function ToolTeaserShowcase({
  excludedIds,
  onSelectTool,
  onOpenCommand,
}: ToolTeaserShowcaseProps) {
  const [activeTab, setActiveTab] = useState<ShowcaseTab>("spotlight");
  const [expanded, setExpanded] = useState(false);

  const categoryLabelById = useMemo(
    () =>
      new Map<ToolCategoryId, string>(
        TOOL_CATEGORIES.map((cat) => [cat.id, cat.label]),
      ),
    [],
  );

  const spotlightTools = useMemo(
    () => buildSpotlightTools(ACTIVE_TOOLS, excludedIds),
    [excludedIds],
  );

  const toolsByCategory = useMemo(() => {
    const map = new Map<ToolCategoryId, ToolDefinition[]>();
    for (const cat of TOOL_CATEGORIES) {
      map.set(cat.id, getToolsForCategory(cat.id));
    }
    return map;
  }, []);

  const activeCategoryTools =
    activeTab === "spotlight"
      ? spotlightTools
      : (toolsByCategory.get(activeTab) ?? []);

  const isSpotlight = activeTab === "spotlight";
  const hasMoreInCategory =
    !isSpotlight && activeCategoryTools.length > CATEGORY_PREVIEW_LIMIT;
  const visibleTools =
    hasMoreInCategory && !expanded
      ? activeCategoryTools.slice(0, CATEGORY_PREVIEW_LIMIT)
      : activeCategoryTools;
  const hiddenCount = activeCategoryTools.length - visibleTools.length;

  const handleSelectTab = (tab: ShowcaseTab) => {
    setActiveTab(tab);
    setExpanded(false);
  };

  return (
    <section
      aria-labelledby="studio-showcase-heading"
      className="mt-12 border-t border-hairline pt-10 lg:mt-16 lg:pt-12"
    >
      {/* Section Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
            <Sparkles size={12} className="text-butter" />
            <span>Studio Showcase</span>
            <span className="text-hairline-strong">·</span>
            <span className="tabular-nums font-mono">{ACTIVE_TOOLS.length} local tools</span>
          </div>
          <h2
            id="studio-showcase-heading"
            className="text-[20px] font-bold tracking-display text-ink sm:text-[22px]"
          >
            Built for every step of your creator workflow
          </h2>
          <p className="max-w-[60ch] text-[13px] leading-[1.55] text-ink-muted">
            Jump straight into a specialized studio utility — from code cards and
            device mockups to podcast mastering and caption burning.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenCommand}
          className="inline-flex shrink-0 items-center gap-2 self-start rounded-[5px] border border-hairline bg-surface px-3 py-2 text-[12px] font-medium text-ink transition-colors hover:border-hairline-strong hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-butter/60 sm:self-auto"
        >
          <Search size={13} className="text-ink-subtle" />
          <span>Search all {ACTIVE_TOOLS.length}</span>
          <kbd className="kbd-chip rounded-[3px] px-1.5 py-0.5 text-[10px]">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Category Filter Pills */}
      <div
        role="tablist"
        aria-label="Filter studio tools by category"
        className="mt-6 flex flex-wrap items-center gap-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={isSpotlight}
          onClick={() => handleSelectTab("spotlight")}
          className={`inline-flex items-center gap-2 rounded-[5px] border px-3 py-1.5 text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-butter/60 ${
            isSpotlight
              ? "border-transparent bg-pill-bg text-pill-ink"
              : "border-hairline bg-surface text-ink-muted hover:border-hairline-strong hover:bg-surface-elevated hover:text-ink"
          }`}
        >
          <span>Spotlight</span>
          <span
            className={`tabular-nums rounded-[3px] px-1.5 py-0.5 font-mono text-[10px] ${
              isSpotlight
                ? "bg-pill-ink/15 text-pill-ink"
                : "bg-canvas text-ink-subtle"
            }`}
          >
            {spotlightTools.length}
          </span>
        </button>

        {TOOL_CATEGORIES.map((category) => {
          const isActive = activeTab === category.id;
          const isDeprecated = category.id === "deprecated";
          const count = toolsByCategory.get(category.id)?.length ?? 0;

          return (
            <button
              key={category.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => handleSelectTab(category.id)}
              className={`inline-flex items-center gap-2 rounded-[5px] border px-3 py-1.5 text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-butter/60 ${
                isActive
                  ? "border-transparent bg-pill-bg text-pill-ink"
                  : isDeprecated
                    ? "border-hairline/70 bg-canvas text-ink-subtle opacity-75 hover:border-hairline-strong hover:text-ink-muted hover:opacity-100"
                    : "border-hairline bg-surface text-ink-muted hover:border-hairline-strong hover:bg-surface-elevated hover:text-ink"
              }`}
            >
              <span>{category.label}</span>
              <span
                className={`tabular-nums rounded-[3px] px-1.5 py-0.5 font-mono text-[10px] ${
                  isActive
                    ? "bg-pill-ink/15 text-pill-ink"
                    : "bg-canvas text-ink-subtle"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Tool Cards Grid */}
      <div
        role="tabpanel"
        className={`mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 ${
          isSpotlight ? "lg:grid-cols-4" : "lg:grid-cols-3"
        }`}
      >
        {visibleTools.map((tool) => (
          <ToolTeaserCard
            key={tool.id}
            tool={tool}
            categoryLabel={
              isSpotlight || activeTab === "top"
                ? categoryLabelById.get(tool.category)
                : undefined
            }
            onSelectTool={onSelectTool}
          />
        ))}
      </div>

      {/* Expand / Collapse toggle for larger categories */}
      {hasMoreInCategory && (
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-[5px] border border-hairline bg-surface px-3.5 py-1.5 text-[12px] font-medium text-ink-muted transition-colors hover:border-hairline-strong hover:bg-surface-elevated hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-butter/60"
          >
            {expanded ? (
              <>
                <span>Show fewer</span>
                <ChevronUp size={13} />
              </>
            ) : (
              <>
                <span>
                  Show {hiddenCount} more in{" "}
                  {categoryLabelById.get(activeTab as ToolCategoryId)}
                </span>
                <ChevronDown size={13} />
              </>
            )}
          </button>
        </div>
      )}

      {/* Showcase Footer CTA */}
      <div className="mt-6 flex flex-col items-start justify-between gap-3 rounded-[6px] border border-hairline bg-surface px-4 py-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2.5 text-[12px] text-ink-muted">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-sage" />
          <span>
            Looking for a specific utility? Jump to any of the{" "}
            <strong className="tabular-nums font-semibold text-ink">
              {ACTIVE_TOOLS.length} local tools
            </strong>{" "}
            instantly from the command palette.
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenCommand}
          className="group inline-flex shrink-0 items-center gap-2 rounded-[5px] border border-hairline bg-canvas px-3 py-1.5 text-[12px] font-medium text-ink transition-colors hover:border-hairline-strong hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-butter/60"
        >
          <span>Open Command Palette</span>
          <kbd className="kbd-chip rounded-[3px] px-1.5 py-0.5 text-[10px]">
            ⌘K
          </kbd>
          <ArrowRight
            size={13}
            className="text-ink-subtle transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-ink"
          />
        </button>
      </div>
    </section>
  );
}
