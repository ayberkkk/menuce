import path from "node:path";
import { config as loadEnv } from "dotenv";
import { defineConfig } from "vitest/config";

const testEnv = loadEnv({ path: ".env.test", quiet: true }).parsed ?? {};

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      "server-only": path.resolve(__dirname, "tests/helpers/server-only-stub.ts"),
    },
  },
  test: {
    env: { ...testEnv, NODE_ENV: "test" },
    globalSetup: ["tests/helpers/global-setup.ts"],
    // Uçtan uca testleri Playwright çalıştırır (npm run test:e2e)
    exclude: ["**/node_modules/**", "tests/e2e/**"],
    // Testler aynı veritabanını paylaşır
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
