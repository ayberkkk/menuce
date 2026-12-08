import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { MENU_LANGUAGE_CODES, readTranslations, type MenuLanguage } from "@/lib/menu-languages";
import { id as idSchema, kurusSchema } from "@/lib/schemas";
import type { TenantContext } from "@/server/auth/permissions";
import { withTenant } from "@/server/db/tenant";
import { NotFoundError, ValidationError } from "@/server/errors";
import { assertAdmin } from "./guards";

/**
 * Menü içeriğinde toplu işler: açıklamalar, çeviriler, menü dilleri ve dışarıdan (fotoğraftan)
 * menü aktarma. Yapay zekâ yalnızca öneri üretir (bkz. ./menu-ai.ts); kaydı her zaman yönetici
 * onaylar ve kayıt bu dosyadaki fonksiyonlarla yapılır.
 */

const langSchema = z.enum(MENU_LANGUAGE_CODES);

// ───────────── Menü dilleri ─────────────

export const menuLanguagesSchema = z.array(langSchema).max(MENU_LANGUAGE_CODES.length).transform((l) => [...new Set(l)]);

export async function setMenuLanguages(ctx: TenantContext, input: z.input<typeof menuLanguagesSchema>) {
  assertAdmin(ctx);
  const languages = menuLanguagesSchema.parse(input);
  await withTenant(ctx, (db) => db.restaurant.update({ where: { id: ctx.restaurantId }, data: { menuLanguages: languages } }));
  return languages;
}

// ───────────── Açıklamalar ─────────────

export const descriptionsSchema = z
  .array(
    z.object({
      itemId: idSchema,
      description: z.string().trim().min(1, "Açıklama boş olamaz").max(500, "Açıklama en fazla 500 karakter olabilir"),
    }),
  )
  .min(1)
  .max(300);

/** Birden çok ürünün açıklamasını yazar. Ürünler verilen menüye ait olmalı. */
export async function saveDescriptions(ctx: TenantContext, menuId: string, input: z.input<typeof descriptionsSchema>) {
  assertAdmin(ctx);
  const rows = descriptionsSchema.parse(input);
  return withTenant(ctx, async (db) => {
    const valid = await db.menuItem.findMany({
      where: { id: { in: rows.map((r) => r.itemId) }, category: { menuId } },
      select: { id: true },
    });
    const ok = new Set(valid.map((v) => v.id));
    let saved = 0;
    for (const r of rows) {
      if (!ok.has(r.itemId)) continue;
      await db.menuItem.update({ where: { id: r.itemId }, data: { description: r.description } });
      saved++;
    }
    return { saved };
  });
}

// ───────────── Çeviriler ─────────────

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || undefined)
    .optional();

export const translationsSchema = z.object({
  lang: langSchema,
  categories: z.array(z.object({ id: idSchema, name: optionalText(60) })).max(200),
  items: z.array(z.object({ id: idSchema, name: optionalText(100), description: optionalText(500) })).max(1000),
});

/** Menünün Türkçe metinleri ve seçili dildeki mevcut çevirileri (çeviri ekranı için). */
export async function getMenuForTranslation(ctx: TenantContext, menuId: string) {
  assertAdmin(ctx);
  const menu = await withTenant(ctx, async (db) => {
    const m = await db.menu.findUnique({
      where: { id: menuId },
      select: {
        id: true,
        name: true,
        categories: {
          orderBy: { sortOrder: "asc" },
          select: {
            id: true,
            name: true,
            translations: true,
            items: {
              orderBy: { sortOrder: "asc" },
              select: { id: true, name: true, description: true, translations: true },
            },
          },
        },
      },
    });
    const r = await db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: { menuLanguages: true } });
    return m ? { ...m, languages: (r?.menuLanguages ?? []) as MenuLanguage[] } : null;
  });
  if (!menu) throw new NotFoundError("Menü");
  return {
    ...menu,
    categories: menu.categories.map((c) => ({
      ...c,
      translations: readTranslations(c.translations),
      items: c.items.map((i) => ({ ...i, translations: readTranslations(i.translations) })),
    })),
  };
}

export type MenuForTranslation = Awaited<ReturnType<typeof getMenuForTranslation>>;

/**
 * Bir dilin çevirilerini yazar. Boş bırakılan alan o dilden silinir (misafir Türkçesini görür);
 * diğer dillerin çevirilerine dokunulmaz.
 */
export async function saveTranslations(ctx: TenantContext, menuId: string, input: z.input<typeof translationsSchema>) {
  assertAdmin(ctx);
  const { lang, categories, items } = translationsSchema.parse(input);
  return withTenant(ctx, async (db) => {
    const menu = await db.menu.findUnique({ where: { id: menuId }, select: { id: true } });
    if (!menu) throw new NotFoundError("Menü");
    const cats = await db.category.findMany({
      where: { menuId, id: { in: categories.map((c) => c.id) } },
      select: { id: true, translations: true },
    });
    const its = await db.menuItem.findMany({
      where: { category: { menuId }, id: { in: items.map((i) => i.id) } },
      select: { id: true, translations: true },
    });
    const catById = new Map(cats.map((c) => [c.id, c]));
    const itemById = new Map(its.map((i) => [i.id, i]));
    let saved = 0;
    for (const c of categories) {
      const row = catById.get(c.id);
      if (!row) continue;
      const next = readTranslations(row.translations);
      if (c.name) next[lang] = { name: c.name };
      else delete next[lang];
      await db.category.update({ where: { id: c.id }, data: { translations: next as Prisma.InputJsonValue } });
      saved++;
    }
    for (const i of items) {
      const row = itemById.get(i.id);
      if (!row) continue;
      const next = readTranslations(row.translations);
      if (i.name || i.description) next[lang] = { ...(i.name && { name: i.name }), ...(i.description && { description: i.description }) };
      else delete next[lang];
      await db.menuItem.update({ where: { id: i.id }, data: { translations: next as Prisma.InputJsonValue } });
      saved++;
    }
    return { saved };
  });
}

// ───────────── Dışarıdan menü aktarma ─────────────

export const menuImportSchema = z.object({
  categories: z
    .array(
      z.object({
        name: z.string().trim().min(1, "Kategori adı boş olamaz").max(60),
        items: z
          .array(
            z.object({
              name: z.string().trim().min(1, "Ürün adı boş olamaz").max(100),
              description: z
                .string()
                .trim()
                .max(500)
                .nullish()
                .transform((v) => v || null),
              priceKurus: kurusSchema,
            }),
          )
          .max(300),
      }),
    )
    .min(1, "Aktarılacak kategori yok")
    .max(60),
});

/**
 * Kategorileri ve ürünleri menünün sonuna ekler. Aynı adlı kategori varsa ürünler ona eklenir
 * (ikinci fotoğrafı aktarırken kategori tekrar oluşmaz). Ürünler görünür başlar.
 */
export async function importMenu(ctx: TenantContext, menuId: string, input: z.input<typeof menuImportSchema>) {
  assertAdmin(ctx);
  const data = menuImportSchema.parse(input);
  const itemTotal = data.categories.reduce((n, c) => n + c.items.length, 0);
  if (itemTotal === 0) throw new ValidationError("Aktarılacak ürün yok");
  if (itemTotal > 1000) throw new ValidationError("Tek seferde en fazla 1000 ürün aktarılabilir");
  return withTenant(ctx, async (db) => {
    const menu = await db.menu.findUnique({ where: { id: menuId }, select: { id: true } });
    if (!menu) throw new NotFoundError("Menü");
    const existing = await db.category.findMany({ where: { menuId }, select: { id: true, name: true, sortOrder: true } });
    const byName = new Map(existing.map((c) => [c.name.toLocaleLowerCase("tr"), c.id]));
    let nextCatOrder = Math.max(-1, ...existing.map((c) => c.sortOrder)) + 1;
    let createdCategories = 0;
    let createdItems = 0;
    for (const c of data.categories) {
      if (c.items.length === 0) continue;
      let categoryId = byName.get(c.name.toLocaleLowerCase("tr"));
      if (!categoryId) {
        categoryId = randomUUID();
        await db.category.create({
          data: { id: categoryId, restaurantId: ctx.restaurantId, menuId, name: c.name, sortOrder: nextCatOrder++ },
        });
        byName.set(c.name.toLocaleLowerCase("tr"), categoryId);
        createdCategories++;
      }
      const last = await db.menuItem.aggregate({ where: { categoryId }, _max: { sortOrder: true } });
      let order = (last._max.sortOrder ?? -1) + 1;
      await db.menuItem.createMany({
        data: c.items.map((i) => ({
          restaurantId: ctx.restaurantId,
          categoryId: categoryId!,
          name: i.name,
          description: i.description,
          priceKurus: i.priceKurus,
          sortOrder: order++,
        })),
      });
      createdItems += c.items.length;
    }
    return { createdCategories, createdItems };
  });
}
