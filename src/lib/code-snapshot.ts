import { drawCoverImage } from "@/lib/creator-canvas";

export type CodeLanguage =
  | "typescript"
  | "javascript"
  | "python"
  | "bash"
  | "css"
  | "html"
  | "json"
  | "sql";

export type TokenType =
  | "plain"
  | "keyword"
  | "string"
  | "number"
  | "comment"
  | "function"
  | "type"
  | "operator"
  | "property"
  | "tag"
  | "punctuation";

export interface CodeToken {
  type: TokenType;
  value: string;
}

export type DiffLineKind = "none" | "add" | "remove";

export interface TokenizedLine {
  lineNumber: number;
  diff: DiffLineKind;
  tokens: CodeToken[];
}

export interface CodeTheme {
  id: string;
  label: string;
  isLight: boolean;
  cardBg: string;
  headerBg: string;
  border: string;
  accent: string;
  gutter: string;
  titleText: string;
  focusRowBg: string;
  diffAddBg: string;
  diffAddGutter: string;
  diffRemoveBg: string;
  diffRemoveGutter: string;
  tokens: Record<TokenType, string>;
}

export interface CodeBackground {
  id: string;
  label: string;
  stops: [string, string];
  angleDeg: number;
}

export type CodeAspect = "auto" | "16:9" | "4:5" | "1:1";
export type CodeWindowFrame = "macos" | "minimal" | "none";
export type CodeBgMode = "preset" | "custom-gradient" | "image";

export interface CodeSnapshotOptions {
  code: string;
  language: CodeLanguage;
  theme: CodeTheme;
  customAccent?: string | null;
  filename: string;
  windowFrame: CodeWindowFrame;
  showLineNumbers: boolean;
  enableDiff: boolean;
  focusLines: string;
  fontSize: number; // 12..22
  padding: number; // 24..128
  borderRadius: number; // 0..24
  shadowDepth: number; // 0..60
  aspect: CodeAspect;
  backgroundMode: CodeBgMode;
  background: CodeBackground;
  customGradient: { start: string; end: string; angleDeg: number };
  customBackgroundImage: File | null;
  bgBlur: number; // 0..24
  bgDim: number; // 0..0.7
  scale?: number; // defaults to 2 (2x High-DPI)
}

export interface CodeLanguageOption {
  id: CodeLanguage;
  label: string;
  defaultFilename: string;
  sample: string;
}

export const CODE_LANGUAGES: CodeLanguageOption[] = [
  {
    id: "typescript",
    label: "TypeScript",
    defaultFilename: "useLocalExport.ts",
    sample: `// 100% browser-only high-DPI exporter
export async function exportSnapshot(canvas: HTMLCanvasElement, scale = 2) {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png", 1.0)
  );
- if (!blob) return null;
+ if (!blob) throw new Error("Canvas export failed");

  return {
    url: URL.createObjectURL(blob),
    bytes: blob.size,
    dpi: scale * 72,
  };
}`,
  },
  {
    id: "javascript",
    label: "JavaScript",
    defaultFilename: "pipeline.mjs",
    sample: `const pipeline = (...fns) => (input) =>
  fns.reduce((acc, fn) => fn(acc), input);

const normalize = (str) => str.trim().toLowerCase();
const slugify = (str) => str.replace(/[^a-z0-9]+/g, "-");

export const toHandle = pipeline(normalize, slugify);
console.log(toHandle("  CreatorBench Studio 2026! "));`,
  },
  {
    id: "python",
    label: "Python",
    defaultFilename: "palette.py",
    sample: `from dataclasses import dataclass

@dataclass(frozen=True)
class Swatch:
    name: str
    hex_code: str
    luminance: float

def filter_accessible(swatches: list[Swatch], min_lum: float = 0.45):
    """Keep high-contrast swatches for dark surfaces."""
    return [s for s in swatches if s.luminance >= min_lum]`,
  },
  {
    id: "bash",
    label: "Bash / Terminal",
    defaultFilename: "deploy.sh",
    sample: `#!/usr/bin/env bash
set -euo pipefail

# Build & verify zero-backend static bundle
export NODE_ENV="production"
pnpm install --frozen-lockfile
pnpm exec eslint src/
pnpm build && echo "Ready to ship ($NODE_ENV)"`,
  },
  {
    id: "css",
    label: "CSS",
    defaultFilename: "tokens.css",
    sample: `:root {
  --bg-canvas: #141210;
  --accent-copper: #df8457;
  --radius-card: 12px;
}

.studio-card {
  background: var(--bg-canvas);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: var(--radius-card);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.45);
}`,
  },
  {
    id: "html",
    label: "HTML",
    defaultFilename: "card.html",
    sample: `<!-- Minimal semantic hero card -->
<article class="snapshot-card" data-theme="obsidian">
  <header class="card-header">
    <h2>Zero-Upload Creator Studio</h2>
    <span class="badge">2x Retina PNG</span>
  </header>
  <p>Everything runs locally inside your browser tab.</p>
</article>`,
  },
  {
    id: "json",
    label: "JSON",
    defaultFilename: "studio.config.json",
    sample: `{
  "name": "code-snapshot-studio",
  "version": "1.0.0",
  "offlineOnly": true,
  "export": {
    "format": "png",
    "scale": 2,
    "watermark": false
  },
  "themes": ["obsidian-copper", "tokyo-night", "warm-paper"]
}`,
  },
  {
    id: "sql",
    label: "SQL",
    defaultFilename: "analytics.sql",
    sample: `-- Top creator exports by format (last 7 days)
SELECT
  tool_id,
  export_format,
  COUNT(*) AS total_exports,
  ROUND(AVG(render_ms), 1) AS avg_ms
FROM local_exports
WHERE created_at >= CURRENT_DATE - INTERVAL '7 days'
GROUP BY tool_id, export_format
ORDER BY total_exports DESC
LIMIT 10;`,
  },
];

export const CODE_THEMES: CodeTheme[] = [
  {
    id: "obsidian-copper",
    label: "Obsidian Copper",
    isLight: false,
    cardBg: "#161311",
    headerBg: "#1E1916",
    border: "rgba(255, 232, 214, 0.12)",
    accent: "#DF8457",
    gutter: "#6E625A",
    titleText: "#B8AAA0",
    focusRowBg: "rgba(223, 132, 87, 0.14)",
    diffAddBg: "rgba(116, 179, 128, 0.16)",
    diffAddGutter: "#7CC78A",
    diffRemoveBg: "rgba(224, 108, 117, 0.16)",
    diffRemoveGutter: "#E67E80",
    tokens: {
      plain: "#EDE5DF",
      keyword: "#DF8457",
      string: "#A8C98E",
      number: "#E8B974",
      comment: "#7B6E65",
      function: "#E8C9A0",
      type: "#89B8C2",
      operator: "#C99A7E",
      property: "#D6B098",
      tag: "#DF8457",
      punctuation: "#9B8D83",
    },
  },
  {
    id: "tokyo-night",
    label: "Tokyo Night",
    isLight: false,
    cardBg: "#1A1B26",
    headerBg: "#16161E",
    border: "rgba(192, 202, 245, 0.12)",
    accent: "#7AA2F7",
    gutter: "#565F89",
    titleText: "#9AA5CE",
    focusRowBg: "rgba(122, 162, 247, 0.14)",
    diffAddBg: "rgba(158, 206, 106, 0.15)",
    diffAddGutter: "#9ECE6A",
    diffRemoveBg: "rgba(247, 118, 142, 0.16)",
    diffRemoveGutter: "#F7768E",
    tokens: {
      plain: "#C0CAF5",
      keyword: "#BB9AF7",
      string: "#9ECE6A",
      number: "#FF9E64",
      comment: "#565F89",
      function: "#7AA2F7",
      type: "#2AC3DE",
      operator: "#89DDFF",
      property: "#73DACA",
      tag: "#F7768E",
      punctuation: "#89DDFF",
    },
  },
  {
    id: "forest-ink",
    label: "Forest Ink",
    isLight: false,
    cardBg: "#121A16",
    headerBg: "#18221D",
    border: "rgba(198, 224, 208, 0.12)",
    accent: "#7FC99B",
    gutter: "#53695C",
    titleText: "#9EB3A6",
    focusRowBg: "rgba(127, 201, 155, 0.14)",
    diffAddBg: "rgba(127, 201, 155, 0.18)",
    diffAddGutter: "#7FC99B",
    diffRemoveBg: "rgba(227, 122, 122, 0.17)",
    diffRemoveGutter: "#E37A7A",
    tokens: {
      plain: "#DFECE3",
      keyword: "#7FC99B",
      string: "#D9C382",
      number: "#E09F67",
      comment: "#5E7568",
      function: "#93D1D6",
      type: "#B7D996",
      operator: "#9BC2AA",
      property: "#B2D6C1",
      tag: "#7FC99B",
      punctuation: "#7A9485",
    },
  },
  {
    id: "warm-paper",
    label: "Warm Paper Light",
    isLight: true,
    cardBg: "#FAF6F0",
    headerBg: "#F1EAE0",
    border: "rgba(42, 34, 28, 0.12)",
    accent: "#C25930",
    gutter: "#9C8F82",
    titleText: "#6E6257",
    focusRowBg: "rgba(194, 89, 48, 0.11)",
    diffAddBg: "rgba(63, 138, 78, 0.14)",
    diffAddGutter: "#2F7D40",
    diffRemoveBg: "rgba(198, 69, 77, 0.13)",
    diffRemoveGutter: "#C23B45",
    tokens: {
      plain: "#2A2420",
      keyword: "#C25930",
      string: "#3C7A47",
      number: "#B56A1E",
      comment: "#94877B",
      function: "#2C5E8A",
      type: "#7D4E8D",
      operator: "#856D5B",
      property: "#2F6F6B",
      tag: "#C25930",
      punctuation: "#7A6E63",
    },
  },
  {
    id: "monokai",
    label: "Monokai",
    isLight: false,
    cardBg: "#272822",
    headerBg: "#1F201B",
    border: "rgba(248, 248, 242, 0.12)",
    accent: "#F92672",
    gutter: "#75715E",
    titleText: "#B5B2A1",
    focusRowBg: "rgba(249, 38, 114, 0.14)",
    diffAddBg: "rgba(166, 226, 46, 0.15)",
    diffAddGutter: "#A6E22E",
    diffRemoveBg: "rgba(249, 38, 114, 0.17)",
    diffRemoveGutter: "#F92672",
    tokens: {
      plain: "#F8F8F2",
      keyword: "#F92672",
      string: "#E6DB74",
      number: "#AE81FF",
      comment: "#75715E",
      function: "#A6E22E",
      type: "#66D9EF",
      operator: "#F92672",
      property: "#FD971F",
      tag: "#F92672",
      punctuation: "#B5B2A1",
    },
  },
  {
    id: "nord-frost",
    label: "Nord Frost",
    isLight: false,
    cardBg: "#242933",
    headerBg: "#1E222B",
    border: "rgba(216, 222, 233, 0.11)",
    accent: "#88C0D0",
    gutter: "#616E88",
    titleText: "#A6B1C7",
    focusRowBg: "rgba(136, 192, 208, 0.14)",
    diffAddBg: "rgba(163, 190, 140, 0.16)",
    diffAddGutter: "#A3BE8C",
    diffRemoveBg: "rgba(191, 97, 106, 0.18)",
    diffRemoveGutter: "#BF616A",
    tokens: {
      plain: "#E5E9F0",
      keyword: "#81A1C1",
      string: "#A3BE8C",
      number: "#B48EAD",
      comment: "#6B7894",
      function: "#88C0D0",
      type: "#8FBCBB",
      operator: "#81A1C1",
      property: "#D8DEE9",
      tag: "#81A1C1",
      punctuation: "#9AA5B8",
    },
  },
];

export const CODE_BACKGROUNDS: CodeBackground[] = [
  { id: "copper-dusk", label: "Copper Dusk", stops: ["#2B1B15", "#DF8457"], angleDeg: 135 },
  { id: "midnight-indigo", label: "Indigo Mist", stops: ["#15192B", "#4B61A6"], angleDeg: 135 },
  { id: "sage-canopy", label: "Sage Canopy", stops: ["#17241E", "#5A8A6F"], angleDeg: 135 },
  { id: "sandstone", label: "Sandstone", stops: ["#EDE3D7", "#CFAF91"], angleDeg: 140 },
  { id: "espresso-matte", label: "Espresso", stops: ["#1A1614", "#332A25"], angleDeg: 135 },
  { id: "rose-slate", label: "Dusk Rose", stops: ["#2A1A24", "#C97A7E"], angleDeg: 130 },
];

const JS_TS_KEYWORDS = new Set([
  "async", "await", "break", "case", "catch", "class", "const", "continue",
  "debugger", "default", "delete", "do", "else", "enum", "export", "extends",
  "false", "finally", "for", "from", "function", "if", "implements", "import",
  "in", "instanceof", "interface", "let", "new", "null", "of", "private",
  "protected", "public", "readonly", "return", "static", "super", "switch",
  "this", "throw", "true", "try", "type", "typeof", "undefined", "var", "void",
  "while", "yield", "as", "keyof", "infer", "satisfies",
]);

const JS_TS_TYPES = new Set([
  "string", "number", "boolean", "any", "unknown", "never", "object", "symbol",
  "bigint", "Promise", "Record", "Partial", "Required", "Readonly", "Array",
  "Map", "Set", "Blob", "File", "Error", "Date", "HTMLCanvasElement",
  "HTMLElement", "Response", "Request",
]);

const PYTHON_KEYWORDS = new Set([
  "and", "as", "assert", "async", "await", "break", "class", "continue", "def",
  "del", "elif", "else", "except", "False", "finally", "for", "from", "global",
  "if", "import", "in", "is", "lambda", "None", "nonlocal", "not", "or", "pass",
  "raise", "return", "True", "try", "while", "with", "yield", "match", "case",
]);

const PYTHON_TYPES = new Set([
  "int", "float", "str", "bool", "list", "dict", "set", "tuple", "bytes",
  "object", "Any", "Optional", "Union", "Callable", "Iterable", "dataclass",
]);

const BASH_KEYWORDS = new Set([
  "if", "then", "else", "elif", "fi", "for", "in", "do", "done", "while",
  "until", "case", "esac", "function", "return", "export", "local", "readonly",
  "set", "unset", "source", "echo", "printf", "exit", "cd", "pwd", "sudo",
  "pnpm", "npm", "npx", "bun", "git", "curl", "docker", "node", "python3",
]);

const SQL_KEYWORDS = new Set([
  "SELECT", "FROM", "WHERE", "INSERT", "INTO", "VALUES", "UPDATE", "SET",
  "DELETE", "CREATE", "TABLE", "ALTER", "DROP", "INDEX", "JOIN", "INNER",
  "LEFT", "RIGHT", "FULL", "OUTER", "ON", "AS", "AND", "OR", "NOT", "IN",
  "IS", "NULL", "TRUE", "FALSE", "GROUP", "BY", "ORDER", "ASC", "DESC",
  "HAVING", "LIMIT", "OFFSET", "DISTINCT", "UNION", "ALL", "CASE", "WHEN",
  "THEN", "ELSE", "END", "EXISTS", "BETWEEN", "LIKE", "ILIKE", "INTERVAL",
  "CURRENT_DATE", "CURRENT_TIMESTAMP", "WITH", "RECURSIVE", "RETURNING",
]);

const SQL_FUNCTIONS = new Set([
  "COUNT", "SUM", "AVG", "MIN", "MAX", "ROUND", "COALESCE", "NULLIF",
  "LOWER", "UPPER", "TRIM", "LENGTH", "NOW", "DATE_TRUNC", "EXTRACT",
]);

export function parseLineHighlights(spec: string): Set<number> {
  const result = new Set<number>();
  if (!spec.trim()) return result;

  const parts = spec.split(/[,\s]+/).filter(Boolean);
  for (const part of parts) {
    const rangeMatch = /^(\d+)-(\d+)$/.exec(part);
    if (rangeMatch) {
      const a = Number(rangeMatch[1]);
      const b = Number(rangeMatch[2]);
      const start = Math.min(a, b);
      const end = Math.min(Math.max(a, b), start + 500);
      for (let i = start; i <= end; i++) {
        if (i >= 1) result.add(i);
      }
      continue;
    }
    const single = Number(part);
    if (Number.isInteger(single) && single >= 1) {
      result.add(single);
    }
  }
  return result;
}

function tokenizeGenericLine(
  line: string,
  language: CodeLanguage,
  state: { inBlockComment: boolean; inTripleQuote: string | null }
): CodeToken[] {
  const tokens: CodeToken[] = [];
  let i = 0;
  const len = line.length;

  const push = (type: TokenType, value: string) => {
    if (!value) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.type === type) {
      prev.value += value;
    } else {
      tokens.push({ type, value });
    }
  };

  while (i < len) {
    // 1. Continue active multi-line block comment
    if (state.inBlockComment) {
      const closeSeq = language === "html" ? "-->" : "*/";
      const endIdx = line.indexOf(closeSeq, i);
      if (endIdx === -1) {
        push("comment", line.slice(i));
        return tokens;
      }
      push("comment", line.slice(i, endIdx + closeSeq.length));
      i = endIdx + closeSeq.length;
      state.inBlockComment = false;
      continue;
    }

    // 2. Continue active Python triple-quoted string
    if (state.inTripleQuote) {
      const endIdx = line.indexOf(state.inTripleQuote, i);
      if (endIdx === -1) {
        push("string", line.slice(i));
        return tokens;
      }
      push("string", line.slice(i, endIdx + 3));
      i = endIdx + 3;
      state.inTripleQuote = null;
      continue;
    }

    const ch = line[i];
    const two = line.slice(i, i + 2);
    const three = line.slice(i, i + 3);

    // Whitespace
    if (/\s/.test(ch)) {
      let j = i + 1;
      while (j < len && /\s/.test(line[j])) j++;
      push("plain", line.slice(i, j));
      i = j;
      continue;
    }

    // Comments
    if (
      (language === "typescript" || language === "javascript") &&
      two === "//"
    ) {
      push("comment", line.slice(i));
      return tokens;
    }
    if (
      (language === "typescript" ||
        language === "javascript" ||
        language === "css" ||
        language === "sql") &&
      two === "/*"
    ) {
      const endIdx = line.indexOf("*/", i + 2);
      if (endIdx === -1) {
        state.inBlockComment = true;
        push("comment", line.slice(i));
        return tokens;
      }
      push("comment", line.slice(i, endIdx + 2));
      i = endIdx + 2;
      continue;
    }
    if (language === "html" && line.startsWith("<!--", i)) {
      const endIdx = line.indexOf("-->", i + 4);
      if (endIdx === -1) {
        state.inBlockComment = true;
        push("comment", line.slice(i));
        return tokens;
      }
      push("comment", line.slice(i, endIdx + 3));
      i = endIdx + 3;
      continue;
    }
    if ((language === "python" || language === "bash") && ch === "#") {
      push("comment", line.slice(i));
      return tokens;
    }
    if (language === "sql" && two === "--") {
      push("comment", line.slice(i));
      return tokens;
    }

    // Python triple quotes
    if (language === "python" && (three === '"""' || three === "'''")) {
      const endIdx = line.indexOf(three, i + 3);
      if (endIdx === -1) {
        state.inTripleQuote = three;
        push("string", line.slice(i));
        return tokens;
      }
      push("string", line.slice(i, endIdx + 3));
      i = endIdx + 3;
      continue;
    }

    // Strings
    if (ch === '"' || ch === "'" || (ch === "`" && language !== "sql")) {
      const quote = ch;
      let j = i + 1;
      while (j < len) {
        if (line[j] === "\\" && j + 1 < len) {
          j += 2;
          continue;
        }
        if (line[j] === quote) {
          j++;
          break;
        }
        j++;
      }
      const raw = line.slice(i, j);
      if (language === "json") {
        // Distinguish JSON property key vs string value
        let k = j;
        while (k < len && /\s/.test(line[k])) k++;
        push(line[k] === ":" ? "property" : "string", raw);
      } else {
        push("string", raw);
      }
      i = j;
      continue;
    }

    // HTML tags
    if (language === "html" && (ch === "<" || ch === ">")) {
      if (ch === "<") {
        const tagMatch = /^<\/?[A-Za-z][A-Za-z0-9-]*/.exec(line.slice(i));
        if (tagMatch) {
          const prefix = tagMatch[0].startsWith("</") ? "</" : "<";
          push("punctuation", prefix);
          push("tag", tagMatch[0].slice(prefix.length));
          i += tagMatch[0].length;
          continue;
        }
      }
      push("punctuation", ch);
      i++;
      continue;
    }

    // CSS custom properties (--var) & hex colors (#df8457)
    if (language === "css") {
      if (two === "--") {
        const match = /^--[A-Za-z0-9_-]+/.exec(line.slice(i));
        if (match) {
          push("property", match[0]);
          i += match[0].length;
          continue;
        }
      }
      if (ch === "#") {
        const hexMatch = /^#[0-9a-fA-F]{3,8}\b/.exec(line.slice(i));
        if (hexMatch) {
          push("number", hexMatch[0]);
          i += hexMatch[0].length;
          continue;
        }
      }
    }

    // Bash variables ($VAR, ${VAR}) & flags (--frozen-lockfile)
    if (language === "bash") {
      if (ch === "$") {
        const varMatch = /^\$(?:\{[A-Za-z0-9_]+\}|[A-Za-z0-9_@#?*!-]+)/.exec(
          line.slice(i)
        );
        if (varMatch) {
          push("property", varMatch[0]);
          i += varMatch[0].length;
          continue;
        }
      }
      if (ch === "-" && (i === 0 || /\s/.test(line[i - 1]))) {
        const flagMatch = /^--?[A-Za-z0-9_-]+/.exec(line.slice(i));
        if (flagMatch) {
          push("type", flagMatch[0]);
          i += flagMatch[0].length;
          continue;
        }
      }
    }

    // Python decorators (@dataclass)
    if (language === "python" && ch === "@") {
      const decMatch = /^@[A-Za-z_][A-Za-z0-9_.]*/.exec(line.slice(i));
      if (decMatch) {
        push("type", decMatch[0]);
        i += decMatch[0].length;
        continue;
      }
    }

    // Numbers
    if (/[0-9]/.test(ch)) {
      const numMatch =
        language === "css"
          ? /^(?:0x[0-9a-fA-F]+|\d+(?:\.\d+)?(?:px|rem|em|vh|vw|%|ms|s|deg|fr)?)/.exec(
              line.slice(i)
            )
          : /^(?:0x[0-9a-fA-F]+|\d+(?:\.\d+)?(?:e[+-]?\d+)?)/.exec(
              line.slice(i)
            );
      if (numMatch) {
        push("number", numMatch[0]);
        i += numMatch[0].length;
        continue;
      }
    }

    // Identifiers / Keywords / Functions / Types / Properties
    if (/[A-Za-z_$]/.test(ch)) {
      const idMatch =
        language === "css" || language === "html"
          ? /^[A-Za-z_$][A-Za-z0-9_$-]*/.exec(line.slice(i))
          : /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(line.slice(i));
      if (idMatch) {
        const word = idMatch[0];
        const nextChar = line[i + word.length];

        if (language === "typescript" || language === "javascript") {
          if (JS_TS_KEYWORDS.has(word)) {
            push("keyword", word);
          } else if (JS_TS_TYPES.has(word) || /^[A-Z][A-Za-z0-9_]*$/.test(word)) {
            push(nextChar === "(" ? "function" : "type", word);
          } else if (nextChar === "(") {
            push("function", word);
          } else if (nextChar === ":") {
            push("property", word);
          } else {
            push("plain", word);
          }
        } else if (language === "python") {
          if (PYTHON_KEYWORDS.has(word)) {
            push("keyword", word);
          } else if (PYTHON_TYPES.has(word)) {
            push("type", word);
          } else if (nextChar === "(") {
            push("function", word);
          } else {
            push("plain", word);
          }
        } else if (language === "bash") {
          if (BASH_KEYWORDS.has(word)) {
            push("keyword", word);
          } else if (nextChar === "=") {
            push("property", word);
          } else {
            push("plain", word);
          }
        } else if (language === "sql") {
          const upper = word.toUpperCase();
          if (SQL_KEYWORDS.has(upper)) {
            push("keyword", word);
          } else if (SQL_FUNCTIONS.has(upper) && nextChar === "(") {
            push("function", word);
          } else {
            push("plain", word);
          }
        } else if (language === "json") {
          if (word === "true" || word === "false" || word === "null") {
            push("keyword", word);
          } else {
            push("plain", word);
          }
        } else if (language === "css") {
          if (nextChar === ":") {
            push("property", word);
          } else if (nextChar === "(") {
            push("function", word);
          } else {
            push("keyword", word);
          }
        } else if (language === "html") {
          if (nextChar === "=") {
            push("property", word);
          } else {
            push("plain", word);
          }
        }

        i += word.length;
        continue;
      }
    }

    // Operators & Punctuation
    if (/[+\-*/%=<>!&|^~?:]/.test(ch)) {
      push("operator", ch);
      i++;
      continue;
    }

    if (/[()[\]{}.,;@]/.test(ch)) {
      push("punctuation", ch);
      i++;
      continue;
    }

    push("plain", ch);
    i++;
  }

  return tokens;
}

export function tokenizeCode(
  code: string,
  language: CodeLanguage,
  enableDiff: boolean
): TokenizedLine[] {
  const rawLines = code.replace(/\r\n/g, "\n").split("\n");
  const state = { inBlockComment: false, inTripleQuote: null as string | null };

  return rawLines.map((raw, idx) => {
    let diff: DiffLineKind = "none";
    let content = raw;

    if (enableDiff) {
      if (raw.startsWith("+") && !raw.startsWith("++")) {
        diff = "add";
        content = raw.slice(1);
      } else if (raw.startsWith("-") && !raw.startsWith("--")) {
        diff = "remove";
        content = raw.slice(1);
      }
    }

    return {
      lineNumber: idx + 1,
      diff,
      tokens: tokenizeGenericLine(content, language, state),
    };
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function createAngledGradient(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  angleDeg: number,
  startColor: string,
  endColor: string
): CanvasGradient {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  const cx = width / 2;
  const cy = height / 2;
  const halfLen = Math.hypot(width, height) / 2;
  const x0 = cx - Math.cos(rad) * halfLen;
  const y0 = cy - Math.sin(rad) * halfLen;
  const x1 = cx + Math.cos(rad) * halfLen;
  const y1 = cy + Math.sin(rad) * halfLen;
  const grad = ctx.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, startColor);
  grad.addColorStop(1, endColor);
  return grad;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "").trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return `rgba(223, 132, 87, ${alpha})`;
}

const MONO_FONT_STACK =
  '"JetBrains Mono", "SF Mono", "Fira Code", ui-monospace, Menlo, Monaco, Consolas, monospace';
const SANS_FONT_STACK =
  '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

interface WrappedDisplayLine {
  lineNumber: number | null; // null for soft-wrapped continuation rows
  diff: DiffLineKind;
  isFocused: boolean;
  tokens: CodeToken[];
}

function wrapTokenizedLines(
  lines: TokenizedLine[],
  focusSet: Set<number>,
  maxCharsPerLine: number
): WrappedDisplayLine[] {
  const output: WrappedDisplayLine[] = [];

  for (const line of lines) {
    const isFocused = focusSet.has(line.lineNumber);
    if (line.tokens.length === 0) {
      output.push({
        lineNumber: line.lineNumber,
        diff: line.diff,
        isFocused,
        tokens: [],
      });
      continue;
    }

    let currentTokens: CodeToken[] = [];
    let currentLen = 0;
    let isFirstSegment = true;

    const flush = () => {
      output.push({
        lineNumber: isFirstSegment ? line.lineNumber : null,
        diff: line.diff,
        isFocused,
        tokens: currentTokens,
      });
      currentTokens = [];
      currentLen = 0;
      isFirstSegment = false;
    };

    for (const token of line.tokens) {
      let remaining = token.value;
      while (remaining.length > 0) {
        const spaceLeft = maxCharsPerLine - currentLen;
        if (remaining.length <= spaceLeft) {
          currentTokens.push({ type: token.type, value: remaining });
          currentLen += remaining.length;
          remaining = "";
        } else {
          if (spaceLeft > 0) {
            currentTokens.push({
              type: token.type,
              value: remaining.slice(0, spaceLeft),
            });
            remaining = remaining.slice(spaceLeft);
          }
          flush();
        }
      }
    }

    if (currentTokens.length > 0 || isFirstSegment) {
      flush();
    }
  }

  return output;
}

export async function renderCodeSnapshotCanvas(
  options: CodeSnapshotOptions
): Promise<{ blob: Blob; url: string; width: number; height: number }> {
  const scale = options.scale ?? 2;
  const theme = options.theme;
  const accent = options.customAccent || theme.accent;
  const focusRowBg = options.customAccent
    ? hexToRgba(options.customAccent, theme.isLight ? 0.12 : 0.15)
    : theme.focusRowBg;

  const tokenized = tokenizeCode(
    options.code || " ",
    options.language,
    options.enableDiff
  );
  const focusSet = parseLineHighlights(options.focusLines);
  const hasFocus = focusSet.size > 0;
  const hasAnyDiff =
    options.enableDiff && tokenized.some((line) => line.diff !== "none");

  const fontSize = Math.max(12, Math.min(22, options.fontSize));
  const lineHeight = Math.round(fontSize * 1.62);
  const charWidth = fontSize * 0.602;

  const maxDigits = String(Math.max(1, tokenized.length)).length;
  const lineNumColWidth = options.showLineNumbers
    ? Math.max(28, maxDigits * charWidth + 16)
    : 0;
  const diffGutterWidth = hasAnyDiff ? Math.round(charWidth * 2.2) : 0;
  const codePadX = 24;
  const codePadY = 20;

  // Compute natural longest line length and wrap only very long lines (> 84 chars)
  const MAX_CHARS = 84;
  const displayLines = wrapTokenizedLines(tokenized, focusSet, MAX_CHARS);
  const longestLineChars = Math.max(
    28,
    ...displayLines.map((l) =>
      l.tokens.reduce((sum, t) => sum + t.value.length, 0)
    )
  );

  const headerHeight =
    options.windowFrame === "macos"
      ? 42
      : options.windowFrame === "minimal"
        ? 36
        : 0;

  const contentWidth = Math.ceil(longestLineChars * charWidth);
  const cardW = Math.max(
    460,
    Math.min(
      980,
      codePadX * 2 + lineNumColWidth + diffGutterWidth + contentWidth + 12
    )
  );
  const cardH = headerHeight + codePadY * 2 + displayLines.length * lineHeight;

  const pad = options.padding;
  let logicalW = cardW + pad * 2;
  let logicalH = cardH + pad * 2;

  if (options.aspect !== "auto") {
    const targetRatio =
      options.aspect === "16:9"
        ? 16 / 9
        : options.aspect === "4:5"
          ? 4 / 5
          : 1;
    const currentRatio = logicalW / logicalH;
    if (currentRatio < targetRatio) {
      logicalW = Math.round(logicalH * targetRatio);
    } else {
      logicalH = Math.round(logicalW / targetRatio);
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(logicalW * scale);
  canvas.height = Math.round(logicalH * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context unavailable.");
  }

  ctx.scale(scale, scale);

  // 1. Studio Backdrop
  if (options.backgroundMode === "image" && options.customBackgroundImage) {
    const bgBitmap = await createImageBitmap(options.customBackgroundImage);
    ctx.save();
    if (options.bgBlur > 0) {
      ctx.filter = `blur(${options.bgBlur}px)`;
    }
    drawCoverImage(ctx, bgBitmap, logicalW, logicalH, 0.5, 0.5, options.bgBlur * 2);
    ctx.restore();
    bgBitmap.close();

    if (options.bgDim > 0) {
      ctx.fillStyle = `rgba(0, 0, 0, ${options.bgDim})`;
      ctx.fillRect(0, 0, logicalW, logicalH);
    }
  } else if (options.backgroundMode === "custom-gradient") {
    ctx.fillStyle = createAngledGradient(
      ctx,
      logicalW,
      logicalH,
      options.customGradient.angleDeg,
      options.customGradient.start,
      options.customGradient.end
    );
    ctx.fillRect(0, 0, logicalW, logicalH);
  } else {
    ctx.fillStyle = createAngledGradient(
      ctx,
      logicalW,
      logicalH,
      options.background.angleDeg,
      options.background.stops[0],
      options.background.stops[1]
    );
    ctx.fillRect(0, 0, logicalW, logicalH);
  }

  // Subtle ambient vignette for depth
  const vignette = ctx.createRadialGradient(
    logicalW / 2,
    logicalH / 2,
    Math.min(logicalW, logicalH) * 0.25,
    logicalW / 2,
    logicalH / 2,
    Math.hypot(logicalW, logicalH) * 0.65
  );
  vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
  vignette.addColorStop(1, "rgba(0, 0, 0, 0.16)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, logicalW, logicalH);

  // 2. Centered Code Card with Shadow
  const cardX = Math.round((logicalW - cardW) / 2);
  const cardY = Math.round((logicalH - cardH) / 2);
  const radius = options.borderRadius;

  ctx.save();
  if (options.shadowDepth > 0) {
    ctx.shadowColor = "rgba(0, 0, 0, 0.48)";
    ctx.shadowBlur = options.shadowDepth * 1.45;
    ctx.shadowOffsetY = Math.round(options.shadowDepth * 0.45);
  }
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, radius);
  ctx.fillStyle = theme.cardBg;
  ctx.fill();
  ctx.restore();

  // Clip interior to rounded card
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, radius);
  ctx.clip();

  // 3. Window Chrome
  if (options.windowFrame === "macos") {
    ctx.fillStyle = theme.headerBg;
    ctx.fillRect(cardX, cardY, cardW, headerHeight);

    // Bottom hairline on header
    ctx.fillStyle = theme.border;
    ctx.fillRect(cardX, cardY + headerHeight - 1, cardW, 1);

    // macOS traffic lights
    const dotY = cardY + headerHeight / 2;
    const dotColors = ["#FF5F56", "#FFBD2E", "#27C93F"];
    dotColors.forEach((color, idx) => {
      ctx.beginPath();
      ctx.arc(cardX + 20 + idx * 18, dotY, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    });

    // Centered editable filename
    if (options.filename.trim()) {
      ctx.font = `500 12.5px ${SANS_FONT_STACK}`;
      ctx.fillStyle = theme.titleText;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(options.filename.trim(), cardX + cardW / 2, dotY);
    }
  } else if (options.windowFrame === "minimal") {
    ctx.fillStyle = theme.headerBg;
    ctx.fillRect(cardX, cardY, cardW, headerHeight);
    ctx.fillStyle = theme.border;
    ctx.fillRect(cardX, cardY + headerHeight - 1, cardW, 1);

    const midY = cardY + headerHeight / 2;
    // Small accent indicator dot
    ctx.beginPath();
    ctx.arc(cardX + 18, midY, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();

    if (options.filename.trim()) {
      ctx.font = `500 12px ${MONO_FONT_STACK}`;
      ctx.fillStyle = theme.titleText;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(options.filename.trim(), cardX + 30, midY);
    }

    // Language badge on the right
    const langLabel =
      CODE_LANGUAGES.find((l) => l.id === options.language)?.label ??
      options.language;
    ctx.font = `500 10.5px ${MONO_FONT_STACK}`;
    ctx.fillStyle = theme.gutter;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(langLabel.toUpperCase(), cardX + cardW - 18, midY);
  }

  // 4. Code Rows
  ctx.font = `400 ${fontSize}px ${MONO_FONT_STACK}`;
  ctx.textBaseline = "middle";

  const codeStartY = cardY + headerHeight + codePadY;
  const codeTextStartX = cardX + codePadX + lineNumColWidth + diffGutterWidth;

  displayLines.forEach((row, rowIdx) => {
    const rowTop = codeStartY + rowIdx * lineHeight;
    const rowMidY = rowTop + lineHeight / 2;

    // Row background (diff takes priority, then focus)
    if (row.diff === "add") {
      ctx.fillStyle = theme.diffAddBg;
      ctx.fillRect(cardX, rowTop, cardW, lineHeight);
      ctx.fillStyle = theme.diffAddGutter;
      ctx.fillRect(cardX, rowTop, 3, lineHeight);
    } else if (row.diff === "remove") {
      ctx.fillStyle = theme.diffRemoveBg;
      ctx.fillRect(cardX, rowTop, cardW, lineHeight);
      ctx.fillStyle = theme.diffRemoveGutter;
      ctx.fillRect(cardX, rowTop, 3, lineHeight);
    } else if (row.isFocused) {
      ctx.fillStyle = focusRowBg;
      ctx.fillRect(cardX, rowTop, cardW, lineHeight);
      ctx.fillStyle = accent;
      ctx.fillRect(cardX, rowTop, 3, lineHeight);
    }

    const rowAlpha =
      hasFocus && !row.isFocused && row.diff === "none" ? 0.42 : 1;

    ctx.save();
    ctx.globalAlpha = rowAlpha;

    // Line number gutter
    if (options.showLineNumbers && row.lineNumber !== null) {
      ctx.textAlign = "right";
      ctx.fillStyle = row.isFocused ? accent : theme.gutter;
      ctx.fillText(
        String(row.lineNumber),
        cardX + codePadX + lineNumColWidth - 14,
        rowMidY
      );
    }

    // Git diff marker (+/-)
    if (hasAnyDiff && row.lineNumber !== null && row.diff !== "none") {
      ctx.textAlign = "center";
      ctx.fillStyle =
        row.diff === "add" ? theme.diffAddGutter : theme.diffRemoveGutter;
      ctx.fillText(
        row.diff === "add" ? "+" : "-",
        cardX + codePadX + lineNumColWidth + diffGutterWidth / 2 - 2,
        rowMidY
      );
    }

    // Syntax tokens
    ctx.textAlign = "left";
    let cursorX = codeTextStartX;
    for (const token of row.tokens) {
      const tokenColor =
        options.customAccent &&
        (token.type === "keyword" || token.type === "tag")
          ? options.customAccent
          : theme.tokens[token.type];
      ctx.fillStyle = tokenColor;
      ctx.fillText(token.value, cursorX, rowMidY);
      cursorX += ctx.measureText(token.value).width;
    }

    ctx.restore();
  });

  ctx.restore(); // end card clip

  // Crisp 1px outer hairline border on the card
  drawRoundedRect(ctx, cardX + 0.5, cardY + 0.5, cardW - 1, cardH - 1, radius);
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.stroke();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("PNG export failed"))),
      "image/png",
      1.0
    );
  });

  return {
    blob,
    url: URL.createObjectURL(blob),
    width: canvas.width,
    height: canvas.height,
  };
}
