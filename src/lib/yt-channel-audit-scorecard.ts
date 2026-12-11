type Criterion = { id: string; label: string; impact: "High" | "Medium"; fix: string };
type Pillar = { id: string; label: string; weight: number; criteria: readonly Criterion[] };

export const AUDIT_PILLARS = [
  {
    id: "identity", label: "Banner, Avatar & Bio Clarity", weight: 15,
    criteria: [
      { id: "banner", label: "The mobile banner states who the channel is for and what viewers get.", impact: "High", fix: "Rewrite the banner as one promise for a specific audience and check it on a phone." },
      { id: "avatar", label: "The avatar is recognizable at comment size and matches the channel branding.", impact: "Medium", fix: "Use one face or mark with strong contrast, then check it at comment size." },
      { id: "bio", label: "The bio opens with a clear niche and a reason to subscribe.", impact: "Medium", fix: "Rewrite the first two bio lines to name your audience, topic, and subscriber benefit." },
    ],
  },
  {
    id: "homepage", label: "Homepage & Playlist Architecture", weight: 10,
    criteria: [
      { id: "start-here", label: "The homepage features a clear starting point for new viewers.", impact: "High", fix: "Feature a starter video or playlist that delivers your channel promise on the first visit." },
      { id: "homepage-sections", label: "The first homepage sections are ordered around viewer interests.", impact: "Medium", fix: "Move the sections that answer common viewer needs above general uploads." },
      { id: "playlists", label: "Playlists have clear titles and a useful viewing order.", impact: "Medium", fix: "Rename your main playlists around viewer goals and put the best introduction first in each." },
    ],
  },
  {
    id: "packaging", label: "Title & Thumbnail Packaging Consistency", weight: 25,
    criteria: [
      { id: "titles", label: "Recent titles lead with a specific benefit, question, or tension the video delivers on.", impact: "High", fix: "Rewrite the titles of three relevant videos with weak click-through rates to make the payoff specific." },
      { id: "thumbnails", label: "Recent thumbnails have one focal point and read clearly at phone size.", impact: "High", fix: "Make a simpler thumbnail variant for each of three videos and compare them at phone size." },
      { id: "pairing", label: "Titles and thumbnails reinforce the same promise without repeating the same words.", impact: "High", fix: "Draft three title and thumbnail pairs before filming the next upload. Give each element a distinct job." },
    ],
  },
  {
    id: "retention", label: "First 30 Seconds & Retention Flow", weight: 20,
    criteria: [
      { id: "hook", label: "The opening confirms the title and thumbnail promise within the first 30 seconds.", impact: "High", fix: "Open your next two videos with proof, a demo, or a preview of the promised result." },
      { id: "pacing", label: "The intro gets to the first useful moment without a long greeting or detour.", impact: "High", fix: "Trim preamble from the next two scripts and move the first useful moment into the opening." },
      { id: "retention-review", label: "Recent retention dips inform a specific edit or scripting change.", impact: "Medium", fix: "Review three recent retention graphs and turn the most common early drop into one editing experiment." },
    ],
  },
  {
    id: "community", label: "Upload Cadence & Community Engagement", weight: 10,
    criteria: [
      { id: "cadence", label: "The channel has a sustainable upload schedule and upcoming topics planned.", impact: "High", fix: "Set a realistic upload cadence for the next four weeks and block time to batch the next two videos." },
      { id: "replies", label: "Recent uploads get timely replies to useful viewer questions.", impact: "Medium", fix: "Set aside time after each upload to answer viewer questions and log recurring themes." },
      { id: "community-input", label: "Questions or polls gather viewer input that can shape future videos.", impact: "Medium", fix: "Ask one focused question in a community post or video and turn the strongest response into a video idea." },
    ],
  },
  {
    id: "funnel", label: "Description, Pinned Comment & Monetization Funnel", weight: 20,
    criteria: [
      { id: "description", label: "Recent descriptions make the primary next step easy to find.", impact: "High", fix: "Put one relevant next step near the top of descriptions on your five most visited videos." },
      { id: "pinned-comment", label: "Pinned comments offer a relevant next watch, question, or action.", impact: "Medium", fix: "Pin an action that follows from each video's promise on your five most visited videos." },
      { id: "offer", label: "The main offer or signup follows naturally from the video and its link works on mobile.", impact: "High", fix: "Choose one audience-relevant offer or signup and test the entire path on your phone." },
    ],
  },
] as const satisfies readonly Pillar[];

type PillarId = (typeof AUDIT_PILLARS)[number]["id"];
type CriterionId = (typeof AUDIT_PILLARS)[number]["criteria"][number]["id"];
export type AuditRating = 0 | 1 | 2 | 3 | 4 | 5;
export type AuditGrade = "A+" | "A" | "B" | "C" | "D";
export type ChannelAudit = {
  channel: { name: string; handle: string; niche: string; subscriberTier: string };
  ratings: Partial<Record<CriterionId, AuditRating>>;
  notes: Partial<Record<PillarId, string>>;
};
export type AuditSnapshot = { id: string; savedAt: string; audit: ChannelAudit };

export const AUDIT_CRITERIA_COUNT = AUDIT_PILLARS.reduce((count, pillar) => count + pillar.criteria.length, 0);
export const AUDIT_HISTORY_KEY = "creatorbench:yt-channel-audit-scorecard:history:v1";

export function getAuditGrade(score: number): AuditGrade {
  if (score >= 95) return "A+";
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  return "D";
}

export function scoreChannelAudit(audit: ChannelAudit) {
  const pillars = AUDIT_PILLARS.map(({ id, label, weight, criteria }) => {
    const rated = criteria.flatMap((criterion) => {
      const rating = audit.ratings[criterion.id];
      return rating === undefined ? [] : [{ ...criterion, rating }];
    });
    const average = rated.length ? rated.reduce((sum, item) => sum + item.rating, 0) / rated.length : null;
    return { id, label, weight, average, rated };
  });
  const ratedWeight = pillars.reduce((total, pillar) => total + (pillar.average === null ? 0 : pillar.weight), 0);
  const weightedTotal = pillars.reduce((total, pillar) => total + (pillar.average ?? 0) * pillar.weight, 0);
  const score = ratedWeight ? Math.round((weightedTotal * 20) / ratedWeight) : null;
  const fixes = pillars
    .flatMap(({ label, weight, rated }) => rated.map((criterion) => ({ ...criterion, pillar: label, weight })))
    .filter(({ rating }) => rating < 5)
    .sort((a, b) => Number(b.impact === "High") - Number(a.impact === "High") || a.rating - b.rating || b.weight - a.weight)
    .slice(0, 5);

  return {
    score,
    grade: score === null ? null : getAuditGrade(score),
    ratedCount: pillars.reduce((total, pillar) => total + pillar.rated.length, 0),
    pillars: pillars.map(({ id, label, weight, average }) => ({
      id, label, weight, score: average === null ? null : Math.round(average * 20),
    })),
    fixes,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSnapshot(value: unknown): value is AuditSnapshot {
  if (!isRecord(value) || typeof value.id !== "string" || typeof value.savedAt !== "string" || !Number.isFinite(Date.parse(value.savedAt))) return false;
  const { audit } = value;
  if (!isRecord(audit)) return false;
  const { channel, ratings, notes } = audit;
  if (!isRecord(channel) || !isRecord(ratings) || !isRecord(notes)) return false;

  return [channel.name, channel.handle, channel.niche, channel.subscriberTier].every((field) => typeof field === "string")
    && AUDIT_PILLARS.every(({ id, criteria }) =>
      (!Object.hasOwn(notes, id) || typeof notes[id] === "string")
      && criteria.every((criterion) => {
        const rating = ratings[criterion.id];
        return typeof rating === "number" && Number.isInteger(rating) && rating >= 0 && rating <= 5;
      }),
    );
}

export function readAuditHistory(storage: Pick<Storage, "getItem">): AuditSnapshot[] {
  const raw = storage.getItem(AUDIT_HISTORY_KEY);
  if (raw === null) return [];
  const history: unknown = JSON.parse(raw);
  if (!Array.isArray(history) || !history.every(isSnapshot)) throw new Error("Invalid audit history");
  return history;
}

export function saveAuditSnapshot(storage: Pick<Storage, "getItem" | "setItem">, snapshot: AuditSnapshot) {
  if (!isSnapshot(snapshot)) throw new Error("Invalid audit snapshot");
  const history = [snapshot, ...readAuditHistory(storage)];
  storage.setItem(AUDIT_HISTORY_KEY, JSON.stringify(history));
  return history;
}

const reportTitle = "YouTube Channel Packaging & Funnel Audit";
const markdownText = (value: string) => value.trim().replace(/\r?\n|\r/g, " ").replace(/[\\`*_\[\]<>|~&#]/g, "\\$&");
const htmlText = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function reportDetails(audit: ChannelAudit, date: string) {
  const { name, handle, niche, subscriberTier } = audit.channel;
  return [
    ["Channel", name.trim() || "Untitled channel"],
    ["Handle", handle.trim()],
    ["Niche", niche.trim()],
    ["Subscriber tier", subscriberTier.trim()],
    ["Report date", date],
  ].filter(([, value]) => value);
}

function reportScore(audit: ReturnType<typeof scoreChannelAudit>) {
  const score = audit.score === null ? "Not rated" : `${audit.score}/100 · Grade ${audit.grade}`;
  return audit.ratedCount === AUDIT_CRITERIA_COUNT ? score : `${score} (${audit.ratedCount}/${AUDIT_CRITERIA_COUNT} rated)`;
}

export function exportAuditMarkdown(audit: ChannelAudit, date: string): string {
  const result = scoreChannelAudit(audit);
  return [
    `# ${reportTitle}`,
    reportDetails(audit, date).map(([label, value]) => `- **${label}:** ${markdownText(value)}`).join("\n"),
    `## Channel Scorecard\n\n**Overall score:** ${reportScore(result)}\n\n${result.pillars.map(({ label, weight, score }) =>
      `- **${label}:** ${score === null ? "Not rated" : `${score}/100`} (${weight}% weight)`,
    ).join("\n")}`,
    "## Prioritized 30-Day Action Plan",
    result.fixes.map(({ fix, pillar, impact, rating }, index) =>
      `${index + 1}. ${fix} *(${pillar}, ${impact.toLowerCase()} impact, ${rating}/5)*`,
    ).join("\n") || "No fixes identified from the ratings entered.",
    "## Checklist & Notes",
    ...AUDIT_PILLARS.map(({ id, label, criteria }) => {
      const notes = audit.notes[id]?.trim();
      const ratings = criteria.map((item) => {
        const rating = audit.ratings[item.id];
        return `- ${rating === undefined ? "Not rated" : `${rating}/5`} · ${item.label}`;
      }).join("\n");
      return `### ${label}\n\n${ratings}${notes ? `\n\n**Notes:** ${markdownText(notes)}` : ""}`;
    }),
  ].join("\n\n") + "\n";
}

export function exportAuditPrintableHtml(audit: ChannelAudit, date: string): string {
  const result = scoreChannelAudit(audit);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${htmlText(reportTitle)}</title>
  <style>
    body { max-width: 48rem; margin: 2rem auto; padding: 0 1.25rem; color: #202020; font: 15px/1.5 system-ui, sans-serif; overflow-wrap: anywhere; }
    h1, h2, h3 { line-height: 1.2; break-after: avoid; }
    h1 { margin-bottom: .75rem; }
    h2 { margin-top: 1.75rem; border-bottom: 1px solid #ccc; padding-bottom: .35rem; }
    dl { display: grid; grid-template-columns: max-content 1fr; gap: .2rem 1rem; }
    dt { font-weight: 600; } dd { margin: 0; white-space: pre-wrap; }
    li { margin-bottom: .35rem; break-inside: avoid; }
    small { display: block; color: #444; }
    .notes { white-space: pre-wrap; }
    @page { margin: 16mm; }
    @media print { button { display: none; } body { max-width: none; margin: 0; padding: 0; } }
  </style>
</head>
<body>
  <button type="button" onclick="window.print()">Print / Save as PDF</button>
  <h1>${htmlText(reportTitle)}</h1>
  <dl>${reportDetails(audit, date).map(([label, value]) => `<dt>${label}</dt><dd>${htmlText(value)}</dd>`).join("")}</dl>
  <h2>Channel Scorecard</h2>
  <p><strong>Overall score:</strong> ${reportScore(result)}</p>
  <ul>${result.pillars.map(({ label, score, weight }) => `<li>${htmlText(label)}: ${score === null ? "Not rated" : `${score}/100`} (${weight}% weight)</li>`).join("")}</ul>
  <h2>Prioritized 30-Day Action Plan</h2>
  ${result.fixes.length ? `<ol>${result.fixes.map(({ fix, pillar, impact, rating }) =>
    `<li>${htmlText(fix)}<small>${htmlText(pillar)} · ${impact} impact · ${rating}/5</small></li>`,
  ).join("")}</ol>` : "<p>No fixes identified from the ratings entered.</p>"}
  <h2>Checklist &amp; Notes</h2>
  ${AUDIT_PILLARS.map(({ id, label, criteria }) => {
    const notes = audit.notes[id]?.trim();
    const ratings = criteria.map((item) => {
      const rating = audit.ratings[item.id];
      return `<li>${rating === undefined ? "Not rated" : `${rating}/5`} · ${htmlText(item.label)}</li>`;
    }).join("");
    return `<h3>${htmlText(label)}</h3><ul>${ratings}</ul>${notes ? `<p class="notes"><strong>Notes:</strong> ${htmlText(notes)}</p>` : ""}`;
  }).join("\n  ")}
</body>
</html>`;
}
