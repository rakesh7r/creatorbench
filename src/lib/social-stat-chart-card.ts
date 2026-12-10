export const STAT_CARD_DIMENSIONS = {
  "16:9": { width: 1600, height: 900 },
  "4:5": { width: 1080, height: 1350 },
  "1:1": { width: 1200, height: 1200 },
} as const;

export const STAT_CARD_LAYOUTS = {
  "big-milestone": "Milestone Hero",
  "kpi-grid": "KPI Grid",
  "bar-chart": "Bar Chart",
  "before-after-table": "Comparison Table",
} as const;

export const STAT_CARD_THEMES = {
  "obsidian-butter": { name: "Obsidian Butter", background: "#171717", surface: "#232321", ink: "#FAF7EF", muted: "#C4BFB1", accent: "#F8DF79" },
  "crisp-paper": { name: "Crisp Paper", background: "#F7F5EF", surface: "#EEEAE0", ink: "#171D29", muted: "#50596A", accent: "#2C54CA" },
  "emerald-growth": { name: "Emerald Growth", background: "#092920", surface: "#133C30", ink: "#F1FFF8", muted: "#B3D5C5", accent: "#6CE5AE" },
  "sunset-accent": { name: "Sunset Accent", background: "#361E2C", surface: "#492938", ink: "#FFF5ED", muted: "#E9C2CC", accent: "#FFAB82" },
} as const;

export const MAX_BAR_ROWS = 8;
export const MAX_COMPARISON_ROWS = 6;

export type StatCardAspect = keyof typeof STAT_CARD_DIMENSIONS;
export type StatCardLayout = keyof typeof STAT_CARD_LAYOUTS;
export type StatCardTheme = keyof typeof STAT_CARD_THEMES;

export interface StatCardConfig {
  layout: StatCardLayout;
  aspect: StatCardAspect;
  theme: StatCardTheme;
  accent: string;
  backdrop: "plain" | "grid" | "noise";
  title: string;
  handle: string;
  period: string;
  milestone: { value: string; subtitle: string; delta: string; sparkline: string };
  kpiColumns: 2 | 3;
  metrics: { label: string; value: string }[];
  bars: string;
  comparisonHeaders: { before: string; after: string };
  comparisons: { label: string; before: string; after: string }[];
}

export const DEFAULT_STAT_CARD: StatCardConfig = {
  layout: "big-milestone",
  aspect: "16:9",
  theme: "obsidian-butter",
  accent: "",
  backdrop: "grid",
  title: "Audience growth",
  handle: "@yourhandle",
  period: "LAST 30 DAYS",
  milestone: { value: "24.8K", subtitle: "Newsletter subscribers", delta: "18.4", sparkline: "13, 15, 14, 18, 17, 21, 20, 24.8" },
  kpiColumns: 2,
  metrics: [
    { label: "Subscribers", value: "24.8K" },
    { label: "Open rate", value: "48%" },
    { label: "Link clicks", value: "3.2K" },
    { label: "New sign-ups", value: "1,240" },
  ],
  bars: "Organic: 640\nNewsletter: 420\nReferrals: 280\nSocial: 160",
  comparisonHeaders: { before: "Before", after: "After" },
  comparisons: [
    { label: "Subscribers", before: "20.9K", after: "24.8K" },
    { label: "Open rate", before: "39%", after: "48%" },
    { label: "Link clicks", before: "2.1K", after: "3.2K" },
  ],
};

function parseNumber(input: string): number | null {
  const text = input.trim().replace(/^−/, "-");
  if (!/^[+-]?(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d*)?|\.\d+)$/.test(text)) return null;
  const value = Number(text.replaceAll(",", ""));
  return Number.isFinite(value) ? value : null;
}

export function parseSparkline(input: string) {
  const values: number[] = [];
  let invalid = 0;
  for (const token of input.split(/[,;\s]+/).filter(Boolean)) {
    const value = parseNumber(token);
    if (value === null) invalid++;
    else values.push(value);
  }
  return { values, invalid };
}

export function parseBarData(input: string) {
  const rows: { label: string; value: number; display: string }[] = [];
  let invalid = 0;
  for (const line of input.split(/\r?\n/).filter((line) => line.trim())) {
    const split = line.search(/[:\t]/);
    const separator = split < 0 ? line.indexOf(",") : split;
    const label = line.slice(0, separator).trim();
    const display = line.slice(separator + 1).trim();
    const value = parseNumber(display);
    if (separator < 0 || !label || value === null) invalid++;
    else rows.push({ label, value, display });
  }
  return { rows, invalid };
}

function numberRange(values: number[], includeZero: boolean) {
  let min = includeZero ? 0 : (values[0] ?? 0);
  let max = min;
  for (const value of values) {
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  if (min === max) return () => includeZero ? 0 : 0.5;

  // Scale first so a range spanning large positive and negative values stays finite.
  const scale = Math.max(Math.abs(min), Math.abs(max));
  const lower = min / scale;
  const span = max / scale - lower;
  return (value: number) => (value / scale - lower) / span;
}

export function normalizeSparkline(values: number[]) {
  const fraction = numberRange(values, false);
  return values.map((value, index) => ({
    x: values.length === 1 ? 0.5 : index / (values.length - 1),
    y: fraction(value),
  }));
}

export function normalizeBarData(values: number[]) {
  const fraction = numberRange(values, true);
  return { zero: fraction(0), ends: values.map(fraction) };
}

const deltaFormatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 2,
  signDisplay: "exceptZero",
});

export function formatDeltaPercentage(input: string) {
  const value = parseNumber(input.trim().replace(/%$/, ""));
  return value === null ? "" : deltaFormatter.format(value).replace("-", "−") + "%";
}

function luminance(hex: string) {
  const channels = [1, 3, 5].map((offset) => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrast(first: string, second: string) {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export function drawStatCard(ctx: CanvasRenderingContext2D, config: StatCardConfig) {
  const { width, height } = STAT_CARD_DIMENSIONS[config.aspect];
  const theme = STAT_CARD_THEMES[config.theme];
  const accent = /^#[0-9a-f]{6}$/i.test(config.accent) ? config.accent : theme.accent;
  const chartInk = contrast(accent, theme.surface) >= 3 ? accent : theme.accent;
  const accentText = contrast(accent, theme.surface) >= 4.5 ? accent : theme.ink;
  const pillInk = contrast(accent, "#000000") >= 4.5 ? "#000000" : "#FFFFFF";
  const cardHeight = height / width * 1000;
  const margin = 54;
  const innerWidth = 1000 - margin * 2;
  const top = 165;
  const bottom = cardHeight - 94;
  const bodyHeight = bottom - top;
  const wide = config.aspect === "16:9";

  function box(x: number, y: number, w: number, h: number, radius: number, color: string) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fill();
  }

  function line(x: number, y: number, endX: number, endY: number, color: string, weight = 1) {
    ctx.strokeStyle = color;
    ctx.lineWidth = weight;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(endX, endY);
    ctx.stroke();
  }

  function text(value: string, x: number, y: number, size: number, room: number, color: string = theme.ink, weight = 700) {
    value = value.trim();
    if (!value) return;
    ctx.font = `${weight} ${size}px system-ui, sans-serif`;
    const measured = ctx.measureText(value).width;
    if (measured > room) {
      const fitted = Math.max(size * 0.65, size * room / measured);
      ctx.font = `${weight} ${fitted}px system-ui, sans-serif`;
      if (ctx.measureText(value).width > room) {
        const characters = Array.from(value);
        let low = 0;
        let high = characters.length;
        while (low < high) {
          const mid = Math.ceil((low + high) / 2);
          if (ctx.measureText(characters.slice(0, mid).join("") + "…").width <= room) low = mid;
          else high = mid - 1;
        }
        value = characters.slice(0, low).join("") + "…";
      }
    }
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  }

  ctx.save();
  ctx.setTransform(ctx.canvas.width / 1000, 0, 0, ctx.canvas.height / cardHeight, 0, 0);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = theme.background;
  ctx.fillRect(0, 0, 1000, cardHeight);

  if (config.backdrop === "grid") {
    ctx.globalAlpha = 0.12;
    for (let x = margin; x < 1000; x += 32) line(x, 0, x, cardHeight, theme.muted);
    for (let y = 22; y < cardHeight; y += 32) line(0, y, 1000, y, theme.muted);
    ctx.globalAlpha = 1;
  } else if (config.backdrop === "noise") {
    let seed = 71;
    ctx.globalAlpha = 0.19;
    ctx.fillStyle = theme.muted;
    for (let index = 0; index < 4500; index++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const x = seed / 4294967296 * 1000;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      ctx.fillRect(x, seed / 4294967296 * cardHeight, 1.25, 1.25);
    }
    ctx.globalAlpha = 1;
  }

  const period = config.period.trim();
  const title = config.title.trim();
  const handle = config.handle.trim();
  if (period) {
    ctx.font = "700 17px system-ui, sans-serif";
    const badgeWidth = Math.min(innerWidth, ctx.measureText(period).width + 28);
    box(margin, 44, badgeWidth, 32, 6, accent);
    text(period, margin + 14, 60, 17, badgeWidth - 28, pillInk);
  }
  text(title, margin, period ? 113 : 90, 48, innerWidth);
  if (handle) {
    ctx.globalAlpha = 0.5;
    line(margin, cardHeight - 68, 1000 - margin, cardHeight - 68, theme.muted);
    ctx.globalAlpha = 1;
    box(margin, cardHeight - 43, 8, 8, 2, chartInk);
    text(handle, margin + 20, cardHeight - 39, 19, innerWidth - 20, theme.muted, 600);
  }

  if (config.layout === "big-milestone") {
    const { value, subtitle, delta, sparkline } = config.milestone;
    const points = normalizeSparkline(parseSparkline(sparkline).values);
    const hasChart = points.length > 0;
    const panelWidth = wide && hasChart ? innerWidth * 0.54 : innerWidth;
    const panelHeight = !wide && hasChart ? bodyHeight * 0.52 : bodyHeight;
    const heroSize = wide ? 124 : 194;
    const heroX = margin + 30;
    const heroY = top + panelHeight * 0.36;
    const deltaLabel = formatDeltaPercentage(delta);

    box(margin, top, panelWidth, panelHeight, 20, theme.surface);
    text(value, heroX, heroY, heroSize, panelWidth - 60);
    text(subtitle, heroX, top + panelHeight * 0.64, wide ? 27 : 37, panelWidth - 60, theme.muted, 600);
    if (deltaLabel) {
      ctx.font = "700 22px system-ui, sans-serif";
      const badgeWidth = Math.min(panelWidth - 60, ctx.measureText(deltaLabel).width + 28);
      const badgeY = top + panelHeight * 0.79;
      box(heroX, badgeY, badgeWidth, 36, 18, accent);
      text(deltaLabel, heroX + 14, badgeY + 18, 22, badgeWidth - 28, pillInk);
    }

    if (hasChart) {
      const x = wide ? margin + panelWidth + 16 : margin;
      const y = wide ? top : top + panelHeight + 16;
      const w = wide ? innerWidth - panelWidth - 16 : innerWidth;
      const h = bottom - y;
      box(x, y, w, h, 20, theme.surface);
      const left = x + 26;
      const right = x + w - 26;
      const ceiling = y + 33;
      const floor = y + h - 33;
      ctx.globalAlpha = 0.26;
      for (const position of [0, 0.5, 1]) {
        const guideY = ceiling + (floor - ceiling) * position;
        line(left, guideY, right, guideY, theme.muted);
      }
      ctx.globalAlpha = 1;
      const path = points.map((point) => ({
        x: left + (right - left) * point.x,
        y: floor - (floor - ceiling) * point.y,
      }));
      if (path.length > 1) {
        ctx.beginPath();
        ctx.moveTo(path[0].x, path[0].y);
        for (const point of path.slice(1)) ctx.lineTo(point.x, point.y);
        ctx.strokeStyle = chartInk;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.lineTo(path[path.length - 1].x, floor);
        ctx.lineTo(path[0].x, floor);
        ctx.closePath();
        ctx.globalAlpha = 0.13;
        ctx.fillStyle = chartInk;
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      const last = path[path.length - 1];
      box(last.x - 6, last.y - 6, 12, 12, 6, chartInk);
    }
  } else if (config.layout === "kpi-grid") {
    const columns = config.kpiColumns;
    const rows = columns === 2 ? 2 : 1;
    const gap = 16;
    const cellWidth = (innerWidth - gap * (columns - 1)) / columns;
    const cellHeight = (bodyHeight - gap * (rows - 1)) / rows;
    config.metrics.slice(0, columns * rows).forEach((metric, index) => {
      const x = margin + (index % columns) * (cellWidth + gap);
      const y = top + Math.floor(index / columns) * (cellHeight + gap);
      box(x, y, cellWidth, cellHeight, 18, theme.surface);
      box(x + 25, y + cellHeight * 0.22, 25, 4, 2, chartInk);
      text(metric.value, x + 25, y + cellHeight * 0.53, columns === 3 ? 64 : 76, cellWidth - 50);
      text(metric.label, x + 25, y + cellHeight * 0.79, 24, cellWidth - 50, theme.muted, 600);
    });
  } else if (config.layout === "bar-chart") {
    const rows = parseBarData(config.bars).rows.slice(0, MAX_BAR_ROWS);
    box(margin, top, innerWidth, bodyHeight, 20, theme.surface);
    if (rows.length) {
      const { zero, ends } = normalizeBarData(rows.map(({ value }) => value));
      const plotX = margin + 224;
      const plotWidth = innerWidth - 378;
      const baseline = plotX + zero * plotWidth;
      const spacing = (bodyHeight - 34) / rows.length;
      ctx.globalAlpha = 0.5;
      line(baseline, top + 14, baseline, bottom - 14, theme.muted);
      ctx.globalAlpha = 1;
      rows.forEach((row, index) => {
        const y = top + 17 + (index + 0.5) * spacing;
        const end = plotX + ends[index] * plotWidth;
        const barWidth = Math.abs(end - baseline);
        const barHeight = Math.min(44, spacing * 0.55);
        if (barWidth > 0) box(Math.min(baseline, end), y - barHeight / 2, barWidth, barHeight, Math.min(5, barWidth / 2), chartInk);
        text(row.label, margin + 23, y, 23, 180, theme.ink, 600);
        text(row.display, plotX + plotWidth + 17, y, 24, 114, theme.ink);
      });
    }
  } else {
    const rows = config.comparisons.filter(({ label, before, after }) => label.trim() || before.trim() || after.trim()).slice(0, MAX_COMPARISON_ROWS);
    box(margin, top, innerWidth, bodyHeight, 20, theme.surface);
    const left = margin + 26;
    const labelWidth = innerWidth * 0.38;
    const valueWidth = (innerWidth - labelWidth - 52) / 2;
    const beforeX = left + labelWidth;
    const afterX = beforeX + valueWidth;
    const spacing = (bodyHeight - 20) / Math.max(2, rows.length + 1);
    const cellSize = Math.min(32, spacing * 0.58);
    text(config.comparisonHeaders.before, beforeX, top + 10 + spacing / 2, cellSize, valueWidth - 12, theme.muted);
    text(config.comparisonHeaders.after, afterX, top + 10 + spacing / 2, cellSize, valueWidth - 12, accentText);
    rows.forEach((row, index) => {
      const y = top + 10 + (index + 1) * spacing;
      ctx.globalAlpha = 0.35;
      line(left, y, 1000 - left, y, theme.muted);
      ctx.globalAlpha = 1;
      text(row.label, left, y + spacing / 2, cellSize, labelWidth - 14, theme.ink, 600);
      text(row.before, beforeX, y + spacing / 2, cellSize, valueWidth - 12, theme.muted, 600);
      text(row.after, afterX, y + spacing / 2, cellSize, valueWidth - 12);
    });
  }
  ctx.restore();
}
