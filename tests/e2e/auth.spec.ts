import { expect, test } from "@playwright/test";
import { login, seedData } from "./data";

test.describe("giriş ve yetkiler", () => {
  test("hatalı şifre girişte kalır ve uyarı gösterir", async ({ page }) => {
    const d = seedData();
    await page.goto("/giris");
    await page.getByLabel("E-posta").fill(d.a.users.waiter);
    await page.getByLabel("Şifre", { exact: true }).fill("yanlis-sifre-123");
    await page.getByRole("button", { name: "Giriş yap" }).click();
    // Next'in sayfa duyurucusu da role="alert" taşır: metinle daralt
    await expect(page.getByRole("alert").filter({ hasText: "E-posta veya şifre hatalı." })).toBeVisible();
    await expect(page).toHaveURL(/\/giris/);
  });

  test("oturum yokken panel ve şube ekranları girişe yönlendirir", async ({ page }) => {
    const d = seedData();
    await page.goto("/panel");
    await expect(page).toHaveURL(/\/giris/);
    await page.goto(`/sube/${d.a.branchId}/mutfak`);
    await expect(page).toHaveURL(/\/giris/);
  });

  for (const [role, path] of [
    ["admin", "/panel"],
    ["waiter", "/garson"],
    ["cashier", "/kasa"],
    ["kitchen", "/mutfak"],
  ] as const) {
    test(`${role} girişte kendi ekranına gider`, async ({ page }) => {
      const d = seedData();
      await login(page, d.a.users[role], d.password);
      await expect(page).toHaveURL(new RegExp(`${path}$`));
    });
  }

  test("garson mutfak ve kasa ekranını açamaz", async ({ page }) => {
    const d = seedData();
    await login(page, d.a.users.waiter, d.password);
    await page.goto(`/sube/${d.a.branchId}/mutfak`);
    await expect(page.getByText("Bu sayfaya erişim yetkiniz yok")).toBeVisible();
    await page.goto(`/sube/${d.a.branchId}/kasa`);
    await expect(page.getByText("Bu sayfaya erişim yetkiniz yok")).toBeVisible();
  });

  test("mutfak yalnızca mutfak sekmesini görür", async ({ page }) => {
    const d = seedData();
    await login(page, d.a.users.kitchen, d.password);
    await expect(page.getByRole("heading", { name: "Mutfak" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Şube ekranları" })).toHaveCount(0);
  });
});

test.describe("restoranlar arası izolasyon", () => {
  test("B restoranının personeli A'nın şube ekranlarını göremez", async ({ page }) => {
    const d = seedData();
    await login(page, d.b.users.waiter, d.password);
    for (const screen of ["garson", "kasa", "mutfak"]) {
      await page.goto(`/sube/${d.a.branchId}/${screen}`);
      await expect(page.getByText("Sayfa bulunamadı")).toBeVisible();
    }
  });

  test("B'nin yöneticisi A'nın şubesini açamaz; canlı olay akışı da kapalı", async ({ page }) => {
    const d = seedData();
    await login(page, d.b.users.admin, d.password);
    await page.goto(`/sube/${d.a.branchId}/mutfak`);
    await expect(page.getByText("Sayfa bulunamadı")).toBeVisible();
    const res = await page.request.get(`/api/sube/${d.a.branchId}/olaylar`);
    expect([403, 404]).toContain(res.status());
  });
});
