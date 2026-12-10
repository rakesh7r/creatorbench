import type { ToolId } from "@/types/workbench";

export interface JsonFormatResult {
  ok: boolean;
  output: string;
  error?: string;
  keyCount?: number;
  byteSize?: number;
}

export function formatJsonString(
  raw: string,
  indent: number | "minify" = 2
): JsonFormatResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, output: "", keyCount: 0, byteSize: 0 };
  }

  try {
    const parsed: unknown = JSON.parse(trimmed);
    const output =
      indent === "minify"
        ? JSON.stringify(parsed)
        : JSON.stringify(parsed, null, indent);
    const keyCount = countJsonKeys(parsed);
    const byteSize = new Blob([output]).size;
    return { ok: true, output, keyCount, byteSize };
  } catch (err) {
    return {
      ok: false,
      output: "",
      error: err instanceof Error ? err.message : "Invalid JSON syntax",
    };
  }
}

function countJsonKeys(node: unknown): number {
  if (Array.isArray(node)) {
    return node.reduce((sum, item) => sum + countJsonKeys(item), 0);
  }
  if (node && typeof node === "object") {
    const entries = Object.values(node as Record<string, unknown>);
    return (
      entries.length +
      entries.reduce<number>((sum, item) => sum + countJsonKeys(item), 0)
    );
  }
  return 0;
}

export interface DecodedJwt {
  ok: boolean;
  header?: Record<string, unknown>;
  payload?: Record<string, unknown>;
  signature?: string;
  isExpired?: boolean;
  expiresAt?: string;
  error?: string;
}

function decodeBase64Url(segment: string): string {
  const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + "=".repeat(padLen);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function decodeJwtLocally(token: string): DecodedJwt {
  const clean = token.trim().replace(/^Bearer\s+/i, "");
  if (!clean) {
    return { ok: false, error: "Paste a JWT token to inspect." };
  }

  const parts = clean.split(".");
  if (parts.length !== 3) {
    return {
      ok: false,
      error: "A valid JWT must contain 3 dot-separated segments.",
    };
  }

  try {
    const header = JSON.parse(decodeBase64Url(parts[0])) as Record<
      string,
      unknown
    >;
    const payload = JSON.parse(decodeBase64Url(parts[1])) as Record<
      string,
      unknown
    >;

    let isExpired: boolean | undefined;
    let expiresAt: string | undefined;
    if (typeof payload.exp === "number") {
      const expDate = new Date(payload.exp * 1000);
      expiresAt = expDate.toLocaleString();
      isExpired = Date.now() > payload.exp * 1000;
    }

    return {
      ok: true,
      header,
      payload,
      signature: parts[2],
      isExpired,
      expiresAt,
    };
  } catch {
    return {
      ok: false,
      error: "Unable to decode Base64URL header or payload JSON.",
    };
  }
}

export interface DiffLine {
  type: "same" | "added" | "removed";
  leftNum?: number;
  rightNum?: number;
  content: string;
}

export function computeLineDiff(leftText: string, rightText: string): DiffLine[] {
  const a = leftText.split("\n");
  const b = rightText.split("\n");
  const m = a.length;
  const n = b.length;

  // Classic LCS DP for clean line diffs
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0)
  );

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;

  while (i < m && j < n) {
    if (a[i] === b[j]) {
      lines.push({
        type: "same",
        leftNum: i + 1,
        rightNum: j + 1,
        content: a[i],
      });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({ type: "removed", leftNum: i + 1, content: a[i] });
      i++;
    } else {
      lines.push({ type: "added", rightNum: j + 1, content: b[j] });
      j++;
    }
  }

  while (i < m) {
    lines.push({ type: "removed", leftNum: i + 1, content: a[i] });
    i++;
  }
  while (j < n) {
    lines.push({ type: "added", rightNum: j + 1, content: b[j] });
    j++;
  }

  return lines;
}

export function detectToolForText(raw: string): ToolId {
  const text = raw.trim();
  const withoutBearer = text.replace(/^Bearer\s+/i, "");

  if (/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(withoutBearer)) {
    return "jwt-decode";
  }

  if (
    (text.startsWith("{") && text.endsWith("}")) ||
    (text.startsWith("[") && text.endsWith("]"))
  ) {
    try {
      JSON.parse(text);
      return "json-format";
    } catch {
      // fall through
    }
  }

  return "text-diff";
}
