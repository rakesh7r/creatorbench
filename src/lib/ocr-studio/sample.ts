export function drawSample(canvas: HTMLCanvasElement | null) {
  if (!canvas) return;
  canvas.width = 1200;
  canvas.height = 1480;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff9e9";
  ctx.fillRect(0, 0, 1200, 1480);
  ctx.fillStyle = "#f0dbac";
  ctx.fillRect(88, 195, 1024, 480);
  ctx.fillStyle = "#e46134";
  ctx.beginPath();
  ctx.arc(834, 380, 115, 0, Math.PI * 2);
  ctx.fill();
  for (const [color, ridge] of [
    ["#99b4a5", [450, 360, 444, 300, 423, 468, 390, 510, 380]],
    ["#427771", [485, 537, 442, 514, 473, 502, 447, 375, 443]],
    ["#16443e", [425, 486, 525, 545, 583, 542, 509, 480, 425]],
  ] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(88, 675);
    ridge.forEach((y, i) => ctx.lineTo(88 + 128 * i, y));
    ctx.lineTo(1112, 675);
    ctx.fill();
  }
  ctx.fillRect(88, 1256, 1024, 4);
  ctx.font = "bold 43px Arial";
  ctx.fillText("FIELD NOTES", 88, 130);
  ctx.fillText("VOL. 07", 942, 130);
  ctx.font = "bold 148px Georgia";
  ctx.fillText("Pine Ridge", 85, 877);
  ctx.font = "48px Arial";
  ctx.fillText("The trail follows the river through a pine", 88, 998);
  ctx.fillText("forest. At the crest, turn east for a view", 88, 1075);
  ctx.fillText("of the valley in the morning light.", 88, 1152);
  ctx.font = "bold 43px Arial";
  ctx.fillText("Distance   8 miles", 88, 1362);
  ctx.fillText("Elevation   3200 ft", 735, 1362);
}
