export const COMMUNITY_SQUARE_SIZE = 1080;
export const POLL_OPTION_LETTERS = ["A", "B", "C", "D"] as const;
export const POLL_OPTION_LIMITS = { text: 65, image: 36 } as const;

type PollType = keyof typeof POLL_OPTION_LIMITS;
export type PollOptionLetter = (typeof POLL_OPTION_LETTERS)[number];

export function validatePollOption(value: string, type: PollType) {
  const characters = Array.from(value.trim()).length;
  const limit = POLL_OPTION_LIMITS[type];
  return { characters, limit, valid: characters <= limit && (type === "image" || characters > 0) };
}

export const ENGAGEMENT_HOOKS = [
  { label: "Ask for a vote", text: "Which one would you pick? Vote below and tell me why." },
  { label: "Ask a question", text: "What would you try first? Tell me in the comments." },
  { label: "Invite feedback", text: "What should I cover next? I’d love to hear your ideas." },
  { label: "Tease a reveal", text: "Can you guess what’s coming next? Drop your guess below." },
] as const;

export const TEASER_PRESETS = {
  announcement: {
    label: "Announcement", headline: "Something new is coming", detail: "More details this week",
    background: "#32162a", accent: "#ffb893",
  },
  "new-video": {
    label: "New Video Drop", headline: "The new episode is live", detail: "Watch now on the channel",
    background: "#172b49", accent: "#9de3ff",
  },
  quote: {
    label: "Quote / Hot Take", headline: "Start before you feel ready", detail: "What’s your take?",
    background: "#39245c", accent: "#e2c6ff",
  },
  "behind-the-scenes": {
    label: "Behind the Scenes", headline: "A look behind the camera", detail: "From the making of our next video",
    background: "#173b36", accent: "#baf0b4",
  },
} as const;

export type TeaserPreset = keyof typeof TEASER_PRESETS;

export const TEASER_FILENAME = "youtube-community-teaser.png";
export const POLL_ZIP_FILENAME = "youtube-community-image-poll.zip";

export function pollCardFilename(letter: PollOptionLetter) {
  const position = POLL_OPTION_LETTERS.indexOf(letter) + 1;
  return `poll-option-0${position}-${letter.toLowerCase()}.png`;
}

export function squareCrop(width: number, height: number) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error("Expected positive image dimensions.");
  }

  const side = Math.min(width, height);
  return {
    source: { x: (width - side) / 2, y: (height - side) / 2, size: side },
    output: { width: COMMUNITY_SQUARE_SIZE, height: COMMUNITY_SQUARE_SIZE },
  };
}

export function drawSquareImage(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  width: number,
  height: number,
) {
  const { source, output } = squareCrop(width, height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, source.x, source.y, source.size, source.size, 0, 0, output.width, output.height);
}

function headlineLines(ctx: CanvasRenderingContext2D, headline: string, width: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of headline.split(/\s+/u)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  return [...lines, line];
}

export function drawTeaserCard(
  ctx: CanvasRenderingContext2D,
  { preset, headline, detail }: { preset: TeaserPreset; headline: string; detail: string },
) {
  const size = COMMUNITY_SQUARE_SIZE;
  const { label, background, accent } = TEASER_PRESETS[preset];
  const margin = 86;
  const textWidth = size - margin * 2;

  ctx.fillStyle = background;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = accent;
  ctx.globalAlpha = 0.14;
  if (preset === "new-video") {
    ctx.beginPath();
    ctx.moveTo(535, 38);
    ctx.lineTo(1040, 323);
    ctx.lineTo(535, 608);
    ctx.closePath();
    ctx.fill();
  } else if (preset === "quote") {
    ctx.font = "bold 860px Georgia, serif";
    ctx.textBaseline = "top";
    ctx.fillText("“", 570, 58);
  } else {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    for (const radius of [156, 224, 292, 360]) {
      ctx.beginPath();
      ctx.arc(905, 238, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.strokeRect(48, 48, size - 96, size - 96);

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.font = "700 34px system-ui, sans-serif";
  ctx.fillText(label.toUpperCase(), margin, 140, textWidth);

  const text = headline.trim() || TEASER_PRESETS[preset].headline;
  const family = preset === "quote" ? "Georgia, serif" : "system-ui, sans-serif";
  let fontSize = 112;
  ctx.font = `800 ${fontSize}px ${family}`;
  let lines = headlineLines(ctx, text, textWidth);
  while (lines.length > 4 && fontSize > 56) {
    fontSize -= 8;
    ctx.font = `800 ${fontSize}px ${family}`;
    lines = headlineLines(ctx, text, textWidth);
  }
  if (lines.length > 4) lines = [...lines.slice(0, 3), lines.slice(3).join(" ")];

  ctx.fillStyle = "#fffaf4";
  const lineHeight = fontSize * 1.06;
  const firstLine = 555 - (lines.length - 1) * lineHeight / 2;
  lines.forEach((line, index) => ctx.fillText(line, margin, firstLine + index * lineHeight, textWidth));

  ctx.fillStyle = accent;
  ctx.fillRect(margin, 858, 100, 6);
  ctx.font = "500 40px system-ui, sans-serif";
  ctx.fillText(detail.trim(), margin, 925, textWidth);
}

export function drawPollCard(
  ctx: CanvasRenderingContext2D,
  square: CanvasImageSource,
  { badge, label }: { badge?: PollOptionLetter; label?: string },
) {
  const size = COMMUNITY_SQUARE_SIZE;
  ctx.fillStyle = "#17181d";
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(square, 0, 0, size, size);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  if (badge) {
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.roundRect(42, 42, 140, 140, 28);
    ctx.fill();
    ctx.fillStyle = "#141414";
    ctx.font = "800 78px system-ui, sans-serif";
    ctx.fillText(badge, 112, 112);
  }

  if (label?.trim()) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.84)";
    ctx.fillRect(0, size - 156, size, 156);
    ctx.fillStyle = "#fff";
    ctx.font = "700 64px system-ui, sans-serif";
    ctx.fillText(label.trim(), size / 2, size - 78, size - 96);
  }
}
