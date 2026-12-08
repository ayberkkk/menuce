import { z } from "zod";
import { MIN_PASSWORD_LENGTH } from "./password-policy";
import { SLUG_PATTERN } from "./slug";
import { instagramHandle } from "./instagram";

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

const minuteOfDay = z.number().int().min(0).max(1440);

/** Saatli fırsat alanları. Aralık boşsa (başlangıç/bitiş null) fırsat yoktur. */
const campaignFields = {
  campaignLabel: z.string().trim().max(40, "Fırsat adı en fazla 40 karakter").nullable().transform((v) => v || null),
  campaignPriceKurus: kurusSchema.nullable(),
  campaignDays: z.array(z.number().int().min(1).max(7)).max(7).transform((l) => [...new Set(l)].sort((a, b) => a - b)),
  campaignStart: minuteOfDay.nullable(),
  campaignEnd: minuteOfDay.nullable(),
  campaignOnly: z.boolean(),
};

const menuItemShape = {
  name: name("Ürün adı", 100),
  description: z.string().trim().max(500, "Açıklama en fazla 500 karakter olabilir").optional().transform((d) => d || null),
  priceKurus: kurusSchema,
  allergens: z.array(z.enum(ALLERGENS)).max(ALLERGENS.length).transform((l) => [...new Set(l)]),
  tags: tagList,
  isVisible: z.boolean(),
  ...campaignFields,
};

function checkCampaign(
  v: { campaignStart?: number | null; campaignEnd?: number | null; campaignPriceKurus?: number | null; priceKurus?: number },
  ctx: z.RefinementCtx,
) {
  const hasStart = v.campaignStart !== undefined && v.campaignStart !== null;
  const hasEnd = v.campaignEnd !== undefined && v.campaignEnd !== null;
  if (hasStart !== hasEnd) {
    ctx.addIssue({ code: "custom", path: ["campaignStart"], message: "Fırsat için başlangıç ve bitiş saatini birlikte girin" });
  } else if (hasStart && v.campaignStart === v.campaignEnd) {
    ctx.addIssue({ code: "custom", path: ["campaignEnd"], message: "Bitiş saati başlangıçtan farklı olmalı" });
  }
  if (
    v.campaignPriceKurus != null &&
    v.priceKurus !== undefined &&
    v.campaignPriceKurus >= v.priceKurus
  ) {
    ctx.addIssue({ code: "custom", path: ["campaignPriceKurus"], message: "Fırsat fiyatı normal fiyattan düşük olmalı" });
  }
}

export const menuItemSchema = z
  .object({
    ...menuItemShape,
    allergens: menuItemShape.allergens.default([]),
    tags: tagList.default([]),
    isVisible: z.boolean().default(true),
    campaignLabel: campaignFields.campaignLabel.default(null),
    campaignPriceKurus: campaignFields.campaignPriceKurus.default(null),
    campaignDays: campaignFields.campaignDays.default([]),
    campaignStart: campaignFields.campaignStart.default(null),
    campaignEnd: campaignFields.campaignEnd.default(null),
    campaignOnly: z.boolean().default(false),
  })
  .superRefine(checkCampaign);
export const menuItemCreateSchema = menuItemSchema.and(z.object({ categoryId: id }));
/**
 * Kısmi güncelleme: gönderilmeyen alan değişmez. Varsayılan değer YOK; aksi halde yalnızca
 * "isVisible" gönderen hızlı düğme etiketleri/alerjenleri boş listeyle ezerdi.
 */
export const menuItemUpdateSchema = z.object(menuItemShape).partial().superRefine(checkCampaign);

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
const optionalText = (label: string, max: number) =>
  z.string().trim().max(max, `${label} en fazla ${max} karakter olabilir`).transform((v) => v || null);
/** QR menüde gösterilen şube bilgileri */
export const branchInfoSchema = z.object({
  phone: z
    .string()
    .trim()
    .max(30)
    .refine((v) => v === "" || /^\+?[0-9 ()-]{7,20}$/.test(v), "Geçerli bir telefon numarası girin")
    .transform((v) => v || null),
  openingHours: optionalText("Çalışma saatleri", 200),
  wifiName: optionalText("Wi-Fi adı", 64),
  wifiPassword: optionalText("Wi-Fi şifresi", 64),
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

// ── Mutfak ──
const kitchenStatus = z.enum(["SENT", "PREPARING", "READY", "SERVED"]);
export const kitchenStatusSchema = z.object({ orderId: id, from: kitchenStatus, to: kitchenStatus });

// ── Personel ──
export const assignmentSchema = z.object({
  branchId: id,
  waiter: z.boolean(),
  cashier: z.boolean(),
  kitchen: z.boolean().default(false),
  canVoidAndDiscount: z.boolean().default(false),
});
const staffBase = z.object({
  name: name("Ad soyad", 80),
  email: emailSchema,
  isAdmin: z.boolean().default(false),
  assignments: z.array(assignmentSchema).max(100).default([]),
});
const hasSomeRole = (v: { isAdmin: boolean; assignments: { waiter: boolean; cashier: boolean; kitchen: boolean }[] }) =>
  v.isAdmin || v.assignments.some((a) => a.waiter || a.cashier || a.kitchen);
export const staffCreateSchema = staffBase
  .extend({ password: passwordSchema })
  .refine(hasSomeRole, { message: "En az bir görev seçin (yönetici, garson, kasa veya mutfak)", path: ["assignments"] });
export const staffUpdateSchema = staffBase.refine(hasSomeRole, {
  message: "En az bir görev seçin (yönetici, garson, kasa veya mutfak)",
  path: ["assignments"],
});

// ── Restoran ──
export const restaurantSettingsSchema = z.object({
  name: name("Restoran adı", 80),
});
// QR menü görünümü (restoran geneli)
export const MENU_THEMES = ["LIGHT", "DARK", "WARM"] as const;
export const MENU_LAYOUTS = ["LIST", "CARDS", "GRID"] as const;
export const MENU_CORNERS = ["ROUND", "SOFT", "SQUARE"] as const;
/** "@kullanici", "instagram.com/kullanici" veya "kullanici" → "kullanici"; boş → null */
const instagramSchema = z
  .string()
  .trim()
  .max(200)
  .transform(instagramHandle)
  .pipe(z.string().regex(/^[A-Za-z0-9._]{0,30}$/, "Geçerli bir Instagram kullanıcı adı girin"))
  .transform((v) => v || null);
/** Boş bırakılabilen https bağlantısı ("www.…" yazılırsa başına https:// eklenir) */
const optionalLink = (label: string) =>
  z
    .string()
    .trim()
    .max(500, `${label} bağlantısı çok uzun`)
    .transform((v) => (v && !/^https?:\/\//i.test(v) ? `https://${v}` : v))
    .refine((v) => {
      if (!v) return true;
      try {
        const u = new URL(v);
        return (u.protocol === "https:" || u.protocol === "http:") && u.hostname.includes(".");
      } catch {
        return false;
      }
    }, `${label} için geçerli bir bağlantı girin`)
    .transform((v) => v || null);

export const appearanceSchema = z.object({
  primaryColor: hexColor,
  accentColor: hexColor,
  menuTheme: z.enum(MENU_THEMES),
  menuLayout: z.enum(MENU_LAYOUTS),
  menuCorners: z.enum(MENU_CORNERS),
  welcomeText: z.string().trim().max(300, "Karşılama yazısı en fazla 300 karakter olabilir").transform((v) => v || null),
  instagram: instagramSchema,
  googleReviewUrl: optionalLink("Google yorum").default(""),
  yemeksepetiUrl: optionalLink("Yemeksepeti").default(""),
  getirUrl: optionalLink("Getir").default(""),
  trendyolUrl: optionalLink("Trendyol Yemek").default(""),
});
export const restaurantCreateSchema = z.object({
  name: name("Restoran adı", 80),
  slug: slugSchema,
  adminName: name("Yönetici adı", 80),
  adminEmail: emailSchema,
  adminPassword: passwordSchema,
});
/** Herkese açık kayıt: restoran + ilk yönetici (kısa ad sunucuda türetilir). */
export const signupSchema = z.object({
  restaurantName: name("Restoran adı", 80).refine((v) => v.length >= 2, "Restoran adı en az 2 karakter olmalı"),
  name: name("Ad soyad", 80),
  email: emailSchema,
  password: passwordSchema,
});
export const adminCreateSchema = z.object({
  name: name("Ad soyad", 80),
  email: emailSchema,
  password: passwordSchema,
});

// ── Sipariş, hesap ve ödeme (d aşaması) ──

const reason = z.string().trim().min(3, "Açıklama en az 3 karakter olmalı").max(200, "Açıklama en fazla 200 karakter olabilir");

export const orderLineSchema = z.object({
  menuItemId: id,
  quantity: z.number().int().min(1, "Adet en az 1 olmalı").max(99, "Adet en fazla 99 olabilir"),
  note: z
    .string()
    .trim()
    .max(140, "Not en fazla 140 karakter olabilir")
    .optional()
    .transform((v) => (v ? v : null)),
});

export const sendOrderSchema = z.object({
  branchId: id,
  tableId: id,
  clientRequestId: z.uuid("Geçersiz istek kimliği"),
  items: z.array(orderLineSchema).min(1, "Sepet boş").max(100, "Tek seferde en fazla 100 kalem gönderilebilir"),
});

/** Müşterinin masa QR'ından gönderdiği sipariş isteği. */
export const customerOrderSchema = z.object({
  clientRequestId: z.uuid("Geçersiz istek kimliği"),
  items: z.array(orderLineSchema).min(1, "Sepet boş").max(30, "Tek seferde en fazla 30 kalem gönderilebilir"),
  note: z
    .string()
    .trim()
    .max(200, "Not en fazla 200 karakter olabilir")
    .optional()
    .transform((v) => (v ? v : null)),
});

export const rejectCustomerOrderSchema = z.object({
  customerOrderId: id,
  reason: z
    .string()
    .trim()
    .max(140, "Açıklama en fazla 140 karakter olabilir")
    .optional()
    .transform((v) => (v ? v : null)),
});

export const voidItemSchema = z.object({
  orderItemId: id,
  quantity: z.number().int().min(1, "Adet en az 1 olmalı").max(99),
  reason,
});

export const discountSchema = z
  .object({
    checkId: id,
    type: z.enum(["PERCENT", "AMOUNT"]),
    /** PERCENT: baz puan (1000 = %10), AMOUNT: kuruş */
    value: z.number().int().min(1, "İndirim sıfırdan büyük olmalı"),
    reason,
  })
  .refine((d) => d.type !== "PERCENT" || d.value <= 10_000, { message: "Yüzde en fazla 100 olabilir", path: ["value"] })
  .refine((d) => d.type !== "AMOUNT" || d.value <= 100_000_000, { message: "Tutar çok büyük", path: ["value"] });

export const paymentSchema = z
  .object({
    checkId: id,
    method: z.enum(["CASH", "CARD"]),
    amountKurus: kurusSchema.min(1, "Tutar sıfırdan büyük olmalı"),
    /** Yalnızca nakit: müşterinin verdiği para (para üstü hesabı) */
    tenderedKurus: kurusSchema.optional(),
  })
  .refine((p) => p.method === "CASH" || p.tenderedKurus === undefined, {
    message: "Verilen para yalnızca nakitte girilir",
    path: ["tenderedKurus"],
  })
  .refine((p) => p.tenderedKurus === undefined || p.tenderedKurus >= p.amountKurus, {
    message: "Verilen para, ödenen tutardan az olamaz",
    path: ["tenderedKurus"],
  });

export const refundSchema = z.object({ paymentId: id, reason });
export const voidCheckSchema = z.object({ checkId: id, reason });

// ── Raporlar ve denetim kaydı ──

/** Formdan gelen boş değer ("Tüm şubeler") null sayılır. */
const optionalId = z
  .union([id, z.literal("")])
  .nullish()
  .transform((v) => v || null);

/** "YYYY-MM-DD" — İstanbul takvim günü. */
export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Tarih YYYY-AA-GG biçiminde olmalı")
  .refine((s) => {
    const [y, m, d] = s.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }, "Geçersiz tarih");

export const MAX_REPORT_DAYS = 366;

const dayNumber = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
};

/** Tarih aralığı (iki uç dahil) + isteğe bağlı şube. */
export const reportFilterSchema = z
  .object({
    from: isoDate,
    to: isoDate,
    branchId: optionalId,
  })
  .refine((f) => dayNumber(f.from) <= dayNumber(f.to), { message: "Başlangıç bitişten sonra olamaz", path: ["from"] })
  .refine((f) => dayNumber(f.to) - dayNumber(f.from) < MAX_REPORT_DAYS, {
    message: `En fazla ${MAX_REPORT_DAYS} günlük aralık seçilebilir`,
    path: ["to"],
  });

export const AUDIT_ACTIONS = [
  "ORDER_ITEM_VOID",
  "CHECK_VOID",
  "DISCOUNT_APPLY",
  "DISCOUNT_REMOVE",
  "PAYMENT_REFUND",
  "PRICE_CHANGE",
  "MENU_COPY",
  "STAFF_CREATE",
  "STAFF_UPDATE",
  "STAFF_DEACTIVATE",
  "RESTAURANT_CREATE",
  "RESTAURANT_STATUS_CHANGE",
  "SUBSCRIPTION_PAYMENT",
] as const;

export const auditFilterSchema = z
  .object({
    from: isoDate,
    to: isoDate,
    branchId: optionalId,
    action: z.union([z.enum(AUDIT_ACTIONS), z.literal("")]).nullish().transform((v) => v || null),
    /** Sayfalama: önceki sayfanın son kaydının kimliği. */
    cursor: optionalId,
  })
  .refine((f) => dayNumber(f.from) <= dayNumber(f.to), { message: "Başlangıç bitişten sonra olamaz", path: ["from"] })
  .refine((f) => dayNumber(f.to) - dayNumber(f.from) < MAX_REPORT_DAYS, {
    message: `En fazla ${MAX_REPORT_DAYS} günlük aralık seçilebilir`,
    path: ["to"],
  });

/** Tanıtım sayfası iletişim formu */
export const contactSchema = z.object({
  name: z.string().trim().min(2, "Adınızı yazın").max(80, "En fazla 80 karakter"),
  email: emailSchema,
  phone: z
    .string()
    .trim()
    .max(30, "En fazla 30 karakter")
    .regex(/^[0-9+()\s-]*$/, "Geçerli bir telefon yazın")
    .optional()
    .transform((v) => v || undefined),
  restaurant: z
    .string()
    .trim()
    .max(80, "En fazla 80 karakter")
    .optional()
    .transform((v) => v || undefined),
  message: z.string().trim().min(10, "Mesajınız en az 10 karakter olmalı").max(2000, "En fazla 2000 karakter"),
});
