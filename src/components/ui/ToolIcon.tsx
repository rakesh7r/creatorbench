"use client";

import {
  AlignLeft,
  AudioWaveform,
  Code2,
  Crop,
  Film,
  Frame,
  Image as ImageIcon,
  Layers,
  MonitorPlay,
  Palette,
  QrCode,
  ScrollText,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import type { IconName } from "@/types/workbench";

interface ToolIconProps {
  name: IconName;
  size?: number;
  className?: string;
}

export function ToolIcon({ name, size = 14, className }: ToolIconProps) {
  switch (name) {
    case "frame":
      return <Frame size={size} className={className} strokeWidth={1.8} />;
    case "crop":
      return <Crop size={size} className={className} strokeWidth={1.8} />;
    case "image":
      return <ImageIcon size={size} className={className} strokeWidth={1.8} />;
    case "palette":
      return <Palette size={size} className={className} strokeWidth={1.8} />;
    case "align-left":
      return <AlignLeft size={size} className={className} strokeWidth={1.8} />;
    case "shield-check":
      return <ShieldCheck size={size} className={className} strokeWidth={1.8} />;
    case "layers":
      return <Layers size={size} className={className} strokeWidth={1.8} />;
    case "scroll-text":
      return <ScrollText size={size} className={className} strokeWidth={1.8} />;
    case "film":
      return <Film size={size} className={className} strokeWidth={1.8} />;
    case "audio-waveform":
      return <AudioWaveform size={size} className={className} strokeWidth={1.8} />;
    case "monitor-play":
      return <MonitorPlay size={size} className={className} strokeWidth={1.8} />;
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
  const dims = size === "sm" ? "h-5 w-5 rounded-[4px]" : "h-7 w-7 rounded-[5px]";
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
