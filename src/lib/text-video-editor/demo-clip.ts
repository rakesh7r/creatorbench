"use client";

import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import { avcCodecCandidates } from "@/lib/video-editor/webcodecs-export";
import {
  computePeaks,
  DEMO_DURATION_SEC,
  DEMO_WORDS,
  detectFillerFlags,
  formatClock,
  normalizeWord,
  type TimedWord,
} from "@/lib/text-video-editor";

const DEMO_WIDTH = 960;
const DEMO_HEIGHT = 540;
const DEMO_FPS = 24;
const SAMPLE_RATE = 48_000;

interface DemoWordMeta extends TimedWord {
  isFiller: boolean;
}

function annotateDemoWords(words: readonly TimedWord[]): DemoWordMeta[] {
  const flags = detectFillerFlags(words.map((w) => normalizeWord(w.text)));
  return words.map((word, index) => ({
    ...word,
    isFiller: flags[index],
  }));
}

function renderDemoFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
  words: readonly DemoWordMeta[],
): void {
  // Warm dark editorial studio backdrop
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#14110f");
  bg.addColorStop(0.55, "#1f1916");
  bg.addColorStop(1, "#0f0d0c");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const activeIndex = words.findIndex((w) => timeSec >= w.start && timeSec <= w.end);
  const active = activeIndex >= 0 ? words[activeIndex] : null;
  const isFiller = active?.isFiller ?? false;
  const isDeadAir = active === null;

  // Ambient key light shifts hue when speaking vs filler vs dead air
  const glowX = width * (0.5 + Math.sin(timeSec * 0.45) * 0.14);
  const glowY = height * 0.38;
  const glow = ctx.createRadialGradient(glowX, glowY, 16, glowX, glowY, width * 0.55);
  if (isFiller) {
    glow.addColorStop(0, "rgba(245, 158, 11, 0.28)");
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  } else if (isDeadAir) {
    glow.addColorStop(0, "rgba(158, 149, 140, 0.08)");
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  } else {
    glow.addColorStop(0, "rgba(223, 132, 87, 0.26)");
    glow.addColorStop(0.6, "rgba(169, 186, 138, 0.08)");
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  }
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Subtle dot grid
  ctx.fillStyle = "rgba(255, 244, 232, 0.045)";
  for (let x = 24; x < width; x += 32) {
    for (let y = 24; y < height; y += 32) {
      ctx.fillRect(x, y, 1.5, 1.5);
    }
  }

  // Top studio bar (source timecode + status badge)
  ctx.save();
  ctx.font = '600 13px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = "rgba(244, 239, 234, 0.68)";
  ctx.textAlign = "left";
  ctx.fillText("CREATORBENCH STUDIO · DEMO TALKING-HEAD", 36, 44);

  const badgeText = isFiller
    ? "FILLER WORD"
    : isDeadAir
      ? "DEAD AIR PAUSE"
      : "SPEAKING";
  const badgeColor = isFiller
    ? "#f59e0b"
    : isDeadAir
      ? "#78716c"
      : "#a9ba8a";
  ctx.textAlign = "right";
  ctx.fillStyle = badgeColor;
  ctx.fillText(`● ${badgeText}   ${formatClock(timeSec)}`, width - 36, 44);
  ctx.restore();

  // Center studio voice monitor / waveform visualizer
  const cx = width / 2;
  const cy = height * 0.43;
  const energy = isDeadAir ? 0.05 : isFiller ? 0.55 : 0.92;
  const barCount = 29;
  const barW = 7;
  const barGap = 7;
  const totalW = barCount * barW + (barCount - 1) * barGap;
  const startX = cx - totalW / 2;

  ctx.save();
  for (let i = 0; i < barCount; i += 1) {
    const dist = Math.abs(i - (barCount - 1) / 2) / ((barCount - 1) / 2);
    const wave = isDeadAir
      ? 0.06
      : 0.22 + 0.78 * Math.abs(Math.sin(timeSec * (isFiller ? 6.5 : 13.5) + i * 0.52));
    const h = Math.max(6, (1 - dist * 0.62) * 140 * energy * wave);
    const x = startX + i * (barW + barGap);
    const y = cy - h / 2;
    ctx.fillStyle = isFiller
      ? "rgba(245, 158, 11, 0.88)"
      : isDeadAir
        ? "rgba(158, 149, 140, 0.28)"
        : "rgba(223, 132, 87, 0.92)";
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(x, y, barW, h, 4);
    } else {
      ctx.rect(x, y, barW, h);
    }
    ctx.fill();
  }
  ctx.restore();

  // Live spoken word readout so cuts are unmistakable in playback & FFmpeg export
  ctx.save();
  ctx.textAlign = "center";
  if (active) {
    ctx.font = '700 44px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillStyle = isFiller ? "#fbbf24" : "#f4efea";
    ctx.fillText(active.text, cx, height * 0.76);

    const prevText = activeIndex > 0 ? words[activeIndex - 1].text : "";
    const nextText = activeIndex < words.length - 1 ? words[activeIndex + 1].text : "";
    ctx.font = '500 18px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillStyle = "rgba(158, 149, 140, 0.75)";
    ctx.fillText(`${prevText}   ·   ${nextText}`, cx, height * 0.84);
  } else {
    ctx.font = '600 22px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = "rgba(158, 149, 140, 0.55)";
    ctx.fillText("[ ⏸ silence ]", cx, height * 0.76);
  }
  ctx.restore();

  // Bottom progress rail
  const railX = 36;
  const railW = width - 72;
  const railY = height - 28;
  ctx.fillStyle = "rgba(255, 244, 232, 0.12)";
  ctx.fillRect(railX, railY, railW, 4);
  ctx.fillStyle = isFiller ? "#f59e0b" : "#df8457";
  ctx.fillRect(railX, railY, railW * Math.min(1, timeSec / DEMO_DURATION_SEC), 4);
}

async function synthesizeDemoAudio(
  durationSec: number,
  words: readonly DemoWordMeta[],
): Promise<AudioBuffer> {
  const frameCount = Math.ceil(durationSec * SAMPLE_RATE);
  const offline = new OfflineAudioContext(2, frameCount, SAMPLE_RATE);

  const master = offline.createGain();
  master.gain.setValueAtTime(0.75, 0);
  master.gain.setValueAtTime(0.75, Math.max(0, durationSec - 0.1));
  master.gain.linearRampToValueAtTime(0, durationSec);
  master.connect(offline.destination);

  // Distinct vocal-cadence synth per word; dead-air pauses stay silent so
  // silence detection & cutting are genuinely audible and visible.
  const notes = [246.94, 277.18, 293.66, 329.63, 369.99, 329.63, 293.66];
  words.forEach((word, index) => {
    const start = Math.max(0, word.start);
    const dur = Math.max(0.06, word.end - word.start);
    if (start >= durationSec) return;
    const stop = Math.min(durationSec, start + dur);

    const osc = offline.createOscillator();
    const harmonic = offline.createOscillator();
    const filter = offline.createBiquadFilter();
    const gain = offline.createGain();

    if (word.isFiller) {
      // Lower monotonous drone for "um" / "uh" / fillers
      osc.type = "sawtooth";
      harmonic.type = "triangle";
      osc.frequency.setValueAtTime(148, start);
      harmonic.frequency.setValueAtTime(296, start);
      filter.type = "bandpass";
      filter.frequency.value = 540;
      filter.Q.value = 2.4;
    } else {
      const f = notes[index % notes.length];
      osc.type = "triangle";
      harmonic.type = "sine";
      osc.frequency.setValueAtTime(f, start);
      osc.frequency.linearRampToValueAtTime(f * 1.03, stop);
      harmonic.frequency.setValueAtTime(f * 2, start);
      filter.type = "lowpass";
      filter.frequency.value = 1500;
    }

    const peak = word.isFiller ? 0.16 : 0.2;
    const attack = Math.min(0.025, dur * 0.25);
    const release = Math.min(0.035, dur * 0.3);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peak, start + attack);
    gain.gain.setValueAtTime(peak * 0.85, Math.max(start + attack, stop - release));
    gain.gain.exponentialRampToValueAtTime(0.0001, stop);

    const harmGain = offline.createGain();
    harmGain.gain.value = 0.35;

    osc.connect(filter);
    harmonic.connect(harmGain).connect(filter);
    filter.connect(gain).connect(master);

    osc.start(start);
    harmonic.start(start);
    osc.stop(stop + 0.01);
    harmonic.stop(stop + 0.01);
  });

  return offline.startRendering();
}

async function encodeDemoMp4(
  words: readonly DemoWordMeta[],
  audioBuffer: AudioBuffer | null,
): Promise<File | null> {
  if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") {
    return null;
  }

  let videoConfig: VideoEncoderConfig | null = null;
  for (const codec of avcCodecCandidates(DEMO_WIDTH, DEMO_HEIGHT, DEMO_FPS)) {
    const candidate: VideoEncoderConfig = {
      codec,
      width: DEMO_WIDTH,
      height: DEMO_HEIGHT,
      bitrate: 2_400_000,
      framerate: DEMO_FPS,
      avc: { format: "avc" },
    };
    try {
      const support = await VideoEncoder.isConfigSupported(candidate);
      if (support.supported) {
        videoConfig = support.config ?? candidate;
        break;
      }
    } catch {
      // Try next codec candidate
    }
  }
  if (!videoConfig) return null;

  let audioConfig: AudioEncoderConfig | null = null;
  if (
    audioBuffer &&
    typeof AudioEncoder !== "undefined" &&
    typeof AudioData !== "undefined"
  ) {
    try {
      const candidate: AudioEncoderConfig = {
        codec: "mp4a.40.2",
        sampleRate: SAMPLE_RATE,
        numberOfChannels: 2,
        bitrate: 128_000,
      };
      const support = await AudioEncoder.isConfigSupported(candidate);
      if (support.supported) audioConfig = support.config ?? candidate;
    } catch {
      audioConfig = null;
    }
  }

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: {
      codec: "avc",
      width: DEMO_WIDTH,
      height: DEMO_HEIGHT,
      frameRate: DEMO_FPS,
    },
    audio:
      audioBuffer && audioConfig
        ? {
            codec: "aac",
            numberOfChannels: 2,
            sampleRate: SAMPLE_RATE,
          }
        : undefined,
    fastStart: "in-memory",
    firstTimestampBehavior: "offset",
  });

  let encodeError: Error | null = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });
  videoEncoder.configure(videoConfig);

  let audioEncoder: AudioEncoder | null = null;
  try {
    if (audioBuffer && audioConfig) {
      audioEncoder = new AudioEncoder({
        output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
        error: (err) => {
          encodeError = err instanceof Error ? err : new Error(String(err));
        },
      });
      audioEncoder.configure(audioConfig);

      const chunkFrames = 4096;
      const left = audioBuffer.getChannelData(0);
      const right = audioBuffer.getChannelData(1);
      for (let start = 0; start < audioBuffer.length; start += chunkFrames) {
        if (encodeError) throw encodeError;
        const frames = Math.min(chunkFrames, audioBuffer.length - start);
        const planar = new Float32Array(frames * 2);
        planar.set(left.subarray(start, start + frames), 0);
        planar.set(right.subarray(start, start + frames), frames);
        const data = new AudioData({
          format: "f32-planar",
          sampleRate: SAMPLE_RATE,
          numberOfFrames: frames,
          numberOfChannels: 2,
          timestamp: Math.round((start / SAMPLE_RATE) * 1_000_000),
          data: planar,
        });
        audioEncoder.encode(data);
        data.close();
      }
      await audioEncoder.flush();
      audioEncoder.close();
      audioEncoder = null;
    }

    const canvas = document.createElement("canvas");
    canvas.width = DEMO_WIDTH;
    canvas.height = DEMO_HEIGHT;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return null;

    const totalFrames = Math.round(DEMO_DURATION_SEC * DEMO_FPS);
    const frameDurUs = Math.round(1_000_000 / DEMO_FPS);
    for (let i = 0; i < totalFrames; i += 1) {
      if (encodeError) throw encodeError;
      renderDemoFrame(ctx, DEMO_WIDTH, DEMO_HEIGHT, i / DEMO_FPS, words);
      const frame = new VideoFrame(canvas, {
        timestamp: Math.round((i * 1_000_000) / DEMO_FPS),
        duration: frameDurUs,
      });
      videoEncoder.encode(frame, { keyFrame: i % (DEMO_FPS * 2) === 0 });
      frame.close();
      if (videoEncoder.encodeQueueSize > 8) {
        await videoEncoder.flush();
      }
    }

    await videoEncoder.flush();
    if (encodeError) throw encodeError;
    muxer.finalize();
    const { buffer } = muxer.target;
    if (buffer.byteLength === 0) return null;

    return new File([buffer], "talking-head-demo.mp4", { type: "video/mp4" });
  } catch {
    return null;
  } finally {
    try {
      if (videoEncoder.state !== "closed") videoEncoder.close();
    } catch {
      // ignore
    }
    try {
      if (audioEncoder && audioEncoder.state !== "closed") audioEncoder.close();
    } catch {
      // ignore
    }
  }
}

async function encodeDemoWebmFallback(
  words: readonly DemoWordMeta[],
  audioBuffer: AudioBuffer | null,
): Promise<File> {
  if (typeof MediaRecorder === "undefined") {
    throw new Error("This browser cannot synthesize a local demo video.");
  }

  const canvas = document.createElement("canvas");
  canvas.width = DEMO_WIDTH;
  canvas.height = DEMO_HEIGHT;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Canvas 2D context is unavailable.");

  const stream = canvas.captureStream(DEMO_FPS);
  const tracks: MediaStreamTrack[] = [...stream.getVideoTracks()];

  let audioCtx: AudioContext | null = null;
  if (audioBuffer) {
    try {
      audioCtx = new AudioContext();
      if (audioCtx.state === "suspended") await audioCtx.resume();
      const dest = audioCtx.createMediaStreamDestination();
      const src = audioCtx.createBufferSource();
      src.buffer = audioBuffer;
      src.connect(dest);
      src.start(0);
      tracks.push(...dest.stream.getAudioTracks());
    } catch {
      // Video-only fallback
    }
  }

  const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
    ? "video/webm;codecs=vp9,opus"
    : MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
      ? "video/webm;codecs=vp8,opus"
      : "video/webm";

  const recorder = new MediaRecorder(new MediaStream(tracks), {
    mimeType: mime,
    videoBitsPerSecond: 2_200_000,
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };

  return new Promise<File>((resolve, reject) => {
    const startPerf = performance.now();
    let rafId = 0;

    recorder.onerror = () => {
      cancelAnimationFrame(rafId);
      stream.getTracks().forEach((t) => t.stop());
      audioCtx?.close().catch(() => undefined);
      reject(new Error("Could not synthesize local demo video."));
    };

    recorder.onstop = () => {
      cancelAnimationFrame(rafId);
      stream.getTracks().forEach((t) => t.stop());
      audioCtx?.close().catch(() => undefined);
      const blob = new Blob(chunks, { type: "video/webm" });
      resolve(new File([blob], "talking-head-demo.webm", { type: "video/webm" }));
    };

    const tick = (now: number) => {
      const elapsed = (now - startPerf) / 1000;
      renderDemoFrame(
        ctx,
        DEMO_WIDTH,
        DEMO_HEIGHT,
        Math.min(DEMO_DURATION_SEC, elapsed),
        words,
      );
      if (elapsed >= DEMO_DURATION_SEC) {
        if (recorder.state !== "inactive") recorder.stop();
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    renderDemoFrame(ctx, DEMO_WIDTH, DEMO_HEIGHT, 0, words);
    recorder.start(250);
    rafId = requestAnimationFrame(tick);
  });
}

/**
 * Generates a real playable 16:9 talking-head demo video with synced vocal
 * cadence audio, `um`/`uh`/`you know`/`basically` fillers, and dead-air pauses
 * so creators can immediately test text cutting, gapless preview, and real
 * FFmpeg.wasm stitched export.
 */
export async function generateBuiltInDemoClip(): Promise<{
  file: File;
  words: TimedWord[];
  durationSec: number;
  peaks: number[];
}> {
  const annotated = annotateDemoWords(DEMO_WORDS);
  let audioBuffer: AudioBuffer | null = null;
  if (typeof OfflineAudioContext !== "undefined") {
    try {
      audioBuffer = await synthesizeDemoAudio(DEMO_DURATION_SEC, annotated);
    } catch {
      audioBuffer = null;
    }
  }

  const peaks = audioBuffer
    ? computePeaks(audioBuffer.getChannelData(0), 180)
    : [];

  const mp4 = await encodeDemoMp4(annotated, audioBuffer);
  const file = mp4 ?? (await encodeDemoWebmFallback(annotated, audioBuffer));

  return {
    file,
    words: DEMO_WORDS.map((w) => ({ ...w })),
    durationSec: DEMO_DURATION_SEC,
    peaks,
  };
}
