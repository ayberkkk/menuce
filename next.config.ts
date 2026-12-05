import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Docker imajı için bağımsız sunucu çıktısı
  output: "standalone",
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
