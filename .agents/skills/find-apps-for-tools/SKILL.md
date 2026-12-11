---
name: find-apps-for-tools
description: Find paid subscription apps to replace as deep, browser-only LocalKit tools. Use when researching new tools to build, scouting subscription-killer ideas, or scoping the next flagship tool wave.
---

Identify high-value paid monthly-subscription apps that LocalKit can replace **100% browser-only, end-to-end, with zero backend**. Optimize for studio-grade depth, never high-volume thin utilities.

## Process

1. **Audit current capabilities**: read `src/data/tools.ts` and `package.json` to map shipped tools and available local engines (`@huggingface/transformers`, `@ffmpeg/ffmpeg`, `mp4-muxer`, WebCodecs, WebGL/Canvas, Web Audio, `pdf-lib`, `gifenc`).
2. **Hunt subscription fatigue**: search Reddit, Product Hunt, and creator/designer reviews for tools people pay **$10–$50/month** for and resent (credit burn, aggressive paywalls, export watermarks, ToS/privacy fears, paying monthly for occasional-use apps).
3. **Filter through the Quality Gate**: keep only candidates that satisfy every bar below.
4. **Rank by browser feasibility**: split the shortlist into **Tier 1 (Rock-Solid & Fast Today)** and **Tier 2 (Browser-Only With Real Caveats)** — state one-time model download sizes, WebGPU vs. WASM speed, and browser RAM limits candidly.
5. **Propose a focused wave**: present 5–8 ranked candidates and recommend **1–3 flagship tools** to spec deeply before spinning any implementation threads. Stop and wait for user selection.

## Quality Gate

Every recommended tool must:
- **Kill a real subscription**: directly replace a named paid SaaS/app ($10–$50/mo) with documented user pain.
- **Produce a real artifact end-to-end**: export real media or production files (MP4/WebM, WAV/MP3, high-res PNG/WebP, PDF, SRT/EDL, self-contained HTML) via real local processing — real rendering, encoding, DSP, or ML inference.
- **Run 100% client-side**: zero backend compute, zero API keys, zero file uploads (cached CDN ONNX weights are acceptable when disclosed).
- **Avoid catalog overlap**: fill a genuine gap in `src/data/tools.ts` rather than duplicating an existing tool.

## Output Format

Return two compact tables (**Tier 1** and **Tier 2**) with columns:
`Tool` | `Replaces ($/mo)` | `Local Browser Engine` | `Honest Caveats`

Follow with a 2-line recommendation of the top **1–3 tools** to build next, then ask the user which to spec and spin up.
