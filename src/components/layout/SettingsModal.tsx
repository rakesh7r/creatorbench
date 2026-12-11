"use client";

import { X } from "lucide-react";
import { AppLogo } from "@/components/ui/AppLogo";
import { XContactLink } from "@/components/support/XContactLink";
import type { AppSettings } from "@/types/workbench";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onUpdate: (next: AppSettings) => void;
}

export function SettingsModal({
  open,
  onClose,
  settings,
  onUpdate,
}: SettingsModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-4">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Workbench Settings"
        className="relative z-10 w-full max-w-[440px] overflow-hidden rounded-[6px] border border-hairline-strong bg-surface"
      >
        <div className="flex items-center justify-between border-b border-hairline px-4 py-3">
          <div className="flex items-center gap-2.5">
            <AppLogo size={24} />
            <div>
              <h2 className="text-[14px] font-semibold tracking-display text-ink">
                Local Workbench Settings
              </h2>
              <p className="text-[11px] text-ink-muted">
                Stored only in your browser&apos;s localStorage.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-[6px] p-1 text-ink-muted hover:bg-surface-hover hover:text-ink"
          >
            <X size={15} />
          </button>
        </div>

        <div className="divide-y divide-hairline px-4">
          <label className="flex cursor-pointer items-center justify-between py-3.5">
            <div>
              <div className="text-[13px] font-medium text-ink">
                Auto-route ⌘V clipboard paste
              </div>
              <div className="text-[11px] text-ink-muted">
                Detect pasted screenshots or thread drafts on the Studio screen.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.autoDetectPaste}
              onChange={(e) =>
                onUpdate({ ...settings, autoDetectPaste: e.target.checked })
              }
              className="h-4 w-4"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between py-3.5">
            <div>
              <div className="text-[13px] font-medium text-ink">
                Strip EXIF headers on optimize
              </div>
              <div className="text-[11px] text-ink-muted">
                Canvas re-encoding removes GPS and camera tags automatically.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.stripExifByDefault}
              onChange={(e) =>
                onUpdate({
                  ...settings,
                  stripExifByDefault: e.target.checked,
                })
              }
              className="h-4 w-4"
            />
          </label>

          <div className="py-3.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[13px] font-medium text-ink">
                Default image quality
              </span>
              <span className="tabular-nums font-mono text-[12px] text-butter">
                {Math.round(settings.defaultImageQuality * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.3}
              max={1}
              step={0.05}
              value={settings.defaultImageQuality}
              onChange={(e) =>
                onUpdate({
                  ...settings,
                  defaultImageQuality: Number(e.target.value),
                })
              }
              className="w-full"
            />
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-hairline bg-canvas px-4 py-2.5 text-[11px] text-ink-muted">
          <div className="flex flex-wrap items-center gap-1.5">
            <span>Zero telemetry · Zero cookies</span>
            <span className="text-hairline-strong">·</span>
            <XContactLink variant="inline" label="Queries?" />
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-[4px] bg-butter px-3 py-1 font-medium text-butter-ink hover:bg-butter-hover"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
