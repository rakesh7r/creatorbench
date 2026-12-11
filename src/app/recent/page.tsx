import type { Metadata } from "next";
import { RecentRouteView } from "@/components/home/RouteViews";

export const metadata: Metadata = {
  title: "Recent Tools",
  description: "Tools you recently opened in this browser.",
};

export default function RecentPage() {
  return <RecentRouteView />;
}
