import { execSync } from "node:child_process";
import { config as loadEnv } from "dotenv";
import { Client } from "pg";

/**
 * Test veritabanını sıfırdan kurar: şemayı düşürür ve migration'ları uygular.
 * Güvenlik: yalnızca adı "_test" ile biten veritabanında çalışır.
 */
export default async function setup() {
  const env = loadEnv({ path: ".env.test", quiet: true }).parsed ?? {};
  const url = env.DATABASE_URL;
  if (!url) throw new Error(".env.test içinde DATABASE_URL yok");
  const dbName = new URL(url).pathname.replace(/^\//, "");
  if (!dbName.endsWith("_test")) {
    throw new Error(`Test veritabanı adı "_test" ile bitmeli, bulundu: ${dbName}`);
  }

  const client = new Client({ connectionString: url });
  await client.connect();
  await client.query("DROP SCHEMA IF EXISTS public CASCADE");
  await client.query("CREATE SCHEMA public");
  await client.end();

  execSync("npx prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  });
}
