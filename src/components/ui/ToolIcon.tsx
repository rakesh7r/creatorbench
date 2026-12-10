"use client";

import {
  AlignLeft,
  AppWindow,
  AudioWaveform,
  Blend,
  Briefcase,
  Calculator,
  CalendarRange,
  Captions,
  Clapperboard,
  Code2,
  Columns2,
  Crop,
  Eraser,
  FileStack,
  Film,
  Frame,
  Gauge,
  Image as ImageIcon,
  Images,
  Layers,
  Link2,
  ListVideo,
  Mail,
  MonitorPlay,
  Palette,
  PenTool,
  QrCode,
  Quote,
  Receipt,
  Scissors,
  ScrollText,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Type,
  VolumeX,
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
    case "eraser":
      return <Eraser size={size} className={className} strokeWidth={1.8} />;
    case "image":
      return <ImageIcon size={size} className={className} strokeWidth={1.8} />;
    case "images":
      return <Images size={size} className={className} strokeWidth={1.8} />;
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
    case "sparkles":
      return <Sparkles size={size} className={className} strokeWidth={1.8} />;
    case "audio-waveform":
      return <AudioWaveform size={size} className={className} strokeWidth={1.8} />;
    case "sliders-horizontal":
      return <SlidersHorizontal size={size} className={className} strokeWidth={1.8} />;
    case "monitor-play":
      return <MonitorPlay size={size} className={className} strokeWidth={1.8} />;
    case "smartphone":
      return <Smartphone size={size} className={className} strokeWidth={1.8} />;
    case "code-2":
      return <Code2 size={size} className={className} strokeWidth={1.8} />;
    case "captions":
      return <Captions size={size} className={className} strokeWidth={1.8} />;
    case "scissors":
      return <Scissors size={size} className={className} strokeWidth={1.8} />;
    case "pen-tool":
      return <PenTool size={size} className={className} strokeWidth={1.8} />;
    case "quote":
      return <Quote size={size} className={className} strokeWidth={1.8} />;
    case "qr-code":
      return <QrCode size={size} className={className} strokeWidth={1.8} />;
    case "briefcase":
      return <Briefcase size={size} className={className} strokeWidth={1.8} />;
    case "receipt":
      return <Receipt size={size} className={className} strokeWidth={1.8} />;
    case "columns-2":
      return <Columns2 size={size} className={className} strokeWidth={1.8} />;
    case "share-2":
      return <Share2 size={size} className={className} strokeWidth={1.8} />;
    case "app-window":
      return <AppWindow size={size} className={className} strokeWidth={1.8} />;
    case "blend":
      return <Blend size={size} className={className} strokeWidth={1.8} />;
    case "volume-x":
      return <VolumeX size={size} className={className} strokeWidth={1.8} />;
    case "clapperboard":
      return <Clapperboard size={size} className={className} strokeWidth={1.8} />;
    case "list-video":
      return <ListVideo size={size} className={className} strokeWidth={1.8} />;
    case "gauge":
      return <Gauge size={size} className={className} strokeWidth={1.8} />;
    case "link-2":
      return <Link2 size={size} className={className} strokeWidth={1.8} />;
    case "mail":
      return <Mail size={size} className={className} strokeWidth={1.8} />;
    case "calculator":
      return <Calculator size={size} className={className} strokeWidth={1.8} />;
    case "type":
      return <Type size={size} className={className} strokeWidth={1.8} />;
    case "file-stack":
      return <FileStack size={size} className={className} strokeWidth={1.8} />;
    case "calendar-kanban":
      return <CalendarRange size={size} className={className} strokeWidth={1.8} />;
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
