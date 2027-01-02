import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false, // X-Powered-By ile teknoloji bilgisi sızdırılmaz
  serverExternalPackages: ["@node-rs/argon2", "sharp"],
  experimental: {
    serverActions: { bodySizeLimit: "110mb" }, // en büyük yükleme: 100 MB oyun ZIP
    proxyClientMaxBodySize: "110mb",
  },
  images: { unoptimized: true },
  // PDF sertifika/rapor fontları çalışma anında diskten okunur: sunucusuz pakete dahil et
  outputFileTracingIncludes: { "/**": ["./node_modules/dejavu-fonts-ttf/ttf/DejaVuSans.ttf", "./node_modules/dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf"] },
  turbopack: {
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
};

export default nextConfig;
