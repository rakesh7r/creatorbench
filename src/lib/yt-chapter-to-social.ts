import { formatChapterTime, parseChapterTime, type Chapter } from "./chapter-builder";
import { countXCharacters, X_LIMITS } from "./x-longform-formatter";

interface SocialChapter extends Chapter {
  takeaway: string;
}

interface ChapterSocialInput {
  chapterText: string;
  videoTitle?: string;
  videoUrl?: string;
  takeawayNotes?: string;
}

interface CarouselSlide {
  kind: "cover" | "chapter" | "cta";
  headline: string;
  body: string;
}

interface ChapterSocialPack {
  videoTitle: string;
  videoUrl: string | null;
  chapters: SocialChapter[];
  xThread: string[];
  linkedinPost: string;
  carouselSlides: CarouselSlide[];
  pinnedComment: string;
}

export function parseSocialChapters(chapterText: string, takeawayNotes = ""): SocialChapter[] {
  const notes = takeawayNotes.split(/\r?\n/);
  const chapters: SocialChapter[] = [];

  for (const line of chapterText.split(/\r?\n/)) {
    const match = /^(?:(?:[-*•]|\d+[.)])\s+)?(\d+(?::\d{2}){1,2})\s+(.+)$/.exec(line.trim());
    if (!match) continue;
    const start = parseChapterTime(match[1]);
    const title = match[2].replace(/^[-–—](?:\s+|$)/, "").trim();
    if (start === null || !title) continue;
    chapters.push({ start, title, takeaway: notes[chapters.length]?.trim() ?? "" });
  }

  return chapters;
}

export function normalizeYouTubeVideoUrl(input: string): string | null {
  const value = input.trim();
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`);
  } catch {
    return null;
  }
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.port) return null;

  let id: string | null = null;
  if (url.hostname === "youtu.be") {
    id = /^\/([\w-]+)\/?$/.exec(url.pathname)?.[1] ?? null;
  } else if (["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname)) {
    id = url.pathname === "/watch"
      ? url.searchParams.get("v")
      : /^\/(?:shorts|live|embed)\/([\w-]+)\/?$/.exec(url.pathname)?.[1] ?? null;
  }

  return id && /^[\w-]{11}$/.test(id) ? `https://youtu.be/${id}` : null;
}

export function buildChapterDeepLink(videoUrl: string, seconds: number): string | null {
  const url = normalizeYouTubeVideoUrl(videoUrl);
  return url && Number.isSafeInteger(seconds) && seconds >= 0 ? `${url}?t=${seconds}s` : null;
}

function addTeaserPosts(posts: string[], body: string, link: string | null) {
  const format = (text: string) => `${posts.length + 1}. ${text}${link ? `\n\n${link}` : ""}`;
  function fits(text: string) {
    const post = format(text);
    return post.length <= X_LIMITS.standard && countXCharacters(post) <= X_LIMITS.standard;
  }

  let chunk = "";
  function flush() {
    posts.push(format(chunk));
    chunk = "";
  }

  for (const word of body.match(/\S+/gu) ?? []) {
    const next = chunk ? `${chunk} ${word}` : word;
    if (fits(next)) {
      chunk = next;
      continue;
    }

    if (chunk) flush();
    if (fits(word)) {
      chunk = word;
    } else {
      const characters = Array.from(word);
      for (let offset = 0; offset < characters.length;) {
        let size = 1;
        let upper = Math.min(X_LIMITS.standard, characters.length - offset);
        while (size < upper) {
          const candidate = Math.ceil((size + upper) / 2);
          if (fits(characters.slice(offset, offset + candidate).join(""))) size = candidate;
          else upper = candidate - 1;
        }
        chunk = characters.slice(offset, offset + size).join("");
        offset += size;
        if (offset < characters.length) flush();
      }
    }
  }

  if (chunk) flush();
}

export function generateChapterSocialPack(input: ChapterSocialInput): ChapterSocialPack | null {
  const chapters = parseSocialChapters(input.chapterText, input.takeawayNotes);
  if (chapters.length === 0) return null;

  const videoTitle = input.videoTitle?.trim() || "Video highlights";
  const videoUrl = normalizeYouTubeVideoUrl(input.videoUrl ?? "");
  const highlights = chapters.map((chapter) => ({
    ...chapter,
    timestamp: formatChapterTime(chapter.start),
    link: videoUrl ? buildChapterDeepLink(videoUrl, chapter.start) : null,
  }));
  const chapterCount = `${chapters.length} ${chapters.length === 1 ? "chapter" : "chapters"}`;

  const xThread: string[] = [];
  addTeaserPosts(xThread, `${videoTitle} in ${chapterCount}. Jump to the highlights below.`, highlights[0].link);
  for (const { timestamp, title, takeaway, link } of highlights) {
    addTeaserPosts(xThread, `${timestamp} — ${title}${takeaway ? `: ${takeaway}` : ""}`, link);
  }

  const linkedinPost = [
    `${videoTitle}: what to take away from each chapter`,
    highlights.map(({ timestamp, title, takeaway }) => `• ${title} (${timestamp})${takeaway ? ` — ${takeaway}` : ""}`).join("\n"),
    "Which takeaway would you share with someone else?",
    videoUrl ? `Watch the full video: ${videoUrl}` : "",
  ].filter(Boolean).join("\n\n");

  const carouselSlides: CarouselSlide[] = [
    { kind: "cover", headline: videoTitle, body: `Swipe for highlights from ${chapterCount}.` },
    ...highlights.map(({ timestamp, title, takeaway }): CarouselSlide => ({
      kind: "chapter",
      headline: title,
      body: takeaway || `Find this moment at ${timestamp} in the video.`,
    })),
    { kind: "cta", headline: "Save this for later", body: "Watch the full video on YouTube and share your favorite moment." },
  ];

  const pinnedComment = [
    "Jump to a chapter:",
    ...highlights.map(({ timestamp, title, link }) => `${timestamp} ${title}${link ? ` — ${link}` : ""}`),
  ].join("\n");

  return { videoTitle, videoUrl, chapters, xThread, linkedinPost, carouselSlides, pinnedComment };
}

export function exportChapterSocialPack(pack: ChapterSocialPack, format: "md" | "json"): string {
  if (format === "json") return JSON.stringify(pack, null, 2) + "\n";

  return [
    "# YouTube chapter repurposing pack",
    `## X Teaser Thread\n\n${pack.xThread.join("\n\n---\n\n")}`,
    `## LinkedIn Breakdown Post\n\n${pack.linkedinPost}`,
    `## Instagram Carousel Outline\n\n${pack.carouselSlides.map(({ kind, headline, body }, index) =>
      `### Slide ${index + 1} (${kind})\n\n${headline}\n\n${body}`).join("\n\n")}`,
    `## Pinned Comment Index\n\n${pack.pinnedComment.split("\n").join("  \n")}`,
  ].join("\n\n") + "\n";
}
