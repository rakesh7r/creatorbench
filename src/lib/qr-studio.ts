import QRCode from "qrcode";
import { calculateWcagContrast } from "@/lib/palette-tools";

export type QrPresetKind = "url" | "wifi" | "email" | "text";
export type QrModuleStyle = "square" | "rounded" | "dots";
export type QrEyeStyle = "square" | "rounded" | "dots";
export type QrErrorCorrection = "L" | "M" | "Q" | "H";
export type QrPngSize = 512 | 1024 | 2048;
export type WifiEncryption = "WPA" | "WEP" | "nopass";

export interface QrPayloadState {
  preset: QrPresetKind;
  url: string;
  wifiSsid: string;
  wifiPassword: string;
  wifiEncryption: WifiEncryption;
  wifiHidden: boolean;
  emailTo: string;
  emailSubject: string;
  emailBody: string;
  plainText: string;
}

export interface QrStyleConfig {
  fgColor: string;
  bgColor: string;
  transparentBg: boolean;
  moduleStyle: QrModuleStyle;
  eyeStyle: QrEyeStyle;
  quietZone: number;
  errorCorrection: QrErrorCorrection;
  logoDataUrl: string | null;
  logoScale: number;
  frameEnabled: boolean;
  frameLabel: string;
  frameBgColor: string;
  frameTextColor: string;
}

export interface QrBrandPreset {
  id: string;
  name: string;
  fgColor: string;
  bgColor: string;
  frameBgColor: string;
  frameTextColor: string;
}

export const QR_BRAND_PRESETS: QrBrandPreset[] = [
  {
    id: "classic-ink",
    name: "Classic Ink",
    fgColor: "#110F0E",
    bgColor: "#FFFFFF",
    frameBgColor: "#110F0E",
    frameTextColor: "#F4EFEA",
  },
  {
    id: "terracotta-studio",
    name: "Terracotta",
    fgColor: "#26130A",
    bgColor: "#FAF5EE",
    frameBgColor: "#DF8457",
    frameTextColor: "#110F0E",
  },
  {
    id: "forest-sage",
    name: "Deep Forest",
    fgColor: "#18291B",
    bgColor: "#F5F8F2",
    frameBgColor: "#18291B",
    frameTextColor: "#E8F0E0",
  },
  {
    id: "midnight-cobalt",
    name: "Midnight",
    fgColor: "#121E36",
    bgColor: "#F4F7FC",
    frameBgColor: "#121E36",
    frameTextColor: "#F4F7FC",
  },
  {
    id: "plum-editorial",
    name: "Editorial Plum",
    fgColor: "#2A152E",
    bgColor: "#FBF6FC",
    frameBgColor: "#2A152E",
    frameTextColor: "#FBF6FC",
  },
  {
    id: "obsidian-light",
    name: "Dark Card",
    fgColor: "#F4EFEA",
    bgColor: "#151210",
    frameBgColor: "#DF8457",
    frameTextColor: "#110F0E",
  },
];

export const DEFAULT_QR_PAYLOAD: QrPayloadState = {
  preset: "url",
  url: "https://creatorbench.local/subscribe",
  wifiSsid: "StudioGuest5G",
  wifiPassword: "",
  wifiEncryption: "WPA",
  wifiHidden: false,
  emailTo: "hello@creatorstudio.co",
  emailSubject: "Sponsorship Inquiry",
  emailBody: "Hi! Reaching out after scanning your QR code.",
  plainText: "Thanks for scanning! Follow @creatorbench for weekly tools.",
};

export const DEFAULT_QR_STYLE: QrStyleConfig = {
  fgColor: "#110F0E",
  bgColor: "#FFFFFF",
  transparentBg: false,
  moduleStyle: "rounded",
  eyeStyle: "rounded",
  quietZone: 4,
  errorCorrection: "M",
  logoDataUrl: null,
  logoScale: 0.21,
  frameEnabled: true,
  frameLabel: "SCAN TO SUBSCRIBE",
  frameBgColor: "#110F0E",
  frameTextColor: "#F4EFEA",
};

function escapeWifiField(value: string): string {
  return value.replace(/([\\;,:"])/g, "\\$1");
}

export function buildQrPayload(state: QrPayloadState): string {
  switch (state.preset) {
    case "url":
      return state.url.trim();
    case "wifi": {
      const ssid = state.wifiSsid.trim();
      if (!ssid) return "";
      const enc = state.wifiEncryption;
      const pass = enc === "nopass" ? "" : escapeWifiField(state.wifiPassword);
      const hidden = state.wifiHidden ? "H:true;" : "";
      return `WIFI:T:${enc};S:${escapeWifiField(ssid)};P:${pass};${hidden};`;
    }
    case "email": {
      const to = state.emailTo.trim();
      if (!to) return "";
      const params = new URLSearchParams();
      if (state.emailSubject.trim()) {
        params.set("subject", state.emailSubject.trim());
      }
      if (state.emailBody.trim()) {
        params.set("body", state.emailBody.trim());
      }
      const query = params.toString();
      return query ? `mailto:${to}?${query}` : `mailto:${to}`;
    }
    case "text":
      return state.plainText.trim();
  }
}

export function getEffectiveErrorCorrection(
  config: Pick<QrStyleConfig, "errorCorrection" | "logoDataUrl">
): QrErrorCorrection {
  return config.logoDataUrl ? "H" : config.errorCorrection;
}

export interface QrMatrixResult {
  size: number;
  version: number;
  errorCorrection: QrErrorCorrection;
  data: Uint8Array;
}

export function generateQrMatrix(
  payload: string,
  errorCorrection: QrErrorCorrection
): QrMatrixResult | null {
  const trimmed = payload.trim();
  if (!trimmed) return null;

  try {
    const qr = QRCode.create(trimmed, { errorCorrectionLevel: errorCorrection });
    const size = qr.modules.size;
    const data = new Uint8Array(size * size);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        data[r * size + c] = qr.modules.get(r, c) ? 1 : 0;
      }
    }
    return {
      size,
      version: qr.version,
      errorCorrection,
      data,
    };
  } catch {
    return null;
  }
}

export interface QrContrastAssessment {
  ratio: number | null;
  status: "excellent" | "ok" | "low" | "transparent";
  invertedWarning: boolean;
  message: string;
}

function hexLuminance(hex: string): number | null {
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const toLin = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

export function assessQrContrast(
  fgColor: string,
  bgColor: string,
  transparentBg: boolean
): QrContrastAssessment {
  if (transparentBg) {
    return {
      ratio: null,
      status: "transparent",
      invertedWarning: false,
      message:
        "Transparent background enabled. Ensure the surface you place this QR on provides strong contrast.",
    };
  }

  const report = calculateWcagContrast(fgColor, bgColor);
  if (!report) {
    return {
      ratio: null,
      status: "low",
      invertedWarning: false,
      message: "Enter valid 6-digit hex colors to verify scannability.",
    };
  }

  const fgLum = hexLuminance(fgColor) ?? 0;
  const bgLum = hexLuminance(bgColor) ?? 1;
  const invertedWarning = fgLum > bgLum;

  if (report.ratio < 3.5) {
    return {
      ratio: report.ratio,
      status: "low",
      invertedWarning,
      message: `Contrast is too low (${report.ratio}:1). Phone cameras may fail to scan — aim for at least 4.5:1.`,
    };
  }

  if (report.ratio < 4.5 || invertedWarning) {
    return {
      ratio: report.ratio,
      status: "ok",
      invertedWarning,
      message: invertedWarning
        ? `Light-on-dark QR (${report.ratio}:1). Modern phones scan it, though dark-on-light is safest in print.`
        : `Moderate contrast (${report.ratio}:1). Increasing contrast above 4.5:1 improves low-light scanning.`,
    };
  }

  return {
    ratio: report.ratio,
    status: "excellent",
    invertedWarning: false,
    message: `High scan reliability (${report.ratio}:1 contrast).`,
  };
}

function isFinderCell(row: number, col: number, size: number): boolean {
  const inTopLeft = row < 7 && col < 7;
  const inTopRight = row < 7 && col >= size - 7;
  const inBottomLeft = row >= size - 7 && col < 7;
  return inTopLeft || inTopRight || inBottomLeft;
}

interface QrLayoutMetrics {
  unitSize: number;
  qrUnits: number;
  totalWidth: number;
  totalHeight: number;
  quietZone: number;
  hasFrame: boolean;
  frameHeight: number;
  framePadding: number;
  logoBoxUnits: number;
  logoOriginUnits: number;
}

function computeQrLayout(
  matrixSize: number,
  config: QrStyleConfig
): QrLayoutMetrics {
  const quietZone = Math.max(1, Math.min(8, Math.round(config.quietZone)));
  const qrUnits = matrixSize + quietZone * 2;
  const hasFrame = config.frameEnabled && config.frameLabel.trim().length > 0;
  const frameHeight = hasFrame ? Math.max(4.6, qrUnits * 0.165) : 0;
  const framePadding = hasFrame ? Math.max(1.2, qrUnits * 0.04) : 0;
  const totalWidth = qrUnits;
  const totalHeight = hasFrame ? qrUnits + frameHeight + framePadding : qrUnits;

  const clampedLogoScale = Math.max(0.14, Math.min(0.26, config.logoScale));
  const logoBoxUnits = config.logoDataUrl ? matrixSize * clampedLogoScale : 0;
  const logoOriginUnits = quietZone + (matrixSize - logoBoxUnits) / 2;

  return {
    unitSize: 1,
    qrUnits,
    totalWidth,
    totalHeight,
    quietZone,
    hasFrame,
    frameHeight,
    framePadding,
    logoBoxUnits,
    logoOriginUnits,
  };
}

function isInsideLogoCutout(
  row: number,
  col: number,
  matrixSize: number,
  config: QrStyleConfig
): boolean {
  if (!config.logoDataUrl) return false;
  const clampedScale = Math.max(0.14, Math.min(0.26, config.logoScale));
  const boxModules = matrixSize * clampedScale + 1.4;
  const half = boxModules / 2;
  const center = matrixSize / 2;
  const cx = col + 0.5;
  const cy = row + 0.5;
  return Math.abs(cx - center) < half && Math.abs(cy - center) < half;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildFinderEyeSvg(
  originX: number,
  originY: number,
  eyeStyle: QrEyeStyle,
  fgColor: string,
  bgColor: string,
  transparentBg: boolean
): string {
  const parts: string[] = [];

  if (eyeStyle === "dots") {
    const cx = originX + 3.5;
    const cy = originY + 3.5;
    parts.push(
      `<circle cx="${cx}" cy="${cy}" r="3" fill="none" stroke="${fgColor}" stroke-width="1" />`
    );
    parts.push(`<circle cx="${cx}" cy="${cy}" r="1.5" fill="${fgColor}" />`);
    return parts.join("");
  }

  const outerRadius = eyeStyle === "rounded" ? 1.45 : 0;
  const innerRadius = eyeStyle === "rounded" ? 0.85 : 0;
  const coreRadius = eyeStyle === "rounded" ? 0.75 : 0;

  // Outer 7x7 ring using stroke so transparent backgrounds stay truly transparent
  parts.push(
    `<rect x="${originX + 0.5}" y="${originY + 0.5}" width="6" height="6" rx="${outerRadius}" ry="${outerRadius}" fill="none" stroke="${fgColor}" stroke-width="1" />`
  );

  // Subtle inner clearing if opaque bg is needed for safety
  if (!transparentBg && eyeStyle === "square") {
    parts.push(
      `<rect x="${originX + 1}" y="${originY + 1}" width="5" height="5" rx="${innerRadius}" ry="${innerRadius}" fill="${bgColor}" />`
    );
  }

  // Inner 3x3 solid core
  parts.push(
    `<rect x="${originX + 2}" y="${originY + 2}" width="3" height="3" rx="${coreRadius}" ry="${coreRadius}" fill="${fgColor}" />`
  );

  return parts.join("");
}

export function buildQrSvg(
  matrix: QrMatrixResult,
  config: QrStyleConfig
): string {
  const layout = computeQrLayout(matrix.size, config);
  const { size, data } = matrix;
  const {
    quietZone,
    totalWidth,
    totalHeight,
    hasFrame,
    frameHeight,
    framePadding,
    qrUnits,
    logoBoxUnits,
    logoOriginUnits,
  } = layout;

  const elements: string[] = [];
  const defs: string[] = [];

  const cardRadius = hasFrame ? Math.max(1.2, qrUnits * 0.045) : 0;

  if (!config.transparentBg) {
    elements.push(
      `<rect x="0" y="0" width="${totalWidth}" height="${totalHeight}" rx="${cardRadius.toFixed(2)}" ry="${cardRadius.toFixed(2)}" fill="${config.bgColor}" />`
    );
  }

  // 3 Corner Finder Eyes
  const finderOrigins: Array<[number, number]> = [
    [quietZone, quietZone],
    [quietZone + size - 7, quietZone],
    [quietZone, quietZone + size - 7],
  ];
  for (const [ox, oy] of finderOrigins) {
    elements.push(
      buildFinderEyeSvg(
        ox,
        oy,
        config.eyeStyle,
        config.fgColor,
        config.bgColor,
        config.transparentBg
      )
    );
  }

  // Data modules
  const moduleParts: string[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!data[r * size + c]) continue;
      if (isFinderCell(r, c, size)) continue;
      if (isInsideLogoCutout(r, c, size, config)) continue;

      const x = quietZone + c;
      const y = quietZone + r;

      if (config.moduleStyle === "dots") {
        moduleParts.push(
          `<circle cx="${(x + 0.5).toFixed(2)}" cy="${(y + 0.5).toFixed(2)}" r="0.43" />`
        );
      } else if (config.moduleStyle === "rounded") {
        moduleParts.push(
          `<rect x="${(x + 0.06).toFixed(2)}" y="${(y + 0.06).toFixed(2)}" width="0.88" height="0.88" rx="0.28" ry="0.28" />`
        );
      } else {
        // Tiny overlap (1.01) prevents subpixel hairline seams in browsers
        moduleParts.push(
          `<rect x="${x}" y="${y}" width="1.01" height="1.01" />`
        );
      }
    }
  }
  elements.push(`<g fill="${config.fgColor}">${moduleParts.join("")}</g>`);

  // Center Logo
  if (config.logoDataUrl && logoBoxUnits > 0) {
    const pad = Math.max(0.55, logoBoxUnits * 0.11);
    const badgeX = logoOriginUnits - pad;
    const badgeY = logoOriginUnits - pad;
    const badgeSize = logoBoxUnits + pad * 2;
    const badgeRx = badgeSize * 0.22;
    const imgRx = logoBoxUnits * 0.16;

    defs.push(
      `<clipPath id="qr-logo-clip"><rect x="${logoOriginUnits.toFixed(2)}" y="${logoOriginUnits.toFixed(2)}" width="${logoBoxUnits.toFixed(2)}" height="${logoBoxUnits.toFixed(2)}" rx="${imgRx.toFixed(2)}" ry="${imgRx.toFixed(2)}" /></clipPath>`
    );

    if (!config.transparentBg) {
      elements.push(
        `<rect x="${badgeX.toFixed(2)}" y="${badgeY.toFixed(2)}" width="${badgeSize.toFixed(2)}" height="${badgeSize.toFixed(2)}" rx="${badgeRx.toFixed(2)}" ry="${badgeRx.toFixed(2)}" fill="${config.bgColor}" />`
      );
    }

    elements.push(
      `<image href="${config.logoDataUrl}" x="${logoOriginUnits.toFixed(2)}" y="${logoOriginUnits.toFixed(2)}" width="${logoBoxUnits.toFixed(2)}" height="${logoBoxUnits.toFixed(2)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#qr-logo-clip)" />`
    );
  }

  // Bottom CTA Frame Label
  if (hasFrame) {
    const label = config.frameLabel.trim().slice(0, 32);
    const barX = framePadding;
    const barY = qrUnits;
    const barW = totalWidth - framePadding * 2;
    const barH = frameHeight;
    const barRx = Math.min(barH * 0.28, qrUnits * 0.04);
    const fontSize = Math.min(
      barH * 0.44,
      (barW * 0.84) / Math.max(6, label.length * 0.62)
    );

    elements.push(
      `<rect x="${barX.toFixed(2)}" y="${barY.toFixed(2)}" width="${barW.toFixed(2)}" height="${barH.toFixed(2)}" rx="${barRx.toFixed(2)}" ry="${barRx.toFixed(2)}" fill="${config.frameBgColor}" />`
    );
    elements.push(
      `<text x="${(totalWidth / 2).toFixed(2)}" y="${(barY + barH / 2 + fontSize * 0.35).toFixed(2)}" text-anchor="middle" fill="${config.frameTextColor}" font-family="Inter, -apple-system, BlinkMacSystemFont, sans-serif" font-weight="700" font-size="${fontSize.toFixed(2)}" letter-spacing="${(fontSize * 0.09).toFixed(2)}">${escapeXml(label)}</text>`
    );
  }

  const defsBlock = defs.length > 0 ? `<defs>${defs.join("")}</defs>` : "";

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth.toFixed(2)} ${totalHeight.toFixed(2)}" width="1024" height="${Math.round((1024 * totalHeight) / totalWidth)}" shape-rendering="geometricPrecision">`,
    defsBlock,
    ...elements,
    `</svg>`,
  ].join("");
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to decode center logo image."));
    img.src = src;
  });
}

export async function renderQrToPngBlob(
  matrix: QrMatrixResult,
  config: QrStyleConfig,
  widthPx: QrPngSize
): Promise<Blob> {
  const layout = computeQrLayout(matrix.size, config);
  const scale = widthPx / layout.totalWidth;
  const heightPx = Math.round(layout.totalHeight * scale);

  const canvas = document.createElement("canvas");
  canvas.width = widthPx;
  canvas.height = heightPx;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context is unavailable.");
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const { size, data } = matrix;
  const {
    quietZone,
    totalWidth,
    totalHeight,
    hasFrame,
    frameHeight,
    framePadding,
    qrUnits,
    logoBoxUnits,
    logoOriginUnits,
  } = layout;

  const u = (units: number) => units * scale;

  // Background
  if (!config.transparentBg) {
    const cardRadius = hasFrame ? Math.max(1.2, qrUnits * 0.045) : 0;
    ctx.fillStyle = config.bgColor;
    if (cardRadius > 0) {
      drawRoundedRectPath(ctx, 0, 0, u(totalWidth), u(totalHeight), u(cardRadius));
      ctx.fill();
    } else {
      ctx.fillRect(0, 0, widthPx, heightPx);
    }
  }

  // Corner Finder Eyes
  const finderOrigins: Array<[number, number]> = [
    [quietZone, quietZone],
    [quietZone + size - 7, quietZone],
    [quietZone, quietZone + size - 7],
  ];

  for (const [ox, oy] of finderOrigins) {
    if (config.eyeStyle === "dots") {
      const cx = u(ox + 3.5);
      const cy = u(oy + 3.5);
      ctx.strokeStyle = config.fgColor;
      ctx.lineWidth = u(1);
      ctx.beginPath();
      ctx.arc(cx, cy, u(3), 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = config.fgColor;
      ctx.beginPath();
      ctx.arc(cx, cy, u(1.5), 0, Math.PI * 2);
      ctx.fill();
    } else {
      const outerR = config.eyeStyle === "rounded" ? u(1.45) : 0;
      const coreR = config.eyeStyle === "rounded" ? u(0.75) : 0;

      ctx.strokeStyle = config.fgColor;
      ctx.lineWidth = u(1);
      drawRoundedRectPath(ctx, u(ox + 0.5), u(oy + 0.5), u(6), u(6), outerR);
      ctx.stroke();

      ctx.fillStyle = config.fgColor;
      drawRoundedRectPath(ctx, u(ox + 2), u(oy + 2), u(3), u(3), coreR);
      ctx.fill();
    }
  }

  // Data modules
  ctx.fillStyle = config.fgColor;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!data[r * size + c]) continue;
      if (isFinderCell(r, c, size)) continue;
      if (isInsideLogoCutout(r, c, size, config)) continue;

      const x = quietZone + c;
      const y = quietZone + r;

      if (config.moduleStyle === "dots") {
        ctx.beginPath();
        ctx.arc(u(x + 0.5), u(y + 0.5), u(0.43), 0, Math.PI * 2);
        ctx.fill();
      } else if (config.moduleStyle === "rounded") {
        drawRoundedRectPath(
          ctx,
          u(x + 0.06),
          u(y + 0.06),
          u(0.88),
          u(0.88),
          u(0.28)
        );
        ctx.fill();
      } else {
        const x0 = Math.floor(u(x));
        const y0 = Math.floor(u(y));
        const x1 = Math.ceil(u(x + 1));
        const y1 = Math.ceil(u(y + 1));
        ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      }
    }
  }

  // Center Logo
  if (config.logoDataUrl && logoBoxUnits > 0) {
    const pad = Math.max(0.55, logoBoxUnits * 0.11);
    const badgeX = u(logoOriginUnits - pad);
    const badgeY = u(logoOriginUnits - pad);
    const badgeSize = u(logoBoxUnits + pad * 2);
    const badgeR = badgeSize * 0.22;

    if (!config.transparentBg) {
      ctx.fillStyle = config.bgColor;
      drawRoundedRectPath(ctx, badgeX, badgeY, badgeSize, badgeSize, badgeR);
      ctx.fill();
    }

    const img = await loadImage(config.logoDataUrl);
    const lx = u(logoOriginUnits);
    const ly = u(logoOriginUnits);
    const ls = u(logoBoxUnits);

    ctx.save();
    drawRoundedRectPath(ctx, lx, ly, ls, ls, ls * 0.16);
    ctx.clip();

    // Cover fit
    const imgRatio = img.width / img.height;
    let drawW = ls;
    let drawH = ls;
    let drawX = lx;
    let drawY = ly;
    if (imgRatio > 1) {
      drawW = ls * imgRatio;
      drawX = lx - (drawW - ls) / 2;
    } else if (imgRatio < 1) {
      drawH = ls / imgRatio;
      drawY = ly - (drawH - ls) / 2;
    }
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
    ctx.restore();
  }

  // Bottom CTA Frame Label
  if (hasFrame) {
    const label = config.frameLabel.trim().slice(0, 32);
    const barX = u(framePadding);
    const barY = u(qrUnits);
    const barW = u(totalWidth - framePadding * 2);
    const barH = u(frameHeight);
    const barR = Math.min(barH * 0.28, u(qrUnits * 0.04));

    ctx.fillStyle = config.frameBgColor;
    drawRoundedRectPath(ctx, barX, barY, barW, barH, barR);
    ctx.fill();

    const fontSize = Math.min(
      barH * 0.44,
      (barW * 0.84) / Math.max(6, label.length * 0.62)
    );
    ctx.fillStyle = config.frameTextColor;
    ctx.font = `700 ${fontSize.toFixed(1)}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, widthPx / 2, barY + barH / 2 + fontSize * 0.03);
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Failed to encode PNG blob."));
      },
      "image/png",
      1
    );
  });
}

export function downloadQrBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadQrSvg(svgMarkup: string, filename: string): void {
  const blob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
  downloadQrBlob(blob, filename);
}
