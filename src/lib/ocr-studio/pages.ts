import type { Progress, ReviewPage } from "./recognize";

const maxEdge = 2600;

export async function fromCanvas(
  canvas: HTMLCanvasElement, width = canvas.width * 0.75, height = canvas.height * 0.75,
): Promise<ReviewPage> {
  const image = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve));
  if (!image) throw new Error("This page is too large to prepare. Try a smaller scan.");
  return { image, width, height, pixelWidth: canvas.width, pixelHeight: canvas.height, text: "", lines: [] };
}

export async function imagePage(image: Blob, rotate = false) {
  const bitmap = await createImageBitmap(image).catch(() => {
    throw new Error("Could not open this image. Choose a valid PNG, JPEG or WebP file.");
  });
  const canvas = document.createElement("canvas");
  try {
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    canvas.width = rotate ? h : w;
    canvas.height = rotate ? w : h;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (rotate) {
      ctx.translate(h, 0);
      ctx.rotate(Math.PI / 2);
    }
    ctx.drawImage(bitmap, 0, 0, w, h);
    return await fromCanvas(canvas, (rotate ? bitmap.height : bitmap.width) * 0.75, (rotate ? bitmap.width : bitmap.height) * 0.75);
  } finally {
    bitmap.close();
    canvas.width = canvas.height = 0;
  }
}

export async function loadPages(file: File, signal: AbortSignal, progress: Progress) {
  if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) return [await imagePage(file)];
  const { getDocument, GlobalWorkerOptions } = await import("pdfjs-dist");
  GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const pdfAssets = new URL("/ocr/pdf/", window.location.origin).href;
  const data = await file.arrayBuffer();
  signal.throwIfAborted();
  const task = getDocument({ data, wasmUrl: pdfAssets, iccUrl: pdfAssets });
  const cancel = () => { void task.destroy(); };
  signal.addEventListener("abort", cancel);
  const canvas = document.createElement("canvas");
  try {
    const pdf = await task.promise;
    const pages: ReviewPage[] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      signal.throwIfAborted();
      progress(`Preparing page ${i} of ${pdf.numPages}`, (i - 1) / pdf.numPages);
      const page = await pdf.getPage(i);
      const { width, height } = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(3, maxEdge / Math.max(width, height)) });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, viewport }).promise;
      pages.push(await fromCanvas(canvas, width, height));
      page.cleanup();
    }
    if (!pages.length) throw new Error();
    return pages;
  } catch (error) {
    throw new Error(error instanceof Error && error.name === "PasswordException"
      ? "This PDF is locked. Choose an unlocked copy."
      : "Could not read this PDF. Choose a valid, unlocked PDF or a page image.");
  } finally {
    signal.removeEventListener("abort", cancel);
    canvas.width = canvas.height = 0;
    if (!signal.aborted) await task.destroy();
  }
}
