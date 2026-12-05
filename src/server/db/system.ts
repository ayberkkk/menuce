import "server-only";
import type { ITXClientDenyList } from "@prisma/client/runtime/client";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "./client";
import type { TxOptions } from "./tenant";

/**
 * RLS'i atlayan, restoranlar arası erişim. YALNIZCA şu yerlerde kullanılır
 * (ESLint ile sınırlandırılmıştır):
 *   - src/server/auth/**            → giriş, oturum yükleme (restoran henüz bilinmiyor)
 *   - src/server/services/platform/** → süper yönetici işlemleri (requireSuperAdmin sonrası)
 *   - src/server/services/public/**   → QR menü slug → restoran çözümlemesi
 */
export type SystemDb = Omit<PrismaClient, ITXClientDenyList>;

export async function withSystem<T>(
  fn: (db: SystemDb) => Promise<T>,
  options?: TxOptions,
): Promise<T> {
  return getPrisma().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.bypass_rls', 'on', true)`;
    return fn(tx);
  }, options);
}
