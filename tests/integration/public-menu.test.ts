import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getPublicMenu, getPublicRestaurant, resolvePublicBranch } from "@/server/services/public/menu";
import { ownerDb, setupTwoRestaurants, type RestaurantFixture } from "../helpers/fixtures";

let a: RestaurantFixture;
let b: RestaurantFixture;

beforeEach(async () => {
  ({ a, b } = await setupTwoRestaurants());
});

afterAll(() => ownerDb.$disconnect());

async function menuFor(rSlug: string, bSlug: string) {
  const ref = await resolvePublicBranch(rSlug, bSlug);
  return ref ? getPublicMenu(ref) : null;
}

describe("QR menü — slug çözümleme", () => {
  it("restoran + şube slug'ı doğru kimliklere çözülür", async () => {
    expect(await resolvePublicBranch("a-restoran", "merkez")).toEqual({
      restaurantId: a.restaurant.id,
      branchId: a.branch.id,
    });
  });

  it("aynı şube slug'ı başka restoranda o restoranın şubesine çözülür", async () => {
    const ref = await resolvePublicBranch("b-restoran", "merkez");
    expect(ref?.branchId).toBe(b.branch.id);
  });

  it("geçersiz biçimli slug veritabanına gitmeden null döner", async () => {
    expect(await resolvePublicBranch("A RESTORAN", "merkez")).toBeNull();
    expect(await resolvePublicBranch("a-restoran", "../merkez")).toBeNull();
    expect(await resolvePublicBranch("a-restoran", "x".repeat(61))).toBeNull();
  });

  it("pasif restoran ve pasif şube yayınlanmaz", async () => {
    await ownerDb.branch.update({ where: { id: a.branch.id }, data: { isActive: false } });
    expect(await resolvePublicBranch("a-restoran", "merkez")).toBeNull();
    expect(await resolvePublicBranch("a-restoran", "sahil")).not.toBeNull();

    await ownerDb.restaurant.update({ where: { id: a.restaurant.id }, data: { isActive: false } });
    expect(await resolvePublicBranch("a-restoran", "sahil")).toBeNull();
    expect(await getPublicRestaurant("a-restoran")).toBeNull();
  });
});

describe("QR menü — içerik", () => {
  it("şubede tükendi olan ürün işaretlenir, diğer şubede satıştadır", async () => {
    const merkez = await menuFor("a-restoran", "merkez");
    const sahil = await menuFor("a-restoran", "sahil");
    expect(merkez?.categories[0].items[0]).toMatchObject({ name: "a Adana", priceKurus: 42000, soldOut: true });
    expect(sahil?.categories[0].items[0].soldOut).toBe(false);
  });

  it("gizli ürün, gizli kategori ve şubede gizlenen ürün gösterilmez; boş kategori düşer", async () => {
    const extra = await ownerDb.menuItem.create({
      data: { restaurantId: a.restaurant.id, categoryId: a.category.id, name: "Gizli", priceKurus: 100, sortOrder: 1, isVisible: false },
    });
    await ownerDb.branchItemOverride.update({
      where: { branchId_menuItemId: { branchId: a.branch.id, menuItemId: a.item.id } },
      data: { availability: "HIDDEN" },
    });
    const merkez = await menuFor("a-restoran", "merkez");
    expect(merkez?.categories).toEqual([]);

    const sahil = await menuFor("a-restoran", "sahil");
    expect(sahil?.categories[0].items.map((i) => i.id)).toEqual([a.item.id]);
    expect(sahil?.categories[0].items.some((i) => i.id === extra.id)).toBe(false);

    await ownerDb.category.update({ where: { id: a.category.id }, data: { isVisible: false } });
    expect((await menuFor("a-restoran", "sahil"))?.categories).toEqual([]);
  });

  it("restoran markası ve şube bilgisi döner; iç alanlar (kimlik, menuId) sızmaz", async () => {
    const menu = await menuFor("a-restoran", "merkez");
    expect(menu?.restaurant).toEqual({
      name: "A Restoran",
      slug: "a-restoran",
      logoPath: null,
      coverPath: null,
      primaryColor: expect.any(String),
      accentColor: expect.any(String),
      menuTheme: "LIGHT",
      menuLayout: "LIST",
      menuCorners: "ROUND",
      welcomeText: null,
      instagram: null,
      googleReviewUrl: null,
      yemeksepetiUrl: null,
      getirUrl: null,
      trendyolUrl: null,
      menuLanguages: [],
    });
    expect(menu?.branch).toEqual({
      name: "Merkez",
      slug: "merkez",
      address: null,
      phone: null,
      openingHours: null,
      wifiName: null,
      wifiPassword: null,
    });
    expect(Object.keys(menu!)).toEqual(["restaurant", "branch", "categories"]);
  });

  it("şube seçimi yalnızca aktif şubeleri listeler", async () => {
    await ownerDb.branch.update({ where: { id: a.branch2.id }, data: { isActive: false } });
    const r = await getPublicRestaurant("a-restoran");
    expect(r?.branches.map((x) => x.slug)).toEqual(["merkez"]);
  });
});

describe("QR menü — izolasyon", () => {
  it("A restoranı kimliğiyle B'nin şubesi istenirse menü dönmez (RLS + kapsam)", async () => {
    expect(await getPublicMenu({ restaurantId: a.restaurant.id, branchId: b.branch.id })).toBeNull();
  });

  it("A'nın menüsü B'nin ürünlerini içermez", async () => {
    const menu = await menuFor("a-restoran", "merkez");
    const names = menu!.categories.flatMap((c) => c.items.map((i) => i.name));
    expect(names).toEqual(["a Adana"]);
  });
});

describe("QR menü — çeviri ve saatli fırsat alanları", () => {
  it("çeviriler temizlenerek döner; bilinmeyen dil ve boş alan atılır; dil listesi süzülür", async () => {
    await ownerDb.restaurant.update({ where: { id: a.restaurant.id }, data: { menuLanguages: ["en", "xx", "ar"] } });
    await ownerDb.menuItem.update({
      where: { id: a.item.id },
      data: {
        translations: { en: { name: " Adana kebab ", description: "" }, xx: { name: "?" }, ar: "bozuk" },
        campaignLabel: "Happy hour",
        campaignPriceKurus: 1000,
        campaignDays: [1, 2],
        campaignStart: 17 * 60,
        campaignEnd: 19 * 60,
      },
    });
    await ownerDb.category.update({ where: { id: a.category.id }, data: { translations: { en: { name: "Kebabs" } } } });
    const menu = await menuFor("a-restoran", "merkez");
    expect(menu?.restaurant.menuLanguages).toEqual(["en", "ar"]);
    const cat = menu!.categories.find((c) => c.id === a.category.id)!;
    expect(cat.translations).toEqual({ en: { name: "Kebabs" } });
    const item = cat.items.find((i) => i.id === a.item.id)!;
    expect(item.translations).toEqual({ en: { name: "Adana kebab" } });
    expect(item).toMatchObject({ campaignLabel: "Happy hour", campaignPriceKurus: 1000, campaignDays: [1, 2], campaignStart: 1020, campaignEnd: 1140, campaignOnly: false });
  });
});

