import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { TenantContext } from "@/server/auth/permissions";
import { loadAuthContext, verifyCredentials } from "@/server/auth/context";
import { ConflictError, NotFoundError, PermissionError, ValidationError } from "@/server/errors";
import {
  createStaff,
  getStaff,
  listStaff,
  resetStaffPassword,
  setStaffActive,
  updateStaff,
} from "@/server/services/staff";
import {
  createTable,
  createTablesBulk,
  deleteTable,
  listTables,
  reorderTables,
  updateTable,
} from "@/server/services/tables";
import { ctxFor, ownerDb, setupTwoRestaurants, TEST_PASSWORD, type RestaurantFixture } from "../helpers/fixtures";

let a: RestaurantFixture;
let b: RestaurantFixture;
let adminA: TenantContext;
let adminB: TenantContext;
let waiterA: TenantContext;

beforeEach(async () => {
  ({ a, b } = await setupTwoRestaurants());
  [adminA, adminB, waiterA] = await Promise.all([ctxFor(a.admin), ctxFor(b.admin), ctxFor(a.waiter)]);
});

afterAll(() => ownerDb.$disconnect());

const NEW_PASSWORD = "Yeni.Sifre.456";

describe("personel", () => {
  it("garson+kasa personeli oluşturur, giriş yapabilir ve doğru yetkileri alır", async () => {
    const u = await createStaff(adminA, {
      name: "Elif",
      email: "  Elif@A.test ",
      password: NEW_PASSWORD,
      assignments: [
        { branchId: a.branch.id, waiter: true, cashier: true, canVoidAndDiscount: true },
        { branchId: a.branch2.id, waiter: true, cashier: false },
      ],
    });
    expect((await verifyCredentials("elif@a.test", NEW_PASSWORD))?.id).toBe(u.id);
    const ctx = await loadAuthContext(u.id, 0);
    expect(ctx?.restaurantId).toBe(a.restaurant.id);
    expect(ctx?.memberships).toHaveLength(3);
    expect(ctx?.memberships).toContainEqual({ branchId: a.branch.id, role: "CASHIER", canVoidAndDiscount: true });

    const staff = await getStaff(adminA, u.id);
    expect(staff.assignments).toContainEqual({
      branchId: a.branch.id,
      waiter: true,
      cashier: true,
      kitchen: false,
      canVoidAndDiscount: true,
    });
    expect(await ownerDb.auditLog.count({ where: { action: "STAFF_CREATE", entityId: u.id } })).toBe(1);
  });

  it("görevsiz personel, kısa şifre ve kullanılan e-posta reddedilir", async () => {
    await expect(
      createStaff(adminA, { name: "X", email: "x@a.test", password: NEW_PASSWORD, assignments: [] }),
    ).rejects.toThrow();
    await expect(
      createStaff(adminA, { name: "X", email: "x@a.test", password: "kisa", isAdmin: true }),
    ).rejects.toThrow();
    // B restoranındaki bir e-posta da kullanılamaz (e-posta platformda benzersiz)
    await expect(
      createStaff(adminA, { name: "X", email: "garson@b.test", password: NEW_PASSWORD, isAdmin: true }),
    ).rejects.toThrow(ConflictError);
  });

  it("görevleri günceller; yönetici kendi yönetici yetkisini kaldıramaz", async () => {
    await updateStaff(adminA, a.waiter.id, {
      name: "Garson Yeni",
      email: "garson@a.test",
      assignments: [{ branchId: a.branch2.id, waiter: false, cashier: true }],
    });
    const ctx = await loadAuthContext(a.waiter.id, 0);
    expect(ctx?.memberships).toEqual([{ branchId: a.branch2.id, role: "CASHIER", canVoidAndDiscount: false }]);

    await expect(
      updateStaff(adminA, a.admin.id, {
        name: "Ben",
        email: "yonetici@a.test",
        assignments: [{ branchId: a.branch.id, waiter: true, cashier: false }],
      }),
    ).rejects.toThrow(ValidationError);
  });

  it("pasife alınan personelin oturumu düşer ve giriş yapamaz; kendini pasife alamaz", async () => {
    await setStaffActive(adminA, a.waiter.id, false);
    expect(await loadAuthContext(a.waiter.id, 0)).toBeNull();
    expect(await verifyCredentials("garson@a.test", TEST_PASSWORD)).toBeNull();
    await expect(setStaffActive(adminA, a.admin.id, false)).rejects.toThrow(ValidationError);

    await setStaffActive(adminA, a.waiter.id, true);
    expect(await verifyCredentials("garson@a.test", TEST_PASSWORD)).not.toBeNull();
  });

  it("şifre sıfırlama eski oturumu düşürür", async () => {
    await resetStaffPassword(adminA, a.cashier.id, NEW_PASSWORD);
    expect(await loadAuthContext(a.cashier.id, 0)).toBeNull();
    expect(await verifyCredentials("kasa@a.test", NEW_PASSWORD)).not.toBeNull();
    expect(await verifyCredentials("kasa@a.test", TEST_PASSWORD)).toBeNull();
  });

  it("B yöneticisi A'nın personeline işlem yapamaz, A'nın şubesine personel atayamaz", async () => {
    const calls: [string, () => Promise<unknown>][] = [
      ["getStaff", () => getStaff(adminB, a.waiter.id)],
      [
        "updateStaff",
        () => updateStaff(adminB, a.waiter.id, { name: "X", email: "garson@a.test", isAdmin: true }),
      ],
      ["setStaffActive", () => setStaffActive(adminB, a.waiter.id, false)],
      ["resetStaffPassword", () => resetStaffPassword(adminB, a.waiter.id, NEW_PASSWORD)],
      [
        "createStaff(A şube)",
        () =>
          createStaff(adminB, {
            name: "X",
            email: "sizma@b.test",
            password: NEW_PASSWORD,
            assignments: [{ branchId: a.branch.id, waiter: true, cashier: false }],
          }),
      ],
    ];
    for (const [name, call] of calls) {
      await expect(call(), name).rejects.toThrow(NotFoundError);
    }
    expect((await listStaff(adminB)).every((u) => u.email.endsWith("@b.test"))).toBe(true);
    expect(await verifyCredentials("garson@a.test", TEST_PASSWORD)).not.toBeNull();
    expect(await ownerDb.user.count({ where: { email: "sizma@b.test" } })).toBe(0);
  });

  it("garson personel yönetemez", async () => {
    await expect(listStaff(waiterA)).rejects.toThrow(PermissionError);
    await expect(resetStaffPassword(waiterA, a.cashier.id, NEW_PASSWORD)).rejects.toThrow(PermissionError);
  });
});

describe("masalar", () => {
  it("tek tek ve aralıkla ekler; var olan adları atlar", async () => {
    await createTable(adminA, { branchId: a.branch.id, name: "B1", section: "Bahçe" });
    const res = await createTablesBulk(adminA, { branchId: a.branch.id, from: 1, to: 5, section: "Salon" });
    expect(res).toEqual({ created: 4, skipped: 1 }); // "1" fixture'da var
    const tables = await listTables(adminA, a.branch.id);
    expect(tables.map((t) => t.name)).toEqual(["1", "B1", "2", "3", "4", "5"]);
    expect(tables[0]._count.checks).toBe(1);

    await expect(createTable(adminA, { branchId: a.branch.id, name: "B1" })).rejects.toThrow(ConflictError);
    // aynı ad başka şubede serbest
    await expect(createTable(adminA, { branchId: a.branch2.id, name: "B1" })).resolves.toBeTruthy();
  });

  it("açık hesabı olan masa pasife alınamaz/silinemez; geçmişi olan masa silinmez pasife alınır", async () => {
    await expect(updateTable(adminA, a.table.id, { isActive: false })).rejects.toThrow(ConflictError);
    await expect(deleteTable(adminA, a.table.id)).rejects.toThrow(ConflictError);

    await ownerDb.check.update({ where: { id: a.check.id }, data: { status: "CLOSED", closedAt: new Date() } });
    expect(await deleteTable(adminA, a.table.id)).toBe("deactivated");

    const t = await createTable(adminA, { branchId: a.branch.id, name: "Yeni" });
    expect(await deleteTable(adminA, t.id)).toBe("deleted");
  });

  it("yeniden sıralar", async () => {
    const t2 = await createTable(adminA, { branchId: a.branch.id, name: "2" });
    await reorderTables(adminA, { parentId: a.branch.id, orderedIds: [t2.id, a.table.id] });
    expect((await listTables(adminA, a.branch.id)).map((t) => t.id)).toEqual([t2.id, a.table.id]);
  });

  it("B yöneticisi A'nın masalarına işlem yapamaz", async () => {
    expect(await listTables(adminB, a.branch.id)).toEqual([]);
    await expect(createTable(adminB, { branchId: a.branch.id, name: "X" })).rejects.toThrow(NotFoundError);
    await expect(createTablesBulk(adminB, { branchId: a.branch.id, from: 1, to: 3 })).rejects.toThrow(NotFoundError);
    await expect(updateTable(adminB, a.table.id, { name: "X" })).rejects.toThrow(NotFoundError);
    await expect(deleteTable(adminB, a.table.id)).rejects.toThrow(NotFoundError);
    await expect(reorderTables(adminB, { parentId: a.branch.id, orderedIds: [a.table.id] })).rejects.toThrow(
      ConflictError,
    );
    expect(await ownerDb.table.findUniqueOrThrow({ where: { id: a.table.id } })).toMatchObject({
      name: "1",
      isActive: true,
    });
    expect(await ownerDb.table.count({ where: { branchId: a.branch.id } })).toBe(1);
  });
});
