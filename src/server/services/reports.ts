import "server-only";
import type { z } from "zod";
import type { TenantContext } from "@/server/auth/permissions";
import { withTenant, type TenantDb } from "@/server/db/tenant";
import { NotFoundError } from "@/server/errors";
import { auditFilterSchema, reportFilterSchema } from "@/lib/schemas";
import { TIME_ZONE, addDaysIso, daysBetweenInclusive, istanbulDayRange } from "@/lib/time";
import type { AuditAction } from "@/generated/prisma/enums";
import { assertAdmin } from "./guards";

/**
 * Restoran yöneticisi raporları.
 *
 * Tanımlar (PLAN.md §7):
 *  - Dönem: hesabın KAPANIŞ anı, İstanbul takvim günlerine göre (iki uç dahil).
 *  - Ciro: kapanan hesapların iade edilmemiş ödemeleri (= Check.paidKurus; iade olunca düşer).
 *  - Brüt satış: iptal edilmeyen kalemler × kopyalanan birim fiyat (indirim öncesi).
 *  - Ürün, garson ve saat kırılımları brüt satıştır; indirim hesaba uygulandığı için kaleme dağıtılmaz.
 *
 * Zaman sütunları saat dilimsiz `timestamp` (UTC değer) olduğu için İstanbul'a çevirmek iki adımdır:
 * `(t AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Istanbul'`. Tek adım ters yönde çevirir.
 *
 * Toplamalar SQL'de yapılır. Sorgular `withTenant` içinde çalışır (RLS etkin) ve ayrıca açıkça
 * restaurantId ile süzülür. Transaction tek bağlantı olduğu için sorgular sırayla bekletilir.
 */

export type ReportFilter = z.output<typeof reportFilterSchema>;
export type Granularity = "day" | "month";

export interface ReportSummary {
  revenueKurus: number;
  grossKurus: number;
  discountKurus: number;
  closedChecks: number;
  averageCheckKurus: number;
  voidedChecks: number;
  voidedItemsKurus: number;
  refundKurus: number;
  refundCount: number;
}

export interface SeriesPoint {
  /** "YYYY-MM-DD" (gün) veya "YYYY-MM" (ay). */
  bucket: string;
  revenueKurus: number;
  checks: number;
}

export interface MethodRow {
  method: "CASH" | "CARD";
  amountKurus: number;
  count: number;
}

export interface ProductRow {
  menuItemId: string | null;
  name: string;
  quantity: number;
  grossKurus: number;
}

export interface WaiterRow {
  userId: string | null;
  name: string;
  orders: number;
  checks: number;
  grossKurus: number;
}

export interface HourRow {
  hour: number;
  orders: number;
  grossKurus: number;
}

export type ExceptionKind = "ORDER_ITEM_VOID" | "CHECK_VOID" | "DISCOUNT_APPLY" | "DISCOUNT_REMOVE" | "PAYMENT_REFUND";
export const EXCEPTION_ACTIONS: ExceptionKind[] = [
  "ORDER_ITEM_VOID",
  "CHECK_VOID",
  "DISCOUNT_APPLY",
  "DISCOUNT_REMOVE",
  "PAYMENT_REFUND",
];

export interface ExceptionRow {
  id: string;
  at: Date;
  action: ExceptionKind;
  branchName: string | null;
  actorName: string;
  /** Kalem adı vb. */
  subject: string | null;
  amountKurus: number | null;
  reason: string | null;
}

export interface Report {
  filter: ReportFilter;
  branchName: string | null;
  granularity: Granularity;
  summary: ReportSummary;
  series: SeriesPoint[];
  methods: MethodRow[];
  products: ProductRow[];
  waiters: WaiterRow[];
  hours: HourRow[];
  exceptions: ExceptionRow[];
}

const EXCEPTION_LIMIT = 500;
const PRODUCT_LIMIT = 50;

const n = (v: bigint | number | null | undefined) => Number(v ?? 0);

/** 62 güne kadar günlük, üstü aylık. */
export function granularityFor(from: string, to: string): Granularity {
  return daysBetweenInclusive(from, to) <= 62 ? "day" : "month";
}

/** Boş günleri/ayları sıfırla doldurur; grafik aralıksız olur. */
function fillSeries(from: string, to: string, g: Granularity, rows: SeriesPoint[]): SeriesPoint[] {
  const byBucket = new Map(rows.map((r) => [r.bucket, r]));
  const out: SeriesPoint[] = [];
  if (g === "day") {
    for (let d = from; d <= to; d = addDaysIso(d, 1)) out.push(byBucket.get(d) ?? { bucket: d, revenueKurus: 0, checks: 0 });
  } else {
    let [y, m] = from.split("-").map(Number);
    const [ty, tm] = to.split("-").map(Number);
    while (y < ty || (y === ty && m <= tm)) {
      const key = `${y}-${String(m).padStart(2, "0")}`;
      out.push(byBucket.get(key) ?? { bucket: key, revenueKurus: 0, checks: 0 });
      m += 1;
      if (m > 12) {
        m = 1;
        y += 1;
      }
    }
  }
  return out;
}

async function resolveBranch(db: TenantDb, branchId: string | null) {
  if (!branchId) return null;
  const branch = await db.branch.findUnique({ where: { id: branchId }, select: { id: true, name: true } });
  if (!branch) throw new NotFoundError("Şube");
  return branch;
}

/** Tüm rapor bölümlerini tek transaction'da, tutarlı bir anlık görüntüden üretir. */
export async function getReport(ctx: TenantContext, input: z.input<typeof reportFilterSchema>): Promise<Report> {
  assertAdmin(ctx);
  const filter = reportFilterSchema.parse(input);
  const { start, end } = istanbulDayRange(filter.from, filter.to);
  const granularity = granularityFor(filter.from, filter.to);
  const rid = ctx.restaurantId;
  const bid = filter.branchId;

  return withTenant(ctx, async (db) => {
    const branch = await resolveBranch(db, bid);

    // ── Özet ──
    const [closed] = await db.$queryRaw<
      { checks: bigint; revenue: bigint | null; gross: bigint | null; discount: bigint | null }[]
    >`
      SELECT COUNT(*) AS checks, SUM(c."paidKurus") AS revenue, SUM(c."subtotalKurus") AS gross, SUM(c."discountKurus") AS discount
      FROM "Check" c
      WHERE c."restaurantId" = ${rid} AND c.status = 'CLOSED'
        AND c."closedAt" >= ${start} AND c."closedAt" < ${end}
        AND (${bid}::text IS NULL OR c."branchId" = ${bid})`;
    const [voided] = await db.$queryRaw<{ checks: bigint }[]>`
      SELECT COUNT(*) AS checks FROM "Check" c
      WHERE c."restaurantId" = ${rid} AND c.status = 'VOIDED'
        AND c."closedAt" >= ${start} AND c."closedAt" < ${end}
        AND (${bid}::text IS NULL OR c."branchId" = ${bid})`;
    const [voidedItems] = await db.$queryRaw<{ amount: bigint | null }[]>`
      SELECT SUM(oi."voidedQuantity" * oi."unitPriceKurus") AS amount
      FROM "OrderItem" oi JOIN "Order" o ON o.id = oi."orderId"
      WHERE oi."restaurantId" = ${rid} AND oi."voidedAt" >= ${start} AND oi."voidedAt" < ${end}
        AND (${bid}::text IS NULL OR o."branchId" = ${bid})`;
    const [refunds] = await db.$queryRaw<{ amount: bigint | null; count: bigint }[]>`
      SELECT SUM(p."amountKurus") AS amount, COUNT(*) AS count FROM "Payment" p
      WHERE p."restaurantId" = ${rid} AND p."refundedAt" >= ${start} AND p."refundedAt" < ${end}
        AND (${bid}::text IS NULL OR p."branchId" = ${bid})`;

    const closedChecks = n(closed?.checks);
    const revenueKurus = n(closed?.revenue);
    const summary: ReportSummary = {
      revenueKurus,
      grossKurus: n(closed?.gross),
      discountKurus: n(closed?.discount),
      closedChecks,
      averageCheckKurus: closedChecks ? Math.round(revenueKurus / closedChecks) : 0,
      voidedChecks: n(voided?.checks),
      voidedItemsKurus: n(voidedItems?.amount),
      refundKurus: n(refunds?.amount),
      refundCount: n(refunds?.count),
    };

    // ── Ciro serisi ──
    const unit = granularity === "day" ? "day" : "month";
    const fmt = granularity === "day" ? "YYYY-MM-DD" : "YYYY-MM";
    const seriesRows = await db.$queryRaw<{ bucket: string; revenue: bigint | null; checks: bigint }[]>`
      SELECT to_char(date_trunc(${unit}, (c."closedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${TIME_ZONE}), ${fmt}) AS bucket,
             SUM(c."paidKurus") AS revenue, COUNT(*) AS checks
      FROM "Check" c
      WHERE c."restaurantId" = ${rid} AND c.status = 'CLOSED'
        AND c."closedAt" >= ${start} AND c."closedAt" < ${end}
        AND (${bid}::text IS NULL OR c."branchId" = ${bid})
      GROUP BY 1 ORDER BY 1`;
    const series = fillSeries(
      filter.from,
      filter.to,
      granularity,
      seriesRows.map((r) => ({ bucket: r.bucket, revenueKurus: n(r.revenue), checks: n(r.checks) })),
    );

    // ── Ödeme yöntemleri ──
    const methodRows = await db.$queryRaw<{ method: "CASH" | "CARD"; amount: bigint | null; count: bigint }[]>`
      SELECT p.method::text AS method, SUM(p."amountKurus") AS amount, COUNT(*) AS count
      FROM "Payment" p JOIN "Check" c ON c.id = p."checkId"
      WHERE c."restaurantId" = ${rid} AND c.status = 'CLOSED'
        AND c."closedAt" >= ${start} AND c."closedAt" < ${end}
        AND (${bid}::text IS NULL OR c."branchId" = ${bid})
        AND p."refundedAt" IS NULL
      GROUP BY p.method`;
    const methods: MethodRow[] = (["CASH", "CARD"] as const).map((m) => {
      const r = methodRows.find((x) => x.method === m);
      return { method: m, amountKurus: n(r?.amount), count: n(r?.count) };
    });

    // ── En çok satanlar (adet) ──
    const productRows = await db.$queryRaw<
      { menuItemId: string | null; name: string; quantity: bigint; gross: bigint | null }[]
    >`
      SELECT oi."menuItemId" AS "menuItemId", oi."nameSnapshot" AS name,
             SUM(oi.quantity - oi."voidedQuantity") AS quantity,
             SUM((oi.quantity - oi."voidedQuantity") * oi."unitPriceKurus") AS gross
      FROM "OrderItem" oi
        JOIN "Order" o ON o.id = oi."orderId"
        JOIN "Check" c ON c.id = o."checkId"
      WHERE c."restaurantId" = ${rid} AND c.status = 'CLOSED'
        AND c."closedAt" >= ${start} AND c."closedAt" < ${end}
        AND (${bid}::text IS NULL OR c."branchId" = ${bid})
      GROUP BY oi."menuItemId", oi."nameSnapshot"
      HAVING SUM(oi.quantity - oi."voidedQuantity") > 0
      ORDER BY quantity DESC, gross DESC, name ASC
      LIMIT ${PRODUCT_LIMIT}`;
    const products = productRows.map((r) => ({
      menuItemId: r.menuItemId,
      name: r.name,
      quantity: n(r.quantity),
      grossKurus: n(r.gross),
    }));

    // ── Garson bazında ──
    const waiterRows = await db.$queryRaw<
      { userId: string | null; name: string | null; orders: bigint; checks: bigint; gross: bigint | null }[]
    >`
      SELECT o."createdById" AS "userId", u.name AS name,
             COUNT(DISTINCT o.id) AS orders, COUNT(DISTINCT o."checkId") AS checks,
             SUM((oi.quantity - oi."voidedQuantity") * oi."unitPriceKurus") AS gross
      FROM "Order" o
        JOIN "Check" c ON c.id = o."checkId"
        JOIN "OrderItem" oi ON oi."orderId" = o.id
        LEFT JOIN "User" u ON u.id = o."createdById"
      WHERE c."restaurantId" = ${rid} AND c.status = 'CLOSED'
        AND c."closedAt" >= ${start} AND c."closedAt" < ${end}
        AND (${bid}::text IS NULL OR c."branchId" = ${bid})
      GROUP BY o."createdById", u.name
      ORDER BY gross DESC NULLS LAST`;
    const waiters = waiterRows.map((r) => ({
      userId: r.userId,
      name: r.name ?? (r.userId ? "Silinmiş kullanıcı" : "Müşteri (QR)"),
      orders: n(r.orders),
      checks: n(r.checks),
      grossKurus: n(r.gross),
    }));

    // ── Saatlik yoğunluk (siparişin verildiği saat) ──
    const hourRows = await db.$queryRaw<{ hour: number; orders: bigint; gross: bigint | null }[]>`
      SELECT EXTRACT(HOUR FROM (o."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${TIME_ZONE})::int AS hour,
             COUNT(DISTINCT o.id) AS orders,
             SUM((oi.quantity - oi."voidedQuantity") * oi."unitPriceKurus") AS gross
      FROM "Order" o
        JOIN "Check" c ON c.id = o."checkId"
        JOIN "OrderItem" oi ON oi."orderId" = o.id
      WHERE c."restaurantId" = ${rid} AND c.status = 'CLOSED'
        AND c."closedAt" >= ${start} AND c."closedAt" < ${end}
        AND (${bid}::text IS NULL OR c."branchId" = ${bid})
      GROUP BY 1 ORDER BY 1`;
    const hours: HourRow[] = Array.from({ length: 24 }, (_, hour) => {
      const r = hourRows.find((x) => x.hour === hour);
      return { hour, orders: n(r?.orders), grossKurus: n(r?.gross) };
    });

    // ── İptal / indirim / iade listesi ──
    const exceptions = await loadExceptions(db, rid, start, end, bid);

    return { filter, branchName: branch?.name ?? null, granularity, summary, series, methods, products, waiters, hours, exceptions };
  });
}

type Json = Record<string, unknown> | null;
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown) => (typeof v === "string" ? v : null);

async function loadExceptions(db: TenantDb, rid: string, start: Date, end: Date, bid: string | null): Promise<ExceptionRow[]> {
  const logs = await db.auditLog.findMany({
    where: {
      restaurantId: rid,
      action: { in: EXCEPTION_ACTIONS },
      createdAt: { gte: start, lt: end },
      ...(bid ? { branchId: bid } : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: EXCEPTION_LIMIT,
  });
  const names = await lookupNames(db, rid, logs.map((l) => l.actorId), logs.map((l) => l.branchId));
  return logs.map((l) => {
    const before = l.before as Json;
    const after = l.after as Json;
    let amount: number | null = null;
    let subject: string | null = null;
    switch (l.action as ExceptionKind) {
      case "ORDER_ITEM_VOID":
        amount = num(after?.amountKurus);
        subject = str(before?.name);
        break;
      case "CHECK_VOID":
        amount = num(before?.subtotalKurus);
        break;
      case "DISCOUNT_APPLY":
        amount = num(after?.amountKurus);
        break;
      case "DISCOUNT_REMOVE":
        amount = num(before?.amountKurus);
        break;
      case "PAYMENT_REFUND":
        amount = num(before?.amountKurus);
        subject = before?.method === "CASH" ? "Nakit" : before?.method === "CARD" ? "Kart" : null;
        break;
    }
    return {
      id: l.id,
      at: l.createdAt,
      action: l.action as ExceptionKind,
      branchName: l.branchId ? (names.branches.get(l.branchId) ?? null) : null,
      actorName: names.users.get(l.actorId) ?? "Platform yöneticisi",
      subject,
      amountKurus: amount,
      reason: l.reason,
    };
  });
}

/** Kullanıcı ve şube adları. Restorana ait olmayan kullanıcı (süper yönetici) RLS'te görünmez. */
async function lookupNames(db: TenantDb, rid: string, userIds: string[], branchIds: (string | null)[]) {
  const users = await db.user.findMany({
    where: { id: { in: [...new Set(userIds)] }, restaurantId: rid },
    select: { id: true, name: true },
  });
  const ids = [...new Set(branchIds.filter((b): b is string => b !== null))];
  const branches = await db.branch.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
  return {
    users: new Map(users.map((u) => [u.id, u.name])),
    branches: new Map(branches.map((b) => [b.id, b.name])),
  };
}

/** Gösterge paneli için bugünün kısa özeti. */
export async function getTodaySummary(ctx: TenantContext, today: string) {
  const report = await getReport(ctx, { from: today, to: today });
  return report.summary;
}

// ───────────── Denetim kaydı ─────────────

export type AuditFilter = z.output<typeof auditFilterSchema>;

export interface AuditRow {
  id: string;
  at: Date;
  action: AuditAction;
  actorName: string;
  branchName: string | null;
  entityType: string;
  entityId: string;
  before: unknown;
  after: unknown;
  reason: string | null;
}

export const AUDIT_PAGE_SIZE = 50;

/** Restoranın denetim kaydı, en yeniden eskiye, imleçli sayfalama. */
export async function listAuditLog(
  ctx: TenantContext,
  input: z.input<typeof auditFilterSchema>,
): Promise<{ rows: AuditRow[]; nextCursor: string | null }> {
  assertAdmin(ctx);
  const filter = auditFilterSchema.parse(input);
  const { start, end } = istanbulDayRange(filter.from, filter.to);
  return withTenant(ctx, async (db) => {
    await resolveBranch(db, filter.branchId);
    const logs = await db.auditLog.findMany({
      where: {
        restaurantId: ctx.restaurantId,
        createdAt: { gte: start, lt: end },
        ...(filter.branchId ? { branchId: filter.branchId } : {}),
        ...(filter.action ? { action: filter.action } : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: AUDIT_PAGE_SIZE + 1,
      ...(filter.cursor ? { cursor: { id: filter.cursor }, skip: 1 } : {}),
    });
    const page = logs.slice(0, AUDIT_PAGE_SIZE);
    const names = await lookupNames(db, ctx.restaurantId, page.map((l) => l.actorId), page.map((l) => l.branchId));
    return {
      rows: page.map((l) => ({
        id: l.id,
        at: l.createdAt,
        action: l.action,
        actorName: names.users.get(l.actorId) ?? "Platform yöneticisi",
        branchName: l.branchId ? (names.branches.get(l.branchId) ?? null) : null,
        entityType: l.entityType,
        entityId: l.entityId,
        before: l.before,
        after: l.after,
        reason: l.reason,
      })),
      nextCursor: logs.length > AUDIT_PAGE_SIZE ? page[page.length - 1].id : null,
    };
  });
}
