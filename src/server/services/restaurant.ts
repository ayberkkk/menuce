import "server-only";
import type { z } from "zod";
import type { TenantContext } from "@/server/auth/permissions";
import { withTenant } from "@/server/db/tenant";
import { NotFoundError } from "@/server/errors";
import { deleteImage } from "@/server/storage/images";
import { appearanceSchema, restaurantSettingsSchema } from "@/lib/schemas";
import { getPublicMenu } from "./public/menu";
import { assertAdmin } from "./guards";

/** Restoran yöneticisinin kendi restoranı: ayarlar ve gösterge paneli. */

export async function getRestaurantSettings(ctx: TenantContext) {
  assertAdmin(ctx);
  const r = await withTenant(ctx, (db) =>
    db.restaurant.findUnique({
      where: { id: ctx.restaurantId },
      select: { id: true, name: true, slug: true, logoPath: true, primaryColor: true, accentColor: true, trialEndsAt: true, paidUntil: true, menuLanguages: true },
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

/** Logo veya kapak görselini değiştirir; eski dosyayı siler. */
export async function setRestaurantImage(ctx: TenantContext, kind: "logo" | "cover", path: string | null) {
  assertAdmin(ctx);
  const field = kind === "logo" ? "logoPath" : "coverPath";
  const old = await withTenant(ctx, async (db) => {
    const r = await db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: { logoPath: true, coverPath: true } });
    if (!r) throw new NotFoundError("Restoran");
    await db.restaurant.update({ where: { id: ctx.restaurantId }, data: { [field]: path } });
    return r[field];
  });
  if (old && old !== path) await deleteImage(old);
}

// ───────────── QR menü görünümü ─────────────

const APPEARANCE_SELECT = {
  name: true,
  slug: true,
  logoPath: true,
  coverPath: true,
  primaryColor: true,
  accentColor: true,
  menuTheme: true,
  menuLayout: true,
  menuCorners: true,
  welcomeText: true,
  instagram: true,
  googleReviewUrl: true,
  yemeksepetiUrl: true,
  getirUrl: true,
  trendyolUrl: true,
  menuLanguages: true,
} as const;

/**
 * Görünüm sayfası: restoranın görünüm ayarları + önizleme için ilk aktif şubenin gerçek menüsü
 * (şube yoksa önizleme örnek veriyle çizilir) + şube bilgilerinin doluluğu.
 */
export async function getAppearance(ctx: TenantContext) {
  assertAdmin(ctx);
  const data = await withTenant(ctx, async (db) => {
    const restaurant = await db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: APPEARANCE_SELECT });
    const branches = await db.branch.findMany({
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        isActive: true,
        phone: true,
        openingHours: true,
        wifiName: true,
        address: true,
        menu: { select: { id: true, name: true } },
      },
    });
    // Önizlenen şubenin menüsündeki tüm kategoriler (görsel eklemek için; boş/gizli olanlar dahil)
    const first = branches.find((b) => b.isActive);
    const categories = first
      ? await db.category.findMany({
          where: { menuId: first.menu.id },
          orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
          select: { id: true, name: true, imagePath: true, isVisible: true, _count: { select: { items: true } } },
        })
      : [];
    return { restaurant, branches, categories };
  });
  if (!data.restaurant) throw new NotFoundError("Restoran");
  const first = data.branches.find((b) => b.isActive);
  const preview = first ? await getPublicMenu({ restaurantId: ctx.restaurantId, branchId: first.id }) : null;
  return {
    restaurant: data.restaurant,
    branches: data.branches,
    previewBranch: first ? { id: first.id, name: first.name, menu: first.menu } : null,
    categories: data.categories,
    preview,
  };
}

export async function updateAppearance(ctx: TenantContext, input: z.input<typeof appearanceSchema>) {
  assertAdmin(ctx);
  const data = appearanceSchema.parse(input);
  await withTenant(ctx, (db) => db.restaurant.update({ where: { id: ctx.restaurantId }, data }));
}

export async function getDashboard(ctx: TenantContext) {
  assertAdmin(ctx);
  return withTenant(ctx, async (db) => {
    // Transaction tek bağlantı kullanır: sorgular sırayla çalışmalı (paralel değil)
    const branches = await db.branch.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        isActive: true,
        menu: { select: { name: true } },
        _count: { select: { tables: true } },
      },
    });
    const menus = await db.menu.count();
    const items = await db.menuItem.count();
    const staff = await db.user.count({ where: { restaurantId: ctx.restaurantId, isActive: true } });
    const tables = await db.table.count({ where: { isActive: true } });
    const openChecks = await db.check.groupBy({
      by: ["branchId"],
      where: { status: { in: ["OPEN", "BILL_REQUESTED"] } },
      _count: { _all: true },
    });
    const openByBranch = new Map(openChecks.map((c) => [c.branchId, c._count._all]));
    return {
      counts: { branches: branches.length, menus, items, staff, tables },
      branches: branches.map((b) => ({ ...b, openChecks: openByBranch.get(b.id) ?? 0 })),
    };
  });
}
