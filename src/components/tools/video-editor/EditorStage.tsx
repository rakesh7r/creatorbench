"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Crosshair,
  Move,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  ZoomIn,
} from "lucide-react";
import {
  formatStageTimecode,
  getScreenCardRect,
  getStageDimensions,
  getWebcamStageRect,
  isPointInRect,
  isVideoFrameReady,
  renderEditorStageFrame,
} from "@/lib/video-editor/stage-renderer";
import type {
  BackdropConfig,
  EditorAspectRatio,
  SubtitleStyleConfig,
  WebcamOverlayConfig,
} from "@/types/video-editor";

export interface EditorStageProps {
  screenVideo: HTMLVideoElement | null;
  webcamVideo: HTMLVideoElement | null;
  bgImage: HTMLImageElement | null;
  aspect: EditorAspectRatio;
  backdrop: BackdropConfig;
  webcam: WebcamOverlayConfig;
  zoomState: { scale: number; targetX: number; targetY: number };
  activeSubtitleText: string;
  subtitleStyle: SubtitleStyleConfig;
  isPlaying: boolean;
  currentTime: number;
  totalDuration: number;
  pickingZoomTarget: boolean;
  onTogglePlay: () => void;
  onStepTime: (deltaSec: number) => void;
  onChangeAspect: (aspect: EditorAspectRatio) => void;
  onChangeWebcam: (next: WebcamOverlayConfig) => void;
  onPickZoomTarget: (targetX: number, targetY: number) => void;
}

const ASPECT_OPTIONS: { id: EditorAspectRatio; label: string }[] = [
  { id: "16:9", label: "16:9" },
  { id: "9:16", label: "9:16" },
  { id: "1:1", label: "1:1" },
];

interface StageRenderSnapshot {
  width: number;
  height: number;
  aspect: EditorAspectRatio;
  screenVideo: HTMLVideoElement | null;
  webcamVideo: HTMLVideoElement | null;
  bgImage: HTMLImageElement | null;
  backdrop: BackdropConfig;
  webcam: WebcamOverlayConfig;
  zoomState: { scale: number; targetX: number; targetY: number };
  activeSubtitleText: string;
  subtitleStyle: SubtitleStyleConfig;
  highlightWebcam: boolean;
  isDraggingWebcam: boolean;
  zoomCrosshair: { x: number; y: number } | null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function EditorStage({
  screenVideo,
  webcamVideo,
  bgImage,
  aspect,
  backdrop,
  webcam,
  zoomState,
  activeSubtitleText,
  subtitleStyle,
  isPlaying,
  currentTime,
  totalDuration,
  pickingZoomTarget,
  onTogglePlay,
  onStepTime,
  onChangeAspect,
  onChangeWebcam,
  onPickZoomTarget,
}: EditorStageProps) {
  const dims = getStageDimensions(aspect, "720p");

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragOffsetRef = useRef<{ dx: number; dy: number } | null>(null);
  const crosshairRef = useRef<{ x: number; y: number } | null>(null);

  const [isHoveringWebcam, setIsHoveringWebcam] = useState(false);
  const [isDraggingWebcam, setIsDraggingWebcam] = useState(false);

  const snapshotRef = useRef<StageRenderSnapshot>({
    width: dims.width,
    height: dims.height,
    aspect,
    screenVideo,
    webcamVideo,
    bgImage,
    backdrop,
    webcam,
    zoomState,
    activeSubtitleText,
    subtitleStyle,
    highlightWebcam: false,
    isDraggingWebcam: false,
    zoomCrosshair: null,
  });

  // Sync latest render snapshot without restarting the 60fps compositor loop
  useEffect(() => {
    snapshotRef.current = {
      width: dims.width,
      height: dims.height,
      aspect,
      screenVideo,
      webcamVideo,
      bgImage,
      backdrop,
      webcam,
      zoomState,
      activeSubtitleText,
      subtitleStyle,
      highlightWebcam: isHoveringWebcam && !pickingZoomTarget,
      isDraggingWebcam,
      zoomCrosshair: pickingZoomTarget ? crosshairRef.current : null,
    };
  }, [
    dims.width,
    dims.height,
    aspect,
    screenVideo,
    webcamVideo,
    bgImage,
    backdrop,
    webcam,
    zoomState,
    activeSubtitleText,
    subtitleStyle,
    isHoveringWebcam,
    isDraggingWebcam,
    pickingZoomTarget,
  ]);

  // Continuous 60fps canvas compositor loop
  useEffect(() => {
    let rafId = 0;

    const renderLoop = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const snap = snapshotRef.current;
        if (canvas.width !== snap.width || canvas.height !== snap.height) {
          canvas.width = snap.width;
          canvas.height = snap.height;
        }
        const ctx = canvas.getContext("2d");
        if (ctx) {
          renderEditorStageFrame(ctx, {
            width: snap.width,
            height: snap.height,
            aspect: snap.aspect,
            screenVideo: snap.screenVideo,
            webcamVideo: snap.webcamVideo,
            bgImage: snap.bgImage,
            backdrop: snap.backdrop,
            webcam: snap.webcam,
            zoomScale: snap.zoomState.scale,
            zoomTargetX: snap.zoomState.targetX,
            zoomTargetY: snap.zoomState.targetY,
            activeSubtitleText: snap.activeSubtitleText,
            subtitleStyle: snap.subtitleStyle,
            highlightWebcam: snap.highlightWebcam,
            isDraggingWebcam: snap.isDraggingWebcam,
            zoomCrosshair: snap.zoomCrosshair,
          });
        }
      }
      rafId = window.requestAnimationFrame(renderLoop);
    };

    rafId = window.requestAnimationFrame(renderLoop);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  const getCanvasPoint = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const bounds = canvas.getBoundingClientRect();
      if (bounds.width <= 0 || bounds.height <= 0) return null;
      const x = ((event.clientX - bounds.left) / bounds.width) * dims.width;
      const y = ((event.clientY - bounds.top) / bounds.height) * dims.height;
      return { x, y };
    },
    [dims.width, dims.height]
  );

  const canDragWebcam = webcam.enabled && isVideoFrameReady(webcamVideo);

  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      const pt = getCanvasPoint(event);
      if (!pt) return;

      // 1. Click-to-Zoom crosshair mode takes priority
      if (pickingZoomTarget) {
        const card = getScreenCardRect(
          dims.width,
          dims.height,
          backdrop,
          screenVideo
        );
        const targetX = round3(
          clamp((pt.x - card.x) / Math.max(1, card.w), 0, 1)
        );
        const targetY = round3(
          clamp((pt.y - card.y) / Math.max(1, card.h), 0, 1)
        );
        crosshairRef.current = null;
        snapshotRef.current.zoomCrosshair = null;
        onPickZoomTarget(targetX, targetY);
        return;
      }

      // 2. Hit-test webcam overlay for direct stage dragging
      if (canDragWebcam) {
        const rect = getWebcamStageRect(dims.width, dims.height, webcam);
        if (isPointInRect(pt.x, pt.y, rect)) {
          event.currentTarget.setPointerCapture(event.pointerId);
          dragOffsetRef.current = {
            dx: pt.x - (rect.x + rect.w / 2),
            dy: pt.y - (rect.y + rect.h / 2),
          };
          setIsDraggingWebcam(true);
          setIsHoveringWebcam(true);
        }
      }
    },
    [
      getCanvasPoint,
      pickingZoomTarget,
      dims.width,
      dims.height,
      backdrop,
      screenVideo,
      onPickZoomTarget,
      canDragWebcam,
      webcam,
    ]
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      const pt = getCanvasPoint(event);
      if (!pt) return;

      if (pickingZoomTarget) {
        crosshairRef.current = pt;
        snapshotRef.current.zoomCrosshair = pt;
        return;
      }

      if (isDraggingWebcam && dragOffsetRef.current) {
        const rect = getWebcamStageRect(dims.width, dims.height, webcam);
        const halfW = rect.w / 2;
        const halfH = rect.h / 2;
        const nextCenterX = clamp(
          pt.x - dragOffsetRef.current.dx,
          halfW,
          Math.max(halfW, dims.width - halfW)
        );
        const nextCenterY = clamp(
          pt.y - dragOffsetRef.current.dy,
          halfH,
          Math.max(halfH, dims.height - halfH)
        );
        onChangeWebcam({
          ...webcam,
          x: round3(nextCenterX / dims.width),
          y: round3(nextCenterY / dims.height),
        });
        return;
      }

      if (canDragWebcam) {
        const rect = getWebcamStageRect(dims.width, dims.height, webcam);
        const inside = isPointInRect(pt.x, pt.y, rect);
        if (inside !== isHoveringWebcam) {
          setIsHoveringWebcam(inside);
        }
      } else if (isHoveringWebcam) {
        setIsHoveringWebcam(false);
      }
    },
    [
      getCanvasPoint,
      pickingZoomTarget,
      isDraggingWebcam,
      dims.width,
      dims.height,
      webcam,
      onChangeWebcam,
      canDragWebcam,
      isHoveringWebcam,
    ]
  );

  const endWebcamDrag = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      if (isDraggingWebcam) {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
        dragOffsetRef.current = null;
        setIsDraggingWebcam(false);
      }
    },
    [isDraggingWebcam]
  );

  const handlePointerLeave = useCallback(() => {
    crosshairRef.current = null;
    snapshotRef.current.zoomCrosshair = null;
    if (!isDraggingWebcam) {
      setIsHoveringWebcam(false);
    }
  }, [isDraggingWebcam]);

  const canvasCursorClass = pickingZoomTarget
    ? "cursor-crosshair"
    : isDraggingWebcam
      ? "cursor-grabbing"
      : isHoveringWebcam
        ? "cursor-grab"
        : "cursor-default";

  const isZoomActive = zoomState.scale > 1.01;

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-hairline bg-surface">
      {/* Interactive Stage Viewport */}
      <div className="relative flex min-h-[260px] flex-1 items-center justify-center overflow-hidden bg-canvas bg-dot-grid p-3 sm:p-5">
        {/* Contextual Mode Indicator */}
        {pickingZoomTarget && (
          <div className="pointer-events-none absolute top-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-butter/40 bg-butter px-3 py-1 text-xs font-medium text-butter-ink shadow-lg">
            <Crosshair className="h-3.5 w-3.5" />
            <span>Click anywhere on the video to set zoom target</span>
          </div>
        )}

        {!pickingZoomTarget && isDraggingWebcam && (
          <div className="pointer-events-none absolute top-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-hairline-strong bg-surface-elevated/95 px-3 py-1 text-xs font-medium text-ink shadow-lg backdrop-blur-sm">
            <Move className="h-3.5 w-3.5 text-butter" />
            <span className="font-mono tabular-nums">
              {Math.round(webcam.x * 100)}%, {Math.round(webcam.y * 100)}%
            </span>
          </div>
        )}

        <canvas
          ref={canvasRef}
          width={dims.width}
          height={dims.height}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endWebcamDrag}
          onPointerCancel={endWebcamDrag}
          onPointerLeave={handlePointerLeave}
          style={{ aspectRatio: `${dims.width} / ${dims.height}` }}
          className={`block max-h-[62vh] max-w-full h-auto w-auto rounded-lg border border-hairline shadow-2xl touch-none select-none transition-shadow duration-150 ${canvasCursorClass} ${
            pickingZoomTarget ? "ring-2 ring-butter/60" : ""
          }`}
          aria-label="Interactive video editor stage"
        />
      </div>

      {/* Transport & Aspect Footer Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline bg-surface px-3 py-2.5 sm:px-4">
        {/* Transport Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onStepTime(-5)}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-hairline bg-canvas px-2.5 text-xs font-medium text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink"
            title="Skip back 5 seconds"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>-5s</span>
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-butter px-3.5 text-xs font-semibold text-butter-ink transition-colors hover:bg-butter-hover"
            aria-label={isPlaying ? "Pause playback" : "Play video"}
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5 fill-current" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Play</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onStepTime(5)}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-hairline bg-canvas px-2.5 text-xs font-medium text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink"
            title="Skip forward 5 seconds"
          >
            <span>+5s</span>
            <RotateCw className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Timecode & Active Zoom Readout */}
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5 rounded-md border border-hairline bg-canvas px-2.5 py-1 font-mono text-xs tabular-nums">
            <span className="font-medium text-ink">
              {formatStageTimecode(currentTime)}
            </span>
            <span className="text-ink-subtle">/</span>
            <span className="text-ink-muted">
              {formatStageTimecode(totalDuration)}
            </span>
          </div>

          {isZoomActive && (
            <div className="inline-flex items-center gap-1 rounded-md border border-sage-border bg-sage-bg px-2 py-1 font-mono text-[11px] font-medium tabular-nums text-sage">
              <ZoomIn className="h-3 w-3" />
              <span>{zoomState.scale.toFixed(2)}×</span>
            </div>
          )}
        </div>

        {/* Aspect Ratio Switcher */}
        <div
          className="inline-flex items-center rounded-md border border-hairline bg-canvas p-0.5"
          role="group"
          aria-label="Stage aspect ratio"
        >
          {ASPECT_OPTIONS.map((option) => {
            const active = aspect === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onChangeAspect(option.id)}
                className={`rounded px-2.5 py-1 font-mono text-xs font-medium transition-colors ${
                  active
                    ? "bg-butter text-butter-ink shadow-xs"
                    : "text-ink-muted hover:text-ink"
                }`}
                aria-pressed={active}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default EditorStage;
