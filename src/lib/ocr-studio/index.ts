import type { Bbox } from "tesseract.js";

export function exportText(pages: { text: string }[]) {
  return new Blob([pages.map(page => page.text).join("\n\f\n")], { type: "text/plain;charset=utf-8" });
}

export interface ScanPage {
  image: Blob;
  width: number;
  height: number;
  text: string;
  lines: Bbox[][];
}

export async function exportPdf(pages: ScanPage[], signal?: AbortSignal) {
  const {
    PDFDocument, StandardFonts, beginText, endText, setFontAndSize, setTextMatrix,
    setCharacterSqueeze, setTextRenderingMode, showText, TextRenderingMode,
  } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Courier);
  const supported = new Set(font.getCharacterSet());
  for (const [number, { width, height, image, lines, text }] of pages.entries()) {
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
    rows.forEach((line, index) => {
      if (!line.trim()) return;
      const boxes = lines[index];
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
