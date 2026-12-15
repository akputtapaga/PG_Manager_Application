import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite (local zero-setup database) must stay a server-only external package.
  devIndicators: false,
  serverExternalPackages: ["@electric-sql/pglite"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    serverActions: {
      // ID photos and selfies are uploaded through server actions.
      bodySizeLimit: "8mb",
    },
  },
};

export default nextConfig;
