import { stage } from "./objects";
import { ACTIVE_TOOLS } from "@/data/tools";
import { wandMask, keyMask, renderCutout } from "@/lib/bg-cutout";
import { extractPaletteFromImage } from "@/lib/palette-tools";
import { drawAudiogramFrame, AUDIOGRAM_THEMES } from "@/lib/audiogram-studio";
import { Studio3DRenderer } from "@/lib/device-mockup-3d-video/webgl-renderer";
import { drawCoverImage } from "@/lib/creator-canvas";

const W = 1920,
  H = 1080,
  X = W / 2,
  Y = H / 2,
  pi = Math.PI;
const paper = "#f8f6ee",
  ink = "#141312",
  orange = "#ff5b22",
  blue = "#1439d7",
  butter = "#ffea78",
  white = "#fff";
const font = "dm-sans",
  mono = "geist-mono",
  display = "anton",
  italic = "bodoni-moda";
const clamp = (u) => Math.min(1, Math.max(0, u)),
  ramp = (t, a, b) => clamp((t - a) / (b - a));
const e = (t, a, b) => {
  const u = ramp(t, a, b);
  return u * u * u * (10 + u * (-15 + 6 * u));
};
const go = (t, a, b) => 1 - (1 - ramp(t, a, b)) ** 4,
  mix = (a, b, u) => a + (b - a) * u;
const pulse = (t, a, b) => Math.sin(pi * ramp(t, a, b));
function canvas(w = W, h = H) {
  return Object.assign(document.createElement("canvas"), { width: w, height: h });
}
const main = canvas(),
  audioFrame = canvas(1280, 720),
  hardware = canvas(),
  phoneScreen = canvas(960, 2080),
  img = {};
let c = main.getContext("2d", { alpha: false }),
  world,
  gpu,
  colors,
  bands,
  collection,
  grain;
function group(draw, opacity = 1) {
  if (opacity <= 0) return;
  c.save();
  c.globalAlpha *= clamp(opacity);
  draw();
  c.restore();
}
function at(x, y, k, draw, a = 0, opacity = 1) {
  if (k <= 0.0001) return;
  group(() => {
    c.translate(x, y);
    c.rotate(a);
    c.scale(k, k);
    draw();
  }, opacity);
}
function make(w, h, draw) {
  const last = c,
    el = canvas(w, h);
  c = el.getContext("2d");
  draw();
  c = last;
  return el;
}
function shape(x, y, w, h, r = 0) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}
function fill(color, stroke = 0) {
  if (stroke) {
    c.strokeStyle = color;
    c.lineWidth = stroke;
    c.stroke();
  } else {
    c.fillStyle = color;
    c.fill();
  }
}
function box(x, y, w, h, color, r = 0, stroke = 0) {
  shape(x, y, w, h, r);
  fill(color, stroke);
}
function disk(x, y, r, color, stroke = 0) {
  if (r <= 0) return;
  c.beginPath();
  c.arc(x, y, r, 0, 2 * pi);
  fill(color, stroke);
}
function line(x, y, x1, y1, col, l = 2) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x1, y1);
  c.lineCap = "round";
  fill(col, l);
}
function text(value, x, y, size, col = ink, weight = 620, f = font, align = "center", spacing = -0.042) {
  c.font = (f === italic ? "italic " : "") + (f === display ? 400 : weight) + " " + size + "px " + f;
  c.letterSpacing = size * spacing + "px";
  c.textAlign = align;
  c.textBaseline = "middle";
  c.fillStyle = col;
  c.fillText(value, x, y);
}
function index(value, x, y, size, col = ink, align = "center") {
  text(value, x, y, size, col, 550, mono, align, 0.036);
}
function logo(x, y, size) {
  at(x, y, size / 100, () => {
    c.drawImage(img.logo, -382, -58, 116, 116);
    text("CreatorBench", -239, 1, 100, ink, 680, "geist", "left", -0.062);
  });
}
function photo(image, x, y, w, h, r = 0, zoom = 1, fx = 0.5, fy = 0.5) {
  group(() => {
    c.translate(x, y);
    shape(0, 0, w, h, r);
    c.clip();
    drawCoverImage(c, image, w, h, fx, fy, 0, zoom);
  });
}
function shade(draw, amount = 0.22, blur = 45, dy = 19) {
  group(() => {
    c.shadowOffsetY = dy;
    c.shadowBlur = blur;
    c.shadowColor = "rgba(25,14,7," + amount + ")";
    draw();
  });
}
function cursor(x, y, t, when, opacity = 1) {
  const m = ramp(t, when, when + 0.4);
  if (m > 0 && m < 1) disk(x, y, m * 79, white, (1 - m) * 7);
  at(
    x,
    y,
    1 - 0.3 * pulse(t, when - 0.085, when + 0.09),
    () => {
      const arrow = new Path2D("M0 0 L15 64 L29 40 L58 33 Z");
      c.lineJoin = "round";
      c.lineWidth = 8;
      c.strokeStyle = white;
      c.fillStyle = ink;
      shade(() => c.stroke(arrow), 0.23, 10, 4);
      c.fill(arrow);
    },
    -0.07,
    opacity,
  );
}
function wash(col) {
  box(0, 0, W, H, col);
}
function texture() {
  let state = 567;
  return make(320, 320, () => {
    const p = c.createImageData(320, 320);
    for (let i = 0; i < p.data.length; i += 4) {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      p.data[i] = p.data[i + 1] = p.data[i + 2] = state >>> 24;
      p.data[i + 3] = 255;
    }
    c.putImageData(p, 0, 0);
  });
}
function tooth(strength = 0.055) {
  group(() => {
    c.globalCompositeOperation = "overlay";
    c.fillStyle = c.createPattern(grain, "repeat");
    c.fillRect(0, 0, c.canvas.width, c.canvas.height);
  }, strength);
}
function burst(x, y, r, color, n = 19) {
  c.beginPath();
  for (let i = 0; i < 2 * n; i++) {
    const a = (i * pi) / n,
      u = i % 2 ? r * 0.82 : r;
    c.lineTo(x + u * Math.cos(a), y + u * Math.sin(a));
  }
  c.closePath();
  fill(color);
}
function jacket() {
  return make(1254, 1254, () => {
    c.drawImage(img.artist, 0, 0);
    text("SIDE A", 47, 142, 218, paper, 400, display, "left", -0.03);
    index("M I R A     /     0 1", 58, 285, 28, paper, "left");
    group(() => {
      c.translate(1021, 1043);
      c.rotate(-0.18);
      burst(0, 0, 169, butter, 25);
      text("STEREO", 0, -27, 48, ink, 900);
      text("33⅓", 0, 36, 62, ink, 720, italic);
    });
    tooth(0.12);
  });
}
function vinyl() {
  return make(1200, 1200, () => {
    disk(600, 600, 600, "#121117");
    const shine = c.createConicGradient(0, 600, 600);
    for (let j = 0; j <= 4; j++) {
      shine.addColorStop(j / 4, "#100f14");
      if (j < 4) {
        shine.addColorStop((j + 0.42) / 4, j % 2 ? "#36343e" : "#1b1b24");
        shine.addColorStop((j + 0.53) / 4, j % 2 ? "#51515b" : "#272631");
      }
    }
    disk(600, 600, 594, shine);
    for (let r = 203; r < 592; r += 3) disk(600, 600, r, r % 10 < 3 ? "#00000085" : "#00000050", 1.55);
    disk(600, 600, 195, orange);
    disk(600, 600, 182, ink, 2);
    text("SIDE A", 600, 501, 85, ink, 400, display);
    index("MIRA   /   33 RPM", 600, 695, 21);
    disk(600, 600, 14, ink);
    disk(600, 600, 8, paper);
    disk(600, 600, 599, "#111111", 2);
    c.clip();
    tooth(0.11);
  });
}
function prepareCutout() {
  const photo = make(1536, 1024, () => {
    wash("#8fafff");
    c.drawImage(img.tape, 0, 0);
  });
  const pixels = photo.getContext("2d").getImageData(0, 0, 1536, 1024);
  const mask = wandMask(pixels, new Uint8Array(1536 * 1024).fill(255), { x: 10, y: 10 }, 13);
  const cut = canvas();
  renderCutout(
    cut,
    pixels,
    1536,
    keyMask(pixels, { mask }, "#8fafff", 11, 0.6),
    { feather: 1, outline: 0, outlineColor: white },
    { kind: "transparent" },
  );
  return cut;
}
function labelTool(name, x, y, k, opacity = 1) {
  at(
    x,
    y,
    k,
    () => {
      c.font = "640 34px " + font;
      c.letterSpacing = "-1.42px";
      const w = c.measureText(name).width + 134;
      shade(() => box(-w / 2, -43, w, 86, white, 45), 0.1, 24, 6);
      c.drawImage(img.logo, -w / 2 + 17, -26, 52, 52);
      text(name, -w / 2 + 87, 1, 34, ink, 640, font, "left");
    },
    0,
    opacity,
  );
}
// One analogue master meets a single browser tab.
function opening(t) {
  const settle = e(t, 0.24, 1.37),
    across = e(t, 1.87, 2.64),
    zoom = e(t, 3.54, 4.24);
  const tx = mix(962, 566, across);
  const x = mix(1400, tx, settle),
    y = mix(692, 428, settle);
  const scale = mix(2.7, 0.635, settle);
  const rx = mix(-0.26, 0.025, settle),
    ry = mix(-0.37, 0.07, settle);
  const rz = mix(-0.19, 0.115, settle) - 0.024 * Math.sin(3 * t);
  const tape = world.cassette(t, [x, y, scale, rx, ry, rz]);
  group(
    () => {
      c.translate(960, 540);
      c.scale(1 + zoom * 1.26, 1 + zoom * 1.26);
      c.translate(-960 - 392 * zoom, -540 + 110 * zoom);
      shade(() => c.drawImage(tape, 0, 0), 0.24, 48, 29);
      const title = go(t, 1.02, 1.55);
      at(tx, 755 + 125 * (1 - title), 1, () => text("One track.", 0, 0, 114, ink, 660), 0, title);
      const tab = go(t, 2.04, 2.71),
        press = pulse(t, 3.41, 3.62);
      at(
        1350,
        425 + 120 * (1 - tab),
        tab * (1 - 0.045 * press),
        () => {
          shade(() => box(-302, -158, 604, 316, "#dfdcd4", 36), 0.17, 45, 21);
          group(() => {
            shape(-302, -158, 604, 316, 36);
            c.clip();
            box(-170, -126, 378, 101, paper, 23);
            box(-305, -43, 612, 205, paper);
            for (let i = 0; i < 3; i++) disk(-260 + i * 32, -83, 10, ["#ef765d", "#f4bd50", "#7ab673"][i]);
            c.drawImage(img.logo, -147, -110, 52, 52);
            text("CreatorBench", -79, -83, 34, ink, 650, font, "left");
            text("×", 170, -85, 32);
            text("+", 253, -85, 39);
            box(-211, -3, 478, 68, "#eae7df", 37);
            text("creatorbench.cc", 30, 32, 32, ink, 550);
            text("←", -258, 31, 41);
            box(-302, 91, 604, 70, white);
          });
        },
        0.06 * (1 - tab),
        tab,
      );
      at(1350, 755 + 75 * (1 - tab), 1, () => text("One tab.", 0, 0, 113, ink, 620, italic), 0, tab);
      const f = e(t, 2.57, 3.44);
      cursor(
        mix(1628, 1368, f),
        mix(750, 379, f) - 42 * Math.sin(pi * f),
        t,
        3.5,
        e(t, 2.58, 2.85) * (1 - zoom),
      );
    },
    1 - e(zoom, 0.52, 1),
  );
}
function check() {
  return make(80, 80, () => {
    box(0, 0, 80, 80, "#f4f2ee");
    for (const v of [0, 40]) box(v, v, 40, 40, "#deddd9");
  });
}
function thumbnail(t) {
  const u = e(t, 6.23, 7.07),
    move = e(t, 7.94, 8.55),
    zoom = e(t, 8.9, 9.58);
  const v = e(t, 3.6, 4.23),
    exit = e(t, 9.6, 10.24);
  const x = mix(1330, X, v) - 2100 * exit,
    y = mix(585, 540, v);
  const k = mix(0.013, 0.78, v) + 0.22 * zoom;
  const reveal = e(t, 5.18, 5.85);
  const px = mix(0, 403, move),
    py = -20 - 71 * Math.sin(pi * move);
  at(
    x,
    y,
    k,
    () => {
      shade(() => box(-X, -Y, W, H, paper, 45 * (1 - zoom)), 0.17, 70, 27);
      group(() => {
        shape(-X, -Y, W, H, 45 * (1 - zoom));
        c.clip();
        box(-X, -Y, W, H, "#8fafff");
        group(() => {
          disk(668, -245, reveal * 1920, c.createPattern(img.check, "repeat"));
        });
        group(() => {
          box(-X, -Y, W, H, butter);
          for (let j = 0; j < 18; j++) line(-X, 265 + j * 11, X, 265 + j * 11, "#141312", 2);
          const m = go(t, 8.43, 8.7);
          at(
            -435,
            -50,
            1,
            () => {
              text("PLAY IT", 0, -139, 257, ink, 400, display);
              text("LOUD", 0, 128, 304, ink, 400, display);
            },
            0,
            m,
          );
          index("MIRA    /    THE NEW MIXTAPE", -847, -419, 34, ink, "left");
          tooth(0.21);
        }, u);
        group(() => {
          at(
            px,
            py,
            1 - 0.14 * move,
            () => {
              shade(() => c.drawImage(img.cut, -550, -366.67, 1100, 733.34), 0.32 * u, 28, 22 * u);
              group(
                () => {
                  box(-538, -345, 1076, 690, blue, 0, 4);
                  for (const i of [-1, 1])
                    for (const j of [-1, 1]) {
                      box(i * 538 - 14, j * 345 - 14, 28, 28, white, 4);
                      box(i * 538 - 14, j * 345 - 14, 28, 28, blue, 4, 4);
                    }
                },
                e(t, 7.1, 7.39) * (1 - e(t, 8.52, 8.79)),
              );
            },
            -0.215 * move,
          );
        });
        group(
          () => {
            box(-200, 321, 400, 107, ink, 55);
            text("Magic wand", 42, 376, 42, white, 570);
            line(-142, 396, -93, 349, white, 8);
            disk(-139, 349, 7, white);
            disk(-101, 394, 5, white);
          },
          1 - e(u, 0, 0.18),
        );
        const f = e(t, 4.25, 5.12);
        cursor(
          mix(56, 666, f),
          mix(340, -246, f) + 76 * Math.sin(pi * f),
          t,
          5.18,
          e(t, 4.12, 4.44) * (1 - e(t, 5.68, 6.12)),
        );
        const drag = e(t, 7.29, 7.9);
        cursor(px + mix(428, 65, drag), py + mix(302, 22, drag), t, 7.94, drag * (1 - e(t, 8.59, 8.86)));
      });
    },
    -0.035 * exit,
    go(v, 0, 0.19),
  );
  layerName(t, "Background Eraser", 4.03, 6.12);
  layerName(t, "YouTube Thumbnail Designer", 6.7, 8.55);
}
function layerName(t, name, from, to) {
  const r = e(t, from, from + 0.31) * (1 - e(t, to, to + 0.27));
  labelTool(name, X, 47 + 15 * r, 1.06, r);
}
function record(t) {
  const arrive = e(t, 9.6, 10.24),
    pull = e(t, 10.01, 10.96),
    flat = e(t, 10.96, 11.83),
    exit = e(t, 13.42, 14.2);
  const cx = 960 - 280 * pull - 127 * flat + 2000 * (1 - arrive),
    cy = 545 + 45 * (1 - arrive);
  const k = 1.08 - 0.14 * flat;
  const j = [cx, cy, k, 0.155 * (1 - flat), -0.33 * (1 - flat), 0.092 * (1 - flat)];
  const d = [cx + 560 * pull * (1 - flat), cy, k, 0.155 * (1 - flat), -0.33 * (1 - flat), 0];
  const image = world.record(t, j, d);
  shade(() => c.drawImage(image, 0, 0), 0.28, 60, 31);
  const select = e(t, 11.45, 11.75);
  at(
    1068 + 110 * (1 - select),
    Y - 34,
    1,
    () => {
      text("Pull colors", 0, -210, 104, ink, 660, font, "left");
      text("from your cover.", 0, -109, 87, ink, 580, italic, "left");
      const a = e(t, 11.82, 12.3);
      group(() => {
        box(4, 42, 516, 117, ink, 61);
        text("Extract palette", 258, 102, 48, white, 600);
      }, 1 - a);
      for (let i = 0; i < 5; i++) {
        const step = go(t, 11.85 + 0.119 * i, 12.34 + 0.119 * i);
        at(
          67 + i * 145,
          132 + 175 * (1 - step),
          1,
          () => {
            box(-65, -112, 130, 224, colors[i], 21);
            index(colors[i], 0, 154, 24, ink);
          },
          0,
          step,
        );
      }
      const m = e(t, 11.12, 11.7);
      cursor(mix(657, 316, m), mix(382, 117, m), t, 11.76, m * (1 - e(t, 11.9, 12.19)));
    },
    0,
    select,
  );
  layerName(t, "Palette & Contrast Lab", 11.33, 13.29);
  if (exit > 0) {
    for (let j = 0; j < 5; j++) {
      const rise = e(t, 13.41 + j * 0.05, 13.91 + j * 0.05);
      box(j * 384, H * (1 - rise), 385, H, colors[j]);
    }
  }
}
const navy = "#0d1320";
function music(t) {
  const data = bands[Math.min(Math.round(t * 30), bands.length - 1)];
  const time = t - 14,
    start = e(time, -0.17, 0.39),
    fade = e(time, 3.51, 4.33);
  const zoom = e(time, -0.07, 1.14);
  const bars = time < 1.71 ? "bars" : "mirrored";
  // The app supplies both waveform presets, driven by the actual master.
  drawAudiogramFrame(audioFrame.getContext("2d"), {
    width: 1280,
    height: 720,
    theme: AUDIOGRAM_THEMES[2],
    accentOverride: orange,
    barCount: 64,
    waveStyle: bars,
    title: "Side A",
    subtitle: "Mira  /  Studio sessions",
    handle: "@mira",
    coverImage: img.cover,
    frequencyData: data,
    progress: t / 28,
    elapsedSec: t,
    totalSec: 28,
  });
  group(() => {
    shape(0, H * (1 - start), W, H);
    c.clip();
    wash(navy);
    const k = mix(2.65, 1.07, zoom) + fade * 1.18;
    const y = mix(379, 558, zoom);
    at(X + fade * 902, y + fade * 390, k, () => {
      shade(() => box(-640, -360, 1280, 720, ink, 29), 0.42, 60, 23);
      shape(-640, -360, 1280, 720, 30);
      c.clip();
      c.drawImage(audioFrame, -640, -360);
    });
    group(
      () => {
        box(204, 89, 66, 66, orange, 17);
        for (let j = 0; j < 5; j++) {
          const h = [10, 26, 36, 21, 12][j];
          box(218 + 8 * j, 122 - h / 2, 4, h, ink, 2);
        }
        text("Audiogram & Waveform Studio", 296, 125, 45, paper, 610, font, "left");
        const press = pulse(t, 17.29, 17.53);
        at(1559, 123, 1 - 0.08 * press, () => {
          box(-151, -48, 302, 96, orange, 50);
          text("Export video", 0, 0, 36, ink, 720);
        });
        const offset = e(time, 1.64, 1.84);
        const labels = ["Bars", "Mirrored", "Line", "Pulse"];
        box(543 + 213 * offset, 940, 204, 78, paper, 40);
        labels.forEach((s, j) =>
          text(
            s,
            645 + 213 * j,
            980,
            34,
            (j === 0 && offset < 0.5) || (j === 1 && offset >= 0.5) ? ink : "#aeaebb",
            610,
          ),
        );
        const move = e(t, 14.89, 15.66),
          toTop = e(t, 16.42, 17.37);
        cursor(
          mix(mix(524, 891, move), 1584, toTop) + 122 * Math.sin(toTop * pi),
          mix(mix(840, 982, move), 128, toTop),
          t,
          t < 16.4 ? 15.7 : 17.42,
          move,
        );
      },
      e(time, 0.68, 1.15) * (1 - e(time, 3.48, 3.77)),
    );
  }, 1);
}
function player(t) {
  const previous = c;
  c = phoneScreen.getContext("2d");
  const freq = bands[Math.round(t * 30)];
  box(0, 0, 960, 2080, "#0e0e14");
  const g = c.createLinearGradient(0, 0, 0, 1940);
  g.addColorStop(0, "#123bdc");
  g.addColorStop(0.63, "#0e162f");
  g.addColorStop(1, "#0b0c12");
  box(0, 0, 960, 2080, g);
  text("⌄", 91, 188, 71, white);
  index("N O W   P L A Y I N G", 480, 208, 30, paper);
  text("···", 869, 201, 61, white);
  photo(img.cover, 61, 327, 838, 838, 22);
  text("Side A", 69, 1295, 106, paper, 650, font, "left");
  text("Mira", 72, 1405, 61, "#c0c6e1", 510, font, "left");
  text("+", 841, 1332, 83, paper);
  disk(841, 1332, 54, paper, 4);
  for (let i = 0; i < 64; i++) {
    const h = freq[i] * 0.44 + 13;
    box(71 + i * 12.8, 1560 - h / 2, 8.2, h, i < (t / 28) * 64 ? orange : "#646680", 4.1);
  }
  index("0:" + Math.floor(t), 72, 1667, 33, paper, "left");
  index("0:28", 888, 1667, 33, paper, "right");
  disk(480, 1828, 100, paper);
  for (const side of [-1, 1]) {
    box(466 + side * 23, 1786, 28, 83, ink, 6);
    at(480 + side * 257, 1828, 1, () => {
      c.scale(side, 1);
      c.fillStyle = paper;
      c.fill(new Path2D("M-41 -37 L23 0 L-41 37Z"));
      box(23, -37, 12, 74, paper, 3);
    });
  }
  box(299, 2022, 362, 10, paper, 5);
  c = previous;
}
function device(t) {
  const s = t - 17.51,
    appear = e(s, 0.15, 0.77),
    pull = e(s, 0.43, 1.78),
    orbit = e(s, 1.93, 4.95);
  player(t);
  const pose = {
    scale: mix(3.45, 1.31, pull) + 0.12 * orbit,
    rotX: mix(12, -7, orbit),
    rotY: mix(-28, 37, orbit),
    rotZ: mix(-13, 12, orbit),
    posX: mix(0.45, -0.38, orbit) - 0.56 * (1 - pull),
    posY: mix(-0.54, 0.02, pull) + Math.sin(s * 2) * 0.03,
    lightSweep: -1.3 + orbit * 2.6,
  };
  gpu.renderFrame(hardware, {
    device: "iphone-16-pro",
    finish: "black-titanium",
    pose,
    timeSec: s,
    durationSec: 6,
    backdropMode: "transparent",
    screenFit: "cover",
    shadowSoftness: 0,
    sheenIntensity: 0.033,
    filmGrain: 0,
    screenMedia: { element: phoneScreen, width: 960, height: 2080, kind: "image" },
    overlay: { enabled: false },
  });
  group(
    () => {
      disk(705, 255, 1600 * appear, blue);
      c.clip();
      const title = go(s, 1, 1.91) * (1 - e(s, 2.87, 3.6));
      at(
        132 - 670 * (1 - title),
        Y,
        1,
        () => {
          text("Put it", 0, -127, 154, white, 600, font, "left");
          text("in motion.", 0, 37, 155, white, 560, italic, "left");
          const click = pulse(s, 1.87, 2.09);
          at(236, 242, 1 - 0.06 * click, () => {
            box(-236, -53, 472, 106, paper, 56);
            text("Hero Orbit Pan", -21, 0, 43, ink, 645);
            c.fillStyle = blue;
            c.fill(new Path2D("M163 -16 L163 16 L188 0 Z"));
          });
          const a = e(s, 1.12, 1.95);
          cursor(mix(630, 413, a), mix(426, 248, a), s, 1.96, a * (1 - e(s, 2.12, 2.41)));
        },
        0,
        title,
      );
      const more = e(s, 3.13, 3.91);
      at(
        1140 + 440 * (1 - more),
        Y,
        1,
        () => {
          text("3D", 0, -129, 318, butter, 400, display, "left");
          text("Device Mockup", 9, 125, 81, white, 660, font, "left");
          text("Video Studio", 9, 211, 81, white, 660, font, "left");
        },
        0,
        more,
      );
      shade(() => c.drawImage(hardware, 0, 0), 0.54, 74, 51);
      const logoIn = e(s, 1.12, 1.68) * (1 - e(s, 2.8, 3.44));
      group(() => {
        c.drawImage(img.logo, 141, 137, 71, 71);
        text("CreatorBench", 234, 173, 52, paper, 620, font, "left");
      }, logoIn);
      tooth(0.085);
    },
    appear ? 1 : 0,
  );
}
// The launch kit returns as a collection of physical prints around the lockup.
function buildSet() {
  const master = make(800, 450, () => {
    box(0, 0, 800, 450, butter);
    for (let i = 0; i < 18; i++) line(0, 335 + 4.6 * i, 800, 335 + 4.6 * i, ink, 1.4);
    index("MIRA   /   THE NEW MIXTAPE", 45, 52, 14, ink, "left");
    text("PLAY IT", 215, 146, 105, ink, 400, display);
    text("LOUD", 215, 258, 126, ink, 400, display);
    at(568, 215, 1, () => shade(() => c.drawImage(img.cut, -208, -139, 416, 277), 0.3, 18, 11), -0.215);
    tooth(0.23);
  });
  const waveform = make(740, 387, () => {
    box(0, 0, 740, 387, navy);
    photo(img.cover, 45, 41, 84, 84, 9);
    text("Side A", 153, 73, 51, paper, 620, font, "left");
    index("MIRA", 155, 115, 21, orange, "left");
    for (let i = 0; i < 64; i++) {
      const h = 12 + bands[455][i] * 0.58;
      box(48 + i * 10, 241 - h / 2, 6, h, i < 45 ? orange : "#687694", 3);
    }
    box(47, 349, 645, 5, "#45484f", 3);
    box(47, 349, 456, 5, orange, 3);
  });
  const swatches = make(550, 274, () => {
    box(0, 0, 550, 274, white);
    colors.forEach((col, i) => {
      box(18 + i * 104, 17, 98, 191, col, 6);
      index(col, 67 + i * 104, 237, 18, ink);
    });
  });
  return { master, waveform, swatches, disc: vinyl() };
}
function ending(t) {
  const s = t - 22.48,
    end = e(t, 25.25, 26.29);
  const enter = e(s, 0.18, 1.42);
  disk(X, Y, 1200 * e(s, 0.065, 0.81), paper);
  // Each card has a different travel distance and delay.
  function print(art, x, y, width, angle, order, r = 0) {
    const u = go(s, 0.12 + order * 0.076, 1.48 + order * 0.059);
    const distance = 1 + 1.41 * (1 - u) + 0.93 * end;
    const drift = 11 * Math.sin(2.6 * s + order);
    at(
      X + (x - X) * distance,
      Y + (y - Y) * distance + drift,
      width / art.width,
      () => {
        shade(
          () => {
            shape(-art.width / 2, -art.height / 2, art.width, art.height, r);
            fill(paper);
          },
          0.22,
          43,
          18,
        );
        photo(art, -art.width / 2, -art.height / 2, art.width, art.height, r);
      },
      angle + (0.21 * (1 - u) + 0.27 * end) * (order % 2 ? 1 : -1) + 0.025 * Math.sin(s + order),
      u,
    );
  }
  if (end < 1) {
    const release = go(s, 0.12, 1.48),
      d = 1 + 1.36 * (1 - release) + 1.1 * end;
    at(
      X + 805 * d,
      Y + 335 * d,
      0.51,
      () => shade(() => c.drawImage(collection.disc, -600, -600), 0.27, 44, 23),
      -0.98 * s,
      release,
    );
    print(img.cover, 161, 251, 573, -0.19, 1, 12);
    print(collection.master, 1714, 175, 630, 0.179, 0, 22);
    print(collection.swatches, 238, 951, 512, 0.126, 4, 17);
    print(collection.waveform, 1637, 918, 599, -0.15, 3, 25);
    const a = go(s, 0.18, 1.63),
      p = 1 + 1.68 * (1 - a) + 1.1 * end;
    at(
      X - 792 * p,
      Y + 95 * p + 10 * Math.cos(2 * s),
      0.37,
      () => shade(() => c.drawImage(img.cut, -768, -512), 0.32, 43, 26),
      0.235 + 0.04 * Math.sin(s),
      a,
    );
    at(
      960 + 806 * d,
      540 - 100 * d,
      0.9,
      () => {
        burst(0, 0, 167, orange, 20);
        text("ON YOUR", 0, -24, 38, ink, 860);
        text("DEVICE", 0, 23, 42, ink, 860);
      },
      -0.16 + 0.03 * Math.sin(s * 3),
      release,
    );
  }
  const shrink = e(t, 25.54, 26.38);
  logo(X, mix(322, 484, shrink) + 190 * (1 - enter), mix(76, 132, shrink) * enter);
  const word = go(s, 1, 1.6),
    highlight = go(s, 1.55, 2.14);
  at(
    X,
    554 + 68 * (1 - word) + 240 * end,
    1,
    () => {
      text(ACTIVE_TOOLS.length + " free tools.", 0, 0, 148, ink, 700, font, "center", -0.065);
    },
    0,
    word * (1 - end),
  );
  at(
    X,
    730 + 72 * (1 - highlight) + 240 * end,
    1,
    () => {
      text("Zero uploads.", 0, 0, 125, "#d44819", 590, italic, "center", -0.055);
    },
    0,
    highlight * (1 - end),
  );
  const link = go(t, 26.1, 26.77);
  group(() => {
    text("creatorbench.cc", X, 677 + 45 * (1 - link), 62, ink, 565, font);
    const u = e(t, 26.38, 26.96);
    group(() => {
      c.beginPath();
      c.rect(703, 701, 530 * u, 60);
      c.clip();
      c.beginPath();
      c.moveTo(723, 749);
      c.quadraticCurveTo(933, 704, 1194, 736);
      c.lineCap = "round";
      fill(orange, 9);
    });
  }, link);
}
window.setup = async ({ fonts, bands: data, ...art }) => {
  bands = data;
  for (const { name, style, url } of fonts)
    document.fonts.add(
      await new FontFace(name, "url(" + url + ")", {
        weight: name === "anton" ? "400" : "100 900",
        style,
      }).load(),
    );
  for (const [name, src] of Object.entries(art)) {
    img[name] = Object.assign(new Image(), { src });
    await img[name].decode();
  }
  grain = texture();
  img.cover = jacket();
  img.check = check();
  img.cut = prepareCutout();
  world = stage(img.tape, vinyl(), img.cover);
  gpu = new Studio3DRenderer();
  if (!gpu.isWebGL2Active) throw Error("WebGL2 required");
  const entries = await extractPaletteFromImage(await new Promise((r) => img.cover.toBlob(r)), 32);
  colors = [0, 9, 2, 23, 1].map((i) => entries[i].hex);
  collection = buildSet();
};
window.frame = (t, still) => {
  c.imageSmoothingQuality = "high";
  wash(paper);
  if (t < 4.24) opening(t);
  if (t >= 3.6 && t < 10.24) thumbnail(t);
  if (t >= 9.6 && t < 14.4) record(t);
  if (t >= 13.83 && t < 18.34) music(t);
  if (t >= 17.51 && t < 23.37) device(t);
  if (t > 22.48) ending(t);
  return main.toDataURL(still ? "image/png" : "image/jpeg", 0.985).split(",")[1];
};
