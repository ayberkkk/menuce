import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

/**
 * Tanıtım sayfası ve restoranların herkese açık menüleri taranır; panel, şube ekranları,
 * API ve masaya özel QR adresleri (gizli anahtar içerir) taranmaz.
 */
export default function robots(): MetadataRoute.Robots {
  const url = siteUrl();
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/m/"],
      disallow: ["/panel", "/sube", "/platform", "/sec", "/abonelik", "/yetkisiz", "/api/", "/m/*/masa/"],
    },
    sitemap: `${url}/sitemap.xml`,
    host: url,
  };
}
