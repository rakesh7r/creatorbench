export type ScreenBackdropMode = "preset" | "custom-gradient" | "image";
export type WebcamCorner = "bottom-left" | "bottom-right" | "top-left" | "top-right";
export type WebcamShape = "circle" | "rounded";
export type RecordingResolution = "720p" | "1080p" | "2k" | "4k";

const RESOLUTION_DIMENSIONS: Record<RecordingResolution, { width: number; height: number }> = {
  "720p": { width: 1280, height: 720 },
  "1080p": { width: 1920, height: 1080 },
  "2k": { width: 2560, height: 1440 },
  "4k": { width: 3840, height: 2160 },
};

export interface ScreenBackdropPreset {
  id: string;
  label: string;
  start: string;
  end: string;
}

export const SCREEN_BACKDROP_PRESETS: ScreenBackdropPreset[] = [
  { id: "copper-studio", label: "Copper", start: "#24150F", end: "#C96D42" },
  { id: "obsidian", label: "Obsidian", start: "#12100F", end: "#292320" },
  { id: "sage-mist", label: "Sage", start: "#16201A", end: "#506449" },
  { id: "slate-dusk", label: "Slate", start: "#121926", end: "#364A66" },
  { id: "warm-sand", label: "Sand", start: "#E8DDD0", end: "#C7A78A" },
  { id: "plum-night", label: "Plum", start: "#1D1321", end: "#59385E" },
];

export interface ScreenStudioDrawParams {
  width: number;
  height: number;
  screenVideo: HTMLVideoElement | null;
  webcamVideo: HTMLVideoElement | null;
  showWebcam: boolean;
  backdropMode: ScreenBackdropMode;
  preset: ScreenBackdropPreset;
  customStart: string;
  customEnd: string;
  bgImage: HTMLImageElement | null;
  bgBlur: number;
  bgDim: number;
  padding: number;
  borderRadius: number;
  shadowDepth: number;
  webcamCorner: WebcamCorner;
  webcamShape: WebcamShape;
  webcamSizePct: number; // 12..32
  mirrorWebcam: boolean;
  accentRingColor: string;
}

export function getResolutionDimensions(res: RecordingResolution): {
  width: number;
  height: number;
} {
  return { ...RESOLUTION_DIMENSIONS[res] };
}

export function formatRecordClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function drawScreenStudioFrame(
  ctx: CanvasRenderingContext2D,
  params: ScreenStudioDrawParams
) {
  const {
    width,
    height,
    screenVideo,
    webcamVideo,
    showWebcam,
    backdropMode,
    preset,
    customStart,
    customEnd,
    bgImage,
    bgBlur,
    bgDim,
    padding,
    borderRadius,
    shadowDepth,
    webcamCorner,
    webcamShape,
    webcamSizePct,
    mirrorWebcam,
    accentRingColor,
  } = params;

  // 1. Backdrop layer
  if (backdropMode === "image" && bgImage && bgImage.naturalWidth > 0) {
    const bleed = bgBlur * 2;
    const scale = Math.max(
      (width + bleed * 2) / bgImage.naturalWidth,
      (height + bleed * 2) / bgImage.naturalHeight
    );
    const dw = bgImage.naturalWidth * scale;
    const dh = bgImage.naturalHeight * scale;
    ctx.save();
    if (bgBlur > 0) ctx.filter = `blur(${bgBlur}px)`;
    ctx.drawImage(bgImage, (width - dw) / 2, (height - dh) / 2, dw, dh);
    ctx.restore();
    if (bgDim > 0) {
      ctx.fillStyle = `rgba(10, 9, 8, ${bgDim})`;
      ctx.fillRect(0, 0, width, height);
    }
  } else {
    const start = backdropMode === "custom-gradient" ? customStart : preset.start;
    const end = backdropMode === "custom-gradient" ? customEnd : preset.end;
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, start);
    grad.addColorStop(1, end);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  // 2. Screen recording area (aspect-preserving centered card)
  const scaleRatio = width / 1280;
  const pad = Math.round(padding * scaleRatio);
  const radius = Math.round(borderRadius * scaleRatio);
  const availW = Math.max(100, width - pad * 2);
  const availH = Math.max(100, height - pad * 2);

  const hasLiveScreen =
    screenVideo &&
    screenVideo.readyState >= 2 &&
    screenVideo.videoWidth > 0 &&
    screenVideo.videoHeight > 0;

  let drawW = availW;
  let drawH = availH;

  if (hasLiveScreen && screenVideo) {
    const vidScale = Math.min(
      availW / screenVideo.videoWidth,
      availH / screenVideo.videoHeight
    );
    drawW = Math.round(screenVideo.videoWidth * vidScale);
    drawH = Math.round(screenVideo.videoHeight * vidScale);
  }

  const cardX = Math.round((width - drawW) / 2);
  const cardY = Math.round((height - drawH) / 2);

  // Drop shadow
  if (shadowDepth > 0 && pad > 0) {
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.5)";
    ctx.shadowBlur = shadowDepth * 1.5 * scaleRatio;
    ctx.shadowOffsetY = Math.round(shadowDepth * 0.45 * scaleRatio);
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, drawW, drawH, radius);
    ctx.fillStyle = "#0F0E0D";
    ctx.fill();
    ctx.restore();
  }

  // Clipped screen card
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, drawW, drawH, radius);
  ctx.clip();

  if (hasLiveScreen && screenVideo) {
    ctx.drawImage(screenVideo, cardX, cardY, drawW, drawH);
  } else {
    // Crisp studio placeholder when no screen is selected yet
    ctx.fillStyle = "#161311";
    ctx.fillRect(cardX, cardY, drawW, drawH);

    // Subtle browser top bar hint
    const barH = Math.round(34 * scaleRatio);
    ctx.fillStyle = "#201C19";
    ctx.fillRect(cardX, cardY, drawW, barH);
    ["#E06C5A", "#E2B25C", "#78A86C"].forEach((col, i) => {
      ctx.beginPath();
      ctx.fillStyle = col;
      ctx.arc(
        cardX + Math.round((20 + i * 18) * scaleRatio),
        cardY + barH / 2,
        Math.round(5 * scaleRatio),
        0,
        Math.PI * 2
      );
      ctx.fill();
    });

    ctx.fillStyle = "rgba(244, 239, 234, 0.85)";
    ctx.font = `600 ${Math.round(24 * scaleRatio)}px -apple-system, BlinkMacSystemFont, 'Inter', sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      "Click “Share Screen” to preview your window here",
      cardX + drawW / 2,
      cardY + drawH / 2 - Math.round(10 * scaleRatio)
    );

    ctx.fillStyle = "rgba(158, 149, 140, 0.8)";
    ctx.font = `500 ${Math.round(14 * scaleRatio)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText(
      "100% Local · Zero Upload · No 5-Min Limit",
      cardX + drawW / 2,
      cardY + drawH / 2 + Math.round(22 * scaleRatio)
    );
  }
  ctx.restore();

  // Subtle hairline frame border
  if (pad > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, drawW, drawH, radius);
    ctx.strokeStyle = "rgba(255, 244, 232, 0.18)";
    ctx.lineWidth = Math.max(1, 1.5 * scaleRatio);
    ctx.stroke();
    ctx.restore();
  }

  // 3. Optional Webcam Bubble Overlay
  const hasLiveCam =
    showWebcam &&
    webcamVideo &&
    webcamVideo.readyState >= 2 &&
    webcamVideo.videoWidth > 0 &&
    webcamVideo.videoHeight > 0;

  if (hasLiveCam && webcamVideo) {
    const bubbleSize = Math.round(height * (webcamSizePct / 100));
    const margin = Math.round(28 * scaleRatio);
    const bx =
      webcamCorner === "bottom-left" || webcamCorner === "top-left"
        ? margin
        : width - margin - bubbleSize;
    const by =
      webcamCorner === "top-left" || webcamCorner === "top-right"
        ? margin
        : height - margin - bubbleSize;
    const bubbleRadius =
      webcamShape === "circle" ? bubbleSize / 2 : Math.round(bubbleSize * 0.2);

    // Bubble drop shadow
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
    ctx.shadowBlur = Math.round(22 * scaleRatio);
    ctx.shadowOffsetY = Math.round(8 * scaleRatio);
    ctx.beginPath();
    ctx.roundRect(bx, by, bubbleSize, bubbleSize, bubbleRadius);
    ctx.fillStyle = "#111";
    ctx.fill();
    ctx.restore();

    // Clipped square-cropped webcam feed
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(bx, by, bubbleSize, bubbleSize, bubbleRadius);
    ctx.clip();

    const camScale = Math.max(
      bubbleSize / webcamVideo.videoWidth,
      bubbleSize / webcamVideo.videoHeight
    );
    const camW = webcamVideo.videoWidth * camScale;
    const camH = webcamVideo.videoHeight * camScale;

    if (mirrorWebcam) {
      ctx.translate(bx + bubbleSize, by);
      ctx.scale(-1, 1);
      ctx.drawImage(
        webcamVideo,
        (bubbleSize - camW) / 2,
        (bubbleSize - camH) / 2,
        camW,
        camH
      );
    } else {
      ctx.drawImage(
        webcamVideo,
        bx + (bubbleSize - camW) / 2,
        by + (bubbleSize - camH) / 2,
        camW,
        camH
      );
    }
    ctx.restore();

    // Crisp accent ring around bubble
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(bx, by, bubbleSize, bubbleSize, bubbleRadius);
    ctx.strokeStyle = accentRingColor;
    ctx.lineWidth = Math.max(2, 3 * scaleRatio);
    ctx.stroke();
    ctx.restore();
  }
}

export interface MixedAudioResult {
  audioContext: AudioContext | null;
  tracks: MediaStreamTrack[];
}

/**
 * Mixes microphone + optional screen/tab audio into a single MediaStreamTrack.
 */
export function mixRecordingAudioStreams(
  screenStream: MediaStream | null,
  micStream: MediaStream | null
): MixedAudioResult {
  const sources: MediaStream[] = [];
  if (screenStream && screenStream.getAudioTracks().length > 0) {
    sources.push(screenStream);
  }
  if (micStream && micStream.getAudioTracks().length > 0) {
    sources.push(micStream);
  }

  if (sources.length === 0) {
    return { audioContext: null, tracks: [] };
  }

  const audioContext = new AudioContext();
  const dest = audioContext.createMediaStreamDestination();

  for (const stream of sources) {
    const src = audioContext.createMediaStreamSource(stream);
    src.connect(dest);
  }

  return {
    audioContext,
    tracks: dest.stream.getAudioTracks(),
  };
}
