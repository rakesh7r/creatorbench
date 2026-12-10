import { mixRecordingAudioStreams } from "@/lib/screen-studio";
import type { MouseTrackPoint, RecordedTakePayload, SubtitleCue } from "@/types/video-editor";

type SpeechResult = {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
};

interface Recognition {
  continuous: boolean;
  onresult: ((event: SpeechResult) => void) | null;
  onspeechstart: (() => void) | null;
  onspeechend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

function getRecognition() {
  if (typeof window === "undefined") return;
  const speech = window as Window & {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
  };
  return speech.SpeechRecognition ?? speech.webkitSpeechRecognition;
}

export function supportsLiveCaptions() {
  return Boolean(getRecognition());
}

function createCaptions(time: () => number, cues: SubtitleCue[]) {
  const SpeechRecognition = getRecognition();
  if (!SpeechRecognition) return;

  let active: Recognition | undefined;
  let stopActive: (() => void) | undefined;
  let requested = false;
  let available = true;
  let ended: Promise<void> | undefined;

  const listen = () => {
    if (!requested || !available || active) return;
    let recognition: Recognition;
    try {
      recognition = new SpeechRecognition();
    } catch {
      available = false;
      return;
    }
    let nextStart = time();
    let speechEnd: number | undefined;
    let cutoff: number | undefined;
    recognition.continuous = true;
    recognition.onspeechstart = () => {
      nextStart = time();
      speechEnd = undefined;
    };
    recognition.onspeechend = () => { speechEnd = time(); };
    recognition.onresult = ({ resultIndex, results }) => {
      const phrases: string[] = [];
      for (let index = resultIndex; index < results.length; index++) {
        const result = results[index];
        const text = result[0].transcript.trim();
        if (result.isFinal && text) phrases.push(text);
      }
      const end = Math.min(cutoff ?? time(), speechEnd ?? time());
      if (!phrases.length || end <= nextStart) return;
      const duration = (end - nextStart) / phrases.length;
      for (const text of phrases) {
        const endTime = nextStart + duration;
        cues.push({ id: `speech-${cues.length + 1}`, startTime: nextStart, endTime, text });
        nextStart = endTime;
      }
      speechEnd = undefined;
    };
    recognition.onerror = ({ error }) => {
      if (error !== "no-speech" && error !== "aborted") available = false;
    };
    ended = new Promise<void>((resolve) => {
      recognition.onend = () => {
        active = undefined;
        resolve();
        listen();
      };
    });

    try {
      recognition.start();
      active = recognition;
      stopActive = () => {
        if (cutoff !== undefined) return;
        cutoff = time();
        recognition.stop();
      };
    } catch {
      available = false;
    }
  };

  function pause() {
    requested = false;
    if (active) stopActive?.();
  }

  return {
    resume() {
      requested = true;
      listen();
    },
    pause,
    async finish() {
      pause();
      if (!active) return;
      let timeout: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([ended, new Promise<void>((resolve) => { timeout = setTimeout(resolve, 750); })]);
      } finally {
        clearTimeout(timeout);
      }
    },
    dispose() {
      requested = false;
      if (!active) return;
      active.onresult = null;
      active.abort();
      active = undefined;
    },
  };
}

function collectRecording(stream: MediaStream) {
  const mimeType = (stream.getAudioTracks().length
    ? ["video/webm;codecs=vp8,opus", "video/webm"]
    : ["video/webm;codecs=vp8", "video/webm"]
  ).find((type) => MediaRecorder.isTypeSupported(type));
  if (!mimeType) throw new Error("This browser cannot record WebM video.");

  const recorder = new MediaRecorder(stream, { mimeType });
  const chunks: Blob[] = [];
  const blob = new Promise<Blob>((resolve, reject) => {
    recorder.ondataavailable = (event) => {
      if (event.data.size) chunks.push(event.data);
    };
    recorder.onstop = () => resolve(new Blob(chunks, { type: "video/webm" }));
    recorder.onerror = () => reject(new Error("The browser could not finish the recording."));
  });

  return { recorder, blob };
}

interface RecorderOptions {
  webcam?: boolean;
  microphone?: boolean;
  systemAudio?: boolean;
  liveCaptions?: boolean;
  onShareEnded?: () => void;
}

export function createDualTrackRecorder({
  webcam = true,
  microphone = true,
  systemAudio = false,
  liveCaptions = false,
  onShareEnded,
}: RecorderOptions = {}) {
  const tracks = new Set<MediaStreamTrack>();
  const mouseTrack: MouseTrackPoint[] = [];
  const initialCues: SubtitleCue[] = [];
  const recorders: MediaRecorder[] = [];
  let state: "idle" | "preparing" | "ready" | "recording" | "paused" | "stopping" | "closed" = "idle";
  let screen: MediaStreamTrack | undefined;
  let video: MediaStream | undefined;
  let camera: MediaStream | null = null;
  let audioContext: AudioContext | null = null;
  let disposed = false;
  let segmentStart = 0;
  let elapsed = 0;
  let lastMove = -Infinity;
  const time = () => elapsed + (state === "recording" ? (performance.now() - segmentStart) / 1000 : 0);
  let captions: ReturnType<typeof createCaptions>;
  let captionFlush: Promise<void> | undefined;

  function trackPointer(event: PointerEvent) {
    if (state !== "recording") return;
    const clicked = event.type === "pointerdown";
    const timestamp = time();
    if (!clicked && timestamp - lastMove < 1 / 30) return;
    if (!clicked) lastMove = timestamp;
    mouseTrack.push({
      time: timestamp,
      x: Math.min(1, Math.max(0, event.clientX / window.innerWidth)),
      y: Math.min(1, Math.max(0, event.clientY / window.innerHeight)),
      ...(clicked && { clicked }),
    });
  }

  function release() {
    state = "closed";
    window.removeEventListener("pointermove", trackPointer, true);
    window.removeEventListener("pointerdown", trackPointer, true);
    screen?.removeEventListener("ended", shareEnded);
    captions?.dispose();
    for (const track of tracks) track.stop();
    tracks.clear();
    if (audioContext) void audioContext.close().catch(() => undefined);
    audioContext = null;
  }

  function stopRecorders() {
    for (const recorder of recorders) {
      if (recorder.state !== "inactive") recorder.stop();
    }
  }

  function stop() {
    if (state !== "recording" && state !== "paused") return;
    elapsed = time();
    state = "stopping";
    captionFlush = captions?.finish();
    stopRecorders();
  }

  function shareEnded() {
    if (state === "recording" || state === "paused") {
      stop();
    } else if (state === "ready" || state === "preparing") {
      dispose();
      onShareEnded?.();
    }
  }

  function dispose() {
    disposed = true;
    stopRecorders();
    release();
  }

  function own(stream: MediaStream) {
    for (const track of stream.getTracks()) {
      if (disposed) track.stop();
      else tracks.add(track);
    }
    if (disposed) throw new DOMException("Capture was canceled.", "AbortError");
    return stream;
  }

  function activateAudio() {
    if (audioContext?.state === "suspended") void audioContext.resume().catch(() => undefined);
  }

  async function prepare() {
    if (state !== "idle") throw new Error("This recorder has already been used.");
    state = "preparing";
    try {
      if (!navigator.mediaDevices?.getDisplayMedia || typeof MediaRecorder === "undefined") {
        throw new Error("Screen recording is unavailable in this browser.");
      }
      const screenStream = own(await navigator.mediaDevices.getDisplayMedia({ video: true, audio: systemAudio }));
      screen = screenStream.getVideoTracks()[0];
      if (!screen || screen.readyState === "ended") throw new Error("Screen sharing ended.");
      screen.addEventListener("ended", shareEnded);
      const mic = microphone ? own(await navigator.mediaDevices.getUserMedia({ audio: true, video: false })) : null;
      camera = webcam ? own(await navigator.mediaDevices.getUserMedia({ video: true, audio: false })) : null;
      const mix = mixRecordingAudioStreams(screenStream, mic);
      audioContext = mix.audioContext;
      for (const track of mix.tracks) tracks.add(track);
      video = new MediaStream([screen, ...mix.tracks]);
      state = "ready";
      return { screenStream, webcamStream: camera };
    } catch (error) {
      release();
      throw error;
    }
  }

  async function start(): Promise<RecordedTakePayload> {
    if (state !== "ready" || !video || !screen || screen.readyState === "ended") {
      throw new Error("Share a screen before recording.");
    }
    const { width = 0, height = 0 } = screen.getSettings();
    try {
      const display = collectRecording(video);
      const webcam = camera && collectRecording(camera);
      recorders.push(display.recorder);
      if (webcam) recorders.push(webcam.recorder);
      const blobs = Promise.all([display.blob, webcam?.blob ?? null]);

      segmentStart = performance.now();
      state = "recording";
      try {
        for (const recorder of recorders) recorder.start();
      } catch (error) {
        void blobs.catch(() => undefined);
        throw error;
      }

      activateAudio();
      if (liveCaptions && microphone) {
        captions = createCaptions(time, initialCues);
        captions?.resume();
      }
      window.addEventListener("pointermove", trackPointer, { capture: true, passive: true });
      window.addEventListener("pointerdown", trackPointer, { capture: true, passive: true });

      const [screenBlob, webcamBlob] = await blobs;
      stop();
      await captionFlush;
      if (disposed) throw new DOMException("Capture was canceled.", "AbortError");
      if (!screenBlob.size) throw new Error("The recording contained no video. Try recording a longer take.");

      return {
        screenBlob,
        screenUrl: URL.createObjectURL(screenBlob),
        webcamBlob: webcamBlob?.size ? webcamBlob : null,
        webcamUrl: webcamBlob?.size ? URL.createObjectURL(webcamBlob) : null,
        durationSec: elapsed,
        width,
        height,
        mouseTrack,
        initialCues,
      };
    } finally {
      stopRecorders();
      release();
    }
  }

  return {
    prepare,
    activateAudio,
    start,
    stop,
    dispose,
    pause() {
      if (state !== "recording") return;
      elapsed = time();
      state = "paused";
      for (const recorder of recorders) if (recorder.state === "recording") recorder.pause();
      captions?.pause();
    },
    resume() {
      if (state !== "paused") return;
      segmentStart = performance.now();
      state = "recording";
      for (const recorder of recorders) if (recorder.state === "paused") recorder.resume();
      captions?.resume();
    },
  };
}

export async function importVideoFileToTake(file: File): Promise<RecordedTakePayload> {
  const screenUrl = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "metadata";

  try {
    return await new Promise<RecordedTakePayload>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Reading video metadata timed out.")), 15_000);
      const fail = () => {
        clearTimeout(timeout);
        reject(new Error("This browser could not read the video. Try an MP4 or WebM with a supported codec."));
      };
      const read = () => {
        const { duration, videoWidth: width, videoHeight: height } = video;
        if (!width || !height) return fail();
        if (!Number.isFinite(duration)) return;
        if (duration <= 0) return fail();
        clearTimeout(timeout);
        resolve({
          screenBlob: file,
          screenUrl,
          webcamBlob: null,
          webcamUrl: null,
          durationSec: duration,
          width,
          height,
          mouseTrack: [],
          initialCues: [],
        });
      };
      video.onerror = fail;
      video.onloadedmetadata = () => {
        // MediaRecorder WebM files may only expose duration after seeking past the end.
        if (video.duration === Infinity) {
          video.ondurationchange = read;
          video.onseeked = read;
          video.currentTime = 1e10;
        } else {
          read();
        }
      };
      video.src = screenUrl;
    });
  } catch (error) {
    URL.revokeObjectURL(screenUrl);
    throw error;
  } finally {
    video.onloadedmetadata = video.ondurationchange = video.onseeked = video.onerror = null;
    video.removeAttribute("src");
    video.load();
  }
}
