import { describe, expect, it } from "vitest";
import {
  branchRolesFor,
  canVoidAndDiscount,
  hasBranchRole,
  homePathFor,
  isRestaurantAdmin,
  isTenantContext,
  type AuthContext,
  type MembershipInfo,
} from "@/server/auth/permissions";

const base = (memberships: MembershipInfo[], extra: Partial<AuthContext> = {}): AuthContext => ({
  userId: "u1",
  name: "Test",
  email: "t@t.test",
  isSuperAdmin: false,
  restaurantId: "r1",
  restaurantName: "R",
  memberships,
  ...extra,
});

const admin = base([{ branchId: null, role: "RESTAURANT_ADMIN", canVoidAndDiscount: false }]);
const waiter = base([{ branchId: "b1", role: "WAITER", canVoidAndDiscount: false }]);
const cashier = base([{ branchId: "b1", role: "CASHIER", canVoidAndDiscount: false }]);
const cashierWithVoid = base([{ branchId: "b1", role: "CASHIER", canVoidAndDiscount: true }]);
const waiterCashier = base([
  { branchId: "b2", role: "WAITER", canVoidAndDiscount: false },
  { branchId: "b2", role: "CASHIER", canVoidAndDiscount: false },
]);
const multiBranchWaiter = base([
  { branchId: "b1", role: "WAITER", canVoidAndDiscount: false },
  { branchId: "b2", role: "WAITER", canVoidAndDiscount: false },
]);
const superAdmin = base([], { isSuperAdmin: true, restaurantId: null, restaurantName: null });

describe("yetki fonksiyonları", () => {
  it("süper yönetici kiracı bağlamı değildir, şube rolü yoktur", () => {
    expect(isTenantContext(superAdmin)).toBe(false);
    expect(isRestaurantAdmin(superAdmin)).toBe(false);
    expect(branchRolesFor(superAdmin, "b1")).toEqual([]);
    expect(canVoidAndDiscount(superAdmin, "b1")).toBe(false);
  });

  it("restoran yöneticisi her şubede garson, kasa ve mutfak yetkisine sahiptir", () => {
    expect(branchRolesFor(admin, "b1").sort()).toEqual(["CASHIER", "KITCHEN", "WAITER"]);
    expect(branchRolesFor(admin, "herhangi").sort()).toEqual(["CASHIER", "KITCHEN", "WAITER"]);
    expect(canVoidAndDiscount(admin, "b1")).toBe(true);
  });

  it("garson yalnızca atandığı şubede garsondur", () => {
    expect(hasBranchRole(waiter, "b1", ["WAITER"])).toBe(true);
    expect(hasBranchRole(waiter, "b1", ["CASHIER"])).toBe(false);
    expect(hasBranchRole(waiter, "b2", ["WAITER"])).toBe(false);
  });

  it("kasa iptal/indirimi yalnızca yetki işaretliyse yapabilir", () => {
    expect(canVoidAndDiscount(cashier, "b1")).toBe(false);
    expect(canVoidAndDiscount(cashierWithVoid, "b1")).toBe(true);
    expect(canVoidAndDiscount(cashierWithVoid, "b2")).toBe(false);
    expect(canVoidAndDiscount(waiter, "b1")).toBe(false);
  });

  it("bir kullanıcı aynı şubede hem garson hem kasa olabilir", () => {
    expect(branchRolesFor(waiterCashier, "b2").sort()).toEqual(["CASHIER", "WAITER"]);
  });

  it("giriş sonrası yönlendirme", () => {
    expect(homePathFor(superAdmin)).toBe("/platform");
    expect(homePathFor(admin)).toBe("/panel");
    expect(homePathFor(waiter)).toBe("/sube/b1/garson");
    expect(homePathFor(cashier)).toBe("/sube/b1/kasa");
    expect(homePathFor(waiterCashier)).toBe("/sec");
    expect(homePathFor(multiBranchWaiter)).toBe("/sec");
  });
});
