/**
 * Örnek veri: süper yönetici + "Örnek Kebap" restoranı (yönetici, garsonlar, kasa),
 * aynı menüyü paylaşan 2 şube, ~25 ürün, her şubede 10 masa.
 *
 * SEED_SAMPLE_DATA=false ise yalnızca süper yönetici oluşturulur (üretim kurulumu).
 *
 * Sahip rolüyle (DATABASE_URL) çalışır. Zaten seed'lenmişse hiçbir şey yapmaz.
 *   npx prisma db seed
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Role } from "../src/generated/prisma/client";
import { hashPassword, normalizeEmail } from "../src/lib/password";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

const TL = (lira: number) => Math.round(lira * 100);

const MENU: { category: string; items: [string, string | null, number, string[]?, string[]?][] }[] = [
  {
    category: "Başlangıçlar",
    items: [
      ["Mercimek Çorbası", "Limon ve kıtır ekmek ile", 95, ["gluten"]],
      ["Ezme", "Acılı domates, biber, nar ekşisi", 85, [], ["vegan", "acılı"]],
      ["Humus", "Tahinli, zeytinyağlı", 110, ["susam"], ["vegan"]],
      ["Haydari", "Süzme yoğurt, dereotu, sarımsak", 95, ["süt"]],
      ["Sigara Böreği (4 adet)", "Beyaz peynirli", 140, ["gluten", "süt", "yumurta"]],
    ],
  },
  {
    category: "Kebaplar",
    items: [
      ["Adana Kebap", "Acılı zırh kıyması, lavaş, közlenmiş biber-domates", 420, ["gluten"], ["acılı"]],
      ["Urfa Kebap", "Acısız zırh kıyması", 420, ["gluten"]],
      ["Beyti Sarma", "Yoğurt ve tereyağlı sos ile", 480, ["gluten", "süt"], ["şefin önerisi"]],
      ["İskender", "Döner, pide, domates sos, tereyağı, yoğurt", 450, ["gluten", "süt"]],
      ["Kuzu Şiş", null, 520, []],
      ["Tavuk Şiş", null, 340, []],
      ["Karışık Izgara (2 kişilik)", "Adana, şiş, pirzola, kanat", 1250, ["gluten"]],
    ],
  },
  {
    category: "Pide ve Lahmacun",
    items: [
      ["Lahmacun", null, 110, ["gluten"]],
      ["Kıymalı Pide", null, 260, ["gluten"]],
      ["Kaşarlı Pide", null, 240, ["gluten", "süt"]],
      ["Kuşbaşılı Pide", null, 320, ["gluten"]],
    ],
  },
  {
    category: "Salatalar",
    items: [
      ["Çoban Salata", null, 120, [], ["vegan"]],
      ["Gavurdağı Salata", "Ceviz, nar ekşisi", 150, ["ceviz"], ["vegan"]],
    ],
  },
  {
    category: "Tatlılar",
    items: [
      ["Künefe", "Antep fıstıklı", 220, ["gluten", "süt", "fıstık"], ["şefin önerisi"]],
      ["Fıstıklı Baklava (4 dilim)", null, 260, ["gluten", "süt", "fıstık"]],
      ["Sütlaç", "Fırın sütlaç", 130, ["süt"]],
    ],
  },
  {
    category: "İçecekler",
    items: [
      ["Ayran", null, 45, ["süt"]],
      ["Şalgam", "Acılı / acısız", 50, []],
      ["Kola", "33 cl", 70, []],
      ["Su", "50 cl", 25, []],
      ["Çay", null, 30, []],
      ["Türk Kahvesi", null, 85, []],
    ],
  },
];

async function main() {
  const existing = await prisma.user.findFirst({ where: { isSuperAdmin: true } });
  if (existing) {
    console.log("Seed atlandı: veritabanında zaten bir süper yönetici var.");
    return;
  }

  const superEmail = normalizeEmail(process.env.SEED_SUPERADMIN_EMAIL ?? "admin@menuce.local");
  const superPassword = process.env.SEED_SUPERADMIN_PASSWORD;
  const staffPassword = process.env.SEED_STAFF_PASSWORD;
  const sample = process.env.SEED_SAMPLE_DATA !== "false";
  if (!superPassword) throw new Error("SEED_SUPERADMIN_PASSWORD tanımlanmalı (.env)");
  if (superPassword.length < 10) throw new Error("SEED_SUPERADMIN_PASSWORD en az 10 karakter olmalı");

  if (!sample) {
    await prisma.user.create({
      data: { email: superEmail, name: "Platform Yöneticisi", passwordHash: await hashPassword(superPassword), isSuperAdmin: true },
    });
    console.log("Seed tamam (örnek veri yok).");
    console.log(`  Süper yönetici : ${superEmail}`);
    console.log("  Restoranları /platform ekranından ekleyin.");
    return;
  }

  if (!staffPassword) throw new Error("Örnek veri için SEED_STAFF_PASSWORD tanımlanmalı (.env)");
  const staffHash = await hashPassword(staffPassword);

  await prisma.$transaction(
    async (tx) => {
      await tx.user.create({
        data: {
          email: superEmail,
          name: "Platform Yöneticisi",
          passwordHash: await hashPassword(superPassword),
          isSuperAdmin: true,
        },
      });

      const restaurant = await tx.restaurant.create({
        data: { slug: "ornek-kebap", name: "Örnek Kebap", primaryColor: "#B91C1C", accentColor: "#F59E0B" },
      });
      const rid = restaurant.id;

      const menu = await tx.menu.create({ data: { restaurantId: rid, name: "Ana Menü" } });
      for (const [ci, cat] of MENU.entries()) {
        const category = await tx.category.create({
          data: { restaurantId: rid, menuId: menu.id, name: cat.category, sortOrder: ci },
        });
        await tx.menuItem.createMany({
          data: cat.items.map(([name, description, price, allergens = [], tags = []], ii) => ({
            restaurantId: rid,
            categoryId: category.id,
            name,
            description,
            priceKurus: TL(price),
            allergens,
            tags,
            sortOrder: ii,
          })),
        });
      }

      const branches = await Promise.all(
        [
          { slug: "kadikoy", name: "Kadıköy", address: "Caferağa Mah., Kadıköy / İstanbul" },
          { slug: "besiktas", name: "Beşiktaş", address: "Sinanpaşa Mah., Beşiktaş / İstanbul" },
        ].map((b) => tx.branch.create({ data: { ...b, restaurantId: rid, menuId: menu.id } })),
      );

      for (const branch of branches) {
        await tx.table.createMany({
          data: Array.from({ length: 10 }, (_, i) => ({
            restaurantId: rid,
            branchId: branch.id,
            name: i < 7 ? String(i + 1) : `B${i - 6}`,
            section: i < 7 ? "Salon" : "Bahçe",
            sortOrder: i,
          })),
        });
      }

      const [kadikoy, besiktas] = branches;
      const staff: { email: string; name: string; roles: { role: Role; branchId: string | null; canVoid?: boolean }[] }[] = [
        { email: "yonetici@ornekkebap.local", name: "Ayşe Yönetici", roles: [{ role: "RESTAURANT_ADMIN", branchId: null }] },
        { email: "garson1@ornekkebap.local", name: "Mehmet Garson", roles: [{ role: "WAITER", branchId: kadikoy.id }] },
        { email: "garson2@ornekkebap.local", name: "Zeynep Garson", roles: [{ role: "WAITER", branchId: besiktas.id }] },
        { email: "kasa1@ornekkebap.local", name: "Ali Kasa", roles: [{ role: "CASHIER", branchId: kadikoy.id, canVoid: true }] },
        {
          email: "garsonkasa@ornekkebap.local",
          name: "Elif Garson-Kasa",
          roles: [
            { role: "WAITER", branchId: besiktas.id },
            { role: "CASHIER", branchId: besiktas.id },
          ],
        },
      ];
      for (const s of staff) {
        const user = await tx.user.create({
          data: { email: s.email, name: s.name, passwordHash: staffHash, restaurantId: rid },
        });
        await tx.membership.createMany({
          data: s.roles.map((r) => ({
            restaurantId: rid,
            userId: user.id,
            branchId: r.branchId,
            role: r.role,
            canVoidAndDiscount: r.canVoid ?? false,
          })),
        });
      }
    },
    { timeout: 30_000 },
  );

  console.log("Seed tamam.");
  console.log(`  Süper yönetici : ${superEmail}`);
  console.log("  Restoran       : Örnek Kebap (ornek-kebap) — şubeler: kadikoy, besiktas");
  console.log("  Personel       : yonetici@, garson1@ (Kadıköy), garson2@ (Beşiktaş), kasa1@ (Kadıköy),");
  console.log("                   garsonkasa@ (Beşiktaş, garson+kasa)  — hepsi @ornekkebap.local");
  console.log("  Şifreler       : .env içindeki SEED_SUPERADMIN_PASSWORD / SEED_STAFF_PASSWORD");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
