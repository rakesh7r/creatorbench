export const CHECKLIST_PROFILES = {
  "long-form": "Long-Form Standard",
  sponsored: "Sponsored Video",
  short: "YouTube Short",
} as const;

export const CHECKLIST_CATEGORIES = {
  qa: "Audio/Video QA",
  packaging: "Packaging & Test-and-Compare",
  metadata: "Metadata & Chapters",
  monetization: "Monetization/Mid-Rolls/FTC",
  engagement: "Post-Publish Engagement",
} as const;

export type ChecklistProfile = keyof typeof CHECKLIST_PROFILES;
export type ChecklistCategory = keyof typeof CHECKLIST_CATEGORIES;

export const CATEGORY_IDS = Object.keys(CHECKLIST_CATEGORIES) as ChecklistCategory[];

export interface ChecklistItem {
  id: string;
  category: ChecklistCategory;
  label: string;
  required: boolean;
}

export interface ChecklistEntry extends ChecklistItem {
  done: boolean;
}

export interface UploadReport {
  title: string;
  profile: ChecklistProfile;
  entries: ChecklistEntry[];
  recordedAt: string;
}

export interface UploadLog extends UploadReport {
  id: string;
}

interface StarterItem extends ChecklistItem {
  profiles?: ChecklistProfile[];
}

const LONG_FORM: ChecklistProfile[] = ["long-form", "sponsored"];

const STARTER_ITEMS: StarterItem[] = [
  { id: "final-playback", category: "qa", label: "Watch the final export for glitches and audio sync", required: true },
  { id: "audio-mix", category: "qa", label: "Check dialogue clarity, music balance, and clipping", required: false },
  { id: "copyright-audio", category: "qa", label: "Clear music and sound effects, and review upload copyright checks", required: true },
  { id: "short-framing", category: "qa", label: "Check vertical framing and keep captions clear of interface overlays", required: true, profiles: ["short"] },
  { id: "title", category: "packaging", label: "Proofread the title and check that it matches the video", required: false },
  { id: "thumbnail", category: "packaging", label: "Preview the thumbnail at mobile size", required: false, profiles: LONG_FORM },
  { id: "test-compare", category: "packaging", label: "Prepare variants for Test & Compare if available", required: false, profiles: LONG_FORM },
  { id: "short-cover", category: "packaging", label: "Choose a cover frame and preview the crop", required: false, profiles: ["short"] },
  { id: "description-links", category: "metadata", label: "Proofread the description and test its links", required: false },
  { id: "captions", category: "metadata", label: "Review caption text and timing", required: false },
  { id: "chapters", category: "metadata", label: "Add chapters and verify the timestamps", required: false, profiles: LONG_FORM },
  { id: "end-screens", category: "metadata", label: "Add and test end screens", required: true, profiles: LONG_FORM },
  { id: "related-video", category: "metadata", label: "Add a related video if available", required: false, profiles: ["short"] },
  { id: "publish-settings", category: "metadata", label: "Confirm audience, visibility, and publish time", required: true },
  { id: "monetization", category: "monetization", label: "Review monetization settings where applicable", required: false },
  { id: "mid-rolls", category: "monetization", label: "Review mid-roll placements at natural breaks if applicable", required: false, profiles: LONG_FORM },
  { id: "ftc-disclosure", category: "monetization", label: "Verify the FTC sponsorship disclosure and YouTube paid promotion setting", required: true, profiles: ["sponsored"] },
  { id: "sponsor-approval", category: "monetization", label: "Verify the approved sponsor read, links, and promo code", required: false, profiles: ["sponsored"] },
  { id: "pinned-comment", category: "engagement", label: "Publish and pin the launch comment", required: true },
  { id: "community-post", category: "engagement", label: "Publish the community post with the video link", required: true },
  { id: "public-playback", category: "engagement", label: "Open the public video and verify playback", required: true },
  { id: "early-comments", category: "engagement", label: "Reply to early comments", required: false },
];

export function buildChecklist(profile: ChecklistProfile, customChecks: readonly ChecklistItem[] = [], checkedIds: readonly string[] = []): ChecklistEntry[] {
  const checked = new Set(checkedIds);
  const starters = STARTER_ITEMS.filter((item) => !item.profiles || item.profiles.includes(profile));
  return [...starters, ...customChecks].map(({ id, category, label, required }) => ({
    id, category, label, required, done: checked.has(id),
  }));
}

export function toggleCheck(checkedIds: readonly string[], id: string): string[] {
  return checkedIds.includes(id) ? checkedIds.filter((checkedId) => checkedId !== id) : [...checkedIds, id];
}

export function upsertCustomCheck(checks: readonly ChecklistItem[], check: ChecklistItem): ChecklistItem[] {
  const label = check.label.trim();
  if (!label) throw new Error("Enter a name for the channel check.");
  const next = { ...check, label };
  return checks.some(({ id }) => id === next.id)
    ? checks.map((item) => item.id === next.id ? next : item)
    : [...checks, next];
}

export function getReadiness(entries: readonly ChecklistEntry[]) {
  const pending = entries.filter(({ done }) => !done);
  const total = entries.length;
  const complete = total - pending.length;
  const rounded = total ? Math.round(100 * complete / total) : 0;
  const percentage = pending.length ? Math.min(99, rounded) : rounded;
  return { complete, total, percentage, blockers: pending.filter(({ required }) => required) };
}

const STORAGE_KEY = "creatorbench:yt-upload-checklist:v1";

export interface ChecklistData {
  customChecks: ChecklistItem[];
  logs: UploadLog[];
}

type ChecklistStorage = Pick<Storage, "getItem" | "setItem">;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isChecklistItem(value: unknown): value is ChecklistItem {
  return isRecord(value) && typeof value.id === "string" && Boolean(value.id) &&
    CATEGORY_IDS.some((category) => category === value.category) &&
    typeof value.label === "string" && Boolean(value.label.trim()) && typeof value.required === "boolean";
}

function isUploadLog(value: unknown): value is UploadLog {
  return isRecord(value) && typeof value.id === "string" && typeof value.title === "string" &&
    typeof value.recordedAt === "string" && Number.isFinite(Date.parse(value.recordedAt)) &&
    typeof value.profile === "string" && Object.hasOwn(CHECKLIST_PROFILES, value.profile) &&
    Array.isArray(value.entries) && value.entries.every((entry: unknown) =>
      isRecord(entry) && typeof entry.done === "boolean" && isChecklistItem(entry));
}

export function readChecklistData(storage: Pick<Storage, "getItem">): ChecklistData {
  const raw = storage.getItem(STORAGE_KEY);
  if (raw === null) return { customChecks: [], logs: [] };
  const data: unknown = JSON.parse(raw);
  if (!isRecord(data) || !Array.isArray(data.customChecks) ||
    !data.customChecks.every(isChecklistItem) || !Array.isArray(data.logs) || !data.logs.every(isUploadLog)) {
    throw new Error("The saved upload checklist data could not be read.");
  }
  return { customChecks: data.customChecks, logs: data.logs };
}

export function updateChecklistData(storage: ChecklistStorage, update: (current: ChecklistData) => ChecklistData): ChecklistData {
  const next = update(readChecklistData(storage));
  storage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}

function markdownText(text: string) {
  return text.replace(/\s+/g, " ").trim().replace(/[\\`*_~{}\[\]()<>#+!|&]/g, "\\$&");
}

export function formatQaReport({ title, profile, entries, recordedAt }: UploadReport): string {
  const prePublish = getReadiness(entries.filter(({ category }) => category !== "engagement"));
  const postPublish = getReadiness(entries.filter(({ category }) => category === "engagement"));
  const { complete, total, percentage } = getReadiness(entries);
  const lines = [
    "# YouTube QA Sign-Off", "",
    `- **Video:** ${markdownText(title)}`,
    `- **Profile:** ${CHECKLIST_PROFILES[profile]}`,
    `- **Recorded (UTC):** ${recordedAt}`,
    `- **Overall completion:** ${percentage}% (${complete}/${total})`,
    `- **Pre-publish:** ${prePublish.blockers.length ? `${prePublish.blockers.length} required checks open` : "Ready to publish"}`,
    `- **First hour:** ${postPublish.blockers.length ? `${postPublish.blockers.length} required checks open` : "Required checks complete"}`,
  ];
  for (const category of CATEGORY_IDS) {
    const checks = entries.filter((entry) => entry.category === category);
    if (!checks.length) continue;
    lines.push("", `## ${CHECKLIST_CATEGORIES[category]}`, "");
    for (const { done, label, required } of checks) {
      const badge = required ? " **(Required Blocker)**" : "";
      lines.push(`- [${done ? "x" : " "}] ${markdownText(label)}${badge}`);
    }
  }
  return `${lines.join("\n")}\n`;
}
