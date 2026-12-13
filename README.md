This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Browser-only studios

| Route | Workflow | Downloads |
| --- | --- | --- |
| `/tools/bulk-design-studio` | Map CSV columns to a design and preview each record | PNG, PDF, ZIP |
| `/tools/image-to-vector` | Trace a raster logo in a local worker and change its colors | Editable SVG |
| `/tools/ocr-studio` | Recognize printed English in images or scanned PDFs and review the text | Searchable PDF, TXT |

Run `pnpm install --frozen-lockfile` before starting. Both `pnpm dev` and `pnpm build` copy the Tesseract worker, CPU-specific WebAssembly builds and English data from installed packages into `public/ocr/`. Include this generated directory when deploying the public assets. If you invoke Next directly, run `node scripts/prepare-ocr.mjs` first. OCR loads one compatible core and the language data on demand from the app's own origin. No document upload or API key is needed.

## Testing creator tools

Run `pnpm test` for the processing and catalog tests. Use `pnpm test:browser` for the Chrome workflows, including the media tests that generate short clips locally and inspect downloads with FFprobe. To exercise just the three studios, run `pnpm exec playwright test bulk-design-studio image-to-vector ocr-studio`.

Install Google Chrome and put `ffmpeg` and `ffprobe` on your PATH. The FFmpeg build needs libx264 and libvpx. The app fetches its WebAssembly encoder from jsDelivr on first use. The tests start Next.js on port 3288 unless you set `LOCALKIT_TEST_URL` to a running instance.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
