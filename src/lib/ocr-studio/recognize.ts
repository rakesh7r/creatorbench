import type { ScanPage } from "./index";

export interface ReviewPage extends ScanPage {
  pixelWidth: number;
  pixelHeight: number;
  original?: string;
  confidence?: number;
}

export type Progress = (message: string, fraction?: number) => void;

export async function recognize(
  pages: ReviewPage[], signal: AbortSignal, progress: Progress,
  complete: (index: number, page: ReviewPage) => void,
) {
  const { createWorker, OEM, PSM } = await import("tesseract.js");
  signal.throwIfAborted();
  const path = new URL("/ocr", location.origin).href;
  let index = 0;
  const report = (fraction: number) => {
    if (!signal.aborted) progress(`Reading page ${index + 1} of ${pages.length}`, (index + fraction) / pages.length);
  };
  // Tesseract doesn't settle pending recognition promises when a worker is terminated.
  const stopped = Promise.withResolvers<never>();
  const cancel = () => stopped.reject(signal.reason);
  signal.addEventListener("abort", cancel);
  const starting = createWorker("eng", OEM.LSTM_ONLY, {
    workerPath: `${path}/worker.min.js`, workerBlobURL: false, corePath: path, langPath: path,
    errorHandler: stopped.reject,
    logger: ({ status, progress }) => {
      if (status === "recognizing text") report(progress);
    },
  });
  try {
    const worker = await Promise.race([starting, stopped.promise]);
    await Promise.race([worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO }), stopped.promise]);
    for (; index < pages.length; index++) {
      const page = pages[index];
      if (page.original !== undefined) continue;
      signal.throwIfAborted();
      report(0);
      const { data } = await Promise.race([
        worker.recognize(page.image, {}, { text: true, blocks: true }), stopped.promise,
      ]);
      signal.throwIfAborted();
      const sx = page.width / page.pixelWidth;
      const sy = page.height / page.pixelHeight;
      const rows = (data.blocks ?? []).flatMap(block => block.paragraphs.flatMap(p => p.lines))
        .map(line => line.words.filter(word => word.text.trim()))
        .filter(words => words.length);
      const lines = rows.map(words => words.map(({ bbox }) => ({
        x0: bbox.x0 * sx, y0: bbox.y0 * sy, x1: bbox.x1 * sx, y1: bbox.y1 * sy,
      })));
      const text = rows.map(words => words.map(word => word.text.trim()).join(" ")).join("\n") || data.text.trim();
      complete(index, { ...page, lines, original: text, text, confidence: Math.round(data.confidence) });
    }
  } catch {
    throw new Error("Could not run English OCR. Retry, or reload to fetch the local recognition files.");
  } finally {
    signal.removeEventListener("abort", cancel);
    void starting.then(worker => worker.terminate(), () => {});
  }
}
