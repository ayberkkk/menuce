import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ownerDb, setupTwoRestaurants, type RestaurantFixture } from "../helpers/fixtures";

/**
 * Veritabanı kısıtları: RLS'i atlayan sahip rolüyle bile çapraz restoran ilişkisi
 * ve tutarsız veri oluşturulamaz.
 */

let a: RestaurantFixture;
let b: RestaurantFixture;

beforeAll(async () => {
  ({ a, b } = await setupTwoRestaurants());
});

afterAll(async () => {
  await ownerDb.$disconnect();
});

describe("bileşik yabancı anahtarlar", () => {
  it("A şubesi B menüsüne bağlanamaz", async () => {
    await expect(
      ownerDb.branch.update({ where: { id: a.branch.id }, data: { menuId: b.menu.id } }),
    ).rejects.toThrow();
  });

  it("A'nın kategorisi B'nin menüsüne eklenemez", async () => {
    await expect(
      ownerDb.category.create({
        data: { restaurantId: a.restaurant.id, menuId: b.menu.id, name: "X", sortOrder: 0 },
      }),
    ).rejects.toThrow();
  });

  it("A'nın adisyonu B'nin masasına açılamaz", async () => {
    await expect(
      ownerDb.check.create({
        data: {
          restaurantId: a.restaurant.id,
          branchId: a.branch.id,
          tableId: b.table.id,
          openedById: a.waiter.id,
        },
      }),
    ).rejects.toThrow();
  });

  it("A'nın personeline B'nin şubesinde görev verilemez", async () => {
    await expect(
      ownerDb.membership.create({
        data: {
          restaurantId: a.restaurant.id,
          userId: a.waiter.id,
          branchId: b.branch.id,
          role: "WAITER",
        },
      }),
    ).rejects.toThrow();
  });

  it("B'nin kullanıcısı A restoranında görev alamaz", async () => {
    await expect(
      ownerDb.membership.create({
        data: {
          restaurantId: a.restaurant.id,
          userId: b.waiter.id,
          branchId: a.branch.id,
          role: "WAITER",
        },
      }),
    ).rejects.toThrow();
  });

  it("A'nın şubesinde B'nin ürünü için stok durumu tutulamaz", async () => {
    await expect(
      ownerDb.branchItemOverride.create({
        data: {
          restaurantId: a.restaurant.id,
          branchId: a.branch2.id,
          menuItemId: b.item.id,
          availability: "HIDDEN",
          updatedById: a.admin.id,
        },
      }),
    ).rejects.toThrow();
  });
});

describe("iş kuralı kısıtları", () => {
  it("bir masada aynı anda iki açık adisyon olamaz", async () => {
    await expect(
      ownerDb.check.create({
        data: {
          restaurantId: a.restaurant.id,
          branchId: a.branch.id,
          tableId: a.table.id,
          openedById: a.waiter.id,
        },
      }),
    ).rejects.toThrow();
  });

  it("kapanmış adisyondan sonra masaya yeni adisyon açılabilir", async () => {
    const table = await ownerDb.table.create({
      data: { restaurantId: a.restaurant.id, branchId: a.branch.id, name: "Yeni", sortOrder: 9 },
    });
    const base = {
      restaurantId: a.restaurant.id,
      branchId: a.branch.id,
      tableId: table.id,
      openedById: a.waiter.id,
    };
    await ownerDb.check.create({ data: { ...base, status: "CLOSED", closedAt: new Date() } });
    await expect(ownerDb.check.create({ data: base })).resolves.toBeTruthy();
  });

  it("yönetici rolü şubeye bağlanamaz, garson rolü şubesiz olamaz", async () => {
    await expect(
      ownerDb.membership.create({
        data: {
          restaurantId: a.restaurant.id,
          userId: a.waiter.id,
          branchId: a.branch.id,
          role: "RESTAURANT_ADMIN",
        },
      }),
    ).rejects.toThrow();
    await expect(
      ownerDb.membership.create({
        data: { restaurantId: a.restaurant.id, userId: a.cashier.id, role: "WAITER" },
      }),
    ).rejects.toThrow();
  });

  it("aynı kullanıcıya aynı görev iki kez verilemez", async () => {
    await expect(
      ownerDb.membership.create({
        data: { restaurantId: a.restaurant.id, userId: a.admin.id, role: "RESTAURANT_ADMIN" },
      }),
    ).rejects.toThrow();
  });

  it("negatif fiyat, sıfır adet ve sıfır ödeme reddedilir", async () => {
    await expect(
      ownerDb.menuItem.update({ where: { id: a.item.id }, data: { priceKurus: -1 } }),
    ).rejects.toThrow();
    await expect(
      ownerDb.orderItem.update({ where: { id: a.orderItem.id }, data: { quantity: 0 } }),
    ).rejects.toThrow();
    await expect(
      ownerDb.orderItem.update({ where: { id: a.orderItem.id }, data: { voidedQuantity: 3 } }),
    ).rejects.toThrow();
    await expect(
      ownerDb.payment.update({ where: { id: a.payment.id }, data: { amountKurus: 0 } }),
    ).rejects.toThrow();
  });

  it("süper yönetici bir restorana bağlı olamaz", async () => {
    await expect(
      ownerDb.user.create({
        data: {
          email: "x@x.test",
          name: "x",
          passwordHash: "x",
          isSuperAdmin: true,
          restaurantId: a.restaurant.id,
        },
      }),
    ).rejects.toThrow();
  });
});
