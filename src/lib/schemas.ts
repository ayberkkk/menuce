import { z } from "zod";
import { MIN_PASSWORD_LENGTH } from "./password-policy";
import { SLUG_PATTERN } from "./slug";

/**
 * Giriş doğrulama şemaları. Hem servisler (sunucu) hem formlar (istemci) kullanır.
 * Servisler girdiyi her zaman kendileri de parse eder.
 */

export const id = z.string().min(1).max(64);
const name = (label: string, max = 100) =>
  z.string().trim().min(1, `${label} boş olamaz`).max(max, `${label} en fazla ${max} karakter olabilir`);

export const slugSchema = z
  .string()
  .trim()
  .min(2, "Kısa ad en az 2 karakter olmalı")
  .max(60, "Kısa ad en fazla 60 karakter olabilir")
  .regex(SLUG_PATTERN, "Kısa ad yalnızca küçük harf, rakam ve tire içerebilir");

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Geçerli bir e-posta adresi girin").max(254, "E-posta çok uzun"));
export const passwordSchema = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `Şifre en az ${MIN_PASSWORD_LENGTH} karakter olmalı`)
  .max(200);

export const kurusSchema = z
  .number()
  .int("Tutar kuruş cinsinden tam sayı olmalı")
  .min(0, "Tutar negatif olamaz")
  .max(100_000_000, "Tutar çok büyük");

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Renk #RRGGBB biçiminde olmalı");

// ── Sabit listeler ──
export const ALLERGENS = [
  "gluten",
  "süt",
  "yumurta",
  "fıstık",
  "ceviz",
  "susam",
  "soya",
  "balık",
  "kabuklu deniz ürünü",
  "hardal",
  "kereviz",
  "sülfit",
] as const;
export const SUGGESTED_TAGS = ["vegan", "vejetaryen", "acılı", "şefin önerisi", "yeni", "glutensiz"] as const;
export const SUGGESTED_SECTIONS = ["Salon", "Bahçe", "Teras", "Bar", "Üst kat"] as const;

const tagList = z.array(z.string().trim().min(1).max(30)).max(12).transform((l) => [...new Set(l)]);

// ── Menü ──
export const menuCreateSchema = z.object({
  name: name("Menü adı"),
  copyFromMenuId: id.optional(),
});
export const menuRenameSchema = z.object({ name: name("Menü adı") });

export const categoryCreateSchema = z.object({ menuId: id, name: name("Kategori adı", 60) });
export const categoryUpdateSchema = z.object({
  name: name("Kategori adı", 60).optional(),
  isVisible: z.boolean().optional(),
});

export const menuItemSchema = z.object({
  name: name("Ürün adı", 100),
  description: z.string().trim().max(500, "Açıklama en fazla 500 karakter olabilir").optional().transform((d) => d || null),
  priceKurus: kurusSchema,
  allergens: z.array(z.enum(ALLERGENS)).max(ALLERGENS.length).default([]).transform((l) => [...new Set(l)]),
  tags: tagList.default([]),
  isVisible: z.boolean().default(true),
});
export const menuItemCreateSchema = menuItemSchema.extend({ categoryId: id });
export const menuItemUpdateSchema = menuItemSchema.partial();

export const reorderSchema = z.object({
  parentId: id,
  orderedIds: z.array(id).max(500),
});

// ── Şube ──
const addressSchema = z.string().trim().max(300).optional().transform((a) => a || null);
export const branchCreateSchema = z.object({
  name: name("Şube adı", 80),
  slug: slugSchema,
  address: addressSchema,
  // shared: seçilen menüyü diğer şubelerle paylaş; copy: menünün bu şubeye özel kopyasını oluştur
  menuMode: z.enum(["shared", "copy"]),
  menuId: id,
});
export const branchUpdateSchema = z.object({
  name: name("Şube adı", 80),
  slug: slugSchema,
  address: addressSchema,
});
export const availabilitySchema = z.enum(["SOLD_OUT", "HIDDEN"]).nullable();

// ── Masa ──
export const tableCreateSchema = z.object({
  branchId: id,
  name: name("Masa adı", 20),
  section: name("Bölüm", 40).default("Salon"),
});
export const tableBulkSchema = z
  .object({
    branchId: id,
    prefix: z.string().trim().max(10).default(""),
    from: z.number().int().min(1).max(999),
    to: z.number().int().min(1).max(999),
    section: name("Bölüm", 40).default("Salon"),
  })
  .refine((v) => v.to >= v.from, { message: "Bitiş numarası başlangıçtan küçük olamaz", path: ["to"] })
  .refine((v) => v.to - v.from < 200, { message: "Tek seferde en fazla 200 masa eklenebilir", path: ["to"] });
export const tableUpdateSchema = z.object({
  name: name("Masa adı", 20).optional(),
  section: name("Bölüm", 40).optional(),
  isActive: z.boolean().optional(),
});

// ── Personel ──
export const assignmentSchema = z.object({
  branchId: id,
  waiter: z.boolean(),
  cashier: z.boolean(),
  canVoidAndDiscount: z.boolean().default(false),
});
const staffBase = z.object({
  name: name("Ad soyad", 80),
  email: emailSchema,
  isAdmin: z.boolean().default(false),
  assignments: z.array(assignmentSchema).max(100).default([]),
});
const hasSomeRole = (v: { isAdmin: boolean; assignments: { waiter: boolean; cashier: boolean }[] }) =>
  v.isAdmin || v.assignments.some((a) => a.waiter || a.cashier);
export const staffCreateSchema = staffBase
  .extend({ password: passwordSchema })
  .refine(hasSomeRole, { message: "En az bir görev seçin (yönetici, garson veya kasa)", path: ["assignments"] });
export const staffUpdateSchema = staffBase.refine(hasSomeRole, {
  message: "En az bir görev seçin (yönetici, garson veya kasa)",
  path: ["assignments"],
});

// ── Restoran ──
export const restaurantSettingsSchema = z.object({
  name: name("Restoran adı", 80),
  primaryColor: hexColor,
  accentColor: hexColor,
});
export const restaurantCreateSchema = z.object({
  name: name("Restoran adı", 80),
  slug: slugSchema,
  adminName: name("Yönetici adı", 80),
  adminEmail: emailSchema,
  adminPassword: passwordSchema,
});
export const adminCreateSchema = z.object({
  name: name("Ad soyad", 80),
  email: emailSchema,
  password: passwordSchema,
});
