export const TITLE_LIMITS = { mobile: 60, desktop: 70, studio: 100 } as const;

export type ThumbnailVariant = { name: string; demo?: boolean };
export type PackagingFeedback = { rating?: number; favorite?: boolean };
export type VideoDetails = { channel: string; views: string; duration: string };

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const studioGuide = "https://support.google.com/youtube/answer/16391400";

export function inspectTitle(input: string) {
  const title = input.trim();
  const characters = Array.from(segmenter.segment(title), ({ segment }) => segment);
  const length = characters.length;

  function preview(limit: number) {
    const truncated = length > limit;
    return {
      limit,
      truncated,
      text: truncated ? characters.slice(0, limit - 1).join("").trimEnd() + "…" : title,
    };
  }

  return {
    length,
    mobile: preview(TITLE_LIMITS.mobile),
    desktop: preview(TITLE_LIMITS.desktop),
    exceedsStudioLimit: Array.from(title).length > TITLE_LIMITS.studio,
  };
}

export function scoreTitle(input: string) {
  const title = input.trim();
  if (!title) return { curiosity: 0, clarity: 0, clickbaitRisk: 0, overall: 0 };

  const { length, mobile, desktop } = inspectTitle(title);
  const words = title.match(/[\p{L}\p{N}]+/gu) ?? [];
  const hook = /^(how|why|what|which|can|does|is)\b|\b(vs\.?|before|after|tested|tried|learned)\b/i.test(title);
  const specific = /\p{N}/u.test(title);
  const question = title.endsWith("?");
  const vague = /^(you won't believe|this changes everything|this is insane)\b/i.test(title);
  const hype = title.match(/\b(you won't believe|shocking|insane|guaranteed|secret|never fails|changes everything|must watch)\b/gi) ?? [];
  const caps = words.some((word) => /^[A-Z]{4,}$/.test(word));
  const punctuation = /[!?]{2,}/.test(title);
  const curiosity = Math.min(10, 3 + 3 * Number(hook) + 2 * Number(specific) + 2 * Number(question));
  const clarity = Math.max(0, Math.min(10,
    3 + 3 * Number(words.length >= 3) + 2 * Number(length >= 15 && !mobile.truncated) +
    2 * Number(hook || specific) - 2 * Number(desktop.truncated) - 3 * Number(vague),
  ));
  const clickbaitRisk = Math.min(10, hype.length * 3 + 2 * Number(caps) + 2 * Number(punctuation));
  const overall = Math.max(0, Math.round((curiosity + 2 * clarity - clickbaitRisk) / 3));

  return { curiosity, clarity, clickbaitRisk, overall };
}

export function buildPackagingMatrix(
  titles: readonly string[],
  thumbnails: readonly (ThumbnailVariant | null)[],
  feedback: Readonly<Record<string, PackagingFeedback>> = {},
) {
  return titles.slice(0, 3).flatMap((input, titleIndex) => {
    const title = input.trim();
    if (!title) return [];
    const titleCheck = inspectTitle(title);
    const scores = scoreTitle(title);

    return thumbnails.slice(0, 3).flatMap((thumbnail, thumbnailIndex) => {
      if (!thumbnail) return [];
      const id = `T${titleIndex + 1}–I${thumbnailIndex + 1}`;
      const review = feedback[id];
      return [{
        id, title, titleIndex, thumbnail, thumbnailIndex, titleCheck, scores,
        favorite: review?.favorite ?? false,
        rating: review?.rating ?? 0,
      }];
    });
  });
}

export type PackagingCombination = ReturnType<typeof buildPackagingMatrix>[number];

export function rankCombinations(combinations: readonly PackagingCombination[]) {
  return [...combinations].sort((a, b) =>
    Number(b.favorite) - Number(a.favorite) ||
    b.rating - a.rating ||
    b.scores.overall - a.scores.overall ||
    a.titleIndex - b.titleIndex ||
    a.thumbnailIndex - b.thumbnailIndex,
  );
}

export function buildTestBrief(details: VideoDetails, combinations: readonly PackagingCombination[]) {
  const ranking = rankCombinations(combinations);
  const seen = new Set<string>();
  const shortlist = ranking.filter(({ title, titleCheck, thumbnailIndex }) => {
    const key = JSON.stringify([title, thumbnailIndex]);
    if (titleCheck.exceedsStudioLimit || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 3);
  const titleCount = new Set(shortlist.map(({ title }) => title)).size;
  const thumbnailCount = new Set(shortlist.map(({ thumbnailIndex }) => thumbnailIndex)).size;
  const mode = titleCount > 1 && thumbnailCount > 1 ? "Title and thumbnail"
    : titleCount > 1 ? "Title only" : "Thumbnail only";
  const status = shortlist.length < 2 || shortlist.some(({ thumbnail }) => thumbnail.demo) ? "draft" : "ready";
  const steps = [
    "In YouTube Studio on desktop, open the video details and choose A/B testing in the title or thumbnail section.",
    "Use an eligible video and an account with advanced features enabled.",
    "Enter the shortlisted variants in order. The first entry is the fallback if the result is inconclusive.",
    "Let the test run for up to two weeks. Review watch time share in the Reach tab.",
  ];

  return {
    version: 1,
    details,
    status,
    mode: shortlist.length >= 2 ? mode : null,
    shortlist,
    ranking,
    steps,
    guide: studioGuide,
  };
}

function markdownText(value: string) {
  return value.replace(/[\r\n]+/g, " ").replace(/[\\`*_{}\[\]()<>#!|~&]/g, (character) => `\\${character}`);
}

export function exportTestBrief(
  details: VideoDetails,
  combinations: readonly PackagingCombination[],
  format: "md" | "json",
): string {
  const brief = buildTestBrief(details, combinations);
  if (format === "json") return JSON.stringify(brief, null, 2) + "\n";

  const shortlist = brief.shortlist.map(({ id, title, thumbnail }, index) =>
    `${index + 1}. **${id}** — ${markdownText(title)}\n   - Thumbnail: ${markdownText(thumbnail.name)}${thumbnail.demo ? " (demo)" : ""}`,
  );
  const ranking = brief.ranking.map(({ id, title, rating, favorite, scores, titleCheck, thumbnail }) =>
    `- **${id}** — ${markdownText(title)} / ${markdownText(thumbnail.name)} · ${rating ? `${rating}/5` : "Unrated"}` +
    `${favorite ? " · Favorite" : ""} · Curiosity ${scores.curiosity}/10 · Clarity ${scores.clarity}/10` +
    ` · Clickbait risk ${scores.clickbaitRisk}/10` +
    `${titleCheck.mobile.truncated ? " · Mobile cutoff" : ""}` +
    `${titleCheck.desktop.truncated ? " · Desktop cutoff" : ""}` +
    `${titleCheck.exceedsStudioLimit ? " · Over Studio title limit" : ""}`,
  );

  return [
    "# YouTube Studio Test & Compare Brief",
    "",
    `- Channel: ${markdownText(details.channel) || "—"}`,
    `- Preview views: ${markdownText(details.views) || "—"}`,
    `- Duration: ${markdownText(details.duration) || "—"}`,
    `- Status: ${brief.status === "ready" ? "Ready" : "Draft"}`,
    "",
    "## Test shortlist",
    "",
    brief.mode ? `Mode: **${brief.mode}**` : "Add at least two distinct, Studio-length combinations to run a test.",
    ...(brief.shortlist.some(({ thumbnail }) => thumbnail.demo) ? ["Replace the demo thumbnails with your own before running the test."] : []),
    "",
    ...shortlist,
    "",
    "## Run in YouTube Studio",
    "",
    ...brief.steps.map((step, index) => `${index + 1}. ${step}`),
    "",
    `[YouTube A/B testing guide](${brief.guide})`,
    "",
    "## Full matrix ranking",
    "",
    ...ranking,
    "",
  ].join("\n");
}
