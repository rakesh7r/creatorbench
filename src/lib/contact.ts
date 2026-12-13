const RAW_X_HANDLE =
  process.env.NEXT_PUBLIC_CREATOR_X_HANDLE?.trim().replace(/^@+/, "") ||
  "rakesh7r";

export const X_HANDLE = RAW_X_HANDLE;
export const X_PROFILE_URL = `https://x.com/${X_HANDLE}`;

export const CREATOR_NAME =
  process.env.NEXT_PUBLIC_CREATOR_NAME?.trim() || "Rakesh";

export const CREATOR_AVATAR_URL =
  process.env.NEXT_PUBLIC_CREATOR_AVATAR_URL?.trim() || "/icon-512.png";
