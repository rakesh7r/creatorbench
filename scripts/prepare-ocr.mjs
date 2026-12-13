import { copyFile, mkdir } from "node:fs/promises";

// Tesseract's worker selects one LSTM core at runtime based on CPU support.
const output = new URL("../public/ocr/", import.meta.url);
const pdfOutput = new URL("pdf/", output);
await mkdir(pdfOutput, { recursive: true });
const assets = [
  "tesseract.js/dist/worker.min.js",
  "tesseract.js/dist/worker.min.js.LICENSE.txt",
  "tesseract.js-core/LICENSE",
  "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
  ...["", "simd-", "relaxedsimd-"].map(
    (variant) => `tesseract.js-core/tesseract-core-${variant}lstm.wasm.js`,
  ),
];
for (const asset of assets) {
  const source = new URL(`../node_modules/${asset}`, import.meta.url);
  await copyFile(source, new URL(asset.split("/").at(-1), output));
}

// PDF.js decodes JPEG 2000, JBIG2 and ICC color profiles from same-origin assets.
const pdfAssets = [
  "openjpeg.wasm",
  "openjpeg_nowasm_fallback.js",
  "jbig2.wasm",
  "jbig2_nowasm_fallback.js",
  "qcms_bg.wasm",
  "LICENSE_OPENJPEG",
  "LICENSE_PDFJS_OPENJPEG",
  "LICENSE_JBIG2",
  "LICENSE_PDFJS_JBIG2",
  "LICENSE_QCMS",
  "LICENSE_PDFJS_QCMS",
].map((name) => `pdfjs-dist/wasm/${name}`);
pdfAssets.push("pdfjs-dist/iccs/CGATS001Compat-v2-micro.icc");

for (const asset of pdfAssets) {
  const source = new URL(`../node_modules/${asset}`, import.meta.url);
  await copyFile(source, new URL(asset.split("/").at(-1), pdfOutput));
}
