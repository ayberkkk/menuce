/**
 * Gün ve ay sınırları Europe/Istanbul saatine göre hesaplanır (sunucunun saat diliminden bağımsız).
 */
export const TIME_ZONE = "Europe/Istanbul";

function offsetMinutes(at: Date): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, timeZoneName: "longOffset" })
    .formatToParts(at)
    .find((p) => p.type === "timeZoneName")?.value; // "GMT+03:00"
  const m = /GMT([+-])(\d{2}):(\d{2})/.exec(name ?? "");
  if (!m) return 0;
  const sign = m[1] === "-" ? -1 : 1;
  return sign * (Number(m[2]) * 60 + Number(m[3]));
}

/** İstanbul takvimine göre tarih parçaları. */
export function istanbulDateParts(at: Date = new Date()): { year: number; month: number; day: number } {
  const [year, month, day] = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .format(at)
    .split("-")
    .map(Number);
  return { year, month, day };
}

/** İstanbul'da verilen takvim gününün başlangıç anı (UTC Date). */
export function istanbulMidnight(year: number, month: number, day: number): Date {
  const guess = new Date(Date.UTC(year, month - 1, day));
  return new Date(guess.getTime() - offsetMinutes(guess) * 60_000);
}

export function startOfIstanbulDay(at: Date = new Date()): Date {
  const { year, month, day } = istanbulDateParts(at);
  return istanbulMidnight(year, month, day);
}

export function startOfIstanbulMonth(at: Date = new Date()): Date {
  const { year, month } = istanbulDateParts(at);
  return istanbulMidnight(year, month, 1);
}

const pad = (n: number) => String(n).padStart(2, "0");

/** İstanbul takvimine göre "YYYY-MM-DD". */
export function istanbulIsoDate(at: Date = new Date()): string {
  const { year, month, day } = istanbulDateParts(at);
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** "YYYY-MM-DD" tarihine gün ekler (takvim aritmetiği, saat diliminden bağımsız). */
export function addDaysIso(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

/** İki uç dahil gün aralığını [başlangıç, bitiş) anlarına çevirir (İstanbul gece yarıları). */
export function istanbulDayRange(from: string, to: string): { start: Date; end: Date } {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = addDaysIso(to, 1).split("-").map(Number);
  return { start: istanbulMidnight(fy, fm, fd), end: istanbulMidnight(ty, tm, td) };
}

/** İki tarih arasındaki gün sayısı (iki uç dahil). */
export function daysBetweenInclusive(from: string, to: string): number {
  const n = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return Date.UTC(y, m - 1, d) / 86_400_000;
  };
  return n(to) - n(from) + 1;
}
