"use client";

import { HomeWorkspace } from "@/components/home/HomeWorkspace";
import { CategoryHubView } from "@/components/home/CategoryHubView";
import {
  FavoritesView,
  RecentView,
  ShortcutsView,
} from "@/components/home/SecondaryViews";
import { useWorkbench } from "@/components/layout/WorkbenchContext";
import { toCategorySection, type ToolCategoryId } from "@/types/workbench";

export function OverviewRouteView() {
  const {
    strings,
    recentTools,
    favoriteTools,
    navigateToSection,
    openCommand,
    handleDropFiles,
    handleTryCreatorSample,
  } = useWorkbench();

  return (
    <HomeWorkspace
      strings={strings}
      recentIds={recentTools}
      favoriteIds={favoriteTools}
      onSelectTool={(id) => navigateToSection(id)}
      onSelectCategory={(catId) => navigateToSection(toCategorySection(catId))}
      onOpenRecent={() => navigateToSection("recent")}
      onOpenCommand={openCommand}
      onDropFiles={handleDropFiles}
      onTryCreatorSample={handleTryCreatorSample}
    />
  );
}

export function CategoryRouteView({
  categoryId,
}: {
  categoryId: ToolCategoryId;
}) {
  const { favoriteTools, handleToggleFavorite, navigateToSection } =
    useWorkbench();

  return (
    <CategoryHubView
      categoryId={categoryId}
      favoriteIds={favoriteTools}
      onToggleFavorite={handleToggleFavorite}
      onSelectTool={(id) => navigateToSection(id)}
    />
  );
}

export function RecentRouteView() {
  const { recentTools, navigateToSection } = useWorkbench();

  return (
    <RecentView
      recentIds={recentTools}
      onSelectTool={(id) => navigateToSection(id)}
    />
  );
}

export function FavoritesRouteView() {
  const { favoriteTools, handleToggleFavorite, navigateToSection } =
    useWorkbench();

  return (
    <FavoritesView
      favoriteIds={favoriteTools}
      onToggleFavorite={handleToggleFavorite}
      onSelectTool={(id) => navigateToSection(id)}
    />
  );
}

export function ShortcutsRouteView() {
  const { navigateToSection } = useWorkbench();

  return <ShortcutsView onSelectTool={(id) => navigateToSection(id)} />;
}
