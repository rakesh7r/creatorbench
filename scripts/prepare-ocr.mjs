import { copyFile, mkdir } from "node:fs/promises";

// Tesseract's worker selects one LSTM core at runtime based on CPU support.
const output = new URL("../public/ocr/", import.meta.url);
await mkdir(output, { recursive: true });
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
