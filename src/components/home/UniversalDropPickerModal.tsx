"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  FileAudio,
  FileImage,
  FileJson,
  FileText,
  FileVideo,
  FolderOpen,
  Sparkles,
  X,
} from "lucide-react";
import { getToolById } from "@/data/tools";
import {
  matchUniversalDropFiles,
  type UniversalDropKind,
} from "@/lib/universal-drop";
import type { ToolDefinition, ToolId } from "@/types/workbench";
import { PastelBadge } from "@/components/ui/ToolIcon";

interface UniversalDropPickerModalProps {
  files: File[];
  onSelectTool: (tool: ToolDefinition, files: File[], kind: UniversalDropKind) => void;
  onReplaceFiles: (files: File[]) => void;
  onClose: () => void;
}

function KindIcon({ kind }: { kind: UniversalDropKind }) {
  switch (kind) {
    case "image":
      return <FileImage size={20} />;
    case "video":
      return <FileVideo size={20} />;
    case "audio":
      return <FileAudio size={20} />;
    case "json":
      return <FileJson size={20} />;
    default:
      return <FileText size={20} />;
  }
}

function ImagePreview({ file }: { file: File }) {
  const preview = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const image = preview.current;
    if (!image) return;
    const url = URL.createObjectURL(file);
    image.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={preview} alt="" className="h-12 w-12 shrink-0 rounded-[9px] border border-hairline object-cover" />;
}

function getTools(ids: ToolId[] = []) {
  return ids.map(getToolById).filter((tool): tool is ToolDefinition => Boolean(tool));
}

function DropToolButton({ tool, recommended, multiFile, onSelect }: {
  tool: ToolDefinition;
  recommended?: boolean;
  multiFile: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`group flex items-start gap-3 rounded-[11px] border p-3.5 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-butter/70 ${
        recommended
          ? "border-butter/50 bg-canvas hover:border-butter hover:bg-surface-elevated"
          : "border-hairline bg-canvas/60 hover:border-hairline-strong hover:bg-surface-elevated"
      }`}
    >
      <PastelBadge icon={tool.icon} bg={tool.badgeBg} fg={tool.badgeFg} size="md" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13.5px] font-bold text-ink">{tool.name}</span>
          <ArrowRight
            size={13}
            className="shrink-0 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
          />
        </div>
        <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-ink-muted">
          {tool.shortDesc}
        </p>
        {(recommended || multiFile) && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {recommended && (
              <span className="inline-flex items-center gap-1 rounded-[5px] bg-butter/15 px-1.5 py-0.5 text-[10px] font-semibold text-butter">
                <Sparkles size={10} />
                Recommended
              </span>
            )}
            {multiFile && (
              <span className="rounded-[5px] border border-hairline px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
                Multi-file
              </span>
            )}
          </div>
        )}
      </div>
    </button>
  );
}

export function UniversalDropPickerModal({
  files,
  onSelectTool,
  onReplaceFiles,
  onClose,
}: UniversalDropPickerModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const filterRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState("");
  const [showLegacy, setShowLegacy] = useState(false);

  const match = useMemo(() => matchUniversalDropFiles(files), [files]);
  const tools = useMemo(() => getTools(match?.toolIds), [match]);
  const legacyTools = useMemo(() => getTools(match?.legacyToolIds), [match]);
  const showFilter = tools.length > 6;
  const query = showFilter ? filter.trim().toLowerCase() : "";
  const matchesQuery = (tool: ToolDefinition) =>
    `${tool.name} ${tool.shortDesc} ${tool.id}`.toLowerCase().includes(query);
  const visibleTools = tools.filter(matchesQuery);
  const visibleLegacyTools = showLegacy ? legacyTools.filter(matchesQuery) : [];
  const firstTool = visibleTools[0] ?? visibleLegacyTools[0];

  useEffect(() => {
    (filterRef.current ?? dialogRef.current)?.focus();
  }, [files]);

  useEffect(() => {
    if (!match) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.isComposing || e.defaultPrevented) return;
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "Enter" && firstTool) {
        const target = e.target as HTMLElement | null;
        if (target?.tagName === "BUTTON") return;
        e.preventDefault();
        onSelectTool(firstTool, files, match.kind);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [files, firstTool, match, onClose, onSelectTool]);

  if (!match) return null;

  const renderTool = (tool: ToolDefinition) => (
    <DropToolButton
      key={tool.id}
      tool={tool}
      recommended={tool.id === tools[0]?.id}
      multiFile={match.fileCount > 1 && match.multiFileToolIds.includes(tool.id)}
      onSelect={() => onSelectTool(tool, files, match.kind)}
    />
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Choose a tool for your file"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="card-elevated flex max-h-[85vh] w-full max-w-[660px] flex-col overflow-hidden border border-hairline-strong bg-surface outline-none"
      >
        {/* Header: File preview + metadata */}
        <div className="flex items-start justify-between gap-4 border-b border-hairline bg-canvas/70 px-5 py-4">
          <div className="flex min-w-0 items-center gap-3.5">
            {match.kind === "image" ? (
              <ImagePreview file={files[0]} />
            ) : (
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[9px] border border-hairline bg-surface text-butter">
                <KindIcon kind={match.kind} />
              </span>
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="truncate text-[14.5px] font-bold text-ink">
                  {match.primaryName}
                </span>
                {match.fileCount > 1 && (
                  <span className="rounded-[5px] bg-butter/15 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-butter">
                    +{match.fileCount - 1} more
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11.5px] text-ink-muted">
                <span className="rounded-[4px] border border-hairline bg-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink">
                  {match.extension}
                </span>
                <span>{match.kindLabel}</span>
                <span>·</span>
                <span className="font-mono">{match.formattedSize}</span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*,audio/*,.txt,.md,.srt,.vtt,.json,application/json,.pdf,application/pdf"
              multiple
              onChange={(e) => {
                const next = Array.from(e.currentTarget.files ?? []);
                if (next.length > 0) {
                  setFilter("");
                  setShowLegacy(false);
                  onReplaceFiles(next);
                }
                e.currentTarget.value = "";
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-[8px] border border-hairline bg-surface px-2.5 py-1.5 text-[11.5px] font-medium text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink"
            >
              <FolderOpen size={12} />
              <span>Change</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close tool chooser"
              className="flex h-7 w-7 items-center justify-center rounded-[8px] text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="px-5 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <h2 className="text-[13px] font-bold text-ink">
              Choose a tool to open this {match.kindLabel.toLowerCase()}
            </h2>
            <span className="font-mono text-[11px] text-ink-subtle">
              {visibleTools.length} {visibleTools.length === 1 ? "compatible tool" : "compatible tools"}
            </span>
          </div>
          {showFilter && (
            <input
              ref={filterRef}
              type="search"
              aria-label="Filter compatible tools"
              placeholder="Filter compatible tools..."
              value={filter}
              onChange={(e) => setFilter(e.currentTarget.value)}
              className="mt-2.5 w-full rounded-[8px] border border-hairline bg-canvas px-3 py-1.5 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-butter"
            />
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-5 pt-3 pb-5">
          {visibleTools.length > 0 && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {visibleTools.map(renderTool)}
            </div>
          )}
          {!firstTool && (
            <p className="py-2 text-sm text-ink-muted" role="status">
              {!showLegacy && legacyTools.some(matchesQuery)
                ? "Matches are available under legacy tools."
                : "No compatible tools match your filter."}
            </p>
          )}
          {legacyTools.length > 0 && (
            <div className="mt-4 border-t border-hairline pt-3">
              <button
                type="button"
                aria-controls="drop-picker-legacy-tools"
                aria-expanded={showLegacy}
                onClick={() => setShowLegacy((open) => !open)}
                className="inline-flex items-center gap-1.5 rounded-sm text-xs font-medium text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-butter"
              >
                <ChevronDown size={14} className={showLegacy ? "rotate-180" : undefined} />
                {showLegacy ? "Hide" : "Show"} {legacyTools.length} legacy {legacyTools.length === 1 ? "tool" : "tools"}
              </button>
              <div id="drop-picker-legacy-tools" hidden={!showLegacy}>
                <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {visibleLegacyTools.map(renderTool)}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-hairline bg-canvas/60 px-5 py-2.5 text-[11px] text-ink-subtle">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-sage" />
            <span>Processed locally — never uploaded</span>
          </span>
          <span className="hidden items-center gap-2 sm:inline-flex">
            <span>
              <kbd className="kbd-chip rounded-[4px] px-1.5 py-0.5 text-[10px]">
                ↵
              </kbd>{" "}
              Open top pick
            </span>
            <span>
              <kbd className="kbd-chip rounded-[4px] px-1.5 py-0.5 text-[10px]">
                ESC
              </kbd>{" "}
              Cancel
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}
