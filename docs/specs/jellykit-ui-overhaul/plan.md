# Implementation Plan — JellyKit-Inspired Clean UI Overhaul (`jellykit-ui-overhaul`)

## Module Seams & Contracts
Following `codebase-design`:
- **`src/data/category-meta.ts`** — Single deep source of truth for category presentation (`getCategoryMeta(id)` → `{ index, icon, pastelBg, pastelFg, tintBg, description }`). Keeps `src/data/tools.ts` (`TOOL_CATEGORIES`) untouched so `tests/top-category.test.mjs` never breaks.
- **`src/lib/tool-favorites.ts`** — SSR-safe `useSyncExternalStore` store mirroring `src/lib/sidebar-categories.ts` (`getFavoritesSnapshot`, `getFavoritesServerSnapshot`, `subscribeFavorites`, `toggleFavoriteTool`, `isFavoriteTool`).
- **`src/types/workbench.ts`** — Extend `NavSection` with `"favorites"` and `` `category:${ToolCategoryId}` `` plus helper type guards (`isCategorySection`, `parseCategorySection`, `toCategorySection`).
- **`src/components/ui/ToolEmptyDropStage.tsx`** — Reusable calm empty-state drop/paste card parameterized by category tint, icon, title, subtitle, accept, and `onFiles`.

## Vertical Slices (Ordered & Disjoint for `orchestrate`)

### Slice 1 — Foundation: Tokens, Types, Category Meta & Favorites Store
- **Covers:** `SC-1`, `SC-2`, `SC-3`
- **Files (create/modify):**
  - Modify `src/app/globals.css` (keep exact color vars; add `--shadow-card`, `--shadow-card-hover`, `--radius-card: 14px`, `--radius-control: 10px`, `.bg-diag-stripes`)
  - Modify `src/types/workbench.ts` (add `"favorites"` and `` `category:${ToolCategoryId}` `` to `NavSection` + helper guards)
  - Create `src/data/category-meta.ts` (complete metadata for all 13 `ToolCategoryId`s)
  - Create `src/lib/tool-favorites.ts` (favorites persistence + store)
  - Create `tests/category-meta.test.mjs` and `tests/tool-favorites.test.mjs`
- **Verify:** `node --test tests/top-category.test.mjs tests/category-meta.test.mjs tests/tool-favorites.test.mjs`
- **Orchestrate routing:** Must commit on `main` (or finish first) before parallel UI slices because Slices 2–4 depend on these types/stores.

### Slice 2 — Sidebar Overhaul & TopBar / Status Bar Shell
- **Covers:** `SC-4`, `SC-6`
- **Files (modify):**
  - Modify `src/components/layout/Sidebar.tsx` (width `248px`, `Favorites` nav item with count, desktop collapse toggle, `10px`/`14px` radii)
  - Modify `src/components/layout/SidebarCategoryGroup.tsx` (pastel icon badge, pastel-filled active row, show top 3 tools + `All N →` button opening category hub)
  - Modify `src/components/layout/TopBar.tsx` (when on a tool: category pastel icon + 2-line Category/Tool title + Star favorite toggle + Related tools popover + `● Local` pill; when on Category Hub: `← Home | NN · Category`)
  - Create `src/components/layout/ToolStatusBar.tsx` (calm 1-line bottom status bar for tool views)
  - Modify `src/data/locales.ts` (add `navFavorites` key across `en`, `es`, `de`, `ja`)
- **Verify:** `pnpm lint` + `pnpm build`

### Slice 3 — Multi-Section Home, Category Hub, Favorites View & `ToolEmptyDropStage`
- **Covers:** `SC-5`, `SC-7`, `SC-8`
- **Files (create/modify):**
  - Create `src/components/ui/ToolEmptyDropStage.tsx` (reusable calm category-tinted drop/paste stage)
  - Create `src/components/home/CategoryHubView.tsx` (category-pastel-tinted hero banner with watermark icon, tool count pill, `Everything runs locally`, Featured 3-col cards, full tool grid with star toggle)
  - Modify `src/components/home/SecondaryViews.tsx` (add `FavoritesView` with star unpin + empty state; polish `RecentView` & `ShortcutsView` with `14px` cards)
  - Modify `src/components/home/HomeWorkspace.tsx` (Hero + Drop anything card → Quick actions grid → Recent (2/3) + Favorites (1/3) → Most used `01`–`10` → Browse categories directory cards)
- **Verify:** `pnpm lint` + `pnpm build`

### Slice 4 — Workbench Wiring & Integration Polish
- **Covers:** `SC-5`, `SC-6`, `SC-7`, `SC-9`, `SC-10`
- **Files (modify):**
  - Modify `src/components/WorkbenchApp.tsx` (wire `useSyncExternalStore` favorites, `favorites` & `category:*` views, Sidebar collapse state, `TopBar` favorite + related props, `ToolStatusBar` on tool views, and persist `recents` in `localStorage`)
- **Verify:** `node --test tests/*.test.mjs && pnpm lint && pnpm build`

## Global Verification Commands
```bash
node --test tests/*.test.mjs
pnpm lint
pnpm build
```
