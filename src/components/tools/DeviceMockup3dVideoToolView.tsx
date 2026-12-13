"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from "react";
import {
  Camera,
  Check,
  ClipboardPaste,
  Clapperboard,
  Download,
  Film,
  FolderOpen,
  Globe,
  ImagePlus,
  Laptop,
  Layers,
  Move3d,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Save,
  Smartphone,
  Sparkles,
  Square,
  Tablet,
  Type,
  Upload,
  Video,
  X,
} from "lucide-react";
import {
  ASPECT_EXPORT_DIMENSIONS,
  CAMERA_PRESETS,
  DEFAULT_STUDIO_PRESET_STATE,
  SOLID_BACKDROP_SWATCHES,
  STUDIO_MESH_BACKDROPS,
  buildPresetKeyframes,
  clamp,
  clampDurationSec,
  evaluateCameraAtTime,
  getAspectExportDimensions,
  getDeviceFinishes,
  parseStudioPreset,
  resolveDeviceFinish,
  screenTimeAt,
  serializeStudioPreset,
  type AspectRatioId,
  type BackdropMode,
  type CameraPose,
  type CameraPresetId,
  type DeviceModelId,
  type EasingName,
  type ExportFps,
  type ExportQuality,
  type StillResolutionTier,
  type StudioPresetState,
} from "@/lib/device-mockup-3d-video";
import type { ScreenMediaSource } from "@/lib/device-mockup-3d-video/demo-screen";
import {
  exportStudioStillPng,
  exportStudioVideo,
  isExportAbortError,
  type StudioExportProgress,
} from "@/lib/device-mockup-3d-video/video-exporter";
import { Studio3DRenderer } from "@/lib/device-mockup-3d-video/webgl-renderer";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

interface DeviceMockup3dVideoToolViewProps {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}

type InspectorTab = "device" | "motion" | "studio" | "title";

interface LoadedMediaAsset {
  kind: "image" | "video";
  name: string;
  objectUrl: string;
  width: number;
  height: number;
  durationSec?: number;
  imageEl?: HTMLImageElement;
  videoEl?: HTMLVideoElement;
}

interface LoadedBackdropAsset {
  name: string;
  objectUrl: string;
  imageEl: HTMLImageElement;
}

const DEVICE_OPTIONS: Array<{
  id: DeviceModelId;
  label: string;
  icon: typeof Smartphone;
}> = [
  { id: "iphone-16-pro", label: "iPhone 16 Pro", icon: Smartphone },
  { id: "macbook-pro", label: "MacBook Pro", icon: Laptop },
  { id: "ipad-pro", label: "iPad Pro", icon: Tablet },
  { id: "macos-browser", label: "macOS Browser", icon: Globe },
];

const ASPECT_OPTIONS: AspectRatioId[] = ["16:9", "9:16", "1:1", "4:5"];

const EASING_OPTIONS: Array<{ id: EasingName; label: string }> = [
  { id: "easeInOutCubic", label: "Smooth Cubic" },
  { id: "easeOutExpo", label: "Expo Out" },
  { id: "springSmooth", label: "Studio Spring" },
  { id: "linear", label: "Linear" },
];

const INSPECTOR_TABS: Array<{
  id: InspectorTab;
  label: string;
  icon: typeof Smartphone;
}> = [
  { id: "device", label: "Device", icon: Smartphone },
  { id: "motion", label: "Motion", icon: Move3d },
  { id: "studio", label: "Studio", icon: Layers },
  { id: "title", label: "Title", icon: Type },
];

function formatSeconds(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  return `${safe.toFixed(2)}s`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function triggerDownload(url: string, filename: string): void {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
}

function computePreviewCanvasSize(aspect: AspectRatioId): {
  width: number;
  height: number;
} {
  switch (aspect) {
    case "9:16":
      return { width: 720, height: 1280 };
    case "1:1":
      return { width: 960, height: 960 };
    case "4:5":
      return { width: 864, height: 1080 };
    case "16:9":
    default:
      return { width: 1280, height: 720 };
  }
}

export function DeviceMockup3dVideoToolView({
  incomingPayload,
  onRunComplete,
}: DeviceMockup3dVideoToolViewProps) {
  const [studio, setStudio] = useState<StudioPresetState>(() => ({
    ...DEFAULT_STUDIO_PRESET_STATE,
    customPoses: [
      { ...DEFAULT_STUDIO_PRESET_STATE.customPoses[0] },
      { ...DEFAULT_STUDIO_PRESET_STATE.customPoses[1] },
      { ...DEFAULT_STUDIO_PRESET_STATE.customPoses[2] },
    ],
    overlay: { ...DEFAULT_STUDIO_PRESET_STATE.overlay },
  }));

  const [activeTab, setActiveTab] = useState<InspectorTab>("device");
  const [isPlaying, setIsPlaying] = useState(true);
  const [looping, setLooping] = useState(true);
  const [playheadSec, setPlayheadSec] = useState(0);

  // Live manual pose override while dragging/orbiting on canvas
  const [manualPose, setManualPose] = useState<CameraPose | null>(null);
  const [isOrbiting, setIsOrbiting] = useState(false);

  // Uploaded screen media (Image or Video) & custom backdrop image
  const [mediaAsset, setMediaAsset] = useState<LoadedMediaAsset | null>(null);
  const [backdropAsset, setBackdropAsset] = useState<LoadedBackdropAsset | null>(
    null,
  );
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isWebGL2, setIsWebGL2] = useState(true);

  // Export & status feedback
  const [exportProgress, setExportProgress] =
    useState<StudioExportProgress | null>(null);
  const [exportingStill, setExportingStill] = useState<StillResolutionTier | null>(
    null,
  );
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [savedPoseFlash, setSavedPoseFlash] = useState<0 | 1 | 2 | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<Studio3DRenderer | null>(null);
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const bgInputRef = useRef<HTMLInputElement>(null);
  const presetInputRef = useRef<HTMLInputElement>(null);
  const exportAbortRef = useRef<AbortController | null>(null);

  // Refs synced for 60fps RAF loop without tearing down RAF on every slider tick
  const studioRef = useRef(studio);
  const mediaAssetRef = useRef(mediaAsset);
  const backdropAssetRef = useRef(backdropAsset);
  const isPlayingRef = useRef(isPlaying);
  const loopingRef = useRef(looping);
  const playheadRef = useRef(playheadSec);
  const manualPoseRef = useRef(manualPose);

  useEffect(() => {
    studioRef.current = studio;
  }, [studio]);
  useEffect(() => {
    mediaAssetRef.current = mediaAsset;
  }, [mediaAsset]);
  useEffect(() => {
    backdropAssetRef.current = backdropAsset;
  }, [backdropAsset]);
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);
  useEffect(() => {
    loopingRef.current = looping;
  }, [looping]);
  useEffect(() => {
    manualPoseRef.current = manualPose;
  }, [manualPose]);

  // Drag orbit state
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    shiftKey: boolean;
    basePose: CameraPose;
  } | null>(null);

  const keyframes = useMemo(
    () =>
      buildPresetKeyframes(
        studio.presetId,
        studio.durationSec,
        studio.customPoses,
        studio.customEasing,
      ),
    [studio.presetId, studio.durationSec, studio.customPoses, studio.customEasing],
  );

  const keyframesRef = useRef(keyframes);
  useEffect(() => {
    keyframesRef.current = keyframes;
  }, [keyframes]);

  const currentPose = useMemo(
    () => manualPose ?? evaluateCameraAtTime(keyframes, playheadSec),
    [manualPose, keyframes, playheadSec],
  );

  const exportDims = useMemo(
    () => getAspectExportDimensions(studio.aspect),
    [studio.aspect],
  );

  const availableFinishes = useMemo(
    () => getDeviceFinishes(studio.device),
    [studio.device],
  );

  const disposeLoadedMedia = useCallback((asset: LoadedMediaAsset | null) => {
    if (!asset) return;
    if (asset.videoEl) {
      asset.videoEl.pause();
      asset.videoEl.removeAttribute("src");
      asset.videoEl.load();
    }
    URL.revokeObjectURL(asset.objectUrl);
  }, []);

  const disposeBackdropAsset = useCallback(
    (asset: LoadedBackdropAsset | null) => {
      if (!asset) return;
      URL.revokeObjectURL(asset.objectUrl);
    },
    [],
  );

  // Initialize WebGL2 Studio Renderer + 60fps animation loop
  useEffect(() => {
    const renderer = new Studio3DRenderer();
    rendererRef.current = renderer;

    let rafId = 0;
    let lastTimestamp = performance.now();
    let lastUiSync = 0;
    let webglStatusSynced = false;

    const renderTick = (now: number) => {
      if (!webglStatusSynced) {
        webglStatusSynced = true;
        if (!renderer.isWebGL2Active) {
          setIsWebGL2(false);
        }
      }
      const dt = Math.min(0.1, Math.max(0, (now - lastTimestamp) / 1000));
      lastTimestamp = now;

      const s = studioRef.current;
      const asset = mediaAssetRef.current;

      if (isPlayingRef.current && !manualPoseRef.current) {
        let nextTime = playheadRef.current + dt;
        if (nextTime >= s.durationSec) {
          if (loopingRef.current) {
            nextTime = nextTime % Math.max(0.1, s.durationSec);
          } else {
            nextTime = s.durationSec;
            isPlayingRef.current = false;
            setIsPlaying(false);
          }
        }
        playheadRef.current = nextTime;

        // Keep live video texture playing & loosely locked to timeline playhead
        if (asset?.kind === "video" && asset.videoEl) {
          const vid = asset.videoEl;
          const vDur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 1;
          const targetVidTime = screenTimeAt(s, nextTime, vDur);
          const holding = s.holdScreenEnd && targetVidTime >= vDur - 0.004;
          if (holding) vid.pause();
          else if (vid.paused) {
            void vid.play().catch(() => {
              // Browser autoplay policy fallback — seek manually below
            });
          }
          if (Math.abs(vid.currentTime - targetVidTime) > (holding ? 0.005 : 0.1) && !vid.seeking) {
            vid.currentTime = targetVidTime;
          }
        }

        if (now - lastUiSync > 32) {
          lastUiSync = now;
          setPlayheadSec(nextTime);
        }
      } else if (asset?.kind === "video" && asset.videoEl && !asset.videoEl.paused) {
        asset.videoEl.pause();
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const previewDims = computePreviewCanvasSize(s.aspect);
        if (
          canvas.width !== previewDims.width ||
          canvas.height !== previewDims.height
        ) {
          canvas.width = previewDims.width;
          canvas.height = previewDims.height;
        }

        const tSec = playheadRef.current;
        const pose =
          manualPoseRef.current ??
          evaluateCameraAtTime(keyframesRef.current, tSec);

        let screenMedia: ScreenMediaSource | null = null;
        if (asset?.kind === "video" && asset.videoEl && asset.videoEl.readyState >= 2) {
          screenMedia = {
            kind: "video",
            element: asset.videoEl,
            width: asset.videoEl.videoWidth || asset.width,
            height: asset.videoEl.videoHeight || asset.height,
          };
        } else if (asset?.kind === "image" && asset.imageEl) {
          screenMedia = {
            kind: "image",
            element: asset.imageEl,
            width: asset.width,
            height: asset.height,
          };
        }

        renderer.renderFrame(canvas, {
          device: s.device,
          finish: s.finish,
          pose,
          timeSec: tSec,
          durationSec: s.durationSec,
          backdropMode: s.backdropMode,
          meshBackdropId: s.meshBackdropId,
          solidColor: s.solidColor,
          backdropImage: backdropAssetRef.current?.imageEl ?? null,
          bgBlur: s.bgBlur,
          bgDim: s.bgDim,
          shadowSoftness: s.shadowSoftness,
          sheenIntensity: s.sheenIntensity,
          filmGrain: s.filmGrain,
          screenFit: s.screenFit,
          browserUrl: s.browserUrl,
          screenMedia,
          overlay: s.overlay,
        });
      }

      rafId = requestAnimationFrame(renderTick);
    };

    rafId = requestAnimationFrame(renderTick);

    return () => {
      cancelAnimationFrame(rafId);
      exportAbortRef.current?.abort();
      renderer.dispose();
      rendererRef.current = null;
    };
  }, []);

  // Cleanup uploaded media & backdrop URLs on unmount
  useEffect(() => {
    return () => {
      disposeLoadedMedia(mediaAssetRef.current);
      disposeBackdropAsset(backdropAssetRef.current);
    };
  }, [disposeLoadedMedia, disposeBackdropAsset]);

  // Load Image or Video screen texture
  const loadScreenMediaFile = useCallback(
    async (file: File) => {
      setErrorMessage("");
      const isVideo =
        file.type.startsWith("video/") ||
        /\.(mp4|webm|mov|m4v)$/i.test(file.name);
      const isImage =
        file.type.startsWith("image/") ||
        /\.(png|jpe?g|webp|avif)$/i.test(file.name);

      if (!isVideo && !isImage) {
        setErrorMessage(
          "Unsupported file. Upload a PNG/JPG/WEBP screenshot or MP4/WebM/MOV screen recording.",
        );
        return;
      }

      const objectUrl = URL.createObjectURL(file);

      if (isVideo) {
        const video = document.createElement("video");
        video.muted = true;
        video.loop = false;
        video.playsInline = true;
        video.preload = "auto";
        video.crossOrigin = "anonymous";

        try {
          await new Promise<void>((resolve, reject) => {
            video.onloadeddata = () => resolve();
            video.onerror = () =>
              reject(new Error("This video codec could not be decoded by the browser."));
            video.src = objectUrl;
            video.load();
          });
        } catch (err) {
          URL.revokeObjectURL(objectUrl);
          setErrorMessage(
            err instanceof Error ? err.message : "Could not load video file.",
          );
          return;
        }

        const vidDuration =
          Number.isFinite(video.duration) && video.duration > 0
            ? video.duration
            : 6;

        disposeLoadedMedia(mediaAssetRef.current);
        const nextAsset: LoadedMediaAsset = {
          kind: "video",
          name: file.name,
          objectUrl,
          width: video.videoWidth || 1280,
          height: video.videoHeight || 720,
          durationSec: vidDuration,
          videoEl: video,
        };
        setMediaAsset(nextAsset);

        // Automatically match clip duration up to 30s
        const matchedDuration = clampDurationSec(vidDuration, true);
        setStudio((prev) => ({ ...prev, durationSec: matchedDuration, screenStartSec: 0 }));
        playheadRef.current = 0;
        setPlayheadSec(0);
        video.currentTime = 0;
        if (isPlayingRef.current) {
          void video.play().catch(() => {});
        }
        setStatusMessage(
          `Loaded live video texture (${nextAsset.width}×${nextAsset.height}, ${matchedDuration.toFixed(1)}s).`,
        );
        return;
      }

      // Image texture
      const img = new Image();
      img.decoding = "async";
      try {
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error("Could not decode image file."));
          img.src = objectUrl;
        });
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        setErrorMessage(
          err instanceof Error ? err.message : "Could not load image file.",
        );
        return;
      }

      disposeLoadedMedia(mediaAssetRef.current);
      const nextAsset: LoadedMediaAsset = {
        kind: "image",
        name: file.name,
        objectUrl,
        width: img.naturalWidth || 1200,
        height: img.naturalHeight || 900,
        imageEl: img,
      };
      setMediaAsset(nextAsset);
      setStatusMessage(
        `Loaded screenshot texture (${nextAsset.width}×${nextAsset.height}).`,
      );
    },
    [disposeLoadedMedia],
  );

  // Load Custom Backdrop Image
  const loadBackdropFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith("image/")) {
        setErrorMessage("Backdrop wallpaper must be an image file.");
        return;
      }
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      try {
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error("Could not decode backdrop image."));
          img.src = objectUrl;
        });
      } catch {
        URL.revokeObjectURL(objectUrl);
        setErrorMessage("Could not decode backdrop image.");
        return;
      }
      disposeBackdropAsset(backdropAssetRef.current);
      setBackdropAsset({ name: file.name, objectUrl, imageEl: img });
      setStudio((prev) => ({ ...prev, backdropMode: "image" }));
      setStatusMessage(`Loaded studio backdrop (${file.name}).`);
    },
    [disposeBackdropAsset],
  );

  // ⌘V screenshot paste shortcut
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA")
      ) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const pasted = item.getAsFile();
          if (pasted) {
            e.preventDefault();
            void loadScreenMediaFile(pasted);
            return;
          }
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [loadScreenMediaFile]);

  // Spacebar play/pause shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        (e.target instanceof HTMLElement &&
          (e.target.isContentEditable ||
            e.target.closest("input, textarea, select, button")))
      ) {
        return;
      }
      if (e.key === " ") {
        e.preventDefault();
        setManualPose(null);
        setIsPlaying((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const seekPlayhead = useCallback((nextSec: number) => {
    const clamped = clamp(nextSec, 0, studioRef.current.durationSec);
    setManualPose(null);
    playheadRef.current = clamped;
    setPlayheadSec(clamped);

    const asset = mediaAssetRef.current;
    if (asset?.kind === "video" && asset.videoEl) {
      const vDur =
        Number.isFinite(asset.videoEl.duration) && asset.videoEl.duration > 0
          ? asset.videoEl.duration
          : 1;
      asset.videoEl.currentTime = screenTimeAt(studioRef.current, clamped, vDur);
    }
  }, []);

  const handleTogglePlay = () => {
    setManualPose(null);
    if (!isPlaying && playheadRef.current >= studio.durationSec - 0.02) {
      seekPlayhead(0);
    }
    setIsPlaying((prev) => !prev);
  };

  // Interactive 3D Canvas Orbit & Zoom handlers
  const handleCanvasPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const active =
      manualPoseRef.current ??
      evaluateCameraAtTime(keyframesRef.current, playheadRef.current);
    setIsPlaying(false);
    setManualPose(active);
    setIsOrbiting(true);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      shiftKey: e.shiftKey,
      basePose: { ...active },
    };
  };

  const handleCanvasPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (drag.shiftKey || e.shiftKey) {
      setManualPose({
        ...drag.basePose,
        posX: clamp(drag.basePose.posX + dx * 0.0016, -0.5, 0.5),
        posY: clamp(drag.basePose.posY - dy * 0.0016, -0.5, 0.5),
      });
    } else {
      setManualPose({
        ...drag.basePose,
        rotY: clamp(drag.basePose.rotY + dx * 0.42, -360, 360),
        rotX: clamp(drag.basePose.rotX + dy * 0.34, -75, 75),
      });
    }
  };

  const handleCanvasPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null;
      setIsOrbiting(false);
    }
  };

  const handleCanvasWheel = (e: ReactWheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const active =
      manualPoseRef.current ??
      evaluateCameraAtTime(keyframesRef.current, playheadRef.current);
    setIsPlaying(false);
    const delta = -Math.sign(e.deltaY) * 0.055;
    setManualPose({
      ...active,
      scale: clamp(active.scale + delta, 0.5, 2.0),
    });
  };

  const handleSetCustomPoseSlot = (slot: 0 | 1 | 2) => {
    const poseToSave = { ...currentPose };
    setStudio((prev) => {
      // If coming from a built-in preset, seed the 3 custom slots from that preset first
      const seedPoses: [CameraPose, CameraPose, CameraPose] =
        prev.presetId === "custom"
          ? [
              { ...prev.customPoses[0] },
              { ...prev.customPoses[1] },
              { ...prev.customPoses[2] },
            ]
          : [
              evaluateCameraAtTime(keyframes, 0),
              evaluateCameraAtTime(keyframes, prev.durationSec * 0.5),
              evaluateCameraAtTime(keyframes, prev.durationSec),
            ];
      seedPoses[slot] = poseToSave;
      return {
        ...prev,
        presetId: "custom",
        customPoses: seedPoses,
      };
    });

    const targetTime =
      slot === 0 ? 0 : slot === 1 ? studio.durationSec * 0.5 : studio.durationSec;
    playheadRef.current = targetTime;
    setPlayheadSec(targetTime);
    setManualPose(null);
    setSavedPoseFlash(slot);
    window.setTimeout(() => setSavedPoseFlash((cur) => (cur === slot ? null : cur)), 1200);
    const slotLabel = slot === 0 ? "Start" : slot === 1 ? "Mid" : "End";
    setStatusMessage(`Captured ${slotLabel} Pose into Custom Keyframes.`);
  };

  const updateManualPoseField = <K extends keyof CameraPose>(
    field: K,
    value: number,
  ) => {
    setIsPlaying(false);
    setManualPose((prev) => ({
      ...(prev ?? evaluateCameraAtTime(keyframesRef.current, playheadRef.current)),
      [field]: value,
    }));
  };

  const handleSelectDevice = (device: DeviceModelId) => {
    setStudio((prev) => ({
      ...prev,
      device,
      finish: resolveDeviceFinish(device, prev.finish),
    }));
  };

  const handleSelectPreset = (presetId: CameraPresetId) => {
    setManualPose(null);
    setStudio((prev) => ({ ...prev, presetId }));
    seekPlayhead(0);
    setIsPlaying(true);
  };

  const handleResetAll = () => {
    setManualPose(null);
    setStudio({
      ...DEFAULT_STUDIO_PRESET_STATE,
      customPoses: [
        { ...DEFAULT_STUDIO_PRESET_STATE.customPoses[0] },
        { ...DEFAULT_STUDIO_PRESET_STATE.customPoses[1] },
        { ...DEFAULT_STUDIO_PRESET_STATE.customPoses[2] },
      ],
      overlay: { ...DEFAULT_STUDIO_PRESET_STATE.overlay },
    });
    seekPlayhead(0);
    setIsPlaying(true);
    setErrorMessage("");
    setStatusMessage("Reset 3D Studio to default Keynote Reveal.");
  };

  // Save / Load Preset JSON
  const handleSavePresetJson = () => {
    const json = serializeStudioPreset(studio);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, `creatorbench-3d-preset-${studio.device}.json`);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatusMessage("Saved 3D Studio preset JSON.");
  };

  const handleLoadPresetJson = async (file: File, text?: string) => {
    try {
      const parsed = parseStudioPreset(text ?? await file.text());
      if (!parsed.ok) {
        setErrorMessage(parsed.error);
        return;
      }
      setManualPose(null);
      setStudio(parsed.state);
      seekPlayhead(0);
      setIsPlaying(true);
      setErrorMessage("");
      setStatusMessage(`Loaded preset "${file.name}".`);
    } catch {
      setErrorMessage("Could not read preset JSON file.");
    }
  };

  useIncomingPayload(incomingPayload, ({ kind, file, text }) => {
    if (!file) return;
    if (kind === "video" || kind === "image") void loadScreenMediaFile(file);
    if (kind === "json") void handleLoadPresetJson(file, text);
  });

  // Export Video (Deterministic WebCodecs H.264 MP4 with MediaRecorder WebM fallback)
  const handleExportVideo = async () => {
    if (exportProgress) return;
    setErrorMessage("");
    setStatusMessage("");
    setIsPlaying(false);

    const controller = new AbortController();
    exportAbortRef.current = controller;

    try {
      const result = await exportStudioVideo({
        state: studio,
        media: {
          imageElement: mediaAsset?.imageEl ?? null,
          videoObjectUrl:
            mediaAsset?.kind === "video" ? mediaAsset.objectUrl : null,
          backdropImage: backdropAsset?.imageEl ?? null,
        },
        onProgress: (prog) => setExportProgress(prog),
        signal: controller.signal,
      });

      triggerDownload(result.url, result.filename);
      window.setTimeout(() => URL.revokeObjectURL(result.url), 1500);
      setStatusMessage(
        `Exported ${result.format.toUpperCase()} (${result.width}×${result.height} · ${studio.fps}fps · ${formatBytes(result.bytes)}).`,
      );
      onRunComplete?.();
    } catch (err) {
      if (isExportAbortError(err)) {
        setStatusMessage("Video export cancelled.");
      } else {
        setErrorMessage(
          err instanceof Error ? err.message : "Video export failed.",
        );
      }
    } finally {
      if (exportAbortRef.current === controller) {
        exportAbortRef.current = null;
      }
      setExportProgress(null);
    }
  };

  const handleCancelExport = () => {
    exportAbortRef.current?.abort();
  };

  // Export 2K / 4K High-DPI PNG Still
  const handleExportStill = async (tier: StillResolutionTier) => {
    if (exportingStill || exportProgress) return;
    setErrorMessage("");
    setExportingStill(tier);
    try {
      const res = await exportStudioStillPng({
        state: studio,
        pose: currentPose,
        timeSec: playheadRef.current,
        tier,
        media: {
          imageElement: mediaAsset?.imageEl ?? null,
          videoObjectUrl:
            mediaAsset?.kind === "video" ? mediaAsset.objectUrl : null,
          backdropImage: backdropAsset?.imageEl ?? null,
        },
      });
      triggerDownload(res.url, res.filename);
      window.setTimeout(() => URL.revokeObjectURL(res.url), 1500);
      setStatusMessage(
        `Exported ${tier.toUpperCase()} PNG still (${res.width}×${res.height} · ${formatBytes(res.bytes)}).`,
      );
      onRunComplete?.();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Still PNG export failed.",
      );
    } finally {
      setExportingStill(null);
    }
  };

  const handleStageDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void loadScreenMediaFile(file);
    }
  };

  const maxDuration = mediaAsset?.kind === "video" ? 30 : 15;
  const isBusy = exportProgress !== null || exportingStill !== null;

  return (
    <div className="mx-auto w-full max-w-[1320px] space-y-5 px-4 py-6 text-ink sm:px-6 lg:px-8">
      {/* Studio Header */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-4">
        <div className="flex items-start gap-3">
          <div className="rounded-xl border border-hairline bg-surface p-2.5 text-butter">
            <Clapperboard size={22} aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[22px] font-bold tracking-display text-ink sm:text-[24px]">
                3D Device Mockup Video Studio
              </h1>
              <span className="rounded-full border border-sage-border bg-sage-bg px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.04em] text-sage">
                {isWebGL2 ? "WebGL2 60fps" : "2.5D Fallback"}
              </span>
            </div>
            <p className="mt-1 text-[13px] text-ink-muted">
              Apple-keynote 3D hardware camera animation &amp; 60fps MP4 studio — 100%
              offline, zero watermarks.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSavePresetJson}
            className="inline-flex items-center gap-1.5 rounded-[5px] border border-hairline bg-surface px-2.5 py-2 text-[12px] font-medium text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink"
            title="Save current studio settings as JSON"
          >
            <Save size={13} />
            <span className="hidden sm:inline">Save JSON</span>
          </button>

          <button
            type="button"
            onClick={() => presetInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-[5px] border border-hairline bg-surface px-2.5 py-2 text-[12px] font-medium text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink"
            title="Load studio preset JSON"
          >
            <FolderOpen size={13} />
            <span className="hidden sm:inline">Load JSON</span>
          </button>
          <input
            ref={presetInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleLoadPresetJson(f);
              e.target.value = "";
            }}
          />

          <button
            type="button"
            onClick={handleResetAll}
            className="inline-flex items-center gap-1.5 rounded-[5px] border border-hairline bg-surface px-2.5 py-2 text-[12px] font-medium text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink"
          >
            <RotateCcw size={13} />
            <span>Reset</span>
          </button>

          {mediaAsset && (
            <button
              type="button"
              onClick={() => {
                disposeLoadedMedia(mediaAsset);
                setMediaAsset(null);
                setStatusMessage("Switched back to Built-In Animated Demo UI.");
              }}
              className="inline-flex items-center gap-1.5 rounded-[5px] border border-hairline bg-surface px-2.5 py-2 text-[12px] font-medium text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink"
            >
              <X size={13} />
              <span>Demo UI</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => mediaInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-[5px] border border-hairline-strong bg-surface px-3.5 py-2 text-[12px] font-semibold text-ink transition-colors hover:border-butter hover:bg-surface-hover"
          >
            <Upload size={13} />
            <span>{mediaAsset ? "Replace Image / Video" : "Upload Image / Video"}</span>
          </button>
          <input
            ref={mediaInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime,.png,.jpg,.jpeg,.webp,.mp4,.webm,.mov"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void loadScreenMediaFile(f);
              e.target.value = "";
            }}
          />
        </div>
      </header>

      {/* Live Status / Error Strip */}
      {(statusMessage || errorMessage) && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-[6px] border px-3.5 py-2 text-[12px] ${
            errorMessage
              ? "border-butter/50 bg-surface text-butter"
              : "border-sage-border bg-sage-bg text-sage"
          }`}
        >
          <span>{errorMessage || statusMessage}</span>
          <button
            type="button"
            onClick={() => {
              setStatusMessage("");
              setErrorMessage("");
            }}
            className="opacity-70 hover:opacity-100"
            aria-label="Dismiss status message"
          >
            <X size={13} />
          </button>
        </div>
      )}

      {/* Main 2-Column Studio Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Tabbed Inspector & Export Controls (4 cols) */}
        <div className="flex flex-col gap-4 lg:col-span-4">
          {/* Inspector Tabs */}
          <div className="rounded-[6px] border border-hairline bg-surface p-1.5">
            <div className="grid grid-cols-4 gap-1" role="tablist">
              {INSPECTOR_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex items-center justify-center gap-1.5 rounded-[4px] py-2 text-[11.5px] font-medium transition-colors ${
                      active
                        ? "bg-butter font-semibold text-butter-ink"
                        : "text-ink-muted hover:bg-surface-hover hover:text-ink"
                    }`}
                  >
                    <Icon size={13} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tab Panel Content */}
          <div className="space-y-4 rounded-[6px] border border-hairline bg-surface p-4">
            {/* TAB 1: DEVICE & MEDIA */}
            {activeTab === "device" && (
              <>
                <div>
                  <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                    3D Hardware Model
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {DEVICE_OPTIONS.map((opt) => {
                      const Icon = opt.icon;
                      const active = studio.device === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleSelectDevice(opt.id)}
                          className={`flex items-center gap-2 rounded-[4px] border px-2.5 py-2 text-[11.5px] font-medium transition-colors ${
                            active
                              ? "border-butter bg-butter font-semibold text-butter-ink"
                              : "border-hairline bg-canvas text-ink-muted hover:border-hairline-strong hover:text-ink"
                          }`}
                        >
                          <Icon size={13} />
                          <span className="truncate">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                    Hardware Finish
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {availableFinishes.map((f) => {
                      const active = studio.finish === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() =>
                            setStudio((prev) => ({ ...prev, finish: f.id }))
                          }
                          className={`flex items-center gap-2 rounded-[4px] border px-2.5 py-1.5 text-[11.5px] font-medium transition-colors ${
                            active
                              ? "border-butter bg-surface-elevated text-ink"
                              : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                          }`}
                        >
                          <span
                            className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/25"
                            style={{ backgroundColor: f.swatch }}
                          />
                          <span className="truncate">{f.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {studio.device === "macos-browser" && (
                  <div>
                    <label className="mb-1 block text-[11.5px] text-ink-muted">
                      Browser Address Bar URL
                    </label>
                    <input
                      type="text"
                      value={studio.browserUrl}
                      onChange={(e) =>
                        setStudio((prev) => ({
                          ...prev,
                          browserUrl: e.target.value,
                        }))
                      }
                      placeholder="yourproduct.com"
                      className="w-full rounded-[4px] border border-hairline-strong bg-canvas px-2.5 py-1.5 font-mono text-[12px] text-ink outline-none focus:border-butter"
                    />
                  </div>
                )}

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                      Output Aspect Ratio
                    </label>
                    <span className="font-mono text-[10.5px] tabular-nums text-sage">
                      {exportDims.width} × {exportDims.height}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {ASPECT_OPTIONS.map((ratio) => (
                      <button
                        key={ratio}
                        type="button"
                        onClick={() =>
                          setStudio((prev) => ({ ...prev, aspect: ratio }))
                        }
                        title={ASPECT_EXPORT_DIMENSIONS[ratio].label}
                        className={`rounded-[4px] border py-1.5 font-mono text-[11px] transition-colors ${
                          studio.aspect === ratio
                            ? "border-butter bg-butter font-semibold text-butter-ink"
                            : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                        }`}
                      >
                        {ratio}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Screen Texture Controls */}
                <div className="space-y-2.5 border-t border-hairline pt-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                      Screen Media
                    </span>
                    <span className="font-mono text-[10.5px] text-ink-muted">
                      {mediaAsset
                        ? mediaAsset.kind === "video"
                          ? "Live Video"
                          : "Image"
                        : "Built-in Demo UI"}
                    </span>
                  </div>

                  {mediaAsset ? (
                    <div className="space-y-2.5 rounded-[5px] border border-hairline bg-canvas p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          {mediaAsset.kind === "video" ? (
                            <Video size={13} className="shrink-0 text-butter" />
                          ) : (
                            <ImagePlus size={13} className="shrink-0 text-butter" />
                          )}
                          <span className="truncate text-[11.5px] font-medium text-ink">
                            {mediaAsset.name}
                          </span>
                        </div>
                        <span className="shrink-0 font-mono text-[10px] text-ink-muted">
                          {mediaAsset.width}×{mediaAsset.height}
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-[11.5px] text-ink-muted">
                          Screen Fit
                        </span>
                        <div className="flex gap-1">
                          {(
                            [
                              { id: "cover", label: "Cover" },
                              { id: "contain", label: "Contain" },
                            ] as const
                          ).map((mode) => (
                            <button
                              key={mode.id}
                              type="button"
                              onClick={() =>
                                setStudio((prev) => ({
                                  ...prev,
                                  screenFit: mode.id,
                                }))
                              }
                              className={`rounded-[4px] border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                studio.screenFit === mode.id
                                  ? "border-butter bg-butter font-semibold text-butter-ink"
                                  : "border-hairline bg-surface text-ink-muted hover:text-ink"
                              }`}
                            >
                              {mode.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {mediaAsset.kind === "video" &&
                        typeof mediaAsset.durationSec === "number" && (
                        <div className="space-y-2 text-xs">
                          <label className="block">
                            Screen starts at {studio.screenStartSec.toFixed(2)} s
                            <input type="range" min="0" max={Math.max(0, mediaAsset.durationSec - 0.01)}
                              step="0.01" className="block w-full accent-butter" disabled={isBusy}
                              value={studio.screenStartSec}
                              onChange={(event) => {
                                const screenStartSec = event.target.valueAsNumber;
                                setStudio((prev) => ({ ...prev, screenStartSec }));
                                setIsPlaying(false);
                                playheadRef.current = 0;
                                setPlayheadSec(0);
                                if (mediaAsset.videoEl) mediaAsset.videoEl.currentTime = screenStartSec;
                              }} />
                          </label>
                          <label className="flex items-center gap-2">
                            <input type="checkbox" checked={studio.holdScreenEnd} disabled={isBusy}
                              onChange={(event) => {
                                const holdScreenEnd = event.target.checked;
                                const next = { ...studio, holdScreenEnd };
                                setStudio(next);
                                if (mediaAsset.videoEl) mediaAsset.videoEl.currentTime =
                                  screenTimeAt(next, playheadRef.current, mediaAsset.durationSec ?? 0);
                              }} />
                            Hold last frame instead of looping
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              const matched = clampDurationSec(
                                (mediaAsset.durationSec ?? 6) - studio.screenStartSec,
                                true,
                              );
                              setStudio((prev) => ({
                                ...prev,
                                durationSec: matched,
                              }));
                              setStatusMessage(
                                `Matched clip duration to uploaded video (${matched.toFixed(1)}s).`,
                              );
                            }}
                            className="w-full rounded-[4px] border border-hairline-strong bg-surface py-1.5 text-[11px] font-medium text-ink hover:border-butter"
                          >
                            Match Video Duration (
                            {clampDurationSec(mediaAsset.durationSec - studio.screenStartSec, true).toFixed(1)}
                            s)
                          </button>
                        </div>
                        )}
                    </div>
                  ) : (
                    <p className="rounded-[5px] border border-dashed border-hairline-strong bg-canvas px-3 py-2.5 text-[11.5px] text-ink-muted">
                      Drop any screenshot (PNG/JPG/WEBP) or live screen recording
                      (MP4/WebM/MOV) onto the 3D stage, or press{" "}
                      <kbd className="kbd-chip rounded px-1">⌘V</kbd> to paste.
                    </p>
                  )}
                </div>
              </>
            )}

            {/* TAB 2: CAMERA MOTION & KEYFRAMES */}
            {activeTab === "motion" && (
              <>
                <div>
                  <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                    3D Camera Motion Presets
                  </label>
                  <div className="grid grid-cols-1 gap-1.5">
                    {CAMERA_PRESETS.map((preset) => {
                      const active = studio.presetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => handleSelectPreset(preset.id)}
                          className={`flex flex-col items-start rounded-[5px] border px-3 py-2 text-left transition-colors ${
                            active
                              ? "border-butter bg-surface-elevated text-ink"
                              : "border-hairline bg-canvas text-ink-muted hover:border-hairline-strong hover:text-ink"
                          }`}
                        >
                          <div className="flex w-full items-center justify-between gap-2">
                            <span className="text-[12px] font-semibold">
                              {preset.label}
                            </span>
                            {active && (
                              <span className="rounded bg-butter px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase text-butter-ink">
                                Active
                              </span>
                            )}
                          </div>
                          <span className="mt-0.5 text-[11px] text-ink-muted">
                            {preset.tagline}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Duration Slider */}
                <div className="border-t border-hairline pt-3">
                  <div className="mb-1 flex justify-between text-[12px]">
                    <span className="text-ink-muted">Clip Duration</span>
                    <span className="font-mono tabular-nums text-butter">
                      {studio.durationSec.toFixed(1)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={3}
                    max={maxDuration}
                    step={0.5}
                    value={studio.durationSec}
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      setStudio((prev) => ({ ...prev, durationSec: next }));
                      if (playheadRef.current > next) seekPlayhead(next);
                    }}
                    className="w-full"
                  />
                </div>

                {/* Custom Easing Curve */}
                {studio.presetId === "custom" && (
                  <div>
                    <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                      Keyframe Easing Curve
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {EASING_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setStudio((prev) => ({
                              ...prev,
                              customEasing: opt.id,
                            }))
                          }
                          className={`rounded-[4px] border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                            studio.customEasing === opt.id
                              ? "border-butter bg-butter font-semibold text-butter-ink"
                              : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Fine Manual 3D Camera Sliders */}
                <div className="space-y-2.5 border-t border-hairline pt-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                      Live 3D Camera Pose
                    </span>
                    {manualPose && (
                      <button
                        type="button"
                        onClick={() => setManualPose(null)}
                        className="font-mono text-[10.5px] text-butter hover:underline"
                      >
                        Resume curve
                      </button>
                    )}
                  </div>

                  <div>
                    <div className="mb-0.5 flex justify-between text-[11.5px]">
                      <span className="text-ink-muted">Pitch (X)</span>
                      <span className="font-mono tabular-nums text-butter">
                        {currentPose.rotX.toFixed(0)}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-65}
                      max={65}
                      step={1}
                      value={currentPose.rotX}
                      onChange={(e) =>
                        updateManualPoseField("rotX", Number(e.target.value))
                      }
                      className="w-full"
                    />
                  </div>

                  <div>
                    <div className="mb-0.5 flex justify-between text-[11.5px]">
                      <span className="text-ink-muted">Orbit Yaw (Y)</span>
                      <span className="font-mono tabular-nums text-butter">
                        {currentPose.rotY.toFixed(0)}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      step={1}
                      value={clamp(currentPose.rotY, -180, 180)}
                      onChange={(e) =>
                        updateManualPoseField("rotY", Number(e.target.value))
                      }
                      className="w-full"
                    />
                  </div>

                  <div>
                    <div className="mb-0.5 flex justify-between text-[11.5px]">
                      <span className="text-ink-muted">Roll Tilt (Z)</span>
                      <span className="font-mono tabular-nums text-butter">
                        {currentPose.rotZ.toFixed(0)}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-45}
                      max={45}
                      step={1}
                      value={currentPose.rotZ}
                      onChange={(e) =>
                        updateManualPoseField("rotZ", Number(e.target.value))
                      }
                      className="w-full"
                    />
                  </div>

                  <div>
                    <div className="mb-0.5 flex justify-between text-[11.5px]">
                      <span className="text-ink-muted">Zoom Scale</span>
                      <span className="font-mono tabular-nums text-butter">
                        {Math.round(currentPose.scale * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.55}
                      max={1.7}
                      step={0.02}
                      value={currentPose.scale}
                      onChange={(e) =>
                        updateManualPoseField("scale", Number(e.target.value))
                      }
                      className="w-full"
                    />
                  </div>

                  <div>
                    <div className="mb-0.5 flex justify-between text-[11.5px]">
                      <span className="text-ink-muted">Glass Sheen Sweep</span>
                      <span className="font-mono tabular-nums text-butter">
                        {currentPose.lightSweep.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-1.4}
                      max={1.4}
                      step={0.05}
                      value={currentPose.lightSweep}
                      onChange={(e) =>
                        updateManualPoseField("lightSweep", Number(e.target.value))
                      }
                      className="w-full"
                    />
                  </div>
                </div>
              </>
            )}

            {/* TAB 3: STUDIO BACKDROP & LIGHTING */}
            {activeTab === "studio" && (
              <>
                <div>
                  <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                    Studio Backdrop
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { id: "mesh", label: "Mesh" },
                        { id: "solid", label: "Solid" },
                        { id: "transparent", label: "Alpha" },
                        { id: "image", label: "Image" },
                      ] as Array<{ id: BackdropMode; label: string }>
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() =>
                          setStudio((prev) => ({
                            ...prev,
                            backdropMode: m.id,
                          }))
                        }
                        className={`rounded-[4px] border py-1.5 text-[11px] font-medium transition-colors ${
                          studio.backdropMode === m.id
                            ? "border-butter bg-butter font-semibold text-butter-ink"
                            : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {studio.backdropMode === "mesh" && (
                  <div className="grid grid-cols-2 gap-1.5">
                    {STUDIO_MESH_BACKDROPS.map((bg) => (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() =>
                          setStudio((prev) => ({
                            ...prev,
                            meshBackdropId: bg.id,
                          }))
                        }
                        className={`flex flex-col items-start gap-1.5 rounded-[5px] border p-1.5 text-[10.5px] transition-colors ${
                          studio.meshBackdropId === bg.id
                            ? "border-butter bg-surface-elevated text-ink"
                            : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                        }`}
                      >
                        <span
                          className="h-7 w-full rounded-[3px] border border-white/10"
                          style={{ background: bg.previewCss }}
                        />
                        <span className="truncate font-medium">{bg.label}</span>
                      </button>
                    ))}
                  </div>
                )}

                {studio.backdropMode === "solid" && (
                  <div className="space-y-3 rounded-[5px] border border-hairline bg-canvas p-3">
                    <div className="flex flex-wrap gap-2">
                      {SOLID_BACKDROP_SWATCHES.map((sw) => (
                        <button
                          key={sw.hex}
                          type="button"
                          title={sw.label}
                          onClick={() =>
                            setStudio((prev) => ({
                              ...prev,
                              solidColor: sw.hex,
                            }))
                          }
                          className={`h-7 w-7 rounded-full border-2 transition-transform hover:scale-105 ${
                            studio.solidColor.toLowerCase() ===
                            sw.hex.toLowerCase()
                              ? "border-butter"
                              : "border-white/20"
                          }`}
                          style={{ backgroundColor: sw.hex }}
                        />
                      ))}
                    </div>
                    <label className="flex items-center justify-between text-[12px] text-ink-muted">
                      <span>Custom Hex Color</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px]">
                          {studio.solidColor}
                        </span>
                        <input
                          type="color"
                          value={studio.solidColor}
                          onChange={(e) =>
                            setStudio((prev) => ({
                              ...prev,
                              solidColor: e.target.value,
                            }))
                          }
                          className="h-6 w-9 cursor-pointer rounded border border-hairline bg-transparent"
                        />
                      </div>
                    </label>
                  </div>
                )}

                {studio.backdropMode === "transparent" && (
                  <p className="rounded-[5px] border border-hairline bg-canvas px-3 py-2.5 text-[11.5px] text-ink-muted">
                    Transparent alpha mode preserves clean edges &amp; soft shadow
                    for PNG stills and WebM compositing in Premiere, DaVinci
                    Resolve, or CapCut. (H.264 MP4 composites over obsidian.)
                  </p>
                )}

                {studio.backdropMode === "image" && (
                  <div className="space-y-3 rounded-[5px] border border-hairline bg-canvas p-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => bgInputRef.current?.click()}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[4px] border border-hairline-strong bg-surface py-1.5 text-[11.5px] font-medium text-ink hover:border-butter"
                      >
                        <ImagePlus size={13} />
                        <span className="max-w-[160px] truncate">
                          {backdropAsset
                            ? backdropAsset.name
                            : "Upload backdrop image"}
                        </span>
                      </button>
                      {backdropAsset && (
                        <button
                          type="button"
                          onClick={() => {
                            disposeBackdropAsset(backdropAsset);
                            setBackdropAsset(null);
                          }}
                          className="rounded border border-hairline p-1.5 text-ink-muted hover:text-ink"
                          title="Clear backdrop image"
                        >
                          <X size={12} />
                        </button>
                      )}
                      <input
                        ref={bgInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void loadBackdropFile(f);
                          e.target.value = "";
                        }}
                      />
                    </div>

                    <div>
                      <div className="mb-1 flex justify-between text-[11.5px]">
                        <span className="text-ink-muted">Backdrop Blur</span>
                        <span className="font-mono tabular-nums text-butter">
                          {studio.bgBlur}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={24}
                        step={2}
                        value={studio.bgBlur}
                        onChange={(e) =>
                          setStudio((prev) => ({
                            ...prev,
                            bgBlur: Number(e.target.value),
                          }))
                        }
                        className="w-full"
                      />
                    </div>

                    <div>
                      <div className="mb-1 flex justify-between text-[11.5px]">
                        <span className="text-ink-muted">Dim Overlay</span>
                        <span className="font-mono tabular-nums text-butter">
                          {Math.round(studio.bgDim * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={0.7}
                        step={0.05}
                        value={studio.bgDim}
                        onChange={(e) =>
                          setStudio((prev) => ({
                            ...prev,
                            bgDim: Number(e.target.value),
                          }))
                        }
                        className="w-full"
                      />
                    </div>
                  </div>
                )}

                {/* Studio Lighting & Atmosphere */}
                <div className="space-y-3 border-t border-hairline pt-3.5">
                  <span className="block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                    Lighting &amp; Atmosphere
                  </span>

                  <div>
                    <div className="mb-1 flex justify-between text-[12px]">
                      <span className="text-ink-muted">Studio Shadow Softness</span>
                      <span className="font-mono tabular-nums text-butter">
                        {Math.round(studio.shadowSoftness * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={studio.shadowSoftness}
                      onChange={(e) =>
                        setStudio((prev) => ({
                          ...prev,
                          shadowSoftness: Number(e.target.value),
                        }))
                      }
                      className="w-full"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-[12px]">
                      <span className="text-ink-muted">Glass Reflection Sheen</span>
                      <span className="font-mono tabular-nums text-butter">
                        {Math.round(studio.sheenIntensity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={studio.sheenIntensity}
                      onChange={(e) =>
                        setStudio((prev) => ({
                          ...prev,
                          sheenIntensity: Number(e.target.value),
                        }))
                      }
                      className="w-full"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-[12px]">
                      <span className="text-ink-muted">Subtle Film Grain</span>
                      <span className="font-mono tabular-nums text-butter">
                        {Math.round(studio.filmGrain * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={studio.filmGrain}
                      onChange={(e) =>
                        setStudio((prev) => ({
                          ...prev,
                          filmGrain: Number(e.target.value),
                        }))
                      }
                      className="w-full"
                    />
                  </div>
                </div>
              </>
            )}

            {/* TAB 4: ANIMATED LAUNCH TITLE OVERLAY */}
            {activeTab === "title" && (
              <>
                <div className="flex items-center justify-between">
                  <div>
                    <span className="block text-[12px] font-semibold text-ink">
                      Launch Title Overlay
                    </span>
                    <span className="text-[11px] text-ink-muted">
                      Animated kicker pill, headline &amp; subtitle
                    </span>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-[12px]">
                    <input
                      type="checkbox"
                      checked={studio.overlay.enabled}
                      onChange={(e) =>
                        setStudio((prev) => ({
                          ...prev,
                          overlay: {
                            ...prev.overlay,
                            enabled: e.target.checked,
                          },
                        }))
                      }
                      className="h-4 w-4 cursor-pointer"
                    />
                    <span className="font-medium text-ink">
                      {studio.overlay.enabled ? "On" : "Off"}
                    </span>
                  </label>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <label className="mb-1 block text-[11px] text-ink-muted">
                      Kicker Pill
                    </label>
                    <input
                      type="text"
                      value={studio.overlay.kicker}
                      onChange={(e) =>
                        setStudio((prev) => ({
                          ...prev,
                          overlay: {
                            ...prev.overlay,
                            enabled: true,
                            kicker: e.target.value,
                          },
                        }))
                      }
                      placeholder="INTRODUCING V2.0"
                      className="w-full rounded-[4px] border border-hairline-strong bg-canvas px-2.5 py-1.5 font-mono text-[12px] text-ink outline-none focus:border-butter"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] text-ink-muted">
                      Launch Headline
                    </label>
                    <input
                      type="text"
                      value={studio.overlay.headline}
                      onChange={(e) =>
                        setStudio((prev) => ({
                          ...prev,
                          overlay: {
                            ...prev.overlay,
                            enabled: true,
                            headline: e.target.value,
                          },
                        }))
                      }
                      placeholder="Built for keynote launches."
                      className="w-full rounded-[4px] border border-hairline-strong bg-canvas px-2.5 py-1.5 text-[12px] text-ink outline-none focus:border-butter"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] text-ink-muted">
                      Subtitle
                    </label>
                    <input
                      type="text"
                      value={studio.overlay.subtitle}
                      onChange={(e) =>
                        setStudio((prev) => ({
                          ...prev,
                          overlay: {
                            ...prev.overlay,
                            enabled: true,
                            subtitle: e.target.value,
                          },
                        }))
                      }
                      placeholder="Optional launch subtitle…"
                      className="w-full rounded-[4px] border border-hairline-strong bg-canvas px-2.5 py-1.5 text-[12px] text-ink outline-none focus:border-butter"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 border-t border-hairline pt-3">
                  <div>
                    <label className="mb-1.5 block text-[11px] text-ink-muted">
                      Placement
                    </label>
                    <div className="grid grid-cols-2 gap-1">
                      {(["top", "bottom"] as const).map((pos) => (
                        <button
                          key={pos}
                          type="button"
                          onClick={() =>
                            setStudio((prev) => ({
                              ...prev,
                              overlay: { ...prev.overlay, position: pos },
                            }))
                          }
                          className={`rounded-[4px] border py-1 text-[11px] capitalize transition-colors ${
                            studio.overlay.position === pos
                              ? "border-butter bg-butter font-semibold text-butter-ink"
                              : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                          }`}
                        >
                          {pos}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[11px] text-ink-muted">
                      Text Tone
                    </label>
                    <div className="grid grid-cols-3 gap-1">
                      {(["auto", "light", "dark"] as const).map((tone) => (
                        <button
                          key={tone}
                          type="button"
                          onClick={() =>
                            setStudio((prev) => ({
                              ...prev,
                              overlay: { ...prev.overlay, tone },
                            }))
                          }
                          className={`rounded-[4px] border py-1 text-[10.5px] capitalize transition-colors ${
                            studio.overlay.tone === tone
                              ? "border-butter bg-surface-elevated font-semibold text-ink"
                              : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                          }`}
                        >
                          {tone}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-[11.5px]">
                    <span className="text-ink-muted">Entrance Delay</span>
                    <span className="font-mono tabular-nums text-butter">
                      {studio.overlay.revealDelaySec.toFixed(2)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={2.5}
                    step={0.05}
                    value={studio.overlay.revealDelaySec}
                    onChange={(e) =>
                      setStudio((prev) => ({
                        ...prev,
                        overlay: {
                          ...prev.overlay,
                          revealDelaySec: Number(e.target.value),
                        },
                      }))
                    }
                    className="w-full"
                  />
                </div>
              </>
            )}
          </div>

          {/* Export Studio Card */}
          <div className="space-y-3 rounded-[6px] border border-hairline bg-surface p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                Export Studio
              </span>
              <span className="font-mono text-[10.5px] text-ink-muted">
                {exportDims.width}×{exportDims.height} · {studio.durationSec.toFixed(1)}s
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="mb-1 block text-[10.5px] text-ink-subtle">
                  Frame Rate
                </span>
                <div className="grid grid-cols-2 gap-1">
                  {([30, 60] as ExportFps[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      disabled={isBusy}
                      onClick={() => setStudio((prev) => ({ ...prev, fps: f }))}
                      className={`rounded-[4px] border py-1 font-mono text-[11px] transition-colors ${
                        studio.fps === f
                          ? "border-butter bg-butter font-semibold text-butter-ink"
                          : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                      }`}
                    >
                      {f}fps
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="mb-1 block text-[10.5px] text-ink-subtle">
                  Bitrate
                </span>
                <div className="grid grid-cols-2 gap-1">
                  {(
                    [
                      { id: "balanced", label: "Web" },
                      { id: "studio", label: "Studio" },
                    ] as Array<{ id: ExportQuality; label: string }>
                  ).map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        setStudio((prev) => ({ ...prev, quality: q.id }))
                      }
                      className={`rounded-[4px] border py-1 text-[11px] font-medium transition-colors ${
                        studio.quality === q.id
                          ? "border-butter bg-surface-elevated font-semibold text-ink"
                          : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                      }`}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Progress Bar during export */}
            {exportProgress && (
              <div className="space-y-1.5 rounded-[5px] border border-hairline-strong bg-canvas p-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-ink">
                    {exportProgress.detail}
                  </span>
                  <span className="font-mono tabular-nums text-butter">
                    {Math.round(exportProgress.percent)}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-surface-elevated">
                  <div
                    className="h-full rounded-full bg-butter transition-[width] duration-100"
                    style={{ width: `${Math.min(100, exportProgress.percent)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Primary Video Export + Cancel */}
            <div className="flex gap-2">
              {exportProgress ? (
                <button
                  type="button"
                  onClick={handleCancelExport}
                  className="flex flex-1 items-center justify-center gap-2 rounded-[5px] border border-butter bg-surface-elevated px-4 py-2.5 text-[13px] font-semibold text-butter transition-colors hover:bg-surface-hover"
                >
                  <Square size={13} />
                  <span>Cancel Export</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleExportVideo()}
                  className="flex flex-1 items-center justify-center gap-2 rounded-[5px] bg-butter px-4 py-2.5 text-[13px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover active:scale-[0.99] disabled:opacity-50"
                >
                  <Film size={14} />
                  <span>Export {studio.fps}fps MP4 Video</span>
                </button>
              )}
            </div>

            {/* 1-Click 2K / 4K PNG Still Exports */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleExportStill("2k")}
                className="inline-flex items-center justify-center gap-1.5 rounded-[4px] border border-hairline-strong bg-canvas py-2 text-[11.5px] font-medium text-ink transition-colors hover:border-butter hover:bg-surface-hover disabled:opacity-45"
              >
                <Camera size={12} />
                <span>
                  {exportingStill === "2k" ? "Rendering…" : "2K PNG Still"}
                </span>
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleExportStill("4k")}
                className="inline-flex items-center justify-center gap-1.5 rounded-[4px] border border-hairline-strong bg-canvas py-2 text-[11.5px] font-medium text-ink transition-colors hover:border-butter hover:bg-surface-hover disabled:opacity-45"
              >
                <Download size={12} />
                <span>
                  {exportingStill === "4k" ? "Rendering…" : "4K PNG Still"}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Hero 3D Stage & Interactive Timeline (8 cols) */}
        <div className="flex flex-col overflow-hidden rounded-[6px] border border-hairline bg-surface lg:col-span-8">
          {/* Stage Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-4 py-2.5 text-[11px] text-ink-muted">
            <div className="flex min-w-0 items-center gap-2">
              <Sparkles size={13} className="shrink-0 text-butter" />
              <span className="truncate font-mono">
                {mediaAsset
                  ? `${mediaAsset.name} (${mediaAsset.kind})`
                  : "Built-In Animated Demo UI — drag canvas to orbit 3D camera"}
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="hidden font-mono text-[10.5px] tabular-nums text-ink-subtle xl:inline">
                X {currentPose.rotX.toFixed(0)}° · Y {currentPose.rotY.toFixed(0)}° ·{" "}
                {Math.round(currentPose.scale * 100)}%
              </span>
              <kbd className="kbd-chip hidden items-center gap-1 rounded px-1.5 py-0.5 text-[10px] sm:inline-flex">
                <ClipboardPaste size={10} />
                <span>⌘V</span>
              </kbd>
              <span className="font-mono tabular-nums text-sage">
                {exportDims.width}×{exportDims.height}
              </span>
            </div>
          </div>

          {/* Interactive 3D Viewport */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFile(true);
            }}
            onDragLeave={() => setIsDraggingFile(false)}
            onDrop={handleStageDrop}
            className={`relative flex min-h-[430px] flex-1 items-center justify-center bg-canvas bg-dot-grid p-4 transition-colors sm:min-h-[500px] sm:p-6 ${
              isDraggingFile ? "ring-2 ring-inset ring-butter" : ""
            }`}
          >
            <div
              className="relative flex max-h-[560px] max-w-full items-center justify-center overflow-hidden rounded-[6px] border border-hairline-strong shadow-2xl"
              style={
                studio.backdropMode === "transparent"
                  ? {
                      backgroundImage:
                        "linear-gradient(45deg, rgba(128,128,128,0.16) 25%, transparent 25%), linear-gradient(-45deg, rgba(128,128,128,0.16) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(128,128,128,0.16) 75%), linear-gradient(-45deg, transparent 75%, rgba(128,128,128,0.16) 75%)",
                      backgroundSize: "18px 18px",
                      backgroundPosition: "0 0, 0 9px, 9px -9px, -9px 0px",
                    }
                  : undefined
              }
            >
              <canvas
                ref={canvasRef}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                onPointerCancel={handleCanvasPointerUp}
                onWheel={handleCanvasWheel}
                onDoubleClick={() => setManualPose(null)}
                className={`block max-h-[540px] max-w-full select-none object-contain touch-none ${
                  isOrbiting ? "cursor-grabbing" : "cursor-grab"
                }`}
                style={{
                  aspectRatio: studio.aspect.replace(":", " / "),
                }}
              />

              {/* Subtle Interactive Orbit HUD Pill */}
              <div className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-full border border-white/10 bg-black/55 px-2.5 py-1 font-mono text-[10px] text-white/80 backdrop-blur-sm">
                {manualPose
                  ? "Manual 3D Orbit · Save as Start / Mid / End Pose"
                  : "Drag to orbit · Shift+Drag pan · Scroll zoom"}
              </div>
            </div>

            {isDraggingFile && (
              <div className="pointer-events-none absolute inset-3 flex items-center justify-center rounded-[6px] border border-dashed border-butter bg-canvas/90 text-[13px] font-semibold text-butter">
                Drop PNG/JPG screenshot or MP4/WebM video onto 3D screen
              </div>
            )}
          </div>

          {/* Interactive Timeline & Keyframe Bar */}
          <div className="space-y-3 border-t border-hairline bg-surface p-4">
            {/* Scrubber Track with Keyframe Diamonds */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-ink-muted">
                  Camera Keyframe Timeline
                  {studio.presetId === "custom" ? " (Custom)" : ""}
                </span>
                <span className="font-mono tabular-nums text-ink">
                  {formatSeconds(playheadSec)} / {formatSeconds(studio.durationSec)}
                </span>
              </div>

              <div className="relative pt-1">
                {/* Keyframe markers */}
                <div className="pointer-events-none relative mb-1.5 h-3 w-full">
                  {keyframes.map((kf, idx) => {
                    const pct =
                      studio.durationSec > 0
                        ? clamp((kf.timeSec / studio.durationSec) * 100, 0, 100)
                        : 0;
                    const activeNear =
                      Math.abs(kf.timeSec - playheadSec) <
                      studio.durationSec * 0.04;
                    return (
                      <span
                        key={`${kf.timeSec}-${idx}`}
                        className={`absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border transition-colors ${
                          activeNear
                            ? "border-butter bg-butter"
                            : "border-hairline-strong bg-surface-elevated"
                        }`}
                        style={{ left: `${pct}%` }}
                      />
                    );
                  })}
                </div>

                <input
                  type="range"
                  aria-label="Scrub 3D camera timeline"
                  min={0}
                  max={studio.durationSec}
                  step={0.01}
                  value={Math.min(playheadSec, studio.durationSec)}
                  onChange={(e) => {
                    setIsPlaying(false);
                    seekPlayhead(Number(e.target.value));
                  }}
                  className="w-full cursor-pointer"
                />
              </div>
            </div>

            {/* Playback Transport + Custom Keyframe Pose Capture */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="inline-flex items-center gap-1.5 rounded-[5px] bg-butter px-3 py-1.5 text-[12px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover"
                >
                  {isPlaying && !manualPose ? (
                    <Pause size={13} />
                  ) : (
                    <Play size={13} />
                  )}
                  <span>{isPlaying && !manualPose ? "Pause" : "Play"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => seekPlayhead(0)}
                  className="inline-flex items-center gap-1 rounded-[5px] border border-hairline bg-canvas px-2.5 py-1.5 text-[11.5px] font-medium text-ink-muted hover:border-hairline-strong hover:text-ink"
                  title="Rewind to start"
                >
                  <RotateCcw size={12} />
                  <span>0s</span>
                </button>

                <button
                  type="button"
                  onClick={() => setLooping((prev) => !prev)}
                  className={`inline-flex items-center gap-1 rounded-[5px] border px-2.5 py-1.5 text-[11.5px] font-medium transition-colors ${
                    looping
                      ? "border-butter bg-surface-elevated text-ink"
                      : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                  }`}
                  title="Toggle loop playback"
                >
                  <Repeat size={12} />
                  <span>Loop</span>
                </button>
              </div>

              {/* 1-Click Custom Pose Keyframe Capture Buttons */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { slot: 0 as const, label: "Set Start Pose" },
                    { slot: 1 as const, label: "Set Mid Pose" },
                    { slot: 2 as const, label: "Set End Pose" },
                  ] as const
                ).map((item) => {
                  const flashed = savedPoseFlash === item.slot;
                  return (
                    <button
                      key={item.slot}
                      type="button"
                      onClick={() => handleSetCustomPoseSlot(item.slot)}
                      className={`inline-flex items-center gap-1 rounded-[5px] border px-2.5 py-1.5 text-[11.5px] font-medium transition-colors ${
                        flashed
                          ? "border-sage-border bg-sage-bg text-sage"
                          : "border-hairline-strong bg-canvas text-ink hover:border-butter hover:bg-surface-hover"
                      }`}
                    >
                      {flashed && <Check size={12} />}
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
