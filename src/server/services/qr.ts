import "server-only";
import type { TenantContext } from "@/server/auth/permissions";
import { withTenant } from "@/server/db/tenant";
import { NotFoundError } from "@/server/errors";
import { assertAdmin } from "./guards";

export interface BranchQrInfo {
  restaurantName: string;
  restaurantSlug: string;
  primaryColor: string;
  branchName: string;
  branchSlug: string;
  branchActive: boolean;
  /** Şubede QR'dan sipariş açık mı (açıksa masa kartları masaya özel QR taşır) */
  qrOrdering: boolean;
  tables: { id: string; name: string; token: string }[];
}

/** QR kod / masa kartı için şube bilgisi. Yalnızca restoran yöneticisi. */
export async function getBranchQrInfo(ctx: TenantContext, branchId: string): Promise<BranchQrInfo> {
  assertAdmin(ctx);
  return withTenant(ctx, async (db) => {
    const branch = await db.branch.findFirst({
      where: { id: branchId },
      select: {
        name: true,
        slug: true,
        isActive: true,
        qrOrdering: true,
        restaurant: { select: { name: true, slug: true, primaryColor: true } },
        tables: { where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, qrToken: true } },
      },
    });
    if (!branch) throw new NotFoundError("Şube");
    return {
      restaurantName: branch.restaurant.name,
      restaurantSlug: branch.restaurant.slug,
      primaryColor: branch.restaurant.primaryColor,
      branchName: branch.name,
      branchSlug: branch.slug,
      branchActive: branch.isActive,
      qrOrdering: branch.qrOrdering,
      tables: branch.tables.map((t) => ({ id: t.id, name: t.name, token: t.qrToken })),
    };
  });
}
