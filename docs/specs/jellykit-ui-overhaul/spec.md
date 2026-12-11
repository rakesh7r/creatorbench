# Spec — JellyKit-Inspired Clean UI Overhaul (`jellykit-ui-overhaul`)

## Problem & Target User
Creators visiting LocalKit currently land on a dense 2-column hero + tabbed grid where 45 tools are buried inside long expanding sidebar lists, with no Favorites, no dedicated Category Hubs, and inconsistent tool chrome. Adopting JellyKit's calm, editorial, progressive-disclosure shell—while preserving LocalKit's warm terracotta/canvas color identity—makes all 45 creator tools immediately discoverable and gives every workspace a clean, professional feel.

## Width vs. Depth Decision
**Wide foundation (Phase 1 of 3):** Overhaul the shared design tokens, navigation shell (Sidebar + TopBar + Status Bar), multi-section Home workspace, dedicated Category Hubs, Favorites persistence, and a reusable `ToolEmptyDropStage` component. Individual refactoring of all 45 tool views (Phase 2) and new creator tools (Phase 3) are deferred so Phase 1 stays cohesive, low-risk, and ships cleanly.

## In-Scope Features
1. **Design Tokens & Surface Polish:** Preserve existing warm dark/light palette (`--canvas`, `--surface`, `--surface-elevated`, `--accent-butter`, `--status-sage`), add soft elevation shadow tokens, generous radii (`14px` cards, `10px` controls), diagonal stripe empty-state utility, and a muted **Category Pastel** metadata map (`src/data/category-meta.ts`) without altering `TOOL_CATEGORIES` order/shape.
2. **Favorites & Recent Persistence:** `localStorage`-backed Favorites store (`src/lib/tool-favorites.ts`) with `useSyncExternalStore` (SSR-safe) + persisted Recent tools list, star toggle in TopBar and tool cards, and a dedicated **Favorites** nav view.
3. **JellyKit-Style Sidebar (`248px`):** Sticky `Search everything ⌘K`, utility links (`Home`, `Recent`, `Favorites`, `Shortcuts`), category rows with pastel icon badges + counts, active category row tinted with its pastel accent + **top 3 tools + `All N →`** link (instead of dumping long lists), plus desktop collapse/expand toggle.
4. **Minimal Tool TopBar & Status Footer:** Tool view header displays category pastel icon + 2-line title (`Category` / `Tool Name`) + Star favorite toggle + **Related Tools** popover + `● Local` sage pill, plus a calm 1-line bottom status bar (`Runs in this browser · nothing uploaded`).
5. **Multi-Section Scannable Home:**
   - Editorial Hero (bold `800` headline with terracotta highlight) + Universal **"Drop anything"** card
   - **Quick actions** (compact 6×2 / responsive tile grid of top creator tools)
   - **Recent tools** (2/3 width, diagonal-stripe empty state) + **Your tools / Favorites** (1/3 width)
   - **Most used** ranked list (`01`–`10`)
   - **Browse categories** directory cards (pastel icon, count, category name — clicking opens that Category Hub)
6. **Dedicated Category Hub Views:** Clicking any category in the Sidebar (`All N →` or category header) or on Home opens a Category Hub with a category-pastel-tinted hero banner (category index, title, description, tool count pill, `Everything runs locally`), Featured cards, and the full category tool grid.
7. **Reusable `ToolEmptyDropStage` Module:** A clean, category-tinted centered drop/paste stage component (`Drop or paste...`, `Choose file` + `⌘V`, `Your files stay on this device`) ready for Phase 2 tool adoption and demonstrated on `HomeWorkspace` / drop-ready tools.

## Non-Goals
- Changing LocalKit's core warm terracotta/canvas dark or light palette colors.
- Rewriting the internal business logic of the 45 individual tool views (Phase 2).
- Adding new creator tools (Phase 3).
- Adding server-side accounts, backend sync, or telemetry.

## Success Criteria
- **SC-1 (Palette preserved):** Dark and light `--canvas`, `--surface`, `--surface-elevated`, `--accent-butter`, and `--status-sage` values in `src/app/globals.css` remain intact, with new shadow/radius/stripe utilities added cleanly.
- **SC-2 (Category metadata seam):** `src/data/category-meta.ts` provides icon, pastel accent (`bg`, `fg`, `tint`), number index, and description for every `ToolCategoryId`, while `tests/top-category.test.mjs` continues to pass unchanged.
- **SC-3 (Favorites store):** `src/lib/tool-favorites.ts` supports toggling, listing, and persisting favorite `ToolId`s in `localStorage` via `useSyncExternalStore` with unit tests in `tests/tool-favorites.test.mjs`.
- **SC-4 (Sidebar progressive disclosure):** Expanding a category in `Sidebar` highlights it with its category pastel accent and renders at most 3 tools plus an `All N →` action that opens that category's Hub view; desktop sidebar can collapse/expand cleanly.
- **SC-5 (Favorites & Category Hub navigation):** `NavSection` supports `"favorites"` and `category:<ToolCategoryId>` hub views; clicking a category card on Home or `All N →` in Sidebar renders `CategoryHubView` with a category-tinted hero banner and all tools in that category.
- **SC-6 (Minimal Tool TopBar + Related + Status Bar):** When viewing any tool, `TopBar` shows the category pastel icon, 2-line Category/Tool title, working Star favorite button, working Related tools popover (same-category tools), and `● Local` pill; a calm 1-line bottom status bar appears in tool views.
- **SC-7 (Multi-section Home):** `HomeWorkspace` renders Hero + Drop anything card, Quick actions grid, Recent + Favorites split row, Most used ranked list (`01`–`10`), and Browse categories directory grid — all responsive on mobile and desktop.
- **SC-8 (Reusable `ToolEmptyDropStage`):** `src/components/ui/ToolEmptyDropStage.tsx` exists with a clean prop interface (`title`, `subtitle`, `accentTint`, `icon`, `accept`, `onFiles`, `pasteHint?`) and zero tool-specific coupling.
- **SC-9 (No regressions):** Existing drag-and-drop routing, `⌘K` command palette, theme toggle (dark/light), and locale switcher continue working with zero console/runtime errors.
- **SC-10 (Build & test green):** `node --test tests/*.test.mjs`, `pnpm lint`, and `pnpm build` all exit 0.
