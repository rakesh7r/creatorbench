export interface ScriptToken {
  type: "text" | "cue";
  value: string;
}

export interface ScriptStats {
  words: number;
  cues: number;
  durationSeconds: number;
  formattedDuration: string;
}

export const DEFAULT_PROMPTER_SCRIPT = `[SMILE · LOOK AT LENS]
Most creators think they need a $30/month subscription just to read a script smoothly on camera.

[PAUSE]

Here is a faster setup: open one browser tab, set your pace to 145 words per minute, and keep the eye-line bar right below your webcam lens.

[B-ROLL: SHOW DESK SETUP]

Notice how your eyes barely move when the text column stays narrow and centered? That single adjustment makes every talking-head take feel natural and confident.

[PAUSE]

Hit Space to pause anytime, tap Up or Down arrows to nudge your pace, or flip Mirror Mode if you are filming through beam-splitter glass.

[CTA · WRAP UP]
Try pasting your next YouTube intro or Reels hook below and record your cleanest take in one shot.`;

export function parseScriptParagraphs(script: string): ScriptToken[][] {
  return script.split("\n").map((line) => {
    const tokens: ScriptToken[] = [];
    const regex = /(\[[^\]]+\])/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(line)) !== null) {
      if (match.index > lastIndex) {
        tokens.push({
          type: "text",
          value: line.slice(lastIndex, match.index),
        });
      }
      tokens.push({ type: "cue", value: match[0] });
      lastIndex = regex.lastIndex;
    }

    if (lastIndex < line.length) {
      tokens.push({ type: "text", value: line.slice(lastIndex) });
    }

    return tokens;
  });
}

export function estimateScriptStats(script: string, wpm: number): ScriptStats {
  const cues = (script.match(/\[[^\]]+\]/g) ?? []).length;
  const spokenText = script.replace(/\[[^\]]+\]/g, " ").trim();
  const words = spokenText ? spokenText.split(/\s+/).filter(Boolean).length : 0;
  const safeWpm = Math.max(60, wpm);
  const pauseBufferSec = cues * 1.2;
  const durationSeconds = Math.round((words / safeWpm) * 60 + pauseBufferSec);

  return {
    words,
    cues,
    durationSeconds,
    formattedDuration: formatClock(durationSeconds),
  };
}

export function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

/**
 * Converts target WPM + font size into a smooth pixel/sec scroll rate.
 */
export function computeScrollPixelsPerSecond(
  wpm: number,
  fontSizePx: number
): number {
  const wordsPerLine = 8.5;
  const lineHeightPx = fontSizePx * 1.48;
  const linesPerSecond = wpm / 60 / wordsPerLine;
  return Math.max(12, linesPerSecond * lineHeightPx);
}
