import "dotenv/config";
import { defineConfig, env } from "prisma/config";

// CLI (migrate, seed) sahip rolüyle (DATABASE_URL) çalışır.
// Uygulama çalışma anında APP_DATABASE_URL (menuce_app, RLS'e tabi) kullanır: src/server/db/client.ts
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
