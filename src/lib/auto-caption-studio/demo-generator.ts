"use client";

import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import { avcCodecCandidates } from "@/lib/video-editor/webcodecs-export";
import {
  DEMO_CAPTION_WORDS,
  DEMO_DURATION_SEC,
  type CaptionWord,
} from "@/lib/auto-caption-studio";

const DEMO_WIDTH = 540;
const DEMO_HEIGHT = 960;
const DEMO_FPS = 24;
const SAMPLE_RATE = 48_000;

function renderDemoFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
  words: CaptionWord[],
): void {
  // Deep editorial vertical studio background
  const bg = ctx.createLinearGradient(0, 0, width, height);
  const shift = Math.sin(timeSec * 0.55) * 0.08;
  bg.addColorStop(0, "#151210");
  bg.addColorStop(Math.min(0.7, Math.max(0.3, 0.45 + shift)), "#261A16");
  bg.addColorStop(1, "#0E0C0B");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle moving ambient studio key light
  const lightX = width * (0.5 + Math.sin(timeSec * 0.7) * 0.22);
  const lightY = height * (0.28 + Math.cos(timeSec * 0.5) * 0.06);
  const glow = ctx.createRadialGradient(
    lightX,
    lightY,
    20,
    lightX,
    lightY,
    width * 0.85,
  );
  glow.addColorStop(0, "rgba(223, 132, 87, 0.28)");
  glow.addColorStop(0.55, "rgba(169, 186, 138, 0.08)");
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Fine dot grid texture
  ctx.fillStyle = "rgba(255, 244, 232, 0.055)";
  for (let gx = 28; gx < width; gx += 36) {
    for (let gy = 28; gy < height; gy += 36) {
      ctx.fillRect(gx, gy, 1.5, 1.5);
    }
  }

  // Active speech energy derived from timed demo words
  const activeWord = words.find((w) => timeSec >= w.start && timeSec <= w.end);
  const wordEnergy = activeWord
    ? activeWord.emphasis === "alert"
      ? 1
      : activeWord.emphasis === "accent"
        ? 0.82
        : 0.62
    : 0.14;

  // Stylized creator microphone / audio orb visual in upper half (leaves lower caption zone clean!)
  const orbX = width / 2;
  const orbY = height * 0.36;
  const baseR = width * 0.17;
  const pulseR = baseR * (1 + wordEnergy * 0.14 * Math.abs(Math.sin(timeSec * 14)));

  // Outer pulse ring
  ctx.save();
  ctx.beginPath();
  ctx.arc(orbX, orbY, pulseR + 24, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(223, 132, 87, ${0.14 + wordEnergy * 0.26})`;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Inner studio disc
  const discGrad = ctx.createRadialGradient(
    orbX - baseR * 0.25,
    orbY - baseR * 0.25,
    8,
    orbX,
    orbY,
    pulseR,
  );
  discGrad.addColorStop(0, "#E8956B");
  discGrad.addColorStop(0.65, "#C9683B");
  discGrad.addColorStop(1, "#3B1E14");
  ctx.beginPath();
  ctx.arc(orbX, orbY, pulseR, 0, Math.PI * 2);
  ctx.fillStyle = discGrad;
  ctx.fill();

  // Waveform bars inside orb
  const barCount = 13;
  const barW = 5;
  const barGap = 6;
  const totalBarsW = barCount * barW + (barCount - 1) * barGap;
  const startX = orbX - totalBarsW / 2;
  ctx.fillStyle = "#F4EFEA";
  for (let i = 0; i < barCount; i += 1) {
    const centerDist = Math.abs(i - (barCount - 1) / 2) / ((barCount - 1) / 2);
    const wave =
      Math.abs(Math.sin(timeSec * 10.5 + i * 0.65)) * wordEnergy + 0.12;
    const barH = Math.max(8, (1 - centerDist * 0.52) * baseR * 1.05 * wave);
    const bx = startX + i * (barW + barGap);
    const by = orbY - barH / 2;
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(bx, by, barW, barH, 3);
    } else {
      ctx.rect(bx, by, barW, barH);
    }
    ctx.fill();
  }
  ctx.restore();

  // Clean top studio badge
  ctx.save();
  ctx.font = '600 13px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = "rgba(244, 239, 234, 0.72)";
  ctx.textAlign = "center";
  ctx.fillText("CREATORBENCH · AUTO-CAPTION DEMO (9:16)", width / 2, height * 0.145);
  ctx.restore();
}

async function synthesizeDemoAudioBuffer(
  durationSec: number,
  words: CaptionWord[],
): Promise<AudioBuffer> {
  const frameCount = Math.ceil(durationSec * SAMPLE_RATE);
  const offline = new OfflineAudioContext(2, frameCount, SAMPLE_RATE);

  const master = offline.createGain();
  master.gain.setValueAtTime(0.65, 0);
  master.gain.setValueAtTime(0.65, Math.max(0, durationSec - 0.15));
  master.gain.linearRampToValueAtTime(0, durationSec);
  master.connect(offline.destination);

  // Subtle warm chord pad
  const padFreqs = [220, 277.18, 329.63];
  for (const freq of padFreqs) {
    const osc = offline.createOscillator();
    const g = offline.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, 0);
    g.gain.setValueAtTime(0.035, 0);
    osc.connect(g).connect(master);
    osc.start(0);
    osc.stop(durationSec);
  }

  // Rhythmic speech-cadence vocal synth tones aligned to every demo word
  const scaleNotes = [329.63, 369.99, 440, 493.88, 554.37, 440, 392];
  words.forEach((word, index) => {
    const start = Math.max(0, word.start);
    const dur = Math.max(0.08, word.end - word.start);
    if (start >= durationSec) return;

    const osc = offline.createOscillator();
    const gain = offline.createGain();
    osc.type = word.emphasis === "alert" ? "sawtooth" : "sine";
    const baseFreq = scaleNotes[index % scaleNotes.length];
    osc.frequency.setValueAtTime(
      word.emphasis === "alert" ? baseFreq * 1.12 : baseFreq,
      start,
    );

    const peak =
      word.emphasis === "alert" ? 0.11 : word.emphasis === "accent" ? 0.095 : 0.065;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, Math.min(durationSec, start + dur));

    const filter = offline.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1400;

    osc.connect(filter).connect(gain).connect(master);
    osc.start(start);
    osc.stop(Math.min(durationSec, start + dur + 0.01));
  });

  return offline.startRendering();
}

async function generateDemoMp4WithWebCodecs(
  words: CaptionWord[],
): Promise<File | null> {
  if (
    typeof VideoEncoder === "undefined" ||
    typeof VideoFrame === "undefined"
  ) {
    return null;
  }

  let videoConfig: VideoEncoderConfig | null = null;
  for (const codec of avcCodecCandidates(DEMO_WIDTH, DEMO_HEIGHT, DEMO_FPS)) {
    const candidate: VideoEncoderConfig = {
      codec,
      width: DEMO_WIDTH,
      height: DEMO_HEIGHT,
      bitrate: 2_800_000,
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
      // Try next AVC candidate
    }
  }
  if (!videoConfig) return null;

  let audioBuffer: AudioBuffer | null = null;
  let audioConfig: AudioEncoderConfig | null = null;
  if (
    typeof AudioEncoder !== "undefined" &&
    typeof AudioData !== "undefined" &&
    typeof OfflineAudioContext !== "undefined"
  ) {
    try {
      const candidate: AudioEncoderConfig = {
        codec: "mp4a.40.2",
        sampleRate: SAMPLE_RATE,
        numberOfChannels: 2,
        bitrate: 128_000,
      };
      const support = await AudioEncoder.isConfigSupported(candidate);
      if (support.supported) {
        audioConfig = support.config ?? candidate;
        audioBuffer = await synthesizeDemoAudioBuffer(DEMO_DURATION_SEC, words);
      }
    } catch {
      audioConfig = null;
      audioBuffer = null;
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
      const t = i / DEMO_FPS;
      renderDemoFrame(ctx, DEMO_WIDTH, DEMO_HEIGHT, t, words);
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

    return new File([buffer], "auto-caption-demo.mp4", { type: "video/mp4" });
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

async function generateDemoWebmFallback(words: CaptionWord[]): Promise<File> {
  if (typeof MediaRecorder === "undefined") {
    throw new Error("This browser cannot generate a local demo video.");
  }

  const canvas = document.createElement("canvas");
  canvas.width = DEMO_WIDTH;
  canvas.height = DEMO_HEIGHT;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Canvas 2D context is unavailable.");

  const stream = canvas.captureStream(DEMO_FPS);
  const tracks: MediaStreamTrack[] = [...stream.getVideoTracks()];

  let audioCtx: AudioContext | null = null;
  try {
    const buffer = await synthesizeDemoAudioBuffer(DEMO_DURATION_SEC, words);
    audioCtx = new AudioContext();
    if (audioCtx.state === "suspended") await audioCtx.resume();
    const dest = audioCtx.createMediaStreamDestination();
    const src = audioCtx.createBufferSource();
    src.buffer = buffer;
    src.connect(dest);
    src.start(0);
    tracks.push(...dest.stream.getAudioTracks());
  } catch {
    // Video-only demo fallback
  }

  const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
    ? "video/webm;codecs=vp9,opus"
    : MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
      ? "video/webm;codecs=vp8,opus"
      : "video/webm";

  const recorder = new MediaRecorder(new MediaStream(tracks), {
    mimeType: mime,
    videoBitsPerSecond: 2_500_000,
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  return new Promise<File>((resolve, reject) => {
    const startPerf = performance.now();
    let rafId = 0;

    recorder.onerror = () => {
      cancelAnimationFrame(rafId);
      stream.getTracks().forEach((t) => t.stop());
      audioCtx?.close().catch(() => undefined);
      reject(new Error("Could not record built-in demo video."));
    };

    recorder.onstop = () => {
      cancelAnimationFrame(rafId);
      stream.getTracks().forEach((t) => t.stop());
      audioCtx?.close().catch(() => undefined);
      const blob = new Blob(chunks, { type: "video/webm" });
      resolve(new File([blob], "auto-caption-demo.webm", { type: "video/webm" }));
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
 * Generates a real playable vertical 9:16 studio demo clip with synced audio
 * alongside pre-timed word captions so creators can immediately test styles,
 * word edits, and burned-in MP4/WebM export without uploading a file.
 */
export async function generateBuiltInDemoClip(): Promise<{
  file: File;
  words: CaptionWord[];
  durationSec: number;
}> {
  const words = DEMO_CAPTION_WORDS.map((w) => ({ ...w }));
  const mp4 = await generateDemoMp4WithWebCodecs(words);
  const file = mp4 ?? (await generateDemoWebmFallback(words));
  return {
    file,
    words,
    durationSec: DEMO_DURATION_SEC,
  };
}
