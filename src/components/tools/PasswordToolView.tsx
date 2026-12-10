"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, RefreshCw } from "lucide-react";
import {
  generateSecurePassword,
  type PasswordOptions,
} from "@/lib/crypto-tools";

interface PasswordToolViewProps {
  onRunComplete: () => void;
}

export function PasswordToolView({ onRunComplete }: PasswordToolViewProps) {
  const [options, setOptions] = useState<PasswordOptions>({
    length: 24,
    uppercase: true,
    lowercase: true,
    numbers: true,
    symbols: true,
    excludeAmbiguous: false,
  });

  const [generated, setGenerated] = useState<{
    value: string;
    entropyBits: number;
    strengthLabel: "Weak" | "Fair" | "Strong" | "Vault";
  }>({
    value: "",
    entropyBits: 0,
    strengthLabel: "Strong",
  });

  const [copied, setCopied] = useState(false);

  const regenerate = useCallback(
    (opts: PasswordOptions, recordRun = false) => {
      const next = generateSecurePassword(opts);
      setGenerated(next);
      if (recordRun) onRunComplete();
    },
    [onRunComplete]
  );

  useEffect(() => {
    regenerate(options, false);
  }, [options, regenerate]);

  const handleCopy = async () => {
    if (!generated.value) return;
    await navigator.clipboard.writeText(generated.value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="mx-auto w-full max-w-[920px] space-y-6 px-5 py-7 lg:px-9">
      <div className="border-b border-hairline pb-5">
        <h1 className="text-[24px] font-bold tracking-display text-ink">
          Entropy Keygen
        </h1>
        <p className="mt-1 text-[13px] text-ink-muted">
          Cryptographically secure keys generated strictly in-memory using{" "}
          <code className="font-mono text-ink">crypto.getRandomValues()</code>.
        </p>
      </div>

      {/* Output display */}
      <div className="overflow-hidden rounded-[12px] border border-hairline bg-surface">
        <div className="flex items-center justify-between border-b border-hairline px-4 py-2.5 text-[11px]">
          <span className="font-mono text-ink-muted">GENERATED KEY</span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sage-border bg-sage-bg px-2.5 py-0.5 font-mono text-[10px] text-sage">
            {generated.strengthLabel} ·{" "}
            <span className="tabular-nums">{generated.entropyBits} bits</span>
          </span>
        </div>

        <div className="flex flex-col gap-4 bg-canvas p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 break-all font-mono text-[18px] font-medium tracking-tight text-ink">
            {generated.value || "Generating..."}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => regenerate(options, true)}
              className="inline-flex items-center gap-1.5 rounded-[7px] border border-hairline bg-surface px-3 py-2 text-[12px] font-medium text-ink transition-colors hover:border-hairline-strong hover:bg-surface-hover"
            >
              <RefreshCw size={13} />
              <span>Rotate</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-[7px] bg-butter px-3.5 py-2 text-[12px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover"
            >
              {copied ? <Check size={13} /> : <Copy size={13} />}
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Options */}
      <div className="rounded-[12px] border border-hairline bg-surface p-5 space-y-5">
        <div>
          <div className="mb-2 flex items-center justify-between text-[13px]">
            <span className="font-medium text-ink">Character Length</span>
            <span className="tabular-nums font-mono text-butter">
              {options.length}
            </span>
          </div>
          <input
            type="range"
            min={8}
            max={64}
            value={options.length}
            onChange={(e) =>
              setOptions({ ...options, length: Number(e.target.value) })
            }
            className="w-full accent-[#E6D28B]"
          />
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {(
            [
              { key: "uppercase", label: "Uppercase (A–Z)" },
              { key: "lowercase", label: "Lowercase (a–z)" },
              { key: "numbers", label: "Numbers (0–9)" },
              { key: "symbols", label: "Symbols (!@#$...)" },
              {
                key: "excludeAmbiguous",
                label: "Exclude ambiguous (I, l, 1, O, 0)",
              },
            ] as const
          ).map((item) => (
            <label
              key={item.key}
              className="flex cursor-pointer items-center justify-between rounded-[8px] border border-hairline bg-canvas px-3.5 py-2.5 text-[12.5px] text-ink transition-colors hover:border-hairline-strong"
            >
              <span>{item.label}</span>
              <input
                type="checkbox"
                checked={options[item.key]}
                onChange={(e) =>
                  setOptions({ ...options, [item.key]: e.target.checked })
                }
                className="h-4 w-4 accent-[#E6D28B]"
              />
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
