export interface Chapter {
  start: number;
  title: string;
}

type DraftChapter = Omit<Chapter, "start"> & { start: number | null };

export function parseChapterTime(input: string): number | null {
  const value = input.trim();
  if (!/^\d+(?::[0-5]?\d){0,2}$/.test(value)) return null;
  const seconds = value.split(":").reduce((total, part) => total * 60 + Number(part), 0);
  return Number.isSafeInteger(seconds * 1000) ? seconds : null;
}

export function formatChapterTime(seconds: number, full = false): string {
  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = String(Math.floor(whole / 60) % 60).padStart(2, "0");
  const remainder = String(whole % 60).padStart(2, "0");
  const prefix = full || hours > 0 ? `${String(hours).padStart(full ? 2 : 1, "0")}:` : "";
  return `${prefix}${minutes}:${remainder}`;
}

export function parseChapterList(input: string): Chapter[] {
  const chapters: Chapter[] = [];
  for (const line of input.split(/\r?\n/)) {
    const text = line.trim().replace(/^(?:[-*•]+|\d+[.)])\s+/, "");
    const match = /(?<![\w:/.-])(\d+(?::\d{1,2}){1,2})(?:[.,]\d+)?(?![\w:/]|[.,]\d)/.exec(text);
    if (!match) continue;
    const start = parseChapterTime(match[1]);
    if (start === null) continue;

    const before = text.slice(0, match.index).replace(/[\s([|:–—-]+$/, "").trim();
    const after = text.slice(match.index + match[0].length).replace(/^[\s)\]|:–—-]+/, "").trim();
    chapters.push({ start, title: before || after });
  }
  return chapters;
}

export function sortChapters<T extends DraftChapter>(chapters: T[]): T[] {
  return chapters.toSorted((a, b) => (a.start ?? Infinity) - (b.start ?? Infinity));
}

export function validateYouTubeChapters(chapters: DraftChapter[], duration: number | null): string[] {
  const issues: string[] = [];
  if (chapters[0]?.start !== 0) issues.push("Start the first chapter at 00:00.");
  if (chapters.length < 3) issues.push("Add at least 3 chapters.");
  if (chapters.some(({ title }) => !title.trim())) issues.push("Give every chapter a title.");
  if (chapters.some(({ start }) => start === null)) issues.push("Use a valid timestamp for every chapter.");

  const starts = chapters.flatMap(({ start }) => start === null ? [] : [start]);
  if (starts.some((start, index) => index > 0 && start <= starts[index - 1])) {
    issues.push("List timestamps in strictly ascending order.");
  }

  if (duration === null) {
    issues.push("Set the total duration to check the final chapter.");
  } else if (starts.some((start) => start >= duration)) {
    issues.push("Keep every chapter start before the end of the timeline.");
  }

  const sorted = starts.toSorted((a, b) => a - b);
  if (sorted.some((start, index) => {
    const end = sorted[index + 1] ?? duration;
    return end !== null && end - start < 10;
  })) {
    issues.push("Allow at least 10 seconds for each chapter, including the last.");
  }
  return issues;
}

export function formatYouTubeDescription(chapters: Chapter[], intro: string, outro: string): string {
  const lines = chapters.map(({ start, title }) => `${formatChapterTime(start)} ${title.trim()}`);
  return [intro.trim(), lines.join("\n"), outro.trim()].filter(Boolean).join("\n\n");
}

function formatCueTime(seconds: number): string {
  const milliseconds = Math.floor(Math.round(seconds * 1_000_000) / 1000);
  return `${formatChapterTime(milliseconds / 1000, true)}.${String(milliseconds % 1000).padStart(3, "0")}`;
}

export function formatChapterVtt(chapters: Chapter[], duration: number): string {
  const cues = chapters.map(({ start, title }, index) => {
    const end = chapters[index + 1]?.start ?? duration;
    const escaped = title.trim().replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    return `${formatCueTime(start)} --> ${formatCueTime(end)}\n${escaped}`;
  });
  return `WEBVTT\n\n${cues.join("\n\n")}\n`;
}

export function formatPodcastChapters(chapters: Chapter[]): string {
  return JSON.stringify({
    version: "1.2.0",
    chapters: chapters.map(({ start, title }) => ({ startTime: start, title: title.trim() })),
  }, null, 2) + "\n";
}

export function formatChapterCsv(chapters: Chapter[], duration: number | null): string {
  const rows = chapters.map(({ start, title }, index) => {
    const end = chapters[index + 1]?.start ?? duration ?? start;
    const name = title.trim();
    const safeName = /^[=+@-]/.test(name) ? `'${name}` : name;
    return [
      `"${safeName.replaceAll('"', '""')}"`,
      "",
      formatCueTime(start),
      formatCueTime(end),
      formatCueTime(end - start),
      "Chapter",
    ].join(",");
  });
  return ["Marker Name,Description,In,Out,Duration,Marker Type", ...rows, ""].join("\r\n");
}
