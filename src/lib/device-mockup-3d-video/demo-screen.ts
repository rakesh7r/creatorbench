import {
  DEVICE_FINISH_SPECS,
  DEVICE_HARDWARE_SPECS,
  type DeviceFinishId,
  type DeviceModelId,
  type ScreenFitMode,
} from "@/lib/device-mockup-3d-video";

export interface ScreenMediaSource {
  kind: "image" | "video";
  element: HTMLImageElement | ImageBitmap | HTMLVideoElement;
  width: number;
  height: number;
}

export interface ScreenTextureOptions {
  device: DeviceModelId;
  finish: DeviceFinishId;
  screenFit: ScreenFitMode;
  browserUrl: string;
  timeSec: number;
  media: ScreenMediaSource | null;
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function drawFittedMedia(
  ctx: CanvasRenderingContext2D,
  media: ScreenMediaSource,
  x: number,
  y: number,
  w: number,
  h: number,
  fit: ScreenFitMode,
): void {
  ctx.fillStyle = "#0B0A09";
  ctx.fillRect(x, y, w, h);

  if (media.width <= 0 || media.height <= 0) return;

  const scale =
    fit === "cover"
      ? Math.max(w / media.width, h / media.height)
      : Math.min(w / media.width, h / media.height);
  const drawW = media.width * scale;
  const drawH = media.height * scale;
  const dx = x + (w - drawW) / 2;
  const dy = y + (h - drawH) / 2;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(media.element, dx, dy, drawW, drawH);
  ctx.restore();
}

function drawDynamicIslandOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
): void {
  const pillW = w * 0.295;
  const pillH = h * 0.031;
  const px = (w - pillW) / 2;
  const py = h * 0.017;

  ctx.save();
  roundedRect(ctx, px, py, pillW, pillH, pillH / 2);
  ctx.fillStyle = "#050506";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
  ctx.lineWidth = Math.max(1.5, w * 0.002);
  ctx.stroke();

  // Subtle sapphire front camera glint inside Dynamic Island
  const camR = pillH * 0.24;
  const camX = px + pillW - pillH * 0.56;
  const camY = py + pillH / 2;
  const lens = ctx.createRadialGradient(
    camX - camR * 0.25,
    camY - camR * 0.25,
    camR * 0.1,
    camX,
    camY,
    camR,
  );
  lens.addColorStop(0, "#2A3E68");
  lens.addColorStop(0.55, "#111622");
  lens.addColorStop(1, "#050608");
  ctx.beginPath();
  ctx.arc(camX, camY, camR, 0, Math.PI * 2);
  ctx.fillStyle = lens;
  ctx.fill();
  ctx.restore();
}

function drawMacosBrowserTitlebar(
  ctx: CanvasRenderingContext2D,
  w: number,
  barH: number,
  browserUrl: string,
  dark: boolean,
): void {
  // Frosted chrome surface
  const barGrad = ctx.createLinearGradient(0, 0, 0, barH);
  if (dark) {
    barGrad.addColorStop(0, "#272422");
    barGrad.addColorStop(1, "#1D1A18");
  } else {
    barGrad.addColorStop(0, "#F6F4F0");
    barGrad.addColorStop(1, "#E8E3DC");
  }
  ctx.fillStyle = barGrad;
  ctx.fillRect(0, 0, w, barH);

  // Subtle hairline bottom border
  ctx.fillStyle = dark ? "rgba(255,244,232,0.09)" : "rgba(20,18,16,0.1)";
  ctx.fillRect(0, barH - 2, w, 2);

  // macOS traffic light buttons
  const dotY = barH * 0.5;
  const dotR = barH * 0.145;
  const dotStart = barH * 0.44;
  const dotSpacing = dotR * 3.15;
  const trafficColors = ["#FF5F56", "#FFBD2E", "#27C93F"];
  trafficColors.forEach((color, idx) => {
    ctx.beginPath();
    ctx.arc(dotStart + idx * dotSpacing, dotY, dotR, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.16)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  });

  // Centered frosted URL address pill
  const pillW = Math.min(w * 0.46, 760);
  const pillH = barH * 0.58;
  const pillX = (w - pillW) / 2;
  const pillY = (barH - pillH) / 2;
  roundedRect(ctx, pillX, pillY, pillW, pillH, pillH * 0.34);
  ctx.fillStyle = dark ? "rgba(255,248,240,0.07)" : "rgba(255,255,255,0.85)";
  ctx.fill();
  ctx.strokeStyle = dark ? "rgba(255,248,240,0.08)" : "rgba(20,18,16,0.08)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Lock dot + URL text
  const urlText = browserUrl.trim() || "creatorbench.app/launch";
  ctx.font = `500 ${Math.round(barH * 0.28)}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
  ctx.fillStyle = dark ? "rgba(244,239,234,0.82)" : "rgba(26,23,20,0.78)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(urlText, w / 2, dotY + 1);
}

/**
 * Animated Apple-keynote-grade Built-In Demo Mobile App UI.
 */
function drawAnimatedDemoMobileUI(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tSec: number,
): void {
  const pad = w * 0.072;
  const wave = Math.sin(tSec * 1.45);
  const pulse = 0.5 + 0.5 * Math.sin(tSec * 2.1);

  // Rich obsidian gradient backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#151210");
  bg.addColorStop(0.5, "#0E0C0B");
  bg.addColorStop(1, "#090807");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle breathing studio glow at top
  const glow = ctx.createRadialGradient(
    w * (0.5 + 0.08 * wave),
    h * 0.15,
    w * 0.04,
    w * 0.5,
    h * 0.19,
    w * 0.9,
  );
  glow.addColorStop(0, "rgba(223, 132, 87, 0.30)");
  glow.addColorStop(0.55, "rgba(186, 102, 64, 0.09)");
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Status bar
  ctx.fillStyle = "rgba(248, 244, 239, 0.92)";
  ctx.font = `600 ${Math.round(w * 0.036)}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("9:41", pad, h * 0.032);

  // Battery pill
  const batW = w * 0.074;
  const batH = w * 0.035;
  const batX = w - pad - batW;
  const batY = h * 0.032 - batH / 2;
  roundedRect(ctx, batX, batY, batW, batH, batH * 0.28);
  ctx.strokeStyle = "rgba(248, 244, 239, 0.55)";
  ctx.lineWidth = Math.max(2, w * 0.003);
  ctx.stroke();
  roundedRect(
    ctx,
    batX + batH * 0.16,
    batY + batH * 0.16,
    batW * 0.76,
    batH * 0.68,
    batH * 0.16,
  );
  ctx.fillStyle = "#A9BA8A";
  ctx.fill();

  // Animated kicker pill
  const pillY = h * 0.086;
  const pillW = w * 0.45;
  const pillH = h * 0.031;
  roundedRect(ctx, pad, pillY, pillW, pillH, pillH / 2);
  ctx.fillStyle = "rgba(223, 132, 87, 0.16)";
  ctx.fill();
  ctx.strokeStyle = `rgba(223, 132, 87, ${0.34 + pulse * 0.25})`;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Live indicator dot
  ctx.beginPath();
  ctx.arc(pad + pillH * 0.45, pillY + pillH / 2, pillH * 0.15, 0, Math.PI * 2);
  ctx.fillStyle = "#DF8457";
  ctx.fill();

  ctx.fillStyle = "#F0B18D";
  ctx.font = `600 ${Math.round(w * 0.027)}px ui-monospace, SFMono-Regular, monospace`;
  ctx.fillText("CREATORBENCH 3D LIVE", pad + pillH * 0.85, pillY + pillH / 2 + 1);

  // Hero Headline
  ctx.fillStyle = "#FAF6F1";
  ctx.font = `700 ${Math.round(w * 0.084)}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.textBaseline = "top";
  ctx.fillText("Studio Pulse", pad, h * 0.136);

  ctx.fillStyle = "rgba(244, 239, 234, 0.56)";
  ctx.font = `400 ${Math.round(w * 0.036)}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillText("60fps WebGL · Zero cloud uploads", pad, h * 0.188);

  // Hero Revenue / Reach Card with animated sparkline
  const cardX = pad;
  const cardY = h * 0.244;
  const cardW = w - pad * 2;
  const cardH = h * 0.285;
  roundedRect(ctx, cardX, cardY, cardW, cardH, w * 0.056);
  const cardGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  cardGrad.addColorStop(0, "#231E1B");
  cardGrad.addColorStop(1, "#181513");
  ctx.fillStyle = cardGrad;
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 244, 232, 0.11)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "rgba(244, 239, 234, 0.56)";
  ctx.font = `500 ${Math.round(w * 0.033)}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillText("Launch Conversions", cardX + pad * 0.72, cardY + pad * 0.65);

  const dynamicVal = (248.6 + Math.sin(tSec * 0.9) * 4.2).toFixed(1);
  ctx.fillStyle = "#FAF6F1";
  ctx.font = `700 ${Math.round(w * 0.108)}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillText(`${dynamicVal}K`, cardX + pad * 0.72, cardY + pad * 1.32);

  // Delta badge
  const badgeX = cardX + cardW - pad * 0.72 - w * 0.24;
  const badgeY = cardY + pad * 0.62;
  roundedRect(ctx, badgeX, badgeY, w * 0.24, w * 0.072, w * 0.036);
  ctx.fillStyle = "rgba(169, 186, 138, 0.15)";
  ctx.fill();
  ctx.fillStyle = "#A9BA8A";
  ctx.font = `600 ${Math.round(w * 0.032)}px ui-monospace, SFMono-Regular, monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("+41.8%", badgeX + w * 0.12, badgeY + w * 0.036);
  ctx.textAlign = "left";
  ctx.textBaseline = "top";

  // Animated smooth spline chart inside card
  const plotX = cardX + pad * 0.68;
  const plotW = cardW - pad * 1.36;
  const plotBottom = cardY + cardH - pad * 0.65;
  const plotH = cardH * 0.42;
  const plotTop = plotBottom - plotH;

  const basePts = [0.76, 0.62, 0.68, 0.44, 0.50, 0.30, 0.35, 0.18, 0.12];
  const animPts = basePts.map((p, idx) =>
    Math.min(0.9, Math.max(0.08, p + Math.sin(tSec * 2.0 + idx * 0.75) * 0.055)),
  );

  ctx.beginPath();
  animPts.forEach((p, idx) => {
    const px = plotX + (plotW / (animPts.length - 1)) * idx;
    const py = plotTop + plotH * p;
    if (idx === 0) ctx.moveTo(px, py);
    else {
      const prevX = plotX + (plotW / (animPts.length - 1)) * (idx - 1);
      const prevY = plotTop + plotH * animPts[idx - 1];
      const midX = (prevX + px) / 2;
      ctx.bezierCurveTo(midX, prevY, midX, py, px, py);
    }
  });
  ctx.strokeStyle = "#DF8457";
  ctx.lineWidth = Math.max(5, w * 0.007);
  ctx.stroke();

  ctx.lineTo(plotX + plotW, plotBottom);
  ctx.lineTo(plotX, plotBottom);
  ctx.closePath();
  const area = ctx.createLinearGradient(0, plotTop, 0, plotBottom);
  area.addColorStop(0, "rgba(223, 132, 87, 0.38)");
  area.addColorStop(1, "rgba(223, 132, 87, 0)");
  ctx.fillStyle = area;
  ctx.fill();

  // Glowing live dot at end of spline
  const lastX = plotX + plotW;
  const lastY = plotTop + plotH * animPts[animPts.length - 1];
  ctx.beginPath();
  ctx.arc(lastX, lastY, w * 0.022, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(223, 132, 87, 0.32)";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(lastX, lastY, w * 0.011, 0, Math.PI * 2);
  ctx.fillStyle = "#FAF6F1";
  ctx.fill();

  // Two glassmorphic metric cards
  const miniY = cardY + cardH + h * 0.024;
  const miniGap = w * 0.036;
  const miniW = (cardW - miniGap) / 2;
  const miniH = h * 0.145;
  const minis = [
    { label: "Frame Rate", value: "60 FPS", accent: "#DF8457" },
    { label: "Cloud Data", value: "0 Bytes", accent: "#A9BA8A" },
  ];
  minis.forEach((m, idx) => {
    const mx = cardX + idx * (miniW + miniGap);
    roundedRect(ctx, mx, miniY, miniW, miniH, w * 0.048);
    ctx.fillStyle = "#1C1816";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 244, 232, 0.09)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(mx + pad * 0.72, miniY + pad * 0.72, w * 0.016, 0, Math.PI * 2);
    ctx.fillStyle = m.accent;
    ctx.fill();

    ctx.fillStyle = "rgba(244, 239, 234, 0.56)";
    ctx.font = `500 ${Math.round(w * 0.033)}px -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.fillText(m.label, mx + pad * 0.65, miniY + miniH * 0.37);

    ctx.fillStyle = "#FAF6F1";
    ctx.font = `700 ${Math.round(w * 0.062)}px -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.fillText(m.value, mx + pad * 0.65, miniY + miniH * 0.58);
  });

  // Launch presets stack card
  const listY = miniY + miniH + h * 0.024;
  const listH = h * 0.185;
  roundedRect(ctx, cardX, listY, cardW, listH, w * 0.048);
  ctx.fillStyle = "#1B1715";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 244, 232, 0.09)";
  ctx.lineWidth = 2;
  ctx.stroke();

  const rows = [
    { title: "Apple Keynote Reveal", tag: "4K MP4", color: "#DF8457" },
    { title: "Product Hunt Hero", tag: "60 FPS", color: "#A9BA8A" },
    { title: "Transparent Alpha", tag: "PNG / MOV", color: "#9CC2F5" },
  ];
  rows.forEach((row, idx) => {
    const ry = listY + listH * (0.21 + idx * 0.29);
    ctx.beginPath();
    ctx.arc(cardX + pad * 0.68, ry, w * 0.011, 0, Math.PI * 2);
    ctx.fillStyle = row.color;
    ctx.fill();

    ctx.fillStyle = "#FAF6F1";
    ctx.font = `600 ${Math.round(w * 0.036)}px -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.textBaseline = "middle";
    ctx.fillText(row.title, cardX + pad * 1.04, ry);

    ctx.fillStyle = "rgba(244, 239, 234, 0.58)";
    ctx.font = `600 ${Math.round(w * 0.028)}px ui-monospace, SFMono-Regular, monospace`;
    ctx.textAlign = "right";
    ctx.fillText(row.tag, cardX + cardW - pad * 0.68, ry);
    ctx.textAlign = "left";
  });

  // Home indicator bar
  const indW = w * 0.36;
  const indH = Math.max(8, h * 0.0055);
  roundedRect(ctx, (w - indW) / 2, h - h * 0.022, indW, indH, indH / 2);
  ctx.fillStyle = "rgba(250, 246, 241, 0.44)";
  ctx.fill();
}

/**
 * Animated Built-In Demo Desktop / Tablet / Browser Studio Dashboard UI.
 */
function drawAnimatedDemoDesktopUI(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  tSec: number,
): void {
  const sideW = w * 0.21;
  const pad = w * 0.028;

  // Base surface
  ctx.fillStyle = "#12100E";
  ctx.fillRect(x, y, w, h);

  // Subtle top-right studio glow
  const glow = ctx.createRadialGradient(
    x + w * (0.76 + Math.sin(tSec * 0.9) * 0.05),
    y + h * 0.16,
    w * 0.03,
    x + w * 0.72,
    y + h * 0.22,
    w * 0.55,
  );
  glow.addColorStop(0, "rgba(223, 132, 87, 0.22)");
  glow.addColorStop(1, "rgba(223, 132, 87, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(x, y, w, h);

  // Sidebar
  ctx.fillStyle = "#191614";
  ctx.fillRect(x, y, sideW, h);
  ctx.fillStyle = "rgba(255, 244, 232, 0.08)";
  ctx.fillRect(x + sideW, y, 2, h);

  // Brand mark
  const brandY = y + pad * 1.1;
  roundedRect(ctx, x + pad * 0.85, brandY, w * 0.024, w * 0.024, 8);
  ctx.fillStyle = "#DF8457";
  ctx.fill();

  ctx.fillStyle = "#FAF6F1";
  ctx.font = `700 ${Math.round(w * 0.017)}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("CreatorBench", x + pad * 0.85 + w * 0.032, brandY + w * 0.012);

  // Sidebar items
  const nav = [
    { label: "3D Motion Studio", color: "#DF8457", active: true },
    { label: "Camera Presets", color: "#A9BA8A", active: false },
    { label: "Studio Lighting", color: "#E7CFA4", active: false },
    { label: "4K Video Export", color: "#9CC2F5", active: false },
    { label: "Asset Library", color: "#D7C9E6", active: false },
  ];
  nav.forEach((item, idx) => {
    const ny = y + pad * 2.9 + idx * h * 0.082;
    if (item.active) {
      roundedRect(ctx, x + pad * 0.55, ny - h * 0.025, sideW - pad * 1.1, h * 0.062, 10);
      ctx.fillStyle = "rgba(255, 244, 232, 0.085)";
      ctx.fill();
    }
    roundedRect(ctx, x + pad * 0.85, ny - w * 0.005, w * 0.014, w * 0.014, 4);
    ctx.fillStyle = item.color;
    ctx.fill();

    ctx.fillStyle = item.active ? "#FAF6F1" : "rgba(244, 239, 234, 0.55)";
    ctx.font = `${item.active ? 600 : 500} ${Math.round(w * 0.0135)}px -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.fillText(item.label, x + pad * 0.85 + w * 0.023, ny + w * 0.002);
  });

  // Main pane
  const mainX = x + sideW + pad;
  const mainW = w - sideW - pad * 2;
  const topY = y + pad * 1.05;

  ctx.fillStyle = "#FAF6F1";
  ctx.font = `700 ${Math.round(w * 0.026)}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.textBaseline = "top";
  ctx.fillText("Product Launch Showcase", mainX, topY);

  ctx.fillStyle = "rgba(244, 239, 234, 0.54)";
  ctx.font = `400 ${Math.round(w * 0.0135)}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillText(
    "Drop any PNG screenshot or MP4/WebM screen recording to map live onto this 3D hardware",
    mainX,
    topY + w * 0.034,
  );

  // 3 KPI cards
  const kpiY = topY + h * 0.14;
  const kpiGap = pad * 0.65;
  const kpiW = (mainW - kpiGap * 2) / 3;
  const kpiH = h * 0.20;
  const kpis = [
    {
      label: "Render Pipeline",
      value: "60 FPS",
      delta: "WebGL2 Hardware",
      color: "#DF8457",
    },
    {
      label: "Active Views",
      value: `${(142.8 + Math.sin(tSec * 1.1) * 2.4).toFixed(1)}K`,
      delta: "+38.4% launch",
      color: "#A9BA8A",
    },
    {
      label: "Privacy Mode",
      value: "100% Local",
      delta: "0 KB uploaded",
      color: "#9CC2F5",
    },
  ];
  kpis.forEach((k, idx) => {
    const kx = mainX + idx * (kpiW + kpiGap);
    roundedRect(ctx, kx, kpiY, kpiW, kpiH, 14);
    ctx.fillStyle = "#1D1917";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 244, 232, 0.09)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "rgba(244, 239, 234, 0.54)";
    ctx.font = `500 ${Math.round(w * 0.012)}px -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.fillText(k.label, kx + pad * 0.65, kpiY + pad * 0.55);

    ctx.fillStyle = "#FAF6F1";
    ctx.font = `700 ${Math.round(w * 0.027)}px -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.fillText(k.value, kx + pad * 0.65, kpiY + kpiH * 0.36);

    ctx.fillStyle = k.color;
    ctx.font = `600 ${Math.round(w * 0.0115)}px ui-monospace, SFMono-Regular, monospace`;
    ctx.fillText(k.delta, kx + pad * 0.65, kpiY + kpiH * 0.72);
  });

  // Animated main analytics chart
  const chartY = kpiY + kpiH + pad * 0.7;
  const chartH = y + h - chartY - pad;
  roundedRect(ctx, mainX, chartY, mainW, chartH, 14);
  ctx.fillStyle = "#1B1816";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 244, 232, 0.09)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Grid lines
  ctx.strokeStyle = "rgba(255, 244, 232, 0.05)";
  ctx.lineWidth = 1.5;
  for (let i = 1; i <= 4; i += 1) {
    const gy = chartY + (chartH / 5) * i;
    ctx.beginPath();
    ctx.moveTo(mainX + pad * 0.7, gy);
    ctx.lineTo(mainX + mainW - pad * 0.7, gy);
    ctx.stroke();
  }

  // Animated smooth area wave
  const basePts = [0.74, 0.64, 0.68, 0.48, 0.52, 0.35, 0.40, 0.24, 0.16];
  const pts = basePts.map((p, idx) =>
    Math.min(0.88, Math.max(0.08, p + Math.sin(tSec * 1.85 + idx * 0.65) * 0.045)),
  );
  const plotX = mainX + pad * 0.85;
  const plotW = mainW - pad * 1.7;
  const plotTop = chartY + pad * 1.05;
  const plotH = chartH - pad * 1.75;

  ctx.beginPath();
  pts.forEach((p, idx) => {
    const px = plotX + (plotW / (pts.length - 1)) * idx;
    const py = plotTop + plotH * p;
    if (idx === 0) ctx.moveTo(px, py);
    else {
      const prevX = plotX + (plotW / (pts.length - 1)) * (idx - 1);
      const prevY = plotTop + plotH * pts[idx - 1];
      const midX = (prevX + px) / 2;
      ctx.bezierCurveTo(midX, prevY, midX, py, px, py);
    }
  });
  ctx.strokeStyle = "#DF8457";
  ctx.lineWidth = Math.max(4, w * 0.0032);
  ctx.stroke();

  ctx.lineTo(plotX + plotW, plotTop + plotH);
  ctx.lineTo(plotX, plotTop + plotH);
  ctx.closePath();
  const areaGrad = ctx.createLinearGradient(0, plotTop, 0, plotTop + plotH);
  areaGrad.addColorStop(0, "rgba(223, 132, 87, 0.34)");
  areaGrad.addColorStop(1, "rgba(223, 132, 87, 0)");
  ctx.fillStyle = areaGrad;
  ctx.fill();
}

/**
 * Renders the crisp device screen texture (either uploaded Image/Video or the
 * Built-In Animated Demo App UI, plus macOS Browser titlebar or Dynamic Island).
 */
export function renderScreenTextureCanvas(
  canvas: HTMLCanvasElement,
  options: ScreenTextureOptions,
): void {
  const spec = DEVICE_HARDWARE_SPECS[options.device];
  if (canvas.width !== spec.screenWidth || canvas.height !== spec.screenHeight) {
    canvas.width = spec.screenWidth;
    canvas.height = spec.screenHeight;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  if (options.device === "macos-browser") {
    const barH = Math.round(h * 0.078);
    const finishSpec = DEVICE_FINISH_SPECS[options.finish];
    drawMacosBrowserTitlebar(ctx, w, barH, options.browserUrl, finishSpec.browserDark);
    if (options.media) {
      drawFittedMedia(ctx, options.media, 0, barH, w, h - barH, options.screenFit);
    } else {
      drawAnimatedDemoDesktopUI(ctx, 0, barH, w, h - barH, options.timeSec);
    }
    return;
  }

  if (options.media) {
    drawFittedMedia(ctx, options.media, 0, 0, w, h, options.screenFit);
  } else if (options.device === "iphone-16-pro") {
    drawAnimatedDemoMobileUI(ctx, w, h, options.timeSec);
  } else {
    drawAnimatedDemoDesktopUI(ctx, 0, 0, w, h, options.timeSec);
  }

  if (options.device === "iphone-16-pro") {
    drawDynamicIslandOverlay(ctx, w, h);
  }
}
