import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { siteUrl } from "@/lib/site";

/**
 * Tanıtım sayfası ve restoranların herkese açık menüleri taranır; panel, şube ekranları,
 * API ve masaya özel QR adresleri (gizli anahtar içerir) taranmaz.
 * Her istekte üretilir: adres çalışma anındaki PUBLIC_BASE_URL'den gelir (Docker imajı
 * derlenirken bu değişken yoktur; derlemede üretilseydi içine localhost yazılırdı).
 */
export default async function robots(): Promise<MetadataRoute.Robots> {
  await connection();
  const url = siteUrl();
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/m/"],
      disallow: ["/panel", "/sube", "/platform", "/sec", "/abonelik", "/yetkisiz", "/yazdir", "/api/", "/m/*/masa/"],
    },
    sitemap: `${url}/sitemap.xml`,
    host: url,
  };
}
