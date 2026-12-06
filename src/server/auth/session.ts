import "server-only";
import { cache } from "react";
import { redirect, notFound } from "next/navigation";
import { auth } from "@/auth";
import { withTenant } from "@/server/db/tenant";
import { loadAuthContext } from "./context";
import {
  hasBranchRole,
  isRestaurantAdmin,
  isSubscriptionExpired,
  isTenantContext,
  type AuthContext,
  type BranchRole,
  type TenantContext,
} from "./permissions";

/**
 * Data Access Layer girişi. Her sayfa, server action ve route handler veriye
 * dokunmadan önce buradaki require* fonksiyonlarından birini çağırır.
 * Yetkisiz erişimde /yetkisiz sayfasına yönlendirilir (sayfa ve server action'larda çalışır).
 */

/** İstek başına bir kez: oturum → güncel AuthContext (veya null). */
export const getAuthContext = cache(async (): Promise<AuthContext | null> => {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return null;
  return loadAuthContext(userId, session.sessionVersion);
});

export async function requireAuth(): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/giris");
  return ctx;
}

export async function requireSuperAdmin(): Promise<AuthContext> {
  const ctx = await requireAuth();
  if (!ctx.isSuperAdmin) redirect("/yetkisiz");
  return ctx;
}

/** Restoran kullanıcısı; aboneliği (deneme veya aylık) bittiyse paneller yerine /abonelik açılır. */
export async function requireTenant(): Promise<TenantContext> {
  const ctx = await requireTenantAnyStatus();
  if (isSubscriptionExpired(ctx)) redirect("/abonelik");
  return ctx;
}

/** Abonelik durumuna bakmadan restoran kullanıcısı (yalnızca /abonelik sayfası için). */
export async function requireTenantAnyStatus(): Promise<TenantContext> {
  const ctx = await requireAuth();
  if (!isTenantContext(ctx)) redirect("/yetkisiz");
  return ctx;
}

export async function requireRestaurantAdmin(): Promise<TenantContext> {
  const ctx = await requireTenant();
  if (!isRestaurantAdmin(ctx)) redirect("/yetkisiz");
  return ctx;
}

export interface BranchAccess {
  ctx: TenantContext;
  branch: { id: string; name: string; slug: string };
}

/**
 * Şube ekranları için: şube bu restorana ait ve aktif mi, kullanıcının o şubede
 * istenen rollerden biri var mı? Başka restoranın şubesi 404 döner (varlığı sızdırılmaz).
 */
export async function requireBranchRole(
  branchId: string,
  anyOf: BranchRole[],
): Promise<BranchAccess> {
  const ctx = await requireTenant();
  const branch = await findActiveBranch(ctx, branchId);
  if (!branch) notFound();
  if (!hasBranchRole(ctx, branch.id, anyOf)) redirect("/yetkisiz");
  return { ctx, branch };
}

export function findActiveBranch(ctx: TenantContext, branchId: string) {
  return withTenant(ctx, (db) =>
    db.branch.findFirst({
      where: { id: branchId, isActive: true },
      select: { id: true, name: true, slug: true },
    }),
  );
}
