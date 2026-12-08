import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { TenantContext } from "@/server/auth/permissions";
import { NotFoundError, PermissionError } from "@/server/errors";
import { resetHits } from "@/lib/rate-limit";
import {
  getMenuForTranslation,
  importMenu,
  saveDescriptions,
  saveTranslations,
  setMenuLanguages,
} from "@/server/services/menu-content";
import { readMenuFromImages, suggestDescription, suggestMissingDescriptions, suggestTranslations } from "@/server/services/menu-ai";
import { ctxFor, ownerDb, setupTwoRestaurants, type RestaurantFixture } from "../helpers/fixtures";

let a: RestaurantFixture;
let b: RestaurantFixture;
let adminA: TenantContext;
let adminB: TenantContext;
let waiterA: TenantContext;

beforeEach(async () => {
  ({ a, b } = await setupTwoRestaurants());
  adminA = await ctxFor(a.admin);
  adminB = await ctxFor(b.admin);
  waiterA = await ctxFor(a.waiter);
  resetHits(`ai:${a.restaurant.id}`);
  resetHits(`ai:${b.restaurant.id}`);
});

afterAll(() => ownerDb.$disconnect());

/** Ağa çıkmayan sahte model: verilen yanıtı döner, gelen isteği kaydeder */
function fakeAi(reply: string | ((req: { system: string; user: unknown }) => string)) {
  const calls: { system: string; user: unknown }[] = [];
  const fn = async (req: { system: string; user: unknown }) => {
    calls.push(req);
    return typeof reply === "string" ? reply : reply(req);
  };
  return Object.assign(fn, { calls });
}

describe("menü dilleri ve çeviriler", () => {
  it("diller kaydedilir; desteklenmeyen dil reddedilir; tekrarlar atılır", async () => {
    expect(await setMenuLanguages(adminA, ["en", "ar", "en"])).toEqual(["en", "ar"]);
    await expect(setMenuLanguages(adminA, ["xx" as "en"])).rejects.toThrow();
    const r = await ownerDb.restaurant.findUniqueOrThrow({ where: { id: a.restaurant.id } });
    expect(r.menuLanguages).toEqual(["en", "ar"]);
  });

  it("bir dilin çevirisi yazılır, diğer dillere dokunulmaz; boş bırakılan silinir", async () => {
    await ownerDb.menuItem.update({ where: { id: a.item.id }, data: { translations: { de: { name: "Adana Kebab" } } } });
    await saveTranslations(adminA, a.menu.id, {
      lang: "en",
      categories: [{ id: a.category.id, name: "Kebabs" }],
      items: [{ id: a.item.id, name: "Adana kebab", description: "Spicy minced meat" }],
    });
    let item = await ownerDb.menuItem.findUniqueOrThrow({ where: { id: a.item.id } });
    expect(item.translations).toEqual({ de: { name: "Adana Kebab" }, en: { name: "Adana kebab", description: "Spicy minced meat" } });
    await saveTranslations(adminA, a.menu.id, { lang: "en", categories: [], items: [{ id: a.item.id, name: "", description: "" }] });
    item = await ownerDb.menuItem.findUniqueOrThrow({ where: { id: a.item.id } });
    expect(item.translations).toEqual({ de: { name: "Adana Kebab" } });
    const menu = await getMenuForTranslation(adminA, a.menu.id);
    expect(menu.categories.find((c) => c.id === a.category.id)?.translations).toEqual({ en: { name: "Kebabs" } });
  });

  it("B'nin yöneticisi A'nın menüsünü çeviremez; A'nın ürün kimliği B'nin menüsü üzerinden yazılmaz", async () => {
    await expect(getMenuForTranslation(adminB, a.menu.id)).rejects.toThrow(NotFoundError);
    await expect(saveTranslations(adminB, a.menu.id, { lang: "en", categories: [], items: [{ id: a.item.id, name: "x" }] })).rejects.toThrow(NotFoundError);
    const res = await saveTranslations(adminB, b.menu.id, { lang: "en", categories: [{ id: a.category.id, name: "x" }], items: [{ id: a.item.id, name: "x" }] });
    expect(res.saved).toBe(0);
    const item = await ownerDb.menuItem.findUniqueOrThrow({ where: { id: a.item.id } });
    expect(item.translations).toEqual({});
  });

  it("garson menü dili ve çeviri değiştiremez", async () => {
    await expect(setMenuLanguages(waiterA, ["en"])).rejects.toThrow(PermissionError);
    await expect(saveTranslations(waiterA, a.menu.id, { lang: "en", categories: [], items: [] })).rejects.toThrow(PermissionError);
  });
});

describe("toplu açıklama ve menü aktarma", () => {
  it("açıklamalar yalnızca o menünün ürünlerine yazılır", async () => {
    const res = await saveDescriptions(adminA, a.menu.id, [
      { itemId: a.item.id, description: "Közde acılı kıyma" },
      { itemId: b.item.id, description: "sızma" },
    ]);
    expect(res.saved).toBe(1);
    expect((await ownerDb.menuItem.findUniqueOrThrow({ where: { id: b.item.id } })).description).not.toBe("sızma");
    // B'nin yöneticisi A'nın ürününü kendi menüsü üzerinden de yazamaz
    expect((await saveDescriptions(adminB, b.menu.id, [{ itemId: a.item.id, description: "sızma" }])).saved).toBe(0);
    expect((await ownerDb.menuItem.findUniqueOrThrow({ where: { id: a.item.id } })).description).toBe("Közde acılı kıyma");
  });

  it("aktarım: yeni kategori oluşturur, aynı adlı kategoriye ekler, sona sıralar", async () => {
    const res = await importMenu(adminA, a.menu.id, {
      categories: [
        { name: "kebaplar", items: [{ name: "Urfa", priceKurus: 30000 }] }, // var olan "Kebaplar"
        { name: "Tatlılar", items: [{ name: "Künefe", description: "Antep fıstıklı", priceKurus: 18000 }, { name: "Sütlaç", priceKurus: 9000 }] },
        { name: "Boş", items: [] },
      ],
    });
    expect(res).toEqual({ createdCategories: 1, createdItems: 3 });
    const urfa = await ownerDb.menuItem.findFirstOrThrow({ where: { name: "Urfa" } });
    expect(urfa).toMatchObject({ categoryId: a.category.id, restaurantId: a.restaurant.id, isVisible: true });
    const tatli = await ownerDb.category.findFirstOrThrow({ where: { name: "Tatlılar" }, include: { items: { orderBy: { sortOrder: "asc" } } } });
    expect(tatli.items.map((i) => i.name)).toEqual(["Künefe", "Sütlaç"]);
    expect(await ownerDb.category.count({ where: { name: "Boş" } })).toBe(0);
  });

  it("B'nin yöneticisi A'nın menüsüne aktaramaz", async () => {
    await expect(importMenu(adminB, a.menu.id, { categories: [{ name: "X", items: [{ name: "Y", priceKurus: 100 }] }] })).rejects.toThrow(NotFoundError);
    expect(await ownerDb.menuItem.count({ where: { name: "Y" } })).toBe(0);
  });
});

describe("yapay zekâ önerileri (sahte model)", () => {
  it("açıklama önerisi temizlenir; garson isteyemez", async () => {
    const ai = fakeAi(`"Közde pişmiş, acılı kıyma kebabı."`);
    expect(await suggestDescription(adminA, { name: "Adana", category: "Kebaplar" }, ai)).toBe("Közde pişmiş, acılı kıyma kebabı.");
    expect(String(ai.calls[0].user)).toContain("Adana");
    await expect(suggestDescription(waiterA, { name: "Adana" }, ai)).rejects.toThrow(PermissionError);
  });

  it("eksik açıklamalar: yalnızca açıklaması boş ürünler gönderilir, yanıt numarayla eşlenir", async () => {
    await ownerDb.menuItem.update({ where: { id: a.item.id }, data: { description: null } });
    const ai = fakeAi("```json\n[{\"n\": 1, \"aciklama\": \"Acılı kıyma\"}]\n```");
    const rows = await suggestMissingDescriptions(adminA, a.menu.id, ai);
    expect(rows).toEqual([{ itemId: a.item.id, name: a.item.name, category: "Kebaplar", suggestion: "Acılı kıyma" }]);
    // B'nin menüsüyle A'nın ürünleri gelmez
    await expect(suggestMissingDescriptions(adminB, a.menu.id, ai)).rejects.toThrow(NotFoundError);
  });

  it("çeviri önerisi: anahtarlar menüye eşlenir, model başka kimlik uyduramaz", async () => {
    const ai = fakeAi((req) => {
      const input = JSON.parse(String(req.user)) as { n: number; ad: string }[];
      return JSON.stringify([...input.map((e) => ({ n: e.n, ad: `EN ${e.ad}` })), { n: 99, ad: "uydurma" }]);
    });
    const s = await suggestTranslations(adminA, a.menu.id, "en", {}, ai);
    expect(s.categories).toEqual([{ id: a.category.id, name: "EN Kebaplar" }]);
    expect(s.items).toEqual([{ id: a.item.id, name: `EN ${a.item.name}` }]);
    expect(ai.calls[0].system).toContain("English");
  });

  it("fotoğraftan menü: fiyatlar kuruşa çevrilir, fiyatsız/bozuk satırlar atılır", async () => {
    const ai = fakeAi(
      JSON.stringify({
        kategoriler: [
          { ad: "Çorbalar", urunler: [{ ad: "Mercimek", fiyat: 95 }, { ad: "Ezogelin", fiyat: "1.250,50 ₺" }, { ad: "Fiyatsız" }, { fiyat: 10 }] },
          { urunler: [{ ad: "Ayran", aciklama: "Yayık", fiyat: 40.5 }] },
          { ad: "Boş", urunler: [] },
        ],
      }),
    );
    const draft = await readMenuFromImages(adminA, [{ mime: "image/jpeg", base64: "AAAA" }], ai);
    expect(draft).toEqual({
      categories: [
        { name: "Çorbalar", items: [{ name: "Mercimek", description: null, priceKurus: 9500 }, { name: "Ezogelin", description: null, priceKurus: 125050 }] },
        { name: "Menü", items: [{ name: "Ayran", description: "Yayık", priceKurus: 4050 }] },
      ],
    });
    const content = ai.calls[0].user as { type: string; image_url?: { url: string } }[];
    expect(content.find((c) => c.type === "image_url")?.image_url?.url).toBe("data:image/jpeg;base64,AAAA");
  });

  it("restoran başına istek sınırı uygulanır", async () => {
    const ai = fakeAi("Kısa açıklama.");
    for (let i = 0; i < 40; i++) await suggestDescription(adminA, { name: "Adana" }, ai);
    await expect(suggestDescription(adminA, { name: "Adana" }, ai)).rejects.toThrow(/çok fazla/);
    // Başka restoranın kotası etkilenmez
    expect(await suggestDescription(adminB, { name: "Adana" }, ai)).toBe("Kısa açıklama.");
  });
});
