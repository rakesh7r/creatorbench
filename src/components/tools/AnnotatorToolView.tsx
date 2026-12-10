"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Copy,
  Download,
  Droplets,
  Grid2x2,
  Hash,
  MessageSquare,
  PenTool,
  Redo2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import {
  ANNOTATOR_COLORS,
  ANNOTATOR_TOOLS,
  copyPngBlobToClipboard,
  createAnnotationId,
  createSampleScreenshotFile,
  exportAnnotatedPng,
  getNextStepNumber,
  loadImageFromFile,
  normalizeRect,
  renderAnnotatedCanvas,
  type AnnotationObject,
  type AnnotatorToolMode,
} from "@/lib/annotator-studio";
import type { IncomingPayload } from "@/types/workbench";

interface AnnotatorToolViewProps {
  incomingPayload: IncomingPayload | null;
  onRunComplete: () => void;
}

interface AnnotationHistory {
  past: AnnotationObject[][];
  present: AnnotationObject[];
  future: AnnotationObject[][];
}

interface PendingCallout {
  x: number;
  y: number;
  pctX: number;
  pctY: number;
  text: string;
}

const EMPTY_HISTORY: AnnotationHistory = {
  past: [],
  present: [],
  future: [],
};

function ToolModeIcon({ mode, size = 13 }: { mode: AnnotatorToolMode; size?: number }) {
  switch (mode) {
    case "pixelate":
      return <Grid2x2 size={size} strokeWidth={1.9} />;
    case "blur":
      return <Droplets size={size} strokeWidth={1.9} />;
    case "redact":
      return <ShieldAlert size={size} strokeWidth={1.9} />;
    case "arrow":
      return <ArrowUpRight size={size} strokeWidth={1.9} />;
    case "rect":
      return <Square size={size} strokeWidth={1.9} />;
    case "step":
      return <Hash size={size} strokeWidth={1.9} />;
    case "callout":
      return <MessageSquare size={size} strokeWidth={1.9} />;
  }
}

function getAnnotationLabel(ann: AnnotationObject): string {
  switch (ann.type) {
    case "pixelate":
      return `Pixelate (${ann.blockSize}px)`;
    case "blur":
      return `Blur (${ann.blurRadius}px)`;
    case "redact":
      return "Solid Redact Bar";
    case "arrow":
      return "Arrow";
    case "rect":
      return "Highlight Box";
    case "step":
      return `Step #${ann.stepNumber}`;
    case "callout":
      return `Pill "${ann.text}"`;
  }
}

export function AnnotatorToolView({
  incomingPayload,
  onRunComplete,
}: AnnotatorToolViewProps) {
  const [file, setFile] = useState<File | null>(() =>
    incomingPayload?.kind === "image" && incomingPayload.file
      ? incomingPayload.file
      : null
  );
  const [decodedImage, setDecodedImage] = useState<{
    file: File;
    img: HTMLImageElement;
  } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const sourceImage =
    file && decodedImage && decodedImage.file === file ? decodedImage.img : null;

  const [activeTool, setActiveTool] = useState<AnnotatorToolMode>("pixelate");
  const [color, setColor] = useState<string>(ANNOTATOR_COLORS[0].hex);
  const [strokeWidth, setStrokeWidth] = useState<number>(5);
  const [blockSize, setBlockSize] = useState<number>(14);

  const [history, setHistory] = useState<AnnotationHistory>(EMPTY_HISTORY);
  const [draftAnnotation, setDraftAnnotation] =
    useState<AnnotationObject | null>(null);
  const [pendingCallout, setPendingCallout] = useState<PendingCallout | null>(
    null
  );

  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [copyStatus, setCopyStatus] = useState<
    "idle" | "copied" | "unsupported"
  >("idle");
  const [loadingSample, setLoadingSample] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const calloutInputRef = useRef<HTMLInputElement>(null);
  const dragStartRef = useRef<{
    x: number;
    y: number;
    pointerId: number;
  } | null>(null);

  const annotations = history.present;
  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;

  const commitAnnotations = useCallback((nextPresent: AnnotationObject[]) => {
    setHistory((prev) => ({
      past: [...prev.past.slice(-49), prev.present],
      present: nextPresent,
      future: [],
    }));
  }, []);

  const handleUndo = useCallback(() => {
    setPendingCallout(null);
    setHistory((prev) => {
      if (prev.past.length === 0) return prev;
      const previous = prev.past[prev.past.length - 1];
      return {
        past: prev.past.slice(0, -1),
        present: previous,
        future: [prev.present, ...prev.future],
      };
    });
  }, []);

  const handleRedo = useCallback(() => {
    setPendingCallout(null);
    setHistory((prev) => {
      if (prev.future.length === 0) return prev;
      const [next, ...rest] = prev.future;
      return {
        past: [...prev.past, prev.present],
        present: next,
        future: rest,
      };
    });
  }, []);

  const handleDeleteLast = useCallback(() => {
    setHistory((prev) => {
      if (prev.present.length === 0) return prev;
      return {
        past: [...prev.past.slice(-49), prev.present],
        present: prev.present.slice(0, -1),
        future: [],
      };
    });
  }, []);

  const handleDeleteById = useCallback((id: string) => {
    setHistory((prev) => {
      const filtered = prev.present.filter((item) => item.id !== id);
      if (filtered.length === prev.present.length) return prev;
      return {
        past: [...prev.past.slice(-49), prev.present],
        present: filtered,
        future: [],
      };
    });
  }, []);

  const handleClearAll = useCallback(() => {
    setPendingCallout(null);
    setHistory((prev) => {
      if (prev.present.length === 0) return prev;
      return {
        past: [...prev.past.slice(-49), prev.present],
        present: [],
        future: [],
      };
    });
  }, []);

  const loadNewFile = useCallback((nextFile: File) => {
    setFile(nextFile);
    setHistory(EMPTY_HISTORY);
    setDraftAnnotation(null);
    setPendingCallout(null);
    setLoadError(null);
  }, []);

  const handleLoadSample = useCallback(async () => {
    setLoadingSample(true);
    try {
      const sample = await createSampleScreenshotFile();
      loadNewFile(sample);
    } finally {
      setLoadingSample(false);
    }
  }, [loadNewFile]);

  // Decode image file whenever `file` changes
  useEffect(() => {
    if (!file) return;

    let cancelled = false;
    loadImageFromFile(file)
      .then((img) => {
        if (!cancelled) {
          setDecodedImage({ file, img });
          setLoadError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setDecodedImage(null);
          setLoadError(
            err instanceof Error ? err.message : "Could not load image."
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [file]);

  // Render canvas whenever source image, annotations, or live draft change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !sourceImage) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    renderAnnotatedCanvas(ctx, sourceImage, annotations, draftAnnotation);
  }, [sourceImage, annotations, draftAnnotation]);

  // Auto-focus floating callout input when opened
  useEffect(() => {
    if (pendingCallout) {
      calloutInputRef.current?.focus();
    }
  }, [pendingCallout]);

  // Keyboard shortcuts: ⌘Z undo, ⌘⇧Z redo, Backspace delete last, tool hotkeys
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === "Backspace" || e.key === "Delete") {
        if (annotations.length > 0) {
          e.preventDefault();
          handleDeleteLast();
        }
        return;
      }

      const keyUpper = e.key.toUpperCase();
      const matchedTool = ANNOTATOR_TOOLS.find((t) => t.hotkey === keyUpper);
      if (matchedTool) {
        e.preventDefault();
        setActiveTool(matchedTool.id);
        setPendingCallout(null);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [annotations.length, handleDeleteLast, handleRedo, handleUndo]);

  // Clipboard paste (⌘V) directly inside the annotator
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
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
            loadNewFile(pasted);
            return;
          }
        }
      }
    };

    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [loadNewFile]);

  const getCanvasPoint = (
    clientX: number,
    clientY: number
  ): { x: number; y: number; pctX: number; pctY: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;

    const relX = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const relY = Math.max(0, Math.min(rect.height, clientY - rect.top));
    return {
      x: (relX / rect.width) * canvas.width,
      y: (relY / rect.height) * canvas.height,
      pctX: (relX / rect.width) * 100,
      pctY: (relY / rect.height) * 100,
    };
  };

  const buildDragAnnotation = (
    x1: number,
    y1: number,
    x2: number,
    y2: number
  ): AnnotationObject | null => {
    const id = createAnnotationId();
    const rect = normalizeRect(x1, y1, x2, y2);

    switch (activeTool) {
      case "pixelate":
        return {
          id,
          type: "pixelate",
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          blockSize,
          color,
          strokeWidth,
        };
      case "blur":
        return {
          id,
          type: "blur",
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          blurRadius: Math.max(6, Math.round(blockSize * 0.9)),
          color,
          strokeWidth,
        };
      case "redact":
        return {
          id,
          type: "redact",
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          color,
          strokeWidth,
        };
      case "rect":
        return {
          id,
          type: "rect",
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          color,
          strokeWidth,
        };
      case "arrow":
        return {
          id,
          type: "arrow",
          x1,
          y1,
          x2,
          y2,
          color,
          strokeWidth,
        };
      default:
        return null;
    }
  };

  const commitPendingCallout = () => {
    if (!pendingCallout) return;
    const trimmed = pendingCallout.text.trim();
    if (trimmed) {
      commitAnnotations([
        ...annotations,
        {
          id: createAnnotationId(),
          type: "callout",
          x: pendingCallout.x,
          y: pendingCallout.y,
          text: trimmed,
          color,
          strokeWidth,
        },
      ]);
    }
    setPendingCallout(null);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 || !sourceImage) return;
    const pt = getCanvasPoint(e.clientX, e.clientY);
    if (!pt) return;

    if (pendingCallout) {
      commitPendingCallout();
    }

    if (activeTool === "step") {
      commitAnnotations([
        ...annotations,
        {
          id: createAnnotationId(),
          type: "step",
          x: pt.x,
          y: pt.y,
          stepNumber: getNextStepNumber(annotations),
          color,
          strokeWidth,
        },
      ]);
      return;
    }

    if (activeTool === "callout") {
      setPendingCallout({
        x: pt.x,
        y: pt.y,
        pctX: pt.pctX,
        pctY: pt.pctY,
        text: "",
      });
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = { x: pt.x, y: pt.y, pointerId: e.pointerId };
    setDraftAnnotation(buildDragAnnotation(pt.x, pt.y, pt.x, pt.y));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const start = dragStartRef.current;
    if (!start) return;
    const pt = getCanvasPoint(e.clientX, e.clientY);
    if (!pt) return;
    setDraftAnnotation(buildDragAnnotation(start.x, start.y, pt.x, pt.y));
  };

  const finalizeDrag = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const start = dragStartRef.current;
    if (!start) return;
    dragStartRef.current = null;

    if (e.currentTarget.hasPointerCapture(start.pointerId)) {
      e.currentTarget.releasePointerCapture(start.pointerId);
    }

    const pt = getCanvasPoint(e.clientX, e.clientY);
    const finalObj = pt
      ? buildDragAnnotation(start.x, start.y, pt.x, pt.y)
      : draftAnnotation;

    setDraftAnnotation(null);
    if (!finalObj) return;

    const isMeaningful =
      finalObj.type === "arrow"
        ? Math.hypot(finalObj.x2 - finalObj.x1, finalObj.y2 - finalObj.y1) >= 8
        : finalObj.type === "step" || finalObj.type === "callout"
          ? true
          : finalObj.width >= 4 && finalObj.height >= 4;

    if (isMeaningful) {
      commitAnnotations([...annotations, finalObj]);
    }
  };

  const handleExportPng = async () => {
    if (!sourceImage) return;
    setExporting(true);
    try {
      const res = await exportAnnotatedPng(sourceImage, annotations);
      const a = document.createElement("a");
      a.href = res.url;
      const baseName = file?.name.replace(/\.[^.]+$/, "") || "screenshot";
      a.download = `${baseName}-annotated.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(res.url), 1000);
      onRunComplete();
    } finally {
      setExporting(false);
    }
  };

  const handleCopyToClipboard = async () => {
    if (!sourceImage) return;
    setExporting(true);
    try {
      const res = await exportAnnotatedPng(sourceImage, annotations);
      URL.revokeObjectURL(res.url);
      const ok = await copyPngBlobToClipboard(res.blob);
      setCopyStatus(ok ? "copied" : "unsupported");
      if (ok) onRunComplete();
      setTimeout(() => setCopyStatus("idle"), 2200);
    } finally {
      setExporting(false);
    }
  };

  const handleDropZone = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped && dropped.type.startsWith("image/")) {
      loadNewFile(dropped);
    }
  };

  const privacyTools = ANNOTATOR_TOOLS.filter((t) => t.group === "privacy");
  const calloutTools = ANNOTATOR_TOOLS.filter((t) => t.group === "callout");
  const activeToolMeta = ANNOTATOR_TOOLS.find((t) => t.id === activeTool);

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-6 px-5 py-7 lg:px-9">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">
            Screenshot Annotator &amp; Privacy Redactor
          </h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            Pixelate API keys, blur PII, and add crisp tutorial arrows, step
            badges, and callout pills — 100% locally in your browser.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loadingSample}
            onClick={handleLoadSample}
            className="inline-flex items-center gap-1.5 rounded-[5px] border border-hairline bg-surface px-3 py-2 text-[12px] font-medium text-ink-muted transition-colors hover:border-hairline-strong hover:bg-surface-hover hover:text-ink disabled:opacity-50"
          >
            <Sparkles size={13} />
            <span>{loadingSample ? "Loading..." : "Sample screenshot"}</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-[5px] border border-hairline bg-surface px-3.5 py-2 text-[12px] font-medium text-ink transition-colors hover:border-hairline-strong hover:bg-surface-hover"
          >
            <Upload size={13} />
            <span>{file ? "Replace image" : "Upload screenshot"}</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const next = e.target.files?.[0];
              if (next) loadNewFile(next);
              e.target.value = "";
            }}
            className="hidden"
          />
        </div>
      </div>

      {loadError && (
        <div className="rounded-[5px] border border-hairline-strong bg-surface px-4 py-3 text-[12px] text-butter">
          {loadError}
        </div>
      )}

      {!file || !sourceImage ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragLeave={() => setIsDraggingFile(false)}
          onDrop={handleDropZone}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-[6px] border border-dashed bg-dot-grid px-6 py-16 text-center transition-colors ${
            isDraggingFile
              ? "border-butter bg-surface-elevated"
              : "border-hairline-strong bg-surface hover:border-butter/60 hover:bg-surface-elevated"
          }`}
        >
          <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-[5px] border border-hairline bg-canvas text-butter">
            <PenTool size={18} />
          </span>
          <div className="text-[14px] font-semibold text-ink">
            Drop a screenshot here, click to browse, or press ⌘V to paste
          </div>
          <p className="mt-1 max-w-[46ch] text-[12px] text-ink-muted">
            True pixel-block redaction, blur boxes, solid bars, arrows,
            highlight rectangles, numbered step badges, and callout pills.
          </p>
          <div
            className="mt-5 flex items-center gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              disabled={loadingSample}
              onClick={handleLoadSample}
              className="inline-flex items-center gap-1.5 rounded-[5px] bg-butter px-3.5 py-2 text-[12px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover disabled:opacity-50"
            >
              <Sparkles size={13} />
              <span>Try with Sample API Dashboard</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Inspector (4 cols) */}
          <div className="space-y-4 lg:col-span-4">
            <div className="space-y-4 rounded-[6px] border border-hairline bg-surface p-4">
              {/* Privacy Redaction Tools */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                    Privacy Redaction
                  </span>
                  <span className="font-mono text-[10px] text-sage">
                    100% local
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {privacyTools.map((tool) => {
                    const active = activeTool === tool.id;
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => {
                          setActiveTool(tool.id);
                          setPendingCallout(null);
                        }}
                        className={`flex flex-col items-center gap-1 rounded-[4px] border px-2 py-2 text-[11px] transition-colors ${
                          active
                            ? "border-butter bg-butter font-semibold text-butter-ink"
                            : "border-hairline bg-canvas text-ink-muted hover:border-hairline-strong hover:text-ink"
                        }`}
                      >
                        <ToolModeIcon mode={tool.id} size={14} />
                        <span className="flex items-center gap-1">
                          <span>{tool.shortLabel}</span>
                          <kbd
                            className={`rounded px-1 font-mono text-[9px] ${
                              active
                                ? "bg-butter-ink/15 text-butter-ink"
                                : "bg-surface text-ink-subtle"
                            }`}
                          >
                            {tool.hotkey}
                          </kbd>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tutorial Callout Tools */}
              <div>
                <span className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                  Tutorial Callouts
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {calloutTools.map((tool) => {
                    const active = activeTool === tool.id;
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => {
                          setActiveTool(tool.id);
                          setPendingCallout(null);
                        }}
                        className={`flex items-center justify-between rounded-[4px] border px-2.5 py-2 text-[11.5px] transition-colors ${
                          active
                            ? "border-butter bg-butter font-semibold text-butter-ink"
                            : "border-hairline bg-canvas text-ink-muted hover:border-hairline-strong hover:text-ink"
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <ToolModeIcon mode={tool.id} size={13} />
                          <span>{tool.shortLabel}</span>
                        </span>
                        <kbd
                          className={`rounded px-1 font-mono text-[9.5px] ${
                            active
                              ? "bg-butter-ink/15 text-butter-ink"
                              : "bg-surface text-ink-subtle"
                          }`}
                        >
                          {tool.hotkey}
                        </kbd>
                      </button>
                    );
                  })}
                </div>
                {activeToolMeta && (
                  <p className="mt-2 text-[11px] leading-[1.45] text-ink-muted">
                    {activeToolMeta.hint}
                  </p>
                )}
              </div>

              {/* Color Swatches */}
              <div className="border-t border-hairline pt-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                    Stroke &amp; Fill Color
                  </span>
                  <span className="font-mono text-[11px] text-ink-muted">
                    {color.toUpperCase()}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {ANNOTATOR_COLORS.map((swatch) => {
                    const selected =
                      color.toLowerCase() === swatch.hex.toLowerCase();
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        title={swatch.label}
                        onClick={() => setColor(swatch.hex)}
                        className={`h-6 w-6 rounded-[4px] border transition-transform ${
                          selected
                            ? "scale-110 border-ink ring-1 ring-butter"
                            : "border-hairline-strong hover:scale-105"
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                      />
                    );
                  })}
                  <label
                    title="Custom hex color"
                    className="ml-auto flex cursor-pointer items-center gap-1 rounded-[4px] border border-hairline bg-canvas px-1.5 py-0.5 text-[10px] text-ink-muted hover:border-hairline-strong hover:text-ink"
                  >
                    <span>Custom</span>
                    <input
                      type="color"
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      className="h-4 w-5 cursor-pointer border-0 bg-transparent p-0"
                    />
                  </label>
                </div>
              </div>

              {/* Stroke Width & Pixelate Block Size */}
              <div className="space-y-3 border-t border-hairline pt-3.5">
                <div>
                  <div className="mb-1 flex justify-between text-[12px]">
                    <span className="text-ink-muted">Stroke / Badge Size</span>
                    <span className="tabular-nums font-mono text-butter">
                      {strokeWidth}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={14}
                    step={1}
                    value={strokeWidth}
                    onChange={(e) => setStrokeWidth(Number(e.target.value))}
                    className="w-full"
                  />
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-[12px]">
                    <span className="text-ink-muted">
                      Pixelate / Blur Strength
                    </span>
                    <span className="tabular-nums font-mono text-butter">
                      {blockSize}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={6}
                    max={36}
                    step={2}
                    value={blockSize}
                    onChange={(e) => setBlockSize(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
              </div>

              {/* Annotation Layers */}
              <div className="border-t border-hairline pt-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-subtle">
                    Annotations ({annotations.length})
                  </span>
                  {annotations.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearAll}
                      className="text-[11px] text-ink-muted transition-colors hover:text-butter"
                    >
                      Clear all
                    </button>
                  )}
                </div>

                {annotations.length === 0 ? (
                  <div className="rounded-[4px] border border-hairline bg-canvas px-3 py-2.5 text-[11.5px] text-ink-subtle">
                    Drag or click on the screenshot to add redactions and
                    callouts.
                  </div>
                ) : (
                  <div className="max-h-[140px] space-y-1 overflow-y-auto pr-0.5">
                    {annotations.map((ann, idx) => (
                      <div
                        key={ann.id}
                        className="flex items-center justify-between rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-[11.5px]"
                      >
                        <span className="flex min-w-0 items-center gap-2 text-ink">
                          <span className="tabular-nums font-mono text-[10px] text-ink-subtle">
                            {idx + 1}.
                          </span>
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full border border-hairline-strong"
                            style={{ backgroundColor: ann.color }}
                          />
                          <span className="truncate">
                            {getAnnotationLabel(ann)}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteById(ann.id)}
                          aria-label="Remove annotation"
                          className="ml-2 shrink-0 rounded p-0.5 text-ink-subtle transition-colors hover:bg-surface-hover hover:text-ink"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Export & Copy Actions */}
            <div className="space-y-2">
              <button
                type="button"
                disabled={exporting}
                onClick={handleExportPng}
                className="flex w-full items-center justify-center gap-2 rounded-[5px] bg-butter px-4 py-2.5 text-[13px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover active:scale-[0.99] disabled:opacity-50"
              >
                {exporting ? (
                  <RefreshCw size={14} className="animate-spin" />
                ) : (
                  <Download size={14} />
                )}
                <span>Export Full-Res PNG</span>
              </button>

              <button
                type="button"
                disabled={exporting}
                onClick={handleCopyToClipboard}
                className="flex w-full items-center justify-center gap-2 rounded-[5px] border border-hairline bg-surface px-4 py-2 text-[12.5px] font-medium text-ink transition-colors hover:border-hairline-strong hover:bg-surface-hover disabled:opacity-50"
              >
                {copyStatus === "copied" ? (
                  <>
                    <Check size={14} className="text-sage" />
                    <span className="text-sage">Copied PNG to Clipboard</span>
                  </>
                ) : copyStatus === "unsupported" ? (
                  <span className="text-ink-muted">
                    Clipboard blocked — use Export PNG
                  </span>
                ) : (
                  <>
                    <Copy size={13} />
                    <span>Copy to Clipboard</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Right Interactive Canvas Stage (8 cols) */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFile(true);
            }}
            onDragLeave={() => setIsDraggingFile(false)}
            onDrop={handleDropZone}
            className={`flex flex-col overflow-hidden rounded-[6px] border bg-surface lg:col-span-8 ${
              isDraggingFile ? "border-butter" : "border-hairline"
            }`}
          >
            {/* Stage Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-3.5 py-2 text-[11px]">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!canUndo}
                  onClick={handleUndo}
                  title="Undo (⌘Z)"
                  className="inline-flex items-center gap-1 rounded-[4px] border border-hairline bg-canvas px-2 py-1 text-ink transition-colors hover:border-hairline-strong disabled:opacity-40"
                >
                  <Undo2 size={12} />
                  <span>Undo</span>
                </button>
                <button
                  type="button"
                  disabled={!canRedo}
                  onClick={handleRedo}
                  title="Redo (⌘⇧Z)"
                  className="inline-flex items-center gap-1 rounded-[4px] border border-hairline bg-canvas px-2 py-1 text-ink transition-colors hover:border-hairline-strong disabled:opacity-40"
                >
                  <Redo2 size={12} />
                  <span>Redo</span>
                </button>
                <button
                  type="button"
                  disabled={annotations.length === 0}
                  onClick={handleDeleteLast}
                  title="Delete last annotation (⌫)"
                  className="inline-flex items-center gap-1 rounded-[4px] border border-hairline bg-canvas px-2 py-1 text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink disabled:opacity-40"
                >
                  <Trash2 size={12} />
                  <span>Delete last</span>
                </button>
              </div>

              <div className="flex items-center gap-2.5 font-mono text-[11px] text-ink-muted">
                <span className="max-w-[180px] truncate">{file.name}</span>
                <span className="tabular-nums text-sage">
                  {sourceImage.naturalWidth} × {sourceImage.naturalHeight}px
                </span>
              </div>
            </div>

            {/* Canvas Container */}
            <div className="flex flex-1 items-center justify-center bg-canvas bg-dot-grid p-4 sm:p-5 min-h-[440px]">
              <div className="relative inline-block max-w-full">
                <canvas
                  ref={canvasRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={finalizeDrag}
                  onPointerCancel={finalizeDrag}
                  className={`block max-h-[580px] max-w-full rounded-[4px] border border-hairline object-contain touch-none select-none ${
                    activeTool === "callout"
                      ? "cursor-text"
                      : "cursor-crosshair"
                  }`}
                  style={{ width: "auto", height: "auto" }}
                />

                {/* Inline floating callout pill input */}
                {pendingCallout && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      commitPendingCallout();
                    }}
                    style={{
                      left: `${Math.min(82, Math.max(18, pendingCallout.pctX))}%`,
                      top: `${Math.min(90, Math.max(10, pendingCallout.pctY))}%`,
                    }}
                    className="absolute z-20 -translate-x-1/2 -translate-y-1/2"
                  >
                    <input
                      ref={calloutInputRef}
                      type="text"
                      value={pendingCallout.text}
                      onChange={(e) =>
                        setPendingCallout((prev) =>
                          prev ? { ...prev, text: e.target.value } : null
                        )
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          e.preventDefault();
                          setPendingCallout(null);
                        }
                      }}
                      onBlur={commitPendingCallout}
                      placeholder="Type callout & press Enter..."
                      className="w-[210px] rounded-full border border-butter bg-surface px-3 py-1 text-[12px] font-medium text-ink shadow-lg outline-none placeholder:text-ink-subtle"
                    />
                  </form>
                )}
              </div>
            </div>

            {/* Bottom Keyboard Hint Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline bg-surface px-3.5 py-2 text-[11px] text-ink-subtle">
              <span>
                Hotkeys: <kbd className="kbd-chip rounded px-1">P</kbd> Pixelate ·{" "}
                <kbd className="kbd-chip rounded px-1">B</kbd> Blur ·{" "}
                <kbd className="kbd-chip rounded px-1">S</kbd> Redact ·{" "}
                <kbd className="kbd-chip rounded px-1">A</kbd> Arrow ·{" "}
                <kbd className="kbd-chip rounded px-1">R</kbd> Box ·{" "}
                <kbd className="kbd-chip rounded px-1">N</kbd> Step ·{" "}
                <kbd className="kbd-chip rounded px-1">T</kbd> Pill
              </span>
              <span className="font-mono">⌘Z undo · ⌘V paste image</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
