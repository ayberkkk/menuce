/**
 * Menüce aboneliği: kayıttan sonra 7 gün ücretsiz deneme, ardından aylık plan.
 * Şube sayısında sınır yoktur. Saf fonksiyonlar (DB'ye dokunmaz, birim testli).
 *
 * Şu an Menüce tamamen ücretsizdir: ücretlendirme yalnızca MENUCE_BILLING=on iken devreye girer
 * (erişim kilidi, deneme bandı, /abonelik sayfası, platformdaki ödeme onayı).
 */

/** Ücretlendirme açık mı? Varsayılan kapalı: herkes süresiz ve ücretsiz kullanır. */
export function billingEnabled(): boolean {
  return process.env.MENUCE_BILLING === "on";
}

export const TRIAL_DAYS = 7;
/** Aylık ücret: 249,99 TL (kuruş). */
export const MONTHLY_PRICE_KURUS = 24_999;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface SubscriptionDates {
  trialEndsAt: Date;
  paidUntil: Date | null;
}

export type SubscriptionStatus = "TRIAL" | "ACTIVE" | "EXPIRED";

export function trialEndFrom(start: Date): Date {
  return new Date(start.getTime() + TRIAL_DAYS * DAY_MS);
}

/** Erişimin sona erdiği an: deneme bitişi ile ödenmiş sürenin sonundan hangisi geçse. */
export function accessUntil(s: SubscriptionDates): Date {
  return s.paidUntil && s.paidUntil > s.trialEndsAt
    ? s.paidUntil
    : s.trialEndsAt;
}

export function hasAccess(s: SubscriptionDates, now = new Date()): boolean {
  return accessUntil(s) > now;
}

/** Bitişe kalan gün (yukarı yuvarlanır); geçtiyse 0. */
export function daysUntil(endsAt: Date, now = new Date()): number {
  return Math.max(0, Math.ceil((endsAt.getTime() - now.getTime()) / DAY_MS));
}

export function subscriptionState(s: SubscriptionDates, now = new Date()) {
  const endsAt = accessUntil(s);
  const paid = s.paidUntil !== null && s.paidUntil > now;
  const status: SubscriptionStatus =
    endsAt <= now ? "EXPIRED" : paid ? "ACTIVE" : "TRIAL";
  const daysLeft = daysUntil(endsAt, now);
  return { status, endsAt, daysLeft };
}

/**
 * Ödeme alındığında yeni paidUntil: süre bitmediyse kalan sürenin üstüne, bittiyse bugünden itibaren 1 ay.
 * Deneme sürerken ödenirse deneme günleri yanmaz.
 */
export function extendOneMonth(s: SubscriptionDates, now = new Date()): Date {
  const from = new Date(Math.max(now.getTime(), accessUntil(s).getTime()));
  return addMonthsUTC(from, 1);
}

/** Ay sonu taşmasın: 31 Ocak + 1 ay = 28/29 Şubat (3 Mart değil). */
export function addMonthsUTC(d: Date, months: number): Date {
  const next = new Date(d);
  const day = next.getUTCDate();
  next.setUTCDate(1);
  next.setUTCMonth(next.getUTCMonth() + months);
  const lastDay = new Date(
    Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0),
  ).getUTCDate();
  next.setUTCDate(Math.min(day, lastDay));
  return next;
}

export const SUBSCRIPTION_STATUS_LABEL: Record<SubscriptionStatus, string> = {
  TRIAL: "Deneme",
  ACTIVE: "Aylık plan",
  EXPIRED: "Süresi doldu",
};

/** 2026-12-13 → "13 Aralık 2026" (İstanbul saatine göre) */
export function formatSubscriptionDate(d: Date): string {
  return d.toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Istanbul",
  });
}
