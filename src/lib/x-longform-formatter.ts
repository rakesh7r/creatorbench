export const X_LIMITS = { standard: 280, premium: 25_000 } as const;
export type XPostMode = keyof typeof X_LIMITS;

const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" });
const emoji = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u;

function characterWeight(text: string): number {
  if (emoji.test(text)) return 2;
  return Array.from(text.normalize("NFC")).reduce((total, character) => {
    const code = character.codePointAt(0)!;
    return total + (code <= 0x10ff || (code >= 0x2000 && code <= 0x200d) ||
      (code >= 0x2010 && code <= 0x201f) || (code >= 0x2032 && code <= 0x2037) ? 1 : 2);
  }, 0);
}

function textUnits(text: string) {
  const units: { text: string; index: number; weight: number }[] = [];
  function append(value: string, offset: number) {
    for (const part of segmenter.segment(value)) {
      units.push({ text: part.segment, index: offset + part.index, weight: characterWeight(part.segment) });
    }
  }
  // shortcut: syntactic domain detection; use twitter-text's TLD registry for exact URL-validation parity.
  const urls = /(?<![\p{L}\p{N}_@])(?:https?:\/\/|www\.)[^\s<>]+|(?<![\p{L}\p{N}_@])(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+(?:xn--[a-z\d-]+|\p{L}{2,63})(?::\d+)?(?:[/?#][^\s<>]*)?/giu;
  let offset = 0;
  for (const match of text.matchAll(urls)) {
    let url = match[0].replace(/[.,!?;:'"…]+$/u, "");
    while (url.endsWith(")") && (url.match(/\)/g)?.length ?? 0) > (url.match(/\(/g)?.length ?? 0)) url = url.slice(0, -1);
    append(text.slice(offset, match.index), offset);
    units.push({ text: url, index: match.index, weight: 23 });
    offset = match.index + url.length;
  }
  append(text.slice(offset), offset);
  return units;
}

/** X's NFC-normalized Unicode weights, with each recognized URL counting as 23. */
export function countXCharacters(text: string): number {
  return textUnits(text).reduce((total, unit) => total + unit.weight, 0);
}

export function estimateLines(text: string, columns = 52): number {
  return text.split(/\r?\n/).reduce((total, line) => total + Math.max(1,
    Math.ceil(Array.from(segmenter.segment(line)).length / columns)), 0);
}

/** Deterministic feed estimate: 280 weighted characters or five 52-column lines. */
export function splitXFold(text: string) {
  let count = 0;
  let lines = 1;
  let column = 0;
  let cutoff = text.length;
  for (const unit of textUnits(text)) {
    let nextLines = lines;
    let nextColumn = column;
    for (const part of segmenter.segment(unit.text)) {
      if (/\r?\n/.test(part.segment)) { nextLines++; nextColumn = 0; }
      else {
        if (nextColumn === 52) { nextLines++; nextColumn = 0; }
        nextColumn++;
      }
    }
    if (count + unit.weight > 280 || nextLines > 5) { cutoff = unit.index; break; }
    count += unit.weight;
    lines = nextLines;
    column = nextColumn;
  }
  // Keep ordinary words together without losing or trimming any of the draft.
  if (cutoff < text.length && cutoff > 0 && /\S/u.test(text[cutoff]) && /\S/u.test(text[cutoff - 1])) {
    const boundary = text.slice(0, cutoff).search(/\s+\S*$/u);
    if (boundary > 0 && cutoff - boundary < 40) cutoff = boundary;
  }
  return { visible: text.slice(0, cutoff), hidden: text.slice(cutoff), cutoff, hasFold: cutoff < text.length };
}

export function analyzeXScannability(text: string) {
  const paragraphs = text.trim() ? text.trim().split(/\r?\n\s*\r?\n/) : [];
  const lengths = paragraphs.map((paragraph) => Array.from(paragraph).length);
  const wallParagraphs = paragraphs.flatMap((paragraph, index) => {
    const lines = estimateLines(paragraph);
    return lines > 4 ? [{ paragraph: index + 1, lines }] : [];
  });
  const characters = Array.from(text);
  const whitespaceRatio = characters.length ? characters.filter((char) => /\s/u.test(char)).length / characters.length : 0;
  const hook = text.trim().split(/\r?\n/)[0] ?? "";
  const hookWords = hook.match(/\S+/g)?.length ?? 0;
  const hookScore = hookWords ? Math.max(0, Math.min(100,
    100 - Math.max(0, hookWords - 12) * 4 - Math.max(0, countXCharacters(hook) - 100) / 2 - (hookWords < 3 ? 25 : 0))) : 0;
  const score = paragraphs.length ? Math.max(0, Math.round(100 - wallParagraphs.length / paragraphs.length * 60 - Math.max(0, 0.12 - whitespaceRatio) * 150)) : 0;
  return {
    paragraphCount: paragraphs.length,
    averageParagraphLength: lengths.length ? Math.round(lengths.reduce((a, b) => a + b, 0) / lengths.length) : 0,
    whitespaceRatio, wallParagraphs, hookScore: Math.round(hookScore), score,
  };
}

export function stripTrailingSpaces(text: string): string {
  return text.replace(/[\t ]+$/gm, "");
}

export function formatXBullets(text: string, style: "arrow" | "dot" = "arrow"): string {
  return stripTrailingSpaces(text).replace(/^[\t ]*(?:[-*+•→]|\d+[.)])[\t ]+/gm, `${style === "arrow" ? "→" : "•"} `);
}

export function addBreathingRoom(text: string): string {
  return stripTrailingSpaces(text.replace(/\r\n/g, "\n")).split(/\n\s*\n/).map((paragraph) => {
    if (estimateLines(paragraph) <= 4) return paragraph;
    const sentences = paragraph.split(/(?<=[.!?])\s+/u).flatMap((sentence) =>
      estimateLines(sentence) > 3 ? sentence.split(/\s+/u) : [sentence]);
    const chunks: string[] = [];
    let chunk = "";
    for (const sentence of sentences) {
      const next = chunk ? `${chunk} ${sentence.trim()}` : sentence.trim();
      if (chunk && estimateLines(next) > 3) { chunks.push(chunk); chunk = sentence.trim(); }
      else chunk = next;
    }
    if (chunk) chunks.push(chunk);
    return chunks.join("\n\n");
  }).join("\n\n");
}
