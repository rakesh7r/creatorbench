# LocalKit Creator Tools Roadmap (200–300 Tools Plan)

> **Vision:** Build the most comprehensive **100% local-first, privacy-first, zero-upload** creator utility workbench for YouTube, Instagram, X (Twitter), and TikTok creators — scaling from **38 shipped foundation tools** to **278+ tools** shipped iteratively in **batches of 20**.

---

## 1. Current Baseline & Scaling Architecture

| Milestone | Batch | Theme | Tools Added | Cumulative Total | Status |
| :--- | :--- | :--- | :---: | :---: | :--- |
| Foundation | Batch 0 | Core Visuals, Video/Audio, Publishing & Brand | 38 | **38** | Shipped |
| Wave 1 | Batch 1 | YouTube, Instagram, X & TikTok Daily Utilities | 20 | **58** | **Shipped (`ddc137c`)** |
| Wave 1 | Batch 2 | YouTube Production, Packaging & Growth Deep-Dive | 20 | **78** | **Shipped (`6fa8522`)** |
| **Next Up** | **Batch 3** | **Instagram Reels, Stories, Carousels & Grid Mastery** | **20** | **98** | **In Progress (Detailed Below)** |
| Wave 1 | Batch 4 | TikTok & Short-Form Video Velocity | 20 | 118 | Planned |
| Wave 1 | Batch 5 | X (Twitter) & Text-First Distribution | 20 | 138 | Planned |
| Wave 2 | Batch 6 | Video Editing, Motion & Graphic Micro-Tools | 20 | 158 | Planned |
| Wave 2 | Batch 7 | Audio, Podcast & Voiceover Utilities | 20 | 178 | Planned |
| Wave 2 | Batch 8 | Image, Collage & Thumbnail Power Tools | 20 | 198 | Planned |
| Wave 3 | Batch 9 | Creator Business, Sponsors & Monetization | 20 | 218 | Planned |
| Wave 3 | Batch 10 | Audience, SEO, Copy & Content Repurposing | 20 | 238 | Planned |
| Wave 3 | Batch 11 | Livestreaming, OBS & Community Assets | 20 | 258 | Planned |
| Wave 3 | Batch 12 | Automation, Packaging & Asset Ops | 20 | **278** | Planned |

### Architectural Principles for Scaling to 200–300 Tools
1. **100% Client-Side & Local-First:** All processing runs via HTML5 Canvas, Web Audio API, `@ffmpeg/ffmpeg` (FFmpeg.wasm), `pdf-lib`, `gifenc`, and local browser storage (`localStorage` / `IndexedDB`). Zero uploads, zero API keys required.
2. **Decoupled Core Logic (`src/lib/<tool>.ts`) + UI (`src/components/tools/<Tool>ToolView.tsx`):** Pure, testable processing/formatting functions separated from React view components.
3. **Platform-Aware Discovery:** As the catalog grows past 60+ tools, add platform tags (`youtube`, `instagram`, `x`, `tiktok`, `cross-platform`) and quick filters alongside the 4 existing categories (`visuals`, `video-audio`, `publishing`, `brand`) so creators can filter by platform or workflow in the Command Palette and Home workspace.
4. **Execution Cadence:** Ship each batch of 20 in 4 focused sub-waves of 5 tools (e.g., YouTube 5 → Instagram 5 → TikTok 5 → X/Cross-Platform 5), verifying build, lint, and tests after each sub-wave.

---

## 2. Batch 1 Competitive & User Review Research

Before specifying Batch 1, we researched the top paid creator tools across YouTube, Instagram, TikTok, and X and synthesized recurring complaints from creator reviews so LocalKit's local-first tools beat them directly:

| Platform | Top Paid Competitors & Pricing | Recurring User Complaints / Pain Points | How LocalKit Batch 1 Wins |
| :--- | :--- | :--- | :--- |
| **YouTube** | VidIQ ($16–19/mo), TubeBuddy ($4–12/mo), Canva Pro ($15/mo), OpusClip (credit-based) | Aggressive AI upsells & credit burn on bad auto-cuts; clunky/dated extension UIs; "cookie-cutter" Canva templates; guessing banner safe zones across TV/desktop/mobile; tedious description/end-screen setup. | 100% local, zero-credit, zero-upload tools with exact pixel safe-zones (TV/desktop/tablet/mobile), manual focal-point & split-screen 9:16 reframing, and instant reusable channel presets. |
| **Instagram** | Preview App ($7–15/mo), Planoly ($14–16/mo), Later ($18–25/mo), Unfold ($3–4/mo), PanoSplit | Desktop feels like an afterthought (Preview); price hikes & bloated e-commerce UI (Planoly/Later); watermarked free tiers (Unfold); carousel splitters degrading image quality & IG's modern 3:4 grid crop chopping Reel cover titles. | Crisp desktop-first studio with lossless Canvas slicing, side-by-side 9:16 vs. 3:4/1:1 grid crop previews, and zero watermarks or subscriptions. |
| **TikTok / Shorts** | CapCut Pro, OpusClip, TinyPNG / online compressors, TikTok Creative Center | Major **CapCut ToS IP/copyright backlash** over uploading raw/client footage; previously free features paywalled; UI buttons obscuring captions/products; compression color-shift & banding on slideshows/videos. | 100% browser-local FFmpeg.wasm & Canvas processing (footage never leaves the creator's machine), unified TikTok/Reels/Shorts UI safe-zone checker, and platform-exact compression presets. |
| **X (Twitter)** | Typefully, Tweet Hunter (expensive), BlackMagic.so, Hypefury (dropped X) | Hypefury dropped X support; Tweet Hunter is pricey/bloated; Chrome extensions (BlackMagic) break on X DOM updates; creators still jump to external tools for 1500×500 banners & 2/3/4-image timeline grids. | Stable offline studio combining Typefully-grade distraction-free fold writing, BlackMagic-style high-contrast stat cards, and pixel-accurate banner/avatar & 2/3/4-image grid crop tools. |

---

## 3. Batch 1 Detailed Plan: 20 YouTube / Instagram / X / TikTok Daily Creator Utilities

Every tool in Batch 1 is designed to solve a recurring **daily or weekly bottleneck** for creators without overlapping the 38 tools already in `src/data/tools.ts`.

### A. YouTube Creator Utilities (5 Tools)

#### 1. YouTube Channel Banner & Safe-Zone Studio (`yt-channel-banner-studio`)
- **Category:** `visuals` | **Formats:** `PNG`, `JPG`, `2560×1440`
- **What it does:** Canvas designer locked to YouTube's `2560×1440` banner spec with toggleable live safe-zone guides for **Mobile/All Devices (`1546×423`)**, **Tablet (`1855×423`)**, **Desktop (`2560×423`)**, and **TV (`2560×1440`)**, plus a realistic channel header preview (light & dark mode) and automatic export compression under YouTube's 6 MB limit.
- **How creators use it day-to-day:** Refresh channel banners for new series, product launches, or upload-schedule updates without guessing whether handles, faces, or CTAs will get cropped off on mobile vs. desktop vs. smart TVs.

#### 2. YouTube End-Screen & Subscribe Card Studio (`yt-endscreen-template`)
- **Category:** `video-audio` | **Formats:** `MP4`, `WEBM`, `PNG`
- **What it does:** Build 16:9 static or animated (5–20s) outro slates with pixel-accurate YouTube End Screen element overlays (video cards, playlist box, circular subscribe button, link card) and export ready-to-drop 1080p video or transparent PNG overlays.
- **How creators use it day-to-day:** Drop a consistent, branded outro onto the end of every video so viewers are guided directly into the next binge-watch video and YouTube's clickable end-screen boxes align cleanly with the layout.

#### 3. YouTube Description, Credits & CTA Packager (`yt-description-builder`)
- **Category:** `publishing` | **Formats:** `YT`, `TXT`, `MD`
- **What it does:** Modular description composer with an exact **above-the-fold 2-line preview** (before `...more`), reusable local blocks (sponsor callout, affiliate disclosures, gear list, socials, newsletter CTA), chapter timestamp slot, live 5,000-character & tag counters, and saved channel templates.
- **How creators use it day-to-day:** Stop copy-pasting and manually editing old video descriptions on upload day; assemble a clean, compliant description with an optimized first 150 characters in under 60 seconds.

#### 4. Long-to-Short 9:16 Smart Reframer & Split-Screen (`yt-shorts-extractor`)
- **Category:** `video-audio` | **Formats:** `MP4`, `WEBM`, `9:16`
- **What it does:** Convert a 16:9 horizontal YouTube clip into a native 9:16 vertical Short/Reel/TikTok with three creator layouts: **focal-point crop & pan**, **blurred-backdrop letterbox**, or **stacked split-screen** (e.g., facecam crop on top + screen/gameplay/slides on bottom), rendered locally via Canvas/FFmpeg.
- **How creators use it day-to-day:** Turn one 10-minute YouTube video or podcast episode into 3–5 vertical Shorts right after export without rebuilding timelines in Premiere, Resolve, or CapCut.

#### 5. Video Script Pacing, Hook & Retention Auditor (`yt-retention-script-auditor`)
- **Category:** `publishing` | **Formats:** `SCRIPT`, `MD`, `PDF`
- **What it does:** Analyze a YouTube or Short-form script locally for **first-30s hook word count & timing**, estimated speaking runtime (adjustable WPM), filler-word/ramble highlights, pattern-interrupt spacing (flagging long unbroken talking blocks), visual/B-roll cue tags, and export a clean shooting cue sheet.
- **How creators use it day-to-day:** Stress-test and tighten a script *before* filming so the first 15–30 seconds hook viewers immediately and editors get clear B-roll cues.

---

### B. Instagram Creator Utilities (5 Tools)

#### 6. Instagram Profile Grid & Feed Aesthetic Simulator (`ig-grid-planner`)
- **Category:** `publishing` | **Formats:** `IG`, `4:5`, `3:4`
- **What it does:** Drag-and-drop upcoming photos, carousel covers, and Reel covers into a live 3-column Instagram profile grid mockup (supporting the modern 3:4 portrait grid crop and pinned-post badges) with light/dark mode, bio preview, and overall color-balance swatch strip.
- **How creators use it day-to-day:** Visually plan the next 6–12 posts and verify that new Reel covers and graphics harmonize with the existing profile grid before publishing.

#### 7. Seamless Instagram Carousel Panorama Splitter (`ig-panorama-splitter`)
- **Category:** `visuals` | **Formats:** `PNG`, `JPG`, `ZIP`
- **What it does:** Upload a wide photo, collage, or wide canvas graphic and slice it into 2–10 pixel-perfect seamless `4:5` (`1080×1350`) or `1:1` (`1080×1080`) slides with optional slide numbers, subtle swipe cues, edge-alignment preview, and 1-click ordered ZIP export.
- **How creators use it day-to-day:** Photographers, designers, and educators turn wide shots, timelines, or before/after spreads into high-retention seamless swipe carousels in seconds.

#### 8. Reels & TikTok Cover Frame + 3:4 Grid Cropper (`ig-reel-cover-studio`)
- **Category:** `visuals` | **Formats:** `PNG`, `9:16`, `3:4`
- **What it does:** Grab a frame from a local vertical video (or upload a still), style bold cover typography/badges, and preview **both** the full `9:16` Reel cover and the centered `3:4` / `1:1` profile-grid crop side-by-side before exporting.
- **How creators use it day-to-day:** Eliminate chopped-off headlines on the Instagram profile grid while keeping full-bleed 9:16 covers crisp in the Reels tab.

#### 9. Instagram Story Safe-Zone & Highlight Cover Kit (`ig-story-highlight-studio`)
- **Category:** `brand` | **Formats:** `PNG`, `9:16`, `ZIP`
- **What it does:** Two-mode Instagram Story toolkit: (1) preview any 9:16 Story graphic with exact top profile bar, bottom reply bar, and link-sticker placement safe zones; (2) batch-design matching circular Story Highlight icons/covers with consistent brand colors and export as a ZIP.
- **How creators use it day-to-day:** Verify that Story text, polls, and link stickers are never obscured by Instagram's UI chrome, and keep profile highlight circles polished and on-brand.

#### 10. Instagram Caption Formatter, Hook Fold & Hashtag Vault (`ig-caption-formatter`)
- **Category:** `publishing` | **Formats:** `IG`, `TXT`
- **What it does:** Write IG captions with an accurate mobile **`...more` fold preview** (feed vs. Reels), automatic clean line-break preservation, a local reusable Hashtag Vault (organized by niche pillar, 3–5 targeted tags per group), and character/mention counters.
- **How creators use it day-to-day:** Draft clean, scannable captions whose first line earns the tap to expand, without fighting Instagram's line-break collapsing or retyping niche hashtags every day.

---

### C. TikTok & Short-Form Video Utilities (5 Tools)

#### 11. TikTok / Reels / Shorts UI Safe-Zone Overlay Checker (`shortform-safezone-checker`)
- **Category:** `video-audio` | **Formats:** `MP4`, `PNG`, `9:16`
- **What it does:** Drop any 9:16 video or static frame and toggle pixel-accurate UI chrome overlays for **TikTok**, **Instagram Reels**, and **YouTube Shorts** (right-side engagement buttons, bottom caption/sound ticker, top nav/search bar) with a combined "universal safe zone" mode.
- **How creators use it day-to-day:** Run a 5-second visual check before publishing or sending a video to a brand sponsor to guarantee captions, faces, and product callouts are 100% unobstructed across all three vertical platforms.

#### 12. TikTok Photo Carousel & Beat-Synced Slideshow Builder (`tiktok-slideshow-maker`)
- **Category:** `video-audio` | **Formats:** `MP4`, `WEBM`, `ZIP`
- **What it does:** Turn 3–15 photos into either a TikTok Photo Mode carousel pack (`1080×1920` with consistent caption bars) or a smooth beat-paced vertical slideshow video with subtle Ken Burns motion, quick cuts, and a local audio track.
- **How creators use it day-to-day:** Rapidly produce high-save TikTok photo carousels, "photo dumps", and step-by-step tutorials without needing to record talking-head footage.

#### 13. Platform-Exact Video Compressor (`video-compressor-social`)
- **Category:** `video-audio` | **Formats:** `MP4`, `WEBM`
- **What it does:** Compress local videos in-browser via FFmpeg.wasm using one-click platform presets (**X 512MB / Crisp Feed**, **Instagram Reels 1080p30**, **TikTok 1080p60**, **Discord 10MB**, **Custom Target MB**) with live estimated bitrate and before/after size savings.
- **How creators use it day-to-day:** Shrink massive 4K/ProRes camera exports into clean, fast-uploading 1080p files that avoid aggressive platform re-compression artifacts and upload failures.

#### 14. 3-Second Hook & Cut-Pacing Analyzer (`hook-retention-timer`)
- **Category:** `video-audio` | **Formats:** `MP4`, `JSON`, `MD`
- **What it does:** Load a short-form draft, inspect the critical **0–3s hook window** frame-by-frame, tap to mark visual cuts/pattern interrupts along the timeline, calculate average shot length & cuts-per-minute, and export a timestamped tightening checklist.
- **How creators use it day-to-day:** Diagnose why a Short or TikTok feels slow, verify that visual motion happens within the first 1.5–3 seconds, and tighten flat stretches before posting.

#### 15. Video-to-Audio Extractor & Voiceover Track Swapper (`video-audio-extractor`)
- **Category:** `video-audio` | **Formats:** `WAV`, `MP3`, `MP4`
- **What it does:** Extract clean `WAV`/`MP3` audio from any local video, trim soundbites, mute/strip original video audio, or mux a clean local voiceover/music track onto a video clip using FFmpeg.wasm.
- **How creators use it day-to-day:** Strip noisy camera audio before adding a studio voiceover, pull audio from a viral TikTok/Reel to reuse in a podcast or audiogram, or quickly replace background music.

---

### D. X (Twitter) & Cross-Platform Creator Utilities (5 Tools)

#### 16. X Profile, Header Banner & Bio Funnel Simulator (`x-profile-banner-simulator`)
- **Category:** `visuals` | **Formats:** `PNG`, `1500×500`, `X`
- **What it does:** Design a `1500×500` X header banner with live **circular avatar overlap safe zones** (desktop & mobile), test your 160-character bio + link + pinned-post hook together, and preview in Light, Dim, and Lights-Out themes.
- **How creators use it day-to-day:** Treat their X profile like a landing page — optimizing header, avatar, bio, and pinned post together so traffic from viral replies and threads converts into followers and newsletter signups.

#### 17. X 2/3/4-Image Grid & Click-to-Expand Crop Studio (`x-media-grid-composer`)
- **Category:** `visuals` | **Formats:** `PNG`, `JPG`, `ZIP`
- **What it does:** Upload 1–4 images and preview the exact X timeline grid layout (single `16:9`, 2-up `7:8`, 3-image asymmetric, 4-image `2×2`), adjust focal crops per slot, and export pre-cropped images so nothing important gets awkwardly sliced in the feed.
- **How creators use it day-to-day:** Publish multi-image product launches, design showcases, and visual breakdowns on X with clean feed composition and zero awkward auto-crops.

#### 18. X Long-Form Post, Article & Hook-Fold Previewer (`x-longform-formatter`)
- **Category:** `publishing` | **Formats:** `X`, `TXT`, `MD`
- **What it does:** Draft standard (280-char) or X Premium long-form posts (up to 25,000 chars) with an exact **`Show more` fold line preview**, scannability/line-length meter, rhythm/whitespace checker, and one-click formatted copy.
- **How creators use it day-to-day:** Perfect the opening 2–3 lines above the `Show more` fold (a high-weight engagement signal on X) and structure long posts so mobile readers actually finish them.

#### 19. Viral Metric, Comparison & Stat Card Studio (`social-stat-chart-card`)
- **Category:** `visuals` | **Formats:** `PNG`, `16:9`, `4:5`, `1:1`
- **What it does:** Turn raw numbers (growth milestones, A/B test wins, before/after KPIs, mini bar/line sparklines, comparison tables) into crisp, high-contrast branded data cards sized for X, Instagram, and YouTube Community posts.
- **How creators use it day-to-day:** "Build in public" creators, indie founders, and educators turn raw analytics or lessons into bookmark-worthy visual posts in 60 seconds without opening Figma.

#### 20. Multi-Platform Post & Metadata Repurposer (`crosspost-caption-adapter`)
- **Category:** `publishing` | **Formats:** `YT`, `IG`, `X`, `TT`, `MD`
- **What it does:** Enter one core post idea/script summary and adapt it side-by-side into platform-native drafts with live limits and rules: **YouTube** (Title ≤100, Description ≤5000), **Instagram** (Hook + Caption ≤2200 + Tags), **TikTok** (Short hook + Caption ≤4000), and **X** (Punchy hook ≤280), then copy per platform or export a full launch pack (Markdown/JSON).
- **How creators use it day-to-day:** Ship one video or announcement across YouTube, Instagram, TikTok, and X in 2 minutes instead of rewriting metadata from scratch four separate times.

---

## 3. How Creators Leverage Batch 1 in a Daily Workflow

A typical creator shipping **1 YouTube video + 3 short-form clips + social promo** uses Batch 1 end-to-end without leaving LocalKit:

1. **Pre-Production (Scripting):** Paste the draft into **Script Pacing & Retention Auditor** (`yt-retention-script-auditor`) to tighten the 30-second hook and mark B-roll cues.
2. **YouTube Packaging:** Generate the outro with **YouTube End-Screen Studio** (`yt-endscreen-template`), assemble links/disclosures in **YouTube Description Packager** (`yt-description-builder`), and update channel art in **Channel Banner Studio** (`yt-channel-banner-studio`) when running a launch.
3. **Short-Form Repurposing:** Slice 16:9 highlights into 9:16 split-screens in **Long-to-Short Reframer** (`yt-shorts-extractor`), audit the first 3 seconds in **Hook & Cut-Pacing Analyzer** (`hook-retention-timer`), verify text placement in **UI Safe-Zone Checker** (`shortform-safezone-checker`), and compress cleanly in **Platform-Exact Video Compressor** (`video-compressor-social`).
4. **Instagram & TikTok Polish:** Build a matching **Reels Cover** (`ig-reel-cover-studio`), check profile aesthetics in **IG Grid Simulator** (`ig-grid-planner`), format the caption in **IG Caption Formatter** (`ig-caption-formatter`), or spin key takeaways into a **Panorama Carousel** (`ig-panorama-splitter`) and **TikTok Slideshow** (`tiktok-slideshow-maker`).
5. **X Distribution & Cross-Posting:** Turn key stats into a **Viral Stat Card** (`social-stat-chart-card`), align screenshots in **X Media Grid Composer** (`x-media-grid-composer`), polish the hook fold in **X Long-Form Previewer** (`x-longform-formatter`), and generate all 4 platform captions at once in **Multi-Platform Repurposer** (`crosspost-caption-adapter`).

---

## 4. Future Batches Outline (Batches 2–12 → 278 Total Tools)

Each future batch will be expanded into a full 20-tool specification right before implementation:

- **Batch 2 — YouTube Production & Growth Deep-Dive (20):** Community poll/image card studio, pinned comment CTA kit, B-roll shot-list planner, video title/thumbnail packaging matrix, mid-roll ad-break planner, YouTube podcast RSS/cover kit, collab/guest prep sheet, chapter-to-tweet converter, subscribe watermark (150×150) maker, playlist cover factory, sponsor read timer & script cards, etc.
- **Batch 3 — Instagram Reels, Stories & Grid Mastery (20):** Story poll/quiz/slider template builder, IG bio link & line-break designer, collage/moodboard 4:5 studio, Reels hook-text animator, carousel swipe-CTA footer pack, brand-color grid filter, IG DM/comment reply script bank, close-friends promo card maker, etc.
- **Batch 4 — TikTok & Short-Form Velocity (20):** Green-screen B-roll compositor, reaction/duet split-screen builder, kinetic word-pop hook title generator, TikTok comment-reply sticker overlay generator, auto-zoom/punch-in keyframer, countdown/listicle overlay maker, loop-seam checker, etc.
- **Batch 5 — X (Twitter) & Text-First Distribution (20):** X reply-guy/engagement hook library, thread-to-IG-carousel converter, tweet-to-video kinetic card, X Spaces promo card & schedule graphic, changelog/ship-log card maker, poll graphic builder, markdown-to-X-article formatter, etc.
- **Batch 6 — Video Editing & Motion Micro-Tools (20):** Lower-thirds & name-tag generator (transparent WebM/PNG), progress-bar video overlay burner, LUT/color-grade previewer, video-to-boomerang/reverse tool, video speed-ramp/timelapse maker, frame-rate/resolution inspector, screen-cursor spotlight zoomer, etc.
- **Batch 7 — Audio, Podcast & Voiceover Utilities (20):** LUFS loudness meter & normalizer, noise-gate/hum reducer, voiceover pacing & word-count estimator, podcast cover art (3000×3000) validator, show-notes & guest-bio packager, SFX/stinger trimmer, audio-format batch converter, stereo-to-mono vocal fixer, etc.
- **Batch 8 — Image, Collage & Thumbnail Power Tools (20):** Face-aware smart cropper, sticker-outline & drop-shadow cutout studio, duotone/pop-art thumbnail filter, perspective mockup warper, photo collage & bento-grid maker, meme/reaction template studio, DPI/print-size converter, color-replacement/tint tool, etc.
- **Batch 9 — Creator Business, Sponsors & Monetization (20):** Sponsorship brief & deliverable checklist, affiliate link & FTC disclosure kit, brand-deal pipeline tracker, sponsor proof-of-performance report builder (PDF), usage-rights & whitelisting fee calculator, creator quarterly tax/expense estimator, W-9/invoice bundle packager, etc.
- **Batch 10 — Audience, SEO, Copy & Repurposing (20):** Transcript-to-quotes/clips highlighter, blog-to-thread/carousel repurposer, SEO keyword & tag cluster organizer, CTA & lead-magnet cover mockup builder, A/B hook testing log, content pillar & idea backlog scorer, readability/grade-level checker, etc.
- **Batch 11 — Livestreaming, OBS & Community Assets (20):** OBS webcam frame & border builder, "Starting Soon / BRB / Ending" animated screen generator, Twitch/YouTube emote & badge multi-size exporter, stream schedule graphic maker, live lower-third ticker generator, Discord banner/server-icon kit, etc.
- **Batch 12 — Automation, Packaging & Asset Ops (20):** Multi-platform launch-bundle ZIP packager, brand-kit JSON exporter/importer (colors, fonts, logos across tools), batch file-renamer for creator shoots, video/audio codec & spec validator, offline preset vault & backup manager, etc.

---

## 5. Batch 1 Implementation Order (Sub-Waves)

Once approved, Batch 1 will be built in 4 clean sub-waves of 5 tools each:
1. **Wave 1A (YouTube — 5 tools):** `yt-channel-banner-studio`, `yt-endscreen-template`, `yt-description-builder`, `yt-shorts-extractor`, `yt-retention-script-auditor`
2. **Wave 1B (Instagram — 5 tools):** `ig-grid-planner`, `ig-panorama-splitter`, `ig-reel-cover-studio`, `ig-story-highlight-studio`, `ig-caption-formatter`
3. **Wave 1C (TikTok / Short-Form — 5 tools):** `shortform-safezone-checker`, `tiktok-slideshow-maker`, `video-compressor-social`, `hook-retention-timer`, `video-audio-extractor`
4. **Wave 1D (X & Cross-Platform — 5 tools):** `x-profile-banner-simulator`, `x-media-grid-composer`, `x-longform-formatter`, `social-stat-chart-card`, `crosspost-caption-adapter`

---

## 6. Batch 2 Competitive & Review Research (YouTube Production, Packaging & Growth)

| Paid Competitor | Pricing | Recurring User Complaints / Pain Points | How LocalKit Batch 2 Wins |
| :--- | :--- | :--- | :--- |
| **ThumbnailTest** | ~$29/mo | High overhead for solo/growing channels; low-impression videos stall out; external API workaround glitches. | Free, instant **3×3 Title × Thumbnail Packaging Matrix** (`yt-packaging-matrix`) to pre-test visual hierarchy before launching YouTube's native Test & Compare. |
| **CreatorHooks Pro** | Opaque / gated | Single-variable focus (titles only); opaque pricing; AI chat fatigue vs. direct browsable frameworks. | Offline browsable **Outlier Title Formula & Psychology Lab** (`yt-title-hook-formulas`) with 30+ viral frameworks, 60/70-char cutoff guards, and negative-constraint linting. |
| **Viewstats Pro** | ~$49.99/mo | Analytics-only ("tells you what works, doesn't build anything"); expensive for solo creators; mixed reviews (2.4–2.5/5). | Actionable production & channel audit utilities (`yt-channel-audit-scorecard`, `yt-ctr-rpm-calculator`, `yt-playlist-cover-factory`, `yt-subscribe-watermark`) that actually generate ready-to-upload assets. |
| **Manual Workflows** | Time sink | Reactive B-roll hunting; jarring sponsor reads; "ad roulette" mid-roll flags; forgotten pinned comments & community posts; messy 150×150 watermarks & square-vs-16:9 podcast art. | Dedicated zero-friction local studios for B-roll shot lists, 45–60s sponsor reads, non-disruptive mid-roll anchors, pinned comments, community polls, lower-thirds, progress bars, and transcript cleaning. |

### Batch 2 — 20 Tools (Waves 2A–2D)

- **Wave 2A — Packaging & CTR Testing (5):**
  1. `yt-packaging-matrix` — YouTube Title + Thumbnail Packaging Matrix & Test Planner
  2. `yt-title-hook-formulas` — YouTube Outlier Title Formula & Psychology Lab
  3. `yt-subscribe-watermark` — YouTube 150×150 Subscribe Watermark Designer
  4. `yt-playlist-cover-factory` — YouTube Series & Playlist Cover Art Factory
  5. `yt-podcast-cover-kit` — YouTube Video Podcast Cover (3000×3000 + 16:9) Packaging Kit
- **Wave 2B — Pre-Production & Scripting Ops (5):**
  6. `yt-broll-shotlist-planner` — Split-Column A-Roll / B-Roll Shot List & Storyboarder
  7. `yt-sponsor-read-studio` — Sponsor Integration Script, Timer & Mid-Roll Segue Studio
  8. `yt-midroll-ad-planner` — YouTube Mid-Roll Ad-Break & Natural Pause Planner
  9. `yt-guest-collab-prep` — Podcast Guest & Collab Prep Sheet Generator
  10. `yt-upload-checklist` — YouTube Pre-Publish QA & Upload Readiness Checklist
- **Wave 2C — Community, Engagement & Growth (5):**
  11. `yt-community-post-studio` — YouTube Community Post & Poll Graphic Studio
  12. `yt-pinned-comment-kit` — Pinned Comment CTA & Discussion Starter Packager
  13. `yt-chapter-to-social` — YouTube Chapters-to-Threads & Highlights Converter
  14. `yt-ctr-rpm-calculator` — YouTube CTR, AVD, RPM & Channel Revenue Modeler
  15. `yt-premiere-countdown-slate` — YouTube Premiere Countdown & Live-Chat Waiting Slate
- **Wave 2D — Post-Production & Channel Assets (5):**
  16. `yt-lower-third-generator` — Transparent Lower-Third & Callout Overlay Generator
  17. `yt-progress-bar-overlay` — Chapter Progress Bar & Reading-Timer Video Overlay
  18. `yt-transcript-cleaner` — YouTube Transcript & SRT Cleaner, Timestamp Stripper & Formatter
  19. `yt-tag-keyword-organizer` — YouTube Tag, Keyword & Topic Cluster Organizer
  20. `yt-channel-audit-scorecard` — YouTube Channel Packaging & Funnel Audit Scorecard

---

## 7. Batch 3 Competitive & Review Research (Instagram Reels, Stories, Carousels & Grid Mastery)

| Paid Competitor | Pricing / Model | Recurring User Complaints / Pain Points | How LocalKit Batch 3 Wins |
| :--- | :--- | :--- | :--- |
| **SCRL / Unfold** | Subscription | Export alignment drops & resolution loss; watermarked free tiers; subscription fatigue for editorial Story/Carousel layouts. | Crisp local Canvas **Story Collage Studio** (`ig-story-collage-studio`), **Photo Dump Polaroid/Mat Framer** (`ig-photo-border-framer`), and **3×1/3×2/3×3 Grid Puzzle Splitter** (`ig-grid-puzzle-splitter`) with zero watermarks. |
| **Mojo** | Subscription + upsells | Aggressive paywalls triggered only on export; watermarks; recognizable "cookie-cutter" animated templates. | Free local **Kinetic Reels Hook & Title Card Animator** (`ig-reels-hook-animator`) with customizable typography & transparent/studio WebM export. |
| **Tezza** | Subscription | Heavy mobile rendering lag, overheating, and app crashes when applying film grain/vintage effects; legacy pricing friction. | Fast desktop Canvas **35mm Film Grain, Vintage Dust & Color Grade Studio** (`ig-film-aesthetic-grade`) with instant batch export. |
| **PostNitro** | Subscription | Robotic/generic AI carousel layouts requiring heavy manual rewriting; narrow single-use utility. | Human-first **Carousel Hook/Body/CTA Script Architect** (`ig-carousel-script-architect`) + **Swipe-CTA Footer Packager** (`ig-swipe-cta-footers`). |
| **ManyChat** | Active-Contact scaling | Sudden bill spikes when a Reel goes viral; steep learning curve for mapping DM funnels. | Free local **Comment-to-DM Keyword Funnel Planner & Script Bank** (`ig-dm-funnel-planner`) + **Close Friends Promo Card Studio** (`ig-close-friends-cards`). |
| **Flick / Linktree** | Tiered SaaS | Bloated dashboards & price hikes when creators only need clean engagement/save benchmarks, SEO/hashtag mixes, and a fast bio-link page. | Lightweight local **Engagement & Save-Rate Benchmark Lab** (`ig-engagement-rate-calc`), **3×3 Hashtag & Alt-Text SEO Mixer** (`ig-hashtag-mix-generator`), and **Bio + Self-Contained HTML Link-in-Bio Builder** (`ig-bio-link-builder`). |

### Batch 3 — 20 Tools (Waves 3A–3D)

- **Wave 3A — Stories & Editorial Collages (5):**
  1. `ig-story-collage-studio` — Instagram Story Editorial Collage Studio (Film Strip & Scrapbook)
  2. `ig-story-poll-templates` — Interactive Story Poll, Quiz, Slider & Q&A Template Builder
  3. `ig-film-aesthetic-grade` — 35mm Film Grain, Vintage Dust & Color Grade Studio
  4. `ig-photo-border-framer` — Instagram Photo Dump Polaroid, Gallery Mat & 4:5 Framer
  5. `ig-close-friends-cards` — Close Friends & Broadcast Channel Promo Card Studio
- **Wave 3B — Carousels, Copy & Bio Funnel (5):**
  6. `ig-bio-link-builder` — Instagram Bio Optimizer & Link-in-Bio HTML Page Generator
  7. `ig-carousel-script-architect` — High-Retention Carousel Hook, Body & CTA Script Architect
  8. `ig-dm-funnel-planner` — Comment-to-DM Keyword Funnel & Script Bank
  9. `ig-swipe-cta-footers` — Carousel Swipe-CTA Footer & End-Slide Card Packager
  10. `ig-collab-post-planner` — Instagram Collab Post & Brand Tag Pitch Kit
- **Wave 3C — Reels Packaging & Visual Motion (5):**
  11. `ig-reels-hook-animator` — Kinetic Reels Hook & Title Card Animator
  12. `ig-reels-pacing-script` — Instagram Reels 30s/60s Hook-Value-CTA Script & Beat Sheet
  13. `ig-audio-trend-vault` — Reels Audio, B-Roll & Trend Swipe-File Vault
  14. `ig-grid-puzzle-splitter` — Instagram 3×1 / 3×2 / 3×3 Profile Grid Puzzle Splitter
  15. `ig-reel-caption-safe-preview` — Reels Subtitle & On-Screen Text Legibility Auditor
- **Wave 3D — Analytics, Monetization & Audit (5):**
  16. `ig-engagement-rate-calc` — Instagram Engagement Rate, Reach & Virality Benchmark Lab
  17. `ig-brand-deal-deliverables` — Instagram Brand Deal Deliverables & Usage-Rights Packager
  18. `ig-hashtag-mix-generator` — Instagram 3×3 Laddered Hashtag & SEO Alt-Text Mixer
  19. `ig-content-pillar-matrix` — Weekly Instagram Content Pillar & Format Mix Planner
  20. `ig-profile-conversion-audit` — Instagram Profile & Funnel Conversion Audit Scorecard
