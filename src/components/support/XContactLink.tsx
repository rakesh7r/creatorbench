"use client";

import { X_HANDLE, X_PROFILE_URL } from "@/lib/contact";

export { X_HANDLE, X_PROFILE_URL };

function XLogoIcon({ size = 12, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

interface XContactLinkProps {
  variant?: "sidebar" | "topbar" | "inline";
  label?: string;
  className?: string;
}

/**
 * External link back to the maintainer's X profile for user queries or complaints.
 */
export function XContactLink({
  variant = "sidebar",
  label,
  className = "",
}: XContactLinkProps) {
  const tooltip = `Queries or complaints? Reach out on X (@${X_HANDLE})`;

  if (variant === "topbar") {
    return (
      <a
        href={X_PROFILE_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={tooltip}
        title={tooltip}
        className={`group inline-flex h-7 items-center gap-1.5 rounded-[4px] border border-hairline bg-surface px-2 text-[11px] font-medium text-ink-muted transition-all duration-150 hover:border-hairline-strong hover:bg-surface-hover hover:text-ink active:scale-[0.98] ${className}`}
      >
        <XLogoIcon
          size={11}
          className="shrink-0 text-ink-subtle transition-colors duration-150 group-hover:text-ink"
        />
        <span className="hidden lg:inline">@{X_HANDLE}</span>
      </a>
    );
  }

  if (variant === "inline") {
    return (
      <a
        href={X_PROFILE_URL}
        target="_blank"
        rel="noopener noreferrer"
        title={tooltip}
        className={`group inline-flex items-center gap-1 text-ink-muted transition-colors hover:text-ink ${className}`}
      >
        {label && <span>{label}</span>}
        <span className="inline-flex items-center gap-1 font-medium text-ink-muted underline decoration-hairline-strong underline-offset-2 transition-colors group-hover:text-ink group-hover:decoration-ink">
          <XLogoIcon size={10} className="shrink-0" />
          <span>@{X_HANDLE}</span>
        </span>
      </a>
    );
  }

  return (
    <a
      href={X_PROFILE_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={tooltip}
      title={tooltip}
      className={`group flex w-full items-center justify-center gap-1.5 rounded-[5px] border border-hairline bg-surface px-3 py-1.5 text-[11.5px] font-medium text-ink-muted transition-all duration-150 hover:border-hairline-strong hover:bg-surface-hover hover:text-ink active:scale-[0.99] ${className}`}
    >
      <XLogoIcon
        size={11}
        className="shrink-0 text-ink-subtle transition-transform duration-150 group-hover:scale-105 group-hover:text-ink"
      />
      <span className="truncate">
        {label ?? `Queries or complaints? @${X_HANDLE}`}
      </span>
    </a>
  );
}
