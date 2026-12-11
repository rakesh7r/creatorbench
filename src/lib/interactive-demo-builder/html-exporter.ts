import {
  BACKDROPS, CALLOUT_GAP, CALLOUT_MARGIN, MOTION_SECONDS, STAGE_HEIGHT, STAGE_WIDTH,
  type DemoStep, type DemoStyle,
} from "./model";
import { contrastInk, stageLayout } from "./renderer";

const STYLES = `
*{box-sizing:border-box}
[hidden]{display:none!important}
body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#171520;color:#fff8ed;font:15px system-ui,sans-serif;padding:clamp(8px,3vw,36px)}
main{width:min(100%,1100px)}
h1{font-size:clamp(20px,4vw,34px);margin:0 0 .6em;overflow-wrap:anywhere}
#stage{position:relative;isolation:isolate;container-type:inline-size;overflow:hidden;aspect-ratio:16/9;border-radius:12px;background:linear-gradient(130deg,var(--light),var(--dark))}
#frame{position:absolute;inset:var(--padding);border-radius:var(--radius);overflow:hidden;display:flex;flex-direction:column;background:#161522;box-shadow:0 1.4cqw 3.3cqw #24141855}
#chrome{height:3.23cqw;flex:none;position:relative;background:#252435;display:grid;place-items:center;color:#fff8ed;font-size:1.25cqw;font-weight:600}
#chrome[hidden]{display:none}
#chrome span{max-width:75%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#dots{display:flex;position:absolute;left:1.26cqw;gap:.66cqw}
#dots i{width:.8cqw;height:.8cqw;border-radius:50%;background:#ff867c}
#dots i:nth-child(2){background:#ffce84}#dots i:nth-child(3){background:#87cea1}
#viewport{position:relative;flex:1;overflow:hidden}
.shot,.shade{position:absolute;inset:0;overflow:hidden;background:#161522}
.media{position:absolute;max-width:none;transform-origin:top left;transition:transform var(--motion) cubic-bezier(.22,.61,.36,1)}
.shade{background:radial-gradient(circle at var(--focus-x) var(--focus-y),transparent 2.4cqw,#120d1d82 17.2cqw);opacity:0;transition:opacity var(--motion)}
.shade.on{opacity:1}
.fade{animation:fade var(--motion) ease-out both}
.zoom{animation:zoom var(--motion) ease-out both}
.slide{animation:slide var(--motion) cubic-bezier(.22,.61,.36,1) both}
@keyframes fade{from{opacity:0}to{opacity:1}}
@keyframes zoom{from{opacity:0;transform:scale(.94)}to{opacity:1;transform:scale(1)}}
@keyframes slide{from{transform:translateX(100%)}to{transform:translateX(0)}}
#marker,#cursor{position:absolute;z-index:2;transition:left var(--motion) cubic-bezier(.22,.61,.36,1),top var(--motion) cubic-bezier(.22,.61,.36,1)}
#marker{z-index:4;width:max(18px,2.1cqw);height:max(18px,2.1cqw);padding:0;transform:translate(-50%,-50%);border-radius:50%;border:2px solid #231a2b;background:var(--accent)}
#marker::before,#marker::after{position:absolute;inset:-2px;content:"";border:2px solid var(--accent);border-radius:50%;pointer-events:none}
#marker::before{animation:pulse 1.6s ease-out infinite}
#marker::after{border-color:white;animation:pulse .45s var(--motion) ease-out both}
@keyframes pulse{from{transform:scale(1);opacity:1}to{transform:scale(2.5);opacity:0}}
#cursor{width:max(12px,2.15cqw);pointer-events:none;filter:drop-shadow(0 2px 2px #0006)}
#callout{position:absolute;z-index:3;width:clamp(145px,25.2cqw,290px);max-width:calc(100% - 16px);padding:clamp(7px,1.35cqw,16px);border-radius:clamp(6px,1.15cqw,13px);background:#222031;box-shadow:0 .6cqw 1.7cqw #160e2555;animation:fade var(--motion) ease-out both;overflow-wrap:anywhere}
#callout h2{font-size:clamp(12px,1.667cqw,20px);margin:0;color:#fff8ed}
#callout p{font-size:clamp(11px,1.36cqw,16px);margin:4px 0 0;color:#e0d9e8}
#callout h2,#callout p{display:-webkit-box;-webkit-box-orient:vertical;overflow:hidden;-webkit-line-clamp:2}
#callout p{-webkit-line-clamp:4}
#callout h2[hidden],#callout p[hidden]{display:none}
#cta{margin-top:8px;border:0;background:var(--accent);color:var(--accent-ink);font-weight:750;padding:5px 9px;border-radius:6px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
button{font:inherit;cursor:pointer}
button:focus-visible{outline:2px solid white;outline-offset:3px}
nav{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:12px;margin-top:12px}
nav button{border:1px solid #ffffff38;background:#2a2638;color:#fff8ed;border-radius:7px;padding:8px 12px}
nav button:disabled{opacity:.45;cursor:default}
#status{text-align:center;overflow-wrap:anywhere;font-size:clamp(11px,2.2vw,14px)}
progress{display:block;margin-top:12px;width:100%;height:5px;appearance:none;border:0;border-radius:8px;overflow:hidden;background:#ffffff24;color:var(--accent)}
progress::-webkit-progress-bar{background:#ffffff24}progress::-webkit-progress-value{background:var(--accent)}progress::-moz-progress-bar{background:var(--accent)}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}#marker::after{display:none}}
`;

const PLAYER = `
(() => {
  const data = JSON.parse(document.getElementById("tour-data").textContent);
  const { steps, style, width, height, gap, margin } = data;
  const get = (id) => document.getElementById(id);
  const stage = get("stage"), viewport = get("viewport"), cursor = get("cursor"), callout = get("callout");
  let marker = get("marker");
  const title = get("title"), description = get("description"), cta = get("cta");
  const prev = get("prev"), next = get("next");
  const unit = (n) => n / width * 100 + "cqw";
  const clamp = (n, min, max) => Math.max(min, Math.min(n, max));
  const move = (element, point) => {
    element.style.left = point.x / width * 100 + "%";
    element.style.top = point.y / height * 100 + "%";
  };
  let index = 0, frame = 0;
  let point = { x: width * .52, y: height * .74 };
  const advance = () => show((index + 1) % steps.length);
  cta.addEventListener("click", advance);
  const bindMarker = () => marker.addEventListener("click", advance);
  bindMarker();

  function placeCallout() {
    const hotspot = steps[index].hotspot;
    if (!hotspot || callout.hidden) return;
    const scale = stage.clientWidth / width;
    const x = point.x * scale, y = point.y * scale;
    const w = callout.offsetWidth, h = callout.offsetHeight;
    const g = Math.max(11, gap * scale), m = Math.max(4, margin * scale);
    const sides = {
      top: [x - w / 2, y - h - g],
      bottom: [x - w / 2, y + g],
      left: [x - w - g, y - h / 2],
      right: [x + g, y - h / 2],
    };
    const fits = (direction) => {
      if (direction === "bottom") return y + g + h <= stage.clientHeight - m;
      if (direction === "top") return y - g - h >= m;
      if (direction === "right") return x + g + w <= stage.clientWidth - m;
      return x - g - w >= m;
    };
    const side = hotspot.placement === "auto" ? ["bottom", "top", "right", "left"].find(fits) || "bottom" : hotspot.placement;
    callout.style.left = clamp(sides[side][0], m, stage.clientWidth - w - m) + "px";
    callout.style.top = clamp(sides[side][1], m, stage.clientHeight - h - m) + "px";
  }

  function show(target) {
    cancelAnimationFrame(frame);
    const step = steps[target];
    if (!step) return;
    index = target;
    const { layout, hotspot, final } = step;
    const last = viewport.lastElementChild;
    while (viewport.firstElementChild && viewport.firstElementChild !== last) viewport.firstElementChild.remove();
    const shot = document.createElement("div");
    shot.className = "shot" + (last ? " " + style.transition.toLowerCase() : "");
    const image = document.createElement("img");
    image.className = "media";
    image.alt = "";
    image.src = step.src;
    image.style.left = unit(layout.base.x - layout.viewport.x);
    image.style.top = unit(layout.base.y - layout.viewport.y);
    image.style.width = unit(layout.base.width);
    image.style.height = unit(layout.base.height);
    shot.append(image);
    const shade = document.createElement("div");
    shade.className = "shade";
    shade.style.setProperty("--focus-x", unit(final.hotspot.x - layout.viewport.x));
    shade.style.setProperty("--focus-y", unit(final.hotspot.y - layout.viewport.y));
    if (style.spotlight && hotspot) shot.append(shade);
    viewport.append(shot);
    if (last) setTimeout(() => last.remove(), data.motion * 1000);

    const focusedMarker = document.activeElement === marker;
    const updatedMarker = marker.cloneNode(true);
    marker.replaceWith(updatedMarker);
    marker = updatedMarker;
    bindMarker();
    marker.hidden = cursor.hidden = !hotspot;
    if (hotspot) {
      marker.setAttribute("aria-label", hotspot.cta || "Advance tour");
      title.textContent = hotspot.title;
      description.textContent = hotspot.description;
      cta.textContent = hotspot.cta;
      title.hidden = !hotspot.title;
      description.hidden = !hotspot.description;
      cta.hidden = !hotspot.cta;
      move(marker, layout.hotspot);
      if (focusedMarker) marker.focus({ preventScroll:true });
    }
    callout.hidden = !hotspot || !(hotspot.title || hotspot.description || hotspot.cta);
    if (callout.hidden && (focusedMarker || document.activeElement === cta)) next.focus({ preventScroll:true });
    move(cursor, point);
    point = final.hotspot;
    placeCallout();
    stage.getBoundingClientRect();
    frame = requestAnimationFrame(() => {
      image.style.transform = "translate(" + unit(final.media.x - layout.base.x) + "," + unit(final.media.y - layout.base.y) + ") scale(" + step.zoom + ")";
      shade.classList.add("on");
      move(marker, point);
      move(cursor, point);
    });

    prev.disabled = index === 0;
    next.textContent = index === steps.length - 1 ? "Restart ↻" : "Next →";
    get("status").textContent = (index + 1) + " / " + steps.length + " · " + step.name;
    get("progress").value = index + 1;
  }

  get("heading").textContent = get("brand").textContent = document.title = style.title || "Product tour";
  get("chrome").hidden = !style.chrome;
  get("progress").max = steps.length;
  prev.addEventListener("click", () => show(index - 1));
  next.addEventListener("click", advance);
  document.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === "ArrowLeft" && index > 0) { event.preventDefault(); show(index - 1); }
    if (event.key === "ArrowRight") { event.preventDefault(); advance(); }
  });
  new ResizeObserver(placeCallout).observe(stage);
  show(0);
})();
`;

export function buildInteractiveHtml(steps: DemoStep[], style: DemoStyle) {
  const [light, dark] = BACKDROPS[style.backdrop];
  const unit = (size: number) => `${size / STAGE_WIDTH * 100}cqw`;
  const data = JSON.stringify({
    style,
    width: STAGE_WIDTH,
    height: STAGE_HEIGHT,
    gap: CALLOUT_GAP,
    margin: CALLOUT_MARGIN,
    motion: MOTION_SECONDS,
    steps: steps.map((step) => {
      const zoom = style.autoZoom && step.hotspot ? style.zoom : 1;
      return { ...step, zoom, layout: stageLayout(step, style, 1), final: stageLayout(step, style, zoom) };
    }),
  }).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Product tour</title>
<style>${STYLES}</style>
</head>
<body>
<main style="--accent:${style.accent};--accent-ink:${contrastInk(style.accent)};--light:${light};--dark:${dark};--padding:${unit(style.padding)};--radius:${unit(style.radius)};--motion:${MOTION_SECONDS}s">
  <h1 id="heading">Product tour</h1>
  <div id="stage" aria-label="Product tour player">
    <div id="frame"><div id="chrome"><div id="dots" aria-hidden="true"><i></i><i></i><i></i></div><span id="brand"></span></div><div id="viewport"></div></div>
    <button id="marker" type="button" hidden></button>
    <svg id="cursor" viewBox="-1 -1 21 28" aria-hidden="true" hidden><path d="M0 0v22l6-5 4 8 4-2-4-8h8z" fill="#211c30" stroke="white" stroke-width="2" stroke-linejoin="round"/></svg>
    <div id="callout" hidden><h2 id="title"></h2><p id="description"></p><button id="cta" type="button"></button></div>
  </div>
  <nav aria-label="Tour navigation"><button id="prev" type="button">← Previous</button><span id="status" aria-live="polite"></span><button id="next" type="button">Next →</button></nav>
  <progress id="progress" aria-label="Tour progress"></progress>
</main>
<script type="application/json" id="tour-data">${data}</script>
<script>${PLAYER}</script>
</body></html>`;
}
