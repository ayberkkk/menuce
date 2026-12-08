/**
 * Saatli fırsat (ör. "Happy hour 17:00–19:00, hafta içi"). Hem sunucu (sipariş fiyatı) hem
 * QR menü (müşterinin gördüğü fiyat) aynı hesabı kullanır. Saatler her zaman Türkiye saatidir;
 * sunucu ya da telefon hangi saat diliminde olursa olsun sonuç aynıdır.
 */

export const CAMPAIGN_TZ = "Europe/Istanbul";

/** Prisma select parçası: fırsat hesabı için gereken alanlar */
export const CAMPAIGN_SELECT = {
  campaignLabel: true,
  campaignPriceKurus: true,
  campaignDays: true,
  campaignStart: true,
  campaignEnd: true,
  campaignOnly: true,
} as const;

export interface CampaignFields {
  priceKurus: number;
  campaignLabel: string | null;
  campaignPriceKurus: number | null;
  /** 1 = Pazartesi … 7 = Pazar; boşsa her gün */
  campaignDays: number[];
  /** gece yarısından dakika (0–1440) */
  campaignStart: number | null;
  campaignEnd: number | null;
  campaignOnly: boolean;
}

/** Ürünün bir fırsat tanımı var mı (saat aralığı girilmiş mi)? */
export function hasCampaign(c: Pick<CampaignFields, "campaignStart" | "campaignEnd">): boolean {
  return c.campaignStart !== null && c.campaignEnd !== null && c.campaignStart !== c.campaignEnd;
}

/** Türkiye saatine göre haftanın günü (1–7) ve gece yarısından dakika. */
export function istanbulClock(now: Date): { day: number; minute: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: CAMPAIGN_TZ,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const day = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday")) + 1;
  return { day, minute: Number(get("hour")) * 60 + Number(get("minute")) };
}

/**
 * Fırsat şu an geçerli mi? Gece yarısını aşan aralıklar (22:00–02:00) desteklenir; o durumda
 * gece yarısından sonraki kısım bir önceki günün fırsatı sayılır.
 */
export function isCampaignActive(c: CampaignFields, now: Date = new Date()): boolean {
  if (!hasCampaign(c)) return false;
  const start = c.campaignStart!;
  const end = c.campaignEnd!;
  const { day, minute } = istanbulClock(now);
  const dayOk = (d: number) => c.campaignDays.length === 0 || c.campaignDays.includes(d);
  if (start < end) return dayOk(day) && minute >= start && minute < end;
  // gece yarısını aşan aralık
  const yesterday = day === 1 ? 7 : day - 1;
  return (dayOk(day) && minute >= start) || (dayOk(yesterday) && minute < end);
}

/** Şu an satış fiyatı (kuruş). */
export function effectivePriceKurus(c: CampaignFields, now: Date = new Date()): number {
  return c.campaignPriceKurus !== null && isCampaignActive(c, now) ? c.campaignPriceKurus : c.priceKurus;
}

/** "Yalnızca fırsat saatlerinde" olan ürün şu an menüde/siparişte yok sayılır. */
export function isOutsideCampaignWindow(c: CampaignFields, now: Date = new Date()): boolean {
  return c.campaignOnly && hasCampaign(c) && !isCampaignActive(c, now);
}

const DAY_SHORT = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];

export const minutesToHHMM = (m: number) =>
  `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export function hhmmToMinutes(v: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(v.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 24 || min > 59 || (h === 24 && min > 0)) return null;
  return h * 60 + min;
}

/** "Pzt–Cum 17:00–19:00" gibi kısa açıklama. */
export function describeCampaignWindow(c: Pick<CampaignFields, "campaignDays" | "campaignStart" | "campaignEnd">): string {
  if (c.campaignStart === null || c.campaignEnd === null) return "";
  const days = [...c.campaignDays].sort((a, b) => a - b);
  let dayText = "";
  if (days.length > 0 && days.length < 7) {
    const consecutive = days.every((d, i) => i === 0 || d === days[i - 1] + 1);
    dayText =
      consecutive && days.length > 2
        ? `${DAY_SHORT[days[0] - 1]}–${DAY_SHORT[days[days.length - 1] - 1]} `
        : `${days.map((d) => DAY_SHORT[d - 1]).join(", ")} `;
  }
  return `${dayText}${minutesToHHMM(c.campaignStart)}–${minutesToHHMM(c.campaignEnd)}`;
}
