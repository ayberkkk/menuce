import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";

/** seed.ts'in yazdığı kimlikler (kurulum projesinden sonra okunur). */
export function seedData() {
  return JSON.parse(readFileSync("tests/e2e/.data.json", "utf8")) as {
    password: string;
    a: {
      slug: string;
      name: string;
      branchId: string;
      branchSlug: string;
      soldOutItem: string;
      item: { id: string; name: string; priceKurus: number };
      table: { id: string; name: string; qrToken: string };
      users: { admin: string; waiter: string; cashier: string; kitchen: string };
    };
    b: { slug: string; branchId: string; users: { admin: string; waiter: string; kitchen: string } };
  };
}

export async function login(page: Page, email: string, password: string) {
  await page.goto("/giris");
  await page.getByLabel("E-posta").fill(email);
  await page.getByLabel("Şifre", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/giris"));
}
