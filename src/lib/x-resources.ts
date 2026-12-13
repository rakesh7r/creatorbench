import type { XResourceEntry } from "../data/x-resources";

const ALLOWED_X_HOSTS = new Set([
  "x.com",
  "www.x.com",
  "mobile.x.com",
  "twitter.com",
  "www.twitter.com",
  "mobile.twitter.com",
  "fxtwitter.com",
  "vxtwitter.com",
  "fixupx.com",
]);

const STANDARD_STATUS_RE =
  /^\/([A-Za-z0-9_]{1,15})\/status(?:es)?\/(\d+)(?:\/.*)?$/i;
const WEB_STATUS_RE = /^\/i\/web\/status(?:es)?\/(\d+)(?:\/.*)?$/i;

export type ParsedXPostResult =
  | {
      ok: true;
      statusId: string;
      handle: string | null;
      canonicalUrl: string;
    }
  | {
      ok: false;
      error: "empty" | "invalid_url" | "not_x_post";
    };

export function parseXPostUrl(rawInput: string): ParsedXPostResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: "empty" };
  }

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(withProtocol);
  } catch {
    return { ok: false, error: "invalid_url" };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, error: "invalid_url" };
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_X_HOSTS.has(host)) {
    return { ok: false, error: "not_x_post" };
  }

  const webMatch = parsed.pathname.match(WEB_STATUS_RE);
  if (webMatch) {
    const statusId = webMatch[1];
    return {
      ok: true,
      statusId,
      handle: null,
      canonicalUrl: `https://x.com/i/status/${statusId}`,
    };
  }

  const standardMatch = parsed.pathname.match(STANDARD_STATUS_RE);
  if (!standardMatch) {
    return { ok: false, error: "not_x_post" };
  }

  const rawHandle = standardMatch[1];
  const statusId = standardMatch[2];
  const handle = rawHandle.toLowerCase() === "i" ? null : rawHandle;

  return {
    ok: true,
    statusId,
    handle,
    canonicalUrl: handle
      ? `https://x.com/${handle}/status/${statusId}`
      : `https://x.com/i/status/${statusId}`,
  };
}

export type ResolveXPostResult =
  | {
      ok: true;
      statusId: string;
      canonicalUrl: string;
      resource: XResourceEntry;
    }
  | {
      ok: false;
      reason: "empty" | "invalid_url" | "not_x_post" | "wrong_handle" | "not_found";
      message: string;
      statusId?: string;
    };

export interface ResolveXPostOptions {
  expectedHandle?: string;
  resources: readonly XResourceEntry[];
}

export function resolveXPostResource(
  rawInput: string,
  options: ResolveXPostOptions
): ResolveXPostResult {
  const parsed = parseXPostUrl(rawInput);

  if (!parsed.ok) {
    switch (parsed.error) {
      case "empty":
        return {
          ok: false,
          reason: "empty",
          message: "Paste the link to the X post first.",
        };
      case "invalid_url":
        return {
          ok: false,
          reason: "invalid_url",
          message: "That doesn't look like a valid URL. Tap Share → Copy link on the post.",
        };
      case "not_x_post":
        return {
          ok: false,
          reason: "not_x_post",
          message: "Please paste a direct link to an X post (e.g. x.com/.../status/...).",
        };
    }
  }

  const normalizedExpected = options.expectedHandle
    ?.trim()
    .replace(/^@+/, "")
    .toLowerCase();

  if (
    normalizedExpected &&
    parsed.handle !== null &&
    parsed.handle.toLowerCase() !== normalizedExpected
  ) {
    return {
      ok: false,
      reason: "wrong_handle",
      message: `That post is from @${parsed.handle}. Paste a post link from @${normalizedExpected}.`,
      statusId: parsed.statusId,
    };
  }

  const match = options.resources.find(
    (entry) => entry.statusId.trim() === parsed.statusId
  );

  if (!match) {
    return {
      ok: false,
      reason: "not_found",
      message:
        "No resource is linked to that post yet. Double-check the post link or explore all free tools below.",
      statusId: parsed.statusId,
    };
  }

  return {
    ok: true,
    statusId: parsed.statusId,
    canonicalUrl: parsed.canonicalUrl,
    resource: match,
  };
}

export function isExternalHref(href: string): boolean {
  return /^https?:\/\//i.test(href.trim());
}
