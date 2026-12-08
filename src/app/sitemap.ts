import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { siteUrl } from "@/lib/site";

/**
 * Herkese açık sayfalar. Restoran menüleri restoranın kendi alan adı/QR'ı ile paylaşılır.
 * Giriş sayfası arama sonucunda değer taşımaz (noindex), listede yok.
 * Her istekte üretilir; neden için robots.ts'e bakın.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const url = siteUrl();
  const now = new Date();
  return [
    { url: `${url}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${url}/yapay-zeka`, lastModified: now, changeFrequency: "monthly", priority: 0.9 },
    { url: `${url}/kayit`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
  ];
}
