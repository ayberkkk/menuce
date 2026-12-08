import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TenantScopeError, withTenant, type TenantDb } from "@/server/db/tenant";
import { ownerDb, scopeOf, setupTwoRestaurants, type RestaurantFixture } from "../helpers/fixtures";

/**
 * Uygulama katmanı izolasyonu: withTenant(A) içinde B restoranının hiçbir kaydı
 * okunamaz, güncellenemez, silinemez; B adına kayıt oluşturulamaz.
 */

let a: RestaurantFixture;
let b: RestaurantFixture;

beforeAll(async () => {
  ({ a, b } = await setupTwoRestaurants());
});

afterAll(async () => {
  await ownerDb.$disconnect();
});

// id ile erişilebilen kiracı modelleri → fixture alanı
const MODELS = [
  ["membership", null],
  ["branch", "branch"],
  ["menu", "menu"],
  ["category", "category"],
  ["menuItem", "item"],
  ["table", "table"],
  ["check", "check"],
  ["order", "order"],
  ["orderItem", "orderItem"],
  ["discount", "discount"],
  ["payment", "payment"],
  ["menuVisitStat", "visitStat"],
  ["aiUsageStat", "aiStat"],
] as const;

type Delegate = {
  findMany: (args?: object) => Promise<{ id: string; restaurantId: string }[]>;
  findUnique: (args: object) => Promise<unknown>;
  findFirst: (args: object) => Promise<unknown>;
  count: (args?: object) => Promise<number>;
  updateMany: (args: object) => Promise<{ count: number }>;
  deleteMany: (args: object) => Promise<{ count: number }>;
  update: (args: object) => Promise<unknown>;
  delete: (args: object) => Promise<unknown>;
};
const delegate = (db: TenantDb, name: string) => (db as unknown as Record<string, Delegate>)[name];

describe("withTenant: okuma", () => {
  for (const [model] of MODELS) {
    it(`${model}.findMany yalnızca kendi restoranını döndürür`, async () => {
      const rows = await withTenant(scopeOf(a), (db) => delegate(db, model).findMany());
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((r) => r.restaurantId === a.restaurant.id)).toBe(true);
    });
  }

  for (const [model, key] of MODELS) {
    if (!key) continue;
    it(`${model}: B'nin kaydı id ile bulunamaz (findUnique / findFirst / count)`, async () => {
      const bId = b[key].id;
      await withTenant(scopeOf(a), async (db) => {
        const d = delegate(db, model);
        expect(await d.findUnique({ where: { id: bId } })).toBeNull();
        expect(await d.findFirst({ where: { id: bId } })).toBeNull();
        // restaurantId'yi açıkça B vermek bile işe yaramaz
        expect(await d.findFirst({ where: { id: bId, restaurantId: b.restaurant.id } })).toBeNull();
        expect(await d.count({ where: { id: bId } })).toBe(0);
      });
    });
  }

  it("ilişki üzerinden de B'ye ulaşılamaz (include)", async () => {
    const branches = await withTenant(scopeOf(a), (db) =>
      db.branch.findMany({ include: { menu: true, tables: true } }),
    );
    for (const br of branches) {
      expect(br.menu.restaurantId).toBe(a.restaurant.id);
      expect(br.tables.every((t) => t.restaurantId === a.restaurant.id)).toBe(true);
    }
  });

  it("BranchItemOverride: B'nin kaydı bileşik anahtarla bulunamaz", async () => {
    const found = await withTenant(scopeOf(a), (db) =>
      db.branchItemOverride.findUnique({
        where: {
          branchId_menuItemId: { branchId: b.branch.id, menuItemId: b.item.id },
        },
      }),
    );
    expect(found).toBeNull();
  });

  it("Restaurant / User / AuditLog (yalnızca RLS ile korunan) B'yi göstermez", async () => {
    await withTenant(scopeOf(a), async (db) => {
      const restaurants = await db.restaurant.findMany();
      expect(restaurants.map((r) => r.id)).toEqual([a.restaurant.id]);
      const users = await db.user.findMany();
      expect(users.length).toBe(4); // yönetici, garson, kasa, mutfak
      expect(users.every((u) => u.restaurantId === a.restaurant.id)).toBe(true);
      const logs = await db.auditLog.findMany();
      expect(logs.every((l) => l.restaurantId === a.restaurant.id)).toBe(true);
      expect(await db.restaurant.findUnique({ where: { id: b.restaurant.id } })).toBeNull();
      expect(await db.user.findUnique({ where: { id: b.admin.id } })).toBeNull();
    });
  });
});

describe("withTenant: yazma", () => {
  for (const [model, key] of MODELS) {
    if (!key) continue;
    it(`${model}: B'nin kaydı güncellenemez / silinemez`, async () => {
      const bId = b[key].id;
      const before = await (ownerDb as unknown as Record<string, Delegate>)[model].findUnique({
        where: { id: bId },
      });

      await withTenant(scopeOf(a), async (db) => {
        const d = delegate(db, model);
        expect((await d.updateMany({ where: { id: bId }, data: {} })).count).toBe(0);
        expect((await d.deleteMany({ where: { id: bId } })).count).toBe(0);
      });
      await expect(
        withTenant(scopeOf(a), (db) => delegate(db, model).delete({ where: { id: bId } })),
      ).rejects.toThrow();

      const after = await (ownerDb as unknown as Record<string, Delegate>)[model].findUnique({
        where: { id: bId },
      });
      expect(after).toEqual(before);
    });
  }

  it("B'nin ürün fiyatı update ile değiştirilemez", async () => {
    await expect(
      withTenant(scopeOf(a), (db) =>
        db.menuItem.update({ where: { id: b.item.id }, data: { priceKurus: 1 } }),
      ),
    ).rejects.toThrow();
    const item = await ownerDb.menuItem.findUniqueOrThrow({ where: { id: b.item.id } });
    expect(item.priceKurus).toBe(b.item.priceKurus);
  });

  it("restaurantId verilmeden oluşturulan kayıt otomatik kendi restoranına yazılır", async () => {
    const created = await withTenant(scopeOf(a), (db) =>
      db.menu.create({ data: { name: "Yaz menüsü" } as never }),
    );
    expect(created.restaurantId).toBe(a.restaurant.id);
  });

  it("B adına kayıt oluşturulamaz", async () => {
    await expect(
      withTenant(scopeOf(a), (db) =>
        db.menu.create({ data: { name: "sızma", restaurantId: b.restaurant.id } }),
      ),
    ).rejects.toThrow(TenantScopeError);
    await expect(
      withTenant(scopeOf(a), (db) =>
        db.table.createMany({
          data: [{ name: "X", sortOrder: 0, branchId: b.branch.id, restaurantId: b.restaurant.id }],
        }),
      ),
    ).rejects.toThrow(TenantScopeError);
  });

  it("A'nın kaydı B'nin şubesine/menüsüne bağlanamaz (bileşik FK)", async () => {
    // restaurantId A olarak damgalanır, branchId B'ye ait → (branchId, restaurantId) çifti yok
    await expect(
      withTenant(scopeOf(a), (db) =>
        db.table.create({ data: { name: "X", sortOrder: 0, branchId: b.branch.id } as never }),
      ),
    ).rejects.toThrow();
    await expect(
      withTenant(scopeOf(a), (db) =>
        db.branch.update({ where: { id: a.branch.id }, data: { menuId: b.menu.id } }),
      ),
    ).rejects.toThrow();
  });

  it("restaurantId güncellenerek kayıt başka restorana taşınamaz", async () => {
    await expect(
      withTenant(scopeOf(a), (db) =>
        db.menu.update({ where: { id: a.menu.id }, data: { restaurantId: b.restaurant.id } }),
      ),
    ).rejects.toThrow(TenantScopeError);
  });

  it("restaurantId olmadan withTenant çalışmaz", async () => {
    await expect(withTenant({ restaurantId: "" }, async () => 1)).rejects.toThrow(
      TenantScopeError,
    );
  });
});
