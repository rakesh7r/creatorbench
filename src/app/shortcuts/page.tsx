import type { Metadata } from "next";
import { ShortcutsRouteView } from "@/components/home/RouteViews";

export const metadata: Metadata = {
  title: "Keyboard Shortcuts",
  description: "Jump straight into any creator tool with keyboard shortcuts.",
};

export default function ShortcutsPage() {
  return <ShortcutsRouteView />;
}
