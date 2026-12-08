import "server-only";
import { z } from "zod";
import { isRateLimited, recordHit } from "@/lib/rate-limit";
import { languageInfo, type MenuLanguage } from "@/lib/menu-languages";
import { istanbulDateParts } from "@/lib/time";
import type { TenantContext } from "@/server/auth/permissions";
import { aiComplete, AiError, parseAiJson, type AiContent } from "@/server/ai/openrouter";
import { withTenant } from "@/server/db/tenant";
import { NotFoundError, ValidationError } from "@/server/errors";
import { assertAdmin } from "./guards";
import { getMenuForTranslation, menuImportSchema, type menuLanguagesSchema } from "./menu-content";

/**
 * Yapay zekâ önerileri. Hiçbiri veritabanına yazmaz: öneri ekranda gösterilir, yönetici düzenler
 * ve onaylar; kayıt ./menu-content.ts ile yapılır. Gönderilen tek şey menü metni/fotoğrafıdır.
 */

// Restoran başına: 10 dakikada en fazla 40 istek (ücretsiz kotayı tek restoran tüketmesin)
const LIMIT = 40;
const WINDOW_MS = 10 * 60 * 1000;

function takeQuota(ctx: TenantContext, cost = 1) {
  const key = `ai:${ctx.restaurantId}`;
  if (isRateLimited(key, LIMIT - cost + 1, WINDOW_MS)) {
    throw new AiError("Kısa sürede çok fazla yapay zekâ isteği yapıldı. Birkaç dakika sonra tekrar deneyin.");
  }
  for (let i = 0; i < cost; i++) recordHit(key);
}

type AiFn = (req: Parameters<typeof aiComplete>[0]) => Promise<string>;

export type AiFeature = "DESCRIBE" | "DESCRIBE_BULK" | "TRANSLATE" | "IMPORT";

/** Günlük kullanım sayacını artırır (süper yönetici paneli için). Sayaç hatası isteği bozmaz. */
async function recordAiUsage(ctx: TenantContext, feature: AiFeature, ok: boolean, now = new Date()) {
  const { year, month, day } = istanbulDateParts(now);
  const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const fail = ok ? 0 : 1;
  try {
    await withTenant(ctx, (db) =>
      db.$executeRaw`
        INSERT INTO "AiUsageStat" ("id", "restaurantId", "day", "feature", "requests", "failures")
        VALUES (gen_random_uuid()::text, ${ctx.restaurantId}, ${date}::date, ${feature}::"AiFeature", 1, ${fail})
        ON CONFLICT ("restaurantId", "day", "feature")
        DO UPDATE SET "requests" = "AiUsageStat"."requests" + 1, "failures" = "AiUsageStat"."failures" + ${fail}`,
    );
  } catch (err) {
    console.error("[ai] kullanım sayacı yazılamadı", err);
  }
}

/** Model çağrısını sayaçla sarar: her istek (başarılı ya da hatalı) sayılır. */
function tracked(ctx: TenantContext, feature: AiFeature, ai: AiFn): AiFn {
  return async (req) => {
    try {
      const out = await ai(req);
      await recordAiUsage(ctx, feature, true);
      return out;
    } catch (err) {
      await recordAiUsage(ctx, feature, false);
      throw err;
    }
  };
}

const STYLE = `Kurallar:
- Türkçe, sade ve iştah açıcı; abartılı reklam dili, ünlem ve emoji yok.
- Tek cümle, en fazla 150 karakter.
- Ürün adında ya da verilen bilgide olmayan iddialı ayrıntı (yöresel köken, ödül, "ev yapımı" vb.) uydurma.
  Yemeğin bilinen klasik içeriğini yazabilirsin.
- Fiyat, alerjen uyarısı ve ürün adının kendisini tekrar etme.`;

// ───────────── Açıklama ─────────────

export const describeInputSchema = z.object({
  name: z.string().trim().min(1, "Önce ürün adını yazın").max(100),
  category: z.string().trim().max(60).optional(),
  tags: z.array(z.string().max(30)).max(10).optional(),
  current: z.string().trim().max(500).optional(),
});

/** Tek ürün için açıklama önerisi (ürün kaydedilmemiş olsa da çalışır). */
export async function suggestDescription(ctx: TenantContext, input: z.input<typeof describeInputSchema>, ai: AiFn = aiComplete) {
  assertAdmin(ctx);
  const d = describeInputSchema.parse(input);
  takeQuota(ctx);
  const call = tracked(ctx, "DESCRIBE", ai);
  const facts = [
    `Ürün: ${d.name}`,
    d.category && `Kategori: ${d.category}`,
    d.tags?.length && `Etiketler: ${d.tags.join(", ")}`,
    d.current && `Mevcut açıklama (daha iyisini yaz): ${d.current}`,
  ]
    .filter(Boolean)
    .join("\n");
  const text = await call({
    system: `Bir restoranın QR menüsü için ürün açıklaması yazıyorsun.\n${STYLE}\nYalnızca açıklama cümlesini yaz; tırnak, başlık ya da açıklama ekleme.`,
    user: facts,
    maxTokens: 120,
    temperature: 0.7,
  });
  return cleanSentence(text);
}

/** Açıklaması boş ürünlerin hepsine öneri (tek istek). */
export async function suggestMissingDescriptions(ctx: TenantContext, menuId: string, ai: AiFn = aiComplete) {
  assertAdmin(ctx);
  const items = await withTenant(ctx, async (db) => {
    const menu = await db.menu.findUnique({ where: { id: menuId }, select: { id: true } });
    if (!menu) throw new NotFoundError("Menü");
    return db.menuItem.findMany({
      where: { category: { menuId }, OR: [{ description: null }, { description: "" }] },
      orderBy: [{ category: { sortOrder: "asc" } }, { sortOrder: "asc" }],
      take: 40,
      select: { id: true, name: true, tags: true, category: { select: { name: true } } },
    });
  });
  if (items.length === 0) return [];
  takeQuota(ctx, 2);
  const call = tracked(ctx, "DESCRIBE_BULK", ai);
  const list = items.map((i, n) => ({ n: n + 1, urun: i.name, kategori: i.category.name, ...(i.tags.length && { etiket: i.tags }) }));
  const text = await call({
    system: `Bir restoranın QR menüsündeki ürünlere açıklama yazıyorsun.\n${STYLE}\nYanıtı yalnızca JSON olarak ver: [{"n": 1, "aciklama": "…"}, …]. Her ürün için bir satır.`,
    user: JSON.stringify(list),
    maxTokens: 120 * items.length + 200,
    temperature: 0.6,
    timeoutMs: 120_000,
  });
  const parsed = parseAiJson<unknown>(text);
  const rows = Array.isArray(parsed) ? parsed : [];
  const byN = new Map<number, string>();
  for (const r of rows) {
    if (r && typeof r === "object" && typeof (r as { n?: unknown }).n === "number" && typeof (r as { aciklama?: unknown }).aciklama === "string") {
      byN.set((r as { n: number }).n, cleanSentence((r as { aciklama: string }).aciklama));
    }
  }
  return items
    .map((i, n) => ({ itemId: i.id, name: i.name, category: i.category.name, suggestion: byN.get(n + 1) ?? "" }))
    .filter((r) => r.suggestion);
}

// ───────────── Çeviri ─────────────

export interface TranslationSuggestion {
  categories: { id: string; name: string }[];
  items: { id: string; name: string; description?: string }[];
}

const CHUNK = 30;

/**
 * Menüyü seçili dile çevirir (öneri). onlyMissing: yalnızca çevirisi eksik olanlar.
 * Uzun menüler 30'arlık parçalar halinde sırayla çevrilir.
 */
export async function suggestTranslations(
  ctx: TenantContext,
  menuId: string,
  lang: z.output<typeof menuLanguagesSchema>[number],
  opts: { onlyMissing?: boolean } = {},
  ai: AiFn = aiComplete,
): Promise<TranslationSuggestion> {
  assertAdmin(ctx);
  const info = languageInfo(lang);
  if (!info) throw new ValidationError("Desteklenmeyen dil");
  const menu = await getMenuForTranslation(ctx, menuId);
  const missing = (t: { name?: string; description?: string } | undefined, hasDesc: boolean) =>
    !opts.onlyMissing || !t?.name || (hasDesc && !t.description);

  type Entry = { key: string; tr: string; aciklama?: string };
  const entries: Entry[] = [];
  for (const c of menu.categories) {
    if (missing(c.translations[lang as MenuLanguage], false)) entries.push({ key: `k:${c.id}`, tr: c.name });
    for (const i of c.items) {
      if (missing(i.translations[lang as MenuLanguage], !!i.description)) {
        entries.push({ key: `u:${i.id}`, tr: i.name, ...(i.description && { aciklama: i.description }) });
      }
    }
  }
  if (entries.length === 0) return { categories: [], items: [] };
  const chunks: Entry[][] = [];
  for (let i = 0; i < entries.length; i += CHUNK) chunks.push(entries.slice(i, i + CHUNK));
  takeQuota(ctx, chunks.length);
  const call = tracked(ctx, "TRANSLATE", ai);

  const out = new Map<string, { ad?: string; aciklama?: string }>();
  for (const chunk of chunks) {
    const input = chunk.map((e, n) => ({ n: n + 1, ad: e.tr, ...(e.aciklama && { aciklama: e.aciklama }) }));
    const text = await call({
      system: `You translate a Turkish restaurant menu into ${info.english}.
Rules:
- Translate naturally for restaurant guests; keep it short like a real menu.
- Well-known Turkish dish names (e.g. lahmacun, köfte, baklava, ayran, mantı, kumpir) stay as the dish name; you may add a short clarification in the description, not in the name.
- Keep brand names, numbers and units unchanged.
- Do not add information that is not in the source.
Return ONLY JSON: [{"n": 1, "ad": "<translated name>", "aciklama": "<translated description, only if the source has one>"}, …]`,
      user: JSON.stringify(input),
      maxTokens: 90 * chunk.length + 200,
      temperature: 0.2,
      timeoutMs: 120_000,
    });
    const rows = parseAiJson<unknown>(text);
    if (!Array.isArray(rows)) throw new AiError("Yapay zekânın çevirisi okunamadı. Tekrar deneyin.");
    for (const r of rows) {
      if (!r || typeof r !== "object") continue;
      const { n, ad, aciklama } = r as { n?: unknown; ad?: unknown; aciklama?: unknown };
      const entry = typeof n === "number" ? chunk[n - 1] : undefined;
      if (!entry || typeof ad !== "string" || !ad.trim()) continue;
      out.set(entry.key, { ad: ad.trim().slice(0, entry.key.startsWith("k:") ? 60 : 100), ...(typeof aciklama === "string" && aciklama.trim() && { aciklama: aciklama.trim().slice(0, 500) }) });
    }
  }

  const result: TranslationSuggestion = { categories: [], items: [] };
  for (const [key, v] of out) {
    const [kind, id] = [key.slice(0, 1), key.slice(2)];
    if (kind === "k") result.categories.push({ id, name: v.ad! });
    else result.items.push({ id, name: v.ad!, ...(v.aciklama && { description: v.aciklama }) });
  }
  return result;
}

// ───────────── Fotoğraftan menü ─────────────

export type ImportDraft = z.output<typeof menuImportSchema>;

/**
 * Menü fotoğraf(lar)ından kategori/ürün/fiyat çıkarır (öneri). Görseller veri adresi olarak
 * gönderilir ve hiçbir yerde saklanmaz.
 */
export async function readMenuFromImages(ctx: TenantContext, images: { mime: string; base64: string }[], ai: AiFn = aiComplete): Promise<ImportDraft> {
  assertAdmin(ctx);
  if (images.length === 0) throw new ValidationError("En az bir fotoğraf seçin");
  if (images.length > 4) throw new ValidationError("Tek seferde en fazla 4 fotoğraf");
  takeQuota(ctx, 3);
  const call = tracked(ctx, "IMPORT", ai);
  const content: AiContent = [
    {
      type: "text",
      text: "Bu fotoğraf(lar) bir restoranın basılı menüsü. Menüdeki tüm kategorileri, ürünleri ve fiyatları çıkar.",
    },
    ...images.map((img) => ({ type: "image_url" as const, image_url: { url: `data:${img.mime};base64,${img.base64}` } })),
  ];
  const text = await call({
    system: `Bir menü fotoğrafını yapılandırılmış veriye dönüştürüyorsun.
Kurallar:
- Yalnızca fotoğrafta gerçekten yazanı al; okunmayan ürünü ya da fiyatı uydurma, atla.
- Fiyatı Türk lirası olarak sayıya çevir (ör. "125,50 ₺" → 125.5, "1.250 TL" → 1250). Fiyatı olmayan ürünü atla.
- Ürün altında açıklama/içerik yazıyorsa "aciklama" alanına koy, yoksa alanı yazma.
- Kategori başlığı yoksa ürünleri "Menü" kategorisine koy.
- Metni Türkçe olarak, menüde yazdığı gibi (yazım hatasını düzelterek) yaz.
Yanıtı yalnızca JSON olarak ver:
{"kategoriler": [{"ad": "Çorbalar", "urunler": [{"ad": "Mercimek", "aciklama": "…", "fiyat": 95}]}]}`,
    user: content,
    maxTokens: 6000,
    temperature: 0.1,
    timeoutMs: 180_000,
  });
  const raw = parseAiJson<{ kategoriler?: unknown }>(text);
  const cats = Array.isArray(raw?.kategoriler) ? raw.kategoriler : [];
  const draft: ImportDraft = { categories: [] };
  for (const c of cats) {
    if (!c || typeof c !== "object") continue;
    const { ad, urunler } = c as { ad?: unknown; urunler?: unknown };
    const items: ImportDraft["categories"][number]["items"] = [];
    for (const u of Array.isArray(urunler) ? urunler : []) {
      if (!u || typeof u !== "object") continue;
      const { ad: uad, aciklama, fiyat } = u as { ad?: unknown; aciklama?: unknown; fiyat?: unknown };
      const price = typeof fiyat === "number" ? fiyat : typeof fiyat === "string" ? parseLira(fiyat) : NaN;
      if (typeof uad !== "string" || !uad.trim() || !Number.isFinite(price) || price < 0 || price > 1_000_000) continue;
      items.push({
        name: uad.trim().slice(0, 100),
        description: typeof aciklama === "string" && aciklama.trim() ? aciklama.trim().slice(0, 500) : null,
        priceKurus: Math.round(price * 100),
      });
    }
    if (items.length) draft.categories.push({ name: (typeof ad === "string" && ad.trim() ? ad.trim() : "Menü").slice(0, 60), items: items.slice(0, 300) });
  }
  if (draft.categories.length === 0) {
    throw new AiError("Fotoğrafta okunabilir ürün ve fiyat bulunamadı. Daha net, düz çekilmiş bir fotoğraf deneyin.");
  }
  return draft;
}

// ───────────── yardımcılar ─────────────

/** Model yanıtındaki tırnak, madde imi ve fazla boşlukları temizler. */
function cleanSentence(text: string): string {
  return text
    .replace(/^["'“”‘’«»\-–•*\s]+|["'“”‘’«»\s]+$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 500);
}

/** "1.250,50" / "1250.5" / "125 TL" → sayı */
function parseLira(v: string): number {
  const s = v.replace(/[^\d.,]/g, "");
  if (!s) return NaN;
  const normalized = s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, "") : s;
  return Number(normalized);
}
