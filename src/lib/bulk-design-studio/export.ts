import { createStoredZip } from "../batch-image";
import type { Fields } from "./index";
import { drawDesign, encodeCanvas, type Design } from "./render";

export async function exportBatch(
  format: "zip" | "pdf", canvas: HTMLCanvasElement, records: Fields[], filenames: string[], design: Design,
  signal: AbortSignal, progress: (count: number) => void,
) {
  const pdf = format === "pdf" ? await (await import("pdf-lib")).PDFDocument.create() : null;
  const entries = [];
  let bytes = 0;
  for (const [i, record] of records.entries()) {
    signal.throwIfAborted();
    drawDesign(canvas, record, design);
    const blob = await encodeCanvas(canvas, pdf ? "image/jpeg" : "image/png");
    signal.throwIfAborted();
    bytes += blob.size;
    if (bytes > 250_000_000) throw new Error("This export exceeds 250 MB. Split the roster or use a smaller logo.");
    if (pdf) {
      const image = await pdf.embedJpg(await blob.arrayBuffer());
      const height = 720 * canvas.height / canvas.width;
      pdf.addPage([720, height]).drawImage(image, { width: 720, height });
    } else {
      entries.push({ filename: filenames[i], blob });
    }
    progress(i + 1);
  }
  signal.throwIfAborted();
  if (!pdf) return createStoredZip(entries, signal);
  return new Blob([new Uint8Array(await pdf.save())], { type: "application/pdf" });
}
