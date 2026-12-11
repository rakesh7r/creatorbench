"use client";

import { useRef, useState } from "react";
import type { IconName } from "@/types/workbench";
import { ToolIcon } from "@/components/ui/ToolIcon";

interface ToolEmptyDropStageProps {
  title: string;
  subtitle: string;
  icon: IconName;
  accentTint?: string;
  accept?: string;
  multiple?: boolean;
  pasteHint?: boolean;
  ctaLabel?: string;
  onFiles: (files: File[]) => void;
}

export function ToolEmptyDropStage({
  title,
  subtitle,
  icon,
  accentTint,
  accept,
  multiple = false,
  pasteHint = true,
  ctaLabel = "Choose file",
  onFiles,
}: ToolEmptyDropStageProps) {
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) onFiles(files);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.currentTarget.files ?? []);
    if (files.length > 0) onFiles(files);
    e.currentTarget.value = "";
  };

  return (
    <div className="flex min-h-[calc(100vh-11rem)] w-full items-center justify-center p-6">
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        style={
          accentTint && !isDragging
            ? { backgroundColor: accentTint }
            : undefined
        }
        className={`card-elevated group flex w-full max-w-[560px] cursor-pointer flex-col items-center justify-center border px-8 py-14 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-butter/70 ${
          isDragging
            ? "border-butter bg-surface-elevated"
            : "border-hairline bg-surface hover:border-hairline-strong"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          onChange={handleChange}
          className="hidden"
        />

        <span className="mb-6 flex h-14 w-14 -rotate-3 items-center justify-center rounded-[12px] border border-hairline bg-canvas text-ink shadow-md transition-transform duration-200 group-hover:rotate-0 group-hover:-translate-y-0.5">
          <ToolIcon name={icon} size={24} />
        </span>

        <h2 className="text-[26px] font-extrabold leading-tight tracking-display text-ink">
          {title}
        </h2>
        <p className="mt-2 max-w-[40ch] text-[13.5px] leading-relaxed text-ink-muted">
          {subtitle}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <span className="inline-flex items-center rounded-[10px] bg-pill-bg px-5 py-2.5 text-[13.5px] font-semibold text-pill-ink transition-opacity group-hover:opacity-90">
            {ctaLabel}
          </span>
          {pasteHint && (
            <span className="inline-flex items-center gap-1.5 text-[12.5px] text-ink-muted">
              <span>or paste</span>
              <kbd className="kbd-chip rounded-[5px] px-1.5 py-0.5 text-[11px]">
                ⌘V
              </kbd>
            </span>
          )}
        </div>

        <div className="mt-5 inline-flex items-center gap-1.5 text-[12px] text-ink-muted">
          <span className="h-1.5 w-1.5 rounded-full bg-sage" />
          <span>Your files stay on this device</span>
        </div>
      </div>
    </div>
  );
}
