export interface HookCut {
  time: number;
  note: string;
}

export interface StaticStretch {
  start: number;
  end: number;
  duration: number;
}

export interface HookPacingReport {
  duration: number;
  hookWindow: { start: number; end: number; cutCount: number };
  cuts: HookCut[];
  averageShotLength: number;
  cutsPerMinute: number;
  longestStaticStretch: StaticStretch;
  slowStretches: StaticStretch[];
  score: number;
  grade: "Brisk" | "Balanced" | "Needs tightening";
  checklist: { time: number; text: string }[];
}

/** Marks at the opening/end are boundaries, not cuts. Duplicate times count once. */
export function analyzeHookPacing(duration: number, marks: readonly HookCut[]): HookPacingReport {
  if (!Number.isFinite(duration) || duration <= 0) throw new RangeError("Video duration must be finite and positive.");
  const unique = new Map<number, HookCut>();
  for (const mark of marks) {
    if (!Number.isFinite(mark.time) || mark.time <= 0 || mark.time >= duration) continue;
    const existing = unique.get(mark.time);
    unique.set(mark.time, { time: mark.time, note: [existing?.note, mark.note.trim()].filter(Boolean).join("; ") });
  }
  const cuts = [...unique.values()].sort((a, b) => a.time - b.time);
  const boundaries = [0, ...cuts.map((cut) => cut.time), duration];
  const stretches = boundaries.slice(1).map((end, i) => ({ start: boundaries[i], end, duration: end - boundaries[i] }));
  const longestStaticStretch = stretches.reduce((longest, stretch) => stretch.duration > longest.duration ? stretch : longest);
  const slowStretches = stretches.filter((stretch) => stretch.duration > 4);
  const hookEnd = Math.min(3, duration);
  const hookCuts = cuts.filter((cut) => cut.time <= hookEnd);
  const averageShotLength = duration / stretches.length;
  // Editorial heuristic: 40 points for early changes, 30 for ASL, 30 for avoiding >4s gaps.
  const score = Math.round(
    Math.min(1, hookCuts.length / 2) * 40
    + Math.min(1, 2 / averageShotLength) * 30
    + (1 - slowStretches.reduce((sum, stretch) => sum + stretch.duration, 0) / duration) * 30,
  );
  const checklist: HookPacingReport["checklist"] = [];
  if (!hookCuts.some((cut) => cut.time <= 1.5)) {
    checklist.push({ time: 0, text: "Consider a visual change within the first 1.5s: a closer crop, text pop, or B-roll switch." });
  }
  if (hookCuts.length < 2) {
    checklist.push({ time: 0, text: `Review the opening ${hookEnd.toFixed(2)}s; only ${hookCuts.length} visual changes are marked. Lead with the payoff.` });
  }
  for (const stretch of slowStretches) {
    checklist.push({ time: stretch.start, text: `Review ${formatHookTime(stretch.start)}–${formatHookTime(stretch.end)} (${stretch.duration.toFixed(2)}s): trim dead air or add a purposeful visual change.` });
  }
  if (averageShotLength > 3) checklist.push({ time: 0, text: "Average shot length exceeds 3s. Review repeated explanations and tighten pauses." });
  for (const cut of cuts) if (cut.note) checklist.push({ time: cut.time, text: cut.note });
  if (!checklist.length) checklist.push({ time: 0, text: "Pacing is brisk. Check that every change supports clarity and leaves text readable." });
  checklist.sort((a, b) => a.time - b.time);
  return {
    duration, hookWindow: { start: 0, end: hookEnd, cutCount: hookCuts.length }, cuts,
    averageShotLength, cutsPerMinute: cuts.length / duration * 60,
    longestStaticStretch, slowStretches, score,
    grade: score >= 80 ? "Brisk" : score >= 60 ? "Balanced" : "Needs tightening",
    checklist,
  };
}

export function formatHookTime(seconds: number): string {
  const centiseconds = Math.round(Math.max(0, seconds) * 100);
  return `${String(Math.floor(centiseconds / 6000)).padStart(2, "0")}:${(centiseconds % 6000 / 100).toFixed(2).padStart(5, "0")}`;
}

export function exportHookChecklist(report: HookPacingReport, format: "markdown" | "json"): string {
  if (format === "json") return JSON.stringify(report, null, 2);
  const singleLine = (text: string) => text.replace(/[\r\n]+/g, " ").replace(/[\\`*_\[\]<>#]/g, "\\$&");
  return [
    "# Hook & Cut-Pacing Edit Checklist", "",
    "Manual visual-change marks; pacing heuristic, not a prediction of audience retention.", "",
    `- Duration: ${formatHookTime(report.duration)}`,
    `- First ${report.hookWindow.end.toFixed(2)}s cuts: ${report.hookWindow.cutCount}`,
    `- Average shot length: ${report.averageShotLength.toFixed(2)}s`,
    `- Cuts per minute: ${report.cutsPerMinute.toFixed(2)}`,
    `- Longest static gap: ${report.longestStaticStretch.duration.toFixed(2)}s (${formatHookTime(report.longestStaticStretch.start)}–${formatHookTime(report.longestStaticStretch.end)})`,
    `- Pacing score: ${report.score}/100 — ${report.grade}`, "", "## Tightening checklist", "",
    ...report.checklist.map((item) => `- [ ] ${formatHookTime(item.time)} — ${singleLine(item.text)}`),
    "", "## Marked visual changes", "",
    ...report.cuts.map((cut) => `- ${formatHookTime(cut.time)} — ${singleLine(cut.note || "Visual change")}`), "",
  ].join("\n");
}
