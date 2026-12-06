import { defineConfig, devices } from "@playwright/test";
import { config as loadEnv } from "dotenv";

/**
 * Uçtan uca testler (tests/e2e): gerçek tarayıcı, gerçek sunucu, test veritabanı.
 *
 * - Sunucu: `next build` + `next start`, 3100 portunda, ayrı derleme klasörü (.next-e2e).
 *   Çalışan dev sunucusuna (3000) ve dev veritabanına dokunmaz.
 * - Veritabanı: .env.test'teki "_test" veritabanı; "kurulum" projesi her koşuda sıfırlayıp tohumlar.
 * - Tarayıcı: makinedeki Google Chrome (ayrı tarayıcı indirmez). CI'da `npx playwright install chromium`
 *   ile kurulup E2E_CHANNEL boş bırakılabilir.
 */
const testEnv = loadEnv({ path: ".env.test", quiet: true }).parsed ?? {};
const PORT = 3100;
const BASE = `http://localhost:${PORT}`;
const channel = process.env.E2E_CHANNEL ?? "chrome";

export default defineConfig({
  testDir: "tests/e2e",
  // Testler aynı veritabanını paylaşır ve bir akışın adımlarını sırayla yürütür
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: BASE,
    locale: "tr-TR",
    timezoneId: "Europe/Istanbul",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "kurulum", testMatch: /seed\.setup\.ts/ },
    {
      name: "masaüstü",
      dependencies: ["kurulum"],
      testIgnore: /seed\.setup\.ts/,
      use: { ...devices["Desktop Chrome"], channel: channel || undefined },
    },
  ],
  webServer: {
    // Veritabanı her koşuda yeniden tohumlanır; önceki koşunun menü önbelleği (eski kimlikler) silinir
    command: `node -e "require('fs').rmSync('.next-e2e/cache',{recursive:true,force:true})" && npx next build && npx next start -p ${PORT}`,
    url: `${BASE}/robots.txt`,
    timeout: 300_000,
    reuseExistingServer: !process.env.CI,
    stdout: "ignore",
    stderr: "pipe",
    env: {
      ...testEnv,
      NEXT_DIST_DIR: ".next-e2e",
      AUTH_URL: BASE,
      AUTH_TRUST_HOST: "true",
      PUBLIC_BASE_URL: BASE,
      UPLOAD_DIR: "./data/e2e-uploads",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
