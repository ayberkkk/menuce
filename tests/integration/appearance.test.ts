import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { ZodError } from "zod";
import { NotFoundError, PermissionError } from "@/server/errors";
import { getBranch, updateBranchInfo } from "@/server/services/branch";
import { copyMenu, deleteCategory, getMenuForEditor, setCategoryImage } from "@/server/services/menu";
import { getPublicMenu } from "@/server/services/public/menu";
import { getAppearance, setRestaurantImage, updateAppearance } from "@/server/services/restaurant";
import { withTenant } from "@/server/db/tenant";
import { ctxFor, ownerDb, setupTwoRestaurants, type RestaurantFixture } from "../helpers/fixtures";

let a: RestaurantFixture;
let b: RestaurantFixture;

beforeEach(async () => {
  ({ a, b } = await setupTwoRestaurants());
});
afterAll(() => ownerDb.$disconnect());

const appearance = (over: Record<string, string> = {}) => ({
  primaryColor: "#B4321F",
  accentColor: "#F5A623",
  menuTheme: "DARK",
  menuLayout: "GRID",
  menuCorners: "SOFT",
  welcomeText: "  Hoş geldiniz!  ",
  instagram: "https://www.instagram.com/ornek.kebap/?hl=tr",
  ...over,
});
// Geçerli biçimde ama diskte olmayan yollar: silme işlemi sessizce geçer
const imgPath = (f: RestaurantFixture, n: number) => `r/${f.restaurant.id}/items/00000000-0000-4000-8000-00000000000${n}.webp`;
const publicA = () => getPublicMenu({ restaurantId: a.restaurant.id, branchId: a.branch.id });

describe("QR menü görünümü", () => {
  it("görünüm kaydedilir ve herkese açık menüde döner; Instagram bağlantısı kullanıcı adına çevrilir", async () => {
    const admin = await ctxFor(a.admin);
    await updateAppearance(admin, appearance() as never);
    const menu = await publicA();
    expect(menu?.restaurant).toMatchObject({
      primaryColor: "#B4321F",
      menuTheme: "DARK",
      menuLayout: "GRID",
      menuCorners: "SOFT",
      welcomeText: "Hoş geldiniz!",
      instagram: "ornek.kebap",
    });
    await updateAppearance(admin, appearance({ welcomeText: "", instagram: "@" }) as never);
    expect((await publicA())?.restaurant).toMatchObject({ welcomeText: null, instagram: null });
  });

  it("geçersiz renk, tema ve Instagram reddedilir", async () => {
    const admin = await ctxFor(a.admin);
    await expect(updateAppearance(admin, appearance({ primaryColor: "kırmızı" }) as never)).rejects.toBeInstanceOf(ZodError);
    await expect(updateAppearance(admin, appearance({ menuTheme: "NEON" }) as never)).rejects.toBeInstanceOf(ZodError);
    await expect(updateAppearance(admin, appearance({ instagram: "boşluklu ad" }) as never)).rejects.toBeInstanceOf(ZodError);
    await expect(updateAppearance(admin, appearance({ welcomeText: "x".repeat(301) }) as never)).rejects.toBeInstanceOf(ZodError);
  });

  it("kapak görseli ayarlanır ve kaldırılır", async () => {
    const admin = await ctxFor(a.admin);
    const cover = `r/${a.restaurant.id}/cover/00000000-0000-4000-8000-000000000001.webp`;
    await setRestaurantImage(admin, "cover", cover);
    expect((await publicA())?.restaurant.coverPath).toBe(cover);
    await setRestaurantImage(admin, "cover", null);
    expect((await publicA())?.restaurant.coverPath).toBeNull();
  });

  it("şube bilgileri kaydedilir; boş alanlar null olur, geçersiz telefon reddedilir", async () => {
    const admin = await ctxFor(a.admin);
    await updateBranchInfo(admin, a.branch.id, {
      phone: "0212 555 00 00",
      openingHours: "Her gün 10:00–23:00",
      wifiName: "Misafir",
      wifiPassword: "afiyet123",
    });
    expect((await publicA())?.branch).toMatchObject({
      phone: "0212 555 00 00",
      openingHours: "Her gün 10:00–23:00",
      wifiName: "Misafir",
      wifiPassword: "afiyet123",
    });
    await updateBranchInfo(admin, a.branch.id, { phone: "", openingHours: " ", wifiName: "", wifiPassword: "" });
    expect((await publicA())?.branch).toMatchObject({ phone: null, openingHours: null, wifiName: null, wifiPassword: null });
    await expect(
      updateBranchInfo(admin, a.branch.id, { phone: "ara beni", openingHours: "", wifiName: "", wifiPassword: "" }),
    ).rejects.toBeInstanceOf(ZodError);
  });

  it("kategori görseli menüde ve düzenleyicide görünür", async () => {
    const admin = await ctxFor(a.admin);
    await setCategoryImage(admin, a.category.id, imgPath(a, 1));
    expect((await publicA())?.categories[0].imagePath).toBe(imgPath(a, 1));
    expect((await getMenuForEditor(admin, a.menu.id)).categories[0].imagePath).toBe(imgPath(a, 1));
  });

  it("menü kopyalanınca kategori görseli kopyaya geçer; kaynak kategori silinse de kopyada kalır", async () => {
    const admin = await ctxFor(a.admin);
    await setCategoryImage(admin, a.category.id, imgPath(a, 2));
    const { menu } = await withTenant(admin, (db) => copyMenu(db, admin, a.menu.id, "Kopya"));
    await deleteCategory(admin, a.category.id);
    const copy = await getMenuForEditor(admin, menu.id);
    expect(copy.categories[0].imagePath).toBe(imgPath(a, 2));
  });

  it("görünüm sayfası verisi: ilk aktif şubenin menüsü ve kategorileri", async () => {
    const data = await getAppearance(await ctxFor(a.admin));
    expect(data.restaurant.slug).toBe("a-restoran");
    expect(data.previewBranch?.menu.id).toBe(a.menu.id);
    expect(data.categories.map((c) => c.id)).toEqual([a.category.id]);
    expect(data.preview?.categories[0].id).toBe(a.category.id);
  });

  it("garson ve kasiyer görünümü değiştiremez", async () => {
    const waiter = await ctxFor(a.waiter);
    await expect(updateAppearance(waiter, appearance() as never)).rejects.toBeInstanceOf(PermissionError);
    await expect(getAppearance(waiter)).rejects.toBeInstanceOf(PermissionError);
    await expect(
      updateBranchInfo(await ctxFor(a.cashier), a.branch.id, { phone: "", openingHours: "", wifiName: "", wifiPassword: "" }),
    ).rejects.toBeInstanceOf(PermissionError);
    await expect(setCategoryImage(waiter, a.category.id, null)).rejects.toBeInstanceOf(PermissionError);
  });
});

describe("izolasyon: B restoranının yöneticisi A'nın görünümüne dokunamaz", () => {
  it("B'nin görünüm kaydı yalnızca B'yi değiştirir", async () => {
    await updateAppearance(await ctxFor(b.admin), appearance({ welcomeText: "B'den selam" }) as never);
    expect((await publicA())?.restaurant).toMatchObject({ welcomeText: null, menuTheme: "LIGHT" });
    const bMenu = await getPublicMenu({ restaurantId: b.restaurant.id, branchId: b.branch.id });
    expect(bMenu?.restaurant.welcomeText).toBe("B'den selam");
  });

  it("A'nın şube bilgisi ve kategori görseli B tarafından değiştirilemez", async () => {
    const bAdmin = await ctxFor(b.admin);
    await expect(
      updateBranchInfo(bAdmin, a.branch.id, { phone: "", openingHours: "B", wifiName: "", wifiPassword: "" }),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(setCategoryImage(bAdmin, a.category.id, imgPath(b, 3))).rejects.toBeInstanceOf(NotFoundError);
    const branch = await getBranch(await ctxFor(a.admin), a.branch.id);
    expect(branch.openingHours).toBeNull();
    expect((await publicA())?.categories[0].imagePath).toBeNull();
  });

  it("B'nin görünüm sayfası A'nın şubelerini ve kategorilerini göstermez", async () => {
    const data = await getAppearance(await ctxFor(b.admin));
    expect(data.branches.every((x) => x.id === b.branch.id || x.id === b.branch2.id)).toBe(true);
    expect(data.categories.map((c) => c.id)).toEqual([b.category.id]);
  });
});
