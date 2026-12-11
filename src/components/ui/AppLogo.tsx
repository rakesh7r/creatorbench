interface AppLogoProps {
  /** Pixel width & height of the square logo mark. Defaults to 24. */
  size?: number;
  className?: string;
  decorative?: boolean;
}

/**
 * CreatorBench geometric brand mark: a precision studio frame ("C") paired with
 * a 4-point creator spark on the warm butter accent surface.
 */
export function AppLogo({
  size = 24,
  className = "",
  decorative = true,
}: AppLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden={decorative ? "true" : undefined}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : "CreatorBench logo"}
      className={`shrink-0 ${className}`.trim()}
    >
      <rect width="32" height="32" rx="8" fill="var(--accent-butter)" />
      <path
        d="M17.75 9.2H11.75C10.0931 9.2 8.75 10.5431 8.75 12.2V19.8C8.75 21.4569 10.0931 22.8 11.75 22.8H17.75"
        stroke="var(--accent-butter-fg)"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M20.45 11.6L21.9 14.55L24.85 16L21.9 17.45L20.45 20.4L19 17.45L16.05 16L19 14.55L20.45 11.6Z"
        fill="var(--accent-butter-fg)"
      />
    </svg>
  );
}
