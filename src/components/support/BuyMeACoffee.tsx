"use client";

import Script from "next/script";
import { Coffee } from "lucide-react";
import { APP_NAME } from "@/lib/brand";

const DEFAULT_SLUG = "rakesh7r";

export const BUY_ME_A_COFFEE_SLUG =
  process.env.NEXT_PUBLIC_BUYMEACOFFEE_SLUG?.trim() || DEFAULT_SLUG;

export const BUY_ME_A_COFFEE_URL =
  process.env.NEXT_PUBLIC_BUYMEACOFFEE_URL?.trim() ||
  `https://buymeacoffee.com/${BUY_ME_A_COFFEE_SLUG}`;

const BMC_WIDGET_SCRIPT_URL =
  "https://cdnjs.buymeacoffee.com/1.0.0/widget.prod.min.js";

/**
 * Loads the official Buy Me a Coffee floating widget so visitors can open the
 * inline support modal directly inside CreatorBench without leaving the tab.
 */
export function BuyMeACoffeeWidget() {
  const handleScriptLoad = () => {
    // widget.prod.min.js initializes on DOMContentLoaded, which has already
    // fired when loaded via lazyOnload in a hydrated Next.js app.
    if (typeof window !== "undefined" && !document.getElementById("bmc-wbtn")) {
      // Keep the support button, but leave room to use video controls on phones.
      if (window.matchMedia("(max-width: 640px)").matches) {
        document.getElementById("bmc-widget-script")?.removeAttribute("data-message");
      }
      window.dispatchEvent(new Event("DOMContentLoaded"));
    }
  };

  return (
    <Script
      id="bmc-widget-script"
      src={BMC_WIDGET_SCRIPT_URL}
      strategy="lazyOnload"
      data-name="BMC-Widget"
      data-cfasync="false"
      data-id={BUY_ME_A_COFFEE_SLUG}
      data-description={`Support ${APP_NAME} on Buy me a coffee!`}
      data-message="Enjoying these free local-first creator tools? Buy me a coffee!"
      data-color="#df8457"
      data-position="Right"
      data-x_margin="18"
      data-y_margin="18"
      onLoad={handleScriptLoad}
    />
  );
}

interface BuyMeACoffeeButtonProps {
  variant?: "sidebar" | "topbar";
  className?: string;
}

/**
 * Native, theme-aware Buy Me a Coffee link button that remains accessible even
 * when third-party widget scripts are blocked.
 */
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
