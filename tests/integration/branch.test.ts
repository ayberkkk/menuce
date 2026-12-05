import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { TenantContext } from "@/server/auth/permissions";
import { ConflictError, NotFoundError, PermissionError } from "@/server/errors";
import {
  assignBranchMenu,
  createBranch,
  getBranch,
  getBranchAvailability,
  listBranches,
  makeBranchMenuOwn,
  setBranchActive,
  setItemAvailability,
  updateBranch,
} from "@/server/services/branch";
import { createMenu, createMenuItem, getMenuForEditor, updateMenuItem } from "@/server/services/menu";
import { ctxFor, ownerDb, setupTwoRestaurants, type RestaurantFixture } from "../helpers/fixtures";

let a: RestaurantFixture;
let b: RestaurantFixture;
let adminA: TenantContext;
let adminB: TenantContext;
let waiterA: TenantContext;
let cashierA: TenantContext;

beforeEach(async () => {
  ({ a, b } = await setupTwoRestaurants());
  [adminA, adminB, waiterA, cashierA] = await Promise.all([
    ctxFor(a.admin),
    ctxFor(b.admin),
    ctxFor(a.waiter),
    ctxFor(a.cashier),
  ]);
});

afterAll(() => ownerDb.$disconnect());

describe("şube oluşturma", () => {
  it("'mevcut menüyü kullan': aynı menü kaydını paylaşır, değişiklik hepsine yansır", async () => {
    const br = await createBranch(adminA, { name: "Moda", slug: "moda", menuMode: "shared", menuId: a.menu.id });
    const branch = await getBranch(adminA, br.id);
    expect(branch.menu.id).toBe(a.menu.id);
    expect(branch.menuSharedWith.map((x) => x.id).sort()).toEqual([a.branch.id, a.branch2.id].sort());

    await updateMenuItem(adminA, a.item.id, { priceKurus: 50000 });
    const avail = await getBranchAvailability(adminA, br.id);
    expect(avail.menu.categories[0].items[0].priceKurus).toBe(50000);
  });

  it("'bu şubeye özel menü': kopya oluşturur, kaynağa yapılan değişiklik yansımaz", async () => {
    const br = await createBranch(adminA, { name: "Moda", slug: "moda", menuMode: "copy", menuId: a.menu.id });
    const branch = await getBranch(adminA, br.id);
    expect(branch.menu.id).not.toBe(a.menu.id);
    expect(branch.menu.name).toBe(`${a.menu.name} (Moda)`);
    expect(branch.menuSharedWith).toEqual([]);

    await updateMenuItem(adminA, a.item.id, { priceKurus: 50000 });
    const avail = await getBranchAvailability(adminA, br.id);
    expect(avail.menu.categories[0].items[0].priceKurus).toBe(42000);
  });

  it("aynı kısa ad restoran içinde tekrar kullanılamaz, başka restoranda kullanılabilir", async () => {
    await expect(
      createBranch(adminA, { name: "Merkez 2", slug: "merkez", menuMode: "shared", menuId: a.menu.id }),
    ).rejects.toThrow(ConflictError);
    // B'de de "merkez" var; A'da "yeni" serbest
    await expect(
      createBranch(adminA, { name: "Yeni", slug: "yeni", menuMode: "shared", menuId: a.menu.id }),
    ).resolves.toBeTruthy();
    await expect(updateBranch(adminA, a.branch2.id, { name: "Sahil", slug: "merkez" })).rejects.toThrow(
      ConflictError,
    );
  });

  it("geçersiz kısa ad reddedilir", async () => {
    await expect(
      createBranch(adminA, { name: "X", slug: "Kadıköy Şube", menuMode: "shared", menuId: a.menu.id }),
    ).rejects.toThrow();
  });

  it("başka restoranın menüsüyle şube açılamaz", async () => {
    for (const menuMode of ["shared", "copy"] as const) {
      await expect(
        createBranch(adminA, { name: "X", slug: `x-${menuMode}`, menuMode, menuId: b.menu.id }),
      ).rejects.toThrow(NotFoundError);
    }
  });
});

describe("bu şubeye özel yap", () => {
  it("menüyü kopyalar, şubenin stok durumlarını taşır, diğer şube etkilenmez", async () => {
    // a.branch'te a.item tükendi (fixture). branch2'de gizli yapalım.
    await setItemAvailability(adminA, a.branch2.id, a.item.id, "HIDDEN");

    const { menuId } = await makeBranchMenuOwn(adminA, a.branch.id);
    expect(menuId).not.toBe(a.menu.id);

    const own = await getBranchAvailability(adminA, a.branch.id);
    expect(own.menu.id).toBe(menuId);
    expect(own.menu.categories[0].items[0]).toMatchObject({ name: a.item.name, availability: "SOLD_OUT" });
    expect(own.menu.categories[0].items[0].id).not.toBe(a.item.id);

    const other = await getBranchAvailability(adminA, a.branch2.id);
    expect(other.menu.id).toBe(a.menu.id);
    expect(other.menu.categories[0].items[0]).toMatchObject({ id: a.item.id, availability: "HIDDEN" });

    // özel menüde değişiklik diğer şubeye yansımaz
    await updateMenuItem(adminA, own.menu.categories[0].items[0].id, { priceKurus: 1 });
    expect((await getBranchAvailability(adminA, a.branch2.id)).menu.categories[0].items[0].priceKurus).toBe(42000);
  });

  it("menüsü zaten yalnızca bu şubede olan şube için reddedilir", async () => {
    await makeBranchMenuOwn(adminA, a.branch.id);
    await expect(makeBranchMenuOwn(adminA, a.branch.id)).rejects.toThrow(ConflictError);
  });

  it("şube başka menüye bağlanınca eski stok durumları temizlenir", async () => {
    const m = await createMenu(adminA, { name: "Kış", copyFromMenuId: a.menu.id });
    await assignBranchMenu(adminA, a.branch.id, m.id);
    const avail = await getBranchAvailability(adminA, a.branch.id);
    expect(avail.menu.id).toBe(m.id);
    expect(avail.menu.categories[0].items.every((i) => i.availability === null)).toBe(true);
    expect(await ownerDb.branchItemOverride.count({ where: { branchId: a.branch.id } })).toBe(0);
  });
});

describe("şube stok durumu", () => {
  it("garson ürünü tükendi yapıp geri alabilir; gizleyemez, gizliyi açamaz", async () => {
    await setItemAvailability(waiterA, a.branch.id, a.item.id, null);
    expect(await ownerDb.branchItemOverride.count({ where: { branchId: a.branch.id } })).toBe(0);
    await setItemAvailability(waiterA, a.branch.id, a.item.id, "SOLD_OUT");
    expect(
      await ownerDb.branchItemOverride.findUnique({
        where: { branchId_menuItemId: { branchId: a.branch.id, menuItemId: a.item.id } },
      }),
    ).toMatchObject({ availability: "SOLD_OUT", updatedById: a.waiter.id });

    await expect(setItemAvailability(waiterA, a.branch.id, a.item.id, "HIDDEN")).rejects.toThrow(PermissionError);
    await setItemAvailability(adminA, a.branch.id, a.item.id, "HIDDEN");
    await expect(setItemAvailability(waiterA, a.branch.id, a.item.id, null)).rejects.toThrow(PermissionError);
  });

  it("garson atanmadığı şubede, kasiyer hiçbir şubede durum değiştiremez", async () => {
    await expect(setItemAvailability(waiterA, a.branch2.id, a.item.id, "SOLD_OUT")).rejects.toThrow(PermissionError);
    await expect(setItemAvailability(cashierA, a.branch.id, a.item.id, "SOLD_OUT")).rejects.toThrow(PermissionError);
  });

  it("şubenin menüsünde olmayan ürünün durumu ayarlanamaz", async () => {
    const m = await createMenu(adminA, { name: "Diğer" });
    const own = await makeBranchMenuOwn(adminA, a.branch2.id);
    expect(own.menuId).toBeTruthy();
    // a.item artık branch2'nin menüsünde değil
    await expect(setItemAvailability(adminA, a.branch2.id, a.item.id, "SOLD_OUT")).rejects.toThrow(NotFoundError);
    expect(m.id).toBeTruthy();
    const cat = await ownerDb.category.create({
      data: { restaurantId: a.restaurant.id, menuId: m.id, name: "c", sortOrder: 0 },
    });
    const item = await createMenuItem(adminA, { categoryId: cat.id, name: "x", priceKurus: 1 });
    await expect(setItemAvailability(adminA, a.branch.id, item.id, "SOLD_OUT")).rejects.toThrow(NotFoundError);
  });
});

describe("şube aktif/pasif", () => {
  it("açık hesabı olan şube pasife alınamaz", async () => {
    await expect(setBranchActive(adminA, a.branch.id, false)).rejects.toThrow(ConflictError);
    await setBranchActive(adminA, a.branch2.id, false);
    expect((await ownerDb.branch.findUniqueOrThrow({ where: { id: a.branch2.id } })).isActive).toBe(false);
  });
});

describe("şube servisi: yetki ve izolasyon", () => {
  it("garson ve kasiyer şube yönetemez", async () => {
    for (const ctx of [waiterA, cashierA]) {
      await expect(listBranches(ctx)).rejects.toThrow(PermissionError);
      await expect(
        createBranch(ctx, { name: "X", slug: "x", menuMode: "shared", menuId: a.menu.id }),
      ).rejects.toThrow(PermissionError);
      await expect(makeBranchMenuOwn(ctx, a.branch.id)).rejects.toThrow(PermissionError);
    }
  });

  it("B yöneticisi A'nın şubelerine hiçbir işlem yapamaz", async () => {
    const calls: [string, () => Promise<unknown>][] = [
      ["getBranch", () => getBranch(adminB, a.branch.id)],
      ["updateBranch", () => updateBranch(adminB, a.branch.id, { name: "X", slug: "xx" })],
      ["setBranchActive", () => setBranchActive(adminB, a.branch2.id, false)],
      ["makeBranchMenuOwn", () => makeBranchMenuOwn(adminB, a.branch.id)],
      ["assignBranchMenu(A şube)", () => assignBranchMenu(adminB, a.branch.id, b.menu.id)],
      ["assignBranchMenu(A menü)", () => assignBranchMenu(adminB, b.branch.id, a.menu.id)],
      ["getBranchAvailability", () => getBranchAvailability(adminB, a.branch.id)],
      ["setItemAvailability", () => setItemAvailability(adminB, a.branch.id, a.item.id, null)],
      ["setItemAvailability(B şube, A ürün)", () => setItemAvailability(adminB, b.branch.id, a.item.id, "HIDDEN")],
    ];
    for (const [name, call] of calls) {
      await expect(call(), name).rejects.toThrow(NotFoundError);
    }
    const branches = await listBranches(adminB);
    expect(branches.every((x) => x.id !== a.branch.id && x.id !== a.branch2.id)).toBe(true);

    expect(await ownerDb.branch.findUniqueOrThrow({ where: { id: a.branch.id } })).toMatchObject({
      name: "Merkez",
      menuId: a.menu.id,
      isActive: true,
    });
    expect(await ownerDb.branchItemOverride.count({ where: { branchId: a.branch.id } })).toBe(1);
    expect((await getMenuForEditor(adminA, a.menu.id)).categories).toHaveLength(1);
  });
});
