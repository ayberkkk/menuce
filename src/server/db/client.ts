import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "@/generated/prisma/client";

/**
 * Ham Prisma istemcisi. Uygulama rolü (menuce_app) ile bağlanır, RLS'e tabidir.
 *
 * BU DOSYAYI DOĞRUDAN KULLANMAYIN. Veriye yalnızca şunlar üzerinden erişilir:
 *   - withTenant(ctx, fn)  → src/server/db/tenant.ts
 *   - withSystem(fn)       → src/server/db/system.ts
 * Kural ESLint (no-restricted-imports) ile zorunlu tutulur.
 */

const globalForPrisma = globalThis as unknown as { menucePrisma?: PrismaClient; menucePrismaSchema?: string };

/**
 * Şemanın parmak izi (modeller + alanlar). Geliştirmede `prisma generate` sonrası modül yeniden yüklenir
 * ama eski istemci globalThis'te kalır; parmak izi değiştiyse yeni şemayla yeni istemci açılır.
 * Next.js sunucu kodunun birden fazla kopyasını yükleyebildiği için sınıf karşılaştırması kullanılmaz.
 */
const SCHEMA_KEY = JSON.stringify(
  Object.entries(Prisma)
    .filter(([k]) => k.endsWith("ScalarFieldEnum"))
    .map(([k, v]) => [k, Object.keys(v as object)]),
);

function createClient() {
  const connectionString = process.env.APP_DATABASE_URL;
  if (!connectionString) {
    throw new Error("APP_DATABASE_URL tanımlı değil");
  }
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

/** İlk kullanımda oluşturulur (derleme sırasında bağlantı adresi gerekmez). */
export function getPrisma(): PrismaClient {
  if (globalForPrisma.menucePrismaSchema !== SCHEMA_KEY) {
    // Eski istemci kapatılmaz: o anda süren bir sorgu olabilir; yalnızca geliştirmede olur
    globalForPrisma.menucePrisma = undefined;
    globalForPrisma.menucePrismaSchema = SCHEMA_KEY;
  }
  globalForPrisma.menucePrisma ??= createClient();
  return globalForPrisma.menucePrisma;
}
