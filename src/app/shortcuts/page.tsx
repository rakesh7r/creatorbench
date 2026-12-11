import type { Metadata } from "next";
import { ShortcutsRouteView } from "@/components/home/RouteViews";

const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "CreatorBench";

export const metadata: Metadata = {
  title: `Keyboard Shortcuts — ${APP_NAME}`,
  description: "Jump straight into any creator tool with keyboard shortcuts.",
};

export default function ShortcutsPage() {
  return <ShortcutsRouteView />;
}
