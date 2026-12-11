import type { Metadata } from "next";
import { FavoritesRouteView } from "@/components/home/RouteViews";

const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "CreatorBench";

export const metadata: Metadata = {
  title: `Favorites — ${APP_NAME}`,
  description: "Your pinned local-first creator tools.",
};

export default function FavoritesPage() {
  return <FavoritesRouteView />;
}
