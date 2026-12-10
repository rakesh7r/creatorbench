export const SPONSOR_BEATS = [
  {
    id: "bridge",
    label: "Natural Bridge Segue",
    prompt: "Connect the sponsor to the current topic and disclose the sponsorship.",
  },
  {
    id: "proof",
    label: "Personal Proof",
    prompt: "Describe a specific time you used the product and what happened.",
  },
  {
    id: "points",
    label: "Key Talking Points",
    prompt: "Work the required mentions into your own words.",
  },
  {
    id: "offer",
    label: "Offer / Promo CTA",
    prompt: "Say what viewers get, where to go, and which code to use.",
  },
] as const;

export type SponsorBeats = Record<(typeof SPONSOR_BEATS)[number]["id"], string>;

export const BRIDGE_STARTERS = [
  {
    label: "Problem-Agitate",
    text: "You know when [problem] turns a five-minute job into an hour? Here's what helped me get that time back.",
  },
  {
    label: "Behind-the-Scenes",
    text: "Before we move on, let me show you what I used behind the scenes to get [result].",
  },
  {
    label: "Workflow Tool",
    text: "This is the point in my workflow where I usually need help with [task]. Here's what I reach for.",
  },
  {
    label: "Quick Pause",
    text: "Before we get to [next step], a quick word from the sponsor that helped make this video possible.",
  },
  {
    label: "Viewer Question",
    text: "A question I get a lot is how I handle [task]. Let me show you what I've been using lately.",
  },
  {
    label: "Lesson Learned",
    text: "The first time I tried [task], I made [mistake]. Here's what I changed the next time around.",
  },
] as const;

export const PACING_TARGET = { min: 45, max: 60 } as const;
export const DEFAULT_WPM = 150;

export function classifySponsorPacing(seconds: number): "short" | "on-target" | "long" {
  if (seconds < PACING_TARGET.min) return "short";
  if (seconds > PACING_TARGET.max) return "long";
  return "on-target";
}

function spokenText(text: string) {
  return text.replace(/\[[^\]\r\n]*\]/g, " ");
}

export function estimateSponsorRead(script: string, wpm: number) {
  const words = (spokenText(script).match(/\S+/g) ?? []).filter((word) =>
    /[\p{L}\p{N}]/u.test(word)
  ).length;
  const pace = Number.isFinite(wpm) && wpm > 0 ? wpm : DEFAULT_WPM;
  const seconds = (words * 60) / pace;
  return { words, seconds, band: classifySponsorPacing(seconds) };
}

export function buildSponsorScript(beats: SponsorBeats) {
  return SPONSOR_BEATS.map(({ id }) => beats[id].trim()).filter(Boolean).join("\n\n");
}

function phrase(text: string) {
  const tokens = text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}\p{M}]+[%+]*|[%+]+/gu);
  return tokens?.join(" ") ?? "";
}

// shortcut: recognizes common disclosure wording; review meaning and delivery in the finished read.
const disclosurePatterns = [
  /^(?:this|today['’]s|the) (?:video|episode|segment) is (?:sponsored by|paid for by|a paid partnership with) [\p{L}\p{N}]/iu,
  /^(?:this is (?:an ad for|a paid (?:partnership|sponsorship) with)|(?:today['’]s|our) sponsor is) [\p{L}\p{N}]/iu,
  /^(?:thanks|thank you) to [\p{L}\p{N}].* for sponsoring\b/iu,
];

function hasDisclosure(text: string) {
  return text.split(/[.!?]\s+|\n/).some((line) => {
    const sentence = line.trim().replace(/\s+/g, " ");
    return disclosurePatterns.some((pattern) => pattern.test(sentence));
  });
}

export function checkSponsorRead(beats: SponsorBeats, brief: string, promoCode: string) {
  const spokenBeats = SPONSOR_BEATS.map(({ id }) => spokenText(beats[id]));
  const phrases = spokenBeats.map((beat) => " " + phrase(beat) + " ");
  const checks = brief.split(/\r?\n/).flatMap((line) => {
    const label = line.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, "");
    const requiredPhrase = phrase(label);
    return requiredPhrase
      ? [{ label, present: phrases.some((beat) => beat.includes(" " + requiredPhrase + " ")) }]
      : [];
  });

  const code = promoCode.trim();
  if (code) {
    const literalCode = code.replace(/[.*+?^$()|[\]{}\\]/g, "\\$&");
    const codePattern = new RegExp(
      "(?:^|[^\\p{L}\\p{N}\\p{M}_+-])" + literalCode + "(?![\\p{L}\\p{N}\\p{M}_+-])",
      "iu"
    );
    checks.push({ label: "Promo code " + code, present: spokenBeats.some((beat) => codePattern.test(beat)) });
  }

  const disclosure: "opening" | "later" | "missing" = hasDisclosure(spokenBeats[0])
    ? "opening"
    : spokenBeats.slice(1).some(hasDisclosure)
      ? "later"
      : "missing";
  return { checks, disclosure };
}

export type SponsorDetails = {
  brand: string;
  url: string;
  promoCode: string;
  chapterTimestamp: string;
};

export function isChapterTimestamp(value: string) {
  return /^(?:\d+:)?[0-5]?\d:[0-5]\d$/.test(value.trim());
}

export function buildSponsorDescription(details: SponsorDetails) {
  const { brand, url, promoCode, chapterTimestamp } = details;
  const name = brand.trim();
  if (!name) return "";

  const lines = ["This video is sponsored by " + name + "."];
  if (url.trim()) lines.push("Visit " + url.trim());
  if (promoCode.trim()) lines.push("Use code " + promoCode.trim() + ".");
  if (isChapterTimestamp(chapterTimestamp)) {
    lines.push("", chapterTimestamp.trim() + " Sponsor — " + name);
  }
  return lines.join("\n");
}

export function buildSponsorMarkdown(beats: SponsorBeats, details: SponsorDetails) {
  const script = buildSponsorScript(beats);
  const description = buildSponsorDescription(details);
  const sections = ["# Sponsor read"];
  if (script) sections.push("## Script\n\n" + script);
  if (description) sections.push("## YouTube description\n\n" + description);
  return sections.join("\n\n") + "\n";
}
