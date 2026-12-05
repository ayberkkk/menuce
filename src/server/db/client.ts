import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

/**
 * Ham Prisma istemcisi. Uygulama rolü (menuce_app) ile bağlanır, RLS'e tabidir.
 *
 * BU DOSYAYI DOĞRUDAN KULLANMAYIN. Veriye yalnızca şunlar üzerinden erişilir:
 *   - withTenant(ctx, fn)  → src/server/db/tenant.ts
 *   - withSystem(fn)       → src/server/db/system.ts
 * Kural ESLint (no-restricted-imports) ile zorunlu tutulur.
 */

const globalForPrisma = globalThis as unknown as { menucePrisma?: PrismaClient };

function createClient() {
  const connectionString = process.env.APP_DATABASE_URL;
  if (!connectionString) {
    throw new Error("APP_DATABASE_URL tanımlı değil");
  }
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

/** İlk kullanımda oluşturulur (derleme sırasında bağlantı adresi gerekmez). */
export function getPrisma(): PrismaClient {
  globalForPrisma.menucePrisma ??= createClient();
  return globalForPrisma.menucePrisma;
}
