import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { TenantContext } from "@/server/auth/permissions";
import { NotFoundError, PermissionError, ConflictError, ValidationError } from "@/server/errors";
import {
  copyMenu,
  createCategory,
  createMenu,
  createMenuItem,
  deleteCategory,
  deleteMenu,
  deleteMenuItem,
  getMenuForEditor,
  listMenus,
  moveMenuItem,
  renameMenu,
  reorderCategories,
  reorderMenuItems,
  setMenuItemImage,
  updateCategory,
  updateMenuItem,
} from "@/server/services/menu";
import { withTenant } from "@/server/db/tenant";
import { ctxFor, ownerDb, setupTwoRestaurants, type RestaurantFixture } from "../helpers/fixtures";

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

describe("menü düzenleme", () => {
  it("kategori ve ürün ekler, sıra numarası sona eklenir", async () => {
    const cat = await createCategory(adminA, { menuId: a.menu.id, name: "Tatlılar" });
    const i1 = await createMenuItem(adminA, {
      categoryId: cat.id,
      name: "Künefe",
      priceKurus: 22000,
      allergens: ["süt", "süt"],
      tags: ["şefin önerisi"],
    });
    const i2 = await createMenuItem(adminA, { categoryId: cat.id, name: "Sütlaç", priceKurus: 13000 });

    const menu = await getMenuForEditor(adminA, a.menu.id);
    const tatlilar = menu.categories.find((c) => c.id === cat.id)!;
    expect(tatlilar.sortOrder).toBe(1);
    expect(tatlilar.items.map((i) => i.id)).toEqual([i1.id, i2.id]);
    expect(tatlilar.items[0]).toMatchObject({ allergens: ["süt"], tags: ["şefin önerisi"], description: null });
  });

  it("geçersiz girdiyi reddeder (negatif fiyat, kuruşlu olmayan değer, bilinmeyen alerjen)", async () => {
    const base = { categoryId: a.category.id, name: "X" };
    await expect(createMenuItem(adminA, { ...base, priceKurus: -1 })).rejects.toThrow();
    await expect(createMenuItem(adminA, { ...base, priceKurus: 10.5 })).rejects.toThrow();
    await expect(
      createMenuItem(adminA, { ...base, priceKurus: 100, allergens: ["uydurma" as never] }),
    ).rejects.toThrow();
  });

  it("fiyat değişikliği denetim kaydına yazılır, diğer değişiklikler yazılmaz", async () => {
    await updateMenuItem(adminA, a.item.id, { name: "Yeni ad" });
    await updateMenuItem(adminA, a.item.id, { priceKurus: 45000 });
    const logs = await ownerDb.auditLog.findMany({ where: { action: "PRICE_CHANGE", entityId: a.item.id } });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      actorId: a.admin.id,
      restaurantId: a.restaurant.id,
      before: expect.objectContaining({ priceKurus: 42000 }),
      after: { priceKurus: 45000 },
    });
  });

  it("açık adisyondaki fiyat, menü fiyatı değişince değişmez", async () => {
    await updateMenuItem(adminA, a.item.id, { priceKurus: 99900 });
    const oi = await ownerDb.orderItem.findUniqueOrThrow({ where: { id: a.orderItem.id } });
    expect(oi.unitPriceKurus).toBe(42000);
  });

  it("kategorileri ve ürünleri yeniden sıralar; eksik/fazla id reddedilir", async () => {
    const c2 = await createCategory(adminA, { menuId: a.menu.id, name: "İçecekler" });
    await reorderCategories(adminA, { parentId: a.menu.id, orderedIds: [c2.id, a.category.id] });
    const menu = await getMenuForEditor(adminA, a.menu.id);
    expect(menu.categories.map((c) => c.id)).toEqual([c2.id, a.category.id]);

    await expect(reorderCategories(adminA, { parentId: a.menu.id, orderedIds: [c2.id] })).rejects.toThrow(
      ValidationError,
    );
    await expect(
      reorderCategories(adminA, { parentId: a.menu.id, orderedIds: [c2.id, a.category.id, b.category.id] }),
    ).rejects.toThrow(ValidationError);

    const i2 = await createMenuItem(adminA, { categoryId: a.category.id, name: "Urfa", priceKurus: 100 });
    await reorderMenuItems(adminA, { parentId: a.category.id, orderedIds: [i2.id, a.item.id] });
    const after = await getMenuForEditor(adminA, a.menu.id);
    expect(after.categories.find((c) => c.id === a.category.id)!.items.map((i) => i.id)).toEqual([i2.id, a.item.id]);
  });

  it("ürün yalnızca aynı menüdeki kategoriye taşınabilir", async () => {
    const c2 = await createCategory(adminA, { menuId: a.menu.id, name: "Diğer" });
    await moveMenuItem(adminA, a.item.id, c2.id);
    expect((await ownerDb.menuItem.findUniqueOrThrow({ where: { id: a.item.id } })).categoryId).toBe(c2.id);

    const other = await createMenu(adminA, { name: "İkinci menü" });
    const otherCat = await createCategory(adminA, { menuId: other.id, name: "X" });
    await expect(moveMenuItem(adminA, a.item.id, otherCat.id)).rejects.toThrow(ValidationError);
  });

  it("kategori gizlenir, yeniden adlandırılır ve silinince ürünleri de silinir", async () => {
    await updateCategory(adminA, a.category.id, { name: "Izgaralar", isVisible: false });
    expect(await ownerDb.category.findUniqueOrThrow({ where: { id: a.category.id } })).toMatchObject({
      name: "Izgaralar",
      isVisible: false,
    });
    await deleteCategory(adminA, a.category.id);
    expect(await ownerDb.menuItem.findUnique({ where: { id: a.item.id } })).toBeNull();
  });

  it("ürün silinince geçmiş sipariş kalemi (ad/fiyat kopyası) korunur", async () => {
    await deleteMenuItem(adminA, a.item.id);
    const oi = await ownerDb.orderItem.findUniqueOrThrow({ where: { id: a.orderItem.id } });
    expect(oi).toMatchObject({ nameSnapshot: "a Adana", unitPriceKurus: 42000 });
  });
});

describe("ürün: hızlı aktif/pasif ve saatli fırsat", () => {
  it("yalnızca isVisible gönderen güncelleme etiket ve alerjenleri silmez", async () => {
    await updateMenuItem(adminA, a.item.id, { tags: ["acılı"], allergens: ["süt"] });
    await updateMenuItem(adminA, a.item.id, { isVisible: false });
    const item = await ownerDb.menuItem.findUniqueOrThrow({ where: { id: a.item.id } });
    expect(item).toMatchObject({ isVisible: false, tags: ["acılı"], allergens: ["süt"] });
  });

  it("fırsat fiyatı normal fiyattan düşük olmalı (kayıttaki fiyatla da karşılaştırılır)", async () => {
    const price = (await ownerDb.menuItem.findUniqueOrThrow({ where: { id: a.item.id } })).priceKurus;
    await expect(updateMenuItem(adminA, a.item.id, { campaignPriceKurus: price })).rejects.toThrow(ValidationError);
    await expect(
      updateMenuItem(adminA, a.item.id, { campaignStart: 17 * 60, campaignEnd: null }),
    ).rejects.toThrow();
    await updateMenuItem(adminA, a.item.id, { campaignPriceKurus: price - 100, campaignStart: 1020, campaignEnd: 1140, campaignDays: [5, 1, 5] });
    const item = await ownerDb.menuItem.findUniqueOrThrow({ where: { id: a.item.id } });
    expect(item).toMatchObject({ campaignPriceKurus: price - 100, campaignDays: [1, 5] });
    // Fiyat fırsat fiyatının altına indirilemez
    await expect(updateMenuItem(adminA, a.item.id, { priceKurus: price - 200 })).rejects.toThrow(ValidationError);
  });

  it("menü kopyası çeviri ve fırsat alanlarını da taşır", async () => {
    await ownerDb.menuItem.update({
      where: { id: a.item.id },
      data: { translations: { en: { name: "Adana kebab" } }, campaignLabel: "Öğle", campaignStart: 720, campaignEnd: 900 },
    });
    const copy = await createMenu(adminA, { name: "Kopya", copyFromMenuId: a.menu.id });
    const copied = await ownerDb.menuItem.findFirstOrThrow({ where: { category: { menuId: copy.id }, name: a.item.name } });
    expect(copied).toMatchObject({ translations: { en: { name: "Adana kebab" } }, campaignLabel: "Öğle", campaignStart: 720, campaignEnd: 900 });
  });
});

describe("menü kopyalama ve silme", () => {
  it("kopya bağımsızdır: kopyada yapılan değişiklik kaynağa yansımaz", async () => {
    const copy = await createMenu(adminA, { name: "Kopya", copyFromMenuId: a.menu.id });
    const copied = await getMenuForEditor(adminA, copy.id);
    expect(copied.categories).toHaveLength(1);
    const copiedItem = copied.categories[0].items[0];
    expect(copiedItem).toMatchObject({ name: a.item.name, priceKurus: a.item.priceKurus });
    expect(copiedItem.id).not.toBe(a.item.id);

    await updateMenuItem(adminA, copiedItem.id, { priceKurus: 1 });
    expect((await ownerDb.menuItem.findUniqueOrThrow({ where: { id: a.item.id } })).priceKurus).toBe(42000);

    const log = await ownerDb.auditLog.findFirst({ where: { action: "MENU_COPY", entityId: copy.id } });
    expect(log).not.toBeNull();
  });

  it("kopyalama başka restoranın menüsünden yapılamaz", async () => {
    await expect(createMenu(adminA, { name: "Sızma", copyFromMenuId: b.menu.id })).rejects.toThrow(NotFoundError);
    await expect(
      withTenant(adminA, (db) => copyMenu(db, adminA, b.menu.id, "Sızma")),
    ).rejects.toThrow(NotFoundError);
  });

  it("şubelerin kullandığı menü silinemez, kullanılmayan silinir", async () => {
    await expect(deleteMenu(adminA, a.menu.id)).rejects.toThrow(ConflictError);
    const m = await createMenu(adminA, { name: "Boş" });
    await deleteMenu(adminA, m.id);
    expect(await ownerDb.menu.findUnique({ where: { id: m.id } })).toBeNull();
  });

  it("listMenus şubeleri ve ürün sayısını gösterir", async () => {
    const menus = await listMenus(adminA);
    expect(menus).toHaveLength(1);
    expect(menus[0]).toMatchObject({ id: a.menu.id, itemCount: 1 });
    expect(menus[0].branches.map((x) => x.id).sort()).toEqual([a.branch.id, a.branch2.id].sort());
  });

  it("paylaşılan görsel, kopyadaki ürün silinince silinmez", async () => {
    await setMenuItemImage(adminA, a.item.id, "r/aaaaaaaaaa/items/00000000-0000-0000-0000-000000000000.webp");
    const copy = await createMenu(adminA, { name: "Kopya", copyFromMenuId: a.menu.id });
    const copiedItem = (await getMenuForEditor(adminA, copy.id)).categories[0].items[0];
    expect(copiedItem.imagePath).toBe("r/aaaaaaaaaa/items/00000000-0000-0000-0000-000000000000.webp");
    await deleteMenuItem(adminA, copiedItem.id);
    expect((await ownerDb.menuItem.findUniqueOrThrow({ where: { id: a.item.id } })).imagePath).not.toBeNull();
  });
});

describe("menü servisi: yetki ve izolasyon", () => {
  it("garson menü düzenleyemez", async () => {
    await expect(listMenus(waiterA)).rejects.toThrow(PermissionError);
    await expect(createCategory(waiterA, { menuId: a.menu.id, name: "X" })).rejects.toThrow(PermissionError);
    await expect(updateMenuItem(waiterA, a.item.id, { priceKurus: 1 })).rejects.toThrow(PermissionError);
  });

  it("B yöneticisi A'nın menüsüne hiçbir işlem yapamaz", async () => {
    const calls: [string, () => Promise<unknown>][] = [
      ["getMenuForEditor", () => getMenuForEditor(adminB, a.menu.id)],
      ["renameMenu", () => renameMenu(adminB, a.menu.id, { name: "X" })],
      ["deleteMenu", () => deleteMenu(adminB, a.menu.id)],
      ["createCategory", () => createCategory(adminB, { menuId: a.menu.id, name: "X" })],
      ["updateCategory", () => updateCategory(adminB, a.category.id, { name: "X" })],
      ["deleteCategory", () => deleteCategory(adminB, a.category.id)],
      ["createMenuItem", () => createMenuItem(adminB, { categoryId: a.category.id, name: "X", priceKurus: 1 })],
      ["updateMenuItem", () => updateMenuItem(adminB, a.item.id, { priceKurus: 1 })],
      ["moveMenuItem", () => moveMenuItem(adminB, a.item.id, b.category.id)],
      ["deleteMenuItem", () => deleteMenuItem(adminB, a.item.id)],
      ["setMenuItemImage", () => setMenuItemImage(adminB, a.item.id, null)],
    ];
    for (const [name, call] of calls) {
      await expect(call(), name).rejects.toThrow(NotFoundError);
    }
    await expect(reorderCategories(adminB, { parentId: a.menu.id, orderedIds: [a.category.id] })).rejects.toThrow(
      ValidationError,
    );
    await expect(reorderMenuItems(adminB, { parentId: a.category.id, orderedIds: [a.item.id] })).rejects.toThrow(
      ValidationError,
    );

    // A'nın verisi değişmedi
    expect(await ownerDb.menu.findUniqueOrThrow({ where: { id: a.menu.id } })).toMatchObject({ name: a.menu.name });
    expect(await ownerDb.menuItem.findUniqueOrThrow({ where: { id: a.item.id } })).toMatchObject({
      priceKurus: 42000,
      categoryId: a.category.id,
    });
    expect(await ownerDb.category.count({ where: { menuId: a.menu.id } })).toBe(1);
  });
});
