"use client";

import Image from "next/image";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  ArrowDown, ArrowUp, Clapperboard, Copy, Download, Grid3X3, ImagePlus,
  Layers, Pin, Trash2, Upload, UserRound,
} from "lucide-react";
import {
  coverCrop, deserializeGridProject, dominantGridColor, EMPTY_GRID, GRID_ASPECTS, GRID_STORAGE_KEY,
  gridHarmony, MAX_PINS, moveGridPost, PROFILE_FIELDS, reorderGridPosts, serializeGridProject,
  toggleGridPin, type GridPost, type GridProject, type GridTheme, type PostType,
} from "@/lib/ig-grid-planner";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import { getIncomingFiles } from "@/lib/universal-drop";
import type { IncomingPayload } from "@/types/workbench";

const panel = "min-w-0 rounded-2xl border border-hairline bg-surface p-4 sm:p-5";
const field = "min-w-0 w-full rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-butter";
const button = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-hairline-strong px-3 py-2 text-xs font-semibold hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";
const primary = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg bg-butter px-3 py-2 text-xs font-semibold text-butter-ink hover:bg-butter-hover focus-visible:outline-2 focus-visible:outline-butter disabled:opacity-45";
const dragType = "application/x-creatorbench-grid-post";
const themes = {
  light: { background: "#ffffff", foreground: "#151515", divider: "#dedede", muted: "#606060", link: "#245a83", empty: "#eceef0" },
  dark: { background: "#111214", foreground: "#f7f7f7", divider: "#3a3c41", muted: "#b7b9bf", link: "#9dcaff", empty: "#292b30" },
};
const postTypes: Record<PostType, string> = { photo: "Photo", reel: "Reel", carousel: "Carousel" };

function makeCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable.");
  return { canvas, context };
}

async function decodeImage(src: string) {
  const image = new window.Image();
  image.src = src;
  await image.decode();
  return image;
}

async function prepareImage(file: File, maxSide: number) {
  const src = URL.createObjectURL(file);
  try {
    const image = await decodeImage(src);
    const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
    const { canvas, context } = makeCanvas(
      Math.max(1, Math.round(image.naturalWidth * scale)),
      Math.max(1, Math.round(image.naturalHeight * scale)),
    );
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL(file.type === "image/jpeg" ? "image/jpeg" : "image/webp", 0.86);
  } finally {
    URL.revokeObjectURL(src);
  }
}

function downloadFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function profileStats(project: GridProject) {
  const { profile, posts } = project;
  return [
    { label: "posts", value: profile.posts || String(posts.length) },
    { label: "followers", value: profile.followers || "0" },
    { label: "following", value: profile.following || "0" },
  ];
}

function wrapText(context: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.trim().split(/\s+/)) {
      const next = line ? line + " " + word : word;
      if (context.measureText(next).width <= width) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const character of word) {
        if (context.measureText(line + character).width > width && line) {
          lines.push(line);
          line = "";
        }
        line += character;
      }
    }
    lines.push(line);
  }
  return lines;
}

function drawCover(
  context: CanvasRenderingContext2D, image: HTMLImageElement,
  x: number, y: number, width: number, height: number, focalY = 50,
) {
  const crop = coverCrop(image.naturalWidth, image.naturalHeight, width / height, focalY);
  context.drawImage(image, crop.x, crop.y, crop.width, crop.height, x, y, width, height);
}

async function renderMockup(project: GridProject): Promise<Blob> {
  const width = 900;
  const gap = 3;
  const tileWidth = (width - gap * 2) / 3;
  const aspect = GRID_ASPECTS[project.aspect];
  const tileHeight = Math.round(tileWidth * aspect.height / aspect.width);
  const { profile, posts } = project;
  const theme = themes[project.theme];
  const { canvas, context } = makeCanvas(width, 1);
  const detailX = 162;
  const details = [
    { text: profile.displayName, font: "bold 22px system-ui", color: theme.foreground },
    { text: profile.bio, font: "22px system-ui", color: theme.foreground },
    { text: profile.link, font: "22px system-ui", color: theme.link },
  ].flatMap(({ text, font, color }) => {
    context.font = font;
    return text ? wrapText(context, text, width - detailX - 32).map((line) => ({ line, font, color })) : [];
  });
  const headerHeight = Math.max(164, 111 + details.length * 29);
  const rows = Math.ceil(posts.length / 3);
  const height = headerHeight + (tileHeight + gap) * rows - gap;
  if (height > 16000) throw new Error("This grid is too tall for one PNG. Save a JSON backup to keep the full grid.");
  canvas.height = height;
  context.fillStyle = theme.background;
  context.fillRect(0, 0, width, height);
  context.fillStyle = theme.empty;
  context.beginPath();
  context.arc(80, 77, 48, 0, Math.PI * 2);
  context.fill();
  if (profile.avatar) {
    const avatar = await decodeImage(profile.avatar);
    context.save();
    context.clip();
    drawCover(context, avatar, 32, 29, 96, 96);
    context.restore();
  } else {
    context.strokeStyle = theme.muted;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(80, 66, 9, 0, Math.PI * 2);
    context.moveTo(61, 98);
    context.quadraticCurveTo(61, 78, 80, 82);
    context.quadraticCurveTo(99, 78, 99, 98);
    context.stroke();
  }
  context.fillStyle = theme.foreground;
  context.font = "bold 28px system-ui";
  context.fillText("@" + (profile.handle || "yourhandle"), detailX, 51, width - detailX - 32);
  context.font = "21px system-ui";
  context.fillText(profileStats(project).map(({ value, label }) => value + " " + label).join("     "), detailX, 84, width - detailX - 32);
  details.forEach(({ line, font, color }, index) => {
    context.font = font;
    context.fillStyle = color;
    context.fillText(line, detailX, 116 + index * 29);
  });
  context.fillStyle = theme.divider;
  context.fillRect(0, headerHeight - 2, width, 2);

  for (const [index, post] of posts.entries()) {
    const image = await decodeImage(post.image);
    const x = (index % 3) * (tileWidth + gap);
    const y = headerHeight + Math.floor(index / 3) * (tileHeight + gap);
    context.fillStyle = theme.empty;
    context.fillRect(x, y, tileWidth, tileHeight);
    drawCover(context, image, x, y, tileWidth, tileHeight, post.focalY);
    const badges = [post.pinned && "Pinned", post.type !== "photo" && postTypes[post.type]].filter((label) => typeof label === "string").join(" · ");
    if (!badges) continue;
    context.font = "bold 14px system-ui";
    const badgeWidth = context.measureText(badges).width + 18;
    context.fillStyle = "rgba(0, 0, 0, 0.74)";
    context.fillRect(x + tileWidth - badgeWidth - 8, y + 8, badgeWidth, 25);
    context.fillStyle = "#ffffff";
    context.fillText(badges, x + tileWidth - badgeWidth + 1, y + 25);
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("The browser could not encode the grid PNG."));
    }, "image/png");
  });
}

function starterPosts(): GridPost[] {
  const designs = [
    ["Dune sunrise", "#c58870", "#f2caa3", "#7f4849"],
    ["Salt flats", "#e6c8a9", "#fff1ce", "#b47469"],
    ["Afterglow", "#a95e58", "#f2ba85", "#683e52"],
    ["Copper hills", "#b57155", "#f4be89", "#754641"],
    ["Desert moon", "#867c8a", "#f3d9af", "#4a4558"],
    ["Dust trail", "#dfac85", "#fae4b0", "#a46050"],
    ["Canyon wall", "#95574c", "#e8a87f", "#663c3b"],
    ["Sandstone", "#c89c7e", "#f9d9af", "#906059"],
    ["Blue hour", "#777785", "#e0c0a7", "#48435a"],
  ];

  return designs.map(([name, sky, sun, hill], index) => {
    const { canvas, context } = makeCanvas(300, 480);
    const gradient = context.createLinearGradient(0, 0, 0, 480);
    gradient.addColorStop(0, sky);
    gradient.addColorStop(1, sun);
    context.fillStyle = gradient;
    context.fillRect(0, 0, 300, 480);
    context.fillStyle = sun;
    context.beginPath();
    context.arc(72 + (index % 3) * 74, 110 + (index % 4) * 26, 26 + (index % 3) * 10, 0, Math.PI * 2);
    context.fill();
    for (let ridge = 0; ridge < 3; ridge++) {
      const y = 235 + ridge * 56;
      context.fillStyle = [sky, hill, sky][ridge];
      context.beginPath();
      context.moveTo(0, y + 36);
      context.bezierCurveTo(100, y - 115 + index * 9, 200, y + 108 - ridge * 42, 300, y - 12);
      context.lineTo(300, 480);
      context.lineTo(0, 480);
      context.fill();
    }
    return {
      id: crypto.randomUUID(), name, image: canvas.toDataURL("image/jpeg", 0.86),
      color: sky, type: index === 1 ? "reel" : index === 2 ? "carousel" : "photo",
      pinned: false, focalY: 50,
    };
  });
}

export function IgGridPlannerToolView({ incomingPayload, onRunComplete }: {
  incomingPayload?: IncomingPayload | null;
  onRunComplete?: () => void;
}) {
  const [draft, setDraft] = useState<GridProject | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropId, setDropId] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [storageError, setStorageError] = useState(false);
  const [busy, setBusy] = useState(false);
  const saved = useRef<GridProject | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const avatarInput = useRef<HTMLInputElement>(null);
  const jsonInput = useRef<HTMLInputElement>(null);
  const project = draft ?? EMPTY_GRID;
  const { profile, posts, theme, aspect } = project;
  const selectedIndex = posts.findIndex((post) => post.id === selectedId);
  const selected = posts[selectedIndex];
  const pinCount = posts.filter((post) => post.pinned).length;
  const appearance = themes[theme];
  const ratio = GRID_ASPECTS[aspect];
  const [cropColors, setCropColors] = useState<Record<string, string>>({});
  const topPosts = posts.slice(0, 9);
  const { colors, score } = gridHarmony(topPosts.map((post) => ({ ...post, color: cropColors[post.id] ?? post.color })));

  useEffect(() => {
    const timer = window.setTimeout(() => {
      let restored = EMPTY_GRID;
      try {
        const raw = localStorage.getItem(GRID_STORAGE_KEY);
        if (raw !== null) {
          const parsed = deserializeGridProject(raw);
          if (!parsed) throw new Error("Invalid saved grid");
          restored = parsed;
        }
      } catch {
        setStatus("The previous draft could not be restored.");
      }
      saved.current = restored;
      setDraft(restored);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const saveDraft = useEffectEvent((next: GridProject) => {
    try {
      localStorage.setItem(GRID_STORAGE_KEY, serializeGridProject(next));
      saved.current = next;
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  });

  useEffect(() => {
    if (draft && saved.current !== draft) saveDraft(draft);
  }, [draft]);

  useEffect(() => {
    let cancelled = false;
    const { width, height } = GRID_ASPECTS[aspect];
    const size = 12;
    const timer = window.setTimeout(() => {
      void Promise.all(posts.slice(0, 9).map(async (post) => {
        try {
          const image = await decodeImage(post.image);
          const { context } = makeCanvas(width * size, height * size);
          drawCover(context, image, 0, 0, width * size, height * size, post.focalY);
          return [post.id, dominantGridColor(context.getImageData(0, 0, width * size, height * size).data)];
        } catch {
          return [post.id, post.color];
        }
      })).then((entries) => {
        if (!cancelled) setCropColors(Object.fromEntries(entries));
      });
    }, 80);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [aspect, posts]);

  function updatePosts(change: (items: GridPost[]) => GridPost[]) {
    setDraft((current) => current ? { ...current, posts: change(current.posts) } : current);
  }

  function updateSelected(changes: Partial<Pick<GridPost, "focalY" | "type">>) {
    updatePosts((items) => items.map((post) => post.id === selectedId ? { ...post, ...changes } : post));
  }

  async function addImages(files: File[]) {
    if (!files.length || !draft || busy) return;
    setBusy(true);
    const added: GridPost[] = [];
    try {
      for (const file of files) {
        try {
          const image = await prepareImage(file, 1200);
          added.push({
            id: crypto.randomUUID(), name: file.name, image, color: "#808080",
            type: "photo", pinned: false, focalY: 50,
          });
        } catch {
          continue;
        }
      }
      if (added.length) {
        updatePosts((items) => [...items, ...added]);
        setSelectedId(added[0].id);
      }
      const skipped = files.length - added.length;
      setStatus(`Added ${added.length} ${added.length === 1 ? "image" : "images"}.${skipped ? ` Could not open ${skipped}.` : ""}`);
    } finally {
      setBusy(false);
    }
  }

  async function addAvatar(file: File) {
    setBusy(true);
    try {
      const avatar = await prepareImage(file, 360);
      setDraft((current) => current ? { ...current, profile: { ...current.profile, avatar } } : current);
      setStatus("Avatar updated.");
    } catch {
      setStatus("The avatar image could not be opened.");
    } finally {
      setBusy(false);
    }
  }

  function loadDemo() {
    let demo: GridPost[];
    try {
      demo = starterPosts();
    } catch {
      setStatus("The browser could not generate the demo covers.");
      return;
    }
    setDraft((current) => current ? {
      ...current,
      profile: {
        ...current.profile,
        handle: current.profile.handle || "dunestudio",
        displayName: current.profile.displayName || "Dune Studio",
        bio: current.profile.bio || "Color studies from the desert.",
      },
      posts: [...current.posts, ...demo],
    } : current);
    setSelectedId(demo[0].id);
    setStatus("Added nine demo covers.");
  }

  async function loadBackup(file: File, text?: string) {
    setBusy(true);
    try {
      const next = deserializeGridProject(text ?? await file.text());
      if (!next) throw new Error("Choose a valid Instagram Grid Planner JSON backup.");
      const sources = new Set(next.posts.map((post) => post.image));
      if (next.profile.avatar) sources.add(next.profile.avatar);
      for (const image of sources) {
        await decodeImage(image).catch(() => { throw new Error("The backup contains an unreadable image."); });
      }
      setDraft(next);
      setSelectedId(next.posts[0]?.id ?? null);
      setStatus("JSON backup loaded.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "The backup could not be loaded.");
      return;
    } finally {
      setBusy(false);
    }
    onRunComplete?.();
  }

  useIncomingPayload(draft ? incomingPayload : null, (payload) => {
    if (payload.kind === "image") void addImages(getIncomingFiles(payload));
    if (payload.kind === "json" && payload.file) void loadBackup(payload.file, payload.text);
  });

  function saveBackup() {
    const blob = new Blob([serializeGridProject(project)], { type: "application/json" });
    downloadFile(blob, "instagram-grid.json");
    setStatus("JSON backup downloaded.");
    onRunComplete?.();
  }

  async function exportPng() {
    setBusy(true);
    setStatus("Rendering grid mockup…");
    try {
      const blob = await renderMockup(project);
      downloadFile(blob, "instagram-grid.png");
      setStatus("Grid mockup downloaded.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "The grid mockup could not be exported.");
      return;
    } finally {
      setBusy(false);
    }
    onRunComplete?.();
  }

  function duplicateSelected(post: GridPost) {
    const duplicate = { ...post, id: crypto.randomUUID(), pinned: false };
    updatePosts((items) => {
      const next = [...items];
      const index = items.findIndex((item) => item.id === post.id);
      if (index < 0) return items;
      const after = post.pinned ? items.filter((item) => item.pinned).length : index + 1;
      next.splice(after, 0, duplicate);
      return next;
    });
    setSelectedId(duplicate.id);
  }

  function deleteSelected() {
    setSelectedId((posts[selectedIndex + 1] ?? posts[selectedIndex - 1])?.id ?? null);
    updatePosts((items) => items.filter((post) => post.id !== selectedId));
  }

  const writable = Boolean(draft) && !busy;

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 text-ink sm:px-6 lg:px-8">
      <header className="flex items-start gap-3">
        <div className="rounded-xl border border-hairline bg-surface p-2.5 text-butter">
          <Grid3X3 size={22} aria-hidden="true" />
        </div>
        <div>
          <h1 className="tracking-display text-xl font-semibold sm:text-2xl">Instagram Grid Planner</h1>
          <p className="mt-1 text-sm text-ink-muted">Arrange upcoming posts, check profile crops, and preview your feed colors.</p>
        </div>
      </header>

      <p role="status" className="text-sm text-ink-muted empty:sr-only">{status}</p>
      {storageError && (
        <p role="alert" className="rounded-lg border border-hairline bg-surface p-3 text-sm">
          Browser storage could not save this draft. Download a JSON backup to keep your edits.
        </p>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)]">
        <section
          className={panel}
          aria-labelledby="grid-preview-heading"
          onDragOver={(event) => {
            if (writable && event.dataTransfer.types.includes("Files")) {
              event.preventDefault();
              event.dataTransfer.dropEffect = "copy";
            }
          }}
          onDrop={(event) => {
            if (!event.dataTransfer.types.includes("Files")) return;
            event.preventDefault();
            void addImages(Array.from(event.dataTransfer.files));
          }}
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 id="grid-preview-heading" className="font-semibold">Profile preview</h2>
            <div className="flex flex-wrap gap-2">
              <div aria-label="Grid crop" role="group" className="inline-flex gap-1 rounded-xl border border-hairline bg-canvas p-1">
                {(["3:4", "1:1"] as const).map((value) => (
                  <button key={value} className={aspect === value ? primary : button} aria-pressed={aspect === value}
                    disabled={!writable} onClick={() => setDraft((current) => current && { ...current, aspect: value })}>
                    {value}
                  </button>
                ))}
              </div>
              <div aria-label="Preview theme" role="group" className="inline-flex gap-1 rounded-xl border border-hairline bg-canvas p-1">
                {(["light", "dark"] as GridTheme[]).map((value) => (
                  <button key={value} className={theme === value ? primary : button} aria-pressed={theme === value}
                    disabled={!writable} onClick={() => setDraft((current) => current && { ...current, theme: value })}>
                    {value === "light" ? "Light" : "Dark"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-hairline"
            style={{ backgroundColor: appearance.background, color: appearance.foreground }}>
            <div className="flex items-start gap-4 border-b px-4 py-5 sm:gap-6 sm:px-7" style={{ borderColor: appearance.divider }}>
              <div className="relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-full sm:size-20"
                style={{ backgroundColor: appearance.empty, color: appearance.muted }}>
                {profile.avatar
                  ? <Image src={profile.avatar} alt="Profile avatar" unoptimized fill draggable={false} className="object-cover" />
                  : <UserRound size={28} aria-hidden="true" />}
              </div>
              <div className="min-w-0 space-y-2">
                <p className="break-all text-lg font-bold">@{profile.handle || "yourhandle"}</p>
                <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs sm:text-sm">
                  {profileStats(project).map(({ label, value }) => (
                    <div key={label} className="flex gap-1">
                      <dt className="order-2">{label}</dt>
                      <dd className="font-semibold">{value}</dd>
                    </div>
                  ))}
                </dl>
                {profile.displayName && <p className="break-words text-sm font-semibold">{profile.displayName}</p>}
                {profile.bio && <p className="whitespace-pre-wrap break-words text-sm">{profile.bio}</p>}
                {profile.link && <p className="break-all text-sm font-medium" style={{ color: appearance.link }}>{profile.link}</p>}
              </div>
            </div>

            {posts.length ? (
              <ol className="grid grid-cols-3 gap-0.5">
                {posts.map((post, index) => (
                  <li key={post.id} className="min-w-0"
                    onDragOver={(event) => {
                      if (!draggedId || draggedId === post.id || !writable || !event.dataTransfer.types.includes(dragType)
                        || posts.find((item) => item.id === draggedId)?.pinned !== post.pinned) return;
                      event.preventDefault();
                      event.dataTransfer.dropEffect = "move";
                      setDropId(post.id);
                    }}
                    onDragLeave={() => setDropId((current) => current === post.id ? null : current)}
                    onDrop={(event) => {
                      if (!writable || !event.dataTransfer.types.includes(dragType)) return;
                      event.preventDefault();
                      const id = event.dataTransfer.getData(dragType);
                      if (id === draggedId) updatePosts((items) => reorderGridPosts(items, id, post.id));
                      setDraggedId(null);
                      setDropId(null);
                    }}>
                    <button
                      type="button"
                      aria-label={`Post ${index + 1}, ${post.name}, ${postTypes[post.type]}${post.pinned ? ", pinned" : ""}`}
                      aria-pressed={post.id === selectedId}
                      disabled={!writable}
                      draggable={writable}
                      onDragStart={(event) => {
                        event.dataTransfer.setData(dragType, post.id);
                        event.dataTransfer.effectAllowed = "move";
                        setDraggedId(post.id);
                        setSelectedId(post.id);
                      }}
                      onDragEnd={() => { setDraggedId(null); setDropId(null); }}
                      onClick={() => setSelectedId(post.id)}
                      className={`relative block w-full overflow-hidden focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-butter ${writable ? "cursor-grab active:cursor-grabbing" : ""}`}
                      style={{ aspectRatio: `${ratio.width} / ${ratio.height}`, backgroundColor: appearance.empty }}
                    >
                      <Image src={post.image} alt="" unoptimized fill draggable={false} className="pointer-events-none object-cover"
                        style={{ objectPosition: `50% ${post.focalY}%` }} />
                      <span className="pointer-events-none absolute right-2 top-2 flex flex-wrap justify-end gap-1 text-white" aria-hidden="true">
                        {post.pinned && <span title="Pinned" className="rounded-md bg-black/75 p-1"><Pin size={14} fill="currentColor" /></span>}
                        {post.type === "reel" && <span title="Reel" className="rounded-md bg-black/75 p-1"><Clapperboard size={14} /></span>}
                        {post.type === "carousel" && <span title="Carousel" className="rounded-md bg-black/75 p-1"><Layers size={14} /></span>}
                      </span>
                      {(post.id === selectedId || post.id === dropId) && (
                        <span aria-hidden="true" className="pointer-events-none absolute inset-0 border-[3px] border-butter" />
                      )}
                    </button>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="grid min-h-56 place-items-center px-4 py-8 text-center">
                <div className="space-y-3">
                  <ImagePlus className="mx-auto" size={28} aria-hidden="true" />
                  <p className="text-sm font-semibold">Drop images here to start your grid</p>
                  <button className={primary} disabled={!writable} onClick={() => imageInput.current?.click()}>Choose images</button>
                </div>
              </div>
            )}
          </div>

          <div className="mt-5" aria-labelledby="harmony-heading" role="group">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 id="harmony-heading" className="text-sm font-semibold">Feed Color Harmony</h3>
              {score !== null && <p className="text-xs font-medium tabular-nums" title="Average RGB similarity across the visible swatches">Harmony score <strong>{score}/100</strong></p>}
            </div>
            {colors.length ? (
              <ol className="mt-2 flex flex-wrap gap-2" aria-label="Dominant colors in grid order">
                {colors.map((color, index) => (
                  <li key={topPosts[index].id} className="min-w-0 flex-1 basis-14 text-center" aria-label={`Post ${index + 1}, ${color}`}>
                    <div className="h-7 rounded-md border border-hairline" style={{ backgroundColor: color }} />
                    <span className="block truncate font-mono text-[11px] text-ink-muted">{color}</span>
                  </li>
                ))}
              </ol>
            ) : <p className="mt-1 text-xs text-ink-muted">Dominant colors appear here for your first nine posts.</p>}
          </div>
        </section>

        <div className="space-y-4">
          <section className={panel} aria-labelledby="grid-edit-heading">
            <h2 id="grid-edit-heading" className="font-semibold">Grid editor</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className={primary} disabled={!writable} onClick={() => imageInput.current?.click()}>
                <Upload size={14} aria-hidden="true" /> Add images
              </button>
              <button className={button} disabled={!writable} onClick={loadDemo}>Starter Demo Grid</button>
            </div>
            <input ref={imageInput} type="file" accept="image/*" multiple hidden onChange={(event) => {
              void addImages(Array.from(event.currentTarget.files ?? []));
              event.currentTarget.value = "";
            }} />
            <p className="mt-3 text-xs text-ink-muted">Drag posts to reorder within the pinned or unpinned group. Select a post to edit its cover.</p>

            {selected && (
              <fieldset disabled={!writable} className="mt-4 min-w-0 space-y-3 rounded-xl border border-hairline bg-canvas p-3">
                <legend className="max-w-full truncate px-1 text-sm font-semibold" title={selected.name}>{selected.name}</legend>
                <label className="block space-y-1 text-xs font-medium">
                  <span>Post type</span>
                  <select className={field} value={selected.type}
                    onChange={(event) => updateSelected({ type: event.target.value as PostType })}>
                    <option value="photo">Photo</option>
                    <option value="reel">Reel</option>
                    <option value="carousel">Carousel</option>
                  </select>
                </label>
                <label className="block space-y-1 text-xs font-medium">
                  <span>Vertical focal point <span className="text-ink-muted">{selected.focalY}%</span></span>
                  <input type="range" className="block w-full accent-butter" min={0} max={100} value={selected.focalY}
                    onChange={(event) => updateSelected({ focalY: Number(event.target.value) })} />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button className={button} aria-label="Move post up" title="Move up"
                    disabled={posts[selectedIndex - 1]?.pinned !== selected.pinned}
                    onClick={() => updatePosts((items) => moveGridPost(items, selected.id, -1))}>
                    <ArrowUp size={14} aria-hidden="true" />
                  </button>
                  <button className={button} aria-label="Move post down" title="Move down"
                    disabled={posts[selectedIndex + 1]?.pinned !== selected.pinned}
                    onClick={() => updatePosts((items) => moveGridPost(items, selected.id, 1))}>
                    <ArrowDown size={14} aria-hidden="true" />
                  </button>
                  <button className={button} aria-pressed={selected.pinned} disabled={!selected.pinned && pinCount >= MAX_PINS}
                    onClick={() => updatePosts((items) => toggleGridPin(items, selected.id))}>
                    <Pin size={14} aria-hidden="true" /> {selected.pinned ? "Unpin" : "Pin"}
                  </button>
                  <button className={button} aria-label="Duplicate post" title="Duplicate" onClick={() => duplicateSelected(selected)}>
                    <Copy size={14} aria-hidden="true" />
                  </button>
                  <button className={button} aria-label="Delete post" title="Delete" onClick={deleteSelected}>
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
                <p className="text-xs text-ink-muted">{pinCount}/{MAX_PINS} pinned</p>
              </fieldset>
            )}
          </section>

          <section className={panel} aria-labelledby="grid-profile-heading">
            <h2 id="grid-profile-heading" className="font-semibold">Edit profile</h2>
            <fieldset className="mt-3 min-w-0 space-y-3" disabled={!writable}>
              <div className="flex flex-wrap gap-2">
                <button className={button} onClick={() => avatarInput.current?.click()}>{profile.avatar ? "Change avatar" : "Upload avatar"}</button>
                {profile.avatar && (
                  <button className={button} onClick={() => setDraft((current) => current && {
                    ...current, profile: { ...current.profile, avatar: null },
                  })}>Remove avatar</button>
                )}
              </div>
              <input ref={avatarInput} type="file" accept="image/*" hidden onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (file) void addAvatar(file);
                event.currentTarget.value = "";
              }} />
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(PROFILE_FIELDS) as (keyof typeof PROFILE_FIELDS)[]).map((key) => {
                  const { label, maxLength } = PROFILE_FIELDS[key];
                  const props = {
                    className: field,
                    maxLength,
                    value: profile[key],
                    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
                      const value = key === "handle" ? event.target.value.replace(/^@+/, "") : event.target.value;
                      setDraft((current) => current && { ...current, profile: { ...current.profile, [key]: value } });
                    },
                  };
                  const countField = key === "posts" || key === "followers" || key === "following";
                  return (
                    <label key={key} className={`min-w-0 space-y-1 text-xs font-medium ${countField ? "" : "col-span-3"}`}>
                      <span>{label}</span>
                      {key === "bio"
                        ? <textarea {...props} rows={3} />
                        : <input {...props} placeholder={key === "posts" ? String(posts.length) : countField ? "0" : undefined} />}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </section>

          <section className={panel} aria-labelledby="grid-export-heading">
            <h2 id="grid-export-heading" className="font-semibold">Export &amp; backup</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className={primary} disabled={!writable || !posts.length} onClick={() => void exportPng()}>
                <Download size={14} aria-hidden="true" /> Export Grid Mockup PNG
              </button>
              <button className={button} disabled={!writable} onClick={saveBackup}>Save JSON</button>
              <button className={button} disabled={!writable} onClick={() => jsonInput.current?.click()} aria-describedby="grid-load-note">Load JSON</button>
              <input ref={jsonInput} type="file" accept=".json,application/json" hidden onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (file) void loadBackup(file);
                event.currentTarget.value = "";
              }} />
            </div>
            <p id="grid-load-note" className="mt-3 text-xs text-ink-muted">Loading a backup replaces the current draft.</p>
          </section>
        </div>
      </div>
    </div>
  );
}
