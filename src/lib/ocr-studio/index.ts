import type { Bbox } from "tesseract.js";

export function exportText(pages: { text: string }[]) {
  return new Blob([pages.map(page => page.text).join("\n\f\n")], { type: "text/plain;charset=utf-8" });
}

export interface ScanPage {
  image: Blob;
  width: number;
  height: number;
  text: string;
  original?: string;
  lines: Bbox[][];
}

function matchLines(rows: string[], original: string | undefined, lines: Bbox[][]): (Bbox[] | undefined)[] {
  if (original === undefined) return rows.map((_, i) => lines[i]);
  const base = original.split("\n");
  const m = rows.length;
  const n = base.length;
  const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      const text = rows[i].trim();
      dp[i][j] = text !== "" && text === base[j].trim()
        ? dp[i + 1][j + 1] + 1
        : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const anchors: [number, number][] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    const text = rows[i].trim();
    if (text !== "" && text === base[j].trim()) {
      anchors.push([i, j]);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      i++;
    } else {
      j++;
    }
  }
  anchors.push([m, n]);
  const mapped: (Bbox[] | undefined)[] = Array(m);
  let r0 = 0;
  let b0 = 0;
  for (const [r1, b1] of anchors) {
    if (r1 < m && b1 < n) mapped[r1] = lines[b1];
    const span = Math.min(r1 - r0, b1 - b0);
    for (let k = 0; k < span; k++) mapped[r0 + k] = lines[b0 + k];
    r0 = r1 + 1;
    b0 = b1 + 1;
  }
  return mapped;
}

export async function exportPdf(pages: ScanPage[], signal?: AbortSignal) {
  const {
    PDFDocument, StandardFonts, beginText, endText, setFontAndSize, setTextMatrix,
    setCharacterSqueeze, setTextRenderingMode, showText, TextRenderingMode,
  } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Courier);
  const supported = new Set(font.getCharacterSet());
  for (const [number, { width, height, image, lines, text, original }] of pages.entries()) {
    signal?.throwIfAborted();
    for (const char of text) {
      if (!/\s/.test(char) && !supported.has(char.codePointAt(0)!)) {
        throw new Error(`Page ${number + 1} contains “${char}”, which the PDF font cannot include. Replace it or download TXT to keep all characters.`);
      }
    }
    const page = doc.addPage([width, height]);
    const scan = await doc.embedPng(await image.arrayBuffer());
    page.drawImage(scan, { width, height });
    await scan.embed();

    const key = page.node.newFontDictionary(font.name, font.ref);
    page.pushOperators(beginText(), setTextRenderingMode(TextRenderingMode.Invisible), setFontAndSize(key, 1));
    const rows = text.split("\n");
    const mappedLines = matchLines(rows, original, lines);
    rows.forEach((line, index) => {
      if (!line.trim()) return;
      const boxes = mappedLines[index];
      const words = line.trim().split(/\s+/);
      function place(word: string, { x0, x1, y0, y1 }: Bbox) {
        const size = (y1 - y0) / font.heightAtSize(1);
        page.pushOperators(
          // Keep the text matrix's horizontal unit fixed so wide corrections don't swallow word gaps.
          setCharacterSqueeze(100 * (x1 - x0) / font.widthOfTextAtSize(word, 1)),
          setTextMatrix(1, 0, 0, size, x0, height - y1 + size * 0.15),
          showText(font.encodeText(word)),
        );
      }
      if (boxes?.length === words.length) {
        words.forEach((word, i) => place(word, boxes[i]));
      } else if (boxes?.length) {
        // A split or joined word changes the count. Fit the correction to its entire line.
        place(words.join(" "), {
          x0: boxes[0].x0, x1: boxes[boxes.length - 1].x1,
          y0: Math.min(...boxes.map(box => box.y0)), y1: Math.max(...boxes.map(box => box.y1)),
        });
      } else {
        // Typed lines without OCR bounds still need to be searchable inside the page.
        const step = Math.min(16, height / (rows.length + 1));
        const y0 = step * (index + 1);
        place(words.join(" "), { x0: width * 0.05, x1: width * 0.95, y0, y1: y0 + step * 0.8 });
      }
    });
    page.pushOperators(endText());
  }
  return new Blob([new Uint8Array(await doc.save())], { type: "application/pdf" });
}
