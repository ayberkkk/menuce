/**
 * Sitenin kimliği: arama motoru ve paylaşım kartlarında kullanılan ad, adres ve açıklamalar.
 * Mutlak adres üretimde PUBLIC_BASE_URL'den gelir (yoksa AUTH_URL, o da yoksa yerel adres).
 */
export const SITE = {
  name: "Menüce",
  slogan: "Menün cebinde",
  title: "Menüce · Restoranlar için QR menü ve sipariş sistemi",
  description:
    "Restoranlar için QR menü, masadan sipariş, garson, mutfak ve kasa ekranları. Müşteri QR kodu okutur, sipariş mutfağa ve kasaya anında düşer. Tüm şubeler tek panelde; 7 gün ücretsiz.",
  keywords: [
    "QR menü",
    "dijital menü",
    "restoran QR menü",
    "karekod menü",
    "masadan sipariş",
    "restoran sipariş sistemi",
    "adisyon programı",
    "restoran kasa programı",
    "mutfak ekranı",
    "garson tablet",
    "kafe QR menü",
  ],
  /** Aylık plan, kuruş */
  priceKurus: 24999,
  locale: "tr_TR",
  instagram: "menuceapp",
} as const;

export const INSTAGRAM_URL = `https://www.instagram.com/${SITE.instagram}/`;

export function siteUrl(): string {
  const raw = process.env.PUBLIC_BASE_URL || process.env.AUTH_URL || "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

/** JSON-LD'yi <script> içine güvenle yazar (`<` kaçışlı; Next belgesindeki öneri). */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\u003c");
}
