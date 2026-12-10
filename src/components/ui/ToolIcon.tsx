"use client";

import {
  Braces,
  GitCompare,
  Image as ImageIcon,
  KeyRound,
  Lock,
  ShieldOff,
} from "lucide-react";
import type { IconName } from "@/types/workbench";

interface ToolIconProps {
  name: IconName;
  size?: number;
  className?: string;
}

export function ToolIcon({ name, size = 14, className }: ToolIconProps) {
  switch (name) {
    case "image":
      return <ImageIcon size={size} className={className} strokeWidth={1.8} />;
    case "shield-off":
      return <ShieldOff size={size} className={className} strokeWidth={1.8} />;
    case "braces":
      return <Braces size={size} className={className} strokeWidth={1.8} />;
    case "key-round":
      return <KeyRound size={size} className={className} strokeWidth={1.8} />;
    case "lock":
      return <Lock size={size} className={className} strokeWidth={1.8} />;
    case "git-compare":
      return <GitCompare size={size} className={className} strokeWidth={1.8} />;
  }
}

interface PastelBadgeProps {
  icon: IconName;
  bg: string;
  fg: string;
  size?: "sm" | "md";
}

export function PastelBadge({
  icon,
  bg,
  fg,
  size = "sm",
}: PastelBadgeProps) {
  const dims = size === "sm" ? "h-5 w-5 rounded-[5px]" : "h-7 w-7 rounded-[7px]";
  const iconSize = size === "sm" ? 12 : 14;

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center ${dims}`}
      style={{ backgroundColor: bg, color: fg }}
    >
      <ToolIcon name={icon} size={iconSize} />
    </span>
  );
}
