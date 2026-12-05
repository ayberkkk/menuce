import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { loadAuthContext, verifyCredentials } from "@/server/auth/context";
import { homePathFor } from "@/server/auth/permissions";
import {
  ownerDb,
  setupTwoRestaurants,
  TEST_PASSWORD,
  type RestaurantFixture,
} from "../helpers/fixtures";

let a: RestaurantFixture;
let b: RestaurantFixture;
let superAdminId: string;

beforeAll(async () => {
  const s = await setupTwoRestaurants();
  a = s.a;
  b = s.b;
  superAdminId = s.superAdmin.id;
});

beforeEach(async () => {
  // her testten önce aktiflik durumlarını geri al
  await ownerDb.restaurant.updateMany({ data: { isActive: true } });
  await ownerDb.branch.updateMany({ data: { isActive: true } });
  await ownerDb.user.updateMany({ data: { isActive: true, sessionVersion: 0 } });
});

afterAll(async () => {
  await ownerDb.$disconnect();
});

describe("verifyCredentials", () => {
  it("doğru şifreyle giriş yapılır (e-posta büyük/küçük harf duyarsız)", async () => {
    const u = await verifyCredentials("  GARSON@a.test ", TEST_PASSWORD);
    expect(u?.id).toBe(a.waiter.id);
  });

  it("yanlış şifre / olmayan kullanıcı reddedilir", async () => {
    expect(await verifyCredentials("garson@a.test", "yanlis-sifre")).toBeNull();
    expect(await verifyCredentials("yok@a.test", TEST_PASSWORD)).toBeNull();
  });

  it("pasif kullanıcı giriş yapamaz", async () => {
    await ownerDb.user.update({ where: { id: a.waiter.id }, data: { isActive: false } });
    expect(await verifyCredentials("garson@a.test", TEST_PASSWORD)).toBeNull();
  });

  it("pasif restoranın personeli giriş yapamaz, diğer restoran etkilenmez", async () => {
    await ownerDb.restaurant.update({ where: { id: a.restaurant.id }, data: { isActive: false } });
    expect(await verifyCredentials("yonetici@a.test", TEST_PASSWORD)).toBeNull();
    expect(await verifyCredentials("yonetici@b.test", TEST_PASSWORD)).not.toBeNull();
  });

  it("süper yönetici giriş yapabilir", async () => {
    const u = await verifyCredentials("super@platform.test", TEST_PASSWORD);
    expect(u?.id).toBe(superAdminId);
  });
});

describe("loadAuthContext", () => {
  it("garsonun bağlamı yalnızca kendi restoranı ve şubesini içerir", async () => {
    const ctx = await loadAuthContext(a.waiter.id, 0);
    expect(ctx).toMatchObject({
      userId: a.waiter.id,
      restaurantId: a.restaurant.id,
      isSuperAdmin: false,
      memberships: [{ branchId: a.branch.id, role: "WAITER", canVoidAndDiscount: false }],
    });
    expect(homePathFor(ctx!)).toBe(`/sube/${a.branch.id}/garson`);
  });

  it("restoran yöneticisi /panel'e, süper yönetici /platform'a yönlenir", async () => {
    expect(homePathFor((await loadAuthContext(a.admin.id, 0))!)).toBe("/panel");
    const sup = await loadAuthContext(superAdminId, 0);
    expect(sup?.restaurantId).toBeNull();
    expect(homePathFor(sup!)).toBe("/platform");
  });

  it("sessionVersion değişince eski oturum geçersiz olur", async () => {
    await ownerDb.user.update({ where: { id: a.cashier.id }, data: { sessionVersion: 1 } });
    expect(await loadAuthContext(a.cashier.id, 0)).toBeNull();
    expect(await loadAuthContext(a.cashier.id, 1)).not.toBeNull();
  });

  it("pasife alınan kullanıcının açık oturumu hemen düşer", async () => {
    await ownerDb.user.update({ where: { id: b.waiter.id }, data: { isActive: false } });
    expect(await loadAuthContext(b.waiter.id, 0)).toBeNull();
  });

  it("restoran pasife alınınca personelin oturumu düşer", async () => {
    await ownerDb.restaurant.update({ where: { id: b.restaurant.id }, data: { isActive: false } });
    expect(await loadAuthContext(b.admin.id, 0)).toBeNull();
  });

  it("pasif şubedeki görev bağlamda yer almaz", async () => {
    await ownerDb.branch.update({ where: { id: a.branch.id }, data: { isActive: false } });
    const ctx = await loadAuthContext(a.waiter.id, 0);
    expect(ctx?.memberships).toEqual([]);
    expect(homePathFor(ctx!)).toBe("/sec");
  });
});
