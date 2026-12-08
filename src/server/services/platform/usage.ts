import "server-only";
import { istanbulDateParts } from "@/lib/time";
import type { AuthContext } from "@/server/auth/permissions";
import { aiEnabled, aiModel } from "@/server/ai/openrouter";
import { withSystem } from "@/server/db/system";
import { NotFoundError } from "@/server/errors";
import { assertSuperAdmin } from "../guards";

/**
 * Süper yönetici için özellik kullanımı: yapay zekâ, menü ziyaretleri, çok dilli menü, saatli fırsat,
 * bağlantılar. Yalnızca sayılar; restoranın menü metinlerine ya da misafir verisine girmez.
 */

export const AI_FEATURES = ["DESCRIBE", "DESCRIBE_BULK", "TRANSLATE", "IMPORT"] as const;
export type AiFeatureKey = (typeof AI_FEATURES)[number];
export const AI_FEATURE_LABEL: Record<AiFeatureKey, string> = {
  DESCRIBE: "Ürün açıklaması",
  DESCRIBE_BULK: "Toplu açıklama",
  TRANSLATE: "Çeviri",
  IMPORT: "Fotoğraftan menü",
};
export const VISIT_SOURCE_KEYS = ["QR", "TABLE", "GOOGLE", "LINK"] as const;
type VisitSourceKey = (typeof VISIT_SOURCE_KEYS)[number];

const DAY = 86_400_000;

/** @db.Date alanları UTC gece yarısı gelir: Türkiye'deki bugünü aynı biçimde kurar. */
function calendar(now: Date) {
  const { year, month, day } = istanbulDateParts(now);
  const today = new Date(Date.UTC(year, month - 1, day));
  return {
    today,
    monthStart: new Date(Date.UTC(year, month - 1, 1)),
    daysAgo: (n: number) => new Date(today.getTime() - n * DAY),
  };
}

const zeroFeatures = () => Object.fromEntries(AI_FEATURES.map((f) => [f, { requests: 0, failures: 0 }])) as Record<AiFeatureKey, { requests: number; failures: number }>;
const zeroSources = () => Object.fromEntries(VISIT_SOURCE_KEYS.map((s) => [s, 0])) as Record<VisitSourceKey, number>;

export async function platformFeatureSummary(ctx: AuthContext, now: Date = new Date()) {
  assertSuperAdmin(ctx);
  const { today, monthStart, daysAgo } = calendar(now);
  const last30 = daysAgo(29);

  const data = await withSystem(async (db) => {
    // Transaction tek bağlantı: sorgular sırayla
    const aiRows = await db.aiUsageStat.groupBy({
      by: ["restaurantId", "day"],
      where: { day: { gte: monthStart < last30 ? monthStart : last30, lte: today } },
      _sum: { requests: true, failures: true },
    });
    const aiByFeature = await db.aiUsageStat.groupBy({
      by: ["feature"],
      where: { day: { gte: monthStart, lte: today } },
      _sum: { requests: true, failures: true },
    });
    const visitRows = await db.menuVisitStat.groupBy({
      by: ["restaurantId", "day"],
      where: { day: { gte: monthStart < last30 ? monthStart : last30, lte: today } },
      _sum: { count: true },
    });
    const restaurants = await db.restaurant.findMany({
      select: { id: true, name: true, menuLanguages: true, googleReviewUrl: true, yemeksepetiUrl: true, getirUrl: true, trendyolUrl: true },
    });
    const campaignRestaurants = await db.menuItem.groupBy({
      by: ["restaurantId"],
      where: { campaignStart: { not: null } },
      _count: { _all: true },
    });
    return { aiRows, aiByFeature, visitRows, restaurants, campaignRestaurants };
  });

  const names = new Map(data.restaurants.map((r) => [r.id, r.name]));
  const t = today.getTime();
  const ai = { today: 0, todayFailures: 0, month: 0, monthFailures: 0 };
  const aiByRestaurant = new Map<string, { requests: number; failures: number }>();
  for (const r of data.aiRows) {
    const req = r._sum.requests ?? 0;
    const fail = r._sum.failures ?? 0;
    if (r.day.getTime() === t) {
      ai.today += req;
      ai.todayFailures += fail;
    }
    if (r.day >= monthStart) {
      ai.month += req;
      ai.monthFailures += fail;
      const cur = aiByRestaurant.get(r.restaurantId) ?? { requests: 0, failures: 0 };
      aiByRestaurant.set(r.restaurantId, { requests: cur.requests + req, failures: cur.failures + fail });
    }
  }
  const byFeature = zeroFeatures();
  for (const f of data.aiByFeature) byFeature[f.feature] = { requests: f._sum.requests ?? 0, failures: f._sum.failures ?? 0 };

  const visits = { today: 0, month: 0, last30: 0 };
  const visitsByRestaurant = new Map<string, number>();
  for (const v of data.visitRows) {
    const c = v._sum.count ?? 0;
    if (v.day.getTime() === t) visits.today += c;
    if (v.day >= monthStart) visits.month += c;
    if (v.day >= last30) {
      visits.last30 += c;
      visitsByRestaurant.set(v.restaurantId, (visitsByRestaurant.get(v.restaurantId) ?? 0) + c);
    }
  }

  const top = <T extends { count: number }>(rows: T[]) => rows.sort((a, b) => b.count - a.count).slice(0, 5);
  return {
    ai: {
      enabled: aiEnabled(),
      model: aiModel(),
      ...ai,
      byFeature,
      topRestaurants: top([...aiByRestaurant].map(([id, v]) => ({ id, name: names.get(id) ?? "?", count: v.requests, failures: v.failures }))),
    },
    visits: {
      ...visits,
      topRestaurants: top([...visitsByRestaurant].map(([id, count]) => ({ id, name: names.get(id) ?? "?", count }))),
    },
    adoption: {
      restaurants: data.restaurants.length,
      multilingual: data.restaurants.filter((r) => r.menuLanguages.length > 0).length,
      googleReview: data.restaurants.filter((r) => r.googleReviewUrl).length,
      delivery: data.restaurants.filter((r) => r.yemeksepetiUrl || r.getirUrl || r.trendyolUrl).length,
      campaigns: data.campaignRestaurants.length,
      usedAi: new Set(data.aiRows.map((r) => r.restaurantId)).size,
    },
  };
}

/** Restoran listesine eklenecek kısa kullanım bilgisi (son 30 gün). */
export async function restaurantUsageIndex(ctx: AuthContext, now: Date = new Date()) {
  assertSuperAdmin(ctx);
  const { today, daysAgo } = calendar(now);
  const from = daysAgo(29);
  const { visits, ai } = await withSystem(async (db) => {
    const visits = await db.menuVisitStat.groupBy({ by: ["restaurantId"], where: { day: { gte: from, lte: today } }, _sum: { count: true } });
    const ai = await db.aiUsageStat.groupBy({ by: ["restaurantId"], where: { day: { gte: from, lte: today } }, _sum: { requests: true } });
    return { visits, ai };
  });
  const out = new Map<string, { visits30: number; ai30: number }>();
  for (const v of visits) out.set(v.restaurantId, { visits30: v._sum.count ?? 0, ai30: 0 });
  for (const a of ai) out.set(a.restaurantId, { visits30: out.get(a.restaurantId)?.visits30 ?? 0, ai30: a._sum.requests ?? 0 });
  return out;
}

/** Tek restoranın özellik kullanımı (son 30 gün). */
export async function restaurantFeatureUsage(ctx: AuthContext, restaurantId: string, now: Date = new Date()) {
  assertSuperAdmin(ctx);
  const { today, daysAgo } = calendar(now);
  const from = daysAgo(29);
  const data = await withSystem(async (db) => {
    const r = await db.restaurant.findUnique({
      where: { id: restaurantId },
      select: { menuLanguages: true, googleReviewUrl: true, yemeksepetiUrl: true, getirUrl: true, trendyolUrl: true },
    });
    if (!r) return null;
    const items = await db.menuItem.count({ where: { restaurantId } });
    const hidden = await db.menuItem.count({ where: { restaurantId, isVisible: false } });
    const described = await db.menuItem.count({ where: { restaurantId, description: { not: null }, NOT: { description: "" } } });
    const translated = await db.menuItem.count({ where: { restaurantId, NOT: { translations: { equals: {} } } } });
    const campaigns = await db.menuItem.findMany({
      where: { restaurantId, campaignStart: { not: null } },
      select: { id: true, name: true, campaignLabel: true, campaignPriceKurus: true, campaignOnly: true, campaignDays: true, campaignStart: true, campaignEnd: true },
      orderBy: { name: "asc" },
      take: 20,
    });
    const visitRows = await db.menuVisitStat.groupBy({
      by: ["source"],
      where: { restaurantId, day: { gte: from, lte: today } },
      _sum: { count: true },
    });
    const aiRows = await db.aiUsageStat.groupBy({
      by: ["feature"],
      where: { restaurantId, day: { gte: from, lte: today } },
      _sum: { requests: true, failures: true },
    });
    const lastAi = await db.aiUsageStat.findFirst({ where: { restaurantId }, orderBy: { day: "desc" }, select: { day: true } });
    return { r, items, hidden, described, translated, campaigns, visitRows, aiRows, lastAi };
  });
  if (!data) throw new NotFoundError("Restoran");

  const bySource = zeroSources();
  for (const v of data.visitRows) bySource[v.source] = v._sum.count ?? 0;
  const byFeature = zeroFeatures();
  for (const a of data.aiRows) byFeature[a.feature] = { requests: a._sum.requests ?? 0, failures: a._sum.failures ?? 0 };

  return {
    languages: data.r.menuLanguages,
    links: {
      google: !!data.r.googleReviewUrl,
      yemeksepeti: !!data.r.yemeksepetiUrl,
      getir: !!data.r.getirUrl,
      trendyol: !!data.r.trendyolUrl,
    },
    items: { total: data.items, hidden: data.hidden, described: data.described, translated: data.translated },
    campaigns: data.campaigns,
    visits: { total: Object.values(bySource).reduce((a, b) => a + b, 0), bySource },
    ai: {
      total: Object.values(byFeature).reduce((a, b) => a + b.requests, 0),
      failures: Object.values(byFeature).reduce((a, b) => a + b.failures, 0),
      byFeature,
      lastDay: data.lastAi?.day ?? null,
    },
  };
}
