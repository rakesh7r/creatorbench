import type { NavSection, ToolCategoryId, ToolId } from "@/types/workbench";

const CATEGORY_PREFIX = "category:";

export function toolHref(toolId: ToolId): string {
  return `/tools/${toolId}`;
}

export function categoryHref(categoryId: ToolCategoryId): string {
  return `/category/${categoryId}`;
}

export function sectionToHref(section: NavSection): string {
  if (section === "overview") return "/";
  if (section === "recent") return "/recent";
  if (section === "favorites") return "/favorites";
  if (section === "shortcuts") return "/shortcuts";
  if (section.startsWith(CATEGORY_PREFIX)) {
    const categoryId = section.slice(CATEGORY_PREFIX.length) as ToolCategoryId;
    return categoryHref(categoryId);
  }
  return toolHref(section as ToolId);
}

export type ParsedWorkbenchRoute =
  | { kind: "overview" }
  | { kind: "recent" }
  | { kind: "favorites" }
  | { kind: "shortcuts" }
  | { kind: "category"; categoryId: string }
  | { kind: "tool"; toolId: string };

function normalizePathname(pathname: string): string {
  const withoutQuery = pathname.split(/[?#]/, 1)[0] ?? "";
  if (withoutQuery.length > 1 && withoutQuery.endsWith("/")) {
    return withoutQuery.slice(0, -1);
  }
  return withoutQuery || "/";
}

export function isStandaloneRoute(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  return normalized === "/x" || normalized.startsWith("/x/");
}

export function parseWorkbenchPathname(
  pathname: string
): ParsedWorkbenchRoute | null {
  const normalized = normalizePathname(pathname);

  if (normalized === "/") return { kind: "overview" };
  if (normalized === "/recent") return { kind: "recent" };
  if (normalized === "/favorites") return { kind: "favorites" };
  if (normalized === "/shortcuts") return { kind: "shortcuts" };

  const segments = normalized.split("/").filter(Boolean);
  if (segments.length === 2 && segments[0] === "tools") {
    return { kind: "tool", toolId: decodeURIComponent(segments[1]) };
  }
  if (segments.length === 2 && segments[0] === "category") {
    return { kind: "category", categoryId: decodeURIComponent(segments[1]) };
  }

  return null;
}

export function pathnameToSection(
  pathname: string,
  isValidTool: (id: string) => boolean,
  isValidCategory: (id: string) => boolean
): NavSection | null {
  const parsed = parseWorkbenchPathname(pathname);
  if (!parsed) return null;

  switch (parsed.kind) {
    case "overview":
    case "recent":
    case "favorites":
    case "shortcuts":
      return parsed.kind;
    case "category":
      return isValidCategory(parsed.categoryId)
        ? (`${CATEGORY_PREFIX}${parsed.categoryId}` as NavSection)
        : null;
    case "tool":
      return isValidTool(parsed.toolId) ? (parsed.toolId as ToolId) : null;
  }
}
