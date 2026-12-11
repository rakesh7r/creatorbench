export type HeadlinePlatform = "youtube" | "newsletter" | "serp" | "social";

export type WordClass = "power" | "emotional" | "curiosity" | "uncommon" | "weak";

export type TokenClass = WordClass | "plain" | "gap";

export interface HighlightToken {
  text: string;
  cls: TokenClass;
}

export interface PlatformMeta {
  id: HeadlinePlatform;
  label: string;
  blurb: string;
  idealMin: number;
  idealMax: number;
  desktopChars: number;
  mobileChars: number;
  desktopLabel: string;
  mobileLabel: string;
  pixelBudget: number;
  fontPx: number;
  gradeMin: number;
  gradeMax: number;
  sample: string;
}

export const PLATFORM_ORDER: HeadlinePlatform[] = [
  "youtube",
  "newsletter",
  "serp",
  "social",
];

export const PLATFORM_META: Record<HeadlinePlatform, PlatformMeta> = {
  youtube: {
    id: "youtube",
    label: "YouTube Title",
    blurb: "Desktop keeps about 60 characters. Mobile cuts closer to 48.",
    idealMin: 40,
    idealMax: 60,
    desktopChars: 60,
    mobileChars: 48,
    desktopLabel: "Desktop",
    mobileLabel: "Mobile",
    pixelBudget: 620,
    fontPx: 18,
    gradeMin: 4,
    gradeMax: 9,
    sample: "How I Edit YouTube Videos in 47 Minutes (Without Burnout)",
  },
  newsletter: {
    id: "newsletter",
    label: "Newsletter Subject",
    blurb: "Gmail shows the subject, then the preheader, then it clips.",
    idealMin: 28,
    idealMax: 50,
    desktopChars: 52,
    mobileChars: 33,
    desktopLabel: "Desktop inbox",
    mobileLabel: "Phone inbox",
    pixelBudget: 460,
    fontPx: 14,
    gradeMin: 3,
    gradeMax: 8,
    sample: "Your edit is slow because of this 12-minute habit",
  },
  serp: {
    id: "serp",
    label: "Blog / Google SERP",
    blurb: "Google clips titles by pixel width. 600px is the live check.",
    idealMin: 40,
    idealMax: 65,
    desktopChars: 70,
    mobileChars: 70,
    desktopLabel: "Title width",
    mobileLabel: "Snippet",
    pixelBudget: 600,
    fontPx: 20,
    gradeMin: 5,
    gradeMax: 11,
    sample: "YouTube Editing Workflow: Cut a Video in 47 Minutes",
  },
  social: {
    id: "social",
    label: "X / LinkedIn Hook",
    blurb: "The first line has to land before the fold. X hard-stops at 280.",
    idealMin: 36,
    idealMax: 160,
    desktopChars: 210,
    mobileChars: 125,
    desktopLabel: "LinkedIn desktop",
    mobileLabel: "Mobile fold",
    pixelBudget: 560,
    fontPx: 15,
    gradeMin: 3,
    gradeMax: 9,
    sample:
      "I stopped polishing intros. Watch time went up 18% — here is the ugly cut I use instead.",
  },
};

export const SCORE_WEIGHTS = {
  clarity: 0.22,
  balance: 0.24,
  length: 0.22,
  curiosity: 0.18,
  sentiment: 0.14,
} as const;

export const HEADLINE_MAX = 400;
export const HISTORY_LIMIT = 24;
const STORAGE_KEY = "creatorbench:headline-scorer";
const CHANGE_EVENT = "creatorbench:headline-scorer-change";

const POWER = new Set(
  [
    "announce", "announced", "authentic", "authority", "bargain", "best", "bonus",
    "breakthrough", "brilliant", "checklist", "complete", "confidential", "definitive",
    "discover", "discovered", "easy", "elite", "essential", "exact", "exclusive",
    "expert", "extraordinary", "fast", "faster", "framework", "free", "guaranteed",
    "guide", "hack", "hacks", "immediate", "immediately", "improved", "insider",
    "instant", "instantly", "introducing", "launch", "limited", "master", "new",
    "now", "official", "powerful", "premium", "proven", "quick", "remarkable",
    "results", "revolutionary", "special", "spotlight", "strong", "super", "system",
    "template", "today", "trick", "tricks", "ultimate", "unique", "unlimited",
    "unlock", "unlocked", "urgent", "valuable", "win", "winning",
  ]
);

const EMOTIONAL = new Set(
  [
    "afraid", "angry", "anxiety", "anxious", "awe", "beautiful", "brave", "brutal",
    "burnout", "calm", "crushed", "delight", "delightful", "desperate", "devastated",
    "disgust", "disgusted", "dread", "ecstatic", "embarrassed", "excited", "excitement",
    "fear", "furious", "grateful", "grief", "guilty", "happy", "hate", "heartbroken",
    "heartbreak", "hope", "hopeful", "horrified", "hurt", "inspired", "jealous", "joy",
    "lonely", "love", "loved", "obsessed", "outraged", "overwhelmed", "pain", "painful",
    "panic", "proud", "rage", "relief", "relieved", "sad", "safe", "scared", "shame",
    "shocked", "stunned", "stunning", "terrified", "thrilled", "trust", "trusted",
    "upset", "worried", "worry",
  ]
);

const CURIOSITY = new Set(
  [
    "after", "against", "anyone", "banned", "before", "behind", "bizarre",
    "controversial", "curious", "don't", "dont", "everyone", "exposed", "exposing",
    "forbidden", "hidden", "how", "ignored", "instead", "lie", "lies", "missed",
    "mistake", "mistakes", "mysterious", "mystery", "myth", "myths", "never",
    "nobody", "overlooked", "reason", "reasons", "reveal", "revealed", "secret",
    "secretly", "secrets", "spoiler", "stop", "strange", "surprise", "surprising",
    "truth", "twist", "unexpected", "unknown", "unlike", "untold", "until", "versus",
    "vs", "wait", "weird", "what", "why", "without", "you", "you're", "youre",
    "your", "yours",
  ]
);

const UNCOMMON = new Set(
  [
    "aftershock", "alchemy", "arsenal", "asymmetric", "audacious", "autopsy",
    "avalanche", "blueprint", "catalyst", "cliffhanger", "compounding", "contrarian",
    "counterintuitive", "crucible", "defiant", "feral", "flywheel", "gauntlet",
    "kinetic", "linchpin", "lucid", "luminous", "magnetic", "manifesto", "moat",
    "northstar", "palimpsest", "playbook", "razor", "reckoning", "ruthless",
    "scalpel", "sinew", "stark", "surgical", "teardown", "tectonic", "uncanny",
    "unfiltered", "unvarnished", "visceral", "whetstone", "wildcard",
  ]
);

const WEAK = new Set(
  [
    "actually", "awesome", "basically", "big", "cool", "good", "great", "help",
    "interesting", "just", "literally", "little", "lots", "many", "maybe", "nice",
    "perhaps", "pretty", "probably", "quite", "rather", "really", "several",
    "simply", "some", "somewhat", "soon", "stuff", "thing", "things", "try",
    "various", "very",
  ]
);

const WEAK_PHRASES = ["in order to", "kind of", "sort of", "a lot"];

const POSITIVE = new Set(
  [
    "beautiful", "best", "better", "brilliant", "boost", "brave", "breakthrough",
    "calm", "delight", "delightful", "easy", "excellent", "excited", "exciting",
    "fantastic", "free", "gain", "grateful", "growth", "guaranteed", "happy", "hope",
    "hopeful", "incredible", "inspired", "joy", "love", "loved", "perfect", "powerful",
    "premium", "proud", "proven", "relief", "relieved", "remarkable", "safe", "save",
    "smart", "stunning", "success", "thrive", "trust", "trusted", "unlock", "unlocked",
    "valuable", "win", "winning", "wonderful",
  ]
);

const NEGATIVE = new Set(
  [
    "afraid", "angry", "anxiety", "anxious", "avoid", "bad", "ban", "banned", "broken",
    "brutal", "burnout", "crisis", "crash", "crushed", "danger", "dangerous", "dead",
    "desperate", "destroy", "devastated", "devastating", "disgusted", "dread", "fail",
    "failed", "failure", "fear", "furious", "grief", "hate", "heartbroken", "heartbreak",
    "horrible", "horrified", "hurt", "jealous", "kill", "lie", "lies", "lonely", "lose",
    "losing", "loss", "mistake", "mistakes", "never", "outraged", "overwhelmed", "pain",
    "painful", "panic", "rage", "risk", "risky", "ruin", "sad", "scam", "scared", "shame",
    "stop", "terrible", "terrified", "toxic", "upset", "warning", "worried", "worry",
    "worst", "wrong",
  ]
);

const YOU_WORDS = new Set(["you", "your", "yours", "you're", "youre"]);
const CONTRAST_WORDS = new Set([
  "without", "instead", "vs", "versus", "before", "after", "against", "unlike",
]);

export interface ClarityScore {
  score: number;
  detail: string;
  grade: number;
  ease: number;
  wordCount: number;
  longWords: string[];
}

export interface BalanceScore {
  score: number;
  detail: string;
  power: number;
  emotional: number;
  curiosity: number;
  uncommon: number;
  weak: number;
  weakWords: string[];
}

export interface LengthScore {
  score: number;
  detail: string;
  chars: number;
  pixelWidth: number;
  desktopOver: number;
  mobileOver: number;
}

export interface CuriosityScore {
  score: number;
  detail: string;
  hasNumber: boolean;
  hasBrackets: boolean;
  hasContrast: boolean;
  hasYou: boolean;
  hasQuestion: boolean;
}

export interface SentimentScore {
  score: number;
  detail: string;
  label: string;
  polarity: number;
  exclamations: number;
  allCaps: number;
}

export interface HeadlineScore {
  text: string;
  platform: HeadlinePlatform;
  overall: number;
  band: string;
  bandHint: string;
  tokens: HighlightToken[];
  clarity: ClarityScore;
  balance: BalanceScore;
  length: LengthScore;
  curiosity: CuriosityScore;
  sentiment: SentimentScore;
  suggestions: string[];
  pixelWidth: number;
  preheader: string;
}

export interface ScoreInput {
  text: string;
  platform: HeadlinePlatform;
  preheader?: string;
  snippet?: string;
}

export interface HistoryEntry {
  id: string;
  headline: string;
  platform: HeadlinePlatform;
  score: number;
  preheader: string;
  savedAt: number;
}

export interface StudioState {
  platform: HeadlinePlatform;
  headline: string;
  preheader: string;
  sender: string;
  siteUrl: string;
  snippet: string;
  variants: [string, string, string, string];
  history: HistoryEntry[];
}

export interface VariantRanking {
  slot: number;
  label: "A" | "B" | "C" | "D";
  text: string;
  result: HeadlineScore | null;
  rank: number | null;
  winner: boolean;
  behind: number;
}

const SLOT_LABELS = ["A", "B", "C", "D"] as const;

export const DEFAULT_VARIANTS: [string, string, string, string] = [
  PLATFORM_META.youtube.sample,
  "Some Really Good Tips for Making Videos",
  "The Quiet Editing System I Use Before Every Upload",
  "",
];

export const DEFAULT_STUDIO: StudioState = {
  platform: "youtube",
  headline: PLATFORM_META.youtube.sample,
  preheader: "The 4-step timeline I use before every upload — no extra software.",
  sender: "Studio Desk",
  siteUrl: "studio.local/blog/edit-faster",
  snippet:
    "A local workflow for cutting YouTube videos faster, with the timestamps worth keeping and the ones to delete.",
  variants: DEFAULT_VARIANTS,
  history: [],
};

function clamp(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function isHeadlinePlatform(value: string): value is HeadlinePlatform {
  return value === "youtube" || value === "newsletter" || value === "serp" || value === "social";
}

export function normalizeHeadline(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, HEADLINE_MAX);
}

export function normalizeKey(word: string): string {
  return word.toLowerCase().replace(/[’‘]/g, "'");
}

export function estimatePixelWidth(text: string, fontPx: number): number {
  let em = 0;
  for (const ch of text) {
    if (ch === " ") em += 0.28;
    else if ("mwMW@%".includes(ch)) em += 0.85;
    else if ("il1tfjrI.,:;!'|()[]".includes(ch)) em += 0.28;
    else if (ch >= "A" && ch <= "Z") em += 0.67;
    else if (ch >= "0" && ch <= "9") em += 0.56;
    else em += 0.5;
  }
  return Math.round(em * fontPx);
}

export function countSyllables(raw: string): number {
  if (/^\d/.test(raw)) return 1;
  const word = raw.toLowerCase().replace(/[^a-z]/g, "");
  if (!word) return 0;
  if (word.length <= 3) return 1;
  const trimmed = word.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const groups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups?.length ?? 1);
}

export function highlightHeadline(text: string): HighlightToken[] {
  const parts = text.split(/([A-Za-z0-9]+(?:['’][A-Za-z]+)?)/).filter((part) => part.length > 0);
  const tokens: HighlightToken[] = parts.map((part) => ({
    text: part,
    cls: /^[A-Za-z0-9]/.test(part) ? "plain" : "gap",
  }));
  const wordIndexes = tokens.flatMap((token, index) => (token.cls === "gap" ? [] : [index]));
  const used = new Set<number>();

  for (const phrase of WEAK_PHRASES) {
    const pieces = phrase.split(" ");
    for (let start = 0; start <= wordIndexes.length - pieces.length; start += 1) {
      const indexes = pieces.map((_, offset) => wordIndexes[start + offset]);
      if (indexes.some((index) => used.has(index))) continue;
      const joined = indexes.map((index) => normalizeKey(tokens[index].text)).join(" ");
      if (joined !== phrase) continue;
      for (const index of indexes) {
        used.add(index);
        tokens[index] = { ...tokens[index], cls: "weak" };
      }
    }
  }

  for (const index of wordIndexes) {
    if (used.has(index)) continue;
    const key = normalizeKey(tokens[index].text);
    const cls = WEAK.has(key)
      ? "weak"
      : POWER.has(key)
        ? "power"
        : EMOTIONAL.has(key)
          ? "emotional"
          : CURIOSITY.has(key)
            ? "curiosity"
            : UNCOMMON.has(key)
              ? "uncommon"
              : null;
    if (cls) tokens[index] = { ...tokens[index], cls };
  }

  return tokens;
}

function wordTokens(tokens: HighlightToken[]): string[] {
  return tokens.filter((token) => token.cls !== "gap").map((token) => token.text);
}

function easePoints(easeRaw: number): number {
  if (easeRaw >= 55 && easeRaw <= 82) return 100;
  if (easeRaw >= 40 && easeRaw < 55) return 86;
  if (easeRaw > 82 && easeRaw <= 100) return 92;
  if (easeRaw > 100) return 80;
  if (easeRaw >= 25 && easeRaw < 40) return 64;
  return 36;
}

function gradePoints(grade: number, min: number, max: number): number {
  if (grade >= min && grade <= max) return 100;
  if (grade < min) return Math.max(24, 100 - (min - grade) * 12);
  return Math.max(18, 100 - (grade - max) * 8);
}

function scoreClarity(text: string, words: string[], weakCount: number, meta: PlatformMeta): ClarityScore {
  const wordCount = words.length;
  if (wordCount === 0) {
    return {
      score: 0,
      detail: "No words to grade yet.",
      grade: 0,
      ease: 0,
      wordCount: 0,
      longWords: [],
    };
  }

  const sentenceCount = Math.max(
    1,
    text.split(/[.!?]+/).filter((part) => /[A-Za-z0-9]/.test(part)).length,
  );
  const syllables = words.reduce((sum, word) => sum + countSyllables(word), 0);
  const wordsPerSentence = wordCount / sentenceCount;
  const syllablesPerWord = syllables / wordCount;
  const easeRaw = 206.835 - 1.015 * wordsPerSentence - 84.6 * syllablesPerWord;
  const gradeRaw = Math.max(0, 0.39 * wordsPerSentence + 11.8 * syllablesPerWord - 15.59);
  const longWords = words.filter((word) => word.length >= 9 && countSyllables(word) >= 4).slice(0, 3);

  let score = gradePoints(gradeRaw, meta.gradeMin, meta.gradeMax) * 0.6 + easePoints(easeRaw) * 0.4;
  score -= Math.min(30, weakCount * 6);
  if (wordCount < 3) score = Math.min(score, 46);
  if (wordCount > 28) score -= 8;

  const ease = clamp(easeRaw);
  return {
    score: clamp(score),
    detail: `Grade ${gradeRaw.toFixed(1)} · ease ${ease} · ${wordCount} words`,
    grade: Math.round(gradeRaw * 10) / 10,
    ease,
    wordCount,
    longWords,
  };
}

function scoreBalance(tokens: HighlightToken[]): BalanceScore {
  const counts = { power: 0, emotional: 0, curiosity: 0, uncommon: 0, weak: 0 };
  const weakWords: string[] = [];
  for (const token of tokens) {
    if (token.cls === "gap" || token.cls === "plain") continue;
    counts[token.cls] += 1;
    if (token.cls === "weak" && weakWords.length < 4) weakWords.push(normalizeKey(token.text));
  }

  const signals = counts.power + counts.emotional;
  let score = 62;
  if (counts.weak === 0) score += 8;
  else score -= Math.min(30, counts.weak * 9);
  if (signals === 0) score -= 16;
  else if (signals === 1) score += 16;
  else if (signals === 2) score += 12;
  else if (signals === 3) score += 4;
  else score -= (signals - 3) * 8;
  if (counts.uncommon === 1) score += 6;
  else if (counts.uncommon >= 2) score += 3;
  if (counts.power >= 1 && counts.emotional >= 1 && signals <= 3) score += 4;

  return {
    score: clamp(score),
    detail: `Power ${counts.power} · emotion ${counts.emotional} · curiosity ${counts.curiosity} · uncommon ${counts.uncommon} · weak ${counts.weak}`,
    ...counts,
    weakWords,
  };
}

function scoreLength(
  chars: number,
  pixelWidth: number,
  meta: PlatformMeta,
  preheader: string,
): LengthScore {
  const desktopOver = Math.max(0, chars - meta.desktopChars);
  const mobileOver = Math.max(0, chars - meta.mobileChars);
  let score = 100;

  if (chars === 0) score = 0;
  else if (chars < meta.idealMin) score -= Math.min(55, (meta.idealMin - chars) * 3.2);
  else if (chars > meta.idealMax) score -= Math.min(48, (chars - meta.idealMax) * 2.4);

  if (chars > meta.mobileChars && chars <= meta.desktopChars) score -= 8;
  if (desktopOver > 0) score -= Math.min(18, desktopOver * 0.8);

  if (meta.id === "serp") {
    const overPx = pixelWidth - meta.pixelBudget;
    if (overPx > 0) score -= Math.min(36, overPx / 8);
  }

  if (meta.id === "social" && chars > 280) score -= Math.min(30, (chars - 280) * 0.45);

  if (meta.id === "newsletter") {
    const pre = preheader.trim();
    if (!pre) score *= 0.9;
    else if (pre.length >= 30 && pre.length <= 90) score += 4;
    else if (pre.length > 140) score -= 10;
    else if (pre.length < 18) score -= 4;
  }

  const fit =
    meta.id === "serp"
      ? `${pixelWidth}px of ${meta.pixelBudget}px`
      : `desktop ${meta.desktopChars} · mobile ${meta.mobileChars}`;

  return {
    score: clamp(score),
    detail: `${chars} characters · ${fit}`,
    chars,
    pixelWidth,
    desktopOver,
    mobileOver,
  };
}

function scoreCuriositySignals(
  text: string,
  words: string[],
  curiosityCount: number,
  platform: HeadlinePlatform,
): CuriosityScore {
  const keys = words.map(normalizeKey);
  const hasNumber = /\d/.test(text);
  const hasMoney = /[$€£]\s?\d|\d+(?:\.\d+)?%/.test(text);
  const hasBrackets = /[[\](){}]/.test(text);
  const hasContrast =
    keys.some((key) => CONTRAST_WORDS.has(key)) || /\bfrom\b[\s\S]{1,48}\bto\b/i.test(text);
  const hasYou = keys.some((key) => YOU_WORDS.has(key));
  const hasQuestion = text.includes("?");

  let points = 24;
  if (hasNumber) points += 20;
  if (hasMoney) points += 6;
  if (hasBrackets) points += 14;
  if (hasContrast) points += 14;
  if (hasYou) points += 14;
  if (hasQuestion) points += platform === "serp" ? 4 : 8;
  if (curiosityCount >= 1) points += 10;
  if (curiosityCount >= 4) points -= 6;

  const tricks = [hasNumber, hasBrackets, hasContrast, hasYou, hasQuestion].filter(Boolean).length;
  if (tricks >= 4) points -= 8;
  if (tricks === 0 && curiosityCount === 0 && !hasMoney) points = 26;

  const found = [
    hasNumber ? "number" : "",
    hasBrackets ? "brackets" : "",
    hasContrast ? "contrast" : "",
    hasYou ? "you" : "",
    hasQuestion ? "question" : "",
  ].filter(Boolean);

  return {
    score: clamp(points),
    detail:
      found.length > 0
        ? `Signals: ${found.join(", ")}`
        : curiosityCount > 0
          ? "A curiosity word is carrying the gap."
          : "No number, bracket, contrast, or direct address yet.",
    hasNumber,
    hasBrackets,
    hasContrast,
    hasYou,
    hasQuestion,
  };
}

function scoreSentiment(
  text: string,
  words: string[],
  power: number,
  emotional: number,
  curiosityWords: number,
): SentimentScore {
  let positive = 0;
  let negative = 0;
  for (const word of words) {
    const key = normalizeKey(word);
    if (POSITIVE.has(key)) positive += 1;
    if (NEGATIVE.has(key)) negative += 1;
  }

  const intensity = (positive + negative) / Math.max(words.length, 1);
  const polarity = (positive - negative) / Math.max(1, positive + negative);
  const exclamations = (text.match(/!/g) ?? []).length;
  const allCaps = words.filter((word) => {
    const letters = word.replace(/[^A-Za-z]/g, "");
    return letters.length >= 4 && letters === letters.toUpperCase();
  }).length;
  const letters = text.replace(/[^A-Za-z]/g, "");
  const capsRatio = letters ? (letters.match(/[A-Z]/g)?.length ?? 0) / letters.length : 0;

  let score = 64;
  if (words.length === 0) score = 0;
  else if (intensity === 0 && power + emotional + curiosityWords === 0) score = 42;
  else if (intensity === 0) score = 70;
  else if (intensity <= 0.45) score = 88;
  else score = 64;

  if (Math.abs(polarity) >= 0.15 && Math.abs(polarity) <= 0.9) score += 6;
  if (exclamations === 1) score += 2;
  if (exclamations > 1) score -= 12 * (exclamations - 1);
  if (allCaps > 0) score -= 12 * allCaps;
  if (capsRatio > 0.65 && letters.length > 8) score -= 16;

  let label = "Balanced";
  if (words.length === 0 || (intensity === 0 && power + emotional + curiosityWords === 0)) label = "Flat";
  else if (polarity <= -0.25) label = "Cautious";
  else if (polarity >= 0.35) label = "Upbeat";
  else if (intensity > 0.45 || exclamations > 1 || capsRatio > 0.65) label = "Heated";

  return {
    score: clamp(score),
    detail: `${label} · ${exclamations} exclamation${exclamations === 1 ? "" : "s"}`,
    label,
    polarity: Math.round(polarity * 100) / 100,
    exclamations,
    allCaps,
  };
}

export function bandFor(score: number): { label: string; hint: string } {
  if (score >= 85) return { label: "Ship it", hint: "Strong enough to publish and test." };
  if (score >= 70) return { label: "Strong", hint: "One concrete detail would lock it in." };
  if (score >= 55) return { label: "Needs a pass", hint: "The shape works. The wording is still soft." };
  return { label: "Rewrite", hint: "Lead with a specific promise before you polish." };
}

function buildSuggestions(score: Omit<HeadlineScore, "suggestions" | "overall" | "band" | "bandHint"> & { overall: number }, snippet: string): string[] {
  const { platform, length, clarity, balance, curiosity, sentiment, preheader } = score;
  const meta = PLATFORM_META[platform];
  const issues: { priority: number; text: string }[] = [];

  if (length.chars > 0 && length.chars < meta.idealMin) {
    issues.push({
      priority: 2,
      text: `Add specifics until the line is about ${meta.idealMin} characters. Short copy skims as vague.`,
    });
  }
  if (length.desktopOver > 0) {
    issues.push({
      priority: 2,
      text: `Cut ${length.desktopOver} characters so the full line survives the ${meta.desktopLabel.toLowerCase()} cutoff (${meta.desktopChars}).`,
    });
  } else if (length.mobileOver > 0 && meta.mobileChars < meta.desktopChars) {
    issues.push({
      priority: 3,
      text: `${meta.mobileLabel} clips near ${meta.mobileChars} characters. Move the promise ahead of the last ${length.mobileOver}.`,
    });
  }
  if (platform === "serp" && length.pixelWidth > meta.pixelBudget) {
    issues.push({
      priority: 2,
      text: `This title is about ${length.pixelWidth}px wide. Google clips near ${meta.pixelBudget}px, so drop a wide word.`,
    });
  }
  if (platform === "social" && length.chars > 280) {
    issues.push({
      priority: 1,
      text: "X stops at 280 characters. Split the setup from the payoff or the hook never posts.",
    });
  }
  if (platform === "newsletter" && !preheader.trim()) {
    issues.push({
      priority: 2,
      text: "Add a preheader. In Gmail it is the second subject line, right after the dash.",
    });
  }
  if (balance.weak > 0) {
    issues.push({
      priority: 1,
      text: `Replace filler (${balance.weakWords.join(", ")}) with one precise verb.`,
    });
  }
  if (balance.power + balance.emotional === 0 && length.chars > 0) {
    issues.push({
      priority: 3,
      text: "Add one power or feeling word. One is a pulse. Three is an ad.",
    });
  }
  if (balance.power >= 4) {
    issues.push({
      priority: 3,
      text: "Too many power words at once. Keep the strongest and delete the rest.",
    });
  }
  if (clarity.grade > meta.gradeMax + 0.6) {
    const sample = clarity.longWords[0];
    issues.push({
      priority: 4,
      text: sample
        ? `Reading grade is ${clarity.grade.toFixed(1)}. Swap "${sample}" for a shorter word.`
        : `Reading grade is ${clarity.grade.toFixed(1)}. Aim nearer grade ${meta.gradeMax} so it scans.`,
    });
  }
  if (clarity.wordCount >= 4 && clarity.grade < meta.gradeMin - 0.8) {
    issues.push({
      priority: 5,
      text: `Grade ${clarity.grade.toFixed(1)} can feel thin. Name the concrete outcome.`,
    });
  }
  if (!curiosity.hasNumber) {
    issues.push({
      priority: 5,
      text: "Add a number (7, 14 days, $50, 2026) so the claim is specific.",
    });
  }
  if (!curiosity.hasYou && platform !== "serp") {
    issues.push({
      priority: 6,
      text: "Address the reader with you or your.",
    });
  }
  if (!curiosity.hasContrast) {
    issues.push({
      priority: 7,
      text: "A contrast word (without, vs, instead) opens a gap people want to close.",
    });
  }
  if (!curiosity.hasBrackets && (platform === "youtube" || platform === "newsletter")) {
    issues.push({
      priority: 8,
      text: "A short bracket, like [template] or (2026), gives scanners an extra hook.",
    });
  }
  if (sentiment.label === "Flat") {
    issues.push({
      priority: 4,
      text: "Sentiment is flat. Tilt it with one feeling word, not a pile of exclamation marks.",
    });
  }
  if (sentiment.exclamations > 1) {
    issues.push({
      priority: 2,
      text: "Drop the extra exclamation marks. One is a nudge. Two reads as spam.",
    });
  }
  if (sentiment.allCaps > 0) {
    issues.push({
      priority: 2,
      text: "Lowercase the shouted words. All caps lowers trust and the score.",
    });
  }
  if (platform === "serp" && !snippet.trim()) {
    issues.push({
      priority: 9,
      text: "Add a meta description so the search preview has a snippet under the title.",
    });
  }

  const unique: { priority: number; text: string }[] = [];
  for (const issue of issues.sort((a, b) => a.priority - b.priority)) {
    if (!unique.some((item) => item.text === issue.text)) unique.push(issue);
  }

  if (score.overall >= 85) {
    const urgent = unique.filter((issue) => issue.priority <= 4).slice(0, 2).map((issue) => issue.text);
    return ["Ready to ship. Park a quieter version beside it in the arena.", ...urgent].slice(0, 4);
  }
  if (unique.length === 0) {
    return ["The line is in range. Compare it with one plainer variant before you publish."];
  }
  return unique.slice(0, 4).map((issue) => issue.text);
}

export function scoreHeadline(input: ScoreInput): HeadlineScore {
  const platform = input.platform;
  const meta = PLATFORM_META[platform];
  const text = normalizeHeadline(input.text);
  const preheader = (input.preheader ?? "").replace(/\s+/g, " ").trim().slice(0, 180);
  const snippet = (input.snippet ?? "").trim();
  const tokens = highlightHeadline(text);
  const words = wordTokens(tokens);
  const pixelWidth = estimatePixelWidth(text, meta.fontPx);

  if (!text) {
    const emptyClarity = scoreClarity("", [], 0, meta);
    const emptyBalance = scoreBalance([]);
    const emptyLength = scoreLength(0, 0, meta, preheader);
    const emptyCuriosity = scoreCuriositySignals("", [], 0, platform);
    const emptySentiment = scoreSentiment("", [], 0, 0, 0);
    return {
      text,
      platform,
      overall: 0,
      band: "Rewrite",
      bandHint: "Type a headline to score it on this device.",
      tokens,
      clarity: { ...emptyClarity, score: 0, detail: "No words to grade yet." },
      balance: { ...emptyBalance, score: 0, detail: "No words to weigh yet." },
      length: { ...emptyLength, score: 0, detail: "0 characters." },
      curiosity: { ...emptyCuriosity, score: 0, detail: "Specifics show up once there is a line." },
      sentiment: { ...emptySentiment, score: 0, detail: "Waiting for a line." },
      suggestions: ["Type a headline to score clarity, feeling, length, curiosity, and sentiment."],
      pixelWidth: 0,
      preheader,
    };
  }

  const balance = scoreBalance(tokens);
  const clarity = scoreClarity(text, words, balance.weak, meta);
  const length = scoreLength(text.length, pixelWidth, meta, preheader);
  const curiosity = scoreCuriositySignals(text, words, balance.curiosity, platform);
  const sentiment = scoreSentiment(text, words, balance.power, balance.emotional, balance.curiosity);
  const overall = clamp(
    clarity.score * SCORE_WEIGHTS.clarity +
      balance.score * SCORE_WEIGHTS.balance +
      length.score * SCORE_WEIGHTS.length +
      curiosity.score * SCORE_WEIGHTS.curiosity +
      sentiment.score * SCORE_WEIGHTS.sentiment,
  );
  const band = bandFor(overall);
  const partial = {
    text,
    platform,
    tokens,
    clarity,
    balance,
    length,
    curiosity,
    sentiment,
    pixelWidth,
    preheader,
    overall,
  };

  return {
    ...partial,
    band: band.label,
    bandHint: band.hint,
    suggestions: buildSuggestions(partial, snippet),
  };
}

export function rankVariants(
  variants: readonly string[],
  platform: HeadlinePlatform,
  preheader: string,
  snippet = "",
): VariantRanking[] {
  const scored = variants.slice(0, 4).map((text, slot) => {
    const normalized = normalizeHeadline(text);
    return {
      slot,
      label: SLOT_LABELS[slot] ?? "A",
      text,
      result: normalized
        ? scoreHeadline({ text: normalized, platform, preheader, snippet })
        : null,
    };
  });

  const filled = scored
    .filter((item) => item.result)
    .sort((a, b) => (b.result?.overall ?? 0) - (a.result?.overall ?? 0) || a.slot - b.slot);
  const winnerSlot = filled.length >= 2 ? filled[0]?.slot ?? null : null;
  const top = filled[0]?.result?.overall ?? 0;
  const rankBySlot = new Map<number, number>();
  filled.forEach((item, index) => rankBySlot.set(item.slot, index + 1));

  return scored.map((item) => ({
    ...item,
    rank: rankBySlot.get(item.slot) ?? null,
    winner: item.slot === winnerSlot,
    behind: item.result && winnerSlot !== null ? Math.max(0, top - item.result.overall) : 0,
  }));
}

function makeId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeVariants(value: unknown): [string, string, string, string] {
  const source = Array.isArray(value) ? value : [];
  const next = [0, 1, 2, 3].map((index) => {
    const item = source[index];
    if (typeof item === "string") return item.slice(0, HEADLINE_MAX);
    return DEFAULT_VARIANTS[index];
  });
  return [next[0] ?? "", next[1] ?? "", next[2] ?? "", next[3] ?? ""];
}

function normalizeHistory(value: unknown): HistoryEntry[] {
  if (!Array.isArray(value)) return [];
  const entries: HistoryEntry[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as Partial<HistoryEntry>;
    if (typeof row.headline !== "string" || !row.headline.trim()) continue;
    if (typeof row.platform !== "string" || !isHeadlinePlatform(row.platform)) continue;
    if (typeof row.score !== "number" || !Number.isFinite(row.score)) continue;
    entries.push({
      id: typeof row.id === "string" && row.id ? row.id : makeId(),
      headline: row.headline.slice(0, HEADLINE_MAX),
      platform: row.platform,
      score: clamp(row.score),
      preheader: typeof row.preheader === "string" ? row.preheader.slice(0, 180) : "",
      savedAt: typeof row.savedAt === "number" && Number.isFinite(row.savedAt) ? row.savedAt : Date.now(),
    });
    if (entries.length >= HISTORY_LIMIT) break;
  }
  return entries;
}

function parseStudio(raw: string | null): StudioState {
  if (!raw) return DEFAULT_STUDIO;
  try {
    const data = JSON.parse(raw) as Partial<StudioState>;
    return {
      platform:
        typeof data.platform === "string" && isHeadlinePlatform(data.platform)
          ? data.platform
          : DEFAULT_STUDIO.platform,
      headline: typeof data.headline === "string" ? data.headline.slice(0, HEADLINE_MAX) : DEFAULT_STUDIO.headline,
      preheader: typeof data.preheader === "string" ? data.preheader.slice(0, 180) : DEFAULT_STUDIO.preheader,
      sender:
        typeof data.sender === "string" && data.sender.trim()
          ? data.sender.slice(0, 48)
          : DEFAULT_STUDIO.sender,
      siteUrl: typeof data.siteUrl === "string" ? data.siteUrl.slice(0, 96) : DEFAULT_STUDIO.siteUrl,
      snippet: typeof data.snippet === "string" ? data.snippet.slice(0, 320) : DEFAULT_STUDIO.snippet,
      variants: normalizeVariants(data.variants),
      history: normalizeHistory(data.history),
    };
  } catch {
    return DEFAULT_STUDIO;
  }
}

let memory: { raw: string | null; snap: StudioState } = { raw: null, snap: DEFAULT_STUDIO };

export function getStudioServerSnapshot(): StudioState {
  return DEFAULT_STUDIO;
}

export function getStudioSnapshot(): StudioState {
  if (typeof window === "undefined") return DEFAULT_STUDIO;
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return DEFAULT_STUDIO;
  }
  if (raw === memory.raw) return memory.snap;
  const snap = parseStudio(raw);
  memory = { raw, snap };
  return snap;
}

export function subscribeStudio(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) onStoreChange();
  };
  const handleCustom = () => onStoreChange();
  window.addEventListener("storage", handleStorage);
  window.addEventListener(CHANGE_EVENT, handleCustom);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(CHANGE_EVENT, handleCustom);
  };
}

export function updateStudio(patch: Partial<StudioState>): void {
  if (typeof window === "undefined") return;
  const current = getStudioSnapshot();
  const next: StudioState = {
    ...current,
    ...patch,
    variants: patch.variants ? ([...patch.variants] as [string, string, string, string]) : current.variants,
    history: patch.history ? [...patch.history] : current.history,
  };
  const raw = JSON.stringify(next);
  memory = { raw, snap: next };
  try {
    window.localStorage.setItem(STORAGE_KEY, raw);
  } catch {
    // Ignore private-mode and quota failures. The in-memory studio still updates.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function updateVariant(slot: number, text: string): void {
  if (slot < 0 || slot > 3) return;
  const current = getStudioSnapshot();
  const variants = [...current.variants] as [string, string, string, string];
  variants[slot] = text.slice(0, HEADLINE_MAX);
  updateStudio({ variants });
}

export function placeInArena(text: string, platform: HeadlinePlatform, preheader: string): number {
  const normalized = normalizeHeadline(text);
  if (!normalized) return -1;
  const current = getStudioSnapshot();
  const variants = [...current.variants] as [string, string, string, string];
  const empty = variants.findIndex((variant) => !normalizeHeadline(variant));
  if (empty >= 0) {
    variants[empty] = normalized;
    updateStudio({ variants });
    return empty;
  }

  let worst = 0;
  let worstScore = Number.POSITIVE_INFINITY;
  variants.forEach((variant, index) => {
    const overall = scoreHeadline({ text: variant, platform, preheader }).overall;
    if (overall < worstScore) {
      worstScore = overall;
      worst = index;
    }
  });
  variants[worst] = normalized;
  updateStudio({ variants });
  return worst;
}

export function rememberHeadline(text: string, platform: HeadlinePlatform, preheader: string): boolean {
  const headline = normalizeHeadline(text);
  if (!headline) return false;
  const current = getStudioSnapshot();
  const cleanPreheader = preheader.replace(/\s+/g, " ").trim().slice(0, 180);
  const scored = scoreHeadline({ text: headline, platform, preheader: cleanPreheader });
  const entry: HistoryEntry = {
    id: makeId(),
    headline,
    platform,
    score: scored.overall,
    preheader: cleanPreheader,
    savedAt: Date.now(),
  };
  const history = [
    entry,
    ...current.history.filter(
      (item) => !(item.headline === entry.headline && item.platform === entry.platform),
    ),
  ].slice(0, HISTORY_LIMIT);
  updateStudio({ headline, history });
  return true;
}

export function deleteHistoryEntry(id: string): void {
  const current = getStudioSnapshot();
  updateStudio({ history: current.history.filter((item) => item.id !== id) });
}

export function clearHistory(): void {
  updateStudio({ history: [] });
}

export function formatAge(savedAt: number, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - savedAt) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}
