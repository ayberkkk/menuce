import "server-only";
import type { z } from "zod";
import { hasBranchRole, isRestaurantAdmin, type TenantContext } from "@/server/auth/permissions";
import { withTenant } from "@/server/db/tenant";
import { ConflictError, NotFoundError, PermissionError, mapUnique } from "@/server/errors";
import { availabilitySchema, branchCreateSchema, branchInfoSchema, id as idSchema,
  branchUpdateSchema } from "@/lib/schemas";
import { publish } from "@/server/realtime/events";
import { copyMenu } from "./menu";
import { assertAdmin } from "./guards";

const SLUG_TAKEN = "Bu kısa ad başka bir şubede kullanılıyor";

export async function listBranches(ctx: TenantContext) {
  assertAdmin(ctx);
  return withTenant(ctx, (db) =>
    db.branch.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        slug: true,
        address: true,
        isActive: true,
        menu: { select: { id: true, name: true, _count: { select: { branches: true } } } },
        _count: {
          select: {
            tables: { where: { isActive: true } },
            memberships: true,
            checks: { where: { status: { in: ["OPEN", "BILL_REQUESTED"] } } },
          },
        },
      },
    }),
  );
}

export async function getBranch(ctx: TenantContext, branchId: string) {
  assertAdmin(ctx);
  const branch = await withTenant(ctx, (db) =>
    db.branch.findUnique({
      where: { id: branchId },
      select: {
        id: true,
        name: true,
        slug: true,
        address: true,
        phone: true,
        openingHours: true,
        wifiName: true,
        wifiPassword: true,
        qrOrdering: true,
        isActive: true,
        menu: {
          select: {
            id: true,
            name: true,
            branches: { select: { id: true, name: true }, orderBy: { name: "asc" } },
          },
        },
      },
    }),
  );
  if (!branch) throw new NotFoundError("Şube");
  return { ...branch, menuSharedWith: branch.menu.branches.filter((b) => b.id !== branch.id) };
}

export async function createBranch(ctx: TenantContext, input: z.input<typeof branchCreateSchema>) {
  assertAdmin(ctx);
  const data = branchCreateSchema.parse(input);
  return withTenant(ctx, async (db) => {
    const source = await db.menu.findUnique({ where: { id: data.menuId }, select: { id: true, name: true } });
    if (!source) throw new NotFoundError("Menü");
    const menuId =
      data.menuMode === "copy"
        ? (await copyMenu(db, ctx, source.id, `${source.name} (${data.name})`)).menu.id
        : source.id;
    return mapUnique(
      () =>
        db.branch.create({
          data: {
            restaurantId: ctx.restaurantId,
            name: data.name,
            slug: data.slug,
            address: data.address,
            menuId,
          },
          select: { id: true },
        }),
      SLUG_TAKEN,
    );
  });
}

export async function updateBranch(ctx: TenantContext, branchId: string, input: z.input<typeof branchUpdateSchema>) {
  assertAdmin(ctx);
  const data = branchUpdateSchema.parse(input);
  await withTenant(ctx, (db) =>
    mapUnique(async () => {
      const res = await db.branch.updateMany({ where: { id: branchId }, data });
      if (res.count === 0) throw new NotFoundError("Şube");
    }, SLUG_TAKEN),
  );
}

/** QR menüde gösterilen şube bilgileri (telefon, çalışma saatleri, Wi-Fi). */
export async function updateBranchInfo(ctx: TenantContext, branchId: string, input: z.input<typeof branchInfoSchema>) {
  assertAdmin(ctx);
  const data = branchInfoSchema.parse(input);
  await withTenant(ctx, async (db) => {
    const res = await db.branch.updateMany({ where: { id: branchId }, data });
    if (res.count === 0) throw new NotFoundError("Şube");
  });
}

export async function setBranchActive(ctx: TenantContext, branchId: string, isActive: boolean) {
  assertAdmin(ctx);
  await withTenant(ctx, async (db) => {
    if (!isActive) {
      const open = await db.check.count({
        where: { branchId, status: { in: ["OPEN", "BILL_REQUESTED"] } },
      });
      if (open > 0) throw new ConflictError("Şubede açık hesaplar var. Önce hesapları kapatın.");
    }
    const res = await db.branch.updateMany({ where: { id: branchId }, data: { isActive } });
    if (res.count === 0) throw new NotFoundError("Şube");
  });
}

/** Müşterinin masa QR'ından sipariş vermesini açar/kapatır. Kapatınca bekleyen istekler garsonda kalır. */
export async function setBranchQrOrdering(ctx: TenantContext, branchId: string, enabled: boolean) {
  assertAdmin(ctx);
  idSchema.parse(branchId);
  await withTenant(ctx, async (db) => {
    const res = await db.branch.updateMany({ where: { id: branchId }, data: { qrOrdering: enabled } });
    if (res.count === 0) throw new NotFoundError("Şube");
  });
}

/**
 * "Bu şubeye özel yap": şubenin kullandığı menünün kopyasını oluşturup şubeyi ona bağlar.
 * Şubenin stok durumları (tükendi/gizli) yeni ürünlere taşınır. Diğer şubeler etkilenmez.
 */
export async function makeBranchMenuOwn(ctx: TenantContext, branchId: string) {
  assertAdmin(ctx);
  return withTenant(ctx, async (db) => {
    const branch = await db.branch.findUnique({
      where: { id: branchId },
      select: { id: true, name: true, menu: { select: { id: true, name: true, _count: { select: { branches: true } } } } },
    });
    if (!branch) throw new NotFoundError("Şube");
    if (branch.menu._count.branches <= 1) {
      throw new ConflictError("Bu şubenin menüsü zaten yalnızca bu şubede kullanılıyor");
    }
    const { menu, itemIdMap } = await copyMenu(db, ctx, branch.menu.id, `${branch.menu.name} (${branch.name})`);

    const overrides = await db.branchItemOverride.findMany({ where: { branchId } });
    await db.branchItemOverride.deleteMany({ where: { branchId } });
    await db.branch.update({ where: { id: branchId }, data: { menuId: menu.id } });
    const moved = overrides
      .filter((o) => itemIdMap.has(o.menuItemId))
      .map((o) => ({
        restaurantId: ctx.restaurantId,
        branchId,
        menuItemId: itemIdMap.get(o.menuItemId)!,
        availability: o.availability,
        updatedById: o.updatedById,
      }));
    if (moved.length) await db.branchItemOverride.createMany({ data: moved });
    return { menuId: menu.id };
  });
}

/** Şubeyi var olan başka bir menüye bağlar. Eski menüye ait stok durumları silinir. */
export async function assignBranchMenu(ctx: TenantContext, branchId: string, menuId: string) {
  assertAdmin(ctx);
  await withTenant(ctx, async (db) => {
    const branch = await db.branch.findUnique({ where: { id: branchId }, select: { menuId: true } });
    const menu = await db.menu.findUnique({ where: { id: menuId }, select: { id: true } });
    if (!branch) throw new NotFoundError("Şube");
    if (!menu) throw new NotFoundError("Menü");
    if (branch.menuId === menuId) return;
    await db.branchItemOverride.deleteMany({ where: { branchId } });
    await db.branch.update({ where: { id: branchId }, data: { menuId } });
  });
}

// ───────────── Şube stok durumu (tükendi / gizli) ─────────────

/** Şubenin menüsü + her ürünün bu şubedeki durumu. Yönetici ve şubenin garsonları görebilir. */
export async function getBranchAvailability(ctx: TenantContext, branchId: string) {
  if (!isRestaurantAdmin(ctx) && !hasBranchRole(ctx, branchId, ["WAITER", "CASHIER"])) {
    throw new PermissionError();
  }
  return withTenant(ctx, async (db) => {
    const branch = await db.branch.findUnique({
      where: { id: branchId },
      select: {
        id: true,
        name: true,
        menu: {
          select: {
            id: true,
            name: true,
            categories: {
              orderBy: { sortOrder: "asc" },
              select: {
                id: true,
                name: true,
                items: {
                  orderBy: { sortOrder: "asc" },
                  select: { id: true, name: true, priceKurus: true, isVisible: true },
                },
              },
            },
          },
        },
        overrides: { select: { menuItemId: true, availability: true } },
      },
    });
    if (!branch) throw new NotFoundError("Şube");
    const status = new Map(branch.overrides.map((o) => [o.menuItemId, o.availability]));
    return {
      id: branch.id,
      name: branch.name,
      menu: {
        id: branch.menu.id,
        name: branch.menu.name,
        categories: branch.menu.categories.map((c) => ({
          ...c,
          items: c.items.map((i) => ({ ...i, availability: status.get(i.id) ?? null })),
        })),
      },
    };
  });
}

/**
 * Ürünün bu şubedeki durumunu ayarlar (null = normal).
 * Yönetici: tükendi/gizli. Garson: yalnızca tükendi ↔ normal (gizleme yöneticinin işi).
 */
export async function setItemAvailability(
  ctx: TenantContext,
  branchId: string,
  menuItemId: string,
  availability: z.input<typeof availabilitySchema>,
) {
  const value = availabilitySchema.parse(availability);
  const admin = isRestaurantAdmin(ctx);
  if (!admin && !hasBranchRole(ctx, branchId, ["WAITER"])) throw new PermissionError();

  await withTenant(ctx, async (db) => {
    const branch = await db.branch.findUnique({ where: { id: branchId }, select: { menuId: true } });
    if (!branch) throw new NotFoundError("Şube");
    const item = await db.menuItem.findUnique({
      where: { id: menuItemId },
      select: { category: { select: { menuId: true } } },
    });
    if (!item || item.category.menuId !== branch.menuId) throw new NotFoundError("Ürün");

    const key = { branchId_menuItemId: { branchId, menuItemId } };
    if (!admin) {
      const current = await db.branchItemOverride.findUnique({ where: key, select: { availability: true } });
      if (value === "HIDDEN" || current?.availability === "HIDDEN") {
        throw new PermissionError("Ürünü gizleme/gösterme yalnızca yöneticinin yetkisinde");
      }
    }
    if (value === null) {
      await db.branchItemOverride.deleteMany({ where: { branchId, menuItemId } });
    } else {
      await db.branchItemOverride.upsert({
        where: key,
        create: { restaurantId: ctx.restaurantId, branchId, menuItemId, availability: value, updatedById: ctx.userId },
        update: { availability: value, updatedById: ctx.userId },
      });
    }
    // Garson ekranları "tükendi" bilgisini canlı alır
    await publish(db, { t: "availability.changed", r: ctx.restaurantId, b: branchId });
  });
}
