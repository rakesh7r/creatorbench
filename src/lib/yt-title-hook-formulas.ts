export const PSYCHOLOGY_TRIGGERS = [
  "Curiosity Gap", "Timeframe Transformation", "Contrarian Mistake",
  "Versus/Tier", "Specificity/Numbers", "Story/Challenge",
] as const;

export type PsychologyTrigger = (typeof PSYCHOLOGY_TRIGGERS)[number];
export type TitleVariables = {
  topic: string;
  audience: string;
  result: string;
  timeframe: string;
  alternative: string;
};
export type TitleFormula = {
  id: string;
  trigger: PsychologyTrigger;
  template: string;
  psychology: string;
};

const groups: { trigger: PsychologyTrigger; psychology: string; templates: string[] }[] = [
  {
    trigger: "Curiosity Gap",
    psychology: "Opens a specific unanswered question. Deliver the answer in the video.",
    templates: [
      "What nobody told me about {topic}",
      "The part of {topic} most {audience} miss",
      "Why {topic} feels harder than it should",
      "I finally understood {topic} after this",
      "What happens when you rethink {topic}?",
      "The hidden cost of {topic}",
    ],
  },
  {
    trigger: "Timeframe Transformation",
    psychology: "Pairs a concrete outcome with a bounded investment of time. Use a timeframe you can substantiate.",
    templates: [
      "From zero to {result} in {timeframe}",
      "I practiced {topic} for {timeframe}",
      "Can {audience} achieve {result} in {timeframe}?",
      "My {timeframe} plan for {result}",
      "What {timeframe} of {topic} changed",
      "{result} after just {timeframe} of practice",
    ],
  },
  {
    trigger: "Contrarian Mistake",
    psychology: "Challenges a familiar assumption or names a costly mistake. Explain the evidence and exceptions.",
    templates: [
      "Stop doing this if you want {result}",
      "The {topic} mistake I kept making",
      "Why I stopped following {topic} advice",
      "What {audience} get wrong about {topic}",
      "You might not need {topic} to get {result}",
      "I was wrong about {topic}",
    ],
  },
  {
    trigger: "Versus/Tier",
    psychology: "Makes a choice easier by comparing alternatives. Show your criteria and tradeoffs.",
    templates: [
      "{topic} vs {alternative} for {audience}",
      "I tested {topic} against {alternative}",
      "Ranking 5 ways to get {result}",
      "{topic} or {alternative} for {result}?",
      "The best and worst parts of {topic}",
      "When {alternative} beats {topic}",
    ],
  },
  {
    trigger: "Specificity/Numbers",
    psychology: "Sets a clear scope and a tangible payoff. Match the count to what the video actually covers.",
    templates: [
      "5 {topic} lessons for {audience}",
      "3 changes that helped me get {result}",
      "7 things I wish I knew about {topic}",
      "The 1 {topic} habit I would keep",
      "4 steps toward {result}",
      "10 questions to ask before trying {topic}",
    ],
  },
  {
    trigger: "Story/Challenge",
    psychology: "Invites viewers into an experiment with stakes and a resolution. Show the real journey, including setbacks.",
    templates: [
      "I tried {topic} so you can see what happens",
      "I gave up {alternative} for {timeframe}",
      "My first attempt at {topic}",
      "I let {audience} plan my {topic} challenge",
      "Can I get {result} without {alternative}?",
      "The day {topic} finally clicked",
    ],
  },
];

export const TITLE_FORMULAS: readonly TitleFormula[] = groups.flatMap((group, groupIndex) =>
  group.templates.map((template, index) => ({
    id: `formula-${groupIndex + 1}-${index + 1}`,
    trigger: group.trigger,
    template,
    psychology: group.psychology,
  })),
);

/** Missing values remain visible, and replacement text is never interpreted as a template. */
export function interpolateTitle(template: string, variables: Partial<TitleVariables>): string {
  return template.replace(/\{(\w+)\}/g, (placeholder, key: string) => {
    const value = Object.prototype.hasOwnProperty.call(variables, key)
      ? variables[key as keyof TitleVariables]
      : undefined;
    return value?.trim().replace(/\s+/g, " ") || placeholder;
  });
}

export const TITLE_CONSTRAINTS = {
  noColons: "No colons",
  noEmDashes: "No em-dashes",
  noCaps: "No clickbait caps",
  noCliches: "No generic clichés",
  under60: "Under 60 chars",
} as const;
export type TitleConstraint = keyof typeof TITLE_CONSTRAINTS;
export type TitleConstraints = Record<TitleConstraint, boolean>;
export const DEFAULT_TITLE_CONSTRAINTS: TitleConstraints = {
  noColons: true, noEmDashes: true, noCaps: true, noCliches: true, under60: false,
};

export function lintTitle(
  title: string,
  constraints: TitleConstraints = DEFAULT_TITLE_CONSTRAINTS,
): { rule: TitleConstraint; message: string }[] {
  const capsWords = title.match(/\b[A-Z]{2,}\b/g) ?? [];
  const letters = title.match(/\p{L}/gu) ?? [];
  const allCaps = letters.length >= 4 && title === title.toUpperCase();
  const failures: Record<TitleConstraint, boolean> = {
    noColons: /[:：]/u.test(title),
    noEmDashes: /—/u.test(title),
    noCaps: allCaps || capsWords.length >= 3,
    noCliches: /\b(you won['’]?t believe|game[ -]changer|ultimate guide|mind[ -]blowing|this changes everything|unlock your potential|shocking truth)\b/iu.test(title),
    under60: Array.from(title).length >= 60,
  };
  return (Object.keys(TITLE_CONSTRAINTS) as TitleConstraint[])
    .filter((rule) => constraints[rule] && failures[rule])
    .map((rule) => ({ rule, message: TITLE_CONSTRAINTS[rule] }));
}

/** Character-budget approximation; actual YouTube layouts also depend on glyph width. */
export function previewTitle(title: string, device: "mobile" | "desktop" = "mobile") {
  const limit = device === "mobile" ? 60 : 70;
  const characters = Array.from(title);
  return {
    text: characters.slice(0, limit).join(""),
    truncated: characters.length > limit,
    count: characters.length,
    limit,
  };
}

export function exportTitles(titles: readonly string[], format: "txt" | "md"): string {
  if (format === "txt") return titles.join("\n\n");
  const escape = (title: string) => title.replace(/([\\`*_{}\[\]<>#+.!|~()-])/g, "\\$1");
  return `# YouTube title shortlist\n\n${titles.map((title) => `- ${escape(title)}`).join("\n")}\n`;
}
