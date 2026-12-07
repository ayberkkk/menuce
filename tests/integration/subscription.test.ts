import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthContext, TenantContext } from "@/server/auth/permissions";
import { addMonthsUTC } from "@/lib/subscription";
import { loadAuthContext } from "@/server/auth/context";
import { ConflictError, PermissionError } from "@/server/errors";
import { setBranchQrOrdering } from "@/server/services/branch";
import { recordMonthlyPayment } from "@/server/services/platform/restaurants";
import { signupRestaurant } from "@/server/services/public/signup";
import {
  resolvePublicTable,
  submitTableOrder,
} from "@/server/services/public/table-order";
import {
  ctxFor,
  ownerDb,
  setupTwoRestaurants,
  type RestaurantFixture,
} from "../helpers/fixtures";

let a: RestaurantFixture;
let b: RestaurantFixture;
let sup: AuthContext;
let adminA: TenantContext;
let adminB: TenantContext;

const DAY = 24 * 60 * 60 * 1000;
const expire = (restaurantId: string) =>
  ownerDb.restaurant.update({
    where: { id: restaurantId },
    data: { trialEndsAt: new Date(Date.now() - DAY), paidUntil: null },
  });

beforeEach(async () => {
  // Ücretlendirme varsayılan kapalı; buradaki testler açık olduğu durumu doğrular
  vi.stubEnv("MENUCE_BILLING", "on");
  const s = await setupTwoRestaurants();
  a = s.a;
  b = s.b;
  sup = (await loadAuthContext(s.superAdmin.id, 0))!;
  [adminA, adminB] = await Promise.all([ctxFor(a.admin), ctxFor(b.admin)]);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

afterAll(() => ownerDb.$disconnect());

describe("ücretlendirme kapalıyken (varsayılan)", () => {
  it("süresi dolmuş restoran kilitlenmez, masadan sipariş açık kalır", async () => {
    vi.stubEnv("MENUCE_BILLING", "");
    const table = await ownerDb.table.create({
      data: { restaurantId: a.restaurant.id, branchId: a.branch.id, name: "8", sortOrder: 1 },
    });
    await setBranchQrOrdering(adminA, a.branch.id, true);
    await expire(a.restaurant.id);

    expect((await ctxFor(a.admin)).accessUntil).toBeNull();
    expect((await resolvePublicTable("a-restoran", "merkez", table.qrToken))?.ordering).toBe(true);
  });
});

describe("abonelik (MENUCE_BILLING=on)", () => {
  it("kayıtta 7 günlük deneme başlar ve yetki bağlamına erişim bitişi yazılır", async () => {
    const before = Date.now();
    const res = await signupRestaurant({
      restaurantName: "Deneme Lokanta",
      name: "Ece",
      email: `ece-${randomUUID().slice(0, 8)}@ornek.test`,
      password: "kayit-sifre-123",
    });
    const r = await ownerDb.restaurant.findUniqueOrThrow({
      where: { id: res.restaurantId },
    });
    expect(r.paidUntil).toBeNull();
    expect(r.trialEndsAt.getTime() - before).toBeGreaterThan(7 * DAY - 60_000);
    expect(r.trialEndsAt.getTime() - before).toBeLessThan(7 * DAY + 60_000);

    const ctx = await loadAuthContext(res.userId, 0);
    expect(ctx?.accessUntil).toEqual(r.trialEndsAt);
    expect(sup.accessUntil).toBeNull();
  });

  it("süper yönetici ödemeyi onaylar: kalan sürenin üstüne 1 ay eklenir, denetim kaydı yazılır", async () => {
    const r0 = await ownerDb.restaurant.findUniqueOrThrow({
      where: { id: a.restaurant.id },
    });
    const { paidUntil } = await recordMonthlyPayment(sup, a.restaurant.id);
    expect(paidUntil).toEqual(addMonthsUTC(r0.trialEndsAt, 1));

    const log = await ownerDb.auditLog.findFirstOrThrow({
      where: { restaurantId: a.restaurant.id, action: "SUBSCRIPTION_PAYMENT" },
    });
    expect(log.actorId).toBe(sup.userId);
    expect(
      (
        await ownerDb.restaurant.findUniqueOrThrow({
          where: { id: b.restaurant.id },
        })
      ).paidUntil,
    ).toBeNull();
  });

  it("restoran yöneticileri (kendi ya da B restoranı) ödeme onaylayamaz", async () => {
    await expect(recordMonthlyPayment(adminA, a.restaurant.id)).rejects.toThrow(
      PermissionError,
    );
    await expect(recordMonthlyPayment(adminB, a.restaurant.id)).rejects.toThrow(
      PermissionError,
    );
    expect(
      (
        await ownerDb.restaurant.findUniqueOrThrow({
          where: { id: a.restaurant.id },
        })
      ).paidUntil,
    ).toBeNull();
  });

  it("süre bitince masadan sipariş kapanır; ödeme onaylanınca yeniden açılır", async () => {
    const table = await ownerDb.table.create({
      data: {
        restaurantId: a.restaurant.id,
        branchId: a.branch.id,
        name: "9",
        sortOrder: 1,
      },
    });
    const ayran = await ownerDb.menuItem.create({
      data: {
        restaurantId: a.restaurant.id,
        categoryId: a.category.id,
        name: "Ayran",
        priceKurus: 4500,
        sortOrder: 10,
      },
    });
    await setBranchQrOrdering(adminA, a.branch.id, true);
    await expire(a.restaurant.id);

    const resolved = await resolvePublicTable(
      "a-restoran",
      "merkez",
      table.qrToken,
    );
    expect(resolved?.ordering).toBe(false);
    const order = () =>
      submitTableOrder("a-restoran", "merkez", table.qrToken, {
        clientRequestId: randomUUID(),
        items: [{ menuItemId: ayran.id, quantity: 1 }],
      });
    await expect(order()).rejects.toThrow(ConflictError);

    // B restoranının aboneliği etkilenmez
    expect((await ctxFor(b.admin)).accessUntil?.getTime()).toBeGreaterThan(
      Date.now(),
    );

    await recordMonthlyPayment(sup, a.restaurant.id);
    expect(
      (await resolvePublicTable("a-restoran", "merkez", table.qrToken))
        ?.ordering,
    ).toBe(true);
    await expect(order()).resolves.toMatchObject({ status: "PENDING" });
  });
});
