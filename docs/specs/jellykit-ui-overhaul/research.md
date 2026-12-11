# Research — JellyKit UI Overhaul (`jellykit-ui-overhaul`)

## 1. JellyKit Reference Findings (Crawled via T3 Browser)
Primary source: `https://jellykit.site/` (homepage, `/social/` category hub, `/tools/screenshot-studio/` tool stage).

- **Surface & elevation hierarchy:** Subtle 3-step surface ladder (`paper` canvas → `surface` card → `surface-2` elevated), generous radii (`14px` cards, `10px` buttons/pills, `6px` badges), soft ambient shadows (`0 1px 2px rgba(0,0,0,0.25), 0 6px 18px rgba(0,0,0,0.28)`), hairline borders (`rgba(255,255,255,0.09)`).
- **Color rule (user constraint):** Preserve LocalKit's warm terracotta/canvas color palette (`--canvas: #110f0e`, `--surface: #191614`, `--surface-elevated: #221e1b`, `--accent-butter: #df8457`, `--status-sage: #a9ba8a`, and existing light mode tokens in `src/app/globals.css`), while adding muted **category pastel tokens** for category badges, active sidebar category rows, and category hub hero tints.
- **Typography:** Bold editorial contrast (`56px` / `800` hero `h1` with tight tracking, `36–44px` / `800` section headings, `16–21px` bold card titles, monospace tabular counts & shortcuts).
- **Sidebar (`248px`):** Sticky search trigger (`⌘K`), utility links (`Home`, `Recent`, `Favorites`, `Shortcuts`), then category rows with pastel icon badges + counts. Expanding a category fills the row with its pastel accent (dark ink) and reveals **top 3 tools + `All N →`** (progressive disclosure instead of dumping every tool). Includes a desktop collapse toggle.
- **Homepage flow:**
  1. Hero + Universal **"Drop anything"** card
  2. **Quick actions** (compact 6×2 / 4×3 tile grid with pastel badges)
  3. **Recent tools** (2/3 width, subtle empty state) + **Favorites / Your tools** (1/3 width, star-pinned tools)
  4. **Most used** ranked list (`01`, `02`, `03`...)
  5. **Browse categories** directory cards (pastel icon top-left, count top-right, name bottom-left)
  6. **Category showcases** with featured cards
- **Category Hub views:** Clicking a category (or `All N →`) opens a dedicated category hub with a category-tinted hero banner (category number, title, description, tool count pill, `Everything runs locally` badge) + featured cards + full tool grid.
- **Tool workspace shell:** Minimal top bar (category pastel icon + category/tool 2-line title + Star favorite toggle + `Related` tools popover + `● Local` pill) + calm 1-line bottom status bar (`Runs in this browser · nothing uploaded`). Shared `ToolEmptyDropStage` component for file-based tools.

## 2. Current LocalKit Architecture (Audited by Gemini 4 Hydrogen)
Primary sources in `/Users/rakeshg/workspace/OSS/localkit`:
- **`src/components/WorkbenchApp.tsx`**: Manages `activeSection` (`NavSection`), `theme`, `locale`, in-memory `recents` (capped at 8), `commandOpen`, `settingsOpen`, drag-and-drop/paste routing, and conditional tool rendering. No URL sync or Favorites state yet.
- **`src/types/workbench.ts` & `src/data/tools.ts`**:
  - `NavSection = "overview" | "recent" | "shortcuts" | ToolId` (no `"favorites"` or category hub section yet).
  - `TOOL_CATEGORIES` has 13 entries (`top`, 11 domain categories, `deprecated`) with `{ id, label }` only (no icon, pastel accent, or description).
  - 45 active tools (`ACTIVE_TOOLS`) + 36 deprecated tools (`isDeprecatedTool`).
- **`src/components/layout/Sidebar.tsx` & `SidebarCategoryGroup.tsx`**: `w-[240px]`, expands categories via `src/lib/sidebar-categories.ts` (`useSyncExternalStore` + `localStorage`), dumps all tools in each expanded category.
- **`src/components/layout/TopBar.tsx`**: `h-12` breadcrumb + `Quick jump ⌘K` + locale selector + status pill + BuyMeACoffee + theme toggle + settings.
- **`src/components/home/HomeWorkspace.tsx` & `ToolTeaserShowcase.tsx`**: 2-col hero + 6-card featured bento + tabbed showcase.
- **`src/data/locales.ts`**: 4 locales (`en`, `es`, `de`, `ja`); `SecondaryViews.tsx` uses English copy directly.
- **Test invariants (`tests/top-category.test.mjs`)**:
  - `TOOL_CATEGORIES[0]` must remain `{ id: "top", label: "Top" }`.
  - `TOOL_CATEGORIES.at(-2)?.id === "templates-overlays"` and `TOOL_CATEGORIES.at(-1)` is `{ id: "deprecated", label: "Deprecated" }`.
  - No category may be empty; `ACTIVE_TOOLS.length + deprecated.length === TOOLS.length`.
  - Therefore, category visual metadata (icons, pastel colors, descriptions) should live in a dedicated `src/data/category-meta.ts` module to keep `TOOL_CATEGORIES` test invariants intact.
- **Verification commands (`package.json`)**: `pnpm lint`, `pnpm build`, and `node --test tests/*.test.mjs`.
