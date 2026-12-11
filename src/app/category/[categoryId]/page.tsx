import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCategoryMeta } from "@/data/category-meta";
import { TOOL_CATEGORIES } from "@/data/tools";
import { CategoryRouteView } from "@/components/home/RouteViews";

const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "CreatorBench";

export function generateStaticParams() {
  return TOOL_CATEGORIES.map((category) => ({ categoryId: category.id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ categoryId: string }>;
}): Promise<Metadata> {
  const { categoryId } = await params;
  const category = TOOL_CATEGORIES.find((c) => c.id === categoryId);
  if (!category) {
    return {
      title: `Category Not Found — ${APP_NAME}`,
    };
  }

  const meta = getCategoryMeta(category.id);
  return {
    title: `${category.label} — ${APP_NAME}`,
    description: meta.description,
  };
}

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ categoryId: string }>;
}) {
  const { categoryId } = await params;
  const category = TOOL_CATEGORIES.find((c) => c.id === categoryId);

  if (!category) {
    notFound();
  }

  return <CategoryRouteView categoryId={category.id} />;
}
