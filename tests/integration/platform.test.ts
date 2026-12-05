import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, TenantContext } from "@/server/auth/permissions";
import { loadAuthContext, verifyCredentials } from "@/server/auth/context";
import { ConflictError, NotFoundError, PermissionError } from "@/server/errors";
import {
  addRestaurantAdmin,
  createRestaurant,
  getRestaurant,
  listRestaurants,
  platformSummary,
  resetRestaurantAdminPassword,
  setRestaurantActive,
} from "@/server/services/platform/restaurants";
import { getRestaurantSettings, updateRestaurantSettings } from "@/server/services/restaurant";
import { listMenus } from "@/server/services/menu";
import { ctxFor, ownerDb, setupTwoRestaurants, TEST_PASSWORD, type RestaurantFixture } from "../helpers/fixtures";

let a: RestaurantFixture;
let b: RestaurantFixture;
let sup: AuthContext;
let adminA: TenantContext;
let adminB: TenantContext;

const PASSWORD = "Yeni.Sifre.456";

beforeEach(async () => {
  const s = await setupTwoRestaurants();
  a = s.a;
  b = s.b;
  sup = (await loadAuthContext(s.superAdmin.id, 0))!;
  [adminA, adminB] = await Promise.all([ctxFor(a.admin), ctxFor(b.admin)]);
});

afterAll(() => ownerDb.$disconnect());

describe("süper yönetici", () => {
  it("restoran + ilk yönetici + boş menü oluşturur; yönetici giriş yapıp yalnızca kendi restoranını görür", async () => {
    const r = await createRestaurant(sup, {
      name: "Yeni Lokanta",
      slug: "yeni-lokanta",
      adminName: "Can",
      adminEmail: "can@yeni.test",
      adminPassword: PASSWORD,
    });
    const user = await verifyCredentials("can@yeni.test", PASSWORD);
    expect(user).not.toBeNull();
    const ctx = (await loadAuthContext(user!.id, 0)) as TenantContext;
    expect(ctx.restaurantId).toBe(r.id);
    const menus = await listMenus(ctx);
    expect(menus.map((m) => m.name)).toEqual(["Ana Menü"]);
    expect(await ownerDb.auditLog.count({ where: { action: "RESTAURANT_CREATE", restaurantId: r.id } })).toBe(1);
  });

  it("kısa ad veya e-posta çakışmasında hiçbir şey oluşturmaz", async () => {
    await expect(
      createRestaurant(sup, {
        name: "X",
        slug: "a-restoran",
        adminName: "X",
        adminEmail: "x@x.test",
        adminPassword: PASSWORD,
      }),
    ).rejects.toThrow(ConflictError);
    await expect(
      createRestaurant(sup, {
        name: "X",
        slug: "x-lokanta",
        adminName: "X",
        adminEmail: "garson@a.test",
        adminPassword: PASSWORD,
      }),
    ).rejects.toThrow(ConflictError);
    expect(await ownerDb.restaurant.count()).toBe(2);
  });

  it("restoranı pasife alınca personeli giriş yapamaz; özet ve liste sayıları doğru", async () => {
    await setRestaurantActive(sup, a.restaurant.id, false);
    expect(await verifyCredentials("yonetici@a.test", TEST_PASSWORD)).toBeNull();
    expect(await verifyCredentials("yonetici@b.test", TEST_PASSWORD)).not.toBeNull();

    const summary = await platformSummary(sup);
    expect(summary).toMatchObject({ activeRestaurants: 1, totalRestaurants: 2, branches: 4, ordersTotal: 2 });
    const list = await listRestaurants(sup);
    expect(list).toHaveLength(2);
    const detail = await getRestaurant(sup, a.restaurant.id);
    expect(detail).toMatchObject({ isActive: false, orderCount: 1 });
    expect(detail.users.map((u) => u.email)).toEqual(["yonetici@a.test"]);
  });

  it("restorana ek yönetici ekler ve yönetici şifresi sıfırlar; garsonun şifresini sıfırlayamaz", async () => {
    const u = await addRestaurantAdmin(sup, a.restaurant.id, { name: "İkinci", email: "iki@a.test", password: PASSWORD });
    expect(((await loadAuthContext(u.id, 0)) as TenantContext).restaurantId).toBe(a.restaurant.id);

    await resetRestaurantAdminPassword(sup, a.restaurant.id, a.admin.id, PASSWORD);
    expect(await verifyCredentials("yonetici@a.test", PASSWORD)).not.toBeNull();
    await expect(resetRestaurantAdminPassword(sup, a.restaurant.id, a.waiter.id, PASSWORD)).rejects.toThrow(
      NotFoundError,
    );
    // B'nin yöneticisi A restoranı üzerinden sıfırlanamaz
    await expect(resetRestaurantAdminPassword(sup, a.restaurant.id, b.admin.id, PASSWORD)).rejects.toThrow(
      NotFoundError,
    );
  });

  it("restoran yöneticisi platform işlemi yapamaz", async () => {
    await expect(platformSummary(adminA)).rejects.toThrow(PermissionError);
    await expect(listRestaurants(adminA)).rejects.toThrow(PermissionError);
    await expect(setRestaurantActive(adminA, b.restaurant.id, false)).rejects.toThrow(PermissionError);
    await expect(
      addRestaurantAdmin(adminA, b.restaurant.id, { name: "X", email: "x@x.test", password: PASSWORD }),
    ).rejects.toThrow(PermissionError);
  });
});

describe("restoran ayarları", () => {
  it("yönetici yalnızca kendi restoranının ayarlarını değiştirir", async () => {
    await updateRestaurantSettings(adminA, { name: "A Yeni", primaryColor: "#112233", accentColor: "#445566" });
    expect(await getRestaurantSettings(adminA)).toMatchObject({ name: "A Yeni", primaryColor: "#112233" });
    expect(await getRestaurantSettings(adminB)).toMatchObject({ name: "B Restoran" });
    await expect(
      updateRestaurantSettings(adminA, { name: "X", primaryColor: "kırmızı", accentColor: "#000000" }),
    ).rejects.toThrow();
  });
});
