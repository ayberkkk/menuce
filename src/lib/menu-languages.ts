/**
 * Çok dilli QR menü. Asıl dil Türkçedir: ürün/kategori adı ve açıklaması kendi sütunlarında,
 * diğer diller `translations` JSON'unda ({ en: { name, description }, … }) durur.
 * Çevirisi olmayan alan Türkçe gösterilir; menü hiçbir zaman boş kalmaz.
 */

export const MENU_LANGUAGES = [
  { code: "en", label: "English", english: "English" },
  { code: "ar", label: "العربية", english: "Arabic", rtl: true },
  { code: "ru", label: "Русский", english: "Russian" },
  { code: "de", label: "Deutsch", english: "German" },
  { code: "fr", label: "Français", english: "French" },
  { code: "es", label: "Español", english: "Spanish" },
  { code: "it", label: "Italiano", english: "Italian" },
  { code: "fa", label: "فارسی", english: "Persian", rtl: true },
  { code: "az", label: "Azərbaycanca", english: "Azerbaijani" },
  { code: "zh", label: "中文", english: "Chinese (Simplified)" },
] as const satisfies readonly { code: string; label: string; english: string; rtl?: boolean }[];

export type MenuLanguage = (typeof MENU_LANGUAGES)[number]["code"];
export type DisplayLanguage = "tr" | MenuLanguage;

export const MENU_LANGUAGE_CODES = MENU_LANGUAGES.map((l) => l.code) as unknown as readonly [MenuLanguage, ...MenuLanguage[]];

export const isMenuLanguage = (v: string): v is MenuLanguage => (MENU_LANGUAGE_CODES as readonly string[]).includes(v);

export const languageInfo = (code: string) => MENU_LANGUAGES.find((l) => l.code === code);

export const isRtl = (code: string) => !!(languageInfo(code) as { rtl?: boolean } | undefined)?.rtl;

export interface TextTranslation {
  name?: string;
  description?: string;
}
export type Translations = Partial<Record<MenuLanguage, TextTranslation>>;

/** Veritabanından gelen JSON'u güvenli biçime indirger (bilinmeyen dil/alan atılır). */
export function readTranslations(json: unknown): Translations {
  if (!json || typeof json !== "object" || Array.isArray(json)) return {};
  const out: Translations = {};
  for (const [lang, value] of Object.entries(json as Record<string, unknown>)) {
    if (!isMenuLanguage(lang) || !value || typeof value !== "object") continue;
    const v = value as Record<string, unknown>;
    const t: TextTranslation = {};
    if (typeof v.name === "string" && v.name.trim()) t.name = v.name.trim();
    if (typeof v.description === "string" && v.description.trim()) t.description = v.description.trim();
    if (t.name || t.description) out[lang] = t;
  }
  return out;
}

/** Misafir arayüzündeki sabit metinler */
type UiKey =
  | "products"
  | "search"
  | "cancel"
  | "noResults"
  | "noMatch"
  | "soldOut"
  | "allergen"
  | "preparing"
  | "visitInfo"
  | "language"
  | "allergenNote"
  | "until";

const UI: Record<DisplayLanguage, Record<UiKey, string>> = {
  tr: {
    products: "ürün",
    search: "Menüde ara",
    cancel: "Vazgeç",
    noResults: "Sonuç yok",
    noMatch: "ile eşleşen ürün bulunamadı.",
    soldOut: "Tükendi",
    allergen: "Alerjen",
    preparing: "Menü hazırlanıyor. Lütfen daha sonra tekrar bakın.",
    visitInfo: "Ziyaret bilgileri",
    language: "Dil",
    allergenNote: "Alerjen ve içerik bilgisi için personelimize danışabilirsiniz.",
    until: "saatine kadar",
  },
  en: {
    products: "items",
    search: "Search the menu",
    cancel: "Cancel",
    noResults: "No results",
    noMatch: "did not match any item.",
    soldOut: "Sold out",
    allergen: "Allergens",
    preparing: "The menu is being prepared. Please check back later.",
    visitInfo: "Visit information",
    language: "Language",
    allergenNote: "Please ask our staff about allergens and ingredients.",
    until: "until",
  },
  ar: {
    products: "صنف",
    search: "ابحث في القائمة",
    cancel: "إلغاء",
    noResults: "لا توجد نتائج",
    noMatch: "لا يطابق أي صنف.",
    soldOut: "نفد",
    allergen: "مسببات الحساسية",
    preparing: "يتم تجهيز القائمة. يرجى العودة لاحقًا.",
    visitInfo: "معلومات الزيارة",
    language: "اللغة",
    allergenNote: "يرجى سؤال موظفينا عن مسببات الحساسية والمكونات.",
    until: "حتى",
  },
  ru: {
    products: "блюд",
    search: "Поиск по меню",
    cancel: "Отмена",
    noResults: "Ничего не найдено",
    noMatch: "— нет совпадений.",
    soldOut: "Закончилось",
    allergen: "Аллергены",
    preparing: "Меню готовится. Загляните позже.",
    visitInfo: "Информация для гостей",
    language: "Язык",
    allergenNote: "Об аллергенах и составе спросите у персонала.",
    until: "до",
  },
  de: {
    products: "Gerichte",
    search: "Menü durchsuchen",
    cancel: "Abbrechen",
    noResults: "Keine Ergebnisse",
    noMatch: "ergab keine Treffer.",
    soldOut: "Ausverkauft",
    allergen: "Allergene",
    preparing: "Die Speisekarte wird vorbereitet. Bitte schauen Sie später wieder vorbei.",
    visitInfo: "Besucherinformationen",
    language: "Sprache",
    allergenNote: "Fragen Sie unser Personal nach Allergenen und Zutaten.",
    until: "bis",
  },
  fr: {
    products: "plats",
    search: "Rechercher dans le menu",
    cancel: "Annuler",
    noResults: "Aucun résultat",
    noMatch: "ne correspond à aucun plat.",
    soldOut: "Épuisé",
    allergen: "Allergènes",
    preparing: "Le menu est en préparation. Revenez plus tard.",
    visitInfo: "Infos pratiques",
    language: "Langue",
    allergenNote: "Demandez à notre personnel pour les allergènes et les ingrédients.",
    until: "jusqu'à",
  },
  es: {
    products: "platos",
    search: "Buscar en el menú",
    cancel: "Cancelar",
    noResults: "Sin resultados",
    noMatch: "no coincide con ningún plato.",
    soldOut: "Agotado",
    allergen: "Alérgenos",
    preparing: "El menú se está preparando. Vuelva más tarde.",
    visitInfo: "Información de la visita",
    language: "Idioma",
    allergenNote: "Consulte a nuestro personal sobre alérgenos e ingredientes.",
    until: "hasta las",
  },
  it: {
    products: "piatti",
    search: "Cerca nel menù",
    cancel: "Annulla",
    noResults: "Nessun risultato",
    noMatch: "non corrisponde a nessun piatto.",
    soldOut: "Esaurito",
    allergen: "Allergeni",
    preparing: "Il menù è in preparazione. Torna più tardi.",
    visitInfo: "Informazioni utili",
    language: "Lingua",
    allergenNote: "Chiedi al nostro personale per allergeni e ingredienti.",
    until: "fino alle",
  },
  fa: {
    products: "مورد",
    search: "جستجو در منو",
    cancel: "لغو",
    noResults: "نتیجه‌ای یافت نشد",
    noMatch: "با هیچ موردی مطابقت ندارد.",
    soldOut: "تمام شد",
    allergen: "آلرژن‌ها",
    preparing: "منو در حال آماده‌سازی است. لطفاً بعداً سر بزنید.",
    visitInfo: "اطلاعات بازدید",
    language: "زبان",
    allergenNote: "درباره آلرژن‌ها و مواد تشکیل‌دهنده از کارکنان ما بپرسید.",
    until: "تا",
  },
  az: {
    products: "məhsul",
    search: "Menyuda axtar",
    cancel: "Ləğv et",
    noResults: "Nəticə yoxdur",
    noMatch: "heç bir məhsulla uyğun gəlmədi.",
    soldOut: "Bitib",
    allergen: "Allergenlər",
    preparing: "Menyu hazırlanır. Zəhmət olmasa sonra yoxlayın.",
    visitInfo: "Ziyarət məlumatı",
    language: "Dil",
    allergenNote: "Allergenlər və tərkib haqqında heyətimizdən soruşun.",
    until: "qədər",
  },
  zh: {
    products: "道菜",
    search: "搜索菜单",
    cancel: "取消",
    noResults: "没有结果",
    noMatch: "没有匹配的菜品。",
    soldOut: "已售罄",
    allergen: "过敏原",
    preparing: "菜单正在准备中，请稍后再来。",
    visitInfo: "到访信息",
    language: "语言",
    allergenNote: "如需了解过敏原和配料，请咨询我们的员工。",
    until: "截至",
  },
};

export const ui = (lang: DisplayLanguage, key: UiKey) => UI[lang]?.[key] ?? UI.tr[key];

/** Alerjen adları (veritabanında Türkçe saklanır) */
const ALLERGEN_NAMES: Partial<Record<MenuLanguage, Record<string, string>>> = {
  en: { gluten: "gluten", süt: "milk", yumurta: "egg", fıstık: "peanut", ceviz: "tree nuts", susam: "sesame", soya: "soy", balık: "fish", "kabuklu deniz ürünü": "shellfish", hardal: "mustard", kereviz: "celery", sülfit: "sulphites" },
  de: { gluten: "Gluten", süt: "Milch", yumurta: "Ei", fıstık: "Erdnuss", ceviz: "Schalenfrüchte", susam: "Sesam", soya: "Soja", balık: "Fisch", "kabuklu deniz ürünü": "Krebstiere", hardal: "Senf", kereviz: "Sellerie", sülfit: "Sulfite" },
  ru: { gluten: "глютен", süt: "молоко", yumurta: "яйцо", fıstık: "арахис", ceviz: "орехи", susam: "кунжут", soya: "соя", balık: "рыба", "kabuklu deniz ürünü": "моллюски", hardal: "горчица", kereviz: "сельдерей", sülfit: "сульфиты" },
  ar: { gluten: "الغلوتين", süt: "الحليب", yumurta: "البيض", fıstık: "الفول السوداني", ceviz: "المكسرات", susam: "السمسم", soya: "الصويا", balık: "السمك", "kabuklu deniz ürünü": "القشريات", hardal: "الخردل", kereviz: "الكرفس", sülfit: "الكبريتيت" },
  fr: { gluten: "gluten", süt: "lait", yumurta: "œuf", fıstık: "arachide", ceviz: "fruits à coque", susam: "sésame", soya: "soja", balık: "poisson", "kabuklu deniz ürünü": "crustacés", hardal: "moutarde", kereviz: "céleri", sülfit: "sulfites" },
  es: { gluten: "gluten", süt: "leche", yumurta: "huevo", fıstık: "cacahuete", ceviz: "frutos secos", susam: "sésamo", soya: "soja", balık: "pescado", "kabuklu deniz ürünü": "marisco", hardal: "mostaza", kereviz: "apio", sülfit: "sulfitos" },
  it: { gluten: "glutine", süt: "latte", yumurta: "uova", fıstık: "arachidi", ceviz: "frutta a guscio", susam: "sesamo", soya: "soia", balık: "pesce", "kabuklu deniz ürünü": "crostacei", hardal: "senape", kereviz: "sedano", sülfit: "solfiti" },
  fa: { gluten: "گلوتن", süt: "شیر", yumurta: "تخم‌مرغ", fıstık: "بادام‌زمینی", ceviz: "آجیل", susam: "کنجد", soya: "سویا", balık: "ماهی", "kabuklu deniz ürünü": "صدف", hardal: "خردل", kereviz: "کرفس", sülfit: "سولفیت" },
  az: { gluten: "qlüten", süt: "süd", yumurta: "yumurta", fıstık: "araxis", ceviz: "qoz-fındıq", susam: "küncüt", soya: "soya", balık: "balıq", "kabuklu deniz ürünü": "qabıqlı dəniz məhsulu", hardal: "xardal", kereviz: "kərəviz", sülfit: "sulfit" },
  zh: { gluten: "麸质", süt: "牛奶", yumurta: "鸡蛋", fıstık: "花生", ceviz: "坚果", susam: "芝麻", soya: "大豆", balık: "鱼", "kabuklu deniz ürünü": "贝类", hardal: "芥末", kereviz: "芹菜", sülfit: "亚硫酸盐" },
};

export const allergenName = (lang: DisplayLanguage, a: string) => (lang === "tr" ? a : (ALLERGEN_NAMES[lang]?.[a] ?? a));

/** Misafirin telefon dilinden menüde bulunan en uygun dili seçer. */
export function pickLanguage(available: readonly string[], preferred: readonly string[]): DisplayLanguage {
  for (const p of preferred) {
    const code = p.toLowerCase().split("-")[0]!;
    if (code === "tr") return "tr";
    if (available.includes(code) && isMenuLanguage(code)) return code;
  }
  return "tr";
}
