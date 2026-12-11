# Flagship Subscription-Killer Tools — Detailed Thread Handoff Prompts

> **Goal:** Build 3 deep, studio-grade, **100% browser-only** subscription-killer tools in 3 dedicated `antigravity / gemini-4-neon` (`thought_level: high`) worktree threads. Zero stubs, zero fake exports, zero thin checklists — every tool must work **end-to-end** on real local media files.

---

## Thread 1 Prompt — Auto-Caption Studio (`auto-caption-studio`)
**Replaces:** Submagic / Captions.ai ($20–$50/mo)  
**Branch:** `feat/auto-caption-studio` (worktree from local `main`)  
**Model:** `antigravity` → `gemini-4-neon` (`thought_level: high`)

### Copy-Paste / Handoff Prompt

```markdown
You are building a flagship, studio-grade, 100% local-first tool for LocalKit: **Auto-Caption Studio** (`auto-caption-studio`), designed to replace paid monthly subscriptions like **Submagic** and **Captions.ai** ($20–$50/mo).

### Quality Bar (Non-Negotiable)
- This must be a **complete, end-to-end working product**, NOT a mockup or stub.
- A creator must be able to drop any local vertical (9:16), square (1:1), or horizontal (16:9) video (MP4/MOV/WebM), click **Auto-Transcribe Locally**, see real Whisper word-level captions appear synced to the video, edit words/timing/highlight colors/emojis, preview real-time animated word-pop captions over playing video, and **export a real downloadable MP4 or WebM video with burned-in animated captions and original audio**, plus `.srt` / `.vtt` downloads.
- Zero server uploads, zero API keys, zero watermarks.

### Existing Repo Engines to Inspect & Reuse
Before writing code, inspect:
- `src/lib/video-editor/whisper-subtitles.ts` — reuse `decodeBlobTo16kMonoFloat32`, `isWhisperAbortError`, and follow its exact `@huggingface/transformers` WebGPU→WASM Whisper pipeline pattern (`Xenova/whisper-tiny.en` & `Xenova/whisper-base.en` with `return_timestamps: "word"`).
- `src/lib/video-editor/ffmpeg-export.ts` — see how `loadFfmpegSingleThread` and `mp4-muxer` / WebCodecs / FFmpeg.wasm are used in this repo.
- `src/components/tools/CaptionBurnerToolView.tsx` and `src/components/tools/ChapterBuilderToolView.tsx` — match LocalKit's exact visual design tokens (`bg-surface`, `bg-canvas`, `border-hairline`, `border-hairline-strong`, `bg-butter`, `text-butter-ink`, `text-ink`, `text-ink-muted`) and `{ onRunComplete?: () => void }` prop contract.

### Strict File Ownership (DO NOT edit any other files)
Create ONLY:
1. `src/lib/auto-caption-studio.ts` (and optional sub-modules inside `src/lib/auto-caption-studio/` if cleanly decomposed)
2. `src/components/tools/AutoCaptionStudioToolView.tsx` — exports `AutoCaptionStudioToolView({ onRunComplete }: { onRunComplete?: () => void })`
3. `tests/auto-caption-studio.test.mjs` — thorough `node --test` unit suite

DO NOT touch `src/types/workbench.ts`, `src/data/tools.ts`, or `src/components/WorkbenchApp.tsx`.

### Core End-to-End Architecture & Features

#### 1. Local Word-Level Transcription Engine
- Accept local video/audio (`MP4`, `MOV`, `WebM`) via drag-and-drop or file picker, plus an **Import Existing SRT/VTT** option (which auto-distributes word timings proportionally across cue duration so creators can also skip Whisper if they already have subtitles) and a **Load Interactive Demo** option (synthesized sample video + pre-timed word cues so anyone can test styles & export immediately).
- Run local Whisper (`Xenova/whisper-tiny.en` fast default, `Xenova/whisper-base.en` accurate option) with `return_timestamps: "word"`, live phase progress (`Decoding audio…`, `Downloading/caching model…`, `Transcribing…`), and real `AbortController` cancellation.
- Group raw timed words into punchy short-form **Caption Segments** (configurable 2–5 words per line, smart break on punctuation & pauses > 0.35s) while preserving exact per-word `{ id, text, start, end, emphasis?: "none" | "accent" | "alert", emoji?: string }` timestamps.

#### 2. Viral Animated Caption Presets (Canvas 2D Renderer)
Build a clean, deterministic, frame-accurate Canvas renderer `renderAnimatedCaptionFrame(ctx, width, height, currentTimeSec, segments, style)` supporting at least **6 authentic creator presets**:
1. **Hormozi Bold** — uppercase heavy sans, thick black stroke + hard drop shadow, active word pops in scale (`1.0 → 1.16` spring ease) and bright yellow/green highlight.
2. **Submagic Pill** — active word wrapped in a vibrant rounded pill box that slides/pops word-by-word, with optional auto-emoji above key words.
3. **MrBeast Impact** — chunky tilted/bouncy active-word pop with dual-color alternating emphasis.
4. **Karaoke Sweep** — smooth left-to-right color fill across words as they are spoken.
5. **Minimal Apple / Clean Glass** — translucent dark glass backdrop pill, crisp white typography, subtle active-word opacity/scale emphasis.
6. **Neon Glow** — high-contrast dark-scene caption with vibrant neon glow on the active word.
- Include **Auto-Emoji Suggester** (deterministic local keyword→emoji dictionary, e.g., money/dollar→💰, fire/viral→🔥, time/clock→⏱️, stop/warning→🚨, growth/chart→📈, idea→💡 — toggleable on/off and individually editable per word).
- Include **Style Controls**: Position Y% (draggable or slider + TikTok/Reels/Shorts safe-zone guide toggle), Font Size, Max Words Per Line (re-chunks live without re-transcribing!), Uppercase toggle, Primary/Active/Accent/Stroke colors, Shadow depth, and Animation Bounce intensity.

#### 3. Interactive Transcript & Word Timing Editor
- Click any word in the transcript list to seek the video straight to that word's timestamp.
- Inline edit any word's text, toggle its emphasis color (`none` / `accent` / `alert`), attach/remove an emoji, nudge segment start/end by `±0.05s`, split or merge segments, and undo/redo (`Cmd/Ctrl+Z`).
- Live synchronized preview: `<video>` + overlaid `<canvas>` running at `requestAnimationFrame` (or `requestVideoFrameCallback` when available) so the preview matches the exported video pixel-for-pixel.

#### 4. Real Video Export (Burned-In Captions + Audio)
- Render the full video with burned-in animated captions at original resolution (capped cleanly at 1080p for speed, with 720p fast option) and original audio:
  - Primary path: **Canvas + Web Audio capture → MediaRecorder WebM** (or **WebCodecs + `mp4-muxer` MP4** when `VideoEncoder` is available, with optional FFmpeg.wasm remux to `.mp4` for universal compatibility) with real progress bar, ETA, and Cancel button.
  - Also provide 1-click **Export `.srt`**, **Export `.vtt`**, and **Save/Load Project JSON**.
  - Call `onRunComplete?.()` on successful export and properly revoke all object URLs on unmount.

### Verification & Commit
1. Write comprehensive tests in `tests/auto-caption-studio.test.mjs` covering word-to-segment grouping, pause/punctuation splitting, active-word lookup & spring-pop interpolation math, SRT/VTT import with proportional word timing distribution, auto-emoji mapping, and SRT/VTT serialization.
2. Run `node --test tests/auto-caption-studio.test.mjs && pnpm lint && pnpm build` and fix any issues until all pass cleanly.
3. Commit cleanly on branch `feat/auto-caption-studio` with a conventional commit message.
```

---

## Thread 2 Prompt — Text-Based Video Editor & Filler-Word Cutter (`text-video-editor`)
**Replaces:** Descript ($24–$35/mo)  
**Branch:** `feat/text-video-editor` (worktree from local `main`)  
**Model:** `antigravity` → `gemini-4-neon` (`thought_level: high`)

### Copy-Paste / Handoff Prompt

```markdown
You are building a flagship, studio-grade, 100% local-first tool for LocalKit: **Text-Based Video Editor & Filler-Word Cutter** (`text-video-editor`), designed to replace **Descript** ($24–$35/mo).

### Quality Bar (Non-Negotiable)
- This must be a **complete, end-to-end working Descript-style editor**, NOT a fake text highlighter.
- A creator must be able to drop any local talking-head video or podcast recording (MP4/MOV/WebM), transcribe it locally via Whisper with word-level timestamps, **delete words/sentences or 1-click remove all filler words (`um`, `uh`, `like`, `you know`, `basically`, `actually`) and long dead-air silences**, immediately play back the video **seamlessly skipping all deleted ranges in real time**, and **export a real trimmed & stitched MP4 video (via `@ffmpeg/ffmpeg`)** with the deleted parts actually cut out — plus cleaned SRT/VTT/Transcript & EDL exports!
- Zero server uploads, zero monthly transcription-hour caps.

### Existing Repo Engines to Inspect & Reuse
Before writing code, inspect:
- `src/lib/video-editor/whisper-subtitles.ts` — reuse `decodeBlobTo16kMonoFloat32`, `isWhisperAbortError`, and follow its `@huggingface/transformers` Whisper word-timestamp pipeline (`Xenova/whisper-tiny.en` & `Xenova/whisper-base.en`).
- `src/lib/video-editor/ffmpeg-export.ts` — reuse `loadFfmpegSingleThread`, `throwIfAborted`, `isAbortError` to run real in-browser FFmpeg segment cutting & concatenation!
- `src/lib/silence-trimmer.ts` — see how LocalKit detects silence gaps from decoded PCM audio.
- `src/components/tools/ChapterBuilderToolView.tsx` — match LocalKit's visual design tokens (`bg-surface`, `bg-canvas`, `border-hairline`, `border-hairline-strong`, `bg-butter`, `text-butter-ink`, `text-ink`, `text-ink-muted`) and `{ onRunComplete?: () => void }` prop contract.

### Strict File Ownership (DO NOT edit any other files)
Create ONLY:
1. `src/lib/text-video-editor.ts` (and optional sub-modules inside `src/lib/text-video-editor/`)
2. `src/components/tools/TextVideoEditorToolView.tsx` — exports `TextVideoEditorToolView({ onRunComplete }: { onRunComplete?: () => void })`
3. `tests/text-video-editor.test.mjs` — thorough `node --test` unit suite

DO NOT touch `src/types/workbench.ts`, `src/data/tools.ts`, or `src/components/WorkbenchApp.tsx`.

### Core End-to-End Architecture & Features

#### 1. Local Transcription + Silence Detection Pipeline
- Drag-and-drop local video (`MP4`, `MOV`, `WebM`) or audio (`WAV`, `MP3`, `M4A`), plus an **Import Transcript JSON/SRT** fallback and a **Load Demo Project** mode (synthesizes a short playable demo clip + realistic transcript with `um`/`uh`/pauses so users can test editing & export immediately).
- Decode audio once with `decodeBlobTo16kMonoFloat32` and run:
  1. Local Whisper word-level transcription (`tiny.en` / `base.en`) with real progress & cancel.
  2. Automatic **Dead-Air Silence Gap** detection between words (configurable threshold: `> 0.6s`, `> 1.0s`, `> 1.5s`), inserted inline into the transcript as interactive `[⏸ 1.4s pause]` chips!
  3. Automatic **Filler-Word Tagging** (`um`, `uh`, `umm`, `uhh`, `er`, `ah`, `you know`, `i mean`, `basically`, `literally`, `sort of`, `kind of`, plus custom user-defined filler list) highlighted with subtle amber pills.

#### 2. True Edit-by-Text Engine (Non-Destructive Cut List)
- Every word and silence gap is a token `{ id, kind: "word" | "silence", text, start, end, deleted: boolean, isFiller: boolean }`.
- Editing actions (all non-destructive with full **Undo / Redo** stack):
  - Click any word/silence to seek; double-click or press `Backspace`/`Delete` to toggle cut (struck-through & dimmed, never lost — click again to restore!).
  - Click-and-drag or Shift+click to select a phrase/sentence and **Cut Selection** or **Restore Selection**.
  - **1-Click Cleanup Bar**:
    - `Remove All Filler Words (N)` — cuts all detected fillers with smart padding (`±0.03s` guard so adjacent syllables aren't clipped).
    - `Shorten All Silences > X.Xs` — trims long pauses down to a natural `0.25s` breath instead of robotic zero-gap jump cuts.
    - `Restore All Cuts`.
- Pure **Keep-Range Compiler** `compileKeepRanges(tokens, totalDuration, options)`:
  - Merges contiguous kept tokens into clean `[start, end]` video segments, merges tiny gaps `< 0.08s` to avoid micro-stutters, computes exact **Original Duration → Edited Duration → Time Saved (sec & %)**, and builds an exact **Edited-Timeline ↔ Source-Timeline** timestamp mapper (for remapped SRT/VTT export!).

#### 3. Gapless Edited Video Playback Preview
- Toggle **"Preview Edited Cut"** (default ON) vs **"Original Uncut"**:
  - While playing in Edited mode, a tight `requestAnimationFrame` loop monitors `video.currentTime`; the instant playback enters a deleted range, it seamlessly jumps to the start of the next kept segment!
  - Live auto-highlighting of the currently spoken word in the transcript + visual timeline strip below the player showing green kept segments vs. red cut segments.

#### 4. Real Stitched MP4 Export via FFmpeg.wasm
- Build a real `filter_complex` trim+concat FFmpeg command (`trim=start=...:end=...,setpts=PTS-STARTPTS` + `atrim=...,asetpts=PTS-STARTPTS` + `concat=n=K:v=1:a=1`) executed locally via `loadFfmpegSingleThread` so the exported `.mp4` (or `.wav`/`.mp3` for audio inputs) has **frame-accurate cuts and zero A/V drift**!
- Include real progress UI, Cancel button, and fallback/warning if >60 segments (batching cleanly).
- Also export **Remapped `.srt` / `.vtt`** (timestamps adjusted to the new edited video!), **Clean Text Transcript `.md`/`.txt`**, and **CMX 3600 `.edl`** (for Premiere/DaVinci Resolve editors!).
- Call `onRunComplete?.()` on export and clean up all object URLs / FFmpeg FS temp files.

### Verification & Commit
1. Write thorough unit tests in `tests/text-video-editor.test.mjs` covering filler-word detection (single + multi-word phrases like `"you know"`), silence-gap insertion, `compileKeepRanges` segment merging & breath padding, source-to-edited timestamp remapping for SRT, FFmpeg `filter_complex` builder, and EDL export formatting.
2. Run `node --test tests/text-video-editor.test.mjs && pnpm lint && pnpm build` and fix any issues until all pass cleanly.
3. Commit cleanly on branch `feat/text-video-editor` with a conventional commit message.
```

---

## Thread 3 Prompt — 3D Animated Device Mockup Video Studio (`device-mockup-3d-video`)
**Replaces:** Rotato / Shots.so Pro ($15–$29/mo)  
**Branch:** `feat/device-mockup-3d-video` (worktree from local `main`)  
**Model:** `antigravity` → `gemini-4-neon` (`thought_level: high`)

### Copy-Paste / Handoff Prompt

```markdown
You are building a flagship, studio-grade, 100% local-first tool for LocalKit: **3D Animated Device Mockup Video Studio** (`device-mockup-3d-video`), designed to replace **Rotato** and **Shots.so Pro** ($15–$29/mo).

### Quality Bar (Non-Negotiable)
- This must feel like a **genuine Apple-keynote-grade 3D launch video studio** running at 60fps completely offline in the browser — zero model downloads, zero server uploads, zero watermarks.
- A creator must be able to drop a **screenshot (PNG/JPG/WEBP) OR a real screen-recording video (MP4/WebM/MOV)** onto a realistic 3D-rendered device (iPhone 16 Pro, MacBook Pro, iPad Pro, or Floating macOS Browser Window), choose or customize **smooth keyframed 3D camera animations** (pitch, yaw, roll, zoom, pan, floating hover, glass sheen reflection, dynamic studio shadows), play/scrub the timeline in real time at 60fps, and **export a real 1080p/4K MP4 or WebM launch video** (plus crisp high-DPI PNG stills)!

### Existing Repo Engines to Inspect & Reuse
Before writing code, inspect:
- `src/lib/device-mockup.ts` and `src/components/tools/DeviceMockupToolView.tsx` — understand existing device finishes and avoid duplicating static-only code; this tool is a true **3D animated camera & video mockup studio**.
- `src/lib/video-editor/ffmpeg-export.ts` — see how `mp4-muxer` / WebCodecs / FFmpeg.wasm are used for clean MP4/WebM export.
- `src/components/tools/ChapterBuilderToolView.tsx` — match LocalKit's visual design tokens (`bg-surface`, `bg-canvas`, `border-hairline`, `border-hairline-strong`, `bg-butter`, `text-butter-ink`, `text-ink`, `text-ink-muted`) and `{ onRunComplete?: () => void }` prop contract.

### Strict File Ownership (DO NOT edit any other files)
Create ONLY:
1. `src/lib/device-mockup-3d-video.ts` (and optional sub-modules inside `src/lib/device-mockup-3d-video/` for 3D projection/mesh/shader math & keyframes)
2. `src/components/tools/DeviceMockup3dVideoToolView.tsx` — exports `DeviceMockup3dVideoToolView({ onRunComplete }: { onRunComplete?: () => void })`
3. `tests/device-mockup-3d-video.test.mjs` — thorough `node --test` unit suite

DO NOT touch `src/types/workbench.ts`, `src/data/tools.ts`, or `src/components/WorkbenchApp.tsx`.

### Core End-to-End Architecture & Features

#### 1. Real 3D Device & Studio Renderer (WebGL2 with Crisp 2D Perspective Fallback)
- Render true 3D hardware models with realistic depth/extruded chassis edges, metallic/titanium bevel highlights, dynamic glass screen reflection sweep, and grounded soft ambient/directional shadows:
  - **iPhone 16 Pro** (Natural Titanium, Black Titanium, Desert Titanium, Silver — with Dynamic Island, side buttons, extruded metallic frame)
  - **MacBook Pro** (Space Black, Silver — angled lid + metallic base deck + subtle keyboard recess + notch)
  - **iPad Pro** (Space Black, Silver — thin extruded bezel)
  - **Floating Glass Browser Window** (macOS traffic-light titlebar, frosted frame, 3D depth shadow)
- Support **both Image textures (PNG/JPG/WEBP) AND Live Video textures (MP4/WebM/MOV)** mapped cleanly onto the 3D screen (with aspect cover/contain fit and synced video playback during preview & export!). Include a crisp built-in **Interactive Demo UI** so the studio looks breathtaking the second it opens.

#### 2. Keyframeable 3D Camera Motion Presets & Timeline
- Implement a clean, pure **3D Keyframe Interpolation Engine** (`evaluateCameraAtTime(keyframes, tSec)`) with smooth cubic-bezier / spring easing (`easeInOutCubic`, `easeOutExpo`, `springSmooth`) across `{ rotX, rotY, rotZ, scale, posX, posY, lightSweep }`:
- Ship **8 signature Rotato-style animation presets**:
  1. **Apple Keynote Reveal** (dramatic angled low-angle swoop into crisp front hero)
  2. **Hero Orbit Pan** (smooth continuous 3D left-to-right showcase orbit)
  3. **Floating Levitate** (subtle weightless 3D breathing hover for landing page loops)
  4. **Dramatic Spin-In** (fast eased 180°/360° reveal into steady focus)
  5. **Feature Zoom-In** (hero view → smooth push-in zoom toward upper/center UI detail)
  6. **Isometric Glide** (sleek 45° isometric slide across canvas)
  7. **Side-by-Side Tilt** (editorial showcase tilt for social launch posts)
  8. **Custom Keyframes** (user can drag-orbit the 3D preview directly with the mouse, click **"Set Start Pose"** / **"Set Mid Pose"** / **"Set End Pose"**, and scrub the timeline!)
- Configurable Duration (`3s`–`15s`, or auto-match uploaded video duration up to 30s) and Output Aspect Ratio (`16:9` 1920×1080 YouTube/X/ProductHunt, `9:16` 1080×1920 Reels/TikTok, `1:1` 1080×1080, `4:5` 1080×1350).

#### 3. Studio Backdrop, Typography & Lighting
- Backdrops: Curated **Mesh Gradients**, **Solid Studio Dark/Light**, **Transparent Alpha** (for dropping into video editors!), or **Custom Uploaded Backdrop Image** + subtle film grain & studio floor reflection toggle.
- Optional **Animated Title Overlay** (kicker badge + bold headline + subtitle that fades/slides in cleanly alongside the 3D device for instant Product Hunt / X launch videos).
- Interactive drag-to-orbit camera right on the canvas + zoom wheel + Reset View.

#### 4. Real 60fps Video & High-DPI Still Export
- **Deterministic Offline Frame-by-Frame Video Export**:
  - Primary path: **WebCodecs (`VideoEncoder` H.264) + `mp4-muxer`** stepping frame-by-frame at exact `30fps` or `60fps` (seeking uploaded video texture frame-by-frame if a video is loaded!) → produces a silky-smooth, zero-dropped-frame `.mp4` even on complex 3D scenes!
  - Automatic graceful fallback to **Canvas `captureStream` + MediaRecorder `.webm`** if WebCodecs is unavailable in the browser.
  - Real progress bar (`Rendering frame 142 / 300…`), Cancel button, and downloadable `.mp4`/`.webm` + **Export 4K/2K PNG Still** + **Save/Load Preset JSON**.
  - Call `onRunComplete?.()` on export and clean up WebGL/video resources on unmount.

### Verification & Commit
1. Write thorough unit tests in `tests/device-mockup-3d-video.test.mjs` covering easing functions, multi-keyframe camera interpolation (`evaluateCameraAtTime`), preset validity (all 8 presets), 3D projection/transform math, aspect-ratio export dimensions, and JSON preset serialization.
2. Run `node --test tests/device-mockup-3d-video.test.mjs && pnpm lint && pnpm build` and fix any issues until all pass cleanly.
3. Commit cleanly on branch `feat/device-mockup-3d-video` with a conventional commit message.
```
