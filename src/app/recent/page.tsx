import type { Metadata } from "next";
import { RecentRouteView } from "@/components/home/RouteViews";

const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "CreatorBench";

export const metadata: Metadata = {
  title: `Recent Tools — ${APP_NAME}`,
  description: "Tools you recently opened in this browser.",
};

export default function RecentPage() {
  return <RecentRouteView />;
}
