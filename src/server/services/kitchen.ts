import "server-only";
import type { z } from "zod";
import { id as idSchema, kitchenStatusSchema } from "@/lib/schemas";
import { hasBranchRole, type BranchRole, type TenantContext } from "@/server/auth/permissions";
import { withTenant } from "@/server/db/tenant";
import { ConflictError, NotFoundError, PermissionError, ValidationError } from "@/server/errors";
import { publish } from "@/server/realtime/events";

/**
 * Mutfak ekranı. Garsonun gönderdiği ve garsonun onayladığı QR siparişleri ayrı birer fiş olarak
 * mutfağa düşer: Yeni (SENT) → Hazırlanıyor → Hazır. Hazır olan fiş garson ekranında görünür;
 * garson masaya götürünce "Servis edildi" der ve fiş kapanır.
 * Kasa bu akıştan bağımsızdır: sipariş gönderildiği anda hesaba yazılmıştır.
 */

export type KitchenStatus = "SENT" | "PREPARING" | "READY" | "SERVED";

/** Bu süreden eski fişler mutfakta gösterilmez (unutulmuş fişler ekranı doldurmasın). */
const KITCHEN_WINDOW_MS = 12 * 60 * 60 * 1000;

/** İzin verilen geçişler ve kimin yapabileceği. Geri alma (hatalı dokunuş) mutfakta serbest. */
const TRANSITIONS: Record<string, BranchRole> = {
  "SENT>PREPARING": "KITCHEN",
  "SENT>READY": "KITCHEN",
  "PREPARING>READY": "KITCHEN",
  "PREPARING>SENT": "KITCHEN",
  "READY>PREPARING": "KITCHEN",
  "READY>SENT": "KITCHEN",
  "READY>SERVED": "WAITER",
};

export interface KitchenTicket {
  id: string;
  status: Exclude<KitchenStatus, "SERVED">;
  source: "WAITER" | "CUSTOMER_QR";
  table: { id: string; name: string; section: string };
  createdAt: Date;
  preparingAt: Date | null;
  readyAt: Date | null;
  /** Müşterinin QR siparişine yazdığı genel not */
  note: string | null;
  items: { id: string; name: string; quantity: number; voided: number; note: string | null }[];
}

function assertRole(ctx: TenantContext, branchId: string, role: BranchRole) {
  if (!hasBranchRole(ctx, branchId, [role])) throw new PermissionError();
}

async function loadTickets(
  ctx: TenantContext,
  branchId: string,
  statuses: Exclude<KitchenStatus, "SERVED">[],
  now: Date,
): Promise<KitchenTicket[]> {
  return withTenant(ctx, async (db) => {
    const orders = await db.order.findMany({
      where: {
        branchId,
        status: { in: statuses },
        createdAt: { gte: new Date(now.getTime() - KITCHEN_WINDOW_MS) },
        check: { status: { not: "VOIDED" } },
      },
      orderBy: { createdAt: "asc" },
      take: 200,
      select: {
        id: true,
        status: true,
        source: true,
        createdAt: true,
        preparingAt: true,
        readyAt: true,
        check: { select: { table: { select: { id: true, name: true, section: true } } } },
        items: {
          orderBy: { id: "asc" },
          select: { id: true, nameSnapshot: true, quantity: true, voidedQuantity: true, note: true },
        },
      },
    });
    const qrIds = orders.filter((o) => o.source === "CUSTOMER_QR").map((o) => o.id);
    const notes = qrIds.length
      ? await db.customerOrder.findMany({ where: { orderId: { in: qrIds } }, select: { orderId: true, note: true } })
      : [];
    const noteByOrder = new Map(notes.map((n) => [n.orderId, n.note]));
    return (
      orders
        // Tamamı iptal edilen fiş mutfağı meşgul etmez
        .filter((o) => o.items.some((i) => i.quantity > i.voidedQuantity))
        .map((o) => ({
          id: o.id,
          status: o.status as KitchenTicket["status"],
          source: o.source,
          table: o.check.table,
          createdAt: o.createdAt,
          preparingAt: o.preparingAt,
          readyAt: o.readyAt,
          note: noteByOrder.get(o.id) ?? null,
          items: o.items.map((i) => ({ id: i.id, name: i.nameSnapshot, quantity: i.quantity, voided: i.voidedQuantity, note: i.note })),
        }))
    );
  });
}

/** Mutfakta bekleyen, hazırlanan ve hazır fişler (eskiden yeniye). */
export async function listKitchenTickets(ctx: TenantContext, branchId: string, now: Date = new Date()) {
  idSchema.parse(branchId);
  assertRole(ctx, branchId, "KITCHEN");
  return loadTickets(ctx, branchId, ["SENT", "PREPARING", "READY"], now);
}

/** Garson ekranı: mutfağın hazır dediği, masaya götürülecek fişler. */
export async function listReadyTickets(ctx: TenantContext, branchId: string, now: Date = new Date()) {
  idSchema.parse(branchId);
  assertRole(ctx, branchId, "WAITER");
  return loadTickets(ctx, branchId, ["READY"], now);
}

/**
 * Fişin durumunu değiştirir. `from` ekranda görülen durumdur: iki kişi aynı anda dokunursa
 * yalnızca ilki geçer, ikincisi güncel ekranı görmesi için çakışma hatası alır.
 */
export async function setKitchenStatus(ctx: TenantContext, input: z.input<typeof kitchenStatusSchema>) {
  const { orderId, from, to } = kitchenStatusSchema.parse(input);
  const role = TRANSITIONS[`${from}>${to}`];
  if (!role) throw new ValidationError("Geçersiz durum değişikliği");
  return withTenant(ctx, async (db) => {
    const order = await db.order.findFirst({
      where: { id: orderId },
      select: { id: true, branchId: true, checkId: true, check: { select: { tableId: true } } },
    });
    if (!order) throw new NotFoundError("Sipariş");
    assertRole(ctx, order.branchId, role);
    const now = new Date();
    const stamps =
      to === "SENT"
        ? { preparingAt: null, readyAt: null }
        : to === "PREPARING"
          ? { preparingAt: now, readyAt: null }
          : to === "READY"
            ? { readyAt: now }
            : { servedAt: now };
    const res = await db.order.updateMany({ where: { id: order.id, status: from }, data: { status: to, ...stamps } });
    if (res.count === 0) throw new ConflictError("Fiş başka bir ekrandan güncellendi");
    await publish(db, { t: "order.status", r: ctx.restaurantId, b: order.branchId, c: order.checkId, m: order.check.tableId, s: to });
    return { orderId: order.id, status: to };
  });
}
