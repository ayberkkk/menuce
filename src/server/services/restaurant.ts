import "server-only";
import type { z } from "zod";
import type { TenantContext } from "@/server/auth/permissions";
import { withTenant } from "@/server/db/tenant";
import { NotFoundError } from "@/server/errors";
import { deleteImage } from "@/server/storage/images";
import { restaurantSettingsSchema } from "@/lib/schemas";
import { assertAdmin } from "./guards";

/** Restoran yöneticisinin kendi restoranı: ayarlar ve gösterge paneli. */

export async function getRestaurantSettings(ctx: TenantContext) {
  assertAdmin(ctx);
  const r = await withTenant(ctx, (db) =>
    db.restaurant.findUnique({
      where: { id: ctx.restaurantId },
      select: { id: true, name: true, slug: true, logoPath: true, primaryColor: true, accentColor: true },
    }),
  );
  if (!r) throw new NotFoundError("Restoran");
  return r;
}

export async function updateRestaurantSettings(
  ctx: TenantContext,
  input: z.input<typeof restaurantSettingsSchema>,
) {
  assertAdmin(ctx);
  const data = restaurantSettingsSchema.parse(input);
  await withTenant(ctx, (db) => db.restaurant.update({ where: { id: ctx.restaurantId }, data }));
}

export async function setRestaurantLogo(ctx: TenantContext, logoPath: string | null) {
  assertAdmin(ctx);
  const old = await withTenant(ctx, async (db) => {
    const r = await db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: { logoPath: true } });
    await db.restaurant.update({ where: { id: ctx.restaurantId }, data: { logoPath } });
    return r?.logoPath ?? null;
  });
  if (old && old !== logoPath) await deleteImage(old);
}

export async function getDashboard(ctx: TenantContext) {
  assertAdmin(ctx);
  return withTenant(ctx, async (db) => {
    const [branches, menus, items, staff, tables, openChecks] = await Promise.all([
      db.branch.findMany({
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          isActive: true,
          menu: { select: { name: true } },
          _count: { select: { tables: true } },
        },
      }),
      db.menu.count(),
      db.menuItem.count(),
      db.user.count({ where: { restaurantId: ctx.restaurantId, isActive: true } }),
      db.table.count({ where: { isActive: true } }),
      db.check.groupBy({
        by: ["branchId"],
        where: { status: { in: ["OPEN", "BILL_REQUESTED"] } },
        _count: { _all: true },
      }),
    ]);
    const openByBranch = new Map(openChecks.map((c) => [c.branchId, c._count._all]));
    return {
      counts: { branches: branches.length, menus, items, staff, tables },
      branches: branches.map((b) => ({ ...b, openChecks: openByBranch.get(b.id) ?? 0 })),
    };
  });
}
