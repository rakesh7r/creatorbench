# Implementation plan

## Shared setup

The parent owns package.json, pnpm-lock.yaml, pnpm-workspace.yaml, scripts/prepare-ocr.mjs, eslint.config.mjs, .gitignore, src/types/workbench.ts, src/data/tools.ts, tests/universal-drop.test.mjs and src/lib/universal-drop.ts. Register all three IDs and serve OCR assets from /ocr. Check universal drops and catalog membership. Each view is a default export accepting incomingPayload (IncomingPayload or null) and onRunComplete (() => void). Each slice has one distinct insertion in PAYLOAD_TOOL_MAP in src/components/tools/ToolViewRenderer.tsx using inline lazy imports. No other edits to shared files.

## Slice 1 · Bulk design (SC-1, SC-2, SC-3)

bulk-design-studio, src/components/tools/BulkDesignStudioToolView.tsx, src/lib/bulk-design-studio/index.ts, tests/bulk-design-studio.test.mjs and tests/browser/bulk-design-studio.spec.mjs. Register immediately after beautifier. Parse text into validated rows. Render a selected row and template to a canvas reused for PDF and ZIP output. Test CSV edge cases, ZIP names and generated documents.

## Slice 2 · Vector tracing (SC-1, SC-4, SC-5)

image-to-vector, src/components/tools/ImageToVectorToolView.tsx, src/lib/image-to-vector/index.ts, tests/image-to-vector.test.mjs and tests/browser/image-to-vector.spec.mjs. Register immediately after gif-maker. Turn decoded pixels and tracing settings into paths, recolor the result and serialize SVG. Check a synthetic raster in a real browser and inspect the exported XML.

## Slice 3 · OCR (SC-1, SC-6, SC-7)

ocr-studio, src/components/tools/OcrStudioToolView.tsx, src/lib/ocr-studio/index.ts, tests/ocr-studio.test.mjs and tests/browser/ocr-studio.spec.mjs. Register immediately after pdf-studio. Convert each page to image and positioned text, then export reviewed pages to PDF or TXT. Verify multi-page output with PDF.js and local recognition on a known sample.

## Verification

Each slice can add scoped styles and internal helpers under its own name. Run pnpm test, pnpm lint, pnpm build, pnpm exec tsc --noEmit and pnpm exec playwright test for the relevant browser specs. Inspect desktop and mobile, check file contents and repeat on integrated main.
