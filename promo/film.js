// A single travel story across five CreatorBench tools. Coordinates are 1920 × 1080.
import { GRADIENT_PRESETS, renderGradient } from "@/lib/gradient-studio";
import { ACTIVE_TOOLS } from "@/data/tools";
import { drawCoverImage } from "@/lib/creator-canvas";
import { drawComparison } from "@/lib/before-after";
import { CAPTION_PRESETS, renderAnimatedCaptionFrame } from "@/lib/auto-caption-studio";
import { DEFAULT_STYLE } from "@/lib/interactive-demo-builder/model";
import { renderDemoFrame } from "@/lib/interactive-demo-builder/renderer";
import { Studio3DRenderer } from "@/lib/device-mockup-3d-video/webgl-renderer";

const W = 1920,
  H = 1080,
  X = 960,
  Y = 540,
  pi = Math.PI;
const paper = "#f8f6f0",
  ink = "#221e1b",
  clay = "#d56837",
  peach = "#ffb385";
const sans = "geist",
  serif = "eb-garamond",
  mono = "geist-mono";
const clamp = (x) => Math.min(1, Math.max(0, x));
const ramp = (t, a, b) => clamp((t - a) / (b - a));
const ease = (t, a, b) => {
  const x = ramp(t, a, b);
  return x * x * x * (10 + x * (-15 + 6 * x));
};
const out = (t, a, b) => 1 - (1 - ramp(t, a, b)) ** 4;
const mix = (a, b, f) => a + (b - a) * f;
const canvas = (w = W, h = H) =>
  Object.assign(document.createElement("canvas"), { width: w, height: h });
const main = canvas(),
  compare = canvas(),
  demo = canvas(),
  device = canvas();
const img = {};
let c = main.getContext("2d", { alpha: false }),
  gpu,
  scenes,
  cards,
  screen;
function layer(draw, alpha = 1) {
  if (alpha <= 0) return;
  c.save();
  c.globalAlpha *= clamp(alpha);
  draw();
  c.restore();
}
function at(x, y, k, draw, angle = 0, alpha = 1) {
  if (k <= 0) return;
  layer(() => {
    c.translate(x, y);
    c.scale(k, k);
    c.rotate(angle);
    draw();
  }, alpha);
}
function art(w, h, draw) {
  const prev = c,
    surface = canvas(w, h);
  c = surface.getContext("2d");
  draw();
  c = prev;
  return surface;
}
function box(x, y, w, h, r, col, stroke = 0) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  if (stroke) {
    c.lineWidth = stroke;
    c.strokeStyle = col;
    c.stroke();
  } else {
    c.fillStyle = col;
    c.fill();
  }
}
function dot(x, y, r, col, stroke = 0) {
  box(x - r, y - r, r * 2, r * 2, r, col, stroke);
}
function line(x, y, x1, y1, col, width = 2) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x1, y1);
  c.lineWidth = width;
  c.strokeStyle = col;
  c.lineCap = "round";
  c.stroke();
}
function gradient(x, y, x1, y1, ...cols) {
  const g = c.createLinearGradient(x, y, x1, y1);
  cols.forEach((col, i) => g.addColorStop(i / (cols.length - 1), col));
  return g;
}
function shadow(x, y, w, h, r, strength = 0.16) {
  layer(() => {
    c.shadowOffsetY = 23;
    c.shadowBlur = 55;
    c.shadowColor = "rgba(49,32,18," + strength + ")";
    box(x, y, w, h, r, paper);
  });
}
function pic(source, x, y, w, h, r = 0, z = 1, fx = 0.5, fy = 0.5) {
  layer(() => {
    c.translate(x, y);
    box(0, 0, w, h, r, ink);
    c.clip();
    drawCoverImage(c, source, w, h, fx, fy, 0, z);
  });
}
function type(size, weight = 500, font = sans, italic = false, tracking = -0.035) {
  c.font = (italic ? "italic " : "") + weight + " " + size + "px " + font;
  c.letterSpacing = size * tracking + "px";
  c.textBaseline = "middle";
}
function txt(
  str,
  x,
  y,
  size,
  col = ink,
  weight = 500,
  font = sans,
  align = "center",
  italic = false,
  tracking = -0.035,
) {
  type(size, weight, font, italic, tracking);
  c.fillStyle = col;
  c.textAlign = align;
  c.fillText(str, x, y);
}
function label(str, x, y, size, col, align = "center") {
  txt(str, x, y, size, col, 550, mono, align, false, 0.065);
}
function brand(x, y, k = 1) {
  at(x, y, k, () => {
    c.drawImage(img.logo, -355, -64, 128, 128);
    txt("CreatorBench", -198, 1, 94, ink, 650, sans, "left", false, -0.055);
  });
}
function pointer(x, y, t, click, k = 1, opacity = 1) {
  const q = ramp(t, click, click + 0.47);
  if (q > 0 && q < 1) layer(() => dot(x, y, 12 + 56 * q, clay, 6 * (1 - q)), 1 - q);
  at(
    x,
    y,
    k * (1 - 0.22 * Math.sin(pi * ramp(t, click - 0.11, click + 0.11))),
    () => {
      c.shadowColor = "#1c0e0045";
      c.shadowBlur = 9;
      c.shadowOffsetY = 4;
      const path = new Path2D("M0 0 L15 55 L26 34 L50 30 Z");
      c.strokeStyle = "white";
      c.lineWidth = 7;
      c.lineJoin = "round";
      c.stroke(path);
      c.shadowColor = "transparent";
      c.fillStyle = clay;
      c.fill(path);
    },
    -0.06,
    opacity,
  );
}
function toolHeader(name, alpha = 1) {
  layer(() => {
    brand(322, 108, 0.51);
    line(541, 84, 541, 133, "#d3ccc3", 2);
    txt(name, 584, 109, 34, ink, 530, sans, "left");
    dot(1575, 108, 8, "#739053");
    txt("On device", 1598, 109, 29, "#58634a", 520, sans, "left");
  }, alpha);
}
function wave(x, y, width, t, cut) {
  const col = "#bdcaa7",
    count = 133;
  for (let i = 0; i < count; i++) {
    const filler = i >= 40 && i < 62;
    const shift = Math.min(22, Math.max(0, i - 40)) * cut;
    const step = width / (count - 22 * cut);
    const h =
      9 +
      87 *
        (0.28 + 0.72 * Math.abs(Math.cos(i * 0.154))) *
        (0.32 + 0.68 * Math.abs(Math.sin(i * 21.2 + 1.1)));
    const xx = x + (i - shift) * step;
    layer(
      () => box(xx, y - h / 2, step * 0.63, h, 4, filler ? clay : xx < x + width * t ? "#668056" : col),
      filler ? 1 - cut : 1,
    );
  }
  const play = x + width * t;
  line(play, y - 65, play, y + 65, ink, 3);
  dot(play, y - 66, 6, ink);
}
function transcript(t) {
  const reveal = ease(t, 1.25, 2.45),
    cut = ease(t, 3.7, 4.38),
    zoom = ease(t, 5, 6.22);
  const localX = mix(960, 424, zoom),
    localY = mix(540, 464, zoom);
  at(960, mix(540, 531.25, zoom), mix(1, 1224 / 552, zoom), () => {
    c.translate(-localX, -localY);
    toolHeader("Text-Based Video Editor", reveal);
    layer(
      () => {
        shadow(112, 208, 1696, 694, 46, 0.12);
        box(112, 208, 1696, 694, 46, "#fffefa");
        box(112, 208, 1696, 694, 46, "#33231616", 2);
        label("TRANSCRIPT", 775, 347, 23, "#8d8379", "left");
        txt("00:00", 1694, 346, 24, "#837b73", 500, mono, "right");
        line(776, 557, 1694, 557, "#e8e3dc");
        const pressed = Math.sin(pi * ramp(t, 3.38, 3.62));
        at(973, 665, 1 - 0.065 * pressed, () => {
          box(-206, -49, 412, 98, 23, cut > 0.6 ? "#dfebd0" : peach);
          txt(cut > 0.6 ? "Filler removed" : "Remove All Fillers (1)", 0, 2, 33, ink, 600);
        });
        line(185, 759, 1735, 759, "#e8e3dc");
        const p = new Path2D("M197 797 l0 42 34 -21 z");
        c.fillStyle = ink;
        c.fill(p);
        wave(282, 818, 1430, 0.09 + 0.18 * ramp(t, 2.45, 3.55) + 0.35 * ease(t, 4, 5.5), cut);
      },
      reveal * (1 - zoom),
    );
    const w = 552,
      h = (w * 9) / 16;
    layer(
      () => {
        c.translate(-205 * (1 - reveal), 0);
        pic(
          img.after,
          424 - w / 2,
          464 - h / 2,
          w,
          h,
          mix(26, 14.43, zoom),
          1.15 - 0.09 * ramp(t, 1, 6),
        );
        c.globalAlpha *= 1 - zoom;
        box(178, 337, 156, 47, 13, "#171911b8");
        txt("lake.mp4", 256, 361, 23, "#fff", 520, mono);
      },
      ease(t, 1.96, 2.47),
    );
    // The opening line resolves into the same sentence in the transcript.
    const a = "This is",
      b = ", um,",
      d = " my favorite escape.";
    const size = 114;
    type(size, 470, serif);
    const [wa, wb, wd] = [a, b, d].map((str) => c.measureText(str).width);
    const width = wa + wb * (1 - cut) + wd;
    const k = mix(1, 915 / (wa + wb + wd), reveal);
    at(
      mix(960, 775 + (width * k) / 2, reveal),
      mix(539, 458, reveal),
      k,
      () => {
        const start = -width / 2;
        const focus = out(t, 0.22, 0.82);
        box(start + wa - 3, -63, (wb + 9) * focus * (1 - cut), 125, 16, "#ffc6a1");
        txt(a, start, 0, size, ink, 470, serif, "left");
        layer(
          () => txt(b, start + wa, -cut * 90, size, ink, 470, serif, "left"),
          1 - ramp(cut, 0, 0.37),
        );
        txt(d, start + wa + wb * (1 - cut), 0, size, ink, 470, serif, "left");
      },
      0,
      1 - zoom,
    );
    const move = ease(t, 2.5, 3.39);
    pointer(
      mix(1470, 1041, move),
      mix(907, 675, move) - 63 * Math.sin(move * pi),
      t,
      3.5,
      1.06,
      ease(t, 2.3, 2.7) * (1 - ease(t, 3.9, 4.44)),
    );
  });
}
const segments = [
  ["This is my favorite escape.", 0, 2.45],
  ["Just an hour from home.", 2.45, 5.6],
].map(([text, start, end]) => ({
  start,
  end,
  words: text.split(" ").map((word, i, arr) => ({
    text: word,
    start: start + (i * (end - start)) / arr.length,
    end: start + ((i + 1) * (end - start)) / arr.length,
    emphasis: "none",
  })),
}));
function caption(t) {
  const s = t - 6.22,
    swap = ease(s, 2.04, 2.36),
    full = ease(t, 10.1, 11.5);
  toolHeader("Auto-Caption Studio", (1 - ease(full, 0, 0.29)) * out(s, 0, 0.46));
  const w = mix(1224, 1920, full),
    h = (w * 9) / 16;
  const x = (W - w) / 2,
    y = mix(187, 0, full);
  shadow(x, y, w, h, 32);
  pic(
    img.after,
    x,
    y,
    w,
    h,
    32 * (1 - full),
    1.06 + 0.095 * ease(s, 0, 2.9) - 0.155 * ease(s, 3.2, 5.28),
    0.5,
    0.5,
  );
  at(x, y, w / W, () => {
    c.globalAlpha *= ease(s, 0, 0.18) * (1 - ease(s, 5, 5.28));
    const preset = CAPTION_PRESETS[swap < 0.45 ? 4 : 1];
    renderAnimatedCaptionFrame(c, W, H, s, segments, {
      ...preset.defaults,
      positionY: 68,
      fontSize: 82,
      preset: preset.id,
      maxWordsPerLine: 5,
      activeColor: swap < 0.45 ? "#ffdf9d" : "#c15024",
    });
  });
  layer(
    () => {
      const pills = [
        ["Clean Apple Glass", 730, 355],
        ["Submagic Pill", 1084, 280],
        ["Karaoke Sweep", 1418, 320],
      ];
      const offset = 108;
      box(mix(552, 944, swap) - offset, 914, mix(355, 280, swap), 85, 43, ink);
      pills.forEach(([str, xx], i) =>
        txt(
          str,
          xx - offset,
          957,
          32,
          (i === 0 && swap < 0.5) || (i === 1 && swap >= 0.5) ? paper : "#645d57",
          560,
        ),
      );
      const m = ease(s, 0.76, 1.9);
      pointer(
        mix(1475, 1028, m),
        mix(780, 965, m) + 68 * Math.sin(pi * m),
        s,
        2,
        1.04,
        ease(s, 0.68, 1.12) * (1 - ease(s, 2.48, 2.95)),
      );
    },
    (1 - ease(full, 0, 0.24)) * out(s, 0, 0.45),
  );
}
const comparison = {
  layout: "horizontal",
  aspect: "16:9",
  padding: 0,
  gap: 0,
  radius: 0,
  title: "",
  backdrop: "solid",
  startColor: paper,
  endColor: ink,
  dividerWidth: 3,
  dividerColor: "#fff9ef",
  handle: "arrows",
  badges: {
    before: { text: "Before", visible: true, color: "#fff8e7", corner: "top-left" },
    after: { text: "After", visible: true, color: "#fff8e7", corner: "top-right" },
  },
};
function reveal(t) {
  const s = t - 11.5,
    pull = ease(s, 0, 1),
    leave = ease(s, 3.63, 4.35);
  const split =
    0.002 +
    0.56 * ease(s, 0, 1.1) +
    0.22 * ease(s, 1.38, 1.95) -
    0.56 * ease(s, 1.95, 2.98) +
    0.21 * ease(s, 2.98, 3.56);
  drawComparison(compare, img, comparison, split);
  const w = mix(W, 1392, pull) * (1 - 0.9 * leave),
    h = (w * 9) / 16;
  const y = mix(Y, 590, pull) - 950 * leave;
  toolHeader("Before / After Comparison Studio", ease(pull, 0.75, 1) * (1 - ease(leave, 0, 0.09)));
  shadow(X - w / 2, y - h / 2, w, h, 32 * pull);
  pic(compare, X - w / 2, y - h / 2, w, h, 32 * pull);
  layer(() => pic(img.after, X - w / 2, y - h / 2, w, h, 32 * pull), 1 - ease(s, 0, 0.27));
  const f = ease(s, 0.45, 1.28);
  pointer(
    X + (split - 0.5) * w + mix(205, 8, f),
    y + mix(187, 6, f),
    s,
    1.36,
    1.12,
    f * (1 - ease(s, 3.3, 3.66)),
  );
}
// Original travel app artwork for both the interactive tour and the device screen.
const pine = "#173e32",
  lime = "#e0f393",
  flame = "#ff6433";
function mountain(x, y, k) {
  at(x, y, k, () => {
    box(-80, -80, 160, 160, 39, pine);
    dot(30, -31, 17, "#ff9058");
    c.fillStyle = lime;
    c.fill(
      new Path2D(
        "M-60 38 L-18 -40 L3 -4 L13 -20 L53 38 L32 38 L14 10 L-4 38 L-27 38 L-9 7 L-18 -8 L-42 38 Z",
      ),
    );
  });
}
function contours(x, y, rx, ry, phase, col, n) {
  for (let j = 0; j < n; j++) {
    c.beginPath();
    for (let i = 0; i <= 180; i++) {
      const a = (i * pi) / 90;
      const r =
        (1 + j * 0.087) *
        (1 +
          0.098 * Math.sin(3 * a + phase + j * 0.09) +
          0.12 * Math.sin(2 * a + phase) +
          0.033 * Math.cos(7 * a - j * 0.09));
      c.lineTo(x + rx * r * Math.cos(a), y + ry * r * Math.sin(a));
    }
    c.closePath();
    c.lineWidth = j % 5 === 0 ? 2.1 : 1.15;
    c.strokeStyle = col;
    c.stroke();
  }
}
function trailMap() {
  return art(1600, 900, () => {
    box(0, 0, 1600, 900, 0, "#e0e8c9");
    for (const [x, y, r, h] of [
      [800, 820, 314, 220],
      [1350, 280, 223, 203],
      [520, 160, 225, 185],
      [1610, 870, 180, 160],
    ]) {
      const g = c.createRadialGradient(x, y, 0, x, y, 470);
      g.addColorStop(0, "#77ab7ba8");
      g.addColorStop(1, "#77ab7b00");
      box(x - 470, y - 470, 940, 940, 0, g);
      contours(x, y, r * 0.34, h * 0.34, x * 0.02, "#53744c4f", 35);
    }
    const lake = new Path2D(
      "M670 443 C683 373 822 355 844 302 S992 174 1123 235 S1140 342 1280 406 S1400 627 1232 670 S1056 588 1004 578 S896 636 837 563 S650 552 670 443",
    );
    c.fillStyle = gradient(700, 200, 1250, 690, "#6fc0b5", "#68adc3");
    c.fill(lake);
    c.lineWidth = 7;
    c.strokeStyle = "#f2f0cb";
    c.stroke(lake);
    const route = new Path2D(
      "M700 612 C835 604 780 746 973 683 S1060 750 1170 735 S1479 662 1440 537 S1366 407 1381 350 S1220 335 1246 216 S1030 94 924 145 S820 252 787 274 S568 330 611 430 Q632 550 700 612",
    );
    c.lineJoin = "round";
    c.strokeStyle = "#fffdf2";
    c.lineWidth = 17;
    c.stroke(route);
    c.lineWidth = 10;
    c.strokeStyle = "#ed5d2a";
    c.stroke(route);
    for (const [x, y] of [
      [700, 612],
      [1246, 216],
      [1381, 350],
      [973, 683],
    ]) {
      dot(x, y, 17, pine);
      dot(x, y, 9, "white");
    }
    txt("Mirror Lake", 1032, 426, 48, "#184957", 500, serif, "center", true);
    box(1085, 102, 325, 79, 40, pine);
    txt("North Lookout", 1247, 143, 34, "white", 550);
    dot(1246, 216, 30, "#ff69294a");
    dot(1246, 216, 19, flame);
    dot(1246, 216, 10, "white");
    box(71, 65, 431, 768, 35, paper);
    pic(img.after, 91, 85, 391, 253, 24);
    label("ROAM   /   TRAIL 01", 115, 405, 21, "#607665", "left");
    txt("Lake Loop", 112, 490, 72, pine, 520, serif, "left");
    txt("Easy   •   4.8 km   •   1h 15m", 115, 562, 28, pine, 470, sans, "left");
    for (let i = 0; i < 72; i++) {
      const h =
        9 + Math.sin(i * 0.06) * 26 + Math.sin(i * 0.13) ** 2 * 40 + Math.cos(i * 0.28) ** 2 * 16;
      box(116 + i * 4.7, 675 - h, 3, Math.max(4, h), 2, "#7ba889");
    }
    box(115, 713, 340, 79, 45, pine);
    txt("Save route", 285, 753, 32, "white", 600);
  });
}
function roamHome() {
  return art(1600, 900, () => {
    pic(img.after, 0, 0, 1600, 900);
    box(0, 0, 1600, 900, 0, gradient(0, 460, 1490, 460, "#0d211eea", "#122b2344", "#16231c00"));
    box(0, 0, 1600, 209, 0, gradient(0, 0, 0, 209, "#112d2a9a", "#14292200"));
    mountain(115, 91, 0.5);
    txt("Roam", 175, 95, 60, "white", 660, sans, "left");
    txt("Trails           Journal           Saved", 1487, 94, 32, "white", 530, sans, "right");
    label("TRAIL GUIDE     /     01", 111, 320, 25, lime, "left");
    txt("Mirror Lake", 100, 452, 136, "white", 480, serif, "left");
    txt("A quiet loop through old-growth forest.", 109, 557, 36, "white", 460, sans, "left");
    box(107, 654, 332, 98, 50, lime);
    txt("View trail   ↗", 273, 705, 39, pine, 590);
  });
}
function buildRoam() {
  const home = roamHome(),
    map = trailMap();
  screen = art(960, 2080, () => {
    pic(img.after, 0, 0, 960, 2080, 0, 1, 0.52);
    box(0, 0, 960, 2080, 0, gradient(0, 0, 0, 2060, "#122a2888", "#0d242300", "#051f1eff"));
    mountain(130, 232, 0.8);
    txt("Roam", 220, 239, 90, "white", 670, sans, "left");
    for (let j = -1; j < 2; j++) line(807, 231 + j * 22, 878, 231 + j * 22, "white", 8);
    label("T R A I L   0 1", 88, 1290, 35, lime, "left");
    txt("Mirror Lake", 74, 1440, 156, "white", 500, serif, "left");
    txt("4.8 km     /     Easy     /     1h 15m", 87, 1599, 47, "white", 500, sans, "left");
    box(82, 1733, 796, 157, 80, lime);
    txt("View trail    ↗", 480, 1814, 65, pine, 620);
  });
  // Match the screen texture to the renderer’s tone mapping.
  const texture = screen.getContext("2d");
  const pixels = texture.getImageData(0, 0, 960, 2080);
  const lut = Array.from({ length: 256 }, (_, v) => Math.round((255 * 0.18 * v) / (1.2 * 255 - v)));
  for (let i = 0; i < pixels.data.length; i++) if (i % 4 !== 3) pixels.data[i] = lut[pixels.data[i]];
  texture.putImageData(pixels, 0, 0);
  return [home, map].map((image, i) => ({
    image,
    step: {
      width: 1600,
      height: 900,
      hotspot: i
        ? {
            x: 0.779,
            y: 0.24,
            title: "Find a viewpoint",
            description: "",
            cta: "Finish tour",
            placement: "left",
          }
        : {
            x: 0.246,
            y: 0.78,
            title: "Pick a trail",
            description: "",
            cta: "Show route",
            placement: "right",
          },
    },
  }));
}
function bridge(t) {
  const s = t - 15.35,
    enter = out(s, 0.03, 0.94),
    exit = ease(s, 2.13, 3.12);
  const fx = ease(s, 0.32, 1.15);
  at(
    X,
    540 + 475 * (1 - enter) - 170 * exit,
    1 - 0.15 * exit,
    () => {
      c.translate(-789, 0);
      txt("Launching an", mix(883, 793, fx), 0, 120, ink, 480, serif, "right");
      mountain(897, -5, 0.86 * fx);
      txt("app, too?", mix(916, 1005, fx), 0, 120, ink, 470, serif, "left", true);
    },
    0,
    enter * (1 - exit),
  );
}
const style = {
  ...DEFAULT_STYLE,
  chrome: false,
  padding: 0,
  radius: 0,
  spotlight: false,
  zoom: 1.045,
  transition: "Slide",
  accent: "#d7f292",
};
function tour(t) {
  const s = t - 17.56,
    enter = ease(s, 0, 1.08),
    leave = ease(s, 6.04, 7);
  const w = 1416 * mix(0.53, 1, enter) * (1 + 0.047 * ramp(s, 1, 6)),
    h = (w * 9) / 16;
  const y = mix(1540, 590, enter) - leave * 1110;
  toolHeader("Interactive Product Demo Builder", enter * (1 - ease(leave, 0, 0.05)));
  const second = s >= 3.94;
  const scene = second ? scenes[1] : scenes[0];
  const dt = second ? s - 3.94 : s - 1.02;
  if (dt >= 0) renderDemoFrame(demo.getContext("2d"), scene, second ? scenes[0] : null, style, dt);
  shadow(X - w / 2, y - h / 2, w, h, 30);
  pic(dt < 0 ? scene.image : demo, X - w / 2, y - h / 2, w, h, 30);
}
function orbit(t) {
  const s = t - 23.6,
    enter = ease(s, 0.04, 1.17),
    turn = ease(s, 0.72, 4.92),
    push = ease(s, 3.65, 5.5);
  const pose = {
    rotX: mix(14, -8, turn),
    rotY: mix(-49, 26, turn),
    rotZ: mix(-10, 9, turn),
    scale: 1.29 + push * 0.95,
    posX: mix(0.47, 0, push),
    posY: 0.023 + 0.035 * Math.sin(s * 1.5) - push * 0.12,
    lightSweep: -1.45 + turn * 2.9,
  };
  gpu.renderFrame(device, {
    device: "iphone-16-pro",
    finish: "natural-titanium",
    pose,
    timeSec: s,
    durationSec: 6,
    backdropMode: "mesh",
    meshBackdropId: "champagne-silk",
    shadowSoftness: 0.43,
    sheenIntensity: 0.073,
    filmGrain: 0.05,
    screenFit: "cover",
    screenMedia: { element: screen, width: 960, height: 2080, kind: "image" },
    overlay: { enabled: false },
  });
  const pull = ease(s, 5.42, 6.68);
  at(X, mix(1740, Y, enter) - 770 * pull, 1 - 0.77 * pull, () => {
    box(-X, -Y, W, H, 50 * (1 - enter + pull), paper);
    c.clip();
    c.drawImage(device, -X, -Y);
    layer(
      () => {
        const x = -717 - 440 * push;
        txt("3D Device", x, -113, 105, ink, 500, serif, "left");
        txt("Mockup Video", x, -3, 105, ink, 500, serif, "left", true);
        box(x, 128, 401, 87, 48, "#fffaf2d9");
        dot(x + 48, 171, 12, clay);
        txt("Hero Orbit Pan", x + 85, 173, 36, ink, 540, sans, "left");
      },
      1 - push * 1.9,
    );
  });
}
// Gallery of sample outputs. The upper and lower rows arc in opposite directions.
function mesh(preset) {
  const surface = canvas(800, 450);
  renderGradient(surface, { ...GRADIENT_PRESETS[preset], grain: 0, overlay: "none" });
  return surface;
}
function makeCards() {
  const pink = mesh(1),
    blue = mesh(4);
  const card = (draw) => art(800, 450, draw);
  const audio = card(() => {
    box(0, 0, 800, 450, 0, "#27243c");
    dot(202, 225, 162, "#0e1019");
    for (let i = 74; i < 158; i += 6) dot(202, 225, i, "#464054", 2);
    dot(202, 225, 68, peach);
    dot(202, 225, 13, ink);
    txt("Field Notes", 562, 148, 68, paper, 500, serif, "center", true);
    for (let i = 0; i < 52; i++) {
      const h = 12 + 90 * Math.abs(Math.sin(i * 0.56) * Math.sin(0.16 * i));
      box(407 + 6.1 * i, 248 - h / 2, 4, h, 2, i < 33 ? "#ffbb8a" : "#9c93be");
    }
    label("PODCAST    /    01", 565, 343, 23, paper);
  });
  const typeCard = card(() => {
    box(0, 0, 800, 450, 0, "#f9c7a2");
    contours(680, 400, 140, 109, 0.4, "#b5532c", 26);
    txt("Aa", 69, 201, 274, "#742e23", 510, serif, "left", true);
    label("TYPE SPECIMEN", 89, 371, 29, "#742e23", "left");
  });
  const stat = card(() => {
    box(0, 0, 800, 450, 0, "#dfebac");
    label("TOTAL LISTENS", 69, 100, 30, pine, "left");
    txt("24,580", 61, 218, 122, pine, 580, sans, "left");
    for (let j = 0; j < 35; j++) {
      const h = 24 + Math.abs(Math.sin(j * 0.83)) * 43 + Math.pow(j / 34, 5) * 249;
      box(68 + 19 * j, 392 - h, 14, h, 7, pine);
    }
  });
  const code = card(() => {
    c.drawImage(blue, 0, 0);
    box(99, 65, 602, 320, 24, "#191b28");
    for (let i = 0; i < 3; i++) dot(139 + 28 * i, 106, 8, ["#eb8278", "#efb35c", "#a1d092"][i]);
    ["const trip = {", "  trail: 'Mirror Lake',", "  distance: '4.8 km'", "};"].forEach((v, i) =>
      txt(v, 142, 180 + i * 50, 35, i === 0 || i === 3 ? "#e6b6fc" : "#b5e9ca", 500, mono, "left"),
    );
  });
  const photo = card(() => {
    pic(img.after, 0, 0, 800, 450);
    box(0, 0, 800, 450, 0, "#14201c42");
    label("THE WEEKEND GUIDE", 400, 128, 25, "white");
    txt("Into the wild", 400, 239, 126, "white", 500, serif, "center", true);
  });
  const palette = card(() => {
    ["#26382d", "#698259", "#fadc83", "#e97c56", "#912b2b"].forEach((col, i) => {
      box(160 * i, 0, 160, 450, 0, col);
      txt(col, 160 * i + 80, 392, 26, i === 2 ? ink : paper, 520, mono);
    });
  });
  const artboard = card(() => {
    c.drawImage(pink, 0, 0);
    dot(400, 225, 151, "#fff7ec", 4);
    for (let i = 0; i < 16; i++) at(400, 225, 1, () => box(-9, 35, 18, 85, 10, paper), (pi * i) / 8);
  });
  return [
    [code, scenes[0].image, typeCard, artboard, audio, scenes[1].image, palette],
    [artboard, palette, stat, photo, code, blue, typeCard],
  ];
}
function outro(t) {
  const s = t - 29.14,
    end = ease(s, 4.06, 5.02);
  const entry = ease(s, 0.48, 1.65);
  if (s < 5.15)
    for (let row = 0; row < 2; row++) {
      const dir = row ? -1 : 1;
      cards[row].forEach((card, i) => {
        const j = i - 3,
          a = out(s, 0.18 + 0.052 * Math.abs(j), 1.7 + 0.062 * Math.abs(j));
        const offset = j * 457 + dir * (670 * (1 - a) + 91 * (2.42 - s));
        const y = Y - dir * (407 - 90 * (offset / 960) ** 2 + 488 * (1 - a) + 530 * end);
        if (Math.abs(offset) > 1300) return;
        at(
          X + offset,
          y,
          0.536,
          () => {
            shadow(-400, -225, 800, 450, 37, 0.13);
            pic(card, -400, -225, 800, 450, 37);
          },
          (dir * 0.189 * offset) / 960,
          a,
        );
      });
    }
  const final = ease(s, 4.17, 5.07),
    showUrl = out(s, 5, 5.75);
  brand(X, mix(421, 488, final) + 64 * (1 - entry), entry * mix(0.89, 1.31, final));
  layer(
    () => {
      const count = ACTIVE_TOOLS.length;
      txt(count + " free tools.", 926, 604 + 100 * end, 108, ink, 490, serif, "right");
      const write = out(s, 1.65, 2.51);
      layer(
        () =>
          txt(
            "Zero uploads.",
            955,
            604 + 100 * end + 38 * (1 - write),
            108,
            clay,
            490,
            serif,
            "left",
            true,
          ),
        write,
      );
    },
    out(s, 1.14, 1.87) * (1 - end),
  );
  layer(() => txt("creatorbench.cc", 960, 678 + 28 * (1 - showUrl), 54, "#924524", 530, sans), showUrl);
}
window.setup = async ({ fonts, ...images }) => {
  for (const { name, url, style } of fonts)
    document.fonts.add(
      await new FontFace(name, "url(" + url + ")", { weight: "100 900", style }).load(),
    );
  for (const [key, src] of Object.entries(images)) {
    img[key] = Object.assign(new Image(), { src });
    await img[key].decode();
  }
  scenes = buildRoam();
  cards = makeCards();
  gpu = new Studio3DRenderer();
  console.log("WebGL2", gpu.isWebGL2Active);
};
window.frame = (t, still) => {
  c.imageSmoothingQuality = "high";
  box(0, 0, W, H, 0, paper);
  if (t < 6.22) transcript(t);
  else if (t < 11.5) caption(t);
  else if (t < 15.85) reveal(t);
  if (t > 15.35 && t < 18.5) bridge(t);
  if (t > 17.56 && t < 24.56) tour(t);
  if (t > 23.6 && t < 30.28) orbit(t);
  if (t > 29.14) outro(t);
  return main.toDataURL(still ? "image/png" : "image/jpeg", 0.98).split(",")[1];
};
