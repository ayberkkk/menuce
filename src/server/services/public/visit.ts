import "server-only";
import { istanbulClock } from "@/lib/campaign";
import { istanbulDateParts } from "@/lib/time";
import { withTenant } from "@/server/db/tenant";
import { resolvePublicBranch } from "./menu";

/**
 * QR menü açılış sayacı. Misafir hakkında hiçbir şey saklanmaz: yalnızca şube × gün × saat ×
 * kaynak başına bir sayı artar. Aynı misafirin sayfayı yenilemesi istemcide elenir
 * (oturum başına bir kez gönderilir).
 */

export const VISIT_SOURCES = ["QR", "TABLE", "GOOGLE", "LINK"] as const;
export type VisitSource = (typeof VISIT_SOURCES)[number];

/** İstemcinin bildirdiği ipuçlarından kaynağı belirler. */
export function classifyVisit(hint: string | null | undefined, referrer: string | null | undefined): VisitSource {
  if (hint === "table") return "TABLE";
  if (hint === "qr") return "QR";
  if (referrer) {
    try {
      const host = new URL(referrer).hostname;
      if (/(^|\.)google\.[a-z.]+$/i.test(host) || host === "maps.app.goo.gl" || host.endsWith(".g.page")) return "GOOGLE";
    } catch {
      // geçersiz adres: diğer
    }
  }
  return "LINK";
}

/** Ziyareti sayar. Restoran/şube bulunamazsa (pasif, yanlış adres) sessizce false döner. */
export async function recordMenuVisit(
  restaurantSlug: string,
  branchSlug: string,
  source: VisitSource,
  now: Date = new Date(),
): Promise<boolean> {
  const ref = await resolvePublicBranch(restaurantSlug, branchSlug);
  if (!ref) return false;
  const { year, month, day } = istanbulDateParts(now);
  const { minute } = istanbulClock(now);
  const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const hour = Math.floor(minute / 60);
  await withTenant({ restaurantId: ref.restaurantId }, (db) =>
    // Tek ifadeyle artırma: aynı anda gelen ziyaretler birbirini ezmez
    db.$executeRaw`
      INSERT INTO "MenuVisitStat" ("id", "restaurantId", "branchId", "day", "hour", "source", "count")
      VALUES (gen_random_uuid()::text, ${ref.restaurantId}, ${ref.branchId}, ${date}::date, ${hour}, ${source}::"VisitSource", 1)
      ON CONFLICT ("branchId", "day", "hour", "source") DO UPDATE SET "count" = "MenuVisitStat"."count" + 1`,
  );
  return true;
}
