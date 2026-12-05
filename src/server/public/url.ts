import "server-only";

/**
 * QR kodlara yazılan mutlak adresin kökü. Üretimde PUBLIC_BASE_URL ayarlanmalı
 * (ör. https://menuce.example.com); yoksa AUTH_URL, o da yoksa isteğin kökü kullanılır.
 */
export function publicBaseUrl(fallbackOrigin?: string): string {
  const raw = process.env.PUBLIC_BASE_URL || process.env.AUTH_URL || fallbackOrigin;
  if (!raw) throw new Error("PUBLIC_BASE_URL tanımlı değil");
  return raw.replace(/\/+$/, "");
}

export function publicMenuPath(restaurantSlug: string, branchSlug: string): string {
  return `/m/${restaurantSlug}/${branchSlug}`;
}

/** Masaya özel QR adresi: menü + (şubede açıksa) sipariş. */
export function publicTablePath(restaurantSlug: string, branchSlug: string, token: string): string {
  return `${publicMenuPath(restaurantSlug, branchSlug)}/masa/${token}`;
}
