import { expect, test, type Browser, type Page } from "@playwright/test";
import { login, seedData } from "./data";

/**
 * Restoranın bir siparişi baştan sona: müşteri masadaki QR'dan sipariş verir → garson onaylar →
 * mutfak hazırlar (sürükle-bırak ve düğme) → garson servis eder → kasa ödemeyi alıp hesabı kapatır.
 * Her rol ayrı tarayıcı oturumunda; adımlar sırayla.
 */
test.describe.configure({ mode: "serial" });

const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

let customer: Page;
let waiter: Page;
let kitchen: Page;
let cashier: Page;

async function staffPage(browser: Browser, email: string, password: string) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await login(page, email, password);
  return page;
}

test.beforeAll(async ({ browser }) => {
  const d = seedData();
  customer = await (await browser.newContext(PHONE)).newPage();
  waiter = await staffPage(browser, d.a.users.waiter, d.password);
  kitchen = await staffPage(browser, d.a.users.kitchen, d.password);
  cashier = await staffPage(browser, d.a.users.cashier, d.password);
});

test.afterAll(async () => {
  for (const p of [customer, waiter, kitchen, cashier]) await p?.context().close();
});

test("müşteri masadaki QR'dan menüyü görür ve sipariş gönderir", async () => {
  const d = seedData();
  await customer.goto(`/m/${d.a.slug}/${d.a.branchSlug}/masa/${d.a.table.qrToken}`);
  await expect(customer.getByText(`Masa ${d.a.table.name}`)).toBeVisible();
  // Masa sayfası arama motoruna kapalı
  await expect(customer.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

  // Ürün bilgisi listede: açıklama ve alerjen, panel açmadan
  await expect(customer.getByText("Köpüklü, yayık ayranı")).toBeVisible();
  await expect(customer.getByText("Alerjen:").first()).toBeVisible();
  // Tükenen ürünün sepet düğmesi yok
  await expect(customer.getByText("Tükendi").first()).toBeVisible();
  await expect(customer.getByRole("button", { name: new RegExp(`^${d.a.soldOutItem} sepete ekle`) })).toHaveCount(0);

  await customer.getByRole("button", { name: /^Ayran sepete ekle/ }).click();
  await customer.getByRole("group", { name: "Ayran: sepette 1 adet" }).getByRole("button", { name: "Bir artır" }).click();
  await expect(customer.getByRole("group", { name: "Ayran: sepette 2 adet" })).toBeVisible();

  await customer.getByRole("button", { name: /Sepeti gör/ }).click();
  await customer.getByLabel("Ayran için not").fill("Buzlu olsun");
  await customer.getByRole("button", { name: "Siparişi gönder · ₺90,00" }).click();
  await expect(customer.getByText("Garson onayı bekleniyor")).toBeVisible();
});

test("garson isteği görür ve onaylar", async () => {
  const d = seedData();
  await waiter.reload();
  const requests = waiter.getByRole("region", { name: /QR siparişleri onay bekliyor/ });
  await expect(requests.getByText(`Masa ${d.a.table.name}`)).toBeVisible();
  await expect(requests.getByText("Not: Buzlu olsun")).toBeVisible();
  await requests.getByRole("button", { name: "Onayla, kasaya gönder" }).click();
  await expect(requests).toHaveCount(0);
});

test("müşteri onaylandığını görür", async () => {
  await expect(customer.getByText("Onaylandı, hazırlanıyor")).toBeVisible({ timeout: 20_000 });
});

test("mutfak fişi sürükleyerek hazırlamaya alır, sonra hazır der", async () => {
  const d = seedData();
  await kitchen.reload();
  const col = (s: string) => kitchen.locator(`section[aria-labelledby="col-${s}"]`);
  const ticket = col("SENT").locator("li").filter({ hasText: `Masa ${d.a.table.name}` });
  await expect(ticket).toContainText("2×");
  await expect(ticket).toContainText("Ayran");
  await expect(ticket).toContainText("Buzlu olsun");

  // Sürükle-bırak: başlıktaki tutamaçtan Hazırlanıyor sütununa
  const handle = ticket.getByLabel(`Masa ${d.a.table.name} fişini taşı`);
  const from = (await handle.boundingBox())!;
  const to = (await col("PREPARING").boundingBox())!;
  await kitchen.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await kitchen.mouse.down();
  await kitchen.mouse.move(from.x + 40, from.y + 20, { steps: 5 });
  await kitchen.mouse.move(to.x + to.width / 2, to.y + 120, { steps: 12 });
  await kitchen.mouse.up();

  const preparing = col("PREPARING").locator("li").filter({ hasText: `Masa ${d.a.table.name}` });
  await expect(preparing).toBeVisible();
  // Sunucuya yazıldı mı: yenileyince de orada
  await kitchen.reload();
  await expect(preparing).toBeVisible();

  await preparing.getByRole("button", { name: "Hazır" }).click();
  await expect(col("READY").locator("li").filter({ hasText: `Masa ${d.a.table.name}` })).toBeVisible();
});

test("garson hazır fişi görür ve servis eder", async () => {
  const d = seedData();
  await waiter.reload();
  const ready = waiter.getByRole("region", { name: /Mutfakta hazır/ });
  await expect(ready.getByText("2× Ayran")).toBeVisible();
  await ready.getByRole("button", { name: "Servis edildi" }).click();
  await expect(ready).toHaveCount(0);
  await kitchen.reload();
  await expect(kitchen.getByText(`Masa ${d.a.table.name}`)).toHaveCount(0);
});

test("kasa hesabı görür, nakit ödemeyi alır ve hesabı kapatır", async () => {
  const d = seedData();
  await cashier.reload();
  const card = cashier.locator(`a[href*="/kasa/hesap/"]`).filter({ hasText: "Bahçe" });
  await expect(card).toContainText("₺90,00");
  await card.click();

  await expect(cashier.getByRole("region", { name: "Toplam" })).toContainText("₺90,00");
  await cashier.getByRole("radio", { name: "Nakit" }).click();
  await cashier.getByRole("button", { name: "Tamamı" }).click();
  await cashier.getByRole("button", { name: "Nakit ödeme al · ₺90,00" }).click();
  await cashier.getByRole("button", { name: "Hesabı kapat" }).click();

  await expect(cashier).toHaveURL(new RegExp(`/sube/${d.a.branchId}/kasa$`));
  await expect(cashier.locator(`a[href*="/kasa/hesap/"]`).filter({ hasText: "Bahçe" })).toHaveCount(0);
});
