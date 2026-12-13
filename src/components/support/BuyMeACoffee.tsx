"use client";

import { Coffee } from "lucide-react";

const DEFAULT_SLUG = "rakesh7r";

export const BUY_ME_A_COFFEE_SLUG =
  process.env.NEXT_PUBLIC_BUYMEACOFFEE_SLUG?.trim() || DEFAULT_SLUG;

export const BUY_ME_A_COFFEE_URL =
  process.env.NEXT_PUBLIC_BUYMEACOFFEE_URL?.trim() ||
  `https://buymeacoffee.com/${BUY_ME_A_COFFEE_SLUG}`;

// Keep third-party scripts out of the workbench, including during client navigation.
export function BuyMeACoffeeWidget() {
  return (
    <a
      href={BUY_ME_A_COFFEE_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Buy me a coffee"
      title="Buy me a coffee"
      className="fixed right-4 bottom-4 z-30 grid size-11 place-items-center rounded-full bg-[#df8457] text-[#29180a] shadow-lg transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter sm:size-14"
    >
      <Coffee aria-hidden size={24} />
    </a>
  );
}

interface BuyMeACoffeeButtonProps {
  variant?: "sidebar" | "topbar";
  className?: string;
}

export function BuyMeACoffeeButton({
  variant = "sidebar",
  className = "",
}: BuyMeACoffeeButtonProps) {
  if (variant === "topbar") {
    return (
      <a
        href={BUY_ME_A_COFFEE_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Buy me a coffee"
        title="Buy me a coffee"
        className={`group inline-flex h-7 items-center gap-1.5 rounded-[4px] border border-hairline bg-surface px-2 text-[11px] font-medium text-ink-muted transition-all duration-150 hover:border-butter/50 hover:bg-surface-hover hover:text-ink active:scale-[0.98] ${className}`}
      >
        <Coffee
          size={13}
          strokeWidth={1.9}
          className="text-butter transition-transform duration-150 group-hover:-rotate-6"
        />
        <span className="hidden md:inline">Support</span>
      </a>
    );
  }

  return (
    <a
      href={BUY_ME_A_COFFEE_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={`group flex w-full items-center justify-center gap-1.5 rounded-[5px] border border-hairline bg-surface px-3 py-1.5 text-[12px] font-medium text-ink-muted transition-all duration-150 hover:border-butter/50 hover:bg-surface-hover hover:text-ink active:scale-[0.99] ${className}`}
    >
      <Coffee
        size={13}
        strokeWidth={2}
        className="text-butter transition-transform duration-150 group-hover:-rotate-6"
      />
      <span>Buy me a coffee</span>
    </a>
  );
}
