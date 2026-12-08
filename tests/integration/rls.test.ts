import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { withTenant } from "@/server/db/tenant";
import { withSystem } from "@/server/db/system";
import { ownerDb, scopeOf, setupTwoRestaurants, type RestaurantFixture } from "../helpers/fixtures";

/**
 * Veritabanı katmanı izolasyonu (RLS): Prisma uzantısı atlansa bile (ham SQL,
 * uzantısız istemci) uygulama rolü başka restoranın satırını göremez/değiştiremez.
 */

let a: RestaurantFixture;
let b: RestaurantFixture;
// uygulama rolü (menuce_app), uzantısız
const appDb = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.APP_DATABASE_URL! }),
});

beforeAll(async () => {
  ({ a, b } = await setupTwoRestaurants());
});

afterAll(async () => {
  await appDb.$disconnect();
  await ownerDb.$disconnect();
});

const TENANT_TABLES = [
  "Restaurant",
  "User",
  "Membership",
  "Branch",
  "CustomerOrder",
  "MenuVisitStat",
  "AiUsageStat",
  "Menu",
  "Category",
  "MenuItem",
  "BranchItemOverride",
  "Table",
  "Check",
  "Order",
  "OrderItem",
  "Discount",
  "Payment",
  "AuditLog",
];

describe("RLS", () => {
  it("uygulama rolü süper kullanıcı değil ve RLS'i atlayamaz", async () => {
    const [role] = await appDb.$queryRaw<{ rolsuper: boolean; rolbypassrls: boolean }[]>`
      SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`;
    expect(role).toEqual({ rolsuper: false, rolbypassrls: false });
  });

  it("tüm kiracı tablolarında RLS açık ve zorunlu", async () => {
    const rows = await ownerDb.$queryRaw<
      { relname: string; relrowsecurity: boolean; relforcerowsecurity: boolean }[]
    >`SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class
      WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' AND relname <> '_prisma_migrations'`;
    const byName = Object.fromEntries(rows.map((r) => [r.relname, r]));
    for (const t of TENANT_TABLES) {
      expect(byName[t], t).toMatchObject({ relrowsecurity: true, relforcerowsecurity: true });
    }
    // Yeni bir tablo eklenip RLS unutulursa bu test yakalar
    expect(rows.map((r) => r.relname).sort()).toEqual([...TENANT_TABLES].sort());
  });

  it("restoran ayarlanmadan hiçbir satır görünmez (varsayılan kapalı)", async () => {
    for (const t of TENANT_TABLES) {
      const [{ n }] = await appDb.$queryRawUnsafe<{ n: bigint }[]>(
        `SELECT count(*) AS n FROM "${t}"`,
      );
      expect(Number(n), t).toBe(0);
    }
  });

  it("ham SQL ile bile yalnızca kendi restoranının satırları görünür", async () => {
    await withTenant(scopeOf(a), async (db) => {
      for (const t of TENANT_TABLES) {
        const col = t === "Restaurant" ? "id" : "restaurantId";
        const rows = await db.$queryRawUnsafe<{ rid: string }[]>(
          `SELECT "${col}" AS rid FROM "${t}"`,
        );
        expect(rows.length, t).toBeGreaterThan(0);
        expect(rows.every((r) => r.rid === a.restaurant.id), t).toBe(true);
      }
    });
  });

  it("ham SQL ile B'nin satırı güncellenemez / silinemez", async () => {
    await withTenant(scopeOf(a), async (db) => {
      const updated = await db.$executeRaw`
        UPDATE "MenuItem" SET "priceKurus" = 1 WHERE id = ${b.item.id}`;
      expect(updated).toBe(0);
      const deleted = await db.$executeRaw`DELETE FROM "Payment" WHERE id = ${b.payment.id}`;
      expect(deleted).toBe(0);
    });
    const item = await ownerDb.menuItem.findUniqueOrThrow({ where: { id: b.item.id } });
    expect(item.priceKurus).toBe(b.item.priceKurus);
    expect(await ownerDb.payment.findUnique({ where: { id: b.payment.id } })).not.toBeNull();
  });

  it("ham SQL ile B adına satır eklenemez (WITH CHECK)", async () => {
    await expect(
      withTenant(scopeOf(a), (db) =>
        db.$executeRaw`INSERT INTO "Menu" (id, "restaurantId", name, "updatedAt")
          VALUES ('rls-sizma', ${b.restaurant.id}, 'sızma', now())`,
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("ham SQL ile kendi satırı başka restorana taşınamaz", async () => {
    await expect(
      withTenant(scopeOf(a), (db) =>
        db.$executeRaw`UPDATE "Menu" SET "restaurantId" = ${b.restaurant.id} WHERE id = ${a.menu.id}`,
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("restoran ayarı transaction'a özeldir, bağlantı havuzuna sızmaz", async () => {
    await withTenant(scopeOf(a), async (db) => {
      await db.menu.findMany();
    });
    // aynı havuzdan gelen sonraki, ayarsız sorgu hiçbir şey görmemeli
    for (let i = 0; i < 5; i++) {
      const [{ n }] = await appDb.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM "Menu"`;
      expect(Number(n)).toBe(0);
    }
  });

  it("withSystem tüm restoranları görür (yalnızca platform/giriş için)", async () => {
    const restaurants = await withSystem((db) => db.restaurant.findMany());
    expect(restaurants.map((r) => r.id).sort()).toEqual(
      [a.restaurant.id, b.restaurant.id].sort(),
    );
  });
});
