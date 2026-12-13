// Offline Canvas / WebGL render host. No web server or access to user browser data.
import { chromium } from "playwright-core";
import { build } from "esbuild";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL(".", import.meta.url)));
mkdirSync(".work", { recursive: true });
const data = (path, type) => "data:" + type + ";base64," + readFileSync(path).toString("base64");
const fonts = ["geist", "geist-mono", "eb-garamond", "eb-garamond"].map((name, i) => {
  const style = i === 3 ? "italic" : "normal";
  const url = data(
    `node_modules/@fontsource-variable/${name}/files/${name}-latin-wght-${style}.woff2`,
    "font/woff2",
  );
  return { name, style, url };
});
const sideA = process.argv[2] === "--side-a";
const output = sideA ? "CreatorBench-Side-A" : "CreatorBench";
const score = sideA ? "side-a/groove.py" : "score.py";
const samples = process.argv.slice(sideA ? 3 : 2).map(Number);
const fps = 30,
  duration = sideA ? 28 : 37;
if (!samples.length || (sideA && !existsSync(".work/bands.json")))
  execFileSync(process.env.PYTHON || "python3", [score], { stdio: "inherit" });
if (sideA)
  for (const [name, style] of [
    ["anton", "normal"],
    ["dm-sans", "normal"],
    ["bodoni-moda", "italic"],
  ]) {
    const dir = name === "anton" ? "@fontsource" : "@fontsource-variable";
    fonts.push({
      name,
      style,
      url: data(
        `node_modules/${dir}/${name}/files/${name}-latin-${name === "anton" ? "400" : "wght"}-${style}.woff2`,
        "font/woff2",
      ),
    });
  }
const assets = sideA
  ? {
      fonts,
      logo: data("../public/logo.svg", "image/svg+xml"),
      artist: data("side-a/artist.png", "image/png"),
      tape: data("side-a/tape.png", "image/png"),
      bands: JSON.parse(readFileSync(".work/bands.json", "utf8")),
    }
  : {
      fonts,
      logo: data("../public/logo.svg", "image/svg+xml"),
      before: data("../public/before-after/before.jpg", "image/jpeg"),
      after: data("../public/before-after/after.jpg", "image/jpeg"),
    };
// Clip the flat screen quad to its rounded chassis in the close-up.
// This shader adjustment applies only to the film bundle.
const screenMask = {
  name: "screen-mask",
  setup(builder) {
    builder.onLoad({ filter: /device-mockup-3d-video\/webgl-renderer\.ts$/ }, ({ path }) => {
      let source = readFileSync(path, "utf8");
      // The player canvas is already display-referred. Keep its artwork in sRGB.
      if (sideA)
        source = source.replace(
          "col = col / (col + vec3(0.18)) * 1.16;",
          "if (matId != 3) col = col / (col + vec3(0.18)) * 1.16;",
        );
      const needle = "float cornerDist = roundedBoxSdf(vUv, uScreenCornerRadius);";
      if (!source.includes(needle)) throw Error("Recheck the device shader before rendering.");
      return {
        loader: "ts",
        contents: source.replace(needle, needle + "\n    if (cornerDist > 0.0025) discard;"),
      };
    });
  },
};
const { outputFiles } = await build({
  plugins: [screenMask],
  entryPoints: [sideA ? "side-a/reel.js" : "film.js"],
  bundle: true,
  write: false,
  tsconfig: "../tsconfig.json",
});
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader", "--disable-background-timer-throttling"],
});
try {
  const page = await browser.newPage({ offline: true });
  page.on("console", (msg) => {
    if (msg.type() !== "warning") console.log(msg.text());
  });
  await page.addScriptTag({ content: outputFiles[0].text });
  await page.evaluate((input) => window.setup(input), assets);
  const draw = async (t, still = false) =>
    Buffer.from(await page.evaluate(([t, still]) => window.frame(t, still), [t, still]), "base64");
  if (samples.length) {
    for (const s of samples) writeFileSync(`.work/${s}.png`, await draw(s, true));
  } else {
    const encoder = spawn(
      "ffmpeg",
      [
        "-hide_banner",
        "-loglevel",
        "warning",
        "-y",
        "-f",
        "image2pipe",
        "-framerate",
        String(fps),
        "-vcodec",
        "mjpeg",
        "-i",
        "pipe:0",
        "-i",
        sideA ? ".work/groove.wav" : ".work/score.wav",
        "-vf",
        "scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p",
        "-c:v",
        "libx264",
        "-crf",
        "15",
        "-preset",
        "fast",
        "-threads",
        "4",
        "-colorspace",
        "bt709",
        "-color_primaries",
        "bt709",
        "-color_trc",
        "bt709",
        "-c:a",
        "aac",
        "-b:a",
        "256k",
        "-movflags",
        "+faststart",
        output + ".mp4",
      ],
      { stdio: ["pipe", "inherit", "inherit"] },
    );
    const done = once(encoder, "close");
    try {
      for (let i = 0; i < duration * fps; i++) {
        if (i % 60 === 0) console.log(`Rendering ${i / fps}s / ${duration}s`);
        if (!encoder.stdin.write(await draw(i / fps))) await once(encoder.stdin, "drain");
      }
    } finally {
      encoder.stdin.end();
    }
    if ((await done)[0]) throw Error("Video encode failed");
    writeFileSync(output + ".png", await draw(sideA ? 24.97 : 32.75, true));
  }
} finally {
  await browser.close();
}
