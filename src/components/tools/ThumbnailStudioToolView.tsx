"use client";

import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Download,
  Eye,
  Film,
  ImagePlus,
  Moon,
  StepBack,
  StepForward,
  Sun,
  Trash2,
  Upload,
  UserCircle2,
  X,
} from "lucide-react";
import {
  analyzeTitleFit,
  captureVideoFrame,
  COMPETITOR_FEED_VIDEOS,
  formatVideoTimestamp,
  type CapturedFrame,
  type FeedPreviewMode,
  type ThumbnailVariant,
} from "@/lib/thumbnail-studio";
import type { IncomingPayload } from "@/types/workbench";

interface ThumbnailStudioToolViewProps {
  incomingPayload: IncomingPayload | null;
  onRunComplete: () => void;
}

export function ThumbnailStudioToolView({
  incomingPayload,
  onRunComplete,
}: ThumbnailStudioToolViewProps) {
  const [activeTab, setActiveTab] = useState<"ab" | "frames">(() =>
    incomingPayload?.kind === "image" ? "ab" : "frames"
  );
  const [videoUrl, setVideoUrl] = useState<string | null>(() =>
    incomingPayload?.kind === "video" && incomingPayload.file
      ? URL.createObjectURL(incomingPayload.file)
      : null
  );
  const [videoName, setVideoName] = useState<string>(() =>
    incomingPayload?.kind === "video" && incomingPayload.file
      ? incomingPayload.file.name
      : ""
  );
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [videoFps, setVideoFps] = useState<24 | 30 | 60>(30);
  const [frames, setFrames] = useState<CapturedFrame[]>([]);

  // A/B Tester State
  const [channelName, setChannelName] = useState("CreatorBench Studio");
  const [channelAvatarUrl, setChannelAvatarUrl] = useState<string | null>(null);
  const [feedMode, setFeedMode] = useState<FeedPreviewMode>("home");
  const [ytDark, setYtDark] = useState(true);
  const [squintBlur, setSquintBlur] = useState(false);
  const [activeVariant, setActiveVariant] = useState<"A" | "B">("A");
  const [variants, setVariants] = useState<Record<"A" | "B", ThumbnailVariant>>(
    () => ({
      A: {
        id: "A",
        title: "I Replaced 5 Paid Creator Subscriptions With 1 Browser Tab",
        imageUrl:
          incomingPayload?.kind === "image" && incomingPayload.file
            ? URL.createObjectURL(incomingPayload.file)
            : null,
        duration: "12:18",
      },
      B: {
        id: "B",
        title: "Stop Paying $99/mo for Creator Tools (100% Local Workflow)",
        imageUrl: null,
        duration: "12:18",
      },
    })
  );

  const videoRef = useRef<HTMLVideoElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const thumbInputARef = useRef<HTMLInputElement>(null);
  const thumbInputBRef = useRef<HTMLInputElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  const handleVideoFile = (file: File) => {
    const nextUrl = URL.createObjectURL(file);
    setVideoUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextUrl;
    });
    setVideoName(file.name);
  };

  const handleVariantImage = (slot: "A" | "B", file: File) => {
    const url = URL.createObjectURL(file);
    setVariants((prev) => ({
      ...prev,
      [slot]: { ...prev[slot], imageUrl: url },
    }));
    onRunComplete();
  };

  const seekBy = (deltaSec: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    const next = Math.max(0, Math.min(video.duration || 0, video.currentTime + deltaSec));
    video.currentTime = next;
    setCurrentTime(next);
  };

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) return;
    const frame = captureVideoFrame(video);
    setFrames((prev) => [frame, ...prev]);
    onRunComplete();
  };

  const handleAssignFrame = (slot: "A" | "B", frame: CapturedFrame) => {
    setVariants((prev) => ({
      ...prev,
      [slot]: { ...prev[slot], imageUrl: frame.dataUrl },
    }));
    setActiveVariant(slot);
    setActiveTab("ab");
  };

  const handleDownloadFrame = (frame: CapturedFrame, idx: number) => {
    const a = document.createElement("a");
    a.href = frame.dataUrl;
    a.download = `frame-${String(idx + 1).padStart(2, "0")}-${Math.round(
      frame.timeSeconds * 10
    )}.png`;
    a.click();
  };

  const currentVar = variants[activeVariant];
  const titleReport = analyzeTitleFit(currentVar.title);

  const ytBg = ytDark ? "bg-[#0F0F0F] text-[#F1F1F1]" : "bg-[#FFFFFF] text-[#0F0F0F]";
  const ytMuted = ytDark ? "text-[#AAAAAA]" : "text-[#606060]";

  return (
    <div className="mx-auto w-full max-w-[1160px] space-y-6 px-5 py-7 lg:px-9">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">
            Frame Grab &amp; Thumbnail A/B
          </h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            Scrub local MP4/WebM videos frame-by-frame for crisp PNG stills and
            A/B test your thumbnails inside realistic YouTube feeds.
          </p>
        </div>

        <div className="flex items-center gap-1.5 rounded-[5px] border border-hairline bg-surface p-1">
          <button
            type="button"
            onClick={() => setActiveTab("frames")}
            className={`inline-flex items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-[12px] font-medium transition-colors ${
              activeTab === "frames"
                ? "bg-butter font-semibold text-butter-ink"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            <Film size={13} />
            <span>Video Frame Grabber</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("ab")}
            className={`inline-flex items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-[12px] font-medium transition-colors ${
              activeTab === "ab"
                ? "bg-butter font-semibold text-butter-ink"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            <Eye size={13} />
            <span>YouTube A/B Preview</span>
          </button>
        </div>
      </div>

      {/* TAB 1: VIDEO FRAME GRABBER */}
      {activeTab === "frames" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-4">
            {!videoUrl ? (
              <div
                onClick={() => videoInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    videoInputRef.current?.click();
                  }
                }}
                className="flex min-h-[340px] cursor-pointer flex-col items-center justify-center gap-3 rounded-[6px] border border-dashed border-hairline-strong bg-surface bg-dot-grid p-8 text-center transition-colors hover:border-butter"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-[6px] bg-butter/15 text-butter">
                  <Upload size={20} />
                </span>
                <div>
                  <p className="text-[14px] font-semibold text-ink">
                    Drop or select a local video (MP4, WebM, MOV)
                  </p>
                  <p className="mt-1 text-[12px] text-ink-muted">
                    Zero upload — huge 4K footage stays 100% on your disk.
                  </p>
                </div>
              </div>
            ) : (
              <div className="overflow-hidden rounded-[6px] border border-hairline bg-surface">
                <div className="flex items-center justify-between border-b border-hairline px-3.5 py-2 text-[12px]">
                  <span className="truncate font-mono text-ink-muted">
                    {videoName}
                  </span>
                  <button
                    type="button"
                    onClick={() => videoInputRef.current?.click()}
                    className="text-butter hover:underline"
                  >
                    Replace video
                  </button>
                </div>

                <video
                  ref={videoRef}
                  src={videoUrl}
                  controls
                  onTimeUpdate={(e) =>
                    setCurrentTime((e.target as HTMLVideoElement).currentTime)
                  }
                  onLoadedMetadata={(e) =>
                    setDuration((e.target as HTMLVideoElement).duration)
                  }
                  className="max-h-[420px] w-full bg-black object-contain"
                />

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => seekBy(-1)}
                      className="rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 font-mono text-[11px] text-ink hover:border-hairline-strong"
                    >
                      -1s
                    </button>
                    <button
                      type="button"
                      onClick={() => seekBy(-1 / videoFps)}
                      title={`Previous frame (${videoFps}fps)`}
                      className="inline-flex items-center gap-1 rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 font-mono text-[11px] text-ink hover:border-hairline-strong"
                    >
                      <StepBack size={12} />
                      <span>-1f</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => seekBy(1 / videoFps)}
                      title={`Next frame (${videoFps}fps)`}
                      className="inline-flex items-center gap-1 rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 font-mono text-[11px] text-ink hover:border-hairline-strong"
                    >
                      <span>+1f</span>
                      <StepForward size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() => seekBy(1)}
                      className="rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 font-mono text-[11px] text-ink hover:border-hairline-strong"
                    >
                      +1s
                    </button>

                    <div className="ml-1 flex items-center rounded-[4px] border border-hairline bg-canvas p-0.5 font-mono text-[10px]">
                      {([24, 30, 60] as const).map((fps) => (
                        <button
                          key={fps}
                          type="button"
                          onClick={() => setVideoFps(fps)}
                          className={`rounded px-1.5 py-0.5 ${
                            videoFps === fps
                              ? "bg-butter font-semibold text-butter-ink"
                              : "text-ink-muted hover:text-ink"
                          }`}
                        >
                          {fps}fps
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="tabular-nums font-mono text-[11.5px] text-ink-muted">
                      {formatVideoTimestamp(currentTime)} /{" "}
                      {formatVideoTimestamp(duration)}
                    </span>
                    <button
                      type="button"
                      onClick={handleCaptureFrame}
                      className="inline-flex items-center gap-1.5 rounded-[5px] bg-butter px-3.5 py-2 text-[12px] font-semibold text-butter-ink hover:bg-butter-hover active:scale-[0.99]"
                    >
                      <Camera size={13} />
                      <span>Capture Frame</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            <input
              ref={videoInputRef}
              type="file"
              accept="video/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleVideoFile(f);
                e.target.value = "";
              }}
            />
          </div>

          {/* Right: Captured Stills */}
          <div className="lg:col-span-4 rounded-[6px] border border-hairline bg-surface p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-hairline pb-2.5">
              <span className="text-[12.5px] font-semibold text-ink">
                Captured Stills ({frames.length})
              </span>
              {frames.length > 0 && (
                <button
                  type="button"
                  onClick={() => setFrames([])}
                  className="text-[11px] text-ink-muted hover:text-ink"
                >
                  Clear all
                </button>
              )}
            </div>

            {frames.length === 0 ? (
              <p className="py-10 text-center text-[12px] text-ink-muted">
                Scrub to a crisp expression or key moment and click{" "}
                <span className="text-ink">Capture Frame</span>. Send any still
                straight into the A/B Thumbnail Tester.
              </p>
            ) : (
              <div className="max-h-[440px] space-y-3 overflow-y-auto pr-1">
                {frames.map((frame, idx) => (
                  <div
                    key={frame.id}
                    className="overflow-hidden rounded-[5px] border border-hairline bg-canvas"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={frame.dataUrl}
                      alt={`Captured frame ${idx + 1}`}
                      className="aspect-video w-full object-cover"
                    />
                    <div className="flex items-center justify-between px-2.5 py-2 text-[11px]">
                      <span className="tabular-nums font-mono text-ink-muted">
                        {formatVideoTimestamp(frame.timeSeconds)} · {frame.width}×
                        {frame.height}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleAssignFrame("A", frame)}
                          className="rounded border border-hairline px-1.5 py-0.5 font-mono text-[10px] text-ink hover:border-butter hover:text-butter"
                        >
                          Use A
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAssignFrame("B", frame)}
                          className="rounded border border-hairline px-1.5 py-0.5 font-mono text-[10px] text-ink hover:border-butter hover:text-butter"
                        >
                          Use B
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadFrame(frame, idx)}
                          title="Download PNG"
                          className="rounded p-1 text-ink-muted hover:text-ink"
                        >
                          <Download size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setFrames((prev) =>
                              prev.filter((f) => f.id !== frame.id)
                            )
                          }
                          title="Remove"
                          className="rounded p-1 text-ink-muted hover:text-ink"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: YOUTUBE A/B FEED PREVIEW */}
      {activeTab === "ab" && (
        <div className="space-y-5">
          {/* Variant Inputs */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {(["A", "B"] as const).map((slot) => {
              const v = variants[slot];
              const report = analyzeTitleFit(v.title);
              const inputRef = slot === "A" ? thumbInputARef : thumbInputBRef;
              return (
                <div
                  key={slot}
                  onClick={() => setActiveVariant(slot)}
                  className={`cursor-pointer rounded-[6px] border p-4 space-y-3 transition-colors ${
                    activeVariant === slot
                      ? "border-butter bg-surface"
                      : "border-hairline bg-surface/60 hover:border-hairline-strong"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-[12.5px] font-semibold text-ink">
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[11px] ${
                          activeVariant === slot
                            ? "bg-butter text-butter-ink"
                            : "bg-canvas text-ink-muted"
                        }`}
                      >
                        Variant {slot}
                      </span>
                      {activeVariant === slot && (
                        <span className="font-mono text-[10.5px] text-sage">
                          Active in Feed
                        </span>
                      )}
                    </span>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        inputRef.current?.click();
                      }}
                      className="inline-flex items-center gap-1 rounded-[4px] border border-hairline bg-canvas px-2.5 py-1 text-[11.5px] text-ink hover:border-hairline-strong"
                    >
                      <ImagePlus size={12} />
                      <span>{v.imageUrl ? "Swap image" : "Upload thumb"}</span>
                    </button>
                    <input
                      ref={inputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleVariantImage(slot, f);
                        e.target.value = "";
                      }}
                    />
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={v.title}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        setVariants((prev) => ({
                          ...prev,
                          [slot]: { ...prev[slot], title: e.target.value },
                        }))
                      }
                      placeholder={`Enter Title ${slot}...`}
                      className="flex-1 rounded-[4px] border border-hairline bg-canvas px-2.5 py-2 text-[12.5px] text-ink outline-none focus:border-butter"
                    />
                    <input
                      type="text"
                      value={v.duration}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        setVariants((prev) => ({
                          ...prev,
                          [slot]: { ...prev[slot], duration: e.target.value },
                        }))
                      }
                      aria-label={`Duration for variant ${slot}`}
                      placeholder="12:18"
                      className="w-16 rounded-[4px] border border-hairline bg-canvas px-2 py-2 text-center font-mono text-[11.5px] text-ink outline-none focus:border-butter"
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px]">
                    <span
                      className={
                        report.mobileSafe
                          ? "text-sage"
                          : report.desktopSafe
                          ? "text-butter"
                          : "text-red-400"
                      }
                    >
                      {report.hint}
                    </span>
                    <span className="tabular-nums font-mono text-ink-subtle">
                      {report.chars} ch
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Preview Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-hairline bg-surface px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: "home", label: "Home Grid" },
                  { id: "mobile", label: "Mobile Feed" },
                  { id: "sidebar", label: "Watch Sidebar" },
                ] as Array<{ id: FeedPreviewMode; label: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setFeedMode(m.id)}
                  className={`rounded-[4px] border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                    feedMode === m.id
                      ? "border-butter bg-butter text-butter-ink"
                      : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-[12px]">
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-[4px] border border-hairline bg-canvas px-2 py-1 text-[11px] text-ink hover:border-butter"
              >
                <UserCircle2 size={12} />
                <span>{channelAvatarUrl ? "Swap Avatar" : "Channel Avatar"}</span>
              </button>
              {channelAvatarUrl && (
                <button
                  type="button"
                  onClick={() => setChannelAvatarUrl(null)}
                  className="rounded border border-hairline p-1 text-ink-muted hover:text-ink"
                >
                  <X size={11} />
                </button>
              )}
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) setChannelAvatarUrl(URL.createObjectURL(f));
                  e.target.value = "";
                }}
              />

              <input
                type="text"
                value={channelName}
                onChange={(e) => setChannelName(e.target.value)}
                aria-label="Channel name"
                className="w-36 rounded-[4px] border border-hairline bg-canvas px-2 py-1 text-[11.5px] text-ink outline-none focus:border-butter"
              />

              <label className="inline-flex cursor-pointer items-center gap-1.5 text-ink-muted">
                <input
                  type="checkbox"
                  checked={squintBlur}
                  onChange={(e) => setSquintBlur(e.target.checked)}
                />
                <span>Squint blur test</span>
              </label>

              <button
                type="button"
                onClick={() => setYtDark((d) => !d)}
                className="inline-flex items-center gap-1 rounded-[4px] border border-hairline bg-canvas px-2.5 py-1 text-[11.5px] text-ink hover:border-hairline-strong"
              >
                {ytDark ? <Moon size={12} /> : <Sun size={12} />}
                <span>{ytDark ? "YT Dark" : "YT Light"}</span>
              </button>
            </div>
          </div>

          {/* Realistic YouTube Mockup Canvas */}
          <div
            className={`rounded-[8px] border border-hairline-strong p-5 transition-colors ${ytBg}`}
          >
            <div className="mb-4 flex items-center justify-between text-[11px]">
              <span className={`font-mono ${ytMuted}`}>
                Previewing Variant {activeVariant} · {titleReport.chars} chars
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveVariant("A")}
                  className={`rounded px-2 py-0.5 font-mono text-[11px] ${
                    activeVariant === "A"
                      ? "bg-butter font-semibold text-butter-ink"
                      : "border border-white/15 opacity-70"
                  }`}
                >
                  Show A
                </button>
                <button
                  type="button"
                  onClick={() => setActiveVariant("B")}
                  className={`rounded px-2 py-0.5 font-mono text-[11px] ${
                    activeVariant === "B"
                      ? "bg-butter font-semibold text-butter-ink"
                      : "border border-white/15 opacity-70"
                  }`}
                >
                  Show B
                </button>
              </div>
            </div>

            {feedMode === "home" && (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {/* User's Thumbnail Card */}
                <div className="space-y-2.5">
                  <div className="relative aspect-video overflow-hidden rounded-[10px] bg-[#222]">
                    {currentVar.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={currentVar.imageUrl}
                        alt="Your thumbnail variant"
                        className={`h-full w-full object-cover transition-all ${
                          squintBlur ? "blur-[3px] scale-[1.02]" : ""
                        }`}
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#DF8457]/30 to-[#191614] p-4 text-center">
                        <span className="font-mono text-[11px] text-[#DF8457]">
                          VARIANT {activeVariant}
                        </span>
                        <span className="mt-1 text-[11px] opacity-70">
                          Upload a thumbnail or grab a video frame
                        </span>
                      </div>
                    )}
                    <span className="absolute right-1.5 bottom-1.5 rounded bg-black/85 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                      {currentVar.duration}
                    </span>
                  </div>
                  <div className="flex gap-2.5">
                    {channelAvatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={channelAvatarUrl}
                        alt={channelName}
                        className="h-8 w-8 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#DF8457] text-[11px] font-bold text-[#110F0E]">
                        {channelName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-[13.5px] font-semibold leading-snug">
                        {currentVar.title || "Untitled Video"}
                      </p>
                      <p className={`mt-1 text-[11.5px] ${ytMuted}`}>
                        {channelName}
                      </p>
                      <p className={`text-[11.5px] ${ytMuted}`}>
                        48K views · 2 hours ago
                      </p>
                    </div>
                  </div>
                </div>

                {/* Benchmark Neighbor Cards */}
                {COMPETITOR_FEED_VIDEOS.map((vid) => (
                  <div key={vid.id} className="space-y-2.5">
                    <div
                      className={`relative flex aspect-video items-center justify-center overflow-hidden rounded-[10px] ${
                        squintBlur ? "blur-[3px]" : ""
                      }`}
                      style={{
                        background: `linear-gradient(135deg, ${vid.accentFrom}, ${vid.accentTo})`,
                      }}
                    >
                      <span className="rounded bg-white/10 px-2.5 py-1 font-mono text-[12px] font-bold tracking-wider text-white/85">
                        {vid.badgeText}
                      </span>
                      <span className="absolute right-1.5 bottom-1.5 rounded bg-black/85 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                        {vid.duration}
                      </span>
                    </div>
                    <div className="flex gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-[11px] font-semibold">
                        {vid.channel.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="line-clamp-2 text-[13.5px] font-semibold leading-snug">
                          {vid.title}
                        </p>
                        <p className={`mt-1 text-[11.5px] ${ytMuted}`}>
                          {vid.channel}
                        </p>
                        <p className={`text-[11.5px] ${ytMuted}`}>
                          {vid.views} · {vid.age}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {feedMode === "mobile" && (
              <div className="mx-auto max-w-[360px] space-y-5 rounded-[14px] border border-white/15 p-3">
                <div className="space-y-2.5">
                  <div className="relative aspect-video overflow-hidden rounded-[8px] bg-[#222]">
                    {currentVar.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={currentVar.imageUrl}
                        alt="Mobile thumbnail preview"
                        className={`h-full w-full object-cover ${
                          squintBlur ? "blur-[3px]" : ""
                        }`}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#DF8457]/30 to-[#191614] font-mono text-[11px] text-[#DF8457]">
                        VARIANT {activeVariant}
                      </div>
                    )}
                    <span className="absolute right-1.5 bottom-1.5 rounded bg-black/85 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-white">
                      {currentVar.duration}
                    </span>
                  </div>
                  <div className="flex gap-2.5">
                    {channelAvatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={channelAvatarUrl}
                        alt={channelName}
                        className="h-8 w-8 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#DF8457] text-[11px] font-bold text-[#110F0E]">
                        {channelName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-[14px] font-semibold leading-snug">
                        {currentVar.title}
                      </p>
                      <p className={`mt-0.5 text-[11.5px] ${ytMuted}`}>
                        {channelName} · 48K views · 2h ago
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {feedMode === "sidebar" && (
              <div className="mx-auto max-w-[420px] space-y-3">
                <div className="flex gap-2.5">
                  <div className="relative aspect-video w-[168px] shrink-0 overflow-hidden rounded-[6px] bg-[#222]">
                    {currentVar.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={currentVar.imageUrl}
                        alt="Sidebar thumbnail preview"
                        className={`h-full w-full object-cover ${
                          squintBlur ? "blur-[2.5px]" : ""
                        }`}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#DF8457]/30 to-[#191614] font-mono text-[10px] text-[#DF8457]">
                        VARIANT {activeVariant}
                      </div>
                    )}
                    <span className="absolute right-1 bottom-1 rounded bg-black/85 px-1 py-0.5 font-mono text-[10px] font-semibold text-white">
                      {currentVar.duration}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-[13px] font-semibold leading-snug">
                      {currentVar.title}
                    </p>
                    <p className={`mt-1 text-[11px] ${ytMuted}`}>
                      {channelName}
                    </p>
                    <p className={`text-[11px] ${ytMuted}`}>
                      48K views · 2 hours ago
                    </p>
                  </div>
                </div>

                {COMPETITOR_FEED_VIDEOS.slice(0, 2).map((vid) => (
                  <div key={vid.id} className="flex gap-2.5 opacity-85">
                    <div
                      className="relative flex aspect-video w-[168px] shrink-0 items-center justify-center overflow-hidden rounded-[6px]"
                      style={{
                        background: `linear-gradient(135deg, ${vid.accentFrom}, ${vid.accentTo})`,
                      }}
                    >
                      <span className="font-mono text-[10px] font-bold text-white/80">
                        {vid.badgeText}
                      </span>
                      <span className="absolute right-1 bottom-1 rounded bg-black/85 px-1 py-0.5 font-mono text-[10px] font-semibold text-white">
                        {vid.duration}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-[13px] font-semibold leading-snug">
                        {vid.title}
                      </p>
                      <p className={`mt-1 text-[11px] ${ytMuted}`}>
                        {vid.channel}
                      </p>
                      <p className={`text-[11px] ${ytMuted}`}>
                        {vid.views} · {vid.age}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
