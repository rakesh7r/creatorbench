export type ScriptMode = "long" | "short";
export const DEFAULT_FILLERS = ["um", "uh", "like", "you know", "basically", "actually", "sort of", "kind of"];
const words = (text: string) => text.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu) ?? [];
const cuePattern = /\[(B-ROLL|CUT|GRAPHIC|SFX)(?:\s*:\s*([^\]]*))?\]/gi;
export function formatScriptTime(seconds: number) {
  const rounded = Math.round(seconds);
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, "0")}`;
}
export function analyzeScript(script: string, options: { wpm?: number; mode?: ScriptMode; fillers?: string[] } = {}) {
  const wpm = Math.max(110, Math.min(210, Number.isFinite(options.wpm) ? options.wpm! : 150));
  const mode = options.mode ?? "long";
  const hookWindow = mode === "short" ? 5 : 30;
  const gapLimit = mode === "short" ? 8 : 30;
  const cues: { type: string; description: string; seconds: number }[] = [];
  const sections: { text: string; start: number; end: number }[] = [];
  let cursor = 0;
  let wordCount = 0;
  for (const match of script.matchAll(cuePattern)) {
    const text = script.slice(cursor, match.index);
    const start = wordCount * 60 / wpm;
    wordCount += words(text).length;
    if (text.trim()) sections.push({ text: text.trim(), start, end: wordCount * 60 / wpm });
    cues.push({ type: match[1].toUpperCase(), description: match[2]?.trim() || "", seconds: wordCount * 60 / wpm });
    cursor = match.index! + match[0].length;
  }
  const tail = script.slice(cursor);
  const start = wordCount * 60 / wpm;
  wordCount += words(tail).length;
  if (tail.trim()) sections.push({ text: tail.trim(), start, end: wordCount * 60 / wpm });
  const duration = wordCount * 60 / wpm;
  const spoken = sections.map(s => s.text).join(" ");
  const tokens = words(spoken);
  const hookText = tokens.slice(0, Math.floor(wpm * hookWindow / 60)).join(" ");
  const opening = spoken.match(/^[^.!?\n]+[.!?]?/)?.[0] ?? "";
  const openingSeconds = words(opening).length * 60 / wpm;
  const throatClearing = /\b(hey guys|welcome back|welcome to (my|the|our) channel|before we (start|begin)|in today['’]?s video)\b/i.test(hookText);
  const signals = {
    curiosity: /\b(why|how|secret|surpris\w*|what if|but|never|unexpected)\b/i.test(hookText),
    stakes: /\b(lose|risk|cost|waste|mistake|fail\w*|save|stop)\b/i.test(hookText),
    payoff: /\b(learn|show|discover|build|fix|by the end|you['’]ll|you will|here['’]s)\b/i.test(hookText),
  };
  const lower = tokens.map(t => t.toLowerCase());
  const fillers = [...new Set((options.fillers ?? DEFAULT_FILLERS).map(f => words(f.toLowerCase()).join(" ")).filter(Boolean))].map(term => {
    const parts = term.split(" ");
    let count = 0;
    for (let i = 0; i <= lower.length - parts.length; i++) {
      if (parts.every((p, j) => lower[i + j] === p)) count++;
    }
    return { term, count };
  });
  const fillerCount = fillers.reduce((sum, f) => sum + f.count, 0);
  const longSentences = spoken.split(/(?<=[.!?])\s+|\n+/).map(text => ({ text, words: words(text).length })).filter(s => s.words > 28);
  // SFX is an audio interrupt; all recognized cues reset the planned interrupt clock.
  const boundaries = [0, ...cues.map(c => c.seconds), duration];
  const blocks = boundaries.slice(1).map((end, i) => ({ start: boundaries[i], end, duration: end - boundaries[i] }));
  const risks = blocks.filter(b => b.duration > gapLimit);
  const longestBlock = Math.max(0, ...blocks.map(b => b.duration));
  const score = wordCount ? Math.max(0, Math.min(100, 40 + Object.values(signals).filter(Boolean).length * 20 - (throatClearing ? 25 : 0) - (openingSeconds > hookWindow ? 15 : 0) - Math.min(15, fillerCount * 2) - Math.min(15, risks.length * 5) - Math.min(10, longSentences.length * 2))) : 0;
  const suggestions: string[] = [];
  if (!wordCount) suggestions.push("Add a spoken script to begin the audit.");
  else {
    if (throatClearing) suggestions.push("Cut the greeting and open directly with the viewer's problem.");
    if (openingSeconds > hookWindow) suggestions.push(`Shorten the opening sentence to fit the first ${hookWindow}s.`);
    if (!signals.curiosity) suggestions.push("Open a curiosity gap with a question or unexpected result.");
    if (!signals.stakes) suggestions.push("Name what the viewer could lose, waste, or save.");
    if (!signals.payoff) suggestions.push("Promise a specific result the viewer will learn or achieve.");
    if (fillerCount) suggestions.push(`Review ${fillerCount} possible filler words; keep intentional uses.`);
    if (longSentences.length) suggestions.push(`Split ${longSentences.length} sentences longer than 28 words.`);
    if (risks.length) suggestions.push(`Add visual or audio changes at least every ${gapLimit}s in flagged blocks.`);
  }
  return { wpm, mode, wordCount, duration, cues, sections, hookWindow, hookText, openingSeconds, throatClearing, signals, fillers, fillerCount, longSentences, gapLimit, blocks, risks, longestBlock, score, suggestions, hookVerdict: !wordCount ? "Awaiting script" : throatClearing || openingSeconds > hookWindow ? "Tighten the opening" : Object.values(signals).filter(Boolean).length >= 2 ? "Strong hook signals" : "Make the promise clearer" };
}
export type ScriptAudit = ReturnType<typeof analyzeScript>;
export function exportCueSheetMarkdown(audit: ScriptAudit) {
  const events = audit.cues.map(c => ({ seconds: c.seconds, text: `[${c.type}${c.description ? `: ${c.description}` : ""}]` })).concat(audit.sections.map(s => ({ seconds: s.start, text: `VOICE: ${s.text}` }))).sort((a, b) => a.seconds - b.seconds);
  return `# Production Cue Sheet\n\n${audit.mode === "short" ? "Short" : "Long-form"} · ${audit.wpm} WPM · ${formatScriptTime(audit.duration)} · ${audit.wordCount} words\n\nRetention readiness: ${audit.score}/100 (heuristic, not a view prediction).\n\n${events.map(e => `## ${formatScriptTime(e.seconds)}\n\n${e.text}`).join("\n\n")}\n\n## Revision checklist\n\n${audit.suggestions.map(s => `- ${s}`).join("\n") || "- Ready for a read-through."}\n`;
}
export function exportCueSheetHtml(audit: ScriptAudit) {
  const escape = (s: string) => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Production Cue Sheet</title><style>body{font:15px/1.6 system-ui;max-width:850px;margin:40px auto;padding:20px}pre{white-space:pre-wrap;font:inherit}@media print{button{display:none}body{margin:0}}</style></head><body><button onclick="window.print()">Print / Save PDF</button><pre>${escape(exportCueSheetMarkdown(audit))}</pre></body></html>`;
}
