import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false, // X-Powered-By ile teknoloji bilgisi sızdırılmaz
  serverExternalPackages: ["@node-rs/argon2", "sharp"],
  experimental: {
    serverActions: { bodySizeLimit: "110mb" }, // en büyük yükleme: 100 MB oyun ZIP
    proxyClientMaxBodySize: "110mb",
  },
  images: { unoptimized: true },
  turbopack: {
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
};

export default nextConfig;
