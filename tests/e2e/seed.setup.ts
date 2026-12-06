import { execSync } from "node:child_process";
import { test as setup } from "@playwright/test";

/** Her koşudan önce test veritabanını sıfırlar ve tohumlar (bkz. seed.ts). */
setup("veritabanını kur", async () => {
  setup.setTimeout(120_000);
  execSync("npx tsx --env-file=.env.test tests/e2e/seed.ts", { stdio: "pipe" });
});
