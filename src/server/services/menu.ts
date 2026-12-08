import "server-only";
import { randomUUID } from "node:crypto";
import type { z } from "zod";
import type { TenantContext } from "@/server/auth/permissions";
import { withTenant, type TenantDb } from "@/server/db/tenant";
import { ConflictError, NotFoundError, ValidationError } from "@/server/errors";
import { deleteImage } from "@/server/storage/images";
import {
  categoryCreateSchema,
  categoryUpdateSchema,
  menuCreateSchema,
  menuItemCreateSchema,
  menuItemUpdateSchema,
  menuRenameSchema,
  reorderSchema,
} from "@/lib/schemas";
import type { Prisma } from "@/generated/prisma/client";
import { CAMPAIGN_SELECT } from "@/lib/campaign";
import { writeAudit } from "./audit";
import { assertAdmin } from "./guards";

/**
 * Menü yönetimi: menü → kategori → ürün.
 * Aynı menüyü kullanan şubeler aynı Menu kaydını paylaşır; değişiklik hepsine yansır.
 */

// ───────────── Okuma ─────────────

export async function listMenus(ctx: TenantContext) {
  assertAdmin(ctx);
  return withTenant(ctx, (db) =>
    db.menu.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        copiedFromId: true,
        branches: { select: { id: true, name: true, isActive: true }, orderBy: { name: "asc" } },
        _count: { select: { categories: true } },
        categories: { select: { _count: { select: { items: true } } } },
      },
    }),
  ).then((menus) =>
    menus.map(({ categories, ...m }) => ({
      ...m,
      itemCount: categories.reduce((n, c) => n + c._count.items, 0),
    })),
  );
}

export async function getMenuForEditor(ctx: TenantContext, menuId: string) {
  assertAdmin(ctx);
  const menu = await withTenant(ctx, (db) =>
    db.menu.findUnique({
      where: { id: menuId },
      select: {
        id: true,
        name: true,
        branches: { select: { id: true, name: true }, orderBy: { name: "asc" } },
        categories: {
          orderBy: { sortOrder: "asc" },
          select: {
            id: true,
            name: true,
            isVisible: true,
            sortOrder: true,
            imagePath: true,
            items: {
              orderBy: { sortOrder: "asc" },
              select: {
                id: true,
                name: true,
                description: true,
                priceKurus: true,
                imagePath: true,
                allergens: true,
                tags: true,
                isVisible: true,
                sortOrder: true,
                translations: true,
                ...CAMPAIGN_SELECT,
              },
            },
            translations: true,
          },
        },
      },
    }),
  );
  if (!menu) throw new NotFoundError("Menü");
  return menu;
}

export type MenuEditorData = Awaited<ReturnType<typeof getMenuForEditor>>;

// ───────────── Menü ─────────────

export async function createMenu(ctx: TenantContext, input: z.input<typeof menuCreateSchema>) {
  assertAdmin(ctx);
  const data = menuCreateSchema.parse(input);
  return withTenant(ctx, async (db) => {
    if (data.copyFromMenuId) {
      const { menu } = await copyMenu(db, ctx, data.copyFromMenuId, data.name);
      return menu;
    }
    return db.menu.create({ data: { restaurantId: ctx.restaurantId, name: data.name }, select: { id: true, name: true } });
  });
}

export async function renameMenu(ctx: TenantContext, menuId: string, input: z.input<typeof menuRenameSchema>) {
  assertAdmin(ctx);
  const data = menuRenameSchema.parse(input);
  return withTenant(ctx, async (db) => {
    const res = await db.menu.updateMany({ where: { id: menuId }, data: { name: data.name } });
    if (res.count === 0) throw new NotFoundError("Menü");
  });
}

export async function deleteMenu(ctx: TenantContext, menuId: string) {
  assertAdmin(ctx);
  const images = await withTenant(ctx, async (db) => {
    const menu = await db.menu.findUnique({
      where: { id: menuId },
      select: { _count: { select: { branches: true } } },
    });
    if (!menu) throw new NotFoundError("Menü");
    if (menu._count.branches > 0) {
      throw new ConflictError("Bu menüyü kullanan şubeler var. Önce şubeleri başka menüye bağlayın.");
    }
    const items = await db.menuItem.findMany({
      where: { category: { menuId } },
      select: { imagePath: true },
    });
    const cats = await db.category.findMany({ where: { menuId }, select: { imagePath: true } });
    await db.menu.delete({ where: { id: menuId } });
    return orphanedImages(db, [...items.map((i) => i.imagePath), ...cats.map((c) => c.imagePath)]);
  });
  await Promise.all(images.map(deleteImage));
}

/**
 * Menünün tam kopyasını oluşturur (kategoriler + ürünler). Görseller dosya olarak
 * kopyalanmaz, aynı yolu paylaşır. Eski ürün id → yeni ürün id eşlemesini döndürür
 * (şube stok durumlarını taşımak için).
 */
export async function copyMenu(db: TenantDb, ctx: TenantContext, sourceMenuId: string, name: string) {
  const source = await db.menu.findUnique({
    where: { id: sourceMenuId },
    select: {
      id: true,
      categories: {
        orderBy: { sortOrder: "asc" },
        select: {
          name: true,
          sortOrder: true,
          isVisible: true,
          imagePath: true,
          items: {
            orderBy: { sortOrder: "asc" },
            select: {
              id: true,
              name: true,
              description: true,
              priceKurus: true,
              imagePath: true,
              allergens: true,
              tags: true,
              isVisible: true,
              sortOrder: true,
              translations: true,
              ...CAMPAIGN_SELECT,
            },
          },
          translations: true,
        },
      },
    },
  });
  if (!source) throw new NotFoundError("Kaynak menü");

  const menu = await db.menu.create({
    data: { restaurantId: ctx.restaurantId, name, copiedFromId: source.id },
    select: { id: true, name: true },
  });

  const itemIdMap = new Map<string, string>();
  const categories: {
    id: string;
    restaurantId: string;
    menuId: string;
    name: string;
    sortOrder: number;
    isVisible: boolean;
    imagePath: string | null;
    translations: Prisma.InputJsonValue;
  }[] = [];
  const items: {
    id: string;
    restaurantId: string;
    categoryId: string;
    name: string;
    description: string | null;
    priceKurus: number;
    imagePath: string | null;
    allergens: string[];
    tags: string[];
    isVisible: boolean;
    sortOrder: number;
    translations: Prisma.InputJsonValue;
    campaignLabel: string | null;
    campaignPriceKurus: number | null;
    campaignDays: number[];
    campaignStart: number | null;
    campaignEnd: number | null;
    campaignOnly: boolean;
  }[] = [];

  for (const c of source.categories) {
    const categoryId = randomUUID();
    categories.push({
      id: categoryId,
      restaurantId: ctx.restaurantId,
      menuId: menu.id,
      name: c.name,
      sortOrder: c.sortOrder,
      isVisible: c.isVisible,
      imagePath: c.imagePath,
      translations: (c.translations ?? {}) as Prisma.InputJsonValue,
    });
    for (const { id: oldId, translations, ...item } of c.items) {
      const newId = randomUUID();
      itemIdMap.set(oldId, newId);
      items.push({
        ...item,
        translations: (translations ?? {}) as Prisma.InputJsonValue,
        id: newId,
        restaurantId: ctx.restaurantId,
        categoryId,
      });
    }
  }
  if (categories.length) await db.category.createMany({ data: categories });
  if (items.length) await db.menuItem.createMany({ data: items });

  await writeAudit(db, ctx, {
    action: "MENU_COPY",
    entityType: "Menu",
    entityId: menu.id,
    before: { sourceMenuId: source.id },
    after: { name, categories: categories.length, items: items.length },
  });

  return { menu, itemIdMap };
}

// ───────────── Kategori ─────────────

export async function createCategory(ctx: TenantContext, input: z.input<typeof categoryCreateSchema>) {
  assertAdmin(ctx);
  const data = categoryCreateSchema.parse(input);
  return withTenant(ctx, async (db) => {
    const menu = await db.menu.findUnique({ where: { id: data.menuId }, select: { id: true } });
    if (!menu) throw new NotFoundError("Menü");
    const last = await db.category.aggregate({ where: { menuId: menu.id }, _max: { sortOrder: true } });
    return db.category.create({
      data: { restaurantId: ctx.restaurantId, menuId: menu.id, name: data.name, sortOrder: (last._max.sortOrder ?? -1) + 1 },
      select: { id: true },
    });
  });
}

export async function updateCategory(
  ctx: TenantContext,
  categoryId: string,
  input: z.input<typeof categoryUpdateSchema>,
) {
  assertAdmin(ctx);
  const data = categoryUpdateSchema.parse(input);
  return withTenant(ctx, async (db) => {
    const res = await db.category.updateMany({ where: { id: categoryId }, data });
    if (res.count === 0) throw new NotFoundError("Kategori");
  });
}

export async function deleteCategory(ctx: TenantContext, categoryId: string) {
  assertAdmin(ctx);
  const images = await withTenant(ctx, async (db) => {
    const category = await db.category.findUnique({
      where: { id: categoryId },
      select: { imagePath: true, items: { select: { imagePath: true } } },
    });
    if (!category) throw new NotFoundError("Kategori");
    await db.category.delete({ where: { id: categoryId } });
    return orphanedImages(db, [category.imagePath, ...category.items.map((i) => i.imagePath)]);
  });
  await Promise.all(images.map(deleteImage));
}

export async function reorderCategories(ctx: TenantContext, input: z.input<typeof reorderSchema>) {
  assertAdmin(ctx);
  const { parentId: menuId, orderedIds } = reorderSchema.parse(input);
  await withTenant(ctx, async (db) => {
    const existing = await db.category.findMany({ where: { menuId }, select: { id: true } });
    assertSameSet(existing.map((c) => c.id), orderedIds);
    for (const [i, id] of orderedIds.entries()) {
      await db.category.updateMany({ where: { id }, data: { sortOrder: i } });
    }
  });
}

// ───────────── Ürün ─────────────

export async function createMenuItem(ctx: TenantContext, input: z.input<typeof menuItemCreateSchema>) {
  assertAdmin(ctx);
  const { categoryId, ...data } = menuItemCreateSchema.parse(input);
  return withTenant(ctx, async (db) => {
    const category = await db.category.findUnique({ where: { id: categoryId }, select: { id: true } });
    if (!category) throw new NotFoundError("Kategori");
    const last = await db.menuItem.aggregate({ where: { categoryId }, _max: { sortOrder: true } });
    return db.menuItem.create({
      data: { ...data, restaurantId: ctx.restaurantId, categoryId, sortOrder: (last._max.sortOrder ?? -1) + 1 },
      select: { id: true },
    });
  });
}

export async function updateMenuItem(
  ctx: TenantContext,
  itemId: string,
  input: z.input<typeof menuItemUpdateSchema>,
) {
  assertAdmin(ctx);
  const data = menuItemUpdateSchema.parse(input);
  await withTenant(ctx, async (db) => {
    const before = await db.menuItem.findUnique({
      where: { id: itemId },
      select: { id: true, name: true, priceKurus: true, campaignPriceKurus: true, category: { select: { menuId: true } } },
    });
    if (!before) throw new NotFoundError("Ürün");
    // Yalnızca biri gönderildiyse kayıttaki diğeriyle karşılaştır
    const price = data.priceKurus ?? before.priceKurus;
    const campaignPrice = data.campaignPriceKurus !== undefined ? data.campaignPriceKurus : before.campaignPriceKurus;
    if (campaignPrice !== null && campaignPrice >= price) {
      throw new ValidationError("Fırsat fiyatı normal fiyattan düşük olmalı");
    }
    await db.menuItem.update({ where: { id: itemId }, data });
    if (data.priceKurus !== undefined && data.priceKurus !== before.priceKurus) {
      await writeAudit(db, ctx, {
        action: "PRICE_CHANGE",
        entityType: "MenuItem",
        entityId: itemId,
        before: { name: before.name, priceKurus: before.priceKurus, menuId: before.category.menuId },
        after: { priceKurus: data.priceKurus },
      });
    }
  });
}

/** Ürünü aynı menüdeki başka bir kategoriye taşır (sona ekler). */
export async function moveMenuItem(ctx: TenantContext, itemId: string, targetCategoryId: string) {
  assertAdmin(ctx);
  await withTenant(ctx, async (db) => {
    const item = await db.menuItem.findUnique({
      where: { id: itemId },
      select: { categoryId: true, category: { select: { menuId: true } } },
    });
    if (!item) throw new NotFoundError("Ürün");
    const target = await db.category.findUnique({ where: { id: targetCategoryId }, select: { menuId: true } });
    if (!target) throw new NotFoundError("Kategori");
    if (target.menuId !== item.category.menuId) {
      throw new ValidationError("Ürün yalnızca aynı menüdeki bir kategoriye taşınabilir");
    }
    if (item.categoryId === targetCategoryId) return;
    const last = await db.menuItem.aggregate({ where: { categoryId: targetCategoryId }, _max: { sortOrder: true } });
    await db.menuItem.update({
      where: { id: itemId },
      data: { categoryId: targetCategoryId, sortOrder: (last._max.sortOrder ?? -1) + 1 },
    });
  });
}

export async function reorderMenuItems(ctx: TenantContext, input: z.input<typeof reorderSchema>) {
  assertAdmin(ctx);
  const { parentId: categoryId, orderedIds } = reorderSchema.parse(input);
  await withTenant(ctx, async (db) => {
    const existing = await db.menuItem.findMany({ where: { categoryId }, select: { id: true } });
    assertSameSet(existing.map((c) => c.id), orderedIds);
    for (const [i, id] of orderedIds.entries()) {
      await db.menuItem.updateMany({ where: { id }, data: { sortOrder: i } });
    }
  });
}

export async function deleteMenuItem(ctx: TenantContext, itemId: string) {
  assertAdmin(ctx);
  const images = await withTenant(ctx, async (db) => {
    const item = await db.menuItem.findUnique({ where: { id: itemId }, select: { imagePath: true } });
    if (!item) throw new NotFoundError("Ürün");
    // Geçmiş siparişler ad/fiyat kopyasını tuttuğu için silmek raporları bozmaz.
    await db.menuItem.delete({ where: { id: itemId } });
    return orphanedImages(db, [item.imagePath]);
  });
  await Promise.all(images.map(deleteImage));
}

/** Ürün görselini değiştirir; artık hiçbir ürünün kullanmadığı eski dosyayı siler. */
export async function setMenuItemImage(ctx: TenantContext, itemId: string, imagePath: string | null) {
  assertAdmin(ctx);
  const images = await withTenant(ctx, async (db) => {
    const item = await db.menuItem.findUnique({ where: { id: itemId }, select: { imagePath: true } });
    if (!item) throw new NotFoundError("Ürün");
    await db.menuItem.update({ where: { id: itemId }, data: { imagePath } });
    return orphanedImages(db, [item.imagePath]);
  });
  await Promise.all(images.map(deleteImage));
}

/** Kategori görselini değiştirir; artık kullanılmayan eski dosyayı siler. */
export async function setCategoryImage(ctx: TenantContext, categoryId: string, imagePath: string | null) {
  assertAdmin(ctx);
  const images = await withTenant(ctx, async (db) => {
    const category = await db.category.findUnique({ where: { id: categoryId }, select: { imagePath: true } });
    if (!category) throw new NotFoundError("Kategori");
    await db.category.update({ where: { id: categoryId }, data: { imagePath } });
    return orphanedImages(db, [category.imagePath]);
  });
  await Promise.all(images.map(deleteImage));
}

// ───────────── yardımcılar ─────────────

function assertSameSet(existing: string[], ordered: string[]) {
  const a = new Set(existing);
  const b = new Set(ordered);
  if (a.size !== b.size || ordered.length !== b.size || [...a].some((id) => !b.has(id))) {
    throw new ValidationError("Sıralama güncel değil. Sayfayı yenileyip tekrar deneyin.");
  }
}

/**
 * Verilen görsel yollarından artık hiçbir ürünün ya da kategorinin kullanmadıklarını döndürür
 * (menü kopyaları aynı dosyayı paylaşır).
 */
async function orphanedImages(db: TenantDb, paths: (string | null)[]): Promise<string[]> {
  const unique = [...new Set(paths.filter((p): p is string => !!p))];
  if (unique.length === 0) return [];
  const usedByItems = await db.menuItem.findMany({ where: { imagePath: { in: unique } }, select: { imagePath: true } });
  const usedByCategories = await db.category.findMany({ where: { imagePath: { in: unique } }, select: { imagePath: true } });
  const used = new Set([...usedByItems, ...usedByCategories].map((i) => i.imagePath));
  return unique.filter((p) => !used.has(p));
}
