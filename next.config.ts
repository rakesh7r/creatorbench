import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    ignoreIssue: [
      {
        path: /@ffmpeg[\\/+]ffmpeg.*classes\.js$/,
        title: /^Module not found/,
      },
      {
        path: /@ffmpeg[\\/+]/,
        title: /expression is too dynamic/i,
      },
    ],
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
