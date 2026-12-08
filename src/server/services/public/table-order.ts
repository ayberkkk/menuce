import "server-only";
import type { z } from "zod";
import { CAMPAIGN_SELECT, effectivePriceKurus, isOutsideCampaignWindow } from "@/lib/campaign";
import { customerOrderSchema } from "@/lib/schemas";
import { withSystem } from "@/server/db/system";
import { withTenant } from "@/server/db/tenant";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
  isUniqueViolation,
} from "@/server/errors";
import { publish } from "@/server/realtime/events";
import type { PublicBranchRef } from "./menu";
import { billingEnabled, hasAccess } from "@/lib/subscription";

/**
 * Müşterinin masa QR'ından sipariş vermesi. Giriş yoktur; masa, QR'daki gizli anahtarla tanınır.
 * İstek garson onayı bekler (CustomerOrder PENDING); onaylanınca gerçek sipariş kasaya geçer
 * (src/server/services/customer-orders.ts).
 *
 * Kötüye kullanıma karşı:
 *  - Anahtar 128 bit rastgeledir ve yönetici panelinden yenilenebilir.
 *  - Masada aynı anda en fazla MAX_PENDING bekleyen istek, 10 dakikada en fazla MAX_RECENT istek.
 *  - Fiyatlar istemciden alınmaz; menüden okunur ve onayda yeniden doğrulanır.
 */

const TOKEN_PATTERN = /^[a-f0-9]{32}$/;
const MAX_PENDING = 3;
const MAX_RECENT = 8;
/** Müşterinin göreceği istek geçmişi (oturan bir masanın süresi). */
const HISTORY_MS = 6 * 60 * 60 * 1000;

export interface PublicTable {
  ref: PublicBranchRef;
  table: { id: string; name: string };
  /** Şubede QR'dan sipariş açık mı */
  ordering: boolean;
}

/** QR'daki masa anahtarını çözer. Şube ya da restoran pasifse, adresler uyuşmazsa null. */
export async function resolvePublicTable(
  restaurantSlug: string,
  branchSlug: string,
  token: string,
): Promise<PublicTable | null> {
  if (!TOKEN_PATTERN.test(token)) return null;
  const table = await withSystem((db) =>
    db.table.findFirst({
      where: {
        qrToken: token,
        isActive: true,
        branch: {
          slug: branchSlug,
          isActive: true,
          restaurant: { slug: restaurantSlug, isActive: true },
        },
      },
      select: {
        id: true,
        name: true,
        restaurantId: true,
        branchId: true,
        branch: {
          select: {
            qrOrdering: true,
            restaurant: { select: { trialEndsAt: true, paidUntil: true } },
          },
        },
      },
    }),
  );
  if (!table) return null;
  return {
    ref: { restaurantId: table.restaurantId, branchId: table.branchId },
    table: { id: table.id, name: table.name },
    // Abonelik bittiyse menü görünmeye devam eder ama masadan sipariş kapanır
    ordering: table.branch.qrOrdering && (!billingEnabled() || hasAccess(table.branch.restaurant)),
  };
}

export interface CustomerOrderLine {
  menuItemId: string;
  name: string;
  priceKurus: number;
  quantity: number;
  note: string | null;
}

export interface PublicOrderStatus {
  id: string;
  status: "PENDING" | "ACCEPTED" | "REJECTED";
  rejectReason: string | null;
  totalKurus: number;
  itemCount: number;
  createdAt: Date;
}

/** Müşterinin sipariş isteğini kaydeder ve garson ekranına bildirir. */
export async function submitTableOrder(
  restaurantSlug: string,
  branchSlug: string,
  token: string,
  input: z.input<typeof customerOrderSchema>,
  now: Date = new Date(),
): Promise<PublicOrderStatus> {
  const data = customerOrderSchema.parse(input);
  const resolved = await resolvePublicTable(restaurantSlug, branchSlug, token);
  if (!resolved) throw new NotFoundError("Masa");
  if (!resolved.ordering)
    throw new ConflictError(
      "Bu şubede QR'dan sipariş verilemiyor. Lütfen garsonu çağırın.",
    );
  const { ref, table } = resolved;

  const attempt = () =>
    withTenant({ restaurantId: ref.restaurantId }, async (db) => {
      const existing = await db.customerOrder.findFirst({
        where: { clientRequestId: data.clientRequestId },
        select: { ...statusSelect, tableId: true },
      });
      if (existing) {
        if (existing.tableId !== table.id)
          throw new ConflictError("Geçersiz istek. Sayfayı yenileyin.");
        return toStatus(existing);
      }

      // Aynı masadan eşzamanlı istekler sayacı aşmasın diye masa satırı kilitlenir
      await db.$queryRaw`SELECT id FROM "Table" WHERE id = ${table.id} FOR UPDATE`;
      const pending = await db.customerOrder.count({
        where: { tableId: table.id, status: "PENDING" },
      });
      if (pending >= MAX_PENDING) {
        throw new ConflictError(
          "Önceki siparişleriniz garson onayı bekliyor. Biraz sonra tekrar deneyin.",
        );
      }
      const recent = await db.customerOrder.count({
        where: {
          tableId: table.id,
          createdAt: { gte: new Date(now.getTime() - 10 * 60 * 1000) },
        },
      });
      if (recent >= MAX_RECENT)
        throw new ConflictError(
          "Çok fazla sipariş gönderildi. Lütfen garsonu çağırın.",
        );

      const branch = await db.branch.findFirst({
        where: { id: ref.branchId },
        select: { menuId: true },
      });
      if (!branch) throw new NotFoundError("Şube");
      const ids = [...new Set(data.items.map((l) => l.menuItemId))];
      const menuItems = await db.menuItem.findMany({
        where: {
          id: { in: ids },
          isVisible: true,
          category: { isVisible: true, menuId: branch.menuId },
        },
        select: { id: true, name: true, priceKurus: true, ...CAMPAIGN_SELECT },
      });
      const overrides = await db.branchItemOverride.findMany({
        where: { branchId: ref.branchId, menuItemId: { in: ids } },
        select: { menuItemId: true, availability: true },
      });
      const byId = new Map(menuItems.map((m) => [m.id, m]));
      const availability = new Map(
        overrides.map((o) => [o.menuItemId, o.availability]),
      );
      for (const itemId of ids) {
        const item = byId.get(itemId);
        if (!item || availability.get(itemId) === "HIDDEN") {
          throw new ValidationError(
            "Sepetteki bir ürün artık menüde yok. Sayfayı yenileyin.",
          );
        }
        if (availability.get(itemId) === "SOLD_OUT")
          throw new ConflictError(`${item.name} tükendi. Sepetten çıkarın.`);
        if (isOutsideCampaignWindow(item, now))
          throw new ConflictError(`${item.name} şu an satışta değil. Sepetten çıkarın.`);
      }

      const lines: CustomerOrderLine[] = data.items.map((l) => {
        const item = byId.get(l.menuItemId)!;
        return {
          menuItemId: item.id,
          name: item.name,
          priceKurus: effectivePriceKurus(item, now),
          quantity: l.quantity,
          note: l.note,
        };
      });
      const totalKurus = lines.reduce(
        (sum, l) => sum + l.priceKurus * l.quantity,
        0,
      );
      const created = await db.customerOrder.create({
        data: {
          restaurantId: ref.restaurantId,
          branchId: ref.branchId,
          tableId: table.id,
          items: lines as unknown as object,
          totalKurus,
          note: data.note,
          clientRequestId: data.clientRequestId,
          createdAt: now,
        },
        select: statusSelect,
      });
      await publish(db, {
        t: "customer_order.created",
        r: ref.restaurantId,
        b: ref.branchId,
        m: table.id,
      });
      return toStatus(created);
    });

  try {
    return await attempt();
  } catch (error) {
    // Aynı istek kimliği iki kez aynı anda geldi: ikinci deneme ilk kaydı döndürür
    if (isUniqueViolation(error)) return attempt();
    throw error;
  }
}

/** Müşterinin bu masadan verdiği son isteklerin durumu (yeniden yüklemede ve bekleme ekranında). */
export async function getTableOrders(
  resolved: PublicTable,
  now: Date = new Date(),
): Promise<PublicOrderStatus[]> {
  const rows = await withTenant(
    { restaurantId: resolved.ref.restaurantId },
    (db) =>
      db.customerOrder.findMany({
        where: {
          tableId: resolved.table.id,
          createdAt: { gte: new Date(now.getTime() - HISTORY_MS) },
        },
        orderBy: { createdAt: "desc" },
        take: 10,
        select: statusSelect,
      }),
  );
  return rows.map(toStatus);
}

const statusSelect = {
  id: true,
  status: true,
  rejectReason: true,
  totalKurus: true,
  items: true,
  createdAt: true,
} as const;

function toStatus(row: {
  id: string;
  status: "PENDING" | "ACCEPTED" | "REJECTED";
  rejectReason: string | null;
  totalKurus: number;
  items: unknown;
  createdAt: Date;
}): PublicOrderStatus {
  const lines = Array.isArray(row.items)
    ? (row.items as CustomerOrderLine[])
    : [];
  return {
    id: row.id,
    status: row.status,
    rejectReason: row.rejectReason,
    totalKurus: row.totalKurus,
    itemCount: lines.reduce((n, l) => n + l.quantity, 0),
    createdAt: row.createdAt,
  };
}
