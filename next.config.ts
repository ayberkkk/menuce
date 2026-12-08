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
  // Yanıtlarda "X-Powered-By: Next.js" gönderilmez
  poweredByHeader: false,
  // Yapay zekâ ayrı sayfadan ana sayfadaki bölüme taşındı; eski bağlantılar bozulmasın
  async redirects() {
    return [{ source: "/yapay-zeka", destination: "/#yapay-zeka", permanent: true }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Tarayıcı siteye bir yıl boyunca yalnızca https ile bağlanır (http isteğini kendisi yükseltir)
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Panel ve kasa ekranları başka bir sitede çerçeve içine alınamaz (tıklama tuzağı)
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
        ],
      },
    ];
  },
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
