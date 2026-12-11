"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  ArrowRight,
  FileAudio,
  FileImage,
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
import type { ToolDefinition } from "@/types/workbench";
import { PastelBadge } from "@/components/ui/ToolIcon";

interface UniversalDropPickerModalProps {
  files: File[] | null;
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
    default:
      return <FileText size={20} />;
  }
}

export function UniversalDropPickerModal({
  files,
  onSelectTool,
  onReplaceFiles,
  onClose,
}: UniversalDropPickerModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const match = useMemo(
    () => (files && files.length > 0 ? matchUniversalDropFiles(files) : null),
    [files]
  );

  const tools = useMemo(
    () =>
      match
        ? match.toolIds
            .map((id) => getToolById(id))
            .filter((t): t is ToolDefinition => Boolean(t))
        : [],
    [match]
  );

  const imagePreviewUrl = useMemo(() => {
    if (!files || !match || match.kind !== "image") return null;
    return URL.createObjectURL(files[0]);
  }, [files, match]);

  useEffect(() => {
    if (!imagePreviewUrl) return;
    return () => URL.revokeObjectURL(imagePreviewUrl);
  }, [imagePreviewUrl]);

  useEffect(() => {
    if (!files || !match) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "Enter" && tools[0]) {
        const target = e.target as HTMLElement | null;
        if (target?.tagName === "BUTTON") return;
        e.preventDefault();
        onSelectTool(tools[0], files, match.kind);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [files, match, tools, onClose, onSelectTool]);

  if (!files || !match) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Choose a tool for your file"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="card-elevated flex max-h-[85vh] w-full max-w-[660px] flex-col overflow-hidden border border-hairline-strong bg-surface"
      >
        {/* Header: File preview + metadata */}
        <div className="flex items-start justify-between gap-4 border-b border-hairline bg-canvas/70 px-5 py-4">
          <div className="flex min-w-0 items-center gap-3.5">
            {imagePreviewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={imagePreviewUrl}
                alt={match.primaryName}
                className="h-12 w-12 shrink-0 rounded-[9px] border border-hairline object-cover"
              />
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
              accept="image/*,video/*,audio/*,.txt,.md,.srt,.vtt,.pdf,application/pdf"
              multiple
              onChange={(e) => {
                const next = Array.from(e.currentTarget.files ?? []);
                if (next.length > 0) onReplaceFiles(next);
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

        {/* Body: Compatible tool grid */}
        <div className="flex-1 overflow-y-auto p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[13px] font-bold text-ink">
              Choose a tool to open this {match.kindLabel.toLowerCase()}
            </h2>
            <span className="font-mono text-[11px] text-ink-subtle">
              {tools.length}{" "}
              {tools.length === 1 ? "compatible tool" : "compatible tools"}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {tools.map((tool, index) => {
              const isRecommended = index === 0;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => onSelectTool(tool, files, match.kind)}
                  className={`group flex items-start gap-3 rounded-[11px] border p-3.5 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-butter/70 ${
                    isRecommended
                      ? "border-butter/50 bg-canvas hover:border-butter hover:bg-surface-elevated"
                      : "border-hairline bg-canvas/60 hover:border-hairline-strong hover:bg-surface-elevated"
                  }`}
                >
                  <PastelBadge
                    icon={tool.icon}
                    bg={tool.badgeBg}
                    fg={tool.badgeFg}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13.5px] font-bold text-ink">
                        {tool.name}
                      </span>
                      <ArrowRight
                        size={13}
                        className="shrink-0 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
                      />
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-ink-muted">
                      {tool.shortDesc}
                    </p>
                    {isRecommended && (
                      <span className="mt-2 inline-flex items-center gap-1 rounded-[5px] bg-butter/15 px-1.5 py-0.5 text-[10px] font-semibold text-butter">
                        <Sparkles size={10} />
                        Recommended
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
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
