import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, TenantContext } from "@/server/auth/permissions";
import { loadAuthContext } from "@/server/auth/context";
import { PermissionError } from "@/server/errors";
import { resetHits } from "@/lib/rate-limit";
import { suggestDescription } from "@/server/services/menu-ai";
import { recordMenuVisit } from "@/server/services/public/visit";
import { platformFeatureSummary, restaurantFeatureUsage, restaurantUsageIndex } from "@/server/services/platform/usage";
import { ctxFor, ownerDb, setupTwoRestaurants, type RestaurantFixture } from "../helpers/fixtures";

let a: RestaurantFixture;
let b: RestaurantFixture;
let sup: AuthContext;
let adminA: TenantContext;
let adminB: TenantContext;

beforeEach(async () => {
  const s = await setupTwoRestaurants();
  a = s.a;
  b = s.b;
  sup = (await loadAuthContext(s.superAdmin.id, 0))!;
  adminA = await ctxFor(a.admin);
  adminB = await ctxFor(b.admin);
  resetHits(`ai:${a.restaurant.id}`);
});

afterAll(() => ownerDb.$disconnect());

const ok = async () => "Kısa açıklama.";
const fail = async () => {
  throw new Error("model meşgul");
};

describe("yapay zekâ kullanım sayacı", () => {
  it("başarılı ve hatalı istekler restoran × gün × özellik olarak sayılır", async () => {
    await suggestDescription(adminA, { name: "Adana" }, ok);
    await suggestDescription(adminA, { name: "Urfa" }, ok);
    await expect(suggestDescription(adminA, { name: "Beyti" }, fail)).rejects.toThrow("meşgul");
    const rows = await ownerDb.aiUsageStat.findMany({ where: { restaurantId: a.restaurant.id, feature: "DESCRIBE", NOT: { day: new Date("2026-01-01T00:00:00Z") } } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ requests: 3, failures: 1 });
    // B'nin sayacına dokunulmaz
    expect(await ownerDb.aiUsageStat.count({ where: { restaurantId: b.restaurant.id, NOT: { day: new Date("2026-01-01T00:00:00Z") } } })).toBe(0);
  });

  it("restoran yöneticisi kendi kullanım satırında yalnızca kendini görür (RLS)", async () => {
    await suggestDescription(adminA, { name: "Adana" }, ok);
    const { withTenant } = await import("@/server/db/tenant");
    const seenByB = await withTenant(adminB, (db) => db.aiUsageStat.findMany({ select: { restaurantId: true } }));
    expect(seenByB.every((r) => r.restaurantId === b.restaurant.id)).toBe(true);
  });
});

describe("süper yönetici özellik kullanımı", () => {
  it("özet: yapay zekâ, ziyaret ve özellik benimseme sayıları", async () => {
    await suggestDescription(adminA, { name: "Adana" }, ok);
    await recordMenuVisit(a.restaurant.slug, a.branch.slug, "QR");
    await recordMenuVisit(a.restaurant.slug, a.branch.slug, "GOOGLE");
    await recordMenuVisit(b.restaurant.slug, b.branch.slug, "LINK");
    await ownerDb.restaurant.update({ where: { id: a.restaurant.id }, data: { menuLanguages: ["en"], googleReviewUrl: "https://g.page/r/x/review" } });
    await ownerDb.menuItem.update({ where: { id: b.item.id }, data: { campaignStart: 1020, campaignEnd: 1140, campaignPriceKurus: 100 } });

    const s = await platformFeatureSummary(sup);
    expect(s.ai.today).toBe(1);
    expect(s.ai.byFeature.DESCRIBE.requests).toBe(1);
    expect(s.ai.topRestaurants[0]).toMatchObject({ id: a.restaurant.id, count: 1 });
    expect(s.visits.today).toBe(3);
    expect(s.visits.topRestaurants[0]).toMatchObject({ id: a.restaurant.id, count: 2 });
    expect(s.adoption).toMatchObject({ multilingual: 1, googleReview: 1, campaigns: 1, usedAi: 1 });

    const index = await restaurantUsageIndex(sup);
    expect(index.get(a.restaurant.id)).toEqual({ visits30: 2, ai30: 1 });
    expect(index.get(b.restaurant.id)).toEqual({ visits30: 1, ai30: 0 });
  });

  it("restoran ayrıntısı: ürün, dil, bağlantı, fırsat, ziyaret kaynağı ve yapay zekâ özelliği", async () => {
    await suggestDescription(adminA, { name: "Adana" }, ok);
    await recordMenuVisit(a.restaurant.slug, a.branch.slug, "TABLE");
    await ownerDb.menuItem.update({
      where: { id: a.item.id },
      data: { isVisible: false, translations: { en: { name: "Adana kebab" } }, campaignStart: 1020, campaignEnd: 1140, campaignPriceKurus: 100, campaignLabel: "Happy hour" },
    });
    const u = await restaurantFeatureUsage(sup, a.restaurant.id);
    expect(u.items.hidden).toBeGreaterThanOrEqual(1);
    expect(u.items.translated).toBe(1);
    expect(u.campaigns.map((c) => c.id)).toEqual([a.item.id]);
    expect(u.visits.bySource.TABLE).toBe(1);
    expect(u.ai.byFeature.DESCRIBE.requests).toBe(1);
    expect(u.ai.lastDay).not.toBeNull();
    // B'nin bilgisi A'nın ayrıntısına karışmaz
    const ub = await restaurantFeatureUsage(sup, b.restaurant.id);
    expect(ub.items.translated).toBe(0);
    expect(ub.ai.total).toBe(0);
  });

  it("restoran yöneticisi platform kullanımını göremez", async () => {
    await expect(platformFeatureSummary(adminA)).rejects.toThrow(PermissionError);
    await expect(restaurantUsageIndex(adminA)).rejects.toThrow(PermissionError);
    await expect(restaurantFeatureUsage(adminB, a.restaurant.id)).rejects.toThrow(PermissionError);
  });
});
