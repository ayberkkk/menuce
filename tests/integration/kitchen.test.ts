import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { TenantContext } from "@/server/auth/permissions";
import { ConflictError, NotFoundError, PermissionError, ValidationError } from "@/server/errors";
import { sendOrder, voidOrderItem } from "@/server/services/checks";
import { listKitchenTickets, listReadyTickets, setKitchenStatus } from "@/server/services/kitchen";
import { ctxFor, ownerDb, setupTwoRestaurants, type RestaurantFixture } from "../helpers/fixtures";

let a: RestaurantFixture;
let b: RestaurantFixture;
let adminA: TenantContext;
let waiterA: TenantContext;
let cashierA: TenantContext;
let kitchenA: TenantContext;
let kitchenB: TenantContext;
let waiterB: TenantContext;
let ayran: { id: string };
let table: { id: string };

async function send(quantity = 2, note?: string) {
  return sendOrder(waiterA, {
    branchId: a.branch.id,
    tableId: table.id,
    clientRequestId: randomUUID(),
    items: [{ menuItemId: ayran.id, quantity, note }],
  });
}
const mine = <T extends { table: { id: string } }>(list: T[]) => list.filter((t) => t.table.id === table.id);

beforeEach(async () => {
  ({ a, b } = await setupTwoRestaurants());
  [adminA, waiterA, cashierA, kitchenA, kitchenB, waiterB] = await Promise.all([
    ctxFor(a.admin),
    ctxFor(a.waiter),
    ctxFor(a.cashier),
    ctxFor(a.kitchen),
    ctxFor(b.kitchen),
    ctxFor(b.waiter),
  ]);
  ayran = await ownerDb.menuItem.create({
    data: { restaurantId: a.restaurant.id, categoryId: a.category.id, name: "Ayran", priceKurus: 4500, sortOrder: 10 },
  });
  table = await ownerDb.table.create({ data: { restaurantId: a.restaurant.id, branchId: a.branch.id, name: "9", sortOrder: 5 } });
});

afterAll(() => ownerDb.$disconnect());

describe("mutfak fişleri", () => {
  it("garsonun gönderdiği sipariş mutfakta Yeni olarak görünür", async () => {
    const { orderId } = await send(2, "buzsuz");
    const list = mine(await listKitchenTickets(kitchenA, a.branch.id));
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      id: orderId,
      status: "SENT",
      source: "WAITER",
      table: { name: "9" },
      items: [{ name: "Ayran", quantity: 2, voided: 0, note: "buzsuz" }],
    });
  });

  it("Yeni → Hazırlanıyor → Hazır → Servis edildi; servis edilen mutfaktan düşer", async () => {
    const { orderId } = await send();
    await setKitchenStatus(kitchenA, { orderId, from: "SENT", to: "PREPARING" });
    await setKitchenStatus(kitchenA, { orderId, from: "PREPARING", to: "READY" });
    expect(mine(await listReadyTickets(waiterA, a.branch.id)).map((t) => t.id)).toEqual([orderId]);
    await setKitchenStatus(waiterA, { orderId, from: "READY", to: "SERVED" });
    expect(mine(await listKitchenTickets(kitchenA, a.branch.id))).toHaveLength(0);
    expect(mine(await listReadyTickets(waiterA, a.branch.id))).toHaveLength(0);
    const row = await ownerDb.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(row.status).toBe("SERVED");
    expect(row.preparingAt && row.readyAt && row.servedAt).toBeTruthy();
  });

  it("geri alma zamanları sıfırlar", async () => {
    const { orderId } = await send();
    await setKitchenStatus(kitchenA, { orderId, from: "SENT", to: "PREPARING" });
    await setKitchenStatus(kitchenA, { orderId, from: "PREPARING", to: "SENT" });
    const row = await ownerDb.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(row).toMatchObject({ status: "SENT", preparingAt: null, readyAt: null });
    // Sürükle-bırak: Hazır'dan doğrudan Yeni'ye
    await setKitchenStatus(kitchenA, { orderId, from: "SENT", to: "READY" });
    await setKitchenStatus(kitchenA, { orderId, from: "READY", to: "SENT" });
    expect(await ownerDb.order.findUniqueOrThrow({ where: { id: orderId } })).toMatchObject({ status: "SENT", readyAt: null });
  });

  it("ekrandaki durum eskiyse çakışma verir (iki dokunuş)", async () => {
    const { orderId } = await send();
    await setKitchenStatus(kitchenA, { orderId, from: "SENT", to: "PREPARING" });
    await expect(setKitchenStatus(kitchenA, { orderId, from: "SENT", to: "PREPARING" })).rejects.toBeInstanceOf(ConflictError);
  });

  it("izin verilmeyen geçiş reddedilir", async () => {
    const { orderId } = await send();
    await expect(setKitchenStatus(kitchenA, { orderId, from: "SENT", to: "SERVED" })).rejects.toBeInstanceOf(ValidationError);
  });

  it("rol ayrımı: mutfak servis edemez, garson/kasa hazır diyemez, yönetici hepsini yapar", async () => {
    const { orderId } = await send();
    await expect(setKitchenStatus(waiterA, { orderId, from: "SENT", to: "PREPARING" })).rejects.toBeInstanceOf(PermissionError);
    await expect(setKitchenStatus(cashierA, { orderId, from: "SENT", to: "READY" })).rejects.toBeInstanceOf(PermissionError);
    await expect(listKitchenTickets(waiterA, a.branch.id)).rejects.toBeInstanceOf(PermissionError);
    await setKitchenStatus(kitchenA, { orderId, from: "SENT", to: "READY" });
    await expect(setKitchenStatus(kitchenA, { orderId, from: "READY", to: "SERVED" })).rejects.toBeInstanceOf(PermissionError);
    await setKitchenStatus(adminA, { orderId, from: "READY", to: "SERVED" });
  });

  it("tamamı iptal edilen fiş mutfakta görünmez; kısmi iptal sayıyla görünür", async () => {
    const { orderId } = await send(2);
    const item = await ownerDb.orderItem.findFirstOrThrow({ where: { orderId } });
    await voidOrderItem(adminA, { orderItemId: item.id, quantity: 1, reason: "Yanlış girildi" });
    expect(mine(await listKitchenTickets(kitchenA, a.branch.id))[0].items[0]).toMatchObject({ quantity: 2, voided: 1 });
    await voidOrderItem(adminA, { orderItemId: item.id, quantity: 1, reason: "Müşteri vazgeçti" });
    expect(mine(await listKitchenTickets(kitchenA, a.branch.id))).toHaveLength(0);
  });
});

describe("mutfak izolasyonu", () => {
  it("B restoranının mutfağı A'nın fişini göremez ve değiştiremez", async () => {
    const { orderId } = await send();
    await expect(listKitchenTickets(kitchenB, a.branch.id)).rejects.toBeInstanceOf(PermissionError);
    await expect(setKitchenStatus(kitchenB, { orderId, from: "SENT", to: "PREPARING" })).rejects.toBeInstanceOf(NotFoundError);
    await expect(setKitchenStatus(waiterB, { orderId, from: "READY", to: "SERVED" })).rejects.toBeInstanceOf(NotFoundError);
    const own = await listKitchenTickets(kitchenB, b.branch.id);
    expect(own.some((t) => t.id === orderId)).toBe(false);
    const row = await ownerDb.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(row.status).toBe("SENT");
  });
});
