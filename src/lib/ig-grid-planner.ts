export const GRID_ASPECTS = {
  "3:4": { width: 3, height: 4 },
  "1:1": { width: 1, height: 1 },
} as const;

export const MAX_PINS = 3;
export const GRID_STORAGE_KEY = "creatorbench:ig-grid-planner:v1";

export type GridAspect = keyof typeof GRID_ASPECTS;
export type GridTheme = "light" | "dark";
export type PostType = "photo" | "reel" | "carousel";

export interface GridPost {
  id: string;
  name: string;
  image: string;
  color: string;
  type: PostType;
  pinned: boolean;
  focalY: number;
}

export const PROFILE_FIELDS = {
  handle: { label: "Handle", maxLength: 30 },
  displayName: { label: "Display name", maxLength: 64 },
  bio: { label: "Bio", maxLength: 150 },
  link: { label: "Link", maxLength: 200 },
  posts: { label: "Posts", maxLength: 12 },
  followers: { label: "Followers", maxLength: 12 },
  following: { label: "Following", maxLength: 12 },
} as const;

type ProfileField = keyof typeof PROFILE_FIELDS;
export type GridProfile = Record<ProfileField, string> & { avatar: string | null };

export interface GridProject {
  aspect: GridAspect;
  theme: GridTheme;
  profile: GridProfile;
  posts: GridPost[];
}

export const EMPTY_GRID: GridProject = {
  aspect: "3:4",
  theme: "light",
  profile: { handle: "", displayName: "", bio: "", link: "", posts: "", followers: "", following: "", avatar: null },
  posts: [],
};

export function sortGridPosts(posts: readonly GridPost[]): GridPost[] {
  const pinned: GridPost[] = [];
  const unpinned: GridPost[] = [];
  for (const post of posts) {
    if (post.pinned && pinned.length < MAX_PINS) pinned.push(post);
    else unpinned.push(post.pinned ? { ...post, pinned: false } : post);
  }
  return [...pinned, ...unpinned];
}

export function toggleGridPin(posts: GridPost[], id: string): GridPost[] {
  const target = posts.find((post) => post.id === id);
  if (!target || (!target.pinned && posts.filter((post) => post.pinned).length >= MAX_PINS)) return posts;
  return sortGridPosts(posts.map((post) => post === target ? { ...post, pinned: !post.pinned } : post));
}

export function reorderGridPosts(posts: GridPost[], sourceId: string, targetId: string): GridPost[] {
  const from = posts.findIndex((post) => post.id === sourceId);
  const to = posts.findIndex((post) => post.id === targetId);
  if (from < 0 || to < 0 || from === to || posts[from].pinned !== posts[to].pinned) return posts;
  const reordered = [...posts];
  const [post] = reordered.splice(from, 1);
  reordered.splice(to, 0, post);
  return reordered;
}

export function moveGridPost(posts: GridPost[], id: string, direction: -1 | 1): GridPost[] {
  const index = posts.findIndex((post) => post.id === id);
  const neighbor = index < 0 ? undefined : posts[index + direction];
  return neighbor ? reorderGridPosts(posts, id, neighbor.id) : posts;
}

export function coverCrop(width: number, height: number, aspect: number, focalY = 50) {
  const cropWidth = Math.min(width, height * aspect);
  const cropHeight = Math.min(height, width / aspect);
  return {
    x: (width - cropWidth) / 2,
    y: (height - cropHeight) * Math.max(0, Math.min(100, focalY)) / 100,
    width: cropWidth,
    height: cropHeight,
  };
}

export function dominantGridColor(pixels: ArrayLike<number>): string {
  const buckets = new Map<number, { count: number; red: number; green: number; blue: number }>();
  let dominant;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    const [red, green, blue] = [pixels[i], pixels[i + 1], pixels[i + 2]];
    const key = ((red >> 5) << 6) | ((green >> 5) << 3) | (blue >> 5);
    const bucket = buckets.get(key) ?? { count: 0, red: 0, green: 0, blue: 0 };
    bucket.count++;
    bucket.red += red;
    bucket.green += green;
    bucket.blue += blue;
    buckets.set(key, bucket);
    if (!dominant || bucket.count > dominant.count) dominant = bucket;
  }
  if (!dominant) return "#808080";
  const { count, red, green, blue } = dominant;
  return "#" + [red, green, blue].map((channel) => Math.round(channel / count).toString(16).padStart(2, "0")).join("");
}

export function gridHarmony(posts: readonly GridPost[]) {
  const colors = posts.slice(0, 9).map((post) => post.color);
  const rgb = colors.map((color) => [1, 3, 5].map((offset) => parseInt(color.slice(offset, offset + 2), 16)));
  let distance = 0;
  let pairs = 0;
  for (let i = 0; i < rgb.length; i++) {
    for (let j = 0; j < i; j++) {
      distance += Math.hypot(...rgb[i].map((channel, index) => channel - rgb[j][index]));
      pairs++;
    }
  }
  return { colors, score: pairs ? Math.round(100 * (1 - distance / (pairs * 255 * Math.sqrt(3)))) : null };
}

export function serializeGridProject(project: GridProject): string {
  return JSON.stringify({ version: 1, ...project });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function isLocalImage(value: unknown): value is string {
  return typeof value === "string" && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
}

function isGridPost(value: unknown): value is GridPost {
  return isRecord(value)
    && typeof value.id === "string" && value.id.length > 0
    && typeof value.name === "string" && isLocalImage(value.image)
    && typeof value.color === "string" && /^#[\da-f]{6}$/i.test(value.color)
    && (value.type === "photo" || value.type === "reel" || value.type === "carousel")
    && typeof value.pinned === "boolean"
    && typeof value.focalY === "number" && value.focalY >= 0 && value.focalY <= 100;
}

export function deserializeGridProject(raw: string): GridProject | null {
  try {
    const data: unknown = JSON.parse(raw);
    if (!isRecord(data) || data.version !== 1
      || (data.aspect !== "3:4" && data.aspect !== "1:1")
      || (data.theme !== "light" && data.theme !== "dark")
      || !isRecord(data.profile)
      || (data.profile.avatar !== null && !isLocalImage(data.profile.avatar))
      || !Array.isArray(data.posts) || !data.posts.every(isGridPost)
      || new Set(data.posts.map((post) => post.id)).size !== data.posts.length) return null;

    const profile = { ...EMPTY_GRID.profile, avatar: data.profile.avatar };
    for (const key of Object.keys(PROFILE_FIELDS) as ProfileField[]) {
      const value = data.profile[key];
      if (typeof value !== "string" || value.length > PROFILE_FIELDS[key].maxLength) return null;
      profile[key] = value;
    }
    const posts = data.posts.map(({ id, name, image, color, type, pinned, focalY }) => ({
      id, name, image, color, type, pinned, focalY,
    }));
    return { aspect: data.aspect, theme: data.theme, profile, posts: sortGridPosts(posts) };
  } catch {
    return null;
  }
}
