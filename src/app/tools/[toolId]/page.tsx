import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getToolById, TOOLS } from "@/data/tools";
import { ToolViewRenderer } from "@/components/tools/ToolViewRenderer";

export function generateStaticParams() {
  return TOOLS.map((tool) => ({ toolId: tool.id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ toolId: string }>;
}): Promise<Metadata> {
  const { toolId } = await params;
  const tool = getToolById(toolId);
  if (!tool) {
    return {
      title: "Tool Not Found",
    };
  }

  return {
    title: tool.name,
    description: tool.shortDesc,
  };
}

export default async function ToolPage({
  params,
}: {
  params: Promise<{ toolId: string }>;
}) {
  const { toolId } = await params;
  const tool = getToolById(toolId);

  if (!tool) {
    notFound();
  }

  return <ToolViewRenderer toolId={tool.id} />;
}
