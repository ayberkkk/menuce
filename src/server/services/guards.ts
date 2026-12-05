import "server-only";
import { isRestaurantAdmin, type AuthContext, type TenantContext } from "@/server/auth/permissions";
import { PermissionError } from "@/server/errors";

/**
 * Servis içi yetki kontrolleri (derinlemesine savunma). Action/sayfa katmanı zaten
 * require* ile kontrol eder; servis yine de kendisi doğrular.
 */
export function assertAdmin(ctx: AuthContext): asserts ctx is TenantContext {
  if (!isRestaurantAdmin(ctx)) throw new PermissionError();
}

export function assertSuperAdmin(ctx: AuthContext): void {
  if (!ctx.isSuperAdmin) throw new PermissionError();
}
