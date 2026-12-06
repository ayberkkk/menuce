import { expect, test } from "@playwright/test";

test.describe("tanıtım sayfası ve SEO", () => {
  test("başlık, açıklama, canonical, Open Graph ve yapısal veri", async ({ page, request }) => {
    await page.goto("/");
    await expect(page).toHaveTitle("Menüce · Restoranlar için QR menü ve sipariş sistemi");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Menünüz cepte");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /QR menü/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /^http:\/\/localhost:3100\/?$/);
    await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute("content", "tr_TR");
    await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute("content", "Menüce");
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
    await expect(page.locator("html")).toHaveAttribute("lang", "tr");

    // Paylaşım görseli gerçekten üretiliyor
    const og = await page.locator('meta[property="og:image"]').getAttribute("content");
    const img = await request.get(og!);
    expect(img.status()).toBe(200);
    expect(img.headers()["content-type"]).toBe("image/png");

    // JSON-LD: geçerli JSON, beklenen türler; SSS sayfadaki sorularla aynı
    const raw = await page.locator('script[type="application/ld+json"]').first().textContent();
    const graph = (JSON.parse(raw!) as { "@graph": { "@type": string; mainEntity?: unknown[]; offers?: { price: string }; sameAs?: string[] }[] })["@graph"];
    expect(graph.map((g) => g["@type"])).toEqual(["Organization", "WebSite", "SoftwareApplication", "FAQPage"]);
    expect(graph[2].offers?.price).toBe("249.99");
    expect(graph[0].sameAs).toEqual(["https://www.instagram.com/menuceapp/"]);
    await expect(page.locator(".lp-footer a[href='https://www.instagram.com/menuceapp/']")).toHaveText("Instagram · @menuceapp");
    const faqCount = await page.locator("#sss details").count();
    expect(graph[3].mainEntity).toHaveLength(faqCount);
  });

  test("SSS açılır, kayıt düğmesi kayıt sayfasına gider", async ({ page }) => {
    await page.goto("/");
    const first = page.locator("#sss details").first();
    await first.locator("summary").click();
    await expect(first).toHaveAttribute("open", "");
    await page.getByRole("link", { name: /Ücretsiz denemeyi başlat/ }).click();
    await expect(page).toHaveURL(/\/kayit$/);
  });

  test("iletişim formu alanları doğrular, yazılanı korur", async ({ page }) => {
    await page.goto("/#iletisim");
    const form = page.locator("#iletisim form");
    await form.getByLabel("Adınız").fill("A");
    await form.getByLabel("E-posta").fill("gecersiz");
    await form.getByLabel("Mesajınız").fill("kısa");
    await form.getByRole("button", { name: "Mesajı gönder" }).click();
    await expect(form.getByText("Adınızı yazın")).toBeVisible();
    await expect(form.getByText("Geçerli bir e-posta adresi girin")).toBeVisible();
    await expect(form.getByText("Mesajınız en az 10 karakter olmalı")).toBeVisible();
    await expect(form.getByLabel("Mesajınız")).toHaveValue("kısa");
  });

  test("robots.txt, sitemap.xml ve manifest", async ({ request }) => {
    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toContain("Disallow: /panel");
    expect(robots).toContain("Disallow: /m/*/masa/");
    expect(robots).toContain("Sitemap: http://localhost:3100/sitemap.xml");

    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain("<loc>http://localhost:3100/</loc>");
    expect(sitemap).toContain("<loc>http://localhost:3100/kayit</loc>");
    expect(sitemap).not.toContain("/giris");

    const manifest = await (await request.get("/manifest.webmanifest")).json();
    expect(manifest).toMatchObject({ name: "Menüce", lang: "tr" });
  });

  test("güvenlik başlıkları gönderilir, X-Powered-By gönderilmez", async ({ request }) => {
    const res = await request.get("/");
    const h = res.headers();
    expect(h["strict-transport-security"]).toContain("max-age=31536000");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-frame-options"]).toBe("SAMEORIGIN");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["x-powered-by"]).toBeUndefined();
  });

  test("kayıt sayfası canonical'lı ve indekslenir; giriş sayfası noindex", async ({ page }) => {
    await page.goto("/kayit");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "http://localhost:3100/kayit");
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", "http://localhost:3100/kayit");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /hesabınızı oluşturun/);
    await page.goto("/giris");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, follow");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "http://localhost:3100/giris");
  });
});
