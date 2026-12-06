import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

/** Herkese açık sayfalar. Restoran menüleri restoranın kendi alan adı/QR'ı ile paylaşılır. */
export default function sitemap(): MetadataRoute.Sitemap {
  const url = siteUrl();
  const now = new Date();
  return [
    { url: `${url}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${url}/kayit`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${url}/giris`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
  ];
}
