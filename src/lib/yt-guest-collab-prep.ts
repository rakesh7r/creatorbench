export const SHOW_PRESETS_KEY = "creatorbench:yt-guest-collab-prep:presets:v1";

export const TECH_CHECKLIST = {
  headphones: "Wear headphones to prevent echo.",
  microphone: "Select your microphone and test your audio level.",
  lighting: "Face a light source and check your camera framing.",
  quietRoom: "Record in a quiet room and silence notifications.",
};

type TechItem = keyof typeof TECH_CHECKLIST;

const SHOW_FIELDS = [
  "showName", "hostName", "timezone", "deliverables", "promoPolicy",
] as const;

export type ShowPreset = Record<(typeof SHOW_FIELDS)[number], string> & {
  techChecklist: TechItem[];
};

export type GuestCollabPrep = ShowPreset & {
  recordingAt: string;
  recordingLink: string;
  guestName: string;
  guestBio: string;
  episodeAngle: string;
  questions: string;
};

function isTechItem(value: unknown): value is TechItem {
  return typeof value === "string" && Object.hasOwn(TECH_CHECKLIST, value);
}

export const DEFAULT_GUEST_COLLAB_PREP: GuestCollabPrep = {
  showName: "",
  hostName: "",
  timezone: "",
  recordingAt: "",
  recordingLink: "",
  guestName: "",
  guestBio: "",
  episodeAngle: "",
  questions: [
    "What got you started on this work?",
    "What do people tend to misunderstand about it?",
    "Can you share a moment that changed your approach?",
    "What would you do differently if you started today?",
    "What is one thing listeners can try this week?",
  ].join("\n"),
  techChecklist: Object.keys(TECH_CHECKLIST).filter(isTechItem),
  deliverables: "",
  promoPolicy: "",
};

export function createShowPreset({
  showName, hostName, timezone, techChecklist, deliverables, promoPolicy,
}: ShowPreset): ShowPreset {
  return {
    showName: showName.trim(),
    hostName: hostName.trim(),
    timezone: timezone.trim(),
    techChecklist: [...techChecklist],
    deliverables: deliverables.trim(),
    promoPolicy: promoPolicy.trim(),
  };
}

export function serializeShowPresets(presets: ShowPreset[]): string {
  return JSON.stringify(presets.map(createShowPreset));
}

function isShowPreset(value: unknown): value is ShowPreset {
  return value !== null && typeof value === "object" &&
    SHOW_FIELDS.every((field) => typeof Reflect.get(value, field) === "string") &&
    "techChecklist" in value && Array.isArray(value.techChecklist) &&
    value.techChecklist.every(isTechItem);
}

export function parseShowPresets(raw: string | null): ShowPreset[] {
  try {
    const entries: unknown = JSON.parse(raw ?? "[]");
    if (Array.isArray(entries)) {
      return entries.filter(isShowPreset).map(createShowPreset).filter((preset) => preset.showName);
    }
  } catch {
    // A malformed saved value should not block the editor.
  }
  return [];
}

export function getTalkingQuestions(questions: string): string[] {
  return questions.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

function oneLine(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function recordingUrl(value: string): string | undefined {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  } catch {
    // An incomplete or non-web address can still be shown as text.
  }
}

function getBrief(data: GuestCollabPrep) {
  const date = data.recordingAt.replace("T", " at ");
  const zone = oneLine(data.timezone);
  const recordingLink = oneLine(data.recordingLink);
  return {
    show: oneLine(data.showName) || "Your show",
    guest: oneLine(data.guestName),
    host: oneLine(data.hostName),
    when: date ? `${date} (${zone || "time zone to be confirmed"})` : "To be confirmed",
    recordingLink,
    linkUrl: recordingUrl(recordingLink),
    bio: oneLine(data.guestBio),
    angle: oneLine(data.episodeAngle),
    questions: getTalkingQuestions(data.questions),
    checklist: data.techChecklist.map((item) => TECH_CHECKLIST[item]),
    deliverables: oneLine(data.deliverables),
    promo: oneLine(data.promoPolicy),
  };
}

function markdownText(text: string): string {
  return text.replace(/[\\`*_<>[\]~]/g, "\\$&");
}

export function generateGuestBriefMarkdown(data: GuestCollabPrep): string {
  const brief = getBrief(data);
  const line = (label: string, value: string) => value && `- **${label}:** ${markdownText(value)}`;
  return [
    `# ${markdownText(brief.show)} | Guest Brief`,
    [
      line("Guest", brief.guest),
      line("Host", brief.host),
      line("Recording", brief.when),
      brief.linkUrl
        ? `- **Join:** <${brief.linkUrl.replaceAll("<", "%3C").replaceAll(">", "%3E")}>`
        : line("Join", brief.recordingLink),
    ].filter(Boolean).join("\n"),
    brief.bio && `## Guest Bio\n\n${markdownText(brief.bio)}`,
    brief.angle && `## Episode Angle\n\n${markdownText(brief.angle)}`,
    brief.questions.length > 0 && [
      "## Talking Points & Questions",
      "",
      ...brief.questions.map((question, index) => `${index + 1}. ${markdownText(question)}`),
    ].join("\n"),
    brief.checklist.length > 0 && [
      "## Tech Checklist",
      "",
      ...brief.checklist.map((item) => `- [ ] ${item}`),
    ].join("\n"),
    (brief.deliverables || brief.promo) && [
      "## Deliverables & Promo",
      "",
      ...[line("Deliverables", brief.deliverables), line("Promo & clips", brief.promo)].filter(Boolean),
    ].join("\n"),
  ].filter(Boolean).join("\n\n") + "\n";
}

export function generateGuestInviteEmail(data: GuestCollabPrep): string {
  const brief = getBrief(data);
  return [
    `Subject: Guest recording for ${brief.show}`,
    `Hi${brief.guest ? ` ${brief.guest}` : " there"},`,
    `I’d love to have you on ${brief.show}. Here’s what to expect for the recording.`,
    [
      `When: ${brief.when}`,
      brief.recordingLink && `Join: ${brief.recordingLink}`,
      brief.angle && `Episode angle: ${brief.angle}`,
    ].filter(Boolean).join("\n"),
    brief.questions.length > 0 && ["Questions we may cover", ...brief.questions.map(
      (question, index) => `${index + 1}. ${question}`,
    )].join("\n"),
    brief.checklist.length > 0 && ["Before we record", ...brief.checklist.map(
      (item) => `- ${item}`,
    )].join("\n"),
    [
      brief.deliverables && `Deliverables: ${brief.deliverables}`,
      brief.promo && `Promo and clips: ${brief.promo}`,
    ].filter(Boolean).join("\n"),
    "Please reply to confirm or let me know if you have any questions.",
    `Thanks,\n${brief.host || brief.show}`,
  ].filter(Boolean).join("\n\n");
}

function escapeHtml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

export function generatePrintableGuestBriefHtml(data: GuestCollabPrep): string {
  const brief = getBrief(data);
  const line = (label: string, value: string) =>
    value ? `<p><strong>${label}:</strong> ${escapeHtml(value)}</p>` : "";
  const section = (title: string, content: string) =>
    content ? `<section><h2>${title}</h2>${content}</section>` : "";
  const list = (tag: "ol" | "ul", items: string[]) =>
    items.length ? `<${tag}>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</${tag}>` : "";
  const linkLabel = brief.recordingLink.length > 100
    ? `${brief.recordingLink.slice(0, 99)}…`
    : brief.recordingLink;
  const link = brief.linkUrl
    ? `<p><strong>Join:</strong> <a href="${escapeHtml(brief.linkUrl)}" target="_blank" rel="noreferrer">${escapeHtml(linkLabel)}</a></p>`
    : line("Join", brief.recordingLink);

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(brief.show)} | Guest Brief</title>
<style>
  @page { margin: .45in; }
  * { box-sizing: border-box; }
  body { margin: 0 auto; max-width: 8.5in; padding: 28px; color: #1d2329; background: white; font: 14px/1.4 system-ui, sans-serif; overflow-wrap: anywhere; }
  header { border-bottom: 2px solid #1d2329; padding-bottom: 10px; }
  h1 { font-size: 26px; line-height: 1.15; margin: 2px 0 0; }
  h2, .eyebrow { color: #4b525a; font: 700 11px/1.4 ui-monospace, monospace; letter-spacing: .08em; text-transform: uppercase; }
  h2 { border-bottom: 1px solid #d5d7db; margin: 0 0 5px; padding-bottom: 3px; }
  p, ol, ul { margin: 0; }
  p + p, li + li { margin-top: 2px; }
  ol { padding-left: 1.4em; }
  ul { list-style: none; padding-left: 0; }
  ul li::before { content: "□ "; }
  a { color: #28475c; }
  .people:not(:empty) { margin-bottom: 2px; }
  section, .recording { margin-top: 12px; }
  @media print {
    body { max-width: none; padding: 0; font-size: 9.5pt; line-height: 1.25; }
    h1 { font-size: 18px; }
    .people:not(:empty) { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 1.5em; }
    .people p + p { margin-top: 0; }
    section, .recording { margin-top: 7px; }
    ul { columns: 2; column-gap: 1.5em; }
    header, li { break-inside: avoid; }
    h2 { break-after: avoid; }
  }
</style>
</head>
<body>
<header><p class="eyebrow">Guest Brief</p><h1>${escapeHtml(brief.show)}</h1></header>
<div class="recording">
<div class="people">${line("Guest", brief.guest)}${line("Host", brief.host)}</div>
${line("Recording", brief.when)}
${link}
</div>
${section("Guest Bio", brief.bio && `<p>${escapeHtml(brief.bio)}</p>`)}
${section("Episode Angle", brief.angle && `<p>${escapeHtml(brief.angle)}</p>`)}
${section("Talking Points &amp; Questions", list("ol", brief.questions))}
${section("Tech Checklist", list("ul", brief.checklist))}
${section("Deliverables &amp; Promo", line("Deliverables", brief.deliverables) + line("Promo &amp; clips", brief.promo))}
</body>
</html>`;
}
