import "server-only";
import type { z } from "zod";
import { id as idSchema, rejectCustomerOrderSchema } from "@/lib/schemas";
import { hasBranchRole, type BranchRole, type TenantContext } from "@/server/auth/permissions";
import { withTenant } from "@/server/db/tenant";
import { ConflictError, NotFoundError, PermissionError } from "@/server/errors";
import { publish } from "@/server/realtime/events";
import { placeOrder } from "./checks";
import type { CustomerOrderLine } from "./public/table-order";

/**
 * Müşterinin masa QR'ından gönderdiği sipariş istekleri: garson onaylar ya da reddeder.
 * Onayda istek, garsonun kendi siparişi gibi `placeOrder` ile kasaya geçer (kaynak: CUSTOMER_QR);
 * ürünler ve fiyatlar o anki menüden yeniden doğrulanır. Tükenen ürün varsa onay başarısız olur,
 * garson isteği reddedip müşteriye açıklama yazabilir.
 */

/** Bu süreden eski bekleyen istekler listede gösterilmez (müşteri çoktan gitmiştir). */
const PENDING_WINDOW_MS = 6 * 60 * 60 * 1000;

function assertRole(ctx: TenantContext, branchId: string, roles: BranchRole[]) {
  if (!hasBranchRole(ctx, branchId, roles)) throw new PermissionError();
}

export interface PendingCustomerOrder {
  id: string;
  table: { id: string; name: string; section: string };
  items: CustomerOrderLine[];
  totalKurus: number;
  note: string | null;
  createdAt: Date;
}

/** Şubede onay bekleyen müşteri siparişleri, eskiden yeniye. Garson ve kasa görür. */
export async function listPendingCustomerOrders(
  ctx: TenantContext,
  branchId: string,
  now: Date = new Date(),
): Promise<PendingCustomerOrder[]> {
  idSchema.parse(branchId);
  assertRole(ctx, branchId, ["WAITER", "CASHIER"]);
  const rows = await withTenant(ctx, (db) =>
    db.customerOrder.findMany({
      where: { branchId, status: "PENDING", createdAt: { gte: new Date(now.getTime() - PENDING_WINDOW_MS) } },
      orderBy: { createdAt: "asc" },
      take: 50,
      select: {
        id: true,
        items: true,
        totalKurus: true,
        note: true,
        createdAt: true,
        table: { select: { id: true, name: true, section: true } },
      },
    }),
  );
  return rows.map((r) => ({ ...r, items: Array.isArray(r.items) ? (r.items as unknown as CustomerOrderLine[]) : [] }));
}

/** İsteği onaylar: sipariş kasaya geçer. İki garson aynı anda onaylarsa yalnızca biri başarır. */
export async function acceptCustomerOrder(ctx: TenantContext, customerOrderId: string) {
  idSchema.parse(customerOrderId);
  return withTenant(ctx, async (db) => {
    const row = await db.customerOrder.findFirst({
      where: { id: customerOrderId },
      select: { id: true, branchId: true, tableId: true, status: true, items: true },
    });
    if (!row) throw new NotFoundError("Sipariş");
    assertRole(ctx, row.branchId, ["WAITER"]);
    // Koşullu güncelleme satırı kilitler; ikinci onay 0 satır görür
    const claimed = await db.customerOrder.updateMany({
      where: { id: row.id, status: "PENDING" },
      data: { status: "ACCEPTED", decidedById: ctx.userId, decidedAt: new Date() },
    });
    if (claimed.count === 0) throw new ConflictError("Bu sipariş zaten işlendi");

    const lines = (Array.isArray(row.items) ? row.items : []) as unknown as CustomerOrderLine[];
    if (lines.length === 0) throw new ConflictError("Siparişte ürün yok");
    const placed = await placeOrder(db, ctx, {
      branchId: row.branchId,
      tableId: row.tableId,
      clientRequestId: null,
      source: "CUSTOMER_QR",
      items: lines.map((l) => ({ menuItemId: l.menuItemId, quantity: l.quantity, note: l.note })),
    });
    await db.customerOrder.update({ where: { id: row.id }, data: { orderId: placed.orderId } });
    await publish(db, { t: "customer_order.decided", r: ctx.restaurantId, b: row.branchId, c: placed.checkId, m: row.tableId });
    return placed;
  });
}

/** İsteği reddeder; açıklama müşterinin ekranında görünür. Garson veya kasa. */
export async function rejectCustomerOrder(ctx: TenantContext, input: z.input<typeof rejectCustomerOrderSchema>) {
  const data = rejectCustomerOrderSchema.parse(input);
  return withTenant(ctx, async (db) => {
    const row = await db.customerOrder.findFirst({
      where: { id: data.customerOrderId },
      select: { id: true, branchId: true, tableId: true },
    });
    if (!row) throw new NotFoundError("Sipariş");
    assertRole(ctx, row.branchId, ["WAITER", "CASHIER"]);
    const claimed = await db.customerOrder.updateMany({
      where: { id: row.id, status: "PENDING" },
      data: { status: "REJECTED", decidedById: ctx.userId, decidedAt: new Date(), rejectReason: data.reason },
    });
    if (claimed.count === 0) throw new ConflictError("Bu sipariş zaten işlendi");
    await publish(db, { t: "customer_order.decided", r: ctx.restaurantId, b: row.branchId, m: row.tableId });
  });
}
