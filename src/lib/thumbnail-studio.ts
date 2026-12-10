export interface CapturedFrame {
  id: string;
  dataUrl: string;
  timeSeconds: number;
  width: number;
  height: number;
}

export interface ThumbnailVariant {
  id: "A" | "B";
  title: string;
  imageUrl: string | null;
  duration: string;
}

export type FeedPreviewMode = "home" | "mobile" | "sidebar";

export interface CompetitorVideo {
  id: string;
  title: string;
  channel: string;
  views: string;
  age: string;
  duration: string;
  accentFrom: string;
  accentTo: string;
  badgeText: string;
}

export const COMPETITOR_FEED_VIDEOS: CompetitorVideo[] = [
  {
    id: "comp-1",
    title: "I Rebuilt My Entire Desk Setup for Faster Video Editing",
    channel: "Studio Craft",
    views: "184K views",
    age: "3 days ago",
    duration: "14:22",
    accentFrom: "#1E293B",
    accentTo: "#0F172A",
    badgeText: "DESK TOUR",
  },
  {
    id: "comp-2",
    title: "Why 90% of YouTube Intros Lose Viewers in 15 Seconds",
    channel: "Retention Lab",
    views: "412K views",
    age: "1 week ago",
    duration: "11:08",
    accentFrom: "#3B1D14",
    accentTo: "#1B110E",
    badgeText: "HOOK DATA",
  },
  {
    id: "comp-3",
    title: "Lighting a Tiny Bedroom Like a $50,000 Film Set",
    channel: "Frame & Focal",
    views: "96K views",
    age: "5 days ago",
    duration: "09:45",
    accentFrom: "#152922",
    accentTo: "#0C1713",
    badgeText: "ONE LIGHT",
  },
];

export function formatVideoTimestamp(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe % 1) * 10);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(
    2,
    "0"
  )}.${tenths}`;
}

export function captureVideoFrame(video: HTMLVideoElement): CapturedFrame {
  const width = video.videoWidth || 1280;
  const height = video.videoHeight || 720;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable.");
  ctx.drawImage(video, 0, 0, width, height);

  return {
    id: `frame-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    dataUrl: canvas.toDataURL("image/png"),
    timeSeconds: video.currentTime,
    width,
    height,
  };
}

export interface TitleFitReport {
  chars: number;
  desktopSafe: boolean;
  mobileSafe: boolean;
  hint: string;
}

export function analyzeTitleFit(title: string): TitleFitReport {
  const chars = title.trim().length;
  const desktopSafe = chars <= 60;
  const mobileSafe = chars <= 48;

  if (chars === 0) {
    return {
      chars: 0,
      desktopSafe: true,
      mobileSafe: true,
      hint: "Enter a video title to check truncation",
    };
  }
  if (mobileSafe) {
    return {
      chars,
      desktopSafe: true,
      mobileSafe: true,
      hint: "Crisp — fits fully on mobile & desktop",
    };
  }
  if (desktopSafe) {
    return {
      chars,
      desktopSafe: true,
      mobileSafe: false,
      hint: "Fits desktop, may truncate near end on mobile",
    };
  }
  return {
    chars,
    desktopSafe: false,
    mobileSafe: false,
    hint: "Too long — front-load key words before 48 chars",
  };
}
