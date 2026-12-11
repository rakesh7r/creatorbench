import {
  BACKDROPS, CALLOUT_GAP, CALLOUT_MARGIN, CALLOUT_WIDTH, MOTION_SECONDS,
  STAGE_HEIGHT, STAGE_WIDTH, clamp,
  type DemoStep, type DemoStyle, type Hotspot, type Point,
} from "./model";

export interface Rect extends Point {
  width: number;
  height: number;
}

export interface Scene {
  step: DemoStep;
  image: HTMLImageElement;
}

const W = STAGE_WIDTH;
const H = STAGE_HEIGHT;
const CHROME = 31;
const FONT = "system-ui, sans-serif";

export function stageLayout(step: DemoStep, style: DemoStyle, zoom: number) {
  const frame = {
    x: style.padding,
    y: style.padding,
    width: W - 2 * style.padding,
    height: H - 2 * style.padding,
  };
  const bar = style.chrome ? CHROME : 0;
  const viewport = { ...frame, y: frame.y + bar, height: frame.height - bar };
  const scale = Math.min(viewport.width / step.width, viewport.height / step.height);
  const width = step.width * scale;
  const height = step.height * scale;
  const base = {
    x: viewport.x + (viewport.width - width) / 2,
    y: viewport.y + (viewport.height - height) / 2,
    width,
    height,
  };
  const focus = step.hotspot ?? { x: 0.5, y: 0.5 };
  const shift = (outer: number, size: number, relative: number) =>
    (outer - size * zoom) / 2 +
    clamp(size * zoom * (0.5 - relative), -size * (zoom - 1) / 2, size * (zoom - 1) / 2);
  const media = {
    x: viewport.x + shift(viewport.width, width, focus.x),
    y: viewport.y + shift(viewport.height, height, focus.y),
    width: width * zoom,
    height: height * zoom,
  };
  const hotspot = {
    x: clamp(media.x + focus.x * media.width, viewport.x, viewport.x + viewport.width),
    y: clamp(media.y + focus.y * media.height, viewport.y, viewport.y + viewport.height),
  };
  return { frame, viewport, base, media, hotspot };
}

export function layoutCallout(point: Point, height: number, placement: Hotspot["placement"]): Rect {
  const width = CALLOUT_WIDTH;
  const gap = CALLOUT_GAP;
  const margin = CALLOUT_MARGIN;
  const candidates = {
    top: { x: point.x - width / 2, y: point.y - height - gap },
    bottom: { x: point.x - width / 2, y: point.y + gap },
    left: { x: point.x - width - gap, y: point.y - height / 2 },
    right: { x: point.x + gap, y: point.y - height / 2 },
  };
  const side = placement === "auto"
    ? (["bottom", "top", "right", "left"] as const).find((direction) => {
        if (direction === "bottom") return point.y + gap + height <= H - margin;
        if (direction === "top") return point.y - gap - height >= margin;
        if (direction === "right") return point.x + gap + width <= W - margin;
        return point.x - gap - width >= margin;
      }) ?? "bottom"
    : placement;
  return {
    x: clamp(candidates[side].x, margin, W - width - margin),
    y: clamp(candidates[side].y, margin, H - height - margin),
    width,
    height,
  };
}

function rounded(ctx: CanvasRenderingContext2D, rect: Rect, radius: number) {
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.width, rect.height, radius);
}

function circle(ctx: CanvasRenderingContext2D, point: Point, radius: number) {
  ctx.beginPath();
  ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
}

function paintScene(
  ctx: CanvasRenderingContext2D, scene: Scene, style: DemoStyle, zoom: number, spotlight: number,
  layout = stageLayout(scene.step, style, zoom),
) {
  const { frame, viewport, media, hotspot } = layout;
  const [light, dark] = BACKDROPS[style.backdrop];
  const gradient = ctx.createLinearGradient(0, 0, W, H);
  gradient.addColorStop(0, light);
  gradient.addColorStop(1, dark);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  rounded(ctx, frame, style.radius);
  ctx.shadowColor = "#24141855";
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 13;
  ctx.fillStyle = "#252435";
  ctx.fill();
  ctx.restore();

  ctx.save();
  rounded(ctx, frame, style.radius);
  ctx.clip();
  if (style.chrome) {
    ctx.fillStyle = "#252435";
    ctx.fillRect(frame.x, frame.y, frame.width, CHROME);
    ["#ff867c", "#ffce84", "#87cea1"].forEach((color, index) => {
      ctx.fillStyle = color;
      circle(ctx, { x: frame.x + 16 + index * 14, y: frame.y + CHROME / 2 }, 3.8);
      ctx.fill();
    });
    ctx.font = `600 12px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#fff8ed";
    ctx.fillText(style.title, W / 2, frame.y + CHROME / 2, frame.width - 120);
  }
  ctx.beginPath();
  ctx.rect(viewport.x, viewport.y, viewport.width, viewport.height);
  ctx.clip();
  ctx.fillStyle = "#161522";
  ctx.fillRect(viewport.x, viewport.y, viewport.width, viewport.height);
  ctx.drawImage(scene.image, media.x, media.y, media.width, media.height);
  if (style.spotlight && scene.step.hotspot && spotlight > 0) {
    const dim = ctx.createRadialGradient(hotspot.x, hotspot.y, 23, hotspot.x, hotspot.y, 165);
    dim.addColorStop(0, "transparent");
    dim.addColorStop(1, `rgba(18, 13, 29, ${0.51 * spotlight})`);
    ctx.fillStyle = dim;
    ctx.fillRect(viewport.x, viewport.y, viewport.width, viewport.height);
  }
  ctx.restore();
}

function lines(ctx: CanvasRenderingContext2D, text: string, width: number, maxLines: number) {
  const result: string[] = [];
  let rest = text.trim();
  while (rest && result.length < maxLines) {
    if (ctx.measureText(rest).width <= width) {
      result.push(rest);
      break;
    }
    let end = rest.length - 1;
    const last = result.length === maxLines - 1;
    while (end > 1 && ctx.measureText(rest.slice(0, end) + (last ? "…" : "")).width > width) end--;
    if (!last) {
      const space = rest.lastIndexOf(" ", end);
      if (space > 0) end = space;
    }
    result.push(rest.slice(0, end).trimEnd() + (last ? "…" : ""));
    rest = rest.slice(end).trimStart();
  }
  return result;
}

function paintCallout(ctx: CanvasRenderingContext2D, point: Point, hotspot: Hotspot, accent: string) {
  const padding = 13;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = `700 16px ${FONT}`;
  const title = lines(ctx, hotspot.title, CALLOUT_WIDTH - 2 * padding, 2);
  ctx.font = `400 13px ${FONT}`;
  const body = lines(ctx, hotspot.description, CALLOUT_WIDTH - 2 * padding, 5);
  const cta = hotspot.cta.trim();
  if (!title.length && !body.length && !cta) return null;
  const titleHeight = title.length * 19 + (title.length && body.length ? 4 : 0);
  const bodyHeight = body.length * 17;
  const ctaGap = cta && (title.length || body.length) ? 9 : 0;
  const rect = layoutCallout(point, padding * 2 + titleHeight + bodyHeight + ctaGap + (cta ? 28 : 0), hotspot.placement);
  ctx.save();
  ctx.shadowColor = "#160e2555";
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = "#222031";
  rounded(ctx, rect, 11);
  ctx.fill();
  ctx.restore();

  const top = rect.y + padding;
  ctx.font = `700 16px ${FONT}`;
  ctx.fillStyle = "#fff8ed";
  title.forEach((text, index) => ctx.fillText(text, rect.x + padding, top + index * 19));
  ctx.font = `400 13px ${FONT}`;
  ctx.fillStyle = "#e0d9e8";
  body.forEach((text, index) => ctx.fillText(text, rect.x + padding, top + titleHeight + index * 17));
  if (!cta) return null;

  ctx.font = `700 12px ${FONT}`;
  const button = {
    x: rect.x + padding,
    y: top + titleHeight + bodyHeight + ctaGap,
    width: Math.min(rect.width - 2 * padding, ctx.measureText(cta).width + 22),
    height: 28,
  };
  ctx.fillStyle = accent;
  rounded(ctx, button, 6);
  ctx.fill();
  ctx.textBaseline = "middle";
  ctx.fillStyle = contrastInk(accent);
  ctx.fillText(lines(ctx, cta, button.width - 20, 1)[0] ?? "", button.x + 11, button.y + 14);
  return button;
}

export function contrastInk(accent: string) {
  const channels = accent.slice(1).match(/.{2}/g)?.map((hex) => {
    const channel = parseInt(hex, 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) ?? [1, 1, 1];
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2] > 0.179 ? "#09070e" : "#ffffff";
}

function paintCursor(ctx: CanvasRenderingContext2D, point: Point) {
  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 22);
  ctx.lineTo(6, 17);
  ctx.lineTo(10, 25);
  ctx.lineTo(14, 23);
  ctx.lineTo(10, 15);
  ctx.lineTo(18, 15);
  ctx.closePath();
  ctx.lineWidth = 2;
  ctx.lineJoin = "round";
  ctx.fillStyle = "#211c30";
  ctx.strokeStyle = "#ffffff";
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function ring(ctx: CanvasRenderingContext2D, point: Point, radius: number, opacity: number, color: string) {
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  circle(ctx, point, radius);
  ctx.stroke();
  ctx.restore();
}

export function renderDemoFrame(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  previous: Scene | null,
  style: DemoStyle,
  elapsed: number,
  editing = false,
) {
  const progress = editing ? 1 : clamp(elapsed / MOTION_SECONDS, 0, 1);
  const eased = 1 - (1 - progress) ** 3;
  const zoom = !editing && style.autoZoom && scene.step.hotspot ? 1 + (style.zoom - 1) * eased : 1;
  const layout = stageLayout(scene.step, style, zoom);
  const transitioning = !editing && previous && progress < 1;

  ctx.save();
  ctx.setTransform(ctx.canvas.width / W, 0, 0, ctx.canvas.height / H, 0, 0);
  ctx.imageSmoothingQuality = "high";
  if (transitioning) {
    const previousZoom = style.autoZoom && previous.step.hotspot ? style.zoom : 1;
    paintScene(ctx, previous, style, previousZoom, 0);
    ctx.save();
    ctx.globalAlpha = style.transition === "Slide" ? 1 : eased;
    if (style.transition === "Slide") ctx.translate(W * (1 - eased), 0);
    if (style.transition === "Zoom") {
      const scale = 0.94 + 0.06 * eased;
      ctx.translate(W * (1 - scale) / 2, H * (1 - scale) / 2);
      ctx.scale(scale, scale);
    }
  }
  paintScene(ctx, scene, style, zoom, editing ? 0 : eased, layout);
  if (transitioning) ctx.restore();

  const point = layout.hotspot;
  let cta: Rect | null = null;
  if (scene.step.hotspot) {
    const pulse = Number.isFinite(elapsed) ? (elapsed % 1.6) / 1.6 : 0;
    ctx.globalAlpha = transitioning ? eased : 1;
    if (!editing) ring(ctx, point, 11 + 13 * pulse, 0.75 * (1 - pulse), style.accent);
    ctx.fillStyle = style.accent;
    ctx.strokeStyle = "#231a2b";
    ctx.lineWidth = 2;
    circle(ctx, point, 9);
    ctx.fill();
    ctx.stroke();
    cta = paintCallout(ctx, point, scene.step.hotspot, style.accent);
  }
  if (!editing && scene.step.hotspot) {
    const from = previous
      ? stageLayout(previous.step, style, style.autoZoom && previous.step.hotspot ? style.zoom : 1).hotspot
      : { x: W * 0.52, y: H * 0.74 };
    const travel = 1 - (1 - progress) ** 2;
    const cursor = { x: from.x + (point.x - from.x) * travel, y: from.y + (point.y - from.y) * travel };
    ctx.globalAlpha = 1;
    if (elapsed >= MOTION_SECONDS && elapsed < MOTION_SECONDS + 0.45) {
      const ripple = (elapsed - MOTION_SECONDS) / 0.45;
      ring(ctx, point, 10 + 24 * ripple, 1 - ripple, "#ffffff");
    }
    paintCursor(ctx, cursor);
  }
  ctx.restore();
  return { hotspot: scene.step.hotspot ? point : null, cta };
}
