import "server-only";
import type { z } from "zod";
import { applyBasisPoints } from "@/lib/money";
import {
  discountSchema,
  id as idSchema,
  paymentSchema,
  refundSchema,
  sendOrderSchema,
  voidCheckSchema,
  voidItemSchema,
} from "@/lib/schemas";
import { startOfIstanbulDay } from "@/lib/time";
import { canVoidAndDiscount, hasBranchRole, type BranchRole, type TenantContext } from "@/server/auth/permissions";
import { withTenant, type TenantDb } from "@/server/db/tenant";
import { ConflictError, NotFoundError, PermissionError, ValidationError, isUniqueViolation } from "@/server/errors";
import { publish } from "@/server/realtime/events";
import { CAMPAIGN_SELECT, effectivePriceKurus, isOutsideCampaignWindow } from "@/lib/campaign";
import { writeAudit } from "./audit";

/**
 * Masa hesabı: garson siparişi → kasa (iptal, indirim, ödeme, kapatma, iade).
 *
 * Kurallar
 *  - Masada en fazla bir açık hesap (OPEN / BILL_REQUESTED) olur; veritabanında kısmi benzersiz indeksle korunur.
 *  - Hesabı değiştiren her işlem hesap satırını `FOR UPDATE` ile kilitler; toplamlar aynı
 *    transaction içinde yeniden hesaplanır (`recalc`). Eşzamanlı iki kasiyer tutarsızlık yaratamaz.
 *  - İptal / indirim / iade: yönetici veya "iptal/indirim yetkisi" olan kasiyer. Hepsi denetim kaydına yazılır.
 *  - Ödeme kalan tutarı aşamaz; nakitte fazlası "para üstü" olarak hesaplanır, kayda geçmez.
 *  - Ödenen tutar, iptal/indirim sonrası yeni toplamdan büyük olamaz (önce iade gerekir).
 *  - Her değişiklik commit ile birlikte şube kanalına olay yayınlar (SSE).
 */

const OPEN = ["OPEN", "BILL_REQUESTED"] as const;
type CheckStatusValue = "OPEN" | "BILL_REQUESTED" | "CLOSED" | "VOIDED";

function assertRole(ctx: TenantContext, branchId: string, roles: BranchRole[]) {
  if (!hasBranchRole(ctx, branchId, roles)) throw new PermissionError();
}

function assertCanVoid(ctx: TenantContext, branchId: string) {
  if (!canVoidAndDiscount(ctx, branchId)) throw new PermissionError("Bu işlem için iptal/indirim yetkiniz yok");
}

const isOpen = (status: CheckStatusValue) => status === "OPEN" || status === "BILL_REQUESTED";

/** Hesap satırını kilitler ve güncel halini döndürür. */
async function lockCheck(db: TenantDb, checkId: string) {
  await db.$queryRaw`SELECT "id" FROM "Check" WHERE "id" = ${checkId} FOR UPDATE`;
  const check = await db.check.findFirst({
    where: { id: checkId },
    select: { id: true, branchId: true, tableId: true, status: true, subtotalKurus: true, totalKurus: true, paidKurus: true },
  });
  if (!check) throw new NotFoundError("Hesap");
  return check;
}

function assertOpen(check: { status: CheckStatusValue }) {
  if (!isOpen(check.status)) throw new ConflictError("Bu hesap kapanmış; işlem yapılamaz");
}

/** Toplamları kalemlerden, indirimlerden ve ödemelerden yeniden hesaplar. */
async function recalc(db: TenantDb, checkId: string) {
  const items = await db.orderItem.findMany({
    where: { order: { checkId } },
    select: { unitPriceKurus: true, quantity: true, voidedQuantity: true },
  });
  const subtotal = items.reduce((s, i) => s + i.unitPriceKurus * (i.quantity - i.voidedQuantity), 0);

  const discounts = await db.discount.findMany({
    where: { checkId, removedAt: null },
    orderBy: { createdAt: "asc" },
    select: { id: true, type: true, value: true, amountKurus: true },
  });
  let left = subtotal;
  for (const d of discounts) {
    const raw = d.type === "PERCENT" ? applyBasisPoints(subtotal, d.value) : d.value;
    const amount = Math.min(raw, left);
    left -= amount;
    if (amount !== d.amountKurus) await db.discount.update({ where: { id: d.id }, data: { amountKurus: amount } });
  }
  const discountTotal = subtotal - left;

  const paid = await db.payment.aggregate({ where: { checkId, refundedAt: null }, _sum: { amountKurus: true } });
  const paidKurus = paid._sum.amountKurus ?? 0;

  return db.check.update({
    where: { id: checkId },
    data: {
      subtotalKurus: subtotal,
      discountKurus: discountTotal,
      totalKurus: subtotal - discountTotal,
      paidKurus,
      version: { increment: 1 },
    },
    select: { subtotalKurus: true, discountKurus: true, totalKurus: true, paidKurus: true },
  });
}

function assertNotOverpaid(totals: { totalKurus: number; paidKurus: number }) {
  if (totals.paidKurus > totals.totalKurus) {
    throw new ConflictError("Alınan ödeme yeni toplamdan fazla olur. Önce ödemeyi iade edin.");
  }
}

// ── Okuma ──────────────────────────────────────────────────────────────────

export interface FloorTable {
  id: string;
  name: string;
  section: string;
  check: { id: string; status: "OPEN" | "BILL_REQUESTED"; totalKurus: number; openedAt: Date } | null;
}

/** Masa planı: aktif masalar ve açık hesapları. Garson, kasa, yönetici. */
export async function getFloor(ctx: TenantContext, branchId: string) {
  idSchema.parse(branchId);
  assertRole(ctx, branchId, ["WAITER", "CASHIER"]);
  return withTenant(ctx, async (db) => {
    const branch = await db.branch.findFirst({ where: { id: branchId, isActive: true }, select: { id: true, name: true } });
    if (!branch) throw new NotFoundError("Şube");
    const tables = await db.table.findMany({
      where: { branchId, isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        section: true,
        checks: {
          where: { status: { in: [...OPEN] } },
          select: { id: true, status: true, totalKurus: true, openedAt: true },
          take: 1,
        },
      },
    });
    return {
      branch,
      tables: tables.map(
        (t): FloorTable => ({
          id: t.id,
          name: t.name,
          section: t.section,
          check: t.checks[0] ? { ...t.checks[0], status: t.checks[0].status as "OPEN" | "BILL_REQUESTED" } : null,
        }),
      ),
    };
  });
}

/** Garsonun sipariş ekranı için şube menüsü (gizliler hariç, tükenenler işaretli). */
export async function getOrderMenu(ctx: TenantContext, branchId: string) {
  idSchema.parse(branchId);
  assertRole(ctx, branchId, ["WAITER"]);
  return withTenant(ctx, async (db) => {
    const branch = await db.branch.findFirst({
      where: { id: branchId, isActive: true },
      select: { menuId: true, overrides: { select: { menuItemId: true, availability: true } } },
    });
    if (!branch) throw new NotFoundError("Şube");
    const status = new Map(branch.overrides.map((o) => [o.menuItemId, o.availability]));
    const categories = await db.category.findMany({
      where: { menuId: branch.menuId, isVisible: true },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: {
        id: true,
        name: true,
        items: {
          where: { isVisible: true },
          orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
          select: { id: true, name: true, priceKurus: true, ...CAMPAIGN_SELECT },
        },
      },
    });
    const now = new Date();
    return categories
      .map((c) => ({
        ...c,
        items: c.items
          .filter((i) => status.get(i.id) !== "HIDDEN" && !isOutsideCampaignWindow(i, now))
          // Garson şu anki satış fiyatını görür (saatli fırsat dahil)
          .map((i) => ({
            id: i.id,
            name: i.name,
            priceKurus: effectivePriceKurus(i, now),
            soldOut: status.get(i.id) === "SOLD_OUT",
          })),
      }))
      .filter((c) => c.items.length > 0);
  });
}

async function loadCheckDetail(db: TenantDb, checkId: string) {
  const check = await db.check.findFirst({
    where: { id: checkId },
    select: {
      id: true,
      branchId: true,
      status: true,
      openedAt: true,
      closedAt: true,
      subtotalKurus: true,
      discountKurus: true,
      totalKurus: true,
      paidKurus: true,
      version: true,
      table: { select: { id: true, name: true, section: true } },
      orders: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          createdAt: true,
          createdById: true,
          items: {
            orderBy: { id: "asc" },
            select: {
              id: true,
              nameSnapshot: true,
              unitPriceKurus: true,
              quantity: true,
              voidedQuantity: true,
              note: true,
              voidReason: true,
            },
          },
        },
      },
      discounts: {
        where: { removedAt: null },
        orderBy: { createdAt: "asc" },
        select: { id: true, type: true, value: true, amountKurus: true, reason: true, createdAt: true },
      },
      payments: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          method: true,
          amountKurus: true,
          tenderedKurus: true,
          createdAt: true,
          cashierId: true,
          refundedAt: true,
          refundReason: true,
        },
      },
    },
  });
  if (!check) return null;

  const userIds = [
    ...new Set([...check.orders.map((o) => o.createdById), ...check.payments.map((p) => p.cashierId)].filter((x): x is string => !!x)),
  ];
  const users = userIds.length
    ? await db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } })
    : [];
  const nameOf = new Map(users.map((u) => [u.id, u.name]));

  return {
    id: check.id,
    branchId: check.branchId,
    status: check.status as CheckStatusValue,
    openedAt: check.openedAt,
    closedAt: check.closedAt,
    subtotalKurus: check.subtotalKurus,
    discountKurus: check.discountKurus,
    totalKurus: check.totalKurus,
    paidKurus: check.paidKurus,
    remainingKurus: Math.max(check.totalKurus - check.paidKurus, 0),
    version: check.version,
    table: check.table,
    orders: check.orders.map((o) => ({
      id: o.id,
      createdAt: o.createdAt,
      createdBy: o.createdById ? (nameOf.get(o.createdById) ?? null) : null,
      items: o.items.map((i) => ({
        id: i.id,
        name: i.nameSnapshot,
        unitPriceKurus: i.unitPriceKurus,
        quantity: i.quantity,
        voidedQuantity: i.voidedQuantity,
        note: i.note,
        voidReason: i.voidReason,
      })),
    })),
    discounts: check.discounts,
    payments: check.payments.map((p) => ({
      id: p.id,
      method: p.method,
      amountKurus: p.amountKurus,
      tenderedKurus: p.tenderedKurus,
      createdAt: p.createdAt,
      cashier: nameOf.get(p.cashierId) ?? null,
      refundedAt: p.refundedAt,
      refundReason: p.refundReason,
    })),
  };
}

export type CheckDetail = NonNullable<Awaited<ReturnType<typeof loadCheckDetail>>>;

/** Hesap ayrıntısı. Şubenin garsonu, kasası veya yönetici. */
export async function getCheck(ctx: TenantContext, checkId: string): Promise<CheckDetail> {
  idSchema.parse(checkId);
  return withTenant(ctx, async (db) => {
    const detail = await loadCheckDetail(db, checkId);
    if (!detail) throw new NotFoundError("Hesap");
    assertRole(ctx, detail.branchId, ["WAITER", "CASHIER"]);
    return detail;
  });
}

/** Garsonun masa ekranı: masa ve (varsa) açık hesabı. */
export async function getTableForWaiter(ctx: TenantContext, branchId: string, tableId: string) {
  idSchema.parse(branchId);
  idSchema.parse(tableId);
  assertRole(ctx, branchId, ["WAITER"]);
  return withTenant(ctx, async (db) => {
    const table = await db.table.findFirst({
      where: { id: tableId, branchId, isActive: true, branch: { isActive: true } },
      select: {
        id: true,
        name: true,
        section: true,
        checks: { where: { status: { in: [...OPEN] } }, select: { id: true }, take: 1 },
      },
    });
    if (!table) throw new NotFoundError("Masa");
    const check = table.checks[0] ? await loadCheckDetail(db, table.checks[0].id) : null;
    return { table: { id: table.id, name: table.name, section: table.section }, check };
  });
}

/** Kasa: şubenin açık hesapları. "Hesap istendi" olanlar önce, sonra son siparişi yeni olan. */
export async function listOpenChecks(ctx: TenantContext, branchId: string) {
  idSchema.parse(branchId);
  assertRole(ctx, branchId, ["CASHIER"]);
  return withTenant(ctx, async (db) => {
    const branch = await db.branch.findFirst({ where: { id: branchId, isActive: true }, select: { id: true } });
    if (!branch) throw new NotFoundError("Şube");
    const checks = await db.check.findMany({
      where: { branchId, status: { in: [...OPEN] } },
      select: {
        id: true,
        status: true,
        openedAt: true,
        totalKurus: true,
        paidKurus: true,
        table: { select: { id: true, name: true, section: true } },
        orders: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
        _count: { select: { orders: true } },
      },
    });
    return checks
      .map((c) => ({
        id: c.id,
        status: c.status as "OPEN" | "BILL_REQUESTED",
        openedAt: c.openedAt,
        lastOrderAt: c.orders[0]?.createdAt ?? c.openedAt,
        orderCount: c._count.orders,
        totalKurus: c.totalKurus,
        paidKurus: c.paidKurus,
        table: c.table,
      }))
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === "BILL_REQUESTED" ? -1 : 1;
        return b.lastOrderAt.getTime() - a.lastOrderAt.getTime();
      });
  });
}

/** Kasa: bugün (İstanbul) kapanan / iptal edilen hesaplar. İade buradan yapılır. */
export async function listClosedToday(ctx: TenantContext, branchId: string, now: Date = new Date()) {
  idSchema.parse(branchId);
  assertRole(ctx, branchId, ["CASHIER"]);
  return withTenant(ctx, async (db) => {
    const checks = await db.check.findMany({
      where: { branchId, status: { in: ["CLOSED", "VOIDED"] }, closedAt: { gte: startOfIstanbulDay(now) } },
      orderBy: { closedAt: "desc" },
      select: {
        id: true,
        status: true,
        closedAt: true,
        totalKurus: true,
        paidKurus: true,
        table: { select: { name: true } },
        payments: { select: { refundedAt: true } },
      },
    });
    return checks.map((c) => ({
      id: c.id,
      status: c.status as "CLOSED" | "VOIDED",
      closedAt: c.closedAt!,
      totalKurus: c.totalKurus,
      paidKurus: c.paidKurus,
      tableName: c.table.name,
      hasRefund: c.payments.some((p) => p.refundedAt !== null),
    }));
  });
}

// ── Garson ─────────────────────────────────────────────────────────────────

/**
 * Sepeti kasaya gönderir. Masada açık hesap yoksa açar. Aynı `clientRequestId` ile gelen
 * tekrar (çift dokunma, ağ yeniden denemesi) yeni sipariş yazmaz, ilk siparişi döndürür.
 */
export async function sendOrder(ctx: TenantContext, input: z.input<typeof sendOrderSchema>) {
  const data = sendOrderSchema.parse(input);
  assertRole(ctx, data.branchId, ["WAITER"]);

  const attempt = () =>
    withTenant(ctx, async (db) => {
      const existing = await db.order.findFirst({
        where: { clientRequestId: data.clientRequestId },
        select: { id: true, checkId: true },
      });
      if (existing) return { orderId: existing.id, checkId: existing.checkId, duplicate: true };
      const placed = await placeOrder(db, ctx, { ...data, source: "WAITER" });
      return { ...placed, duplicate: false };
    });

  try {
    return await attempt();
  } catch (error) {
    // Aynı anda aynı masaya hesap açılması ya da aynı isteğin iki kez gelmesi: bir kez daha dene
    if (isUniqueViolation(error)) return attempt();
    throw error;
  }
}

export interface OrderLineInput {
  menuItemId: string;
  quantity: number;
  note: string | null;
}

/**
 * Siparişi yazar (garson gönderimi ve müşteri siparişinin onayı ortak kullanır). Masada açık hesap
 * yoksa açar. Ürünler o anki menüden doğrulanır; ad ve fiyat o anki değerden kopyalanır.
 * Çağıran transaction içinde çalışır; yetkiyi çağıran denetler.
 */
export async function placeOrder(
  db: TenantDb,
  ctx: TenantContext,
  data: { branchId: string; tableId: string; clientRequestId: string | null; items: OrderLineInput[]; source: "WAITER" | "CUSTOMER_QR" },
) {
  const table = await db.table.findFirst({
    where: { id: data.tableId, branchId: data.branchId, isActive: true, branch: { isActive: true } },
    select: { id: true, branch: { select: { menuId: true } } },
  });
  if (!table) throw new NotFoundError("Masa");

  const ids = [...new Set(data.items.map((l) => l.menuItemId))];
  // Transaction tek bağlantı kullanır: sorgular sırayla çalışmalı (paralel değil)
  const menuItems = await db.menuItem.findMany({
    where: { id: { in: ids }, isVisible: true, category: { isVisible: true, menuId: table.branch.menuId } },
    select: { id: true, name: true, priceKurus: true, ...CAMPAIGN_SELECT },
  });
  const overrides = await db.branchItemOverride.findMany({
    where: { branchId: data.branchId, menuItemId: { in: ids } },
    select: { menuItemId: true, availability: true },
  });
  const byId = new Map(menuItems.map((m) => [m.id, m]));
  const availability = new Map(overrides.map((o) => [o.menuItemId, o.availability]));
  // Fiyat siparişin kaydedildiği andaki satış fiyatıdır (saatli fırsat dahil)
  const now = new Date();
  for (const itemId of ids) {
    const item = byId.get(itemId);
    if (!item || availability.get(itemId) === "HIDDEN") {
      throw new ValidationError("Sepette menüde artık olmayan bir ürün var. Sayfayı yenileyin.");
    }
    if (availability.get(itemId) === "SOLD_OUT") throw new ConflictError(`${item.name} tükendi`);
    if (isOutsideCampaignWindow(item, now)) throw new ConflictError(`${item.name} şu an satışta değil (yalnızca fırsat saatlerinde)`);
  }

  let check = await db.check.findFirst({
    where: { tableId: data.tableId, status: { in: [...OPEN] } },
    select: { id: true },
  });
  if (check) {
    await lockCheck(db, check.id);
  } else {
    check = await db.check.create({
      data: { restaurantId: ctx.restaurantId, branchId: data.branchId, tableId: data.tableId, openedById: ctx.userId },
      select: { id: true },
    });
  }

  const order = await db.order.create({
    data: {
      restaurantId: ctx.restaurantId,
      branchId: data.branchId,
      checkId: check.id,
      source: data.source,
      createdById: ctx.userId,
      clientRequestId: data.clientRequestId,
    },
    select: { id: true },
  });
  await db.orderItem.createMany({
    data: data.items.map((l) => {
      const item = byId.get(l.menuItemId)!;
      return {
        restaurantId: ctx.restaurantId,
        orderId: order.id,
        menuItemId: item.id,
        nameSnapshot: item.name,
        unitPriceKurus: effectivePriceKurus(item, now),
        quantity: l.quantity,
        note: l.note,
      };
    }),
  });
  // Hesap istendikten sonra yeni sipariş gelirse masa yeniden "dolu" olur
  await db.check.updateMany({ where: { id: check.id, status: "BILL_REQUESTED" }, data: { status: "OPEN" } });
  await recalc(db, check.id);
  await publish(db, { t: "order.created", r: ctx.restaurantId, b: data.branchId, c: check.id, m: data.tableId });
  return { orderId: order.id, checkId: check.id };
}

/** Garson "Hesap istendi" der (ya da geri alır). Kasada öne çıkar. */
export async function setBillRequested(ctx: TenantContext, checkId: string, requested: boolean) {
  idSchema.parse(checkId);
  return withTenant(ctx, async (db) => {
    const check = await lockCheck(db, checkId);
    assertRole(ctx, check.branchId, ["WAITER", "CASHIER"]);
    assertOpen(check);
    const status = requested ? "BILL_REQUESTED" : "OPEN";
    if (check.status !== status) {
      await db.check.update({ where: { id: checkId }, data: { status, version: { increment: 1 } } });
      await publish(db, {
        t: requested ? "check.bill_requested" : "check.updated",
        r: ctx.restaurantId,
        b: check.branchId,
        c: checkId,
        m: check.tableId,
      });
    }
  });
}

// ── Kasa ───────────────────────────────────────────────────────────────────

/** Gönderilmiş bir kalemin (bir kısmını) iptal eder. */
export async function voidOrderItem(ctx: TenantContext, input: z.input<typeof voidItemSchema>) {
  const data = voidItemSchema.parse(input);
  return withTenant(ctx, async (db) => {
    const found = await db.orderItem.findFirst({
      where: { id: data.orderItemId },
      select: { order: { select: { checkId: true } } },
    });
    if (!found) throw new NotFoundError("Kalem");
    const check = await lockCheck(db, found.order.checkId);
    assertCanVoid(ctx, check.branchId);
    assertOpen(check);

    const item = await db.orderItem.findFirstOrThrow({
      where: { id: data.orderItemId },
      select: { nameSnapshot: true, quantity: true, voidedQuantity: true, unitPriceKurus: true },
    });
    const left = item.quantity - item.voidedQuantity;
    if (data.quantity > left) throw new ValidationError(`En fazla ${left} adet iptal edilebilir`);

    await db.orderItem.update({
      where: { id: data.orderItemId },
      data: {
        voidedQuantity: item.voidedQuantity + data.quantity,
        voidReason: data.reason,
        voidedById: ctx.userId,
        voidedAt: new Date(),
      },
    });
    const totals = await recalc(db, check.id);
    assertNotOverpaid(totals);
    await writeAudit(db, ctx, {
      action: "ORDER_ITEM_VOID",
      entityType: "OrderItem",
      entityId: data.orderItemId,
      branchId: check.branchId,
      before: { name: item.nameSnapshot, voidedQuantity: item.voidedQuantity, totalKurus: check.totalKurus },
      after: { voidedQuantity: item.voidedQuantity + data.quantity, amountKurus: data.quantity * item.unitPriceKurus, totalKurus: totals.totalKurus },
      reason: data.reason,
    });
    await publish(db, { t: "check.updated", r: ctx.restaurantId, b: check.branchId, c: check.id, m: check.tableId });
    return totals;
  });
}

export async function applyDiscount(ctx: TenantContext, input: z.input<typeof discountSchema>) {
  const data = discountSchema.parse(input);
  return withTenant(ctx, async (db) => {
    const check = await lockCheck(db, data.checkId);
    assertCanVoid(ctx, check.branchId);
    assertOpen(check);
    if (check.subtotalKurus === 0) throw new ValidationError("Boş hesaba indirim uygulanamaz");

    const discount = await db.discount.create({
      data: {
        restaurantId: ctx.restaurantId,
        checkId: check.id,
        type: data.type,
        value: data.value,
        amountKurus: 0, // recalc gerçek tutarı yazar
        reason: data.reason,
        createdById: ctx.userId,
      },
      select: { id: true },
    });
    const totals = await recalc(db, check.id);
    assertNotOverpaid(totals);
    const applied = await db.discount.findUniqueOrThrow({ where: { id: discount.id }, select: { amountKurus: true } });
    if (applied.amountKurus === 0) throw new ValidationError("Hesap zaten tamamen indirimli");
    await writeAudit(db, ctx, {
      action: "DISCOUNT_APPLY",
      entityType: "Discount",
      entityId: discount.id,
      branchId: check.branchId,
      before: { totalKurus: check.totalKurus },
      after: { type: data.type, value: data.value, amountKurus: applied.amountKurus, totalKurus: totals.totalKurus },
      reason: data.reason,
    });
    await publish(db, { t: "check.updated", r: ctx.restaurantId, b: check.branchId, c: check.id, m: check.tableId });
    return totals;
  });
}

export async function removeDiscount(ctx: TenantContext, discountId: string) {
  idSchema.parse(discountId);
  return withTenant(ctx, async (db) => {
    const found = await db.discount.findFirst({ where: { id: discountId, removedAt: null }, select: { checkId: true } });
    if (!found) throw new NotFoundError("İndirim");
    const check = await lockCheck(db, found.checkId);
    assertCanVoid(ctx, check.branchId);
    assertOpen(check);
    const discount = await db.discount.update({
      where: { id: discountId },
      data: { removedAt: new Date(), removedById: ctx.userId },
      select: { type: true, value: true, amountKurus: true, reason: true },
    });
    const totals = await recalc(db, check.id);
    await writeAudit(db, ctx, {
      action: "DISCOUNT_REMOVE",
      entityType: "Discount",
      entityId: discountId,
      branchId: check.branchId,
      before: { ...discount, totalKurus: check.totalKurus },
      after: { totalKurus: totals.totalKurus },
    });
    await publish(db, { t: "check.updated", r: ctx.restaurantId, b: check.branchId, c: check.id, m: check.tableId });
    return totals;
  });
}

/** Ödeme alır. Kalan tutarı aşamaz; nakitte verilen para üzerinden para üstü döner. */
export async function addPayment(ctx: TenantContext, input: z.input<typeof paymentSchema>) {
  const data = paymentSchema.parse(input);
  return withTenant(ctx, async (db) => {
    const check = await lockCheck(db, data.checkId);
    assertRole(ctx, check.branchId, ["CASHIER"]);
    assertOpen(check);
    const remaining = check.totalKurus - check.paidKurus;
    if (remaining <= 0) throw new ConflictError("Bu hesabın ödenecek tutarı kalmadı");
    if (data.amountKurus > remaining) throw new ValidationError("Kalan tutardan fazla ödeme alınamaz");

    const payment = await db.payment.create({
      data: {
        restaurantId: ctx.restaurantId,
        branchId: check.branchId,
        checkId: check.id,
        amountKurus: data.amountKurus,
        method: data.method,
        cashierId: ctx.userId,
        tenderedKurus: data.method === "CASH" ? (data.tenderedKurus ?? null) : null,
      },
      select: { id: true },
    });
    const totals = await recalc(db, check.id);
    await publish(db, { t: "payment.created", r: ctx.restaurantId, b: check.branchId, c: check.id, m: check.tableId });
    return {
      paymentId: payment.id,
      remainingKurus: totals.totalKurus - totals.paidKurus,
      changeKurus: data.tenderedKurus !== undefined ? data.tenderedKurus - data.amountKurus : 0,
    };
  });
}

/** Ödemesi tamamlanan hesabı kapatır; masa boşalır. */
export async function closeCheck(ctx: TenantContext, checkId: string) {
  idSchema.parse(checkId);
  return withTenant(ctx, async (db) => {
    const check = await lockCheck(db, checkId);
    assertRole(ctx, check.branchId, ["CASHIER"]);
    assertOpen(check);
    if (check.subtotalKurus === 0) {
      throw new ConflictError("Hesapta ürün yok. Kapatmak yerine hesabı iptal edin.");
    }
    if (check.paidKurus < check.totalKurus) throw new ConflictError("Hesabın ödemesi tamamlanmadı");
    await db.check.update({
      where: { id: checkId },
      data: { status: "CLOSED", closedAt: new Date(), closedById: ctx.userId, version: { increment: 1 } },
    });
    await publish(db, { t: "check.closed", r: ctx.restaurantId, b: check.branchId, c: checkId, m: check.tableId });
  });
}

/** Hesabın tamamını iptal eder (ör. yanlış masaya açıldı). Ödeme varsa önce iade edilmelidir. */
export async function voidCheck(ctx: TenantContext, input: z.input<typeof voidCheckSchema>) {
  const data = voidCheckSchema.parse(input);
  return withTenant(ctx, async (db) => {
    const check = await lockCheck(db, data.checkId);
    assertCanVoid(ctx, check.branchId);
    assertOpen(check);
    if (check.paidKurus > 0) throw new ConflictError("Hesapta alınmış ödeme var. Önce ödemeleri iade edin.");

    const items = await db.orderItem.findMany({
      where: { order: { checkId: check.id } },
      select: { id: true, quantity: true, voidedQuantity: true },
    });
    const now = new Date();
    for (const i of items) {
      if (i.voidedQuantity < i.quantity) {
        await db.orderItem.update({
          where: { id: i.id },
          data: { voidedQuantity: i.quantity, voidReason: data.reason, voidedById: ctx.userId, voidedAt: now },
        });
      }
    }
    await recalc(db, check.id);
    await db.check.update({
      where: { id: check.id },
      data: { status: "VOIDED", closedAt: now, closedById: ctx.userId },
    });
    await writeAudit(db, ctx, {
      action: "CHECK_VOID",
      entityType: "Check",
      entityId: check.id,
      branchId: check.branchId,
      before: { status: check.status, subtotalKurus: check.subtotalKurus, totalKurus: check.totalKurus },
      after: { status: "VOIDED" },
      reason: data.reason,
    });
    await publish(db, { t: "check.closed", r: ctx.restaurantId, b: check.branchId, c: check.id, m: check.tableId });
  });
}

/** Ödemeyi iade eder (açık veya kapanmış hesap). Ciro raporlarında düşülür. */
export async function refundPayment(ctx: TenantContext, input: z.input<typeof refundSchema>) {
  const data = refundSchema.parse(input);
  return withTenant(ctx, async (db) => {
    const found = await db.payment.findFirst({ where: { id: data.paymentId }, select: { checkId: true } });
    if (!found) throw new NotFoundError("Ödeme");
    const check = await lockCheck(db, found.checkId);
    assertCanVoid(ctx, check.branchId);
    const payment = await db.payment.findUniqueOrThrow({
      where: { id: data.paymentId },
      select: { amountKurus: true, method: true, refundedAt: true },
    });
    if (payment.refundedAt) throw new ConflictError("Bu ödeme zaten iade edilmiş");

    await db.payment.update({
      where: { id: data.paymentId },
      data: { refundedAt: new Date(), refundedById: ctx.userId, refundReason: data.reason },
    });
    const totals = await recalc(db, check.id);
    await writeAudit(db, ctx, {
      action: "PAYMENT_REFUND",
      entityType: "Payment",
      entityId: data.paymentId,
      branchId: check.branchId,
      before: { amountKurus: payment.amountKurus, method: payment.method, checkStatus: check.status },
      after: { paidKurus: totals.paidKurus },
      reason: data.reason,
    });
    await publish(db, { t: "check.updated", r: ctx.restaurantId, b: check.branchId, c: check.id, m: check.tableId });
    return totals;
  });
}
