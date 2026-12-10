export const FRAME_WIDTH = 1080;
export const FRAME_HEIGHT = 1920;
export type Platform = "tiktok" | "reels" | "shorts";
export type SafezoneMode = Platform | "universal";
export interface Rect { x: number; y: number; width: number; height: number }

// Conservative planning presets, not platform guarantees: UI varies by device and caption length.
export const PLATFORM_SPECS: Record<Platform, { label: string; safeZone: Rect; color: string }> = {
  tiktok: { label: "TikTok", safeZone: { x: 90, y: 200, width: 810, height: 1280 }, color: "#67e8f9" },
  reels: { label: "Instagram Reels", safeZone: { x: 65, y: 269, width: 835, height: 979 }, color: "#f0abfc" },
  shorts: { label: "YouTube Shorts", safeZone: { x: 90, y: 180, width: 810, height: 1260 }, color: "#fde68a" },
};
export const PLATFORMS: Platform[] = ["tiktok", "reels", "shorts"];
export const MODE_LABELS: Record<SafezoneMode, string> = {
  tiktok: "TikTok", reels: "Instagram Reels", shorts: "YouTube Shorts", universal: "Universal Safe Zone",
};

export function intersectRects(rects: readonly Rect[]): Rect {
  if (!rects.length) return { x: 0, y: 0, width: 0, height: 0 };
  const x = Math.max(...rects.map((r) => r.x));
  const y = Math.max(...rects.map((r) => r.y));
  return {
    x, y,
    width: Math.max(0, Math.min(...rects.map((r) => r.x + r.width)) - x),
    height: Math.max(0, Math.min(...rects.map((r) => r.y + r.height)) - y),
  };
}

export const UNIVERSAL_SAFE_ZONE = intersectRects(PLATFORMS.map((p) => PLATFORM_SPECS[p].safeZone));
export function getSafeZone(mode: SafezoneMode): Rect {
  return { ...(mode === "universal" ? UNIVERSAL_SAFE_ZONE : PLATFORM_SPECS[mode].safeZone) };
}

export function checkSafeZoneOverlap(rect: Rect, mode: SafezoneMode) {
  const safe = getSafeZone(mode);
  const valid = [rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) && rect.width > 0 && rect.height > 0;
  const intersection = valid ? intersectRects([rect, safe]) : { width: 0, height: 0 };
  const safeFraction = valid ? intersection.width * intersection.height / (rect.width * rect.height) : 0;
  return { isSafe: valid && safeFraction === 1, obscuredFraction: 1 - safeFraction };
}

export function previewToFrame(x: number, y: number, previewWidth: number, previewHeight: number) {
  if (![x, y, previewWidth, previewHeight].every(Number.isFinite) || previewWidth <= 0 || previewHeight <= 0) {
    throw new Error("Preview dimensions must be positive and coordinates finite.");
  }
  return {
    x: Math.max(0, Math.min(FRAME_WIDTH, x / previewWidth * FRAME_WIDTH)),
    y: Math.max(0, Math.min(FRAME_HEIGHT, y / previewHeight * FRAME_HEIGHT)),
  };
}

export function fitFrame(width: number, height: number): Rect {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error("Media dimensions must be positive.");
  }
  const scale = Math.min(FRAME_WIDTH / width, FRAME_HEIGHT / height);
  return { x: (FRAME_WIDTH - width * scale) / 2, y: (FRAME_HEIGHT - height * scale) / 2, width: width * scale, height: height * scale };
}

function drawChrome(ctx: CanvasRenderingContext2D, platform: Platform) {
  const { safeZone: safe, color } = PLATFORM_SPECS[platform];
  ctx.fillStyle = "rgba(0,0,0,.62)";
  ctx.fillRect(0, 0, FRAME_WIDTH, 160);
  ctx.fillRect(0, safe.y + safe.height, FRAME_WIDTH, FRAME_HEIGHT - safe.y - safe.height);
  ctx.fillStyle = "#fff";
  ctx.font = "bold 40px sans-serif";
  ctx.fillText(platform === "tiktok" ? "Following   |   For You" : platform === "reels" ? "Reels   ▾" : "Shorts", 54, 106);
  // Search icon drawn as paths to avoid dependence on platform glyph availability.
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(974, 84, 22, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(990, 100); ctx.lineTo(1014, 124); ctx.stroke();
  const railX = 992;
  const railTop = platform === "tiktok" ? 850 : platform === "reels" ? 950 : 820;
  for (const [index, label] of ["Like", "Comment", "Share", "Save"].entries()) {
    const y = railTop + index * 150;
    ctx.fillStyle = "rgba(0,0,0,.5)";
    ctx.beginPath(); ctx.arc(railX, y, 46, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 5;
    ctx.beginPath();
    if (index === 0) {
      ctx.moveTo(railX, y + 21);
      ctx.bezierCurveTo(railX - 65, y - 16, railX - 12, y - 48, railX, y - 15);
      ctx.bezierCurveTo(railX + 12, y - 48, railX + 65, y - 16, railX, y + 21);
    } else if (index === 1) {
      ctx.rect(railX - 23, y - 20, 46, 33); ctx.moveTo(railX - 12, y + 13); ctx.lineTo(railX - 21, y + 27);
    } else if (index === 2) {
      ctx.moveTo(railX - 26, y + 20); ctx.lineTo(railX + 24, y - 20); ctx.lineTo(railX + 18, y + 12);
      ctx.moveTo(railX + 24, y - 20); ctx.lineTo(railX - 9, y - 17);
    } else {
      ctx.moveTo(railX - 19, y + 26); ctx.lineTo(railX - 19, y - 25); ctx.lineTo(railX + 19, y - 25);
      ctx.lineTo(railX + 19, y + 26); ctx.lineTo(railX, y + 12); ctx.closePath();
    }
    ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.font = "24px sans-serif"; ctx.textAlign = "center";
    ctx.fillText(label, railX, y + 79); ctx.textAlign = "left";
  }
  ctx.fillStyle = "#fff"; ctx.font = "bold 36px sans-serif";
  ctx.fillText("@yourchannel   ·   Follow", 54, 1590);
  ctx.font = "32px sans-serif";
  ctx.fillText("Your caption and hashtags appear here…", 54, 1650, 820);
  ctx.fillText("Original audio · yourchannel", 54, 1740);
  ctx.fillStyle = "rgba(0,0,0,.8)"; ctx.fillRect(0, 1810, FRAME_WIDTH, 110);
  ctx.fillStyle = "#fff"; ctx.font = "28px sans-serif";
  ctx.fillText(platform === "tiktok" ? "Home       Friends        +        Inbox        Profile" : platform === "reels" ? "Home       Search       Reels       Shop       Profile" : "Home        Shorts        +        Subscriptions       You", 40, 1875, 1000);
  ctx.strokeStyle = color; ctx.lineWidth = 4;
  ctx.strokeRect(safe.x, safe.y, safe.width, safe.height);
}

export function renderSafezoneOverlay(
  ctx: CanvasRenderingContext2D,
  mode: SafezoneMode,
  { opacity = 0.8, dangerOpacity = 0.22 }: { opacity?: number; dangerOpacity?: number } = {},
) {
  const safe = getSafeZone(mode);
  ctx.save();
  ctx.scale(ctx.canvas.width / FRAME_WIDTH, ctx.canvas.height / FRAME_HEIGHT);
  ctx.globalAlpha = Math.max(0, Math.min(1, dangerOpacity));
  ctx.fillStyle = "#ef4444";
  ctx.fillRect(0, 0, FRAME_WIDTH, safe.y);
  ctx.fillRect(0, safe.y + safe.height, FRAME_WIDTH, FRAME_HEIGHT - safe.y - safe.height);
  ctx.fillRect(0, safe.y, safe.x, safe.height);
  ctx.fillRect(safe.x + safe.width, safe.y, FRAME_WIDTH - safe.x - safe.width, safe.height);
  const platforms = mode === "universal" ? PLATFORMS : [mode];
  for (const platform of platforms) {
    ctx.globalAlpha = Math.max(0, Math.min(1, opacity)) / platforms.length;
    drawChrome(ctx, platform);
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = "#86efac"; ctx.lineWidth = 5; ctx.setLineDash([18, 12]);
  ctx.strokeRect(safe.x, safe.y, safe.width, safe.height);
  ctx.setLineDash([]);
  ctx.fillStyle = "#123527"; ctx.fillRect(safe.x, safe.y, 560, 58);
  ctx.fillStyle = "#bbf7d0"; ctx.font = "bold 28px sans-serif";
  ctx.fillText(`${mode === "universal" ? "UNIVERSAL" : "KEEP KEY CONTENT HERE"} · ${safe.width} × ${safe.height}`, safe.x + 14, safe.y + 39, 535);
  ctx.restore();
}
