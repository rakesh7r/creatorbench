import { encodeAudioBufferToWav } from "@/lib/audio-master";
import type { BuiltinMusicId, ClipSegment, MusicTrackConfig } from "@/types/video-editor";

export { encodeAudioBufferToWav };

const sampleRate = 48_000;

const arrangements = {
  "lofi-chill": {
    bpm: 84,
    chords: [[45, 60, 64, 67, 71], [43, 59, 62, 65, 69], [41, 57, 60, 64, 67], [43, 59, 62, 64, 69]],
  },
  "ambient-pulse": {
    bpm: 72,
    chords: [[48, 55, 60, 64, 67], [45, 52, 57, 60, 64], [41, 53, 57, 60, 67], [43, 55, 59, 62, 69]],
  },
  "upbeat-tech": {
    bpm: 116,
    chords: [[45, 57, 60, 64, 67], [48, 55, 60, 64, 67], [43, 55, 59, 62, 67], [41, 53, 57, 60, 64]],
  },
} as const;

export async function generateBuiltinMusicBuffer(
  id: Exclude<BuiltinMusicId, "none">,
  durationSec?: number,
): Promise<AudioBuffer> {
  const { bpm, chords } = arrangements[id];
  const beat = 60 / bpm;
  const bar = beat * 4;
  const length = Math.round((durationSec ?? bar * chords.length) * sampleRate);
  if (!Number.isSafeInteger(length) || length < 1) {
    throw new RangeError("Music duration must be positive and finite.");
  }

  const context = new OfflineAudioContext(2, length, sampleRate);
  const end = length / sampleRate;
  const master = context.createGain();
  master.gain.setValueAtTime(1, Math.max(0, end - 0.012));
  master.gain.linearRampToValueAtTime(0, end);
  master.connect(context.destination);

  const rhodes = context.createPeriodicWave(
    new Float32Array(5),
    new Float32Array([0, 1, 0.28, 0.06, 0.09]),
  );

  function note(
    pitch: number,
    start: number,
    duration: number,
    level: number,
    attack: number,
    tone: "sine" | "triangle" | "rhodes",
    pan: number,
    dropOctave = false,
  ) {
    if (start >= end) return;

    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    const panner = context.createStereoPanner();
    const frequency = 440 * 2 ** ((pitch - 69) / 12);
    if (tone === "rhodes") oscillator.setPeriodicWave(rhodes);
    else oscillator.type = tone;

    oscillator.frequency.setValueAtTime(frequency, start);
    if (dropOctave) oscillator.frequency.exponentialRampToValueAtTime(frequency / 2, start + 0.075);

    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(level, start + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration - 0.004);
    envelope.gain.linearRampToValueAtTime(0, start + duration);
    panner.pan.value = pan;
    oscillator.connect(envelope).connect(panner).connect(master);
    oscillator.start(start);
    oscillator.stop(start + duration);
  }

  for (let index = 0; index * bar < end; index++) {
    const start = index * bar;
    const [root, ...chord] = chords[index % chords.length];

    if (id === "lofi-chill") {
      chord.forEach((pitch, voice) => {
        const pan = (voice - 1.5) * 0.23;
        note(pitch, start + voice * 0.012, beat * 2.65, 0.09, 0.025, "rhodes", pan);
        note(pitch, start + beat * 2.55 + voice * 0.009, beat * 1.4, 0.052, 0.025, "rhodes", -pan);
      });
      for (const step of [0, 2.55]) {
        note(root - 12, start + step * beat, beat * 0.95, 0.14, 0.024, "sine", 0);
        note(39, start + step * beat, 0.17, 0.085, 0.008, "sine", 0, true);
      }
    } else if (id === "ambient-pulse") {
      note(root - 12, start, bar, 0.09, beat * 0.55, "sine", 0);
      chord.forEach((pitch, voice) => {
        note(pitch, start, bar, 0.057, beat * 0.8, "triangle", (voice - 1.5) * 0.27);
      });
      for (let step = 0; step < 8; step++) {
        const pitch = chord[[0, 2, 1, 3][step % 4]] + 12;
        note(pitch, start + step * beat / 2, beat * 0.49, 0.042, 0.032, "sine", step % 2 ? 0.48 : -0.48);
      }
    } else {
      for (const [index, step] of [0, 1.5, 2, 2.75, 3.5].entries()) {
        note(chord[index % chord.length] + 12, start + step * beat, beat * 0.39, 0.14, 0.009, "triangle", index % 2 ? 0.3 : -0.3);
      }
      for (const step of [0, 1, 2, 3]) {
        note(40, start + step * beat, 0.16, step % 2 ? 0.085 : 0.14, 0.007, "sine", 0, true);
        note(root - 12, start + (step + 0.5) * beat, beat * 0.44, 0.14, 0.013, "triangle", 0);
      }
    }
  }

  return context.startRendering();
}

export async function loadMusicBuffer(music: MusicTrackConfig): Promise<AudioBuffer | null> {
  if (music.sourceKind === "builtin") {
    return music.builtinId === "none" ? null : generateBuiltinMusicBuffer(music.builtinId);
  }

  const file = music.audioBlob;
  if (!file) return null;
  const decoded = await new OfflineAudioContext(2, 1, sampleRate).decodeAudioData(await file.arrayBuffer());
  if (decoded.numberOfChannels <= 2) return decoded;

  const stereo = new OfflineAudioContext(2, decoded.length, sampleRate);
  const source = stereo.createBufferSource();
  source.buffer = decoded;
  source.connect(stereo.destination);
  source.start();
  return stereo.startRendering();
}

export async function mixProjectAudioToWav({
  screenBlob,
  segments,
  music,
}: {
  screenBlob: Blob;
  segments: ClipSegment[];
  music: MusicTrackConfig;
}): Promise<Blob> {
  const clips = segments.filter(({ sourceStart, sourceEnd, speed }) =>
    Number.isFinite(sourceStart) && Number.isFinite(sourceEnd) &&
    Number.isFinite(speed) && sourceStart >= 0 && sourceEnd > sourceStart && speed > 0,
  );
  const duration = clips.reduce((total, clip) => total + (clip.sourceEnd - clip.sourceStart) / clip.speed, 0);
  const context = new OfflineAudioContext(2, Math.max(1, Math.round(duration * sampleRate)), sampleRate);
  const startFrame = Math.max(0, Math.round(music.offsetSec * sampleRate));

  const [recorded, backing] = await Promise.all([
    clips.some((clip) => !clip.muted && clip.volume > 0)
      ? screenBlob.arrayBuffer().then((bytes) => context.decodeAudioData(bytes)).catch((error: unknown) => {
        // Video-only containers fail Web Audio decoding with EncodingError.
        if (error instanceof DOMException && error.name === "EncodingError") return null;
        throw error;
      })
      : null,
    music.enabled && music.volume > 0 && startFrame < context.length ? loadMusicBuffer(music) : null,
  ]);

  let start = 0;
  for (const clip of clips) {
    const sourceDuration = clip.sourceEnd - clip.sourceStart;
    if (recorded && !clip.muted && clip.volume > 0 && clip.sourceStart < recorded.duration) {
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = recorded;
      source.playbackRate.value = clip.speed;
      gain.gain.value = clip.volume;
      source.connect(gain).connect(context.destination);
      source.start(start, clip.sourceStart, sourceDuration);
    }
    start += sourceDuration / clip.speed;
  }

  const mix = await context.startRendering();
  if (!backing) return encodeAudioBufferToWav(mix);

  const endFrame = music.loop ? mix.length : Math.min(mix.length, startFrame + backing.length);
  const [left, right] = [mix.getChannelData(0), mix.getChannelData(1)];
  const musicLeft = backing.getChannelData(0);
  const musicRight = backing.numberOfChannels > 1 ? backing.getChannelData(1) : musicLeft;
  const fadeIn = Math.max(0, music.fadeInSec * sampleRate);
  const fadeOut = Math.max(0, music.fadeOutSec * sampleRate);
  const window = Math.round(0.02 * sampleRate);
  const attack = 1 - Math.exp(-1 / (0.028 * sampleRate));
  const release = 1 - Math.exp(-1 / (0.28 * sampleRate));
  let duckGain = 1;

  // Start measuring speech before the music enters so it can start ducked.
  for (let from = Math.max(0, startFrame - 4 * window); from < endFrame; from += window) {
    const to = Math.min(from + window, endFrame);
    let power = 0;
    for (let frame = from; frame < to; frame++) {
      power += left[frame] ** 2 + right[frame] ** 2;
    }
    const rms = Math.sqrt(power / (2 * (to - from)));
    const activity = Math.max(0, Math.min(1, (rms - 0.012) / 0.05));
    const target = 1 - music.ducking * activity;
    const smoothing = target < duckGain ? attack : release;

    for (let frame = from; frame < to; frame++) {
      duckGain += (target - duckGain) * smoothing;
      const elapsed = frame - startFrame;
      if (elapsed < 0) continue;

      const fade = Math.min(
        1,
        fadeIn ? elapsed / fadeIn : 1,
        fadeOut ? (endFrame - 1 - frame) / fadeOut : 1,
      );
      const level = music.volume * duckGain * fade;
      const index = elapsed % backing.length;
      left[frame] += musicLeft[index] * level;
      right[frame] += musicRight[index] * level;
    }
  }

  let peak = 1;
  for (let frame = 0; frame < mix.length; frame++) {
    peak = Math.max(peak, Math.abs(left[frame]), Math.abs(right[frame]));
  }
  if (peak > 1) {
    for (let frame = 0; frame < mix.length; frame++) {
      left[frame] /= peak;
      right[frame] /= peak;
    }
  }

  return encodeAudioBufferToWav(mix);
}
