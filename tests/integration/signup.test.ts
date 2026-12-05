import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { ZodError } from "zod";
import { verifyCredentials } from "@/server/auth/context";
import { ConflictError, NotFoundError } from "@/server/errors";
import { getBranch, listBranches } from "@/server/services/branch";
import { listMenus } from "@/server/services/menu";
import { signupRestaurant } from "@/server/services/public/signup";
import { getReport, listAuditLog } from "@/server/services/reports";
import { istanbulIsoDate } from "@/lib/time";
import { ctxFor, ownerDb, setupTwoRestaurants, type RestaurantFixture } from "../helpers/fixtures";

let a: RestaurantFixture;
const PASSWORD = "kayit-sifre-123";

beforeEach(async () => {
  ({ a } = await setupTwoRestaurants());
});
afterAll(() => ownerDb.$disconnect());

const input = (over: Partial<Record<string, string>> = {}) => ({
  restaurantName: "Çınaraltı Köfte",
  name: "Deniz Yılmaz",
  email: `deniz-${Math.random().toString(36).slice(2, 8)}@ornek.test`,
  password: PASSWORD,
  ...over,
});

describe("kayıt", () => {
  it("restoran, boş Ana Menü, yönetici üyeliği ve denetim kaydı oluşturur; şifreyle giriş yapılır", async () => {
    const res = await signupRestaurant(input({ email: "  Deniz@Ornek.TEST " }));
    expect(res.slug).toMatch(/^cinaralti-kofte(-\d+)?$/);
    expect(res.email).toBe("deniz@ornek.test");

    const restaurant = await ownerDb.restaurant.findUniqueOrThrow({ where: { id: res.restaurantId } });
    expect(restaurant).toMatchObject({ name: "Çınaraltı Köfte", isActive: true });
    const memberships = await ownerDb.membership.findMany({ where: { userId: res.userId } });
    expect(memberships.map((m) => [m.role, m.restaurantId, m.branchId])).toEqual([["RESTAURANT_ADMIN", res.restaurantId, null]]);
    const user = await ownerDb.user.findUniqueOrThrow({ where: { id: res.userId } });
    expect(user.isSuperAdmin).toBe(false);
    expect(user.passwordHash).not.toContain(PASSWORD);

    const ctx = await ctxFor({ id: res.userId });
    expect((await listMenus(ctx)).map((m) => m.name)).toEqual(["Ana Menü"]);
    const log = await listAuditLog(ctx, { from: istanbulIsoDate(), to: istanbulIsoDate() });
    expect(log.rows).toHaveLength(1);
    expect(log.rows[0]).toMatchObject({ action: "RESTAURANT_CREATE", actorName: "Deniz Yılmaz" });

    expect(await verifyCredentials("deniz@ornek.test", PASSWORD)).not.toBeNull();
  });

  it("aynı adla ikinci kayıt farklı kısa ad alır", async () => {
    const first = await signupRestaurant(input({ restaurantName: "Aynı Ad Lokantası" }));
    const second = await signupRestaurant(input({ restaurantName: "Aynı Ad Lokantası" }));
    expect(second.slug).not.toBe(first.slug);
    expect(second.slug).toBe(`${first.slug}-2`);
  });

  it("türetilemeyen addan geçerli bir kısa ad üretir", async () => {
    const res = await signupRestaurant(input({ restaurantName: "&&" }));
    expect(res.slug).toMatch(/^restoran(-\d+)?$/);
  });

  it("kullanılan e-posta ile kayıt reddedilir ve yarım restoran kalmaz", async () => {
    const before = await ownerDb.restaurant.count();
    await expect(signupRestaurant(input({ email: a.admin.email }))).rejects.toBeInstanceOf(ConflictError);
    expect(await ownerDb.restaurant.count()).toBe(before);
  });

  it("geçersiz girdi: kısa şifre, bozuk e-posta, boş ad", async () => {
    await expect(signupRestaurant(input({ password: "kisa" }))).rejects.toBeInstanceOf(ZodError);
    await expect(signupRestaurant(input({ email: "eposta-degil" }))).rejects.toBeInstanceOf(ZodError);
    await expect(signupRestaurant(input({ restaurantName: "  " }))).rejects.toBeInstanceOf(ZodError);
    await expect(signupRestaurant(input({ name: "" }))).rejects.toBeInstanceOf(ZodError);
  });
});

describe("izolasyon: kayıtla açılan restoran başka restoranın verisini göremez", () => {
  it("A'nın şubesi, menüsü, raporu ve denetim kaydı görünmez", async () => {
    const res = await signupRestaurant(input());
    const ctx = await ctxFor({ id: res.userId });
    expect(await listBranches(ctx)).toEqual([]);
    await expect(getBranch(ctx, a.branch.id)).rejects.toBeInstanceOf(NotFoundError);
    expect((await listMenus(ctx)).every((m) => m.name === "Ana Menü")).toBe(true);
    expect((await listMenus(ctx)).length).toBe(1);
    const today = istanbulIsoDate();
    const r = await getReport(ctx, { from: today, to: today });
    expect(r.summary.closedChecks).toBe(0);
    await expect(getReport(ctx, { from: today, to: today, branchId: a.branch.id })).rejects.toBeInstanceOf(NotFoundError);
    const log = await listAuditLog(ctx, { from: today, to: today });
    expect(log.rows.every((row) => row.action === "RESTAURANT_CREATE")).toBe(true);
  });
});
