import type { Metadata } from "next";
import { FavoritesRouteView } from "@/components/home/RouteViews";

export const metadata: Metadata = {
  title: "Favorites",
  description: "Your pinned local-first creator tools.",
};

export default function FavoritesPage() {
  return <FavoritesRouteView />;
}
