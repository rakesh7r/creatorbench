export const APP_NAME =
  process.env.NEXT_PUBLIC_APP_NAME?.trim() || "CreatorBench";

export const APP_TAGLINE = "Local-First Creator Studio";

export const APP_DEFAULT_TITLE = `${APP_NAME} — ${APP_TAGLINE}`;

export const APP_DESCRIPTION =
  "Zero-upload, watermark-free browser tools for creators: screenshot beautifier, social crop & resize, image optimizer, palette contrast lab, thread splitter, and EXIF guard.";

export const APP_THEME_DARK = "#110f0e";
export const APP_THEME_LIGHT = "#f5f1ec";
export const APP_ACCENT = "#df8457";

export function getMetadataBase(): URL {
  const configured =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://localhost:3000");

  try {
    return new URL(configured);
  } catch {
    return new URL("http://localhost:3000");
  }
}

export function formatPageTitle(pageTitle: string): string {
  return `${pageTitle} — ${APP_NAME}`;
}
