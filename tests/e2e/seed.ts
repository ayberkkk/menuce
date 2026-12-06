/**
 * Uçtan uca testlerin veritabanı: test veritabanını sıfırlar, iki restoran kurar ve
 * testlerin kullanacağı kimlikleri tests/e2e/.data.json dosyasına yazar.
 * `npx tsx tests/e2e/seed.ts` ile .env.test ortamında çalışır (playwright kurulum adımı çağırır).
 */
import { writeFileSync } from "node:fs";
import setupDatabase from "../helpers/global-setup";
import { ownerDb, setupTwoRestaurants, TEST_PASSWORD } from "../helpers/fixtures";

async function main() {
  await setupDatabase();
  const { a, b } = await setupTwoRestaurants();

  await ownerDb.branch.update({ where: { id: a.branch.id }, data: { qrOrdering: true, wifiName: "A-Misafir", openingHours: "10:00–23:00" } });
  const ayran = await ownerDb.menuItem.create({
    data: {
      restaurantId: a.restaurant.id,
      categoryId: a.category.id,
      name: "Ayran",
      description: "Köpüklü, yayık ayranı",
      priceKurus: 4500,
      sortOrder: 5,
      allergens: ["süt"],
    },
  });
  const table = await ownerDb.table.create({
    data: { restaurantId: a.restaurant.id, branchId: a.branch.id, name: "12", section: "Bahçe", sortOrder: 9 },
    select: { id: true, name: true, qrToken: true },
  });

  const data = {
    password: TEST_PASSWORD,
    a: {
      slug: a.restaurant.slug,
      name: a.restaurant.name,
      branchId: a.branch.id,
      branchSlug: a.branch.slug,
      soldOutItem: a.item.name,
      item: { id: ayran.id, name: ayran.name, priceKurus: ayran.priceKurus },
      table,
      users: { admin: a.admin.email, waiter: a.waiter.email, cashier: a.cashier.email, kitchen: a.kitchen.email },
    },
    b: {
      slug: b.restaurant.slug,
      branchId: b.branch.id,
      users: { admin: b.admin.email, waiter: b.waiter.email, kitchen: b.kitchen.email },
    },
  };
  writeFileSync("tests/e2e/.data.json", JSON.stringify(data, null, 2));
  await ownerDb.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
