import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { TenantContext } from "@/server/auth/permissions";
import { ConflictError, NotFoundError, PermissionError, ValidationError } from "@/server/errors";
import { setBranchQrOrdering } from "@/server/services/branch";
import { getCheck } from "@/server/services/checks";
import { acceptCustomerOrder, listPendingCustomerOrders, rejectCustomerOrder } from "@/server/services/customer-orders";
import { getTableOrders, resolvePublicTable, submitTableOrder } from "@/server/services/public/table-order";
import { regenerateTableQrToken } from "@/server/services/tables";
import { ctxFor, ownerDb, setupTwoRestaurants, type RestaurantFixture } from "../helpers/fixtures";

let a: RestaurantFixture;
let b: RestaurantFixture;
let adminA: TenantContext;
let waiterA: TenantContext;
let cashierA: TenantContext;
let adminB: TenantContext;
let waiterB: TenantContext;
let ayran: { id: string };
let lahmacun: { id: string };
let table: { id: string; qrToken: string };

const R = "a-restoran";
const BR = "merkez";

function cart(lines: { menuItemId: string; quantity: number; note?: string }[], note?: string) {
  return { clientRequestId: randomUUID(), items: lines, note };
}

beforeEach(async () => {
  ({ a, b } = await setupTwoRestaurants());
  [adminA, waiterA, cashierA, adminB, waiterB] = await Promise.all([
    ctxFor(a.admin),
    ctxFor(a.waiter),
    ctxFor(a.cashier),
    ctxFor(b.admin),
    ctxFor(b.waiter),
  ]);
  ayran = await ownerDb.menuItem.create({
    data: { restaurantId: a.restaurant.id, categoryId: a.category.id, name: "Ayran", priceKurus: 4500, sortOrder: 10 },
  });
  lahmacun = await ownerDb.menuItem.create({
    data: { restaurantId: a.restaurant.id, categoryId: a.category.id, name: "Lahmacun", priceKurus: 11000, sortOrder: 11 },
  });
  table = await ownerDb.table.create({ data: { restaurantId: a.restaurant.id, branchId: a.branch.id, name: "7", sortOrder: 1 } });
  await setBranchQrOrdering(adminA, a.branch.id, true);
});

afterAll(() => ownerDb.$disconnect());

describe("masa QR anahtarı", () => {
  it("doğru restoran/şube/anahtar masayı çözer; yanlış parça null döner", async () => {
    const t = await resolvePublicTable(R, BR, table.qrToken);
    expect(t).toMatchObject({ table: { id: table.id, name: "7" }, ordering: true });
    expect(await resolvePublicTable(R, "sahil", table.qrToken)).toBeNull();
    expect(await resolvePublicTable("b-restoran", BR, table.qrToken)).toBeNull();
    expect(await resolvePublicTable(R, BR, "0".repeat(32))).toBeNull();
    expect(await resolvePublicTable(R, BR, "../../etc")).toBeNull();
  });

  it("pasif masa ve pasif şube çözülmez", async () => {
    await ownerDb.table.update({ where: { id: table.id }, data: { isActive: false } });
    expect(await resolvePublicTable(R, BR, table.qrToken)).toBeNull();
  });

  it("anahtar yenilenince eski kart çalışmaz; yalnızca yönetici yeniler", async () => {
    const fresh = await regenerateTableQrToken(adminA, table.id);
    expect(fresh).toMatch(/^[a-f0-9]{32}$/);
    expect(fresh).not.toBe(table.qrToken);
    expect(await resolvePublicTable(R, BR, table.qrToken)).toBeNull();
    expect(await resolvePublicTable(R, BR, fresh)).not.toBeNull();
    await expect(regenerateTableQrToken(waiterA, table.id)).rejects.toThrow(PermissionError);
  });
});

describe("müşteri siparişi gönderme", () => {
  it("istek bekliyor olarak kaydedilir; fiyat menüden alınır", async () => {
    const res = await submitTableOrder(R, BR, table.qrToken, cart([{ menuItemId: ayran.id, quantity: 2 }, { menuItemId: lahmacun.id, quantity: 1, note: "acısız" }], "Hızlı olursa"));
    expect(res).toMatchObject({ status: "PENDING", totalKurus: 2 * 4500 + 11000, itemCount: 3 });
    const pending = await listPendingCustomerOrders(waiterA, a.branch.id);
    expect(pending).toHaveLength(1);
    expect(pending[0]).toMatchObject({ table: { name: "7" }, note: "Hızlı olursa", totalKurus: 20000 });
    expect(pending[0].items.map((l) => [l.name, l.quantity, l.note])).toEqual([["Ayran", 2, null], ["Lahmacun", 1, "acısız"]]);
    // Henüz hesap açılmaz
    expect(await ownerDb.check.count({ where: { tableId: table.id } })).toBe(0);
  });

  it("şubede kapalıysa reddedilir", async () => {
    await setBranchQrOrdering(adminA, a.branch.id, false);
    await expect(submitTableOrder(R, BR, table.qrToken, cart([{ menuItemId: ayran.id, quantity: 1 }]))).rejects.toThrow(ConflictError);
  });

  it("aynı istek kimliği ikinci kayıt yazmaz", async () => {
    const input = cart([{ menuItemId: ayran.id, quantity: 1 }]);
    const [x, y] = await Promise.all([
      submitTableOrder(R, BR, table.qrToken, input),
      submitTableOrder(R, BR, table.qrToken, input),
    ]);
    expect(x.id).toBe(y.id);
    expect(await ownerDb.customerOrder.count({ where: { tableId: table.id } })).toBe(1);
  });

  it("tükenen, gizli ya da başka restoranın ürünü gönderilemez", async () => {
    await ownerDb.branchItemOverride.create({
      data: { restaurantId: a.restaurant.id, branchId: a.branch.id, menuItemId: ayran.id, availability: "SOLD_OUT", updatedById: a.admin.id },
    });
    await expect(submitTableOrder(R, BR, table.qrToken, cart([{ menuItemId: ayran.id, quantity: 1 }]))).rejects.toThrow(/tükendi/);
    const foreign = await ownerDb.menuItem.create({
      data: { restaurantId: b.restaurant.id, categoryId: b.category.id, name: "Yabancı", priceKurus: 1, sortOrder: 1 },
    });
    await expect(submitTableOrder(R, BR, table.qrToken, cart([{ menuItemId: foreign.id, quantity: 1 }]))).rejects.toThrow(ValidationError);
  });

  it("masada en fazla 3 bekleyen istek olur", async () => {
    for (let i = 0; i < 3; i++) await submitTableOrder(R, BR, table.qrToken, cart([{ menuItemId: ayran.id, quantity: 1 }]));
    await expect(submitTableOrder(R, BR, table.qrToken, cart([{ menuItemId: ayran.id, quantity: 1 }]))).rejects.toThrow(/onayı bekliyor/);
  });

  it("geçersiz anahtar NotFound", async () => {
    await expect(submitTableOrder(R, BR, "f".repeat(32), cart([{ menuItemId: ayran.id, quantity: 1 }]))).rejects.toThrow(NotFoundError);
  });
});

describe("müşteri siparişi: saatli fırsat", () => {
  // 2026-12-07 Pazartesi; Türkiye saati = UTC+3
  const at = (hhmm: string) => new Date(`2026-12-07T${hhmm}:00+03:00`);

  it("fırsat saatinde fırsat fiyatı, dışında normal fiyat alınır", async () => {
    await ownerDb.menuItem.update({
      where: { id: ayran.id },
      data: { campaignPriceKurus: 3000, campaignDays: [1], campaignStart: 17 * 60, campaignEnd: 19 * 60 },
    });
    const inside = await submitTableOrder(R, BR, table.qrToken, cart([{ menuItemId: ayran.id, quantity: 2 }]), at("18:00"));
    expect(inside.totalKurus).toBe(6000);
    const outside = await submitTableOrder(R, BR, table.qrToken, cart([{ menuItemId: ayran.id, quantity: 2 }]), at("19:30"));
    expect(outside.totalKurus).toBe(9000);
  });

  it("yalnızca fırsat saatinde satılan ürün aralık dışında sipariş edilemez", async () => {
    await ownerDb.menuItem.update({
      where: { id: lahmacun.id },
      data: { campaignOnly: true, campaignStart: 12 * 60, campaignEnd: 15 * 60 },
    });
    await expect(submitTableOrder(R, BR, table.qrToken, cart([{ menuItemId: lahmacun.id, quantity: 1 }]), at("16:00"))).rejects.toThrow(ConflictError);
    const ok = await submitTableOrder(R, BR, table.qrToken, cart([{ menuItemId: lahmacun.id, quantity: 1 }]), at("13:00"));
    expect(ok.totalKurus).toBe(11000);
  });
});

describe("garson onayı", () => {
  it("onaylanınca sipariş kasaya geçer (kaynak QR); müşteri durumu görür", async () => {
    const req = await submitTableOrder(R, BR, table.qrToken, cart([{ menuItemId: ayran.id, quantity: 2 }]));
    const placed = await acceptCustomerOrder(waiterA, req.id);
    const check = await getCheck(cashierA, placed.checkId);
    expect(check.totalKurus).toBe(9000);
    const order = await ownerDb.order.findUniqueOrThrow({ where: { id: placed.orderId } });
    expect(order).toMatchObject({ source: "CUSTOMER_QR", createdById: a.waiter.id });
    expect(await listPendingCustomerOrders(waiterA, a.branch.id)).toHaveLength(0);
    const resolved = (await resolvePublicTable(R, BR, table.qrToken))!;
    expect((await getTableOrders(resolved))[0]).toMatchObject({ id: req.id, status: "ACCEPTED" });
  });

  it("onay anında fiyat yeniden menüden alınır", async () => {
    const req = await submitTableOrder(R, BR, table.qrToken, cart([{ menuItemId: ayran.id, quantity: 1 }]));
    await ownerDb.menuItem.update({ where: { id: ayran.id }, data: { priceKurus: 5000 } });
    const placed = await acceptCustomerOrder(waiterA, req.id);
    expect((await getCheck(cashierA, placed.checkId)).totalKurus).toBe(5000);
  });

  it("ikinci onay ya da onaydan sonra ret çakışır", async () => {
    const req = await submitTableOrder(R, BR, table.qrToken, cart([{ menuItemId: ayran.id, quantity: 1 }]));
    const results = await Promise.allSettled([acceptCustomerOrder(waiterA, req.id), acceptCustomerOrder(waiterA, req.id)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await ownerDb.order.count({ where: { check: { tableId: table.id } } })).toBe(1);
    await expect(rejectCustomerOrder(waiterA, { customerOrderId: req.id })).rejects.toThrow(ConflictError);
  });

  it("ürün bu arada tükendiyse onay geri alınır, istek bekliyor kalır", async () => {
    const req = await submitTableOrder(R, BR, table.qrToken, cart([{ menuItemId: ayran.id, quantity: 1 }]));
    await ownerDb.branchItemOverride.create({
      data: { restaurantId: a.restaurant.id, branchId: a.branch.id, menuItemId: ayran.id, availability: "SOLD_OUT", updatedById: a.admin.id },
    });
    await expect(acceptCustomerOrder(waiterA, req.id)).rejects.toThrow(/tükendi/);
    expect((await ownerDb.customerOrder.findUniqueOrThrow({ where: { id: req.id } })).status).toBe("PENDING");
    expect(await ownerDb.check.count({ where: { tableId: table.id } })).toBe(0);
  });

  it("ret açıklaması müşteriye görünür; kasa da reddedebilir ama onaylayamaz", async () => {
    const req = await submitTableOrder(R, BR, table.qrToken, cart([{ menuItemId: ayran.id, quantity: 1 }]));
    await expect(acceptCustomerOrder(cashierA, req.id)).rejects.toThrow(PermissionError);
    await rejectCustomerOrder(cashierA, { customerOrderId: req.id, reason: " Mutfak kapandı " });
    const resolved = (await resolvePublicTable(R, BR, table.qrToken))!;
    expect((await getTableOrders(resolved))[0]).toMatchObject({ status: "REJECTED", rejectReason: "Mutfak kapandı" });
  });
});

describe("izolasyon", () => {
  it("B restoranının kullanıcıları A'nın isteklerini göremez ve işleyemez", async () => {
    const req = await submitTableOrder(R, BR, table.qrToken, cart([{ menuItemId: ayran.id, quantity: 1 }]));
    await expect(listPendingCustomerOrders(waiterB, a.branch.id)).rejects.toThrow(PermissionError);
    expect(await listPendingCustomerOrders(waiterB, b.branch.id)).toEqual([]);
    await expect(acceptCustomerOrder(waiterB, req.id)).rejects.toThrow(NotFoundError);
    await expect(rejectCustomerOrder(adminB, { customerOrderId: req.id })).rejects.toThrow(NotFoundError);
    await expect(regenerateTableQrToken(adminB, table.id)).rejects.toThrow(NotFoundError);
    await expect(setBranchQrOrdering(adminB, a.branch.id, false)).rejects.toThrow(NotFoundError);
    expect((await ownerDb.customerOrder.findUniqueOrThrow({ where: { id: req.id } })).status).toBe("PENDING");
  });

  it("A'nın masa anahtarı B'nin adresinde çalışmaz", async () => {
    await expect(submitTableOrder("b-restoran", BR, table.qrToken, cart([{ menuItemId: ayran.id, quantity: 1 }]))).rejects.toThrow(NotFoundError);
  });
});
