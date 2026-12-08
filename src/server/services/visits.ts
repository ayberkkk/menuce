import "server-only";
import type { TenantContext } from "@/server/auth/permissions";
import { withTenant } from "@/server/db/tenant";
import { istanbulDateParts } from "@/lib/time";
import { assertAdmin } from "./guards";
import type { VisitSource } from "./public/visit";

/** Menü ziyaret istatistiği (yönetici). Gün/saat Türkiye saatine göredir. */

export interface VisitStats {
  days: number;
  total: number;
  /** Son N gün, eskiden yeniye; ziyaret olmayan günler 0 */
  daily: { day: string; count: number }[];
  /** 0–23 saat dağılımı (dönem toplamı) */
  hourly: number[];
  bySource: Record<VisitSource, number>;
  byBranch: { branchId: string; name: string; count: number }[];
}

const dayKey = (d: Date) => d.toISOString().slice(0, 10);

export async function getVisitStats(
  ctx: TenantContext,
  opts: { days?: number; branchId?: string | null } = {},
  now: Date = new Date(),
): Promise<VisitStats> {
  assertAdmin(ctx);
  const days = Math.min(Math.max(opts.days ?? 30, 1), 365);
  const { year, month, day } = istanbulDateParts(now);
  // @db.Date alanları UTC gece yarısı olarak gelir; takvim günü karşılaştırması bu yüzden UTC'de
  const today = new Date(Date.UTC(year, month - 1, day));
  const from = new Date(today.getTime() - (days - 1) * 86_400_000);

  const { rows, branches } = await withTenant(ctx, async (db) => {
    const rows = await db.menuVisitStat.findMany({
      where: { day: { gte: from, lte: today }, ...(opts.branchId ? { branchId: opts.branchId } : {}) },
      select: { branchId: true, day: true, hour: true, source: true, count: true },
    });
    const branches = await db.branch.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } });
    return { rows, branches };
  });

  const daily = new Map<string, number>();
  for (let i = 0; i < days; i++) daily.set(dayKey(new Date(from.getTime() + i * 86_400_000)), 0);
  const hourly = Array.from({ length: 24 }, () => 0);
  const bySource: Record<VisitSource, number> = { QR: 0, TABLE: 0, GOOGLE: 0, LINK: 0 };
  const byBranch = new Map<string, number>();
  let total = 0;
  for (const r of rows) {
    total += r.count;
    const k = dayKey(r.day);
    daily.set(k, (daily.get(k) ?? 0) + r.count);
    hourly[r.hour] += r.count;
    bySource[r.source] += r.count;
    byBranch.set(r.branchId, (byBranch.get(r.branchId) ?? 0) + r.count);
  }
  return {
    days,
    total,
    daily: [...daily].map(([day, count]) => ({ day, count })),
    hourly,
    bySource,
    byBranch: branches
      .map((b) => ({ branchId: b.id, name: b.name, count: byBranch.get(b.id) ?? 0 }))
      .sort((a, b) => b.count - a.count),
  };
}
