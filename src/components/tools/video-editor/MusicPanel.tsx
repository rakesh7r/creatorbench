"use client";

import { Music2, Play, Square, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { loadMusicBuffer } from "@/lib/video-editor/music-mixer";
import type { BuiltinMusicId, MusicTrackConfig } from "@/types/video-editor";

export interface MusicPanelProps {
  music: MusicTrackConfig;
  onChangeMusic: (next: MusicTrackConfig) => void;
}

const tracks: { id: BuiltinMusicId; name: string }[] = [
  { id: "none", name: "Choose a track" },
  { id: "lofi-chill", name: "Lo-fi Chill" },
  { id: "ambient-pulse", name: "Ambient Pulse" },
  { id: "upbeat-tech", name: "Upbeat Tech" },
];

type SliderKey = "volume" | "ducking" | "fadeInSec" | "fadeOutSec" | "offsetSec";

const sliders: { key: SliderKey; label: string; max: number; step: number; unit: "%" | "s" }[] = [
  { key: "volume", label: "Volume", max: 1, step: 0.01, unit: "%" },
  { key: "ducking", label: "Voice Auto-Ducking", max: 0.8, step: 0.01, unit: "%" },
  { key: "fadeInSec", label: "Fade In", max: 10, step: 0.1, unit: "s" },
  { key: "fadeOutSec", label: "Fade Out", max: 10, step: 0.1, unit: "s" },
  { key: "offsetSec", label: "Start Offset", max: 60, step: 0.1, unit: "s" },
];

const buttonClass = "inline-flex min-h-8 items-center justify-center gap-1.5 rounded-[4px] border border-hairline bg-canvas px-2.5 text-xs font-medium text-ink hover:border-sage focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sage";

function MusicPreview({ music }: { music: MusicTrackConfig }) {
  const active = useRef<AudioContext | null>(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => () => {
    const context = active.current;
    active.current = null;
    if (context) void context.close();
  }, []);

  function stop(context: AudioContext) {
    if (active.current !== context) return;
    active.current = null;
    void context.close();
    setPlaying(false);
  }

  async function togglePreview() {
    if (active.current) {
      stop(active.current);
      return;
    }

    setError("");
    let context: AudioContext | undefined;
    try {
      const previewContext = new AudioContext();
      context = previewContext;
      active.current = previewContext;
      setPlaying(true);
      const [, buffer] = await Promise.all([previewContext.resume(), loadMusicBuffer(music)]);
      if (active.current !== previewContext) return;
      if (!buffer) {
        stop(previewContext);
        return;
      }

      const source = previewContext.createBufferSource();
      source.buffer = buffer;
      source.connect(previewContext.destination);
      source.onended = () => stop(previewContext);
      source.start();
    } catch {
      if (context && active.current !== context) return;
      if (context) stop(context);
      setError("This audio track could not be played.");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={togglePreview} className={buttonClass}>
        {playing ? <Square size={13} aria-hidden /> : <Play size={13} aria-hidden />}
        {playing ? "Stop Preview" : "Play Preview"}
      </button>
      {error && <p role="alert" className="text-xs text-ink">{error}</p>}
    </div>
  );
}

export function MusicPanel({ music, onChangeMusic }: MusicPanelProps) {
  function update(patch: Partial<MusicTrackConfig>) {
    onChangeMusic({ ...music, ...patch });
  }

  function upload(file: File) {
    const audioUrl = URL.createObjectURL(file);
    if (music.audioUrl?.startsWith("blob:")) URL.revokeObjectURL(music.audioUrl);
    update({ sourceKind: "upload", audioBlob: file, audioUrl, fileName: file.name });
  }

  const hasPreview = music.sourceKind === "builtin" ? music.builtinId !== "none" : !!music.audioBlob;

  return (
    <section aria-label="Background music" className="grid gap-3 rounded-lg border border-hairline bg-surface p-3 text-ink">
      <label className="flex cursor-pointer items-center justify-between gap-3 text-sm font-medium">
        <span className="flex items-center gap-2">
          <Music2 size={16} className="text-sage" aria-hidden />
          Background Music
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={music.enabled}
          onChange={(event) => update({ enabled: event.currentTarget.checked })}
          className="size-4 accent-sage"
        />
      </label>

      {music.enabled && (
        <div className="grid gap-3">
          <div role="group" aria-label="Music source" className="grid grid-cols-2 gap-1 rounded-md border border-hairline bg-canvas p-1">
            {(["builtin", "upload"] as const).map((sourceKind) => (
              <button
                key={sourceKind}
                type="button"
                aria-pressed={music.sourceKind === sourceKind}
                onClick={() => update({ sourceKind })}
                className={`rounded-[4px] px-2 py-1.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sage ${music.sourceKind === sourceKind ? "bg-butter text-butter-ink" : "text-ink hover:bg-surface"}`}
              >
                {sourceKind === "builtin" ? "Built-in Loops" : "Upload"}
              </button>
            ))}
          </div>

          {music.sourceKind === "builtin" ? (
            <label className="grid gap-1.5 text-xs">
              Royalty-free track
              <select
                value={music.builtinId}
                onChange={(event) => update({ builtinId: event.currentTarget.value as BuiltinMusicId })}
                className="min-h-9 rounded-[4px] border border-hairline bg-canvas px-2 text-sm text-ink"
              >
                {tracks.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
          ) : (
            <div className="flex min-w-0 items-center gap-2">
              <label className={`${buttonClass} shrink-0 cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-sage`}>
                <Upload size={13} aria-hidden />
                Choose Audio
                <input
                  type="file"
                  accept=".mp3,.wav,.m4a,audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/x-m4a"
                  className="sr-only"
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    if (file) upload(file);
                    event.currentTarget.value = "";
                  }}
                />
              </label>
              <p className="truncate text-xs text-ink-muted" title={music.fileName ?? undefined}>
                {music.fileName ?? "MP3, WAV, or M4A"}
              </p>
            </div>
          )}

          {hasPreview && <MusicPreview key={music.sourceKind === "builtin" ? music.builtinId : music.audioUrl} music={music} />}

          <div className="grid gap-3 border-t border-hairline pt-3">
            {sliders.map(({ key, label, max, step, unit }) => {
              const value = music[key];
              const display = unit === "%" ? `${Math.round(value * 100)}%` : `${value.toFixed(1)} s`;
              return (
                <label key={key} className="grid gap-1.5 text-xs">
                  <span className="flex justify-between gap-2">
                    {label}
                    <span className="font-mono text-ink-muted">{display}</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(max, value)}
                    step={step}
                    value={value}
                    aria-valuetext={display}
                    onChange={(event) => update({ [key]: event.currentTarget.valueAsNumber })}
                    className="w-full accent-sage"
                  />
                </label>
              );
            })}

            <label className="flex cursor-pointer items-center justify-between gap-3 text-xs">
              Loop
              <input
                type="checkbox"
                role="switch"
                checked={music.loop}
                onChange={(event) => update({ loop: event.currentTarget.checked })}
                className="size-4 accent-sage"
              />
            </label>
          </div>
        </div>
      )}
    </section>
  );
}

export default MusicPanel;
