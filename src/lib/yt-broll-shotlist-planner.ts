export const SHOT_TYPES = ["A-Roll", "B-Roll", "Screen Rec", "Graphic", "Stock"] as const;
export const SHOT_STATUSES = ["To Shoot", "Captured", "Edited"] as const;

export type ShotType = (typeof SHOT_TYPES)[number];
export type ShotStatus = (typeof SHOT_STATUSES)[number];

export interface ShotDetails {
  spokenLine: string;
  visual: string;
  shotType: ShotType;
  cameraAngle: string;
  props: string;
  durationSeconds: number;
  status: ShotStatus;
  reference?: { name: string; src: string };
}

export interface Shot extends ShotDetails {
  id: string;
}

export interface CallSheetEntry {
  number: number;
  shot: ShotDetails;
}

export const STARTER_SCRIPTS = {
  "Tech Review": `I've been using this every day for a week. Here's what surprised me. [B-Roll: Close-up of the product on the desk]
First, let's see what's in the box. [B-Roll: Overhead unboxing with accessories laid out]
Here's how it compares to last year's model. [Graphic: Side-by-side specs and price]`,
  Tutorial: `Here's what you'll be able to make by the end. [Screen Rec: Show the finished result]
Start a new project and open the settings. [Screen Rec: Follow the cursor and highlight the settings menu]
Before you export, double-check these two settings. [Graphic: Checklist with both settings]`,
  Documentary: `Before sunrise, the neighborhood is already at work. [B-Roll: Wide establishing shot of the street]
A-Roll: What brought you here, and what made you stay?
B-Roll: Cutaway to the interview subject's hands
By the end of the day, the street looks different again. [Stock: Archival footage of the neighborhood]`,
};

export function createShot(details: Partial<ShotDetails> = {}): ShotDetails {
  return {
    spokenLine: "", visual: "", shotType: "A-Roll", cameraAngle: "", props: "",
    durationSeconds: 0, status: "To Shoot", ...details,
  };
}

const cueLabel = String.raw`[ab][ -]?roll|screen[ -]?(?:rec(?:ording)?|capture)|graphic|stock`;
const inlineCue = new RegExp(String.raw`\[(${cueLabel})\s*:\s*([^\]]*)\]`, "gi");
const leadingCue = new RegExp(String.raw`^(?:(${cueLabel})\s*:\s*|\[(${cueLabel})\]\s*)(.*)$`, "i");

function shotTypeFor(label: string): ShotType {
  const normalized = label.toLowerCase().replace(/[ -]/g, "");
  return SHOT_TYPES.find((type) => type.toLowerCase().replace(/[ -]/g, "") === normalized) ?? "Screen Rec";
}

export function parseShotScript(script: string): ShotDetails[] {
  const shots: ShotDetails[] = [];
  let pendingSpoken: ShotDetails | undefined;

  function addVisual(label: string, description: string) {
    const visual = description.trim();
    if (!visual) return;
    const shotType = shotTypeFor(label);
    if (pendingSpoken) {
      pendingSpoken.visual = visual;
      pendingSpoken.shotType = shotType;
      pendingSpoken = undefined;
    } else {
      shots.push(createShot({ visual, shotType, durationSeconds: 5 }));
    }
  }

  for (const rawLine of script.split(/\r\n?|\n/)) {
    const line = rawLine.trim();
    if (!line) {
      pendingSpoken = undefined;
      continue;
    }

    const cues = [...line.matchAll(inlineCue)];
    const plain = line.replace(inlineCue, " ").replace(/ {2,}/g, " ").trim();
    const prefix = leadingCue.exec(plain);
    const type = prefix ? shotTypeFor(prefix[1] ?? prefix[2]) : "A-Roll";
    const content = (prefix?.[3] ?? plain).trim();

    if (type !== "A-Roll" && prefix) {
      addVisual(prefix[1] ?? prefix[2], content);
    } else if (content) {
      const durationSeconds = Math.ceil(content.split(/\s+/).length * 60 / 150);
      pendingSpoken = createShot({ spokenLine: content, durationSeconds });
      shots.push(pendingSpoken);
    }

    for (const [, label, description] of cues) addVisual(label, description);
  }

  return shots;
}

export function isReferenceImage(src: string) {
  return /^data:image\/(?:png|webp|jpeg);base64,[a-z\d+/]+={0,2}$/i.test(src);
}

export function summarizeShots(shots: readonly ShotDetails[]) {
  const counts = { "To Shoot": 0, Captured: 0, Edited: 0 };
  let runtimeSeconds = 0;

  for (const shot of shots) {
    runtimeSeconds += shot.durationSeconds;
    counts[shot.status]++;
  }

  const total = shots.length;
  const shotPercent = total ? Math.round((counts.Captured + counts.Edited) * 100 / total) : 0;
  return { total, runtimeSeconds, counts, shotPercent };
}

const headings = ["Shot", "A-Roll (spoken line)", "B-Roll (visual)", "Shot type", "Camera angle", "Props", "Duration (s)", "Status", "Reference image"];

function callSheetCells({ number, shot }: CallSheetEntry) {
  return [
    String(number), shot.spokenLine, shot.visual, shot.shotType, shot.cameraAngle, shot.props,
    String(shot.durationSeconds), shot.status, shot.reference?.name ?? "",
  ];
}

const secondsFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

function callSheetSummary(entries: readonly CallSheetEntry[]) {
  const { runtimeSeconds, counts, shotPercent, total } = summarizeShots(entries.map(({ shot }) => shot));
  return `${total} ${total === 1 ? "shot" : "shots"} · ${secondsFormat.format(runtimeSeconds)} s runtime · ${shotPercent}% shot (${counts["To Shoot"]} to shoot, ${counts.Captured} captured, ${counts.Edited} edited)`;
}

function csvCell(value: string) {
  const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/u.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function formatCallSheetCsv(entries: readonly CallSheetEntry[]): string {
  return [headings.join(","), ...entries.map((entry) => callSheetCells(entry).map(csvCell).join(",")), ""].join("\r\n");
}

const htmlEntities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => htmlEntities[character]);
}

function markdownRow(cells: string[]) {
  return `| ${cells.map((cell) => escapeHtml(cell).replace(/[\\|`*_~\[\]]/g, "\\$&").replace(/\r\n?|\n/g, "<br>")).join(" | ")} |`;
}

export function formatCallSheetMarkdown(entries: readonly CallSheetEntry[]): string {
  return [
    "# Call Sheet", "", callSheetSummary(entries), "", markdownRow(headings),
    markdownRow(headings.map(() => "---")), ...entries.map((entry) => markdownRow(callSheetCells(entry))), "",
  ].join("\n");
}

export function formatCallSheetHtml(entries: readonly CallSheetEntry[]): string {
  const headers = headings.map((heading) => `<th scope="col">${heading}</th>`).join("");
  const rows = entries.map((entry) => {
    const cells = callSheetCells(entry).map(escapeHtml);
    const src = entry.shot.reference?.src;
    if (src && isReferenceImage(src)) {
      const filename = cells[cells.length - 1];
      cells[cells.length - 1] = `<img src="${src}" alt="">${filename}`;
    }
    return `<tr>${cells.map((cell) => `<td>${cell}</td>`).join("")}</tr>`;
  }).join("\n");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Call Sheet</title>
<style>
  @page { size: landscape; margin: 12mm; }
  body { color: #111; font: 12px/1.4 system-ui, sans-serif; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #bbb; padding: 6px; text-align: left; vertical-align: top; overflow-wrap: anywhere; white-space: pre-wrap; }
  th:nth-child(2), th:nth-child(3) { width: 22%; }
  tr { break-inside: avoid; }
  img { display: block; max-width: 100px; max-height: 70px; margin-bottom: 4px; }
</style>
</head>
<body>
<h1>Call Sheet</h1>
<p>${callSheetSummary(entries)}</p>
<table><thead><tr>${headers}</tr></thead><tbody>${rows}</tbody></table>
</body>
</html>`;
}
