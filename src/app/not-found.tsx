import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AppLogo } from "@/components/ui/AppLogo";

export default function NotFound() {
  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col items-center justify-center px-5 py-24 text-center">
      <AppLogo size={36} className="mb-4" />
      <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-subtle">
        404 · Route not found
      </div>
      <h1 className="mt-2 text-[28px] font-extrabold tracking-display text-ink">
        This tool or page doesn&apos;t exist
      </h1>
      <p className="mt-2 text-[13.5px] text-ink-muted">
        Check the URL or jump back to the workbench overview to browse all local
        creator tools.
      </p>
      <Link
        href="/home"
        className="mt-6 inline-flex items-center gap-2 rounded-[9px] bg-butter px-4 py-2 text-[13px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover"
      >
        <ArrowLeft size={14} />
        <span>Back to Overview</span>
      </Link>
    </div>
  );
}
