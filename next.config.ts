import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Uçtan uca testler ayrı klasöre derler; çalışan dev sunucusuyla çakışmaz
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Docker imajı için bağımsız sunucu çıktısı
  // (uçtan uca testler `next start` kullanır; orada standalone gerekmez)
  output: process.env.NEXT_DIST_DIR ? undefined : "standalone",
  // Cache Components kapalı: oturuma bağlı paneller her istekte dinamik render edilir,
  // herkese açık QR menü sayfası revalidateTag ile önbelleklenir.
  cacheComponents: false,
  serverExternalPackages: ["@node-rs/argon2", "sharp"],
  experimental: {
    // görsel yükleme (en fazla 5 MB) + form alanları
    serverActions: { bodySizeLimit: "6mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
